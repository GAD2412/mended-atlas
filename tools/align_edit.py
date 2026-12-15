#!/usr/bin/env python3
"""Align model-edited images to 1200x800 and extract feathered RGBA patches + seam checks."""

from __future__ import annotations

from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
EDITS_DIR = ROOT / "tools" / "art-src" / "edits"
W, H = 1200, 800
DILATE_PX = 6
FEATHER_PX = 8
MAX_SEAM_RING_DELTA = 12.0


def rasterize_polygon(points: list[list[float]], width: int = W, height: int = H) -> np.ndarray:
    mask_img = Image.new("L", (width, height), 0)
    pts = [(float(x), float(y)) for x, y in points]
    ImageDraw.Draw(mask_img).polygon(pts, fill=255)
    return np.array(mask_img, dtype=np.uint8) > 0


def dilate_mask(mask: np.ndarray, radius: int = DILATE_PX) -> np.ndarray:
    if radius <= 0:
        return mask
    img = Image.fromarray((mask * 255).astype(np.uint8), mode="L")
    return np.array(img.filter(ImageFilter.MaxFilter(size=radius * 2 + 1)), dtype=np.uint8) > 0


def erode_mask(mask: np.ndarray, radius: int) -> np.ndarray:
    if radius <= 0:
        return mask
    img = Image.fromarray((mask * 255).astype(np.uint8), mode="L")
    return np.array(img.filter(ImageFilter.MinFilter(size=radius * 2 + 1)), dtype=np.uint8) > 0


def build_effective_mask(diff: dict) -> np.ndarray:
    poly = rasterize_polygon(diff["mask"])
    if "maskB" in diff:
        poly |= rasterize_polygon(diff["maskB"])
    return dilate_mask(poly, DILATE_PX)


def feather_inside(effective_mask: np.ndarray, feather_px: int = FEATHER_PX) -> np.ndarray:
    """Feather strictly inside effective_mask so alpha == 0 outside."""
    ys, xs = np.nonzero(effective_mask)
    if len(ys) == 0:
        return np.zeros((H, W), dtype=np.uint8)
    pad = feather_px + 4
    y0 = max(0, int(ys.min()) - pad)
    y1 = min(H, int(ys.max()) + pad + 1)
    x0 = max(0, int(xs.min()) - pad)
    x1 = min(W, int(xs.max()) + pad + 1)
    sub = effective_mask[y0:y1, x0:x1]
    img = Image.fromarray((sub * 255).astype(np.uint8), mode="L")
    # Erode by half feather then blur so ramp spans ~8 px inside effective_mask
    eroded = img.filter(ImageFilter.MinFilter(size=max(3, (feather_px // 2) * 2 + 1)))
    blurred = eroded.filter(ImageFilter.GaussianBlur(radius=max(1.0, feather_px * 0.45)))
    alpha_sub = np.where(sub, np.array(blurred, dtype=np.uint8), 0)
    out = np.zeros((H, W), dtype=np.uint8)
    out[y0:y1, x0:x1] = alpha_sub
    return out


def load_resized_edit(edit_filename: str) -> np.ndarray:
    path = EDITS_DIR / edit_filename
    if not path.exists():
        raise FileNotFoundError(f"Missing edit image: {path}")
    with Image.open(path) as im:
        rgb = im.convert("RGB")
        if rgb.size != (W, H):
            # Center-crop to 3:2 if aspect differs slightly, then Lanczos to 1200x800
            w, h = rgb.size
            target_ratio = W / H
            cur_ratio = w / h
            if abs(cur_ratio - target_ratio) > 1e-3:
                if cur_ratio > target_ratio:
                    nw = round(h * target_ratio)
                    rgb = rgb.crop(((w - nw) // 2, 0, (w - nw) // 2 + nw, h))
                else:
                    nh = round(w / target_ratio)
                    rgb = rgb.crop((0, (h - nh) // 2, w, (h - nh) // 2 + nh))
            rgb = rgb.resize((W, H), Image.Resampling.LANCZOS)
        return np.array(rgb, dtype=np.uint8)


def check_edit_seam_and_drift(
    base: np.ndarray,
    edited: np.ndarray,
    diff: dict,
    effective_mask: np.ndarray,
) -> list[str]:
    """Reject a diff if seam ring mean |Δ| > 12 or if the edited pixels barely changed."""
    errors: list[str] = []
    ring = effective_mask & ~erode_mask(effective_mask, 4)
    delta = np.abs(edited.astype(np.int16) - base.astype(np.int16))
    if np.any(ring):
        ring_mean = float(delta[ring].mean())
        if ring_mean > MAX_SEAM_RING_DELTA:
            errors.append(
                f"diff {diff['id']} ({diff.get('edit_source')}): border ring mean |Δ|={ring_mean:.1f} (> {MAX_SEAM_RING_DELTA})"
            )
    inner = rasterize_polygon(diff["mask"])
    if "maskB" in diff:
        inner |= rasterize_polygon(diff["maskB"])
    drgb = np.sqrt((delta.astype(np.float32) ** 2).sum(axis=2))
    sig = drgb > 12.0
    if int(np.count_nonzero(sig & inner)) < 400:
        errors.append(
            f"diff {diff['id']} ({diff.get('edit_source')}): only {int(np.count_nonzero(sig & inner))} changed px inside mask"
        )
    return errors


def check_batch_preservation(
    base: np.ndarray,
    edited: np.ndarray,
    batch_masks: np.ndarray,
    edit_filename: str,
) -> list[str]:
    """Warn/reject if the model dramatically altered objects outside the batch's edited masks."""
    delta = np.abs(edited.astype(np.int16) - base.astype(np.int16))
    outside = ~batch_masks
    outside_mean = float(delta[outside].mean())
    if outside_mean > 15.0:
        return [
            f"{edit_filename}: global outside-mask mean |Δ|={outside_mean:.1f} (> 15.0, model altered kept objects)"
        ]
    return []
