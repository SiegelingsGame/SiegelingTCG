"""List likely see-through holes in the Siege sprite strips.

slice-atlas.py removes backdrop trapped between limbs, and can mistake a patch
of the creature (white fur, an eye, a tooth) for backdrop. The patch is then
fully transparent in the game. This lists the candidates; it cannot decide for
you, because a gap between two legs is also an enclosed hole. Look at each one.

    python3 tools/sprites/find-holes.py                 # every registered sheet
    python3 tools/sprites/find-holes.py fawny pylord    # only these
    python3 tools/sprites/find-holes.py --all fawny     # real-looking gaps too
    python3 tools/sprites/find-holes.py --view out fawny  # also draw each sheet

Each line: sheet pose frame, hole box (x0,y0-x1,y1 inside the frame), pixels,
and `rim`, the share of the hole's border that is NOT dark outline. Art here is
drawn with a dark outline, so a real gap is ringed by it (rim near 0) and a hole
punched in a coloured area is not (rim near 1). Lines are sorted by rim. A hole
that took a whole outlined shape, like an eye or a claw, also has a low rim:
--all and --view are for those. `LEAK?` lines are frames whose solid area is
well below the same pose's other frames, a hint that a hole broke out through
the outline and is no longer enclosed. It misses small breaks (raise --leak to
see more, at the cost of more folded-wing frames), so also look at the frames.

Needs numpy and Pillow only.
"""
import argparse
import os
import re
import sys

import numpy as np
from PIL import Image, ImageDraw

STATIC = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                      '..', '..', 'src', 'main', 'resources', 'static')
SOLID = 128      # alpha below this shows the background
DARK = 90        # brightest channel of an outline pixel


def registry():
    with open(os.path.join(STATIC, 'js', 'siege-sprites.js')) as f:
        js = f.read()
    out = {}
    for m in re.finditer(r"([\w'-]+): \{ dir: '([^']+)', w: (\d+), h: (\d+).*?frames: \{([^}]*)\}", js, re.S):
        frames = {p: int(n) for p, n in re.findall(r'(\w+): (\d+)', m[5])}
        out[m[1].strip("'")] = (m[2], int(m[3]), int(m[4]), frames)
    return out


def sweep(clear, reached):
    """Spread `reached` left to right along each run of clear pixels."""
    at = np.arange(clear.shape[1])
    last = np.maximum.accumulate(np.where(reached, at, -1), axis=1)
    wall = np.maximum.accumulate(np.where(clear, -1, at), axis=1)
    return clear & (last > wall)


def holes(alpha):
    """Every 4-connected transparent area that does not touch the frame edge."""
    clear = np.pad(alpha < SOLID, 1, constant_values=True)
    out = np.zeros_like(clear)
    out[0] = True
    size = 0
    while out.sum() != size:
        size = out.sum()
        for _ in range(4):      # the four directions, by turning the picture
            out = np.rot90(sweep(clear, out))
            clear = np.rot90(clear)
    left = {(int(y), int(x)) for y, x in zip(*np.nonzero((clear & ~out)[1:-1, 1:-1]))}
    found = []
    while left:
        stack, area = [left.pop()], []
        while stack:
            y, x = stack.pop()
            area.append((y, x))
            for spot in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                if spot in left:
                    left.remove(spot)
                    stack.append(spot)
        found.append(np.array(area))
    return found


def rim(frame, area):
    mask = np.zeros(frame.shape[:2], bool)
    mask[area[:, 0], area[:, 1]] = True
    near = np.zeros_like(mask)
    near[1:] |= mask[:-1]
    near[:-1] |= mask[1:]
    near[:, 1:] |= mask[:, :-1]
    near[:, :-1] |= mask[:, 1:]
    # Two pixels out as well: the cut leaves a blended pixel at the very edge.
    px = frame[near & ~mask][:, :3]
    return float((px.max(1) > DARK).mean()) if len(px) else 0.0


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('names', nargs='*')
    ap.add_argument('--all', action='store_true', help='also list holes ringed by outline')
    ap.add_argument('--min-rim', type=float, default=0.5)
    ap.add_argument('--min-size', type=int, default=1)
    ap.add_argument('--leak', type=float, default=0.8, help='area ratio that counts as a leak')
    ap.add_argument('--view', metavar='DIR', help='write <sheet>.png with holes in green on magenta')
    args = ap.parse_args()

    reg = registry()
    for n in args.names:
        if n not in reg:
            sys.exit('unknown sheet: ' + n)
    rows = []
    for name in args.names or reg:
        path, w, h, poses = reg[name]
        sheet = Image.new('RGB', (w * max(poses.values()), h * len(poses)), (255, 0, 255))
        for r, (pose, count) in enumerate(poses.items()):
            strip = np.array(Image.open(STATIC + path + pose + '.webp').convert('RGBA'))
            solid = [int((strip[:, i * w:(i + 1) * w, 3] >= SOLID).sum()) for i in range(count)]
            for i in range(count):
                frame = strip[:, i * w:(i + 1) * w]
                found = holes(frame[..., 3])
                # Fainted frames shrink on purpose.
                if pose != 'fainted' and solid[i] < args.leak * np.median(solid):
                    print(f'LEAK? {name} {pose} {i}: {solid[i]} solid px, pose median {int(np.median(solid))}')
                a = frame[..., 3:] / 255.0
                pic = frame[..., :3] * a + np.array([255, 0, 255]) * (1 - a)
                for area in found:
                    share = rim(frame, area)
                    pic[area[:, 0], area[:, 1]] = (0, 255, 0)
                    if len(area) >= args.min_size and (args.all or share >= args.min_rim):
                        (y0, x0), (y1, x1) = area.min(0), area.max(0)
                        rows.append((share, name, pose, i, x0, y0, x1, y1, len(area)))
                if args.view:
                    sheet.paste(Image.fromarray(pic.astype(np.uint8)), (i * w, r * h))
            ImageDraw.Draw(sheet).text((2, r * h + 1), pose, fill=(0, 0, 0))
        if args.view:
            os.makedirs(args.view, exist_ok=True)
            sheet.save(os.path.join(args.view, name + '.png'))
    for share, name, pose, i, x0, y0, x1, y1, n in sorted(rows, key=lambda t: (-t[0], t[1])):
        print(f'{name} {pose} {i}: {x0},{y0}-{x1},{y1}  {n} px  rim {share:.2f}')
    print(f'{len(rows)} candidate holes')


if __name__ == '__main__':
    main()
