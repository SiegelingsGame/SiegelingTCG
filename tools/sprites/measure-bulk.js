// Prints each registered sheet's `bulk`: the side of a square holding the idle body's
// painted pixels, as a share of the body's height (median over the idle frames).
// Run from src/main/resources/static:  node ../../../../tools/sprites/measure-bulk.js
// Copy the number into the sheet's entry in js/siege-sprites.js when a sheet is added or redrawn.
global.window = {}; require(process.cwd() + '/js/siege-sprites.js');
const S = window.SiegeSprites, { execFileSync } = require('child_process');
const list = Object.keys(S.sheets).map(k => [k, S.sheets[k].dir, S.sheets[k].w]);
const out = execFileSync('python3', ['-I', '-c', `
import sys,json
from PIL import Image
import numpy as np
r={}
for k,d,w in json.loads(sys.argv[1]):
    a=np.array(Image.open('.'+d+'idle.webp').convert('RGBA'))[...,3]>40
    v=[]
    for i in range(a.shape[1]//w):
        c=a[:, i*w:(i+1)*w]; ys=np.nonzero(c)[0]
        if len(ys): v.append(float(np.sqrt(c.sum()))/(ys.max()-ys.min()+1))
    r[k]=round(float(np.median(v)),2)
print(json.dumps(r))`, JSON.stringify(list)]).toString();
const m = JSON.parse(out);
Object.keys(m).forEach(k => console.log(k + ' ' + m[k]));
