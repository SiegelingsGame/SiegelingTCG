#!/usr/bin/env python3
"""Pixel-art Siege sprite sheets for the fire Siegelings, made from their own card art.

The figure is the card's cut-out art (static/img/siegelings/<id>.webp) turned into pixel art, so it is the same
creature the card shows: the ink lines are kept as one-pixel outlines and every other pixel takes the flat colour
under it. The art is one front-facing drawing, so the six poses are a cut-out puppet of that drawing, moved in whole
pixels (as tools/sprites/build-legendary-walks.py does for the title screen), not a redraw:
  * flames lick: rows of a flame region slide sideways, more toward the tip,
  * walkers lift each leg in turn, hoppers and floaters bob, tails and hems sway,
  * attack leans back then lunges, cheer jumps, hurt recoils with a flash, fainted tips over and goes dim.

Usage:
  python3 tools/sprites/build-fire-pixel-sprites.py [id ...] [--preview out.png]

Writes static/img/sprites/<id>/<id>-<pose>.webp and prints the entry js/siege-sprites.js needs for each.
"""
import json, math, os, sys
import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
STATIC = os.path.join(ROOT, 'src', 'main', 'resources', 'static')
ART = os.path.join(STATIC, 'img', 'siegelings')
OUT = os.path.join(STATIC, 'img', 'sprites')

POSES = [('idle', 8), ('walk', 8), ('attack', 6), ('cheer', 4), ('hurt', 3), ('fainted', 4)]
# Art pixels of body height by rarity: the game draws rarer Siegelings larger, so they get more pixels and the
# art pixel stays about the same size on screen across the set.
HEIGHT = {'COMMON': 64, 'UNCOMMON': 76, 'RARE': 88, 'EPIC': 100, 'LEGENDARY': 116}
SCALE = 3          # whole-pixel upscale of the strips: the game scales them smoothly, this keeps pixels square
INK = (26, 15, 20)
COLOURS = 28       # per creature, ink apart

# Measurements are fractions of the trimmed card art: x from its left, y from its TOP.
# kind: walk (legs lift in turn: split = x between the legs, hip = y where they join the body), hop, float.
# flames: (x0, y0, x1, y1, root, amp): a region that licks; root = the side it is attached by (b, t, l, r),
#         amp = how far its tip swings, as a fraction of the body height.
RIGS = {
    'emberfox': dict(rarity='COMMON', kind='hop',
                     flames=[(0.27, 0.0, 0.48, 0.2, 'b', 0.035), (0.72, 0.42, 1.0, 0.8, 'b', 0.03)]),
    'pylook': dict(rarity='COMMON', kind='float',
                   flames=[(0.1, 0.0, 0.44, 0.2, 'b', 0.035), (0.56, 0.0, 0.92, 0.2, 'b', 0.035),
                           (0.0, 0.62, 1.0, 1.0, 't', 0.05)]),
    'firsky': dict(rarity='COMMON', kind='walk', split=0.36, hip=0.8, lift=0.045,
                   flames=[(0.0, 0.0, 0.3, 0.2, 'b', 0.035), (0.44, 0.0, 0.72, 0.2, 'b', 0.035), (0.64, 0.3, 1.0, 0.72, 'b', 0.035)]),
    'hotty': dict(rarity='UNCOMMON', kind='walk', split=0.5, hip=0.78, lift=0.04,
                  flames=[(0.14, 0.0, 0.86, 0.17, 'b', 0.03), (0.0, 0.55, 0.16, 0.72, 'r', 0.02), (0.84, 0.55, 1.0, 0.72, 'l', 0.02)]),
    'pyleer': dict(rarity='RARE', kind='float',
                   flames=[(0.2, 0.0, 0.46, 0.13, 'b', 0.03), (0.66, 0.0, 0.96, 0.14, 'b', 0.03), (0.0, 0.1, 0.13, 0.3, 'b', 0.025),
                           (0.25, 0.74, 0.8, 1.0, 't', 0.035)]),
    # the two fish are drawn facing left; allies face right, so they are mirrored (their numbers are as drawn)
    'emberfin': dict(rarity='UNCOMMON', kind='float', flip=True, size=0.8,
                     flames=[(0.12, 0.0, 1.0, 0.3, 'b', 0.03), (0.45, 0.62, 1.0, 1.0, 't', 0.025)]),
    'cindergil': dict(rarity='RARE', kind='float', flip=True, size=0.75,
                      flames=[(0.5, 0.0, 0.86, 0.42, 'b', 0.03), (0.6, 0.55, 1.0, 0.9, 'l', 0.045), (0.0, 0.2, 0.3, 0.55, 'b', 0.02)]),
    'pylord': dict(rarity='LEGENDARY', kind='walk', split=0.5, hip=0.64, lift=0.05,
                   flames=[(0.26, 0.0, 0.5, 0.17, 'b', 0.03), (0.52, 0.0, 0.8, 0.17, 'b', 0.03),
                           (0.0, 0.42, 0.14, 0.7, 'r', 0.02)]),
}


