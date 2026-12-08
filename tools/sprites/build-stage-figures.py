#!/usr/bin/env python3
"""Full-body stage cutouts of the four SiegeKnights and Squire Bob for the campaign intro.

The per-direction frames are waist-up, so the intro used to cut the DOWN/idle cell out
of each overworld sheet at runtime with a plain backdrop flood fill. That left the
sheet's grey floor oval under the boots and stray scraps of neighbouring cells, which the
paper sticker border then outlined. This tool does the cut once, properly:
  1. flood-fill the backdrop away from the cell edges (light colours inside the figure survive),
  2. drop the pale, unsaturated floor oval in the lowest part of the figure,
  3. keep only the figure itself (the largest piece plus anything big and attached to it),
  4. trim to the figure and pad a little.

Usage: python3 tools/sprites/build-stage-figures.py
Writes src/main/resources/static/img/sprites/<id>/stage.webp
"""
import os
from collections import deque
import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SPRITES = os.path.join(ROOT, 'src', 'main', 'resources', 'static', 'img', 'sprites')
# DOWN column, idle row of each overworld sheet: [x, y, w, h], a few pixels inside the grid lines.
CELLS = {
    'pyla': [40, 76, 256, 218], 'tweeg': [20, 68, 266, 230], 'glacia': [39, 74, 255, 219],
    'ser-airek': [19, 75, 260, 226], 'squire-bob': [42, 82, 251, 211],
    # The rival squires: measured grid (see RIVAL_GRID in slice-campaign-knight-sheets.py), a few px inside the lines.
    'tessa': [42, 79, 260, 219], 'kellan': [42, 79, 260, 219], 'milo': [42, 79, 260, 219], 'nia': [42, 79, 260, 219],
}


def backdrop(rgb, alpha):
    """Pixels connected to the cell edge that match the backdrop colour (brightest corner)."""
    h, w, _ = rgb.shape
    corners = [(0, 0), (0, w - 1), (h - 1, 0), (h - 1, w - 1)]
    cy, cx = max(corners, key=lambda p: int(rgb[p].sum()))
    ref = rgb[cy, cx].astype(int)
    near = (np.abs(rgb.astype(int) - ref).sum(2) < 48) | ~alpha
    seen = np.zeros((h, w), bool)
    q = deque([(y, x) for x in range(w) for y in (0, h - 1)] + [(y, x) for y in range(h) for x in (0, w - 1)])
    while q:
        y, x = q.popleft()
        if seen[y, x] or not near[y, x]:
            continue
        seen[y, x] = True
        if y > 0: q.append((y - 1, x))
        if y < h - 1: q.append((y + 1, x))
        if x > 0: q.append((y, x - 1))
        if x < w - 1: q.append((y, x + 1))
    return seen


def pieces(mask):
    """Connected pieces of a mask (8-neighbour), largest first."""
    h, w = mask.shape
    label = np.zeros((h, w), int)
    out = []
    for sy, sx in zip(*np.nonzero(mask)):
        if label[sy, sx]:
            continue
        n = len(out) + 1
        label[sy, sx] = n
        q = deque([(sy, sx)]); size = 0
        while q:
            y, x = q.popleft(); size += 1
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    yy, xx = y + dy, x + dx
                    if 0 <= yy < h and 0 <= xx < w and mask[yy, xx] and not label[yy, xx]:
                        label[yy, xx] = n; q.append((yy, xx))
        out.append((size, n))
    out.sort(reverse=True)
    return label, out


def cut(id_):
    x, y, w, h = CELLS[id_]
    sheet = Image.open(os.path.join(SPRITES, id_, 'overworld-sheet.webp')).convert('RGBA')
    a = np.array(sheet.crop((x, y, x + w, y + h)))
    rgb, alpha = a[..., :3], a[..., 3] > 24
    keep = alpha & ~backdrop(rgb, alpha)
    # The floor oval: pale, unsaturated pixels in the lowest part of the figure (boots are darker or coloured).
    ys = np.nonzero(keep.any(1))[0]
    low = ys.min() + int((ys.max() - ys.min()) * 0.84)
    spread = rgb.max(2).astype(int) - rgb.min(2)
    oval = (spread < 30) & (rgb.max(2) > 110) & keep
    oval[:low] = False
    keep &= ~oval
    # Trim the thin rim the oval leaves behind (open = erode then dilate), only in that low band.
    opened = np.array(Image.fromarray((keep * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3))) > 0
    keep[low:] &= opened[low:]
    # Keep the figure: the largest piece and any piece at least 6% of its size (a sword or shield drawn apart).
    label, found = pieces(keep)
    big = found[0][0]
    keep = np.isin(label, [n for size, n in found if size >= big * 0.06])
    a[..., 3] = np.where(keep, a[..., 3], 0)
    im = Image.fromarray(a, 'RGBA')
    box = im.getchannel('A').getbbox()
    im = im.crop((max(0, box[0] - 4), max(0, box[1] - 4), min(w, box[2] + 4), min(h, box[3] + 2)))
    out = os.path.join(SPRITES, id_, 'stage.webp')
    im.save(out, lossless=True)
    print(id_, im.size, 'pieces kept', sum(1 for size, n in found if size >= big * 0.06), 'of', len(found))


if __name__ == '__main__':
    import sys
    for k in (sys.argv[1:] or CELLS):
        cut(k)
