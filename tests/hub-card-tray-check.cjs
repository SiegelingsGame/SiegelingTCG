// The card tray: a Siegeling shown on any hub screen opens the binder's card view in
// the shield FAB's tray, with the same two wings, and hands the FAB back when it closes.
//   HUB_BASE_URL=http://localhost:8080 node tests/hub-card-tray-check.cjs [390x844 ...]
// Needs the app running (./mvnw spring-boot:run) for the card catalog; the account, the
// events, the tables and the pack are mocked. SHOTS=dir saves screenshots.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || '/opt/node22/lib/node_modules/playwright');
const BASE = process.env.HUB_BASE_URL || 'http://localhost:8080';
const SIZES = process.argv.slice(2).length ? process.argv.slice(2) : ['390x844', '320x568', '844x390', '1440x900'];

async function run(size) {
  const [width, height] = size.split('x').map(Number);
  const out = []; let fails = 0;
  const ok = (v, name, more) => { if (!v) fails++; out.push(`${size} ${v ? 'ok  ' : 'FAIL'} ${name}${v || more === undefined ? '' : ' ' + JSON.stringify(more)}`); };
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width, height }, isMobile: width < 1000, hasTouch: width < 1000, reducedMotion: 'reduce', serviceWorkers: 'block' })).newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(9000);
  await page.addInitScript(() => localStorage.setItem('siegelingsInstallGuideDismissed.v2', '1'));

  const options = await (await fetch(BASE + '/api/game/options')).json();
  const lings = options.cardCatalog.filter(c => c.type === 'SIEGLING');
  const knight = options.trainers[0];
  // The binder opens on Fire, so the first Siegeling has to be one of those.
  const a = lings.find(x => x.element === 'FIRE' && x.rarity === 'COMMON'), [b, c] = lings.filter(x => x !== a);
  const art = '/img/siegelings-icon-256.webp';
  options.cardCatalog.forEach(x => { x.cardArtUrl = x.cardArtUrl || art; x.cardArtMode = x.cardArtMode || 'OVERLAY'; });
  options.trainers.forEach(x => { x.cardArtUrl = x.cardArtUrl || art; x.cardArtMode = 'FULL_CARD'; x.owned = true; });
  const unit = x => ({ id: x.id, name: x.name, element: x.element, rarity: x.rarity, artUrl: art });
  const later = new Date(Date.now() + 9e6).toISOString();
  const owned = {}; lings.forEach(x => { owned[x.id] = 2; });
  const progression = { unlockedDeckIds: options.decks.map(d => d.id), gold: 9000, remnants: 90000, ownedCards: owned, ownedTrainers: options.trainers.map(t => ({ id: t.id, level: 3 })) };
  const mocks = {
    '/api/game/options': options,
    '/api/auth/me': { authenticated: true, user: { id: 'u1', displayName: 'Tester', email: 't@example.test' }, progression, matchHistory: [], savedDecks: [] },
    '/api/player/progression': { progression },
    '/api/events/daily-battle': { opponentName: knight.name, knight: unit(knight), title: 'Test Land', featured: unit(a), endsAt: later },
    '/api/siege/weekly': { week: '2026-W52', endsAt: later, seed: 'ABC', knight: unit(knight), team: [a, b, c].map(unit), leaderboard: [], signedIn: true },
    '/api/match/rooms': { rooms: [{ roomId: 'ABC123', hostName: 'Host', status: 'Waiting', playerCount: 1 }] },
    '/api/siege/run/active': { runs: [{ status: 'ACTIVE', slotLabel: 'Siege', knight: unit(knight), party: [a, b].map(x => ({ id: 'c1', sourceCardId: x.id, name: x.name, element: x.element, artUrl: art, hp: 5, maxHp: 9 })) }] },
    '/api/shop/open-pack': { progression: Object.assign({ packHistory: [{ cards: [a, b, c].map(x => Object.assign({ granted: true }, x)) }] }, progression) },
    '/api/cards/holographic': { progression: Object.assign({}, progression, { remnants: 80000, holoCards: [a.id] }) }
  };
  await page.route('**/api/**', route => {
    const body = mocks[new URL(route.request().url()).pathname];
    return body ? route.fulfill({ json: body }) : route.continue();
  });

  const go = async (path, wait) => {
    try { await load(path, wait); } catch (e) { ok(false, path + ': ' + e.message.split('\n')[0]); await shot('fail' + path.replace('/', '-')); }
  };
  const load = async (path, wait) => {
    await page.goto(BASE + path, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector(wait, { state: 'attached', timeout: 15000 });
    await page.waitForFunction(() => document.documentElement.classList.contains('sn-settled'));
    await page.waitForTimeout(700);
  };
  const state = () => page.evaluate(() => {
    const seen = e => e && e.getClientRects().length && getComputedStyle(e).visibility === 'visible';
    const box = e => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
    const sheet = document.querySelector('.sg-sheet[data-sheet]'), card = sheet.querySelector('.sg-sheet-card');
    const fab = document.querySelector('.sn-fab');
    return {
      open: sheet.classList.contains('open') && seen(card), name: (card.querySelector('h3') || {}).textContent,
      wings: [...document.querySelectorAll('.sn-dock .sn-flank')].filter(seen).map(e => e.textContent.trim()),
      card: box(card), fab: fab && box(fab), face: fab && fab.className, tray: document.body.classList.contains('sg-ctray'),
      spill: [...card.querySelectorAll('h3,.sg-sheet-stats>div,.sg-sheet-tab,.sg-version,button')].filter(seen)
        .filter(e => { const r = e.getBoundingClientRect(), k = card.getBoundingClientRect(); return r.left < k.left - 1 || r.right > k.right + 1; }).map(e => e.className || e.tagName)
    };
  });
  // The real tap: at the element's middle, so anything covering it fails the check.
  const tap = async sel => { const el = page.locator(sel).first(); await el.scrollIntoViewIfNeeded(); await page.waitForTimeout(250); await el.click(); await page.waitForTimeout(450); };
  const shut = async () => { await page.click('.sg-cdock [data-sheet-close]'); await page.waitForFunction(() => getComputedStyle(document.querySelector('.sg-sheet[data-sheet]')).visibility === 'hidden'); await page.waitForTimeout(150); };
  const shot = name => process.env.SHOTS && page.screenshot({ path: `${process.env.SHOTS}/tray-${size}-${name}.png` });
  const opens = async (where, sel, name) => {
    try {
      const before = await state();
      await tap(sel);
      const s = await state();
      ok(s.open && (!name || s.name === name), `${where} opens ${name || 'a card'}`, s);
      const full = where === 'binder';
      ok(JSON.stringify(s.wings) === JSON.stringify([full ? 'Use in a deck' : 'Full details', 'Close']) && !/sn-fab-(search|player)/.test(s.face), `${where}: the tray's wings and the S`, s);
      ok(s.card.t >= 0 && s.card.l >= 0 && s.card.r <= width && s.card.b <= s.fab.b && !s.spill.length, `${where}: fits`, s);
      await shot(where.replace(/\W+/g, '-'));
      if (!full) {
        const simple = await page.evaluate(() => { const s = document.querySelector('.sg-sheet[data-sheet].open'); return { tabs: s.querySelectorAll('.sg-sheet-tab, .sg-sheet-ability').length, note: s.querySelector('.sg-sheet-note').textContent.trim(), stats: [...s.querySelectorAll('.sg-sheet-stats span')].map(e => e.textContent) }; });
        ok(!simple.tabs && simple.note && (/Health,Speed/.test(simple.stats) || /Tier/.test(simple.stats)), `${where}: starts on the simple view`, simple);
        await page.click('[data-sheet-full]'); await page.waitForTimeout(450);
        const f = await state();
        ok(f.open && f.name === s.name && await page.locator('.sg-sheet[data-sheet].open .sg-sheet-tab').count() >= 3 && f.wings.join() === 'Use in a deck,Close', `${where}: Full details`, f);
        ok(f.card.t >= 0 && f.card.b <= f.fab.b && !f.spill.length, `${where}: full view fits`, f);
      }
      await shut();
      const after = await state();
      ok(!after.open && !after.tray && JSON.stringify(after.wings) === JSON.stringify(before.wings) && after.face === before.face, `${where}: closes and gives the FAB back`, { before, after });
    } catch (e) { ok(false, `${where}: ${e.message.split('\n')[0]}`); await shot('fail-' + where.replace(/\W+/g, '-')); await page.keyboard.press('Escape'); }
  };

  await go('/events', '.sg-ev-unit[data-card]');
  // The art's own half, clear of the text beside it.
  await opens('events rival', '.sg-ev-star', a.name);
  await opens('events rival art', '.sg-ev-feature', a.name);
  await opens('events team', '.sg-ev-unit:not(.is-knight) >> nth=1', b.name);
  await opens('events knight', '.sg-ev-unit.is-knight', knight.name);
  // Closed, the tray's own wings must not sit invisibly over the screen.
  ok(await page.evaluate(() => { const f = document.querySelector('.sn-fab').getBoundingClientRect(); const e = document.elementFromPoint(f.left - 40, f.top + f.height / 2); return !e.closest('.sg-sheet'); }), 'closed tray takes no taps');
  const evw = await page.evaluate(() => { const f = document.querySelector('.sn-fab').getBoundingClientRect(); return [...document.querySelectorAll('.sg-evdock .sn-flank')].map(e => { const g = document.createRange(); g.selectNodeContents(e); const r = g.getBoundingClientRect(); return [e.textContent, e.getAttribute('href'), r.right <= f.left || r.left >= f.right]; }); });
  ok(JSON.stringify(evw) === JSON.stringify([['Main Menu', '/home', true], ['Lobbies & Tourneys', '/lobbies', true]]), 'Events wings: Main Menu | Lobbies & Tourneys, clear of the S', evw);
  await tap('.sg-ev-star');
  const small = await state(); ok(small.card.b - small.card.t < 290, 'the simple tray is small', small.card);
  await page.click('.sg-sheet[data-sheet].open [data-sheet-goto="evolution"]'); await page.waitForTimeout(400);
  ok(await page.evaluate(() => { const s = document.querySelector('.sg-sheet[data-sheet].open'); return s.dataset.view === 'full' && s.querySelector('.sg-sheet-tab.on').dataset.sheetTab === 'evolution' && s.querySelectorAll('.sg-sheet-evo-step').length > 1; }), 'the small evolution tab opens the full view on Evolution');
  await shut();
  await page.locator('.sg-ev-unit[data-card]').nth(2).focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(400);
  ok((await state()).open, 'Enter opens it'); await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  ok(!(await state()).open, 'Escape closes it');
  await tap('.sg-ev-unit:not(.is-knight)');
  await page.locator('.sn-fab').click(); await page.waitForTimeout(600);
  ok(!(await state()).open && await page.evaluate(() => document.querySelector('.sn-root').dataset.state === 'open'), 'the S puts the tray away and opens the menu');

  await go('/cards', '.sg-card-tile[data-card]');
  await opens('binder', `.sg-card-tile[data-card="${a.id}"]`, a.name);
  await tap(`.sg-card-tile[data-card="${a.id}"]`);
  await page.click('.sg-sheet-face'); await page.waitForTimeout(500);
  ok(await page.evaluate(() => { const z = document.querySelector('.sg-zoom.open'); const e = document.elementFromPoint(innerWidth / 2, innerHeight - 45); return z && z.contains(e); }), 'the full card covers the FAB and wings');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  ok((await state()).open, 'Escape leaves the full card for the tray');
  const holo = page.locator('[data-holo-buy]');
  ok(await holo.isVisible(), 'the finish button is in the tray'); await holo.click();
  ok(/confirm/i.test(await holo.textContent()), 'first tap only arms it'); await holo.click(); await page.waitForTimeout(2500);
  ok(await page.evaluate(() => document.querySelector('.sg-sheet-card').dataset.version === 'HOLO'), 'the second buys the finish'); await shot('holo');
  ok((await state()).open, 'the tray stays up'); await shut();

  await go('/home', '.sg-app');
  // Untagged scenes name nobody; the first one up does. Small phones hide the names.
  if (await page.waitForSelector('.sg-stage-caption [data-card]', { timeout: 6000 }).catch(() => null)) await opens('home scene name', '.sg-stage-caption [data-card]');
  else out.push(`${size} --   home scene name: not shown at this size`);
  for (const [label, sel, where] of [['Featured Siegelings', '.sg-feat[data-card]', 'home featured'], ['Continue Playing', '.sg-exp-pip[data-card]', 'home expedition']]) {
    const opener = page.locator(`[data-stage-panel="${label}"]`).first();
    if (!(await opener.isVisible().catch(() => false))) { out.push(`${size} --   ${where}: no shortcut at this size`); continue; }
    await opener.click(); await page.waitForTimeout(500);
    await opens(where, '.sg-stage-panel ' + sel);
    await page.click('.sg-stage-close'); await page.waitForTimeout(400);
  }
  await go('/lobbies', '.sg-lt-art'); await opens('lobby table', '.sg-lt-art');
  await go('/room', '.sg-seat-art[data-card]'); await opens('room seat', '.sg-seat-art[data-card]');
  await go('/profile', '.sg-feat[data-card]'); await opens('profile showcase', '.sg-feat[data-card]');
  await go('/decks', '.sg-ddock');
  await page.locator('.sg-ddock .sn-flank', { hasText: 'Presets' }).click(); await page.waitForTimeout(1500);
  await page.locator('[data-deck-open]:visible').first().click().catch(() => {}); await page.waitForTimeout(500);
  await opens('deck list', '[data-deck-sheet].open [data-card]');
  ok(await page.evaluate(() => Boolean(document.querySelector('[data-deck-sheet].open'))), 'closing the card returns to the deck');

  await go('/shop', '.sg-app');
  if (await page.locator('.sg-gpennant-face[data-card]').first().isVisible().catch(() => false)) await opens('shop pennant', '.sg-gpennant-face[data-card]');
  else out.push(`${size} --   shop pennant: no faces to show`);

  ok(!errors.length, 'no script errors', errors);
  await browser.close();
  console.log(out.concat(`${size} fails ${fails}`).join('\n'));
  return fails;
}

Promise.all(SIZES.map(size => run(size).catch(e => { console.log(size, 'ERR', e.message); return 1; })))
  .then(all => process.exit(all.some(Boolean) ? 1 : 0));
