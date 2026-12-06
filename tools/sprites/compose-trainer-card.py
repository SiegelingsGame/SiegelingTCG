"""Compose a full-card trainer image: art under the transparent windows of siegeknight-card-template.png.

The template's big window (x 54..583, y 50..630) and its translucent lower panel (down to y ~868) are transparent, so
the art shows through both, like img/knights/squire-bob-full-card.png. The art is scaled to cover the window, shifted down
by --drop pixels (so a head clears the shield emblem) and the sky above is filled by mirroring + blurring its top rows.

Usage: python3 tools/sprites/compose-trainer-card.py ART OUT_BASENAME [--drop 60] [--shift-x 0]
Writes OUT_BASENAME.png and OUT_BASENAME.webp.
"""
from __future__ import annotations

import sys
from pathlib import Path

from PIL import Image, ImageFilter

TEMPLATE = Path(__file__).resolve().parents[2] / 'src/main/resources/static/img/knights/siegeknight-card-template.png'
WIN = (54, 50, 584, 868)  # x0, y0, x1, y1 the art must cover


def main() -> None:
    args = sys.argv[1:]
    if len(args) < 2:
        print(__doc__)
        sys.exit(2)
    art = Image.open(args[0]).convert('RGB')
    out = Path(args[1])
    drop = int(args[args.index('--drop') + 1]) if '--drop' in args else 0
    shift_x = int(args[args.index('--shift-x') + 1]) if '--shift-x' in args else 0
    tpl = Image.open(TEMPLATE).convert('RGBA')
    x0, y0, x1, y1 = WIN
    ww, wh = x1 - x0, y1 - y0
    s = max(ww / art.width, (wh - drop) / art.height)
    scaled = art.resize((round(art.width * s), round(art.height * s)), Image.Resampling.LANCZOS)
    layer = Image.new('RGB', tpl.size, (0, 0, 0))
    left = x0 - (scaled.width - ww) // 2 + shift_x
    top = y0 + drop
    # sky above the art: mirror its first rows upward and blur them so the seam disappears
    if drop > 0:
        band = scaled.crop((0, 0, scaled.width, min(drop, scaled.height))).transpose(Image.Transpose.FLIP_TOP_BOTTOM)
        band = band.filter(ImageFilter.GaussianBlur(6))
        layer.paste(band, (left, top - band.height))
    layer.paste(scaled, (left, top))
    base = Image.new('RGBA', tpl.size, (0, 0, 0, 0))
    # only the window region receives art; everything else comes from the template
    mask = Image.new('L', tpl.size, 0)
    mask.paste(255, (x0, y0, x1, y1))
    base.paste(layer.convert('RGBA'), (0, 0), mask)
    base.alpha_composite(tpl)
    base.save(out.with_suffix('.png'), optimize=True)
    base.save(out.with_suffix('.webp'), quality=92, method=6)
    print('wrote', out.with_suffix('.png'), base.size)


if __name__ == '__main__':
    main()
