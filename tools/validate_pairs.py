#!/usr/bin/env python3
"""Validate runtime patch bundles and write diagnostic check contact sheets."""

from __future__ import annotations

import json
from pathlib import Path
import sys
import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
PLATES_DIR = ROOT / "tools" / "plates"
GAME_PLATES_DIR = ROOT / "game" / "plates"
CHECK_DIR = ROOT / "tools" / "out"

sys.path.insert(0, str(Path(__file__).resolve().parent))
from align_edit import H, W, build_effective_mask, dilate_mask, erode_mask, rasterize_polygon
from make_pairs import build_plate_patches, composite_patch, load_plate

MIN_CHANGED_PIXELS = 400
MIN_MEAN_DELTA_RGB = 40.0
MIN_REGION_GAP_PX = 24
MAX_SEAM_RING_DELTA = 12.0
EXPECTED_POOL = {1: 10, 2: 10, 3: 11, 4: 11, 5: 12, 6: 12}


def rect_gap(r1: list[int], r2: list[int]) -> int:
    x1, y1, w1, h1 = r1
    x2, y2, w2, h2 = r2
    dx = max(x2 - (x1 + w1), x1 - (x2 + w2), 0)
    dy = max(y2 - (y1 + h1), y1 - (y2 + h2), 0)
    return max(dx, dy) if (dx > 0 or dy > 0) else -1


def quadrant_of(rect: list[int]) -> str:
    cx = rect[0] + rect[2] / 2.0
    cy = rect[1] + rect[3] / 2.0
    return ("T" if cy < H / 2.0 else "B") + ("L" if cx < W / 2.0 else "R")


