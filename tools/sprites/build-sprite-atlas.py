"""Pack each 8-direction x 3-pose sprite folder into one atlas.webp (8 cols x 3 rows of 160x200).

Why: the HD-2D campaign world used 24 separate textures per character with nearest filtering, which shimmered when scaled
and swapped GPU textures every animation frame. One atlas is one request and one GPU upload, and the renderer changes
only the UV offset per frame. Colours are bled into fully transparent pixels so bilinear filtering and mipmaps never show
a pale halo around the sprite.

Columns: down, down-right, right, up-right, up, up-left, left, down-left. Rows: idle, walk-a, walk-b.

Usage: python3 tools/sprites/build-sprite-atlas.py [folder ...]   (defaults to every known walking sprite folder)
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2] / 'src/main/resources/static/img/sprites'
DIRS = ['down', 'down-right', 'right', 'up-right', 'up', 'up-left', 'left', 'down-left']
POSES = ['idle', 'walk-a', 'walk-b']
FOLDERS = ['squire-bob', 'pyla', 'ser-airek', 'glacia', 'tweeg', 'raider', 'tessa', 'kellan', 'milo', 'nia']
CW, CH = 160, 200


def bleed(rgba: np.ndarray, passes: int = 10) -> np.ndarray:
    """Spread edge colours into transparent pixels (alpha stays untouched)."""
    out = rgba.astype(np.float32)
    known = out[..., 3] > 8
    for _ in range(passes):
        if known.all():
            break
        acc = np.zeros(out.shape[:2] + (3,), np.float32)
        cnt = np.zeros(out.shape[:2], np.float32)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (1, -1), (-1, 1), (-1, -1)):
            k = np.roll(np.roll(known, dy, 0), dx, 1)
            c = np.roll(np.roll(out[..., :3], dy, 0), dx, 1)
            acc += c * k[..., None]
            cnt += k
        fill = (~known) & (cnt > 0)
        out[..., :3][fill] = acc[fill] / cnt[fill][..., None]
        known = known | fill
    return np.clip(out, 0, 255).astype(np.uint8)


def build(folder: Path) -> bool:
    atlas = Image.new('RGBA', (CW * len(DIRS), CH * len(POSES)), (0, 0, 0, 0))
    for r, pose in enumerate(POSES):
        for c, d in enumerate(DIRS):
            f = folder / f'{d}-{pose}.webp'
            if not f.exists():
                print(f'  skip {folder.name}: missing {f.name}')
                return False
            im = Image.open(f).convert('RGBA')
            if im.size != (CW, CH):
                im = im.resize((CW, CH), Image.Resampling.LANCZOS)
            atlas.paste(Image.fromarray(bleed(np.array(im))), (c * CW, r * CH))
    atlas.save(folder / 'atlas.webp', lossless=True, quality=100, method=6)
    print(f'{folder.name}: atlas.webp {(folder / "atlas.webp").stat().st_size // 1024} KB')
    return True


def main() -> None:
    names = sys.argv[1:] or FOLDERS
    for n in names:
        build(ROOT / n)


if __name__ == '__main__':
    main()
