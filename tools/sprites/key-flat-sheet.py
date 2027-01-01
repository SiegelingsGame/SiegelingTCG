"""Prepare a pose sheet drawn on a plain white or green ground for slice-atlas.py.

  python3 -I tools/sprites/key-flat-sheet.py SHEET.png OUT.png [--pockets N]
  python3 -I tools/sprites/key-flat-sheet.py SHEET.png OUT.png --green

slice-atlas.py finds backdrop as "smooth pixels reachable from the edge" and
then drops smooth art within 40 of the backdrop colour. On white that leaves a
pale fringe round every figure, and on the usual green it eats charcoal fur.
So the white reachable from the edge is repainted magenta, which no creature
is near, and the layout keys on that colour.

--pockets N also clears white patches of N px or more that dark outline walls
in (the gap between an arm and the body). Leave it off for a creature with
white of its own (eyes, fur, claws smaller than N are safe).

--green is for a chroma-green ground: every strongly green pixel is backdrop
(so gaps between wing and body clear without a pocket rule), and the green
cast on the outline next to it is taken out so no halo shows in battle. Not
for a creature that is itself saturated green (yellow-green is safe).
Prints the six row bands for the layout.
"""
import sys
import numpy as np
from PIL import Image, ImageDraw

KEY = (255, 0, 255)


def dilate(m, n=1):
    for _ in range(n):
        p = np.pad(m, 1)
        m = p[1:-1, 1:-1] | p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:]
    return m


def main():
    src, out = sys.argv[1], sys.argv[2]
    pockets = int(sys.argv[sys.argv.index('--pockets') + 1]) if '--pockets' in sys.argv else 0
    a = np.array(Image.open(src).convert('RGB')).astype(int)
    H, W = a.shape[:2]
    if '--green' in sys.argv:
        spill = a[..., 1] - np.maximum(a[..., 0], a[..., 2])
        # the ground has almost no red; a lime beak or claw does, and must stay
        low_red = a[..., 0] < 110
        bg = (spill > 70) & low_red
        for _ in range(2):
            bg |= (dilate(bg) & ~bg) & (spill > 30) & low_red
        edge = dilate(bg, 2) & ~bg & (spill > 0) & low_red
        a[..., 1][edge] = np.maximum(a[..., 0], a[..., 2])[edge]
        return finish(a, bg, out, H)
    lum, sat = a.mean(2), a.max(2) - a.min(2)
    m = Image.fromarray(((a.min(2) > 225) * 255).astype(np.uint8)).copy()
    for x in range(0, W, 3):
        for y in (0, H - 1):
            if m.getpixel((x, y)) == 255: ImageDraw.floodfill(m, (x, y), 128)
    for y in range(0, H, 3):
        for x in (0, W - 1):
            if m.getpixel((x, y)) == 255: ImageDraw.floodfill(m, (x, y), 128)
    arr = np.array(m)
    bg = arr == 128
    if pockets:
        ys, xs = np.nonzero(arr == 255)
        for y, x in zip(ys, xs):
            if m.getpixel((int(x), int(y))) != 255: continue
            ImageDraw.floodfill(m, (int(x), int(y)), 60)
            cur = np.array(m) == 60
            m.paste(30, mask=Image.fromarray((cur * 255).astype(np.uint8)))
            if cur.sum() < pockets: continue
            yy, xx = np.nonzero(cur)
            y0, y1, x0, x1 = max(0, yy.min() - 4), yy.max() + 5, max(0, xx.min() - 4), xx.max() + 5
            reg = cur[y0:y1, x0:x1]
            ring = dilate(reg, 3) & ~dilate(reg, 1)
            # a white blast core sits in yellow, a gap sits in outline
            if lum[y0:y1, x0:x1][ring].mean() < 105: bg[y0:y1, x0:x1] |= reg
    for _ in range(2):      # the anti-aliased fringe: pale, unsaturated, touching backdrop
        bg |= (dilate(bg) & ~bg) & (lum > 150) & (sat < 60)
    finish(a, bg, out, H)


def finish(a, bg, out, H):
    a[bg] = KEY
    Image.fromarray(a.astype(np.uint8)).save(out)
    rows, bands, s = (~bg).sum(1) > 2, [], None
    for y, v in enumerate(rows):
        if v and s is None: s = y
        if not v and s is not None:
            if y - s > 40: bands.append((s, y))
            s = None
    if s is not None: bands.append((s, H))
    print(bands)


main()
