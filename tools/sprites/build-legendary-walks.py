#!/usr/bin/env python3
"""Build walk / flight cycles for the campaign title legendaries.

Source art is each card's OVERLAY image (transparent creature art). The art is
front-facing, so the cycle is a cut-out puppet warp, not a redraw:
  * legs: the left and right leg columns lift in turn (foot rises, hip stays),
  * body: rows above the hips bob at mid-stride and sway over the planted leg,
  * arms: Pylord's arms swing against the legs,
  * Aerovane flies: wings flap around the shoulders, the body hovers, the tail sways.

Usage:
  python3 tools/sprites/build-legendary-walks.py [--fetch]
    --fetch  re-download the overlay art from the live card list first.

Writes src/main/resources/static/img/sprites/legendaries/<id>-walk.webp
(a horizontal strip of FRAMES frames) and walk.json (frame size, count, fps).
"""
import json, os, sys, urllib.request
import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SRC = os.path.join(ROOT, 'tools', 'sprites', 'legendary-source')
OUT = os.path.join(ROOT, 'src', 'main', 'resources', 'static', 'img', 'sprites', 'legendaries')
OPTIONS = 'https://siegelingstcgtesting.web.app/api/game/options'
FRAMES = 8
FRAME_H = 380  # px; the title draws them at most ~190 css px tall, so this is ~2x

# Measurements are fractions of the trimmed source (x of width, y of height).
# split: x between the left and right legs. hip/foot: leg rows. lift/bob/sway in
# fractions of frame height. Values tuned by eye against the overlay art.
RIGS = {
    'aerovane': dict(kind='fly', cx=0.47, shoulder=0.16, wing_bottom=0.62, flap=0.09,
                     hover=0.025, tail_top=0.62, tail=0.05, fps=9),
    'glaciemperor': dict(kind='walk', split=0.46, soft=0.07, hip=0.62, foot=1.0, lift=0.085,
                         bob=0.02, sway=0.008, fps=9),
    'gymstone': dict(kind='walk', split=0.46, soft=0.05, hip=0.70, foot=1.0, lift=0.075,
                     bob=0.016, sway=0.006, fps=6),
    'pylord': dict(kind='walk', split=0.52, soft=0.06, hip=0.63, foot=1.0, lift=0.085,
                   bob=0.022, sway=0.012, arms=(0.25, 0.80, 0.30, 0.63), arm_swing=0.05, fps=8),
}


def fetch():
    data = json.load(urllib.request.urlopen(OPTIONS))
    found = {}

    def walk(o):
        if isinstance(o, dict):
            i = str(o.get('id', '')).lower()
            if i in RIGS and o.get('cardArtMode') == 'OVERLAY' and o.get('cardArtUrl'):
                found[i] = o['cardArtUrl']
            for v in o.values():
                walk(v)
        elif isinstance(o, list):
            for v in o:
                walk(v)
    walk(data)
    os.makedirs(SRC, exist_ok=True)
    for i, url in found.items():
        im = Image.open(urllib.request.urlopen(url)).convert('RGBA')
        im = im.crop(im.getchannel('A').point(lambda a: 255 if a > 24 else 0).getbbox())
        im.thumbnail((1024, 1024), Image.LANCZOS)
        im.save(os.path.join(SRC, i + '.webp'), lossless=True)
        print('fetched', i, im.size)


def sample(img, sx, sy):
    """Bilinear sample a premultiplied float image at (sx, sy); outside -> clear."""
    h, w, _ = img.shape
    x0 = np.floor(sx).astype(int); y0 = np.floor(sy).astype(int)
    fx = (sx - x0)[..., None]; fy = (sy - y0)[..., None]
    out = 0
    for dy, wy in ((0, 1 - fy), (1, fy)):
        for dx, wx in ((0, 1 - fx), (1, fx)):
            xi = x0 + dx; yi = y0 + dy
            ok = ((xi >= 0) & (xi < w) & (yi >= 0) & (yi < h))[..., None]
            px = img[np.clip(yi, 0, h - 1), np.clip(xi, 0, w - 1)] * ok
            out = out + px * wx * wy
    return out


