#!/usr/bin/env python3
"""Cut the rival squires' action animations out of their concept sheets.

Each concept sheet (1448x1086, tools/sprites/campaign-knight-source/<id>-concept.jpg) has six labelled
rows on the right: IDLE, WALK, ATTACK, CHEER, HURT, FAINTED, each with four frames. This tool finds every
frame, removes the paper backdrop and the grey floor oval (the same cut as build-stage-figures.py),
and packs the frames into one sheet with a shared scale and foot line:

  img/sprites/<id>/actions.webp   4 columns (frames) x 6 rows (actions), CW x CH cells, feet at FOOT
  img/sprites/<id>/actions.json   {cell: [w, h], foot, frames, rows: [...], fps: {...}}

The paper scenes play a row with CSS steps() (campaign.css .pp-anim). Godot: an AnimatedSprite2D whose
SpriteFrames take the same grid (hframes 4, vframes 6).

Usage: python3 tools/sprites/build-rival-actions.py [id ...]   (default: all four rivals)
"""
import json
import os
import sys

import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SRC = os.path.join(ROOT, 'tools', 'sprites', 'campaign-knight-source')
OUT = os.path.join(ROOT, 'src', 'main', 'resources', 'static', 'img', 'sprites')
sys.path.insert(0, os.path.dirname(__file__))
stage = __import__('build-stage-figures')  # backdrop flood fill + connected pieces

RIVALS = ['tessa', 'kellan', 'milo', 'nia']
ROWS = ['idle', 'walk', 'attack', 'cheer', 'hurt', 'fainted']
FPS = {'idle': 4, 'walk': 8, 'attack': 8, 'cheer': 6, 'hurt': 6, 'fainted': 5}
# The action grid sits right of the labels (x >= 840 at the sheet's 1448 px width).
X0 = 840
CW, CH, FOOT = 240, 210, 204   # cell size and foot line (px)
FIG_H = 168                    # idle figure height in the packed sheet


def runs(profile, min_gap, min_len):
    """Index ranges where profile is set, merging gaps shorter than min_gap."""
    on = np.nonzero(profile)[0]
    out = []
    for i in on:
        if out and i - out[-1][1] <= min_gap:
            out[-1][1] = i
        else:
            out.append([i, i])
    return [(a, b + 1) for a, b in out if b - a >= min_len]


def figure_mask(rgb):
    alpha = np.ones(rgb.shape[:2], bool)
    keep = ~stage.backdrop(rgb, alpha)
    return keep


def cut_frame(rgb):
    """Backdrop away, floor oval away, keep the figure (and big pieces like an attack swoosh)."""
    keep = figure_mask(rgb)
    ys = np.nonzero(keep.any(1))[0]
    if not len(ys):
        return None
    low = ys.min() + int((ys.max() - ys.min()) * 0.80)
    spread = rgb.max(2).astype(int) - rgb.min(2)
    # The floor oval is a bluish grey (~155,155,172); white soles (>230) and the paper (241,232,233) are not.
    oval = (spread < 30) & (rgb.max(2) > 110) & (rgb.max(2) < 215) & (rgb[..., 2].astype(int) >= rgb[..., 0] + 4) & keep
    oval[:low] = False
    # Paper trapped between the legs (the flood fill from the edge cannot reach it): pale and pink-tinted,
    # where white soles are neutral.
    paper = (spread < 30) & (rgb.max(2) >= 150) & (rgb[..., 0].astype(int) >= rgb[..., 2] + 4) & keep
    paper[:low] = False
    keep &= ~(oval | paper)
    label, found = stage.pieces(keep)
    if not found:
        return None
    big = found[0][0]
    # Extra pieces (an attack swoosh) stay only when they're whole: one cut off at the frame's side is the
    # neighbouring frame's effect spilling over.
    w = keep.shape[1]

    def whole(n):
        xs = np.nonzero((label == n).any(0))[0]
        return xs.min() > 1 and xs.max() < w - 2

    main = found[0][1]
    keep = np.isin(label, [n for size, n in found if n == main or (size >= big * 0.08 and whole(n))])
    return keep


def build(rid):
    sheet = Image.open(os.path.join(SRC, rid + '-concept.jpg')).convert('RGB')
    a = np.array(sheet)[:, X0:]
    mask = figure_mask(a)
    rows = runs(mask.sum(1) > 6, 10, 60)
    if len(rows) != 6:
        raise SystemExit(f'{rid}: found {len(rows)} action rows, expected 6: {rows}')
    frames = []  # per row: list of (rgba crop, foot y, x centre)
    # Frame columns: the idle row's four figures are well apart; split every row at the midpoints between them
    # (attack lunges and swooshes run into each other, so per-row detection is unreliable).
    idle_cols = runs(mask[rows[0][0]:rows[0][1]].sum(0) > 2, 14, 30)
    if len(idle_cols) != 4:
        raise SystemExit(f'{rid}: idle row has {len(idle_cols)} frames')
    centres = [(x0 + x1) / 2 for x0, x1 in idle_cols]
    edges = [0] + [int((centres[i] + centres[i + 1]) / 2) for i in range(3)] + [a.shape[1]]
    for (y0, y1) in rows:
        cols = [(edges[i], edges[i + 1]) for i in range(4)]
        row = []
        for (x0, x1) in cols:
            pad = 6
            cy0, cy1 = max(0, y0 - pad), min(a.shape[0], y1 + pad)
            cx0, cx1 = x0, x1
            rgb = a[cy0:cy1, cx0:cx1]
            keep = cut_frame(rgb)
            rgba = np.dstack([rgb, np.where(keep, 255, 0).astype(np.uint8)])
            im = Image.fromarray(rgba, 'RGBA')
            box = im.getchannel('A').getbbox()
            im = im.crop(box)
            row.append(im)
        frames.append(row)
    # One scale for the whole sheet, from the idle height, so every action matches the walk sprites.
    idle_h = float(np.median([f.height for f in frames[0]]))
    scale = FIG_H / idle_h
    out = Image.new('RGBA', (CW * 4, CH * 6))
    for r, row in enumerate(frames):
        for c, im in enumerate(row):
            w, h = max(1, round(im.width * scale)), max(1, round(im.height * scale))
            im = im.resize((w, h), Image.LANCZOS)
            if w > CW or h > FOOT:
                im.thumbnail((CW, FOOT), Image.LANCZOS)
                w, h = im.size
            out.alpha_composite(im, (c * CW + (CW - w) // 2, r * CH + FOOT - h))
    dest = os.path.join(OUT, rid)
    os.makedirs(dest, exist_ok=True)
    out.save(os.path.join(dest, 'actions.webp'), quality=88, method=6)
    meta = {'cell': [CW, CH], 'foot': FOOT, 'frames': 4, 'rows': ROWS, 'fps': FPS}
    with open(os.path.join(dest, 'actions.json'), 'w') as f:
        json.dump(meta, f, indent=2)
    print(rid, 'actions', out.size)


if __name__ == '__main__':
    for rid in (sys.argv[1:] or RIVALS):
        build(rid)
