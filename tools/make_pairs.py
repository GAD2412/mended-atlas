#!/usr/bin/env python3
"""Generate controlled image pairs (WebP A/B, thumbnail, compact manifest) from plate specs."""

from __future__ import annotations

import json
from pathlib import Path
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SRC_DIR = ROOT / "tools" / "art-src"
PLATES_DIR = ROOT / "tools" / "plates"
OUT_DIR = ROOT / "game" / "plates"
W, H = 1200, 800
FEATHER_PX = 3


def rasterize_polygon(points: list[list[float]], width: int = W, height: int = H) -> np.ndarray:
    mask_img = Image.new("L", (width, height), 0)
    pts = [(float(x), float(y)) for x, y in points]
    ImageDraw.Draw(mask_img).polygon(pts, fill=255)
    return np.array(mask_img, dtype=np.uint8) > 0


def inward_feather(binary_mask: np.ndarray, radius: int = FEATHER_PX) -> np.ndarray:
    """Feather strictly inside binary_mask so zero pixels outside change."""
    if radius <= 0:
        return binary_mask.astype(np.float32)
    ys, xs = np.nonzero(binary_mask)
    if len(ys) == 0:
        return np.zeros(binary_mask.shape, dtype=np.float32)
    y0 = max(0, int(ys.min()) - radius - 2)
    y1 = min(binary_mask.shape[0], int(ys.max()) + radius + 3)
    x0 = max(0, int(xs.min()) - radius - 2)
    x1 = min(binary_mask.shape[1], int(xs.max()) + radius + 3)
    sub = binary_mask[y0:y1, x0:x1]
    img = Image.fromarray((sub * 255).astype(np.uint8), mode="L")
    # Erode slightly then blur, and clamp strictly to sub so exterior stays 0.
    eroded = img.filter(ImageFilter.MinFilter(size=3))
    blurred = eroded.filter(ImageFilter.GaussianBlur(radius=radius * 0.6))
    alpha_sub = np.where(sub, np.array(blurred, dtype=np.float32) / 255.0, 0.0)
    alpha = np.zeros(binary_mask.shape, dtype=np.float32)
    alpha[y0:y1, x0:x1] = alpha_sub
    return alpha


def bbox_of_mask(binary_mask: np.ndarray) -> list[int]:
    ys, xs = np.nonzero(binary_mask)
    x0, x1 = int(xs.min()), int(xs.max()) + 1
    y0, y1 = int(ys.min()), int(ys.max()) + 1
    return [x0, y0, x1 - x0, y1 - y0]


def make_hint_box(rect: list[int]) -> list[int]:
    x, y, w, h = rect
    cx, cy = x + w / 2.0, y + h / 2.0
    hw = min(W, max(96, round(w * 3)))
    hh = min(H, max(96, round(h * 3)))
    hx = int(round(max(0, min(W - hw, cx - hw / 2.0))))
    hy = int(round(max(0, min(H - hh, cy - hh / 2.0))))
    return [hx, hy, int(hw), int(hh)]


