// Which Battle Table layout each window size gets. No browser or server needed:
// it runs the layout tests from game.js against a stand-in matchMedia.
//
//   node tests/arena-layout-by-window-check.cjs
//
// The rule it guards: a window wider than 979px is never treated as a phone,
// however short it is, because the landscape phone CSS stops at 979px. Without
// that, a short desktop window got a shrunken board or none at all.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '../src/main/resources/static/js/game.js'), 'utf8');

function pick(name) {
  const at = src.indexOf('function ' + name + '(');
  if (at < 0) return ''; // an older game.js may not have it
  return src.slice(at, src.indexOf('\n}', at) + 2);
}
const code = ['isPhoneLandscapeLayout', 'isTabletLandscapeLayout', 'isCompactLandscapeLayout',
  'isDesktopSidebarLayout', 'isTabletPortraitDockLayout', 'isWideDeskViewport', 'isShortDeskViewport',
  'isArenaTableLayout', 'isArenaTablePhoneLayout', 'isArenaDeskLayout'].map(pick).join('\n');

function layout(w, h, tableOn) {
  const matchMedia = (query) => ({ matches: query.split(' and ').every((part) => {
    const [key, value] = part.replace(/[()]/g, '').split(':').map((x) => x.trim());
    if (key === 'orientation') return value === (w >= h ? 'landscape' : 'portrait');
    const size = key.endsWith('width') ? w : h;
    if (key.startsWith('max-')) return size <= parseFloat(value);
    if (key.startsWith('min-')) return size >= parseFloat(value);
    throw new Error('unknown media feature: ' + part);
  }) });
  const window = { matchMedia, SiegeArenaTable: { enabled: () => tableOn, phoneEnabled: () => tableOn } };
  return vm.runInNewContext(code + `;
    isArenaTablePhoneLayout() ? 'phone table' : isArenaTableLayout() ? 'table' : isArenaDeskLayout() ? 'desk'
      : isPhoneLandscapeLayout() ? 'phone classic' : isTabletLandscapeLayout() ? 'tablet' : 'stacked'`, { window });
}

const cases = [
  // width, height, table on, table off
  [390, 844, 'stacked', 'stacked'],
  [667, 375, 'phone table', 'phone classic'],
  [844, 390, 'phone table', 'phone classic'],
  [956, 440, 'phone table', 'phone classic'],
  [979, 600, 'phone table', 'phone classic'],
  [980, 600, 'tablet', 'tablet'],
  [1280, 560, 'tablet', 'tablet'],
  [1280, 600, 'tablet', 'tablet'],
  [1366, 650, 'tablet', 'tablet'],
  [1367, 600, 'desk', 'desk'],
  [1536, 600, 'desk', 'desk'],
  [1920, 500, 'desk', 'desk'],
  [1536, 730, 'table', 'desk'],
  [1920, 940, 'table', 'desk'],
];
let bad = 0;
for (const [w, h, on, off] of cases) {
  for (const [tableOn, want] of [[true, on], [false, off]]) {
    const got = layout(w, h, tableOn);
    if (got !== want) { bad++; console.log(`FAIL ${w}x${h} table ${tableOn ? 'on' : 'off'}: ${got}, expected ${want}`); }
  }
}
console.log(bad ? `${bad} problem(s)` : `ok: ${cases.length} window sizes, table on and off`);
process.exit(bad ? 1 : 0);
