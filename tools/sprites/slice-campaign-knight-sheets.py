"""Slice owner-supplied 8-dir campaign knight sheets into Bob-compatible frames.

Each walk sheet is 2048x768 (8x3 cells of 256px): columns DOWN … DOWN-LEFT,
rows idle / walk-a / walk-b. Outputs 160x200 WebP frames with a shared 128px
figure height and foot baseline at y=195, matching img/sprites/squire-bob/.

Usage:
  python3 tools/sprites/slice-campaign-knight-sheets.py ATTACHMENT_DIR OUT_ROOT [QA_DIR [only,knights]]
  then python3 tools/sprites/build-sprite-atlas.py to rebuild the per-knight atlas.webp

ATTACHMENT_DIR holds the six JPEGs (concept + walk per knight). OUT_ROOT receives
img/sprites/{pyla,ser-airek,glacia,tweeg}/ plus optional QA contact sheets under QA/.
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

DIRS = ['down', 'down-right', 'right', 'up-right', 'up', 'up-left', 'left', 'down-left']
POSES = ['idle', 'walk-a', 'walk-b']
# Floor oval + bottom grid sit below the boots on every supplied sheet.
FOOT_CLIP = 228

# (walk_sheet, concept_sheet, out_folder)
# Sheets with a label header and uneven columns: pixel boundaries of the columns and rows.
GRIDS = {
    # Pyla, Ser Airek and Glacia were first cut on the 256px lattice, which clipped heads and feet and made the walk bob.
    'pyla': {'cols': [36, 300, 557, 807, 1058, 1300, 1543, 1785, 2021], 'rows': [72, 298, 522, 750], 'top': 0, 'shadow': True},
    'ser-airek': {'cols': [16, 283, 549, 807, 1051, 1293, 1537, 1787, 2036], 'rows': [73, 306, 531, 759], 'top': 0, 'shadow': True},
    'glacia': {'cols': [35, 298, 556, 808, 1058, 1315, 1569, 1812, 2025], 'rows': [70, 297, 520, 751], 'top': 0, 'shadow': True},
    'tweeg': {'cols': [16, 289, 555, 807, 1059, 1306, 1549, 1796, 2035], 'rows': [72, 301, 523, 753], 'top': 0, 'shadow': True},
    # The generic raider (1774x887): a label column on the left and a direction header on top.
    'raider': {'cols': [161, 367, 568, 770, 967, 1165, 1364, 1560, 1763], 'rows': [159, 395, 628, 865], 'top': 0, 'oval': True},
}
# The rival squires' sheets (2048x768): a direction header on top, measured grid lines, a purple-grey floor oval.
RIVAL_GRID = {'cols': [39, 305, 565, 811, 1061, 1305, 1545, 1787, 2019], 'rows': [76, 301, 525, 747], 'top': 0, 'shadow': True}
for _rival in ('tessa', 'kellan', 'milo', 'nia'):
    GRIDS[_rival] = RIVAL_GRID

# Concept sheets whose hero is not on the left edge: explicit portrait crop (x0, y0, x1, y1).
PORTRAIT_BOX = {'tweeg': (380, 30, 725, 375), 'raider': (15, 80, 200, 255)}

KNIGHTS = [
    ('pyla-walk.jpg', 'pyla-concept.jpg', 'pyla'),
    ('airek-walk.jpg', 'airek-concept.jpg', 'ser-airek'),
    ('glacia-walk.jpg', 'glacia-concept.jpg', 'glacia'),
    ('tweeg-walk.jpg', 'tweeg-concept.jpg', 'tweeg'),
    ('raider-walk.jpg', 'raider-concept.jpg', 'raider'),
    # The rival squires (docs/STORYBOARD.md): same 8x3 layout as Bob's sheet.
    ('tessa-walk.jpg', 'tessa-concept.jpg', 'tessa'),
    ('kellan-walk.jpg', 'kellan-concept.jpg', 'kellan'),
    ('milo-walk.jpg', 'milo-concept.jpg', 'milo'),
    ('nia-walk.jpg', 'nia-concept.jpg', 'nia'),
]


def components(mask: np.ndarray):
    work = Image.fromarray(mask.astype(np.uint8)).copy()
    for y, x in zip(*np.nonzero(mask)):
        if work.getpixel((int(x), int(y))) != 1:
            continue
        ImageDraw.floodfill(work, (int(x), int(y)), 2)
        region = np.array(work) == 2
        work.paste(0, mask=Image.fromarray((region * 255).astype(np.uint8)))
        yield region


def extract_cell(sheet_rgb: np.ndarray, row: int, col: int, grid: dict | None = None) -> dict:
    # `grid` (see GRIDS) describes sheets whose cells are not a regular 256px lattice, e.g. ones with a label header.
    if grid:
        x0, x1 = grid['cols'][col], grid['cols'][col + 1]
        y0, y1 = grid['rows'][row], grid['rows'][row + 1]
        cell = sheet_rgb[y0:y1, x0:x1].copy()
        top_skip, foot_clip, shadow = grid.get('top', 0), cell.shape[0] - 3, grid.get('shadow', False)
    else:
        cell = sheet_rgb[row * 256:(row + 1) * 256, col * 256:(col + 1) * 256].copy()
        top_skip, foot_clip, shadow = 48, FOOT_CLIP, False
    h, w = cell.shape[:2]
    rgb = cell.astype(np.int16)
    dark = rgb.max(2) < 55
    walk = (rgb.min(2) > 190) & ((rgb.max(2) - rgb.min(2)) < 45)
    walk[:top_skip] = True
    walk[:, :3] = True
    walk[:, w - 3:] = True
    walk[h - 3:, :] = True
    flood = Image.fromarray(walk.astype(np.uint8)).copy()
    for x in range(w):
        for y in (0, h - 1):
            if flood.getpixel((x, y)) == 1:
                ImageDraw.floodfill(flood, (x, y), 2)
    for y in range(h):
        for x in (0, w - 1):
            if flood.getpixel((x, y)) == 1:
                ImageDraw.floodfill(flood, (x, y), 2)
    alpha = np.array(flood) != 2
    alpha[:top_skip + 4 if top_skip else 2] = False
    alpha[:, :2] = False
    alpha[:, w - 2:] = False
    alpha[foot_clip:, :] = False
    if shadow:
        # A purple-grey floor oval sits under the boots: drop those pixels in the lowest part of the figure.
        spread = rgb.max(2) - rgb.min(2)
        cand = (spread < 22) & (rgb[..., 2] >= rgb[..., 1] - 1) & (rgb.max(2) > 55) & (rgb.max(2) < 228) & alpha
        ys0 = np.nonzero(alpha.any(1))[0]
        low = ys0.min() + int((ys0.max() - ys0.min()) * 0.84)
        cand[:low] = False
        alpha &= ~cand
        # trim the thin leftovers the oval leaves at its rim
        trimmed = Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3))
        alpha &= np.array(trimmed) > 0

    if grid and grid.get('oval'):
        # A pale grey floor oval: drop light, unsaturated pixels in the lowest part of the figure (boots are dark brown).
        spread = rgb.max(2) - rgb.min(2)
        ys0 = np.nonzero(alpha.any(1))[0]
        low = ys0.min() + int((ys0.max() - ys0.min()) * 0.86)
        cand = (spread < 30) & (rgb.max(2) > 120) & alpha
        cand[:low] = False
        alpha &= ~cand
        trimmed = Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3))
        alpha &= np.array(trimmed) > 0

    kept = np.zeros_like(alpha)
    for region in components(alpha):
        if region.sum() < 800:
            continue
        if (region & dark).sum() < 120:
            continue
        kept |= region
    if not kept.any():
        raise RuntimeError(f'empty cell r{row}c{col}')
    best = None
    best_n = 0
    for region in components(kept):
        n = region.sum()
        if n > best_n:
            best, best_n = region, n
    alpha = best
    ys, xs = np.nonzero(alpha)
    y0b, y1b = int(ys.min()), int(ys.max()) + 1
    x0b, x1b = int(xs.min()), int(xs.max()) + 1
    band = alpha[y0b + int((y1b - y0b) * 0.18): y0b + int((y1b - y0b) * 0.42)]
    ax = float(np.median(np.nonzero(band)[1])) if band.any() else (x0b + x1b) / 2
    rgba = np.dstack([cell, (alpha * 255).astype(np.uint8)])
    return {'image': Image.fromarray(rgba), 'bounds': (x0b, y0b, x1b, y1b), 'ax': ax}


def export_knight(walk_path: Path, concept_path: Path, out_dir: Path, qa_dir: Path | None) -> None:
    sheet = np.array(Image.open(walk_path).convert('RGB'))
    out_dir.mkdir(parents=True, exist_ok=True)
    Image.open(walk_path).convert('RGB').save(out_dir / 'overworld-sheet.webp', quality=90, method=6)

    frames = []
    keys = []
    heights = []
    for r, pose in enumerate(POSES):
        for c, direction in enumerate(DIRS):
            frame = extract_cell(sheet, r, c, GRIDS.get(out_dir.name))
            frames.append(frame)
            keys.append(f'{direction}-{pose}')
            heights.append(frame['bounds'][3] - frame['bounds'][1])

    med = float(np.median(heights))
    scale = 128.0 / med
    contact = Image.new('RGBA', (160 * 8, 200 * 3), (236, 236, 242, 255))
    for i, (frame, key) in enumerate(zip(frames, keys)):
        x0, y0, x1, y1 = frame['bounds']
        tile = frame['image'].crop((x0, y0, x1, y1))
        sw = max(1, round(tile.width * scale))
        sh = max(1, round(tile.height * scale))
        tile = tile.resize((sw, sh), Image.Resampling.LANCZOS)
        canvas = Image.new('RGBA', (160, 200), (0, 0, 0, 0))
        ax_s = (frame['ax'] - x0) * scale
        px = int(round(80 - ax_s))
        canvas.alpha_composite(tile, (px, 195 - sh + 1))
        arr = np.array(canvas)
        ys = np.where(arr[:, :, 3] > 10)[0]
        if len(ys):
            top, bot = int(ys.min()), int(ys.max())
            fig = canvas.crop((0, top, 160, bot + 1)).resize((160, 128), Image.Resampling.LANCZOS)
            canvas = Image.new('RGBA', (160, 200), (0, 0, 0, 0))
            canvas.alpha_composite(fig, (0, 195 - 128 + 1))
        canvas.save(out_dir / f'{key}.webp', quality=90, method=6)
        contact.alpha_composite(canvas, ((i % 8) * 160, (i // 8) * 200))

    if concept_path.exists():
        concept = Image.open(concept_path).convert('RGBA')
        concept.save(out_dir / 'concept-sheet.webp', quality=90, method=6)
        w, h = concept.size
        if out_dir.name in PORTRAIT_BOX:
            portrait = concept.crop(PORTRAIT_BOX[out_dir.name])
        else:
            hero = concept.crop((0, int(h * 0.06), int(w * 0.52), int(h * 0.92)))
            portrait = hero.crop((0, 0, hero.width, int(hero.height * 0.62)))
        portrait.thumbnail((256, 256), Image.Resampling.LANCZOS)
        pad = Image.new('RGBA', (256, 256), (0, 0, 0, 0))
        pad.alpha_composite(portrait, ((256 - portrait.width) // 2, (256 - portrait.height) // 2))
        pad.save(out_dir / 'portrait.webp', quality=90, method=6)

    if qa_dir is not None:
        qa_dir.mkdir(parents=True, exist_ok=True)
        contact.save(qa_dir / f'{out_dir.name}-contact.webp', quality=90)


def main() -> None:
    if len(sys.argv) < 3:
        print(__doc__)
        sys.exit(2)
    source = Path(sys.argv[1])
    out_root = Path(sys.argv[2])
    qa = Path(sys.argv[3]) if len(sys.argv) > 3 else None
    only = set(sys.argv[4].split(',')) if len(sys.argv) > 4 else None  # e.g. "tweeg" re-slices just that knight
    for walk_name, concept_name, folder in KNIGHTS:
        if only and folder not in only:
            continue
        export_knight(source / walk_name, source / concept_name, out_root / folder, qa)
        print(folder, 'ready', flush=True)


if __name__ == '__main__':
    main()
