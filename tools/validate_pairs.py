#!/usr/bin/env python3
"""Validate lossless and WebP pairs and write diagnostic check contact sheets."""

from __future__ import annotations

from pathlib import Path
import sys
import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
PLATES_DIR = ROOT / "tools" / "plates"
GAME_PLATES_DIR = ROOT / "game" / "plates"
CHECK_DIR = ROOT / "tools" / "out"

sys.path.insert(0, str(Path(__file__).resolve().parent))
from make_pairs import H, W, build_pair, load_plate

MIN_CHANGED_PIXELS = 400
MIN_MEAN_DELTA_RGB = 40.0
MIN_REGION_GAP_PX = 24
MAX_WEBP_OUTSIDE_DELTA = 2.0
EXPECTED_COUNTS = {1: 7, 2: 7, 3: 8, 4: 8, 5: 9, 6: 9}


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
    img_a: np.ndarray,
    img_b: np.ndarray,
    manifest: dict,
) -> Path:
    CHECK_DIR.mkdir(parents=True, exist_ok=True)
    diff_mag = np.abs(img_a.astype(np.int16) - img_b.astype(np.int16)).max(axis=2)
    heat = np.zeros_like(img_a)
    heat[..., 0] = np.clip(diff_mag * 2, 0, 255).astype(np.uint8)
    heat[..., 1] = np.clip(diff_mag // 2, 0, 255).astype(np.uint8)
    heat[..., 2] = 40

    panel_w, panel_h = 600, 400
    a_small = Image.fromarray(img_a).resize((panel_w, panel_h), Image.Resampling.LANCZOS)
    b_small = Image.fromarray(img_b).resize((panel_w, panel_h), Image.Resampling.LANCZOS)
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
    spec, base = load_plate(plate_id)
    img_a, img_b, diff_masks, union_mask, manifest = build_pair(spec, base)

    if img_a.shape != (H, W, 3) or img_b.shape != (H, W, 3):
        errors.append(f"{plate_id}: size mismatch A={img_a.shape} B={img_b.shape}")

    # Lossless outside-mask check: strictly zero changed pixels
    delta = np.abs(img_a.astype(np.int16) - img_b.astype(np.int16))
    changed = delta.max(axis=2) > 0
    outside_changed = int(np.count_nonzero(changed & ~union_mask))
    if outside_changed != 0:
        errors.append(f"{plate_id}: {outside_changed} changed pixels outside union of masks")

    # Per-diff checks
    diffs = manifest["diffs"]
    plate_num = int("".join(ch for ch in plate_id if ch.isdigit()) or "0")
    expected_n = EXPECTED_COUNTS.get(plate_num)
    if expected_n and len(diffs) != expected_n:
        errors.append(f"{plate_id}: expected {expected_n} diffs, got {len(diffs)}")

    types_used = {d["type"] for d in diffs}
    if len(types_used) < 5:
        errors.append(f"{plate_id}: only {len(types_used)} diff types used (need >=5)")

    quads: dict[str, int] = {"TL": 0, "TR": 0, "BL": 0, "BR": 0}
    for d, mask in zip(diffs, diff_masks):
        area_changed = changed & mask
        px_count = int(np.count_nonzero(area_changed))
        if px_count < MIN_CHANGED_PIXELS:
            errors.append(f"{plate_id} diff {d['id']}: {px_count} changed px (< {MIN_CHANGED_PIXELS})")
        if px_count > 0:
            # Euclidean RGB distance per changed pixel
            drgb = np.sqrt((delta[area_changed].astype(np.float32) ** 2).sum(axis=1))
            mean_drgb = float(drgb.mean())
            if mean_drgb < MIN_MEAN_DELTA_RGB:
                errors.append(f"{plate_id} diff {d['id']}: mean ΔRGB={mean_drgb:.1f} (< {MIN_MEAN_DELTA_RGB})")
        if min(d["regionA"][2], d["regionA"][3]) < 28:
            errors.append(f"{plate_id} diff {d['id']}: regionA {d['regionA']} smaller than 28 px")
        quads[quadrant_of(d["regionA"])] += 1

    for q, cnt in quads.items():
        if cnt > 3:
            errors.append(f"{plate_id}: quadrant {q} has {cnt} diffs (max 3)")

    # Pairwise 24 px separation check across all rects of distinct diffs
    for i in range(len(diffs)):
        rects_i = [diffs[i]["regionA"]] + ([diffs[i]["regionB"]] if diffs[i]["regionB"] != diffs[i]["regionA"] else [])
        if len(rects_i) == 2:
            gap_self = rect_gap(rects_i[0], rects_i[1])
            if gap_self < MIN_REGION_GAP_PX:
                errors.append(f"{plate_id} diff {diffs[i]['id']}: regionA/regionB gap {gap_self} px (< {MIN_REGION_GAP_PX})")
        for j in range(i + 1, len(diffs)):
            rects_j = [diffs[j]["regionA"]] + ([diffs[j]["regionB"]] if diffs[j]["regionB"] != diffs[j]["regionA"] else [])
            for ri in rects_i:
                for rj in rects_j:
                    gap = rect_gap(ri, rj)
                    if gap < MIN_REGION_GAP_PX:
                        errors.append(
                            f"{plate_id}: diff {diffs[i]['id']} and {diffs[j]['id']} gap {gap} px (< {MIN_REGION_GAP_PX})"
                        )

    # Exported WebP verification
    webp_a_path = GAME_PLATES_DIR / f"{plate_id}-a.webp"
    webp_b_path = GAME_PLATES_DIR / f"{plate_id}-b.webp"
    if not webp_a_path.exists() or not webp_b_path.exists():
        errors.append(f"{plate_id}: missing exported WebPs in game/plates/")
        outside_webp_mean = float("nan")
    else:
        with Image.open(webp_a_path) as wa, Image.open(webp_b_path) as wb:
            if wa.size != (W, H) or wb.size != (W, H):
                errors.append(f"{plate_id}: WebP sizes {wa.size} / {wb.size} != {(W, H)}")
            wa_arr = np.array(wa.convert("RGB"), dtype=np.int16)
            wb_arr = np.array(wb.convert("RGB"), dtype=np.int16)
            outside_webp_mean = float(np.abs(wa_arr - wb_arr)[~union_mask].mean())
            if outside_webp_mean >= MAX_WEBP_OUTSIDE_DELTA:
                errors.append(
                    f"{plate_id}: WebP outside-mask mean |Δ|={outside_webp_mean:.3f} (>= {MAX_WEBP_OUTSIDE_DELTA})"
                )

    check_path = write_check_image(plate_id, img_a, img_b, manifest)
    status = "PASS" if not errors else "FAIL"
    print(
        f"[{status}] {plate_id}: diffs={len(diffs)} types={len(types_used)} "
        f"quads={quads} lossless_outside_px={outside_changed} "
        f"webp_outside_mean={outside_webp_mean:.3f} check={check_path.relative_to(ROOT)}"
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
