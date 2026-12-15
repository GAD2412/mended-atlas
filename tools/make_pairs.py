#!/usr/bin/env python3
"""Build runtime patch assets (base.webp, d<n>.webp, plate.json) from tools/plates specs."""

from __future__ import annotations

import json
from pathlib import Path
import sys
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC_DIR = ROOT / "tools" / "art-src"
PLATES_DIR = ROOT / "tools" / "plates"
OUT_ROOT = ROOT / "game" / "plates"

sys.path.insert(0, str(Path(__file__).resolve().parent))
from align_edit import (
    H,
    W,
    build_effective_mask,
    check_batch_preservation,
    check_edit_seam_and_drift,
    feather_inside,
    load_resized_edit,
    rasterize_polygon,
)

TIER_CONFIG = {
    1: {"activeStart": 6, "spreadSeconds": 30},
    2: {"activeStart": 7, "spreadSeconds": 26},
    3: {"activeStart": 8, "spreadSeconds": 22},
}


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


def build_hue_patch_rgba(base: np.ndarray, diff: dict) -> tuple[np.ndarray, list[int], np.ndarray]:
    poly_mask = rasterize_polygon(diff["mask"])
    h, s, v = rgb_to_hsv(base)
    sat_min = float(diff.get("sat_min", 0.25))
    hue_shift = float(diff.get("hue_shift", 0.35))
    sat_scale = float(diff.get("sat_scale", 1.0))
    val_scale = float(diff.get("val_scale", 1.0))
    val_shift = float(diff.get("val_shift", 0.0))
    active = poly_mask & (s > sat_min)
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
    alpha = feather_inside(active, feather_px=4)
    eff_mask = alpha > 0
    x, y, w, h_box = bbox_of_mask(eff_mask)
    rgba = np.zeros((h_box, w, 4), dtype=np.uint8)
    rgba[..., :3] = recolored[y : y + h_box, x : x + w]
    rgba[..., 3] = alpha[y : y + h_box, x : x + w]
    # Zero RGB where alpha == 0 for cleaner lossless compression
    rgba[rgba[..., 3] == 0, :3] = 0
    return rgba, [x, y, w, h_box], eff_mask


def build_edit_patch_rgba(
    base: np.ndarray,
    edited: np.ndarray,
    diff: dict,
) -> tuple[np.ndarray, list[int], np.ndarray, list[str]]:
    eff_mask = build_effective_mask(diff)
    errors = check_edit_seam_and_drift(base, edited, diff, eff_mask)
    alpha = feather_inside(eff_mask)
    eff_nonzero = alpha > 0
    x, y, w, h_box = bbox_of_mask(eff_nonzero)
    rgba = np.zeros((h_box, w, 4), dtype=np.uint8)
    rgba[..., :3] = edited[y : y + h_box, x : x + w]
    rgba[..., 3] = alpha[y : y + h_box, x : x + w]
    rgba[rgba[..., 3] == 0, :3] = 0
    return rgba, [x, y, w, h_box], eff_nonzero, errors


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


def composite_patch(base_rgb: np.ndarray, patch_rgba: np.ndarray, x: int, y: int) -> np.ndarray:
    out = base_rgb.copy()
    ph, pw = patch_rgba.shape[:2]
    a = patch_rgba[..., 3].astype(np.float32) / 255.0
    a3 = a[..., None]
    roi_base = out[y : y + ph, x : x + pw].astype(np.float32)
    roi_rgb = patch_rgba[..., :3].astype(np.float32)
    blended = np.round(roi_rgb * a3 + roi_base * (1.0 - a3))
    out[y : y + ph, x : x + pw] = np.clip(blended, 0, 255).astype(np.uint8)
    return out


def build_plate_patches(plate_id: str) -> tuple[np.ndarray, dict, list[tuple[np.ndarray, list[int], np.ndarray]], list[str]]:
    spec, base = load_plate(plate_id)
    tier = int(spec["tier"])
    cfg = TIER_CONFIG[tier]
    edit_cache: dict[str, np.ndarray] = {}
    batch_masks: dict[str, np.ndarray] = {}
    all_errors: list[str] = []
    patches: list[tuple[np.ndarray, list[int], np.ndarray]] = []
    manifest_diffs = []

    for diff in spec["diffs"]:
        did = diff["id"]
        dtype = diff["type"]
        poly_a = rasterize_polygon(diff["mask"])
        reg_a = bbox_of_mask(poly_a)
        reg_b = bbox_of_mask(rasterize_polygon(diff["maskB"])) if "maskB" in diff else list(reg_a)

        if "edit_source" in diff:
            src_name = diff["edit_source"]
            if src_name not in edit_cache:
                edit_cache[src_name] = load_resized_edit(src_name)
                batch_masks[src_name] = np.zeros((H, W), dtype=bool)
            rgba, pbox, eff_mask, errs = build_edit_patch_rgba(base, edit_cache[src_name], diff)
            batch_masks[src_name] |= eff_mask
            all_errors.extend(errs)
        else:
            rgba, pbox, eff_mask = build_hue_patch_rgba(base, diff)

        patch_file = f"d{did}.webp"
        patches.append((rgba, pbox, eff_mask))
        manifest_diffs.append({
            "id": did,
            "type": dtype,
            "label": diff["label"],
            "patch": {"file": patch_file, "x": pbox[0], "y": pbox[1]},
            "regionA": reg_a,
            "regionB": reg_b,
            "hint": make_hint_box(reg_a),
        })

    for src_name, edited in edit_cache.items():
        all_errors.extend(check_batch_preservation(base, edited, batch_masks[src_name], src_name))

    manifest = {
        "id": spec["id"],
        "title": spec["title"],
        "tier": tier,
        "size": [W, H],
        "activeStart": cfg["activeStart"],
        "spreadSeconds": cfg["spreadSeconds"],
        "diffs": manifest_diffs,
    }
    return base, manifest, patches, all_errors


def export_plate(plate_id: str) -> None:
    base, manifest, patches, errors = build_plate_patches(plate_id)
    for err in errors:
        print(f"ALIGN WARNING/REJECT [{plate_id}]: {err}", file=sys.stderr)

    plate_dir = OUT_ROOT / plate_id
    plate_dir.mkdir(parents=True, exist_ok=True)
    Image.fromarray(base, mode="RGB").save(plate_dir / "base.webp", format="WEBP", quality=90)
    for d, (rgba, _, _) in zip(manifest["diffs"], patches):
        Image.fromarray(rgba, mode="RGBA").save(
            plate_dir / d["patch"]["file"], format="WEBP", lossless=True
        )
    (plate_dir / "plate.json").write_text(
        json.dumps(manifest, separators=(",", ":")), encoding="utf-8"
    )

    # Remove legacy -a.webp/-b.webp/-thumb.webp/<plateId>.json if present
    for suffix in ("-a.webp", "-b.webp", "-thumb.webp", ".json"):
        legacy = OUT_ROOT / f"{plate_id}{suffix}"
        if legacy.exists():
            legacy.unlink()

    print(
        f"Generated {plate_id}: pool={len(manifest['diffs'])} "
        f"(activeStart={manifest['activeStart']}) -> game/plates/{plate_id}/"
    )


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
