#!/usr/bin/env python3
"""Builds Medic Maddi's Checkpoint-cart sprites from the two source strips.

    python3 tools/sprites/build-medic-maddi.py LOOP.png UP.png

Sources: horizontal strips of 512x600 cells on transparency.
  LOOP: 6 frames, Maddi idling behind the cart (frame 3 blinks).
  UP:   4 frames, Maddi leaning on the counter and standing up (plays once, then LOOP).

Writes to src/main/resources/static/img/sprites/medic-maddi/:
  medic-maddi-idle.webp, medic-maddi-up.webp  one strip per pose (siege-sprites style)
  sheet.webp                                  both poses, one row each
  sheet.json                                  cell size and frames per row
Cells are halved to 256x300: the intro draws her small, and that keeps the files light.
"""
import json
import os
import sys

from PIL import Image

SRC_CELL = (512, 600)
CELL = (256, 300)
POSES = [('idle', 6), ('up', 4)]
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'main', 'resources', 'static', 'img', 'sprites', 'medic-maddi')


def frames(path, count):
    strip = Image.open(path).convert('RGBA')
    sw, sh = SRC_CELL
    return [strip.crop((i * sw, 0, i * sw + sw, sh)).resize(CELL, Image.LANCZOS) for i in range(count)]


def main(loop_path, up_path):
    os.makedirs(OUT, exist_ok=True)
    rows = {'idle': frames(loop_path, 6), 'up': frames(up_path, 4)}
    w, h = CELL
    for pose, cells in rows.items():
        strip = Image.new('RGBA', (w * len(cells), h), (0, 0, 0, 0))
        for i, cell in enumerate(cells):
            strip.paste(cell, (i * w, 0))
        strip.save(os.path.join(OUT, 'medic-maddi-%s.webp' % pose), 'WEBP', quality=90, method=6)
    sheet = Image.new('RGBA', (w * max(n for _, n in POSES), h * len(POSES)), (0, 0, 0, 0))
    for r, (pose, _) in enumerate(POSES):
        for i, cell in enumerate(rows[pose]):
            sheet.paste(cell, (i * w, r * h))
    sheet.save(os.path.join(OUT, 'sheet.webp'), 'WEBP', quality=90, method=6)
    with open(os.path.join(OUT, 'sheet.json'), 'w') as f:
        json.dump({'name': 'Medic Maddi', 'cell': {'w': w, 'h': h},
                   'rows': [{'pose': pose, 'row': r, 'frames': n, 'fps': 6 if pose == 'idle' else 8}
                            for r, (pose, n) in enumerate(POSES)]}, f, indent=2)
        f.write('\n')
    print('wrote', os.path.abspath(OUT))


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
