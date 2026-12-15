#!/usr/bin/env python3
"""Crop tools/art-src/<plateId>.png to 3:2 and resize to 1200x800 base PNGs."""

from pathlib import Path
import sys
from PIL import Image

SRC_DIR = Path(__file__).resolve().parent / "art-src"
TARGET_W, TARGET_H = 1200, 800


def normalize_plate(plate_id: str) -> Path:
    src = SRC_DIR / f"{plate_id}.png"
    if not src.exists():
        raise FileNotFoundError(f"Missing source image: {src}")
    dst = SRC_DIR / f"{plate_id}-base.png"
    with Image.open(src) as im:
        rgb = im.convert("RGB")
        w, h = rgb.size
        target_ratio = TARGET_W / TARGET_H
        cur_ratio = w / h
        if cur_ratio > target_ratio:
            new_w = round(h * target_ratio)
            left = (w - new_w) // 2
            rgb = rgb.crop((left, 0, left + new_w, h))
        elif cur_ratio < target_ratio:
            new_h = round(w / target_ratio)
            top = (h - new_h) // 2
            rgb = rgb.crop((0, top, w, top + new_h))
        out = rgb.resize((TARGET_W, TARGET_H), Image.Resampling.LANCZOS)
        out.save(dst, format="PNG")
    print(f"Normalized {src.name} ({w}x{h}) -> {dst.name} ({TARGET_W}x{TARGET_H})")
    return dst


def main() -> int:
    arg = sys.argv[1] if len(sys.argv) > 1 else "all"
    if arg == "all":
        ids = sorted(
            p.stem for p in SRC_DIR.glob("*.png") if not p.stem.endswith("-base")
        )
        if not ids:
            print("No source PNGs found in tools/art-src/", file=sys.stderr)
            return 1
    else:
        ids = [arg]
    for plate_id in ids:
        normalize_plate(plate_id)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