def pixelate(path, h, flip=False):
    """The card art as pixel art h px tall: RGBA uint8, ink lines kept as outline pixels."""
    im = Image.open(path).convert('RGBA')
    im = im.crop(im.getbbox())
    if flip: im = im.transpose(Image.FLIP_LEFT_RIGHT)
    k = max(2, round(im.height / h))                      # whole source px per art px
    w, hh = math.ceil(im.width / k), math.ceil(im.height / k)
    pad = Image.new('RGBA', (w * k, hh * k), (0, 0, 0, 0))
    pad.paste(im, ((w * k - im.width) // 2, hh * k - im.height))
    a = np.asarray(pad).astype(np.float32).reshape(hh, k, w, k, 4)
    alpha = a[..., 3] / 255.0
    lum = (0.299 * a[..., 0] + 0.587 * a[..., 1] + 0.114 * a[..., 2]) / 255.0
    ink = (lum < 0.16) & (alpha > 0.5)
    fill = (alpha > 0.5) & ~ink
    cover = alpha.mean(axis=(1, 3))
    ink_share = ink.sum(axis=(1, 3)) / np.maximum(1, (alpha > 0.5).sum(axis=(1, 3)))
    n = np.maximum(1, fill.sum(axis=(1, 3)))[..., None]
    rgb = (a[..., :3] * fill[..., None]).sum(axis=(1, 3)) / n
    solid = cover > 0.5
    is_ink = solid & ((ink_share > 0.45) | (fill.sum(axis=(1, 3)) == 0))
    # A creature drawn in near-black (a shade, a rock giant) is mostly "ink": only lines thinner than a few cells
    # are outline, so a cell deep inside a dark mass keeps its own dark colour instead.
    out = np.zeros((hh, w, 4), np.uint8)
    out[..., :3] = np.clip(rgb, 0, 255)
    out[..., 3] = np.where(solid, 255, 0)
    dark = (a[..., :3] * ((alpha > 0.5)[..., None])).sum(axis=(1, 3)) / np.maximum(1, (alpha > 0.5).sum(axis=(1, 3)))[..., None]
    out[is_ink, :3] = np.clip(dark[is_ink], 0, 255)
    # flat colours: a small palette from the figure itself, no dither
    op = out[..., 3] > 0
    pal = Image.fromarray(out[..., :3][op].reshape(-1, 1, 3), 'RGB').quantize(COLOURS, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    out[..., :3][op] = np.asarray(pal.convert('RGB')).reshape(-1, 3)
    # the silhouette gets one ink pixel all round, whatever the art had there
    edge = op & ~(np.roll(op, 1, 0) & np.roll(op, -1, 0) & np.roll(op, 1, 1) & np.roll(op, -1, 1))
    edge[0, :] |= op[0, :]; edge[-1, :] |= op[-1, :]; edge[:, 0] |= op[:, 0]; edge[:, -1] |= op[:, -1]
    out[edge, :3] = INK
    return out


def pose_at(pose, i, n):
    c = i / n
    K = lambda a: a[min(len(a) - 1, i)]
    p = dict(c=c, x=0.0, y=0.0, lean=0.0, sx=1.0, sy=1.0, rot=0.0, flame=1.0, ph=c, stride=None, breath=0, flash=0.0, dim=0.0)
    if pose == 'idle':
        p['breath'] = 1 if i in (2, 3, 4) else 0
    elif pose == 'walk':
        p['stride'] = c
    elif pose == 'attack':       # wind up, strike, hold, recover
        p.update(x=K([0, -.07, .2, .23, .1, .02]), lean=K([0, -.1, .16, .13, .05, 0]), sy=K([1, .95, 1.04, 1, 1, 1]),
                 sx=K([1, 1.04, .97, 1, 1, 1]), flame=K([1, 1.1, 1.35, 1.3, 1.1, 1]), ph=c * 2)
    elif pose == 'cheer':
        p.update(y=K([0, .1, .15, .05]), sy=K([.94, 1.05, 1, .97]), sx=K([1.05, .96, 1, 1.02]), flame=K([1, 1.15, 1.25, 1.1]))
    elif pose == 'hurt':
        p.update(x=K([-.05, -.1, -.05]), lean=K([-.1, -.17, -.08]), sy=K([.97, .95, .98]), flame=K([.8, .7, .8]), flash=K([.55, .2, 0]))
    elif pose == 'fainted':
        p.update(rot=K([.35, .9, 1.5708, 1.5708]), x=K([-.03, -.08, -.1, -.1]), flame=K([.7, .5, .4, .35]), dim=K([.05, .12, .2, .24]), ph=c * .5)
    return p


def frame(S, rig, p, cw, ch, ax, base):
    """One frame: every destination pixel looks up where it came from in the pixel-art figure S."""
    h, w = S.shape[:2]
    Y, X = np.mgrid[0:ch, 0:cw].astype(np.float32)
    x = X - ax + 0.5 - round(p['x'] * h)           # right of the feet
    y = (ch - base) - Y - 0.5 - round(p['y'] * h)  # up from the ground
    kind = rig['kind']
    if kind == 'float':                            # hovers; a walk is a drift
        t = p['stride'] if p['stride'] is not None else p['c']
        hover = round(h * 0.1 + (1 if p['breath'] else 0) + (math.sin(2 * math.pi * t) * h * 0.02 if p['stride'] is not None else 0))
        y -= round(hover * (1 - min(1, p['rot'] / 1.5708)))
        p = dict(p, rot=p['rot'] * 0.2)           # a floater sinks to the ground and lists; it has no feet to tip over
    if p['rot']:                                   # tips over backwards about its feet, then lies on the ground
        r = p['rot']
        lift = round(w * 0.5 * math.sin(r)) if kind != 'float' else 0        # the back of the body must not sink under the floor
        y -= lift
        x, y = x * math.cos(r) - y * math.sin(r), x * math.sin(r) + y * math.cos(r)
    x = x - p['lean'] * y
    x, y = x / p['sx'], y / p['sy']
    if p['stride'] is not None:
        s = p['stride']
        if kind == 'walk':                         # each leg lifts in turn: the foot rises, the hip stays
            hip = h * (1 - rig['hip']); split = (rig['split'] - 0.5) * w
            for side, off in ((-1, 0.0), (1, 0.5)):
                q = (s + off) % 1.0
                L = round(h * rig.get('lift', 0.05) * math.sin(math.pi * (q - 0.5) * 2)) if q > 0.5 else 0
                m = ((x - split) * side > 0) & (y < hip)
                y = np.where(m, y - L * (1 - y / hip), y)
            bob = round(abs(math.sin(2 * math.pi * s)) * h * 0.015)
            y = np.where(y >= hip, y - bob, y)
            x = np.where(y >= hip, x - round(math.sin(2 * math.pi * s) * h * 0.012), x)
        elif kind == 'hop':                        # two small hops a stride, squashing as it lands
            q = (s * 2) % 1.0
            up = round(math.sin(math.pi * q) * h * 0.07)
            y = y - up
            if up == 0: y = y / 0.96
    elif p['breath']:                              # the chest and head rise one pixel
        y = np.where(y > h * 0.45, y - 1, y)
    sx = x + w / 2.0
    sy = h - y                                     # source row, from the top
    # flames: rows slide across, more toward the tip; a bigger flame is the same one stretched from its root
    for (x0, y0, x1, y1, root, amp) in rig.get('flames', []):
        X0, X1, Y0, Y1 = x0 * w, x1 * w, y0 * h, y1 * h
        f = p['flame']
        if root in 'bt':
            rooty = Y1 if root == 'b' else Y0
            d = (rooty - sy) if root == 'b' else (sy - rooty)            # distance from the root, along the flame
            inside = (sx >= X0) & (sx < X1) & (d > 0) & (d < (Y1 - Y0) * max(1, f) + 2)
            dd = d / f
            t = np.clip(dd / (Y1 - Y0), 0, 1.2)
            side = np.clip(np.minimum(sx - X0, X1 - sx) / ((X1 - X0) * 0.2), 0, 1)
            sway = np.round(side * amp * h * t ** 1.3 * np.sin(2 * math.pi * (p['ph'] + 0.13 * X0 / w) - t * 2.6))
            nsy = rooty - dd if root == 'b' else rooty + dd
            sx = np.where(inside, sx - sway, sx); sy = np.where(inside, nsy, sy)
        else:
            rootx = X1 if root == 'r' else X0
            d = (rootx - sx) if root == 'r' else (sx - rootx)
            inside = (sy >= Y0) & (sy < Y1) & (d > 0) & (d < (X1 - X0) + 2)
            t = np.clip(d / (X1 - X0), 0, 1.2)
            side = np.clip(np.minimum(sy - Y0, Y1 - sy) / ((Y1 - Y0) * 0.2), 0, 1)
            sway = np.round(side * amp * h * t ** 1.3 * np.sin(2 * math.pi * (p['ph'] + 0.13 * Y0 / h) - t * 2.6))
            sy = np.where(inside, sy - sway, sy)
    ix, iy = np.floor(sx).astype(np.int32), np.floor(sy).astype(np.int32)
    ok = (ix >= 0) & (ix < w) & (iy >= 0) & (iy < h)
    out = np.zeros((ch, cw, 4), np.uint8)
    out[ok] = S[iy[ok], ix[ok]]
    op = out[..., 3] > 0
    if p['flash']: out[..., :3][op] = (out[..., :3][op] * (1 - p['flash']) + 255 * p['flash']).astype(np.uint8)
    if p['dim']:
        g = out[..., :3][op].mean(axis=1, keepdims=True)
        out[..., :3][op] = ((out[..., :3][op] * (1 - p['dim']) + g * p['dim']) * (1 - p['dim'] * 0.6)).astype(np.uint8)
    return out


def build(cid, write=True):
    rig = RIGS[cid]
    h = round(HEIGHT[rig['rarity']] * rig.get('size', 1))
    flip = rig.get('flip', False)
    S = pixelate(os.path.join(ART, cid + '.webp'), h, flip)
    if flip:       # mirror the measurements with the art
        rig = dict(rig, flames=[(1 - x1, y0, 1 - x0, y1, {'l': 'r', 'r': 'l'}.get(root, root), amp) for (x0, y0, x1, y1, root, amp) in rig.get('flames', [])])
    h, w = S.shape[:2]
    reach = max(h, w)
    cw = int(w + reach * 0.6 + h * 0.5) // 2 * 2       # room to lunge forward and to lie down backwards
    ch = int(h * 1.44) // 2 * 2 + 4
    ax, base = int(cw * 0.52), 3
    strips = {}
    for pose, n in POSES:
        strip = np.zeros((ch, cw * n, 4), np.uint8)
        for i in range(n):
            f = frame(S, rig, pose_at(pose, i, n), cw, ch, ax, base)
            bb = Image.fromarray(f).getchannel('A').getbbox()
            if bb and (bb[0] == 0 or bb[2] == cw or bb[1] == 0): print('WARNING %s %s frame %d touches its cell edge' % (cid, pose, i))
            strip[:, i * cw:(i + 1) * cw] = f
        strips[pose] = Image.fromarray(strip)
        if write:
            os.makedirs(os.path.join(OUT, cid), exist_ok=True)
            strips[pose].resize((strip.shape[1] * SCALE, ch * SCALE), Image.NEAREST).save(
                os.path.join(OUT, cid, '%s-%s.webp' % (cid, pose)), lossless=True, method=6)
    a0 = strips['idle'].crop((0, 0, cw, ch)).getchannel('A').getbbox()
    entry = dict(w=cw * SCALE, h=ch * SCALE, fit=round((a0[3] - a0[1]) / ch, 3), base=round((ch - a0[3]) / ch, 3),
                 frames={p: n for p, n in POSES}, rarity=rig['rarity'])
    print(cid, json.dumps(entry))
    return strips, (cw, ch), S


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    preview = sys.argv[sys.argv.index('--preview') + 1] if '--preview' in sys.argv else None
    if preview: args = [a for a in args if a != preview]
    rows = []
    for cid in (args or sorted(RIGS)):
        strips, (cw, ch), S = build(cid, write=not preview)
        rows.append((cid, strips, cw, ch))
    if preview:      # a contact sheet on a mid-grey ground, 2x of the art pixel
        W = max(cw * 8 for _, _, cw, _ in rows); H = sum(ch * 6 for _, _, _, ch in rows)
        bg = Image.new('RGBA', (W, H), (70, 78, 92, 255)); y = 0
        for cid, strips, cw, ch in rows:
            for pose, _ in POSES: bg.alpha_composite(strips[pose], (0, y)); y += ch
        bg.convert('RGB').resize((W * 2, H * 2), Image.NEAREST).save(preview)