def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def frame(img, rig, p):
    h, w, _ = img.shape
    ys, xs = np.mgrid[0:h, 0:w].astype(np.float32)
    X = xs / w; Y = ys / h
    s = np.sin(2 * np.pi * p)
    dx = np.zeros_like(xs); dy = np.zeros_like(ys)  # content offset (+dy = content moves up)
    if rig['kind'] == 'walk':
        legs = smooth(rig['hip'] - 0.04, rig['hip'] + 0.04, Y)      # 0 body .. 1 legs
        ramp = np.clip((Y - rig['hip']) / (rig['foot'] - rig['hip']), 0, 1)
        right = smooth(rig['split'] - rig['soft'], rig['split'] + rig['soft'], X)
        left = 1 - right
        lift_l = max(0.0, s) * rig['lift']; lift_r = max(0.0, -s) * rig['lift']
        bob = abs(s) * rig['bob']               # body rides highest while a foot is up
        sway = s * rig['sway']                  # lean over the planted foot
        dy += bob * (1 - ramp)                  # hips carry the bob, planted feet stay
        dy += ramp * (left * lift_l + right * lift_r)
        dx += (1 - legs) * -sway                # body over the planted side
        dx += ramp * (left * lift_l - right * lift_r) * 0.35 * -1  # lifted foot tucks in
        if 'arms' in rig:
            l_edge, r_edge, top, bot = rig['arms']
            rows = smooth(top - 0.05, top + 0.05, Y) * (1 - smooth(bot - 0.02, bot + 0.06, Y))
            arm_l = 1 - smooth(l_edge - 0.04, l_edge + 0.04, X)
            arm_r = smooth(r_edge - 0.04, r_edge + 0.04, X)
            reach = np.clip((Y - top) / (bot - top), 0, 1)
            dy += rows * reach * rig['arm_swing'] * s * (arm_r - arm_l)  # counter-swing
    else:  # fly
        f = np.sin(2 * np.pi * p)
        span = np.clip((np.abs(X - rig['cx']) - rig['shoulder']) / (0.5 - rig['shoulder']), 0, 1)
        wing_rows = 1 - smooth(rig['wing_bottom'] - 0.08, rig['wing_bottom'] + 0.04, Y)
        dy += span * wing_rows * rig['flap'] * f
        dx += span * wing_rows * rig['flap'] * 0.25 * np.abs(f) * np.sign(X - rig['cx'])
        dy += rig['hover'] * np.sin(2 * np.pi * p - 0.9)
        tail = np.clip((Y - rig['tail_top']) / (1 - rig['tail_top']), 0, 1) ** 1.5
        dx += tail * rig['tail'] * np.sin(2 * np.pi * p - 1.6)
    # offsets are in frame-height units; content moved by (dx, -dy) -> sample backwards
    return sample(img, xs - dx * h, ys + dy * h)


def build(i):
    rig = RIGS[i]
    im = Image.open(os.path.join(SRC, i + '.webp')).convert('RGBA')
    pad_top = int(FRAME_H * 0.1)  # room for lifts, hover and flaps
    scale = (FRAME_H - pad_top) / im.height
    im = im.resize((round(im.width * scale), FRAME_H - pad_top), Image.LANCZOS)
    pad_x = int(im.width * 0.06)
    canvas = Image.new('RGBA', (im.width + 2 * pad_x, FRAME_H))
    canvas.alpha_composite(im, (pad_x, pad_top))
    a = np.asarray(canvas, dtype=np.float32) / 255
    pre = np.concatenate([a[..., :3] * a[..., 3:], a[..., 3:]], axis=2)
    # rig fractions refer to the art box, not the padded canvas
    h, w = FRAME_H, canvas.width
    rig = dict(rig)
    def fx(v): return (pad_x + v * im.width) / w
    def fy(v): return (pad_top + v * im.height) / h
    for k in ('split', 'cx'):
        if k in rig: rig[k] = fx(rig[k])
    for k in ('hip', 'foot', 'wing_bottom', 'tail_top'):
        if k in rig: rig[k] = fy(rig[k])
    if 'shoulder' in rig: rig['shoulder'] = rig['shoulder'] * im.width / w
    if 'arms' in rig:
        l, r, t, b = rig['arms']; rig['arms'] = (fx(l), fx(r), fy(t), fy(b))
    strip = Image.new('RGBA', (w * FRAMES, h))
    for n in range(FRAMES):
        o = frame(pre, rig, n / FRAMES)
        al = np.clip(o[..., 3:], 1e-6, 1)
        rgb = np.where(o[..., 3:] > 1e-4, o[..., :3] / al, 0)
        px = np.concatenate([rgb, o[..., 3:]], axis=2)
        strip.paste(Image.fromarray((np.clip(px, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA'), (n * w, 0))
    os.makedirs(OUT, exist_ok=True)
    strip.save(os.path.join(OUT, i + '-walk.webp'), quality=82, method=6)
    return {'w': w, 'h': h, 'frames': FRAMES, 'fps': RIGS[i]['fps'],
            'foot': round((pad_top + im.height) / h, 4)}


if __name__ == '__main__':
    if '--fetch' in sys.argv or not os.path.isdir(SRC):
        fetch()
    meta = {i: build(i) for i in RIGS}
    with open(os.path.join(OUT, 'walk.json'), 'w') as f:
        json.dump(meta, f, indent=2)
    print(json.dumps(meta))