def rgb_to_hsv(arr: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    f = arr.astype(np.float32) / 255.0
    r, g, b = f[..., 0], f[..., 1], f[..., 2]
    cmax = np.maximum(np.maximum(r, g), b)
    cmin = np.minimum(np.minimum(r, g), b)
    delta = cmax - cmin
    h = np.zeros_like(cmax)
    nz = delta > 1e-6
    rm = (cmax == r) & nz
    gm = (cmax == g) & nz
    bm = (cmax == b) & nz
    h[rm] = ((g[rm] - b[rm]) / delta[rm]) % 6.0
    h[gm] = ((b[gm] - r[gm]) / delta[gm]) + 2.0
    h[bm] = ((r[bm] - g[bm]) / delta[bm]) + 4.0
    h = (h / 6.0) % 1.0
    s = np.where(cmax > 1e-6, delta / np.maximum(cmax, 1e-6), 0.0)
    return h, s, cmax


def hsv_to_rgb(h: np.ndarray, s: np.ndarray, v: np.ndarray) -> np.ndarray:
    h6 = (h % 1.0) * 6.0
    i = np.floor(h6).astype(np.int32)
    f = h6 - i
    p = v * (1.0 - s)
    q = v * (1.0 - s * f)
    t = v * (1.0 - s * (1.0 - f))
    i = i % 6
    r = np.choose(i, [v, q, p, p, t, v])
    g = np.choose(i, [t, v, v, q, p, p])
    b = np.choose(i, [p, p, t, v, v, q])
    return np.clip(np.stack([r, g, b], axis=-1) * 255.0, 0, 255).astype(np.uint8)


def composite(dst: np.ndarray, src: np.ndarray, alpha: np.ndarray) -> np.ndarray:
    a3 = alpha[..., None]
    blended = dst.astype(np.float32) * (1.0 - a3) + src.astype(np.float32) * a3
    return np.clip(np.round(blended), 0, 255).astype(np.uint8)


def clone_offset(base: np.ndarray, mask: np.ndarray, offset: list[int]) -> np.ndarray:
    dx, dy = int(offset[0]), int(offset[1])
    out = base.copy()
    ys, xs = np.nonzero(mask)
    sy = np.clip(ys + dy, 0, H - 1)
    sx = np.clip(xs + dx, 0, W - 1)
    out[ys, xs] = base[sy, sx]
    return out


def apply_recolor(base: np.ndarray, b_img: np.ndarray, mask: np.ndarray, diff: dict) -> np.ndarray:
    h, s, v = rgb_to_hsv(base)
    sat_min = float(diff.get("sat_min", 0.25))
    hue_shift = float(diff.get("hue_shift", 0.35))
    sat_scale = float(diff.get("sat_scale", 1.0))
    val_scale = float(diff.get("val_scale", 1.0))
    val_shift = float(diff.get("val_shift", 0.0))
    active = mask & (s > sat_min)
    if "hue_range" in diff:
        h_lo, h_hi = float(diff["hue_range"][0]), float(diff["hue_range"][1])
        if h_lo <= h_hi:
            active &= (h >= h_lo) & (h <= h_hi)
        else:
            active &= (h >= h_lo) | (h <= h_hi)
    h2 = np.where(active, (h + hue_shift) % 1.0, h)
    s2 = np.where(active, np.clip(s * sat_scale, 0.0, 1.0), s)
    v2 = np.where(active, np.clip(v * val_scale + val_shift, 0.0, 1.0), v)
    recolored = hsv_to_rgb(h2, s2, v2)
    alpha = inward_feather(active)
    return composite(b_img, recolored, alpha)


def apply_clone_patch(base: np.ndarray, b_img: np.ndarray, mask: np.ndarray, diff: dict) -> np.ndarray:
    offset = diff["source_offset"]
    patched = clone_offset(base, mask, offset)
    alpha = inward_feather(mask)
    return composite(b_img, patched, alpha)


def apply_mirror(base: np.ndarray, b_img: np.ndarray, mask: np.ndarray, diff: dict) -> np.ndarray:
    x, y, w, h = bbox_of_mask(mask)
    work = b_img.copy()
    if "bg_offset" in diff:
        bg = clone_offset(base, mask, diff["bg_offset"])
        work = composite(work, bg, inward_feather(mask))
    crop = base[y : y + h, x : x + w]
    mask_crop = mask[y : y + h, x : x + w]
    flipped_crop = crop[:, ::-1]
    flipped_mask = mask_crop[:, ::-1] & mask_crop
    alpha_full = np.zeros((H, W), dtype=np.float32)
    full_flip_mask = np.zeros((H, W), dtype=bool)
    full_flip_mask[y : y + h, x : x + w] = flipped_mask
    alpha_full = inward_feather(full_flip_mask)
    src_full = np.zeros_like(base)
    src_full[y : y + h, x : x + w] = flipped_crop
    return composite(work, src_full, alpha_full)


def apply_move(base: np.ndarray, b_img: np.ndarray, mask_a: np.ndarray, diff: dict) -> tuple[np.ndarray, np.ndarray]:
    dx, dy = int(diff["move_offset"][0]), int(diff["move_offset"][1])
    pts_b = [[p[0] + dx, p[1] + dy] for p in diff["mask"]]
    mask_b = rasterize_polygon(pts_b)
    # 1. Remove object from A's location
    bg_patch = clone_offset(base, mask_a, diff["source_offset"])
    work = composite(b_img, bg_patch, inward_feather(mask_a))
    # 2. Paste object from A into B's location
    ys_b, xs_b = np.nonzero(mask_b)
    ys_a = np.clip(ys_b - dy, 0, H - 1)
    xs_a = np.clip(xs_b - dx, 0, W - 1)
    obj_layer = work.copy()
    obj_layer[ys_b, xs_b] = base[ys_a, xs_a]
    work = composite(work, obj_layer, inward_feather(mask_b))
    return work, mask_b


def apply_resize(base: np.ndarray, b_img: np.ndarray, mask: np.ndarray, diff: dict) -> np.ndarray:
    scale = float(diff["scale"])
    x, y, w, h = bbox_of_mask(mask)
    ax, ay = diff.get("anchor", [x + w / 2.0, y + h])
    obj_pts = diff.get("object_mask", diff["mask"])
    obj_mask = rasterize_polygon(obj_pts)
    work = b_img.copy()
    if "source_offset" in diff:
        bg = clone_offset(base, mask, diff["source_offset"])
        work = composite(work, bg, inward_feather(mask))

    # Inverse-map coordinates inside mask from original object around anchor
    ys, xs = np.nonzero(mask)
    sx = np.round((xs - ax) / scale + ax).astype(np.int32)
    sy = np.round((ys - ay) / scale + ay).astype(np.int32)
    valid = (sx >= 0) & (sx < W) & (sy >= 0) & (sy < H)
    valid_obj = np.zeros_like(valid)
    valid_obj[valid] = obj_mask[sy[valid], sx[valid]]

    scaled_mask = np.zeros((H, W), dtype=bool)
    scaled_mask[ys[valid_obj], xs[valid_obj]] = True
    scaled_layer = work.copy()
    scaled_layer[ys[valid_obj], xs[valid_obj]] = base[sy[valid_obj], sx[valid_obj]]
    return composite(work, scaled_layer, inward_feather(scaled_mask))


def build_pair(plate_spec: dict, base: np.ndarray) -> tuple[np.ndarray, np.ndarray, list[np.ndarray], np.ndarray, dict]:
    img_a = base.copy()
    img_b = base.copy()
    diff_masks: list[np.ndarray] = []
    union_mask = np.zeros((H, W), dtype=bool)
    manifest_diffs = []

    for diff in plate_spec["diffs"]:
        dtype = diff["type"]
        mask_a = rasterize_polygon(diff["mask"])
        combined_mask = mask_a.copy()
        reg_a = bbox_of_mask(mask_a)
        reg_b = list(reg_a)

        if dtype == "recolor":
            img_b = apply_recolor(img_a, img_b, mask_a, diff)
        elif dtype in ("remove", "add"):
            img_b = apply_clone_patch(img_a, img_b, mask_a, diff)
        elif dtype == "mirror":
            img_b = apply_mirror(img_a, img_b, mask_a, diff)
        elif dtype == "move":
            img_b, mask_b = apply_move(img_a, img_b, mask_a, diff)
            combined_mask = mask_a | mask_b
            reg_b = bbox_of_mask(mask_b)
        elif dtype == "resize":
            img_b = apply_resize(img_a, img_b, mask_a, diff)
        elif dtype == "count":
            img_b = apply_clone_patch(img_a, img_b, mask_a, diff)
        elif dtype == "pattern":
            op = diff.get("op", "recolor")
            if op == "recolor":
                img_b = apply_recolor(img_a, img_b, mask_a, diff)
            else:
                img_b = apply_clone_patch(img_a, img_b, mask_a, diff)
        else:
            raise ValueError(f"Unknown diff type: {dtype}")

        diff_masks.append(combined_mask)
        union_mask |= combined_mask
        manifest_diffs.append({
            "id": diff["id"],
            "type": dtype,
            "label": diff["label"],
            "regionA": reg_a,
            "regionB": reg_b,
            "hint": make_hint_box(reg_a),
        })

    manifest = {
        "id": plate_spec["id"],
        "title": plate_spec["title"],
        "tier": plate_spec["tier"],
        "size": [W, H],
        "diffs": manifest_diffs,
    }
    return img_a, img_b, diff_masks, union_mask, manifest


def load_plate(plate_id: str) -> tuple[dict, np.ndarray]:
    spec_path = PLATES_DIR / f"{plate_id}.json"
    base_path = SRC_DIR / f"{plate_id}-base.png"
    with spec_path.open("r", encoding="utf-8") as f:
        spec = json.load(f)
    with Image.open(base_path) as im:
        base = np.array(im.convert("RGB"), dtype=np.uint8)
    if base.shape != (H, W, 3):
        raise ValueError(f"{base_path} has shape {base.shape}, expected {(H, W, 3)}")
    return spec, base


def export_plate(plate_id: str) -> None:
    spec, base = load_plate(plate_id)
    img_a, img_b, _, _, manifest = build_pair(spec, base)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    pil_a = Image.fromarray(img_a, mode="RGB")
    pil_b = Image.fromarray(img_b, mode="RGB")
    pil_a.save(OUT_DIR / f"{plate_id}-a.webp", format="WEBP", quality=90)
    pil_b.save(OUT_DIR / f"{plate_id}-b.webp", format="WEBP", quality=90)
    thumb = pil_a.resize((360, 240), Image.Resampling.LANCZOS)
    thumb.save(OUT_DIR / f"{plate_id}-thumb.webp", format="WEBP", quality=85)
    # Compact one-line JSON per spec
    (OUT_DIR / f"{plate_id}.json").write_text(
        json.dumps(manifest, separators=(",", ":")), encoding="utf-8"
    )
    print(f"Generated {plate_id}: {len(manifest['diffs'])} diffs -> game/plates/{plate_id}*")


def main() -> int:
    arg = sys.argv[1] if len(sys.argv) > 1 else "all"
    ids = sorted(p.stem for p in PLATES_DIR.glob("*.json")) if arg == "all" else [arg]
    if not ids:
        print("No plate JSONs found in tools/plates/", file=sys.stderr)
        return 1
    for plate_id in ids:
        export_plate(plate_id)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