def write_check_image(
    plate_id: str,
    base_rgb: np.ndarray,
    all_patched_rgb: np.ndarray,
    manifest: dict,
) -> Path:
    CHECK_DIR.mkdir(parents=True, exist_ok=True)
    diff_mag = np.abs(base_rgb.astype(np.int16) - all_patched_rgb.astype(np.int16)).max(axis=2)
    heat = np.zeros_like(base_rgb)
    heat[..., 0] = np.clip(diff_mag * 2, 0, 255).astype(np.uint8)
    heat[..., 1] = np.clip(diff_mag // 2, 0, 255).astype(np.uint8)
    heat[..., 2] = 40

    panel_w, panel_h = 600, 400
    a_small = Image.fromarray(base_rgb).resize((panel_w, panel_h), Image.Resampling.LANCZOS)
    b_small = Image.fromarray(all_patched_rgb).resize((panel_w, panel_h), Image.Resampling.LANCZOS)
    h_small = Image.fromarray(heat).resize((panel_w, panel_h), Image.Resampling.NEAREST)

    sheet = Image.new("RGB", (panel_w * 3, panel_h), (18, 22, 32))
    sheet.paste(a_small, (0, 0))
    sheet.paste(b_small, (panel_w, 0))
    sheet.paste(h_small, (panel_w * 2, 0))

    draw = ImageDraw.Draw(sheet)
    sx, sy = panel_w / W, panel_h / H
    for d in manifest["diffs"]:
        for panel_idx, rect in enumerate((d["regionA"], d["regionB"], d["regionA"])):
            x0 = panel_idx * panel_w + int(rect[0] * sx)
            y0 = int(rect[1] * sy)
            x1 = panel_idx * panel_w + int((rect[0] + rect[2]) * sx)
            y1 = int((rect[1] + rect[3]) * sy)
            draw.rectangle([x0, y0, x1, y1], outline=(245, 200, 70), width=2)
            draw.text((x0 + 3, max(0, y0 - 11)), str(d["id"]), fill=(255, 230, 120))
        if d["regionB"] != d["regionA"]:
            x0 = panel_w * 2 + int(d["regionB"][0] * sx)
            y0 = int(d["regionB"][1] * sy)
            x1 = panel_w * 2 + int((d["regionB"][0] + d["regionB"][2]) * sx)
            y1 = int((d["regionB"][1] + d["regionB"][3]) * sy)
            draw.rectangle([x0, y0, x1, y1], outline=(100, 220, 255), width=2)

    out_path = CHECK_DIR / f"{plate_id}-check.jpg"
    sheet.save(out_path, format="JPEG", quality=88)
    return out_path


def validate_plate(plate_id: str) -> list[str]:
    errors: list[str] = []
    spec, base_png = load_plate(plate_id)
    _, _, _, align_errors = build_plate_patches(plate_id)
    errors.extend(f"{plate_id}: {e}" for e in align_errors)

    plate_dir = GAME_PLATES_DIR / plate_id
    manifest_path = plate_dir / "plate.json"
    base_webp_path = plate_dir / "base.webp"
    if not manifest_path.exists() or not base_webp_path.exists():
        errors.append(f"{plate_id}: missing plate.json or base.webp in {plate_dir}")
        return errors

    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    with Image.open(base_webp_path) as wb:
        if wb.size != (W, H):
            errors.append(f"{plate_id}: base.webp size {wb.size} != {(W, H)}")
        base_webp = np.array(wb.convert("RGB"), dtype=np.uint8)

    diffs = manifest["diffs"]
    plate_num = int("".join(ch for ch in plate_id if ch.isdigit()) or "0")
    expected_n = EXPECTED_POOL.get(plate_num)
    if expected_n and len(diffs) != expected_n:
        errors.append(f"{plate_id}: expected pool {expected_n} diffs, got {len(diffs)}")

    types_used = {d["type"] for d in diffs}
    if len(types_used) < 5:
        errors.append(f"{plate_id}: only {len(types_used)} diff types used (need >=5)")

    quads: dict[str, int] = {"TL": 0, "TR": 0, "BL": 0, "BR": 0}
    diff_masks: list[np.ndarray] = []
    diff_rect_sets: list[list[list[int]]] = []
    all_patched = base_webp.copy()

    for spec_d, man_d in zip(spec["diffs"], diffs):
        patch_path = plate_dir / man_d["patch"]["file"]
        if not patch_path.exists():
            errors.append(f"{plate_id} diff {man_d['id']}: missing patch {patch_path.name}")
            continue
        with Image.open(patch_path) as pim:
            patch_rgba = np.array(pim.convert("RGBA"), dtype=np.uint8)

        px, py = int(man_d["patch"]["x"]), int(man_d["patch"]["y"])
        ph, pw = patch_rgba.shape[:2]
        if px < 0 or py < 0 or px + pw > W or py + ph > H:
            errors.append(f"{plate_id} diff {man_d['id']}: patch bbox out of bounds")
            continue

        # Effective mask allowed for this diff
        if "edit_source" in spec_d:
            eff_mask = build_effective_mask(spec_d)
        else:
            eff_mask = rasterize_polygon(spec_d["mask"])

        diff_masks.append(eff_mask)
        # Check exported lossless patch alpha strictly confined to eff_mask
        alpha_full = np.zeros((H, W), dtype=np.uint8)
        alpha_full[py : py + ph, px : px + pw] = patch_rgba[..., 3]
        alpha_outside = int(np.count_nonzero((alpha_full > 0) & ~eff_mask))
        if alpha_outside != 0:
            errors.append(f"{plate_id} diff {man_d['id']}: {alpha_outside} alpha>0 px outside mask")

        # Lossless compositing check (same 8-bit math as canvas)
        comp_lossless = composite_patch(base_png, patch_rgba, px, py)
        delta = np.abs(comp_lossless.astype(np.int16) - base_png.astype(np.int16))
        changed = delta.max(axis=2) > 0
        outside_changed = int(np.count_nonzero(changed & ~eff_mask))
        if outside_changed != 0:
            errors.append(f"{plate_id} diff {man_d['id']}: {outside_changed} changed px outside mask")

        drgb_map = np.sqrt((delta.astype(np.float32) ** 2).sum(axis=2))
        inside_changed = (drgb_map > 10.0) & eff_mask
        px_count = int(np.count_nonzero(inside_changed))
        if px_count < MIN_CHANGED_PIXELS:
            errors.append(f"{plate_id} diff {man_d['id']}: {px_count} changed px (< {MIN_CHANGED_PIXELS})")
        if px_count > 0:
            mean_drgb = float(drgb_map[inside_changed].mean())
            if mean_drgb < MIN_MEAN_DELTA_RGB:
                errors.append(f"{plate_id} diff {man_d['id']}: mean ΔRGB={mean_drgb:.1f} (< {MIN_MEAN_DELTA_RGB})")

        # Verify regionA (and regionB for moves) each individually hold a visible change
        reg_masks = [("regionA", dilate_mask(rasterize_polygon(spec_d["mask"]), 6) & eff_mask)]
        if "maskB" in spec_d:
            reg_masks.append(("regionB", dilate_mask(rasterize_polygon(spec_d["maskB"]), 6) & eff_mask))
        for rname, rmask in reg_masks:
            rch = (drgb_map > 10.0) & rmask
            rcnt = int(np.count_nonzero(rch))
            rmean = float(drgb_map[rch].mean()) if rcnt > 0 else 0.0
            if rcnt < MIN_CHANGED_PIXELS or rmean < MIN_MEAN_DELTA_RGB:
                errors.append(
                    f"{plate_id} diff {man_d['id']} {rname}: {rcnt} changed px, mean ΔRGB={rmean:.1f} (need >=400 px & >=40.0)"
                )

        # Seam ring check on composited result
        ring = eff_mask & ~erode_mask(eff_mask, 4)
        if np.any(ring):
            ring_mean = float(delta[ring].mean())
            if ring_mean > MAX_SEAM_RING_DELTA:
                errors.append(f"{plate_id} diff {man_d['id']}: composited ring mean |Δ|={ring_mean:.1f} (> {MAX_SEAM_RING_DELTA})")

        if min(man_d["regionA"][2], man_d["regionA"][3]) < 28:
            errors.append(f"{plate_id} diff {man_d['id']}: regionA {man_d['regionA']} < 28 px")
        if min(man_d["regionB"][2], man_d["regionB"][3]) < 28:
            errors.append(f"{plate_id} diff {man_d['id']}: regionB {man_d['regionB']} < 28 px")

        quads[quadrant_of(man_d["regionA"])] += 1
        rects_this = [man_d["regionA"]] + ([man_d["regionB"]] if man_d["regionB"] != man_d["regionA"] else [])
        diff_rect_sets.append(rects_this)
        if len(rects_this) == 2 and rect_gap(rects_this[0], rects_this[1]) < MIN_REGION_GAP_PX:
            errors.append(f"{plate_id} diff {man_d['id']}: regionA/regionB gap < {MIN_REGION_GAP_PX}")

        all_patched = composite_patch(all_patched, patch_rgba, px, py)

    # Check pairwise >=24 px across all masks (effective mask bboxes) and regions in the pool
    mask_bboxes = []
    for spec_d in spec["diffs"]:
        if "maskB" in spec_d:
            m1 = rasterize_polygon(spec_d["mask"])
            m2 = rasterize_polygon(spec_d["maskB"])
            ys1, xs1 = np.nonzero(m1)
            ys2, xs2 = np.nonzero(m2)
            mask_bboxes.append([
                [int(xs1.min()), int(ys1.min()), int(xs1.max() - xs1.min() + 1), int(ys1.max() - ys1.min() + 1)],
                [int(xs2.min()), int(ys2.min()), int(xs2.max() - xs2.min() + 1), int(ys2.max() - ys2.min() + 1)],
            ])
        else:
            m = rasterize_polygon(spec_d["mask"])
            ys, xs = np.nonzero(m)
            mask_bboxes.append([
                [int(xs.min()), int(ys.min()), int(xs.max() - xs.min() + 1), int(ys.max() - ys.min() + 1)]
            ])

    for i in range(len(mask_bboxes)):
        for j in range(i + 1, len(mask_bboxes)):
            for ri in mask_bboxes[i]:
                for rj in mask_bboxes[j]:
                    gap = rect_gap(ri, rj)
                    if gap < MIN_REGION_GAP_PX:
                        errors.append(
                            f"{plate_id}: pool diff {diffs[i]['id']} & {diffs[j]['id']} gap {gap} px (< {MIN_REGION_GAP_PX})"
                        )

    for q, cnt in quads.items():
        if cnt == 0:
            errors.append(f"{plate_id}: quadrant {q} has 0 diffs")

    # WebP runtime composite check: outside union of effective masks must be strictly 0 vs base.webp
    union_mask = np.zeros((H, W), dtype=bool)
    for m in diff_masks:
        union_mask |= m
    webp_outside_delta = float(np.abs(all_patched.astype(np.int16) - base_webp.astype(np.int16))[~union_mask].mean())
    if webp_outside_delta != 0.0:
        errors.append(f"{plate_id}: runtime base.webp+patches outside-mask mean |Δ|={webp_outside_delta:.3f} (!= 0)")

    check_path = write_check_image(plate_id, base_webp, all_patched, manifest)
    status = "PASS" if not errors else "FAIL"
    print(
        f"[{status}] {plate_id}: pool={len(diffs)} types={len(types_used)} "
        f"quads={quads} webp_outside_mean={webp_outside_delta:.3f} check={check_path.relative_to(ROOT)}"
    )
    for err in errors:
        print(f"  ERROR: {err}")
    return errors


def main() -> int:
    arg = sys.argv[1] if len(sys.argv) > 1 else "all"
    ids = sorted(p.stem for p in PLATES_DIR.glob("*.json")) if arg == "all" else [arg]
    if not ids:
        print("No plate specs found in tools/plates/", file=sys.stderr)
        return 1
    all_errors: list[str] = []
    for plate_id in ids:
        all_errors.extend(validate_plate(plate_id))
    return 1 if all_errors else 0


if __name__ == "__main__":
    raise SystemExit(main())
