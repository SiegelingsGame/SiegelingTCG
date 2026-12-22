// Plays the Siege map against a REAL server, at phone, landscape and desktop sizes.
//
//   ./mvnw spring-boot:run            (in another terminal)
//   SIEGE_URL=http://localhost:8080 node tests/siege-map-navigation-check.cjs
//   SIEGE_SHOTS=/some/dir             also saves a picture of each beat
//
// Nothing is injected: the browser taps the map, the server decides. What it pins down:
//   - a face-down card never says what it is, in the page or in any response;
//   - stepping in the dark needs a tap on the card and then the red wing, pays gold once,
//     gives the boss a seal, and a reload cannot take it back or collect it twice;
//   - the lantern spends one oil, turns over exactly the cards it ringed, and is saved;
//   - a shortcut and a side road say so in their tray, and the dock counts the stops to the boss;
//   - a scout turns over one card it knows for free, once; a lit fight starts with the shield it promised;
//   - every stop is left by the dock's right wing, with nothing under the dock;
//   - every control is in the dock, 44px or more, and the page never scrolls;
//   - the keyboard and reduced motion both get through a step;
//   - in Land 2, whose rows the server counts on from Land 1, a scout, a dark step's gold and its
//     seal all land on their own cards;
//   - at the boss's table a move is picked, staked, won, lost, paid for or kept, all from the dock,
//     and nothing in any response tells the draw before the stake;
//   - on the way there, the camp shows its trader and the boss's line covers no other words.
//
//   SIEGE_SIZES=phone,desktop         only these sizes
//   SIEGE_PART=land1, land2 or table  only that part
const assert = require('assert');
const path = require('path');
const { chromium } = require('/opt/node22/lib/node_modules/playwright');

const BASE = process.env.SIEGE_URL || 'http://localhost:8080';
const SHOTS = process.env.SIEGE_SHOTS;
const SIZES = [
  { name: 'phone', width: 390, height: 844, touch: true },
  { name: 'phone-360', width: 360, height: 740, touch: true },
  { name: 'phone-320', width: 320, height: 568, touch: true, reduced: true },
  { name: 'landscape', width: 844, height: 390, touch: true },
  { name: 'desktop', width: 1920, height: 1080, keyboard: true }
];
const SIGNS = { BLADES: ['BATTLE', 'ELITE'], HEARTH: ['REST', 'BROKER', 'SMITH', 'CARAVAN'], STRANGE: ['EVENT', 'TREASURE', 'RIFT'] };

async function api(p, url, body) {
  return p.evaluate(async ([url, body]) => {
    const r = await fetch(url, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined);
    return r.json();
  }, [url, body]);
}
/** Loads the Siege page on this run. From a page of its own: the last one may still be clearing a finished run's token. */
async function openRun(p, token) {
  await p.goto(BASE + '/css/siege-board.css');
  await p.evaluate(t => localStorage.setItem('siegeToken', t), token);
  await p.goto(BASE + '/siege');
}
const state = (p, token) => api(p, '/api/siege/state?token=' + token);

/** Clears whatever stop or fight is open through the API, so the check can get back to the map. */
async function finishStop(p, token, stopAtWin) {
  const post = (u, b) => api(p, '/api/siege/' + u, Object.assign({ token }, b));
  let s = await state(p, token);
  for (let i = 0; i < 500 && s.status === 'ACTIVE'; i++) {
    const b = s.battle;
    if (stopAtWin && b && b.phase === 'WON') break;
    if (b && b.phase === 'PLAYER_INPUT') {
      const card = b.hand.filter(c => c.playable).sort((x, y) => y.value - x.value)[0];
      const foe = b.enemies.filter(e => e.alive).sort((x, y) => x.hp - y.hp)[0];
      const ally = b.allies.filter(e => e.alive).sort((x, y) => x.hp / x.maxHp - y.hp / y.maxHp)[0];
      const next = card && await post('battle/play', { cardId: card.instanceId,
        targetId: card.target === 'ENEMY_SINGLE' ? foe?.id : card.target === 'ALLY_SINGLE' ? ally?.id : null });
      s = next && !next.error ? next : await post('battle/end-turn');
    } else if (b) s = await post('continue');
    else if (s.recruit) s = await post('recruit/ack');
    else if (s.ampChoice) s = await post('level/amp', { optionId: 'skip' });
    else if ((s.pendingRewards || []).length) s = await post('reward/choose', { optionId: s.pendingRewards[0].id });
    else if (s.camp) s = await post('camp/leave');
    else if (s.broker) s = await post('broker/leave');
    else if (s.smith) s = await post('smith/leave');
    else if (s.caravan) s = await post('caravan/leave');
    else if (s.table) s = await post('table/leave');
    else if (s.map.some(n => n.reachable)) break;
    else if (s.rift) s = await post('rift/pass');
    else if (s.cache) s = await post('cache/take');
    else if (s.minigame) s = await post('minigame/giveup');
    else if (s.event) s = await post('event/choose', { optionId: s.event.options[0].id });
    else break;
    if (s.error) throw new Error('stuck: ' + s.error);
  }
  return s;
}

/** Everything the browser was told about a face-down card: its sign, and nothing that narrows it. */
function assertMasked(run) {
  const boss = run.map.filter(n => n.type === 'BOSS' && !n.cleared).sort((a, b) => a.row - b.row)[0];
  run.map.filter(n => n.type === 'HIDDEN').forEach(n => {
    // Lands past the next boss do not even show a sign.
    if (n.row > boss.row) assert.equal(n.sign, 'UNKNOWN');
    else assert.ok(SIGNS[n.sign], 'a face-down card shows one of the three signs: ' + n.sign);
    assert.deepEqual(Object.keys(n).filter(k => n[k] !== null && typeof n[k] === 'string').sort(), ['label', 'sign', 'type'],
      'a face-down card carries no other words');
    assert.ok(n.label.toUpperCase().includes(n.sign), 'its label is its sign: ' + n.label);
  });
}

async function check(browser, size) {
  const ctx = await browser.newContext({ viewport: { width: size.width, height: size.height },
    hasTouch: !!size.touch, isMobile: !!size.touch, reducedMotion: size.reduced ? 'reduce' : 'no-preference' });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  const shot = n => SHOTS ? p.screenshot({ path: path.join(SHOTS, size.name + '-' + n + '.png') }) : null;
  await p.goto(BASE + '/siege');
  const roster = await api(p, '/api/siege/roster');
  const run = await api(p, '/api/siege/run/new', { knightId: 'squire-bob',
    sieglingIds: roster.siegelings.filter(s => s.expeditionStarter).slice(0, 2).map(s => s.id) });
  assert.ok(run.token, 'a run starts: ' + JSON.stringify(run).slice(0, 200));
  const token = run.token;
  assertMasked(run);
  assert.ok(run.map.some(n => n.type === 'HIDDEN'));

  const openMap = async () => {
    await openRun(p, token);
    await p.click('#resumeContinueBtn');
    await p.waitForFunction(() => document.body.dataset.screen === 'mapScreen');
    await p.waitForTimeout(700);
  };
  const tap = async id => {
    const card = p.locator('.map-node-g[data-node-id="' + id + '"]');
    if (size.keyboard) { await card.focus(); await p.keyboard.press('Enter'); }
    else await card.dispatchEvent('click');
    await p.locator('#nodeTravelBtn').waitFor();
    await p.waitForTimeout(400);
  };
  const tidy = async at => {
    // A wing just pressed is still easing back to its full size.
    await p.waitForFunction(() => !document.getAnimations().some(a => a instanceof CSSTransition && a.playState === 'running' && a.effect.target.closest('.shield-nav, .sn-dock, .sn-flank')), null, { timeout: 3000 }).catch(() => {});
    const bad = await p.evaluate(() => {
      const out = [];
      if (document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight) out.push('page scrolls');
      ['#sfabItemsBtn', '#sfabKeyBtn', '.sn-fab', '#detailBackBtn', '#nodeTravelBtn', '#lanternLightBtn', '#sfabLantern', '#mapWatcher', '.map-node-g.reachable'].forEach(sel => {
        document.querySelectorAll(sel).forEach(n => {
          if (n.checkVisibility && !n.checkVisibility({ visibilityProperty: true })) return;
          // A chip may look smaller than its target; ::before carries the rest.
          const b = n.getBoundingClientRect(), pad = getComputedStyle(n, '::before');
          const h = Math.max(b.height, pad.content !== 'none' ? parseFloat(pad.height) || 0 : 0);
          if (b.width < 43.5 || h < 43.5) out.push(sel + ' ' + b.width.toFixed(0) + 'x' + h.toFixed(0));
          if (sel[0] === '#' && (b.left < -1 || b.right > innerWidth + 1 || b.bottom > innerHeight + 1)) out.push(sel + ' off screen');
        });
      });
      return out;
    });
    assert.deepEqual(bad, [], size.name + ' ' + at);
  };

  await openMap();
  await tidy('at rest');
  await shot('rest');
  const covered = await p.evaluate(() => Array.from(document.querySelectorAll('.map-node-g.reachable')).filter(g => {
    const b = g.getBoundingClientRect(), hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
    return !hit || !g.contains(hit);
  }).map(g => g.getAttribute('aria-label')));
  assert.deepEqual(covered, [], 'every open card can be tapped');
  assert.match(await p.locator('#sfabMapHint').textContent(), /Boss in \d+( to \d+)? stops/, 'the dock says how far the boss is');
  // The first row is face-up, so nobody is asked to gamble before they have seen the table.
  const first = run.map.filter(n => n.reachable);
  assert.ok(first.every(n => n.type !== 'HIDDEN'));
  await tap(first[0].id);
  await shot('preview');
  await p.click('#nodeTravelBtn');
  await p.waitForFunction(() => document.body.dataset.screen !== 'mapScreen', null, { timeout: 15000 });
  let s = await finishStop(p, token);
  assert.equal(s.status, 'ACTIVE', 'the opening fight is won');
  assertMasked(s);

  await openMap();
  // ---- roads of another length say so before they are taken
  const at = s.map.find(n => n.current);
  for (const n of s.map.filter(n => n.reachable && n.row - at.row !== 1)) {
    await tap(n.id);
    assert.match(await p.locator('#nodePreview').textContent(), n.row === at.row ? /Side road: 1 stop more/ : /Shortcut: skips 1 stop[^]*give up/);
    if (n.row === at.row && n.type === 'HIDDEN') {
      assert.match(await p.locator('.sfab-deal .is-cost').textContent(), /gains\s*Nothing/, 'the boss cannot see a side road');
      await shot('side-road');
    }
    await tidy('road tray');
    await p.click('#nodeBackBtn');
    await p.waitForTimeout(300);
  }

  // ---- a scout
  const reader = s.lantern.readers[0];
  if (reader) {
    const oil = s.lantern.oil;
    await tap(reader.nodeId);
    await tidy('scout tray');
    const look = await p.evaluate(() => ['previewLightBtn', 'previewScoutBtn'].map(id => document.getElementById(id).getBoundingClientRect()).map(b => [b.top, b.height]));
    assert.equal(look[0][0], look[1][0], 'the light and the scout share a row');
    assert.ok(look.every(b => b[1] >= 44), 'and both can be tapped');
    await shot('scout-tray');
    await p.click('#previewScoutBtn');
    await p.waitForFunction(id => !document.querySelector('.map-node-g[data-node-id="' + id + '"]').classList.contains('face-down'), reader.nodeId, { timeout: 8000 });
    await p.locator('#nodeTravelBtn').waitFor();
    s = await state(p, token);
    assertMasked(s);
    assert.equal(s.lantern.oil, oil, 'a scout costs no oil');
    assert.equal(s.watcher.seals, 0, 'and gives no seal');
    assert.equal(s.lantern.readers.length, 0, 'once a Land');
    const twice = await api(p, '/api/siege/lantern/scout', { token, nodeId: reader.nodeId });
    assert.ok(twice.error || twice.message, 'the server refuses a second scout');
    await p.click('#nodeBackBtn');
    await p.waitForTimeout(300);
    if (!s.map.some(n => n.reachable && n.type === 'HIDDEN')) { console.log('    (' + size.name + ': the scout read the only dark card, so no dark step)'); }
  }

  // ---- a step in the dark
  // A scout may have turned over the only dark card ahead: then walk on until there is another. Side roads are the exception.
  const ahead = s => n => n.reachable && n.type === 'HIDDEN' && n.row > s.map.find(m => m.current).row;
  while (s.status === 'ACTIVE' && !s.map.some(ahead(s))) {
    await api(p, '/api/siege/node/enter', { token, nodeId: s.map.find(n => n.reachable).id });
    s = await finishStop(p, token);
    await openMap();
  }
  const dark = s.map.find(ahead(s));
  const label = await p.locator('.map-node-g[data-node-id="' + dark.id + '"]').getAttribute('aria-label');
  assert.match(label, /face-down/i);
  assert.ok(label.toUpperCase().includes(dark.sign), 'the card states its sign to a screen reader: ' + label);
  await tap(dark.id);
  // A second tap must not travel: only the red wing does.
  await p.locator('.map-node-g[data-node-id="' + dark.id + '"]').dispatchEvent('click');
  await p.waitForTimeout(200);
  assert.equal((await state(p, token)).currentNodeId, s.currentNodeId, 'tapping a dark card twice does not step in');
  if (!await p.locator('#nodeTravelBtn').isVisible()) await tap(dark.id);
  await tidy('dark step tray');
  await shot('dark-warning');
  const goldBefore = s.gold, pay = s.lantern.darkGold;
  await p.click('#nodeTravelBtn');
  await p.waitForFunction(() => document.body.dataset.screen !== 'mapScreen', null, { timeout: 15000 });
  s = await state(p, token);
  assert.equal(s.gold, goldBefore + pay, 'the bounty is paid at once');
  assert.equal(s.watcher.seals, 1, 'the boss takes a seal: ' + s.watcher.seals);
  assert.equal(s.map.filter(n => n.sealed).length, 1, 'which seals a stop');
  assert.ok(SIGNS[dark.sign].includes(s.map.find(n => n.id === dark.id).type), 'the card kept its sign\'s promise');
  // ---- the stop wears the map's dock, and its way on is not under anything
  if (!s.battle) {
    await p.waitForTimeout(700);
    const dock = await p.evaluate(() => {
      const wings = Array.from(document.querySelectorAll('#mapDock > .sn-flank')).filter(n => n.checkVisibility({ visibilityProperty: true }));
      const hidden = wings.filter(n => { const b = n.getBoundingClientRect(), h = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return !h || !n.contains(h); });
      return { wings: wings.length, hidden: hidden.map(n => n.id), gold: document.getElementById('sfabGold').textContent };
    });
    assert.equal(dock.wings, 2, 'a stop has two wings on ' + await p.evaluate(() => document.body.dataset.screen));
    assert.deepEqual(dock.hidden, []);
    assert.ok(dock.gold.includes(String(s.gold)), 'the rim counts the gold');
    await tidy('at a stop');
    await shot('stop');
  }
  // Quitting now and coming back must find the same card, and no second bounty.
  await p.reload();
  const again = await state(p, token);
  assert.equal(again.gold, s.gold);
  assert.equal(again.currentNodeId, s.currentNodeId);
  const replay = await api(p, '/api/siege/node/enter', { token, nodeId: dark.id });
  assert.ok(replay.error || replay.gold === s.gold, 'entering it again pays nothing');
  s = await finishStop(p, token);

  // ---- the lantern
  if (s.status === 'ACTIVE' && s.lantern && s.lantern.canLight) {
    await openMap();
    await tidy('sealed table');
    await shot('sealed');
    await p.click('#sfabLantern');
    await p.locator('#lanternLightBtn').waitFor();
    await p.waitForTimeout(400);
    await tidy('lantern tray');
    await shot('lantern');
    const lit = p.waitForResponse(r => r.url().includes('/api/siege/lantern/light'));
    await p.click('#lanternLightBtn');
    const after = await (await lit).json();
    await p.waitForTimeout(size.reduced ? 300 : 1800);
    await shot('lit');
    // A Pathfinder in the warband lights the way once a Land for free.
    assert.equal(after.lantern.oil, s.lantern.oil - (s.lantern.scout ? 0 : 1), 'one light costs one oil');
    const turned = after.map.filter(n => n.type !== 'HIDDEN' && s.map.find(o => o.id === n.id).type === 'HIDDEN').map(n => n.id).sort();
    assert.deepEqual(turned, s.lantern.reach.slice().sort(), 'it turns over the cards it ringed');
    assertMasked(after);
    assert.equal(await p.locator('.map-node-g.face-down').count(), after.map.filter(n => n.type === 'HIDDEN' && n.sign !== 'UNKNOWN').length, 'the board shows what the server says');
    const kept = await state(p, token);
    assert.equal(kept.lantern.oil, after.lantern.oil, 'the spent oil is saved');

    // ---- a fight the lantern showed
    const shown = after.map.find(n => n.reachable && n.lit);
    if (shown) {
      await tap(shown.id);
      assert.match(await p.locator('#nodePreview').textContent(), /Lit: you[^]* start(s)? with \d+ shield/);
      await p.click('#nodeBackBtn');
      await p.waitForTimeout(300);
    }

    // ---- the boss across the table
    await p.click('#mapWatcher');
    await p.waitForTimeout(400);
    assert.ok((await p.locator('#mapMenu').textContent()).includes(after.watcher.name));
    await tidy('watcher tray');
    await shot('watcher');
    await p.click('#detailCloseBtn');
    if (shown) {
      const fight = await api(p, '/api/siege/node/enter', { token, nodeId: shown.id });
      const living = fight.battle.allies.filter(a => a.alive);
      assert.ok(living.length && living.every(a => a.shield >= after.lantern.fightShield), 'everyone standing starts with the shield');
    }
  }
  assert.deepEqual(errors, [], 'no page errors');
  await ctx.close();
  console.log('ok  ' + size.name + ' ' + size.width + 'x' + size.height);
}

/**
 * Lets the API walk the run on, all inside the page so a Land takes seconds, until the open road
 * holds a stop `want` accepts. Gives back that state, or null when the run was lost on the way.
 */
async function walkUntil(p, token, want) {
  for (let i = 0; i < 40; i++) {
    const s = await finishStop(p, token);
    // No open road means a fight that finishStop gave up on: the next run will do.
    if (s.status !== 'ACTIVE' || !s.map.some(n => n.reachable)) return null;
    if (want(s)) return s;
    // Healing first: a lost run only costs time.
    const open = s.map.filter(n => n.reachable), hurt = s.party.some(a => !a.alive || a.hp < a.maxHp * 0.6);
    const next = (hurt && open.find(n => n.type === 'REST' || n.sign === 'HEARTH')) || open.find(n => !n.sealed) || open[0];
    await api(p, '/api/siege/node/enter', { token, nodeId: next.id });
  }
  return null;
}

/** Land 2: the same map, but the server's rows no longer start at 0. */
async function checkSecondLand(browser, size) {
  const ctx = await browser.newContext({ viewport: { width: size.width, height: size.height }, hasTouch: !!size.touch, isMobile: !!size.touch });
  const p = await ctx.newPage();
  const errors = [], wrong = [];
  // Getting here takes a whole Land, so every beat is tried before the check fails.
  const expect = (ok, what) => { if (!ok) wrong.push(what); };
  p.on('pageerror', e => errors.push(e.message));
  const shot = n => SHOTS ? p.screenshot({ path: path.join(SHOTS, size.name + '-' + n + '.png') }) : null;
  await p.goto(BASE + '/siege');
  const roster = await api(p, '/api/siege/roster');
  const seen = { camp: false, boss: false, scout: false, dark: false, seal: false };
  const openPage = async (token, screen) => {
    await openRun(p, token);
    await p.click('#resumeContinueBtn');
    await p.waitForFunction(k => document.body.dataset.screen === k, screen);
    await p.waitForTimeout(700);
  };
  const tapCard = async id => {
    await p.locator('.map-node-g[data-node-id="' + id + '"]').dispatchEvent('click');
    await p.locator('#nodeTravelBtn').waitFor();
    await p.waitForTimeout(400);
  };
  for (let run = 0; run < 6 && Object.values(seen).includes(false); run++) {
    const token = (await api(p, '/api/siege/run/new', { knightId: 'squire-bob',
      sieglingIds: roster.siegelings.filter(s => s.expeditionStarter).slice(0, 2).map(s => s.id) })).token;
    const land = s => s.landSegment || 0;
    let s = await walkUntil(p, token, s => land(s) === 1 || s.map.some(n => n.reachable && n.type === 'REST') || s.map.some(n => n.reachable && n.type === 'BOSS'));
    // ---- a camp: whoever is trading there is in sight
    if (s && !seen.camp && s.map.some(n => n.reachable && n.type === 'REST')) {
      const camp = await api(p, '/api/siege/node/enter', { token, nodeId: s.map.find(n => n.reachable && n.type === 'REST').id });
      if (camp.camp.options.some(o => /^SHOP_/.test(o.kind))) {
        await openPage(token, 'campScreen');
        await shot('camp');
        const out = await p.evaluate(() => Array.from(document.querySelectorAll('.camp-service-card')).filter(n => {
          const b = n.getBoundingClientRect();
          return b.left < -1 || b.right > innerWidth + 1 || b.bottom > document.getElementById('sfabItemsBtn').getBoundingClientRect().top + 1;
        }).map(n => n.getAttribute('aria-label')));
        expect(!out.length, 'the camp shows its trader and broker without a swipe: ' + out);
        seen.camp = true;
      }
    }
    // ---- the boss opens its fight
    s = s && await walkUntil(p, token, s => land(s) === 1 || s.map.some(n => n.reachable && n.type === 'BOSS'));
    if (s && land(s) === 0 && !seen.boss) {
      await openPage(token, 'mapScreen');
      await tapCard(s.map.find(n => n.reachable && n.type === 'BOSS').id);
      const down = s.party.filter(a => !a.alive).length, tray = await p.locator('#nodePreview').textContent();
      expect(new RegExp(down + ' of ' + s.party.length + ' Siegelings down').test(tray) === down > 0, 'the boss\'s tray counts the fallen (' + down + '): ' + tray);
      await p.evaluate(() => {
        window.__hits = {}; window.__said = '';
        const words = n => { const r = document.createRange(); r.selectNodeContents(n); return r.getBoundingClientRect(); };
        const over = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
        (function look() {
          const line = document.querySelector('.boss-says, .action-banner.is-boss.show'), banner = document.querySelector('.action-banner.show');
          if (line) {
            window.__said = line.textContent;
            const box = line.getBoundingClientRect();
            if (banner && banner !== line && over(box, banner.getBoundingClientRect())) window.__hits['battle text'] = 1;
            document.querySelectorAll('.sp-name, .sp-hp').forEach(n => { if (over(box, words(n))) window.__hits[n.textContent] = 1; });
          }
          const mask = document.querySelector('.sp-mask .mw-mask');
          if (mask && over(mask.getBoundingClientRect(), words(mask.closest('.sprite').querySelector('.sp-name')))) window.__hits['its own name'] = 1;
          requestAnimationFrame(look);
        })();
      });
      await p.click('#nodeTravelBtn');
      await p.waitForFunction(() => window.__said, null, { timeout: 15000 });
      await p.waitForTimeout(500);
      await shot('boss-line');
      await p.waitForTimeout(3500);
      const hits = await p.evaluate(() => Object.keys(window.__hits));
      expect(!hits.length, 'the boss\'s line and mask cover no other words: ' + hits);
      seen.boss = true;
    }
    s = s && await walkUntil(p, token, s => land(s) === 1 && s.map.some(n => n.current && n.row >= 8));
    // From here every step may be the scout, the dark step, or both.
    for (let step = 0; s && land(s) === 1 && step < 6 && !(seen.scout && seen.dark && seen.seal); step++) {
      const reader = !seen.scout && s.lantern && s.lantern.readers[0];
      if (reader) {
        await openPage(token, 'mapScreen');
        await tapCard(reader.nodeId);
        // The card starts to turn as the Siegeling lands: the two have to be in the same place.
        await p.evaluate(id => {
          const card = document.querySelector('.map-node-g[data-node-id="' + id + '"]');
          new MutationObserver((list, me) => {
            if (!card.classList.contains('is-turning')) return;
            me.disconnect();
            const a = document.querySelector('.board-scout').getBoundingClientRect(), z = card.querySelector('.bc-flip').getBoundingClientRect();
            window.__scout = { x: a.left + a.width / 2 - z.left - z.width / 2, y: a.top + a.height / 2 - z.top - z.height / 2, w: z.width, h: z.height };
          }).observe(card, { attributes: true, attributeFilter: ['class'] });
        }, reader.nodeId);
        await p.click('#previewScoutBtn');
        await p.waitForFunction(() => window.__scout, null, { timeout: 8000 });
        await shot('land2-scout');
        const gap = await p.evaluate(() => window.__scout);
        expect(Math.abs(gap.x) < gap.w / 2 && Math.abs(gap.y) < gap.h / 2, 'the scout lands on the card that turns over, not ' + gap.x.toFixed(0) + ',' + gap.y.toFixed(0) + ' from its middle');
        seen.scout = true;
        await p.waitForTimeout(1200);
        s = await state(p, token);
      }
      const dark = s.map.find(n => n.reachable && n.type === 'HIDDEN');
      if (dark && !(seen.dark && seen.seal)) {
        await openPage(token, 'mapScreen');
        await tapCard(dark.id);
        await p.evaluate(() => {
          window.__beats = [];
          const svg = document.getElementById('mapSvg');
          new MutationObserver(list => list.forEach(m => m.addedNodes.forEach(n => {
            const kind = n.classList && n.classList.contains('board-coin') ? 'gold' : n.querySelector && n.querySelector('.board-slam') ? 'seal' : null;
            if (kind) window.__beats.push({ kind, at: (n.getAttribute('transform').match(/translate\(([^)]*)\)/) || [])[1] || '' });
          }))).observe(svg, { childList: true, subtree: true });
          window.__cards = {};
          svg.querySelectorAll('.map-node-g').forEach(g => { window.__cards[g.dataset.id] = g.getAttribute('transform').slice(10, -1); });
        });
        const answer = p.waitForResponse(r => r.url().includes('/api/siege/node/enter'));
        await p.click('#nodeTravelBtn');
        const event = (await (await answer).json()).mapEvent;
        await p.waitForFunction(k => window.__beats.length >= k, event.sealNodeId == null ? 1 : 2, { timeout: 8000 });
        await shot(event.sealNodeId == null ? 'land2-dark' : 'land2-seal');
        const [beats, cards] = await p.evaluate(() => [window.__beats, window.__cards]);
        const near = (at, id, what) => {
          const [x, y] = at.split(',').map(Number), [cx, cy] = cards[id].split(',').map(Number);
          expect(Math.abs(x - cx) < 70 && Math.abs(y - cy) < 90, 'the ' + what + ' lands on its card: ' + at + ' for a card at ' + cards[id]);
        };
        near(beats.find(b => b.kind === 'gold').at, dark.id, 'gold');
        seen.dark = true;
        if (event.sealNodeId != null) { near(beats.find(b => b.kind === 'seal').at, event.sealNodeId, 'seal'); seen.seal = true; }
        await p.waitForFunction(() => document.body.dataset.screen !== 'mapScreen', null, { timeout: 15000 });
      } else await api(p, '/api/siege/node/enter', { token, nodeId: s.map.find(n => n.reachable).id });
      s = await finishStop(p, token);
      if (s.status !== 'ACTIVE' || !s.map.some(n => n.reachable)) s = null;
    }
  }
  assert.deepEqual(Object.keys(seen).filter(k => !seen[k]), [], 'every beat was met');
  assert.deepEqual(wrong, [], 'Land 2');
  assert.deepEqual(errors, [], 'no page errors');
  await ctx.close();
  console.log('ok  ' + size.name + ' Land 2');
}

/** Walks one run on until it sits down at a table, answering everything else as finishStop does. */
async function sitDown(p, roster) {
  const pick = roster.siegelings.filter(s => s.expeditionStarter).slice(0, 2).map(s => s.id);
  const token = (await api(p, '/api/siege/run/new', { knightId: 'squire-bob', sieglingIds: pick })).token;
  for (let i = 0; i < 30; i++) {
    const s = await finishStop(p, token);
    if (s.status !== 'ACTIVE' || !s.map.some(n => n.reachable)) return null;
    const open = s.map.filter(n => n.reachable), here = s.map.find(n => n.current);
    const next = open.find(n => n.type === 'TABLE') || open.find(n => n.sign === 'STRANGE') || open.find(n => here && n.row === here.row) || open.find(n => !n.sealed) || open[0];
    const at = await api(p, '/api/siege/node/enter', { token, nodeId: next.id });
    if (at.table && !at.table.nothing) return at;
  }
  return null;
}

/**
 * Beats the boss that holds a move and claims the win on screen. The move's return has to be
 * told before a level-up, on a screen that waits for a tap. False when the run died on the
 * way or nobody levelled up, which is the case worth seeing.
 */
async function comesBack(p, token, watcher, tidy, shot) {
  const boss = s => s.map.find(n => n.reachable && n.type === 'BOSS');
  let s = await walkUntil(p, token, s => boss(s));
  if (!s || !boss(s) || s.watcher.name !== watcher.name) return false;
  await api(p, '/api/siege/node/enter', { token, nodeId: boss(s).id });
  s = await finishStop(p, token, true);
  if (!s.battle || s.battle.phase !== 'WON') return false;
  await p.goto(BASE + '/siege');
  await p.click('#resumeContinueBtn');
  await p.waitForFunction(() => document.body.dataset.screen === 'battleScreen');
  await p.waitForTimeout(1500);
  const answer = p.waitForResponse(r => r.url().includes('/api/siege/continue'));
  await p.locator('#claimRewardsBtn:visible, #continueBtn:visible, #battleScreen button:visible:has-text("Claim Rewards")').first().click();
  const run = await (await answer).json();
  await p.waitForTimeout(900);
  const first = await p.evaluate(() => document.body.dataset.screen + ': ' + document.querySelector('.siege-screen:not(.hidden)').innerText);
  assert.ok(first.startsWith('tableScreen') && first.includes('Your move is back') && first.includes(watcher.holds), 'the move\'s return is told first' + (run.ampChoice ? ', before the level-up' : '') + ', not ' + first.slice(0, 80));
  await tidy('returned move'); await shot('move-back');
  // It waits: a level-up toast or a reload cannot take it away.
  await p.goto(BASE + '/siege');
  await p.click('#resumeContinueBtn');
  await p.waitForFunction(() => /Your move is back/.test(document.getElementById('tableTerms').textContent), null, { timeout: 8000 });
  await p.click('#tableStakeBtn');
  await p.waitForFunction(() => document.body.dataset.screen !== 'tableScreen');
  if (run.ampChoice && !run.recruit) assert.equal(await p.evaluate(() => document.body.dataset.screen), 'ampScreen', 'and then the level-up');
  s = await finishStop(p, token);
  if (s.status === 'ACTIVE') {
    await p.goto(BASE + '/siege');
    await p.click('#resumeContinueBtn');
    await p.waitForFunction(() => document.body.dataset.screen === 'mapScreen');
    await p.waitForTimeout(900);
    assert.equal(await p.locator('.mw-held:not(.hidden)').count(), 0, 'the map drops the card with the boss');
  }
  return Boolean(run.ampChoice);
}

/** The boss's table: every way it can go, played through the dock. */
async function checkTable(browser, size) {
  const ctx = await browser.newContext({ viewport: { width: size.width, height: size.height },
    hasTouch: !!size.touch, isMobile: !!size.touch, reducedMotion: size.reduced ? 'reduce' : 'no-preference' });
  const p = await ctx.newPage(), errors = [];
  p.on('pageerror', e => errors.push(e.message));
  const shot = n => SHOTS ? p.screenshot({ path: path.join(SHOTS, size.name + '-' + n + '.png') }) : null;
  await p.goto(BASE + '/siege');
  const roster = await api(p, '/api/siege/roster');
  const seen = { walk: false, won: false, lost: false, paid: false, back: false };
  const tidy = async at => {
    const bad = await p.evaluate(() => {
      const out = [], box = n => n.getBoundingClientRect(), shown = sel => Array.from(document.querySelectorAll(sel)).filter(n => n.checkVisibility({ visibilityProperty: true }));
      if (document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight) out.push('page scrolls');
      const dock = Math.min(...shown('#mapDock > .sn-flank, #sfabGold, #sfabLantern').map(n => box(n).top));
      shown('#tableTokens, #tableTerms, .table-bid, .spoil.is-picked .spoil-hero').forEach(n => {
        const b = box(n);
        if (b.bottom > dock + 1 || b.top < 0 || b.left < -1 || b.right > innerWidth + 1) out.push((n.id || n.className) + ' leaves its room');
      });
      const rows = shown('#tableTokens, .spoil.is-picked .spoil-hero, #tableTerms, #tableBids').map(box);
      rows.forEach((a, i) => rows.slice(i + 1).forEach(b => {
        if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2) out.push('two parts of the table overlap');
      }));
      shown('.table-bid, #tableLeaveBtn, #tableStakeBtn').forEach(n => { const b = box(n); if (b.width < 43.5 || b.height < 43.5) out.push(n.id + ' is ' + b.width.toFixed(0) + 'x' + b.height.toFixed(0)); });
      shown('#tableLeaveBtn, #tableStakeBtn').forEach(n => { const b = box(n), h = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); if (n.parentNode.id !== 'mapDock' || !h || !n.contains(h)) out.push(n.id + ' is not on the dock'); });
      shown('.spoil-ribbon').forEach(n => {
        const b = box(n), row = box(document.getElementById('tableGrid')), tick = shown('.spoil.is-picked .spoil-check').map(box)[0];
        const cut = getComputedStyle(document.getElementById('tableGrid')).overflowX !== 'visible';
        if (n.closest('.is-picked') && cut && (b.left < row.left - 1 || b.right > row.right + 1 || b.top < row.top - 1)) out.push('the badge is cut: ' + n.textContent);
        if (n.closest('.is-picked') && tick && Math.min(b.right, tick.right) - Math.max(b.left, tick.left) > 2) out.push('the tick covers the badge: ' + n.textContent);
      });
      if (matchMedia('(orientation:landscape) and (max-height:600px)').matches && document.querySelector('.is-won, .is-lost') && box(document.querySelector('.spoil-hero')).width < 120) out.push('the drawn card is shrunk');
      shown('.spoil-face').forEach(n => { if (n.querySelector('.pcf-mods')) out.push('badges over a move\'s name'); });
      return out;
    });
    assert.deepEqual(bad, [], size.name + ' ' + at);
  };
  for (let run = 0; run < 60 && Object.values(seen).includes(false); run++) {
    let s = await sitDown(p, roster);
    if (!s) continue;
    const table = s.table;
    // The first walk away and the loss can come from any table; a paid one needs the gold.
    if (seen.won && seen.walk && !seen.paid && seen.lost && seen.back && s.gold < table.richerCost) continue;
    assert.deepEqual(Object.keys(table).filter(k => /draw|roll|result/i.test(k) && table[k]), [], 'the draw is not sent before the stake');
    assert.ok(!s.map.find(n => n.current).cleared, 'the stop is still open');
    await openRun(p, s.token);
    await p.click('#resumeContinueBtn');
    await p.waitForFunction(() => document.body.dataset.screen === 'tableScreen');
    await p.waitForTimeout(size.reduced ? 700 : 2300);
    assert.ok(await p.locator('#tableStakeBtn').isDisabled(), 'nothing is staked until a move is picked');
    if (!seen.walk) {
      await tidy('table'); await shot('table');
      await p.click('#tableLeaveBtn');
      await p.waitForFunction(() => document.body.dataset.screen === 'mapScreen');
      const after = await state(p, s.token);
      assert.equal(after.deckSize, s.deckSize, 'walking away costs no card');
      assert.equal(after.gold, s.gold, 'and no gold');
      assert.ok(after.map.find(n => n.current).cleared && after.map.some(n => n.reachable), 'and the road goes on');
      seen.walk = true;
      continue;
    }
    await p.locator('#tableGrid .spoil[data-id="t0"]').click();
    await p.waitForTimeout(400);
    const offer = table.offers[0];
    assert.ok((await p.locator('#tableTerms').textContent()).includes(offer.gain), 'the terms name the gain');
    let cost = 0;
    if (s.gold >= table.richerCost) {
      await p.click('#table-richer');
      cost = table.richerCost;
      assert.ok((await p.locator('#tableTerms').textContent()).includes(offer.richerGain));
      assert.ok((await p.locator('#tableStakeBtn').textContent()).includes(String(cost)), 'the wing shows the price');
      assert.equal((await state(p, s.token)).gold, s.gold, 'nothing is paid yet');
      if (table.saferCost) {
        await p.click('#table-safer');
        if (s.gold >= cost + table.saferCost) { cost += table.saferCost; assert.equal(await p.locator('#tableTokens .is-gold').count(), table.gold + 1); }
      }
      await tidy('paid table');
      if (!seen.paid) await shot('table-paid');
    } else await tidy('picked table');
    await p.click('#tableStakeBtn');
    await p.waitForFunction(() => /road/.test(document.getElementById('tableStakeBtn').textContent), null, { timeout: 8000 });
    await p.waitForTimeout(500);
    s = await state(p, s.token);
    const won = s.table.result.won, kind = won ? 'won' : 'lost';
    assert.equal(await p.locator('#tableTokens .is-drawn').getAttribute('class').then(c => /is-gold/.test(c)), won, 'the lit token is the colour the server drew');
    await tidy(kind);
    if (!seen[kind]) await shot('table-' + kind);
    if (cost) seen.paid = true;
    seen[kind] = true;
    // Playing it again, or coming back to it after a reload, changes nothing.
    const twice = await api(p, '/api/siege/table/stake', { token: s.token, offerId: 't1' });
    assert.equal(twice.gold, s.gold);
    assert.equal(twice.deckSize, s.deckSize);
    await p.click('#tableStakeBtn');
    await p.waitForFunction(() => document.body.dataset.screen === 'mapScreen');
    await p.waitForTimeout(900);
    const map = await state(p, s.token);
    if (won) {
      assert.ok(!map.watcher.holds, 'the boss holds nothing');
      assert.equal(await p.locator('.mw-held:not(.hidden)').count(), 0, 'and its map shows no card');
    } else {
      const held = await p.evaluate(() => {
        const card = document.querySelector('.mw-held:not(.hidden)');
        if (!card || !card.checkVisibility()) return 'the map shows no held card';
        const box = n => n.getBoundingClientRect(), a = box(card), seals = document.querySelector('.mw-seals'), was = seals.innerHTML;
        // As full as it gets: five seals, and its longest kind of line.
        seals.innerHTML = '<i class="mw-seal"></i>'.repeat(5) + '<b>9</b>';
        const line = document.querySelector('.mw-line'), said = line.textContent;
        line.textContent = 'I have watched longer marches fail.';
        const words = document.createRange(); words.selectNodeContents(document.querySelector('.mw-name'));
        const hit = [['seals', box(seals.lastChild)], ['name', words.getBoundingClientRect()], ['line', box(line)]].concat([...document.querySelectorAll('.mw-eye')].map(n => ['eyes', box(n)]))
          .filter(([, b]) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5).map(x => x[0]);
        seals.innerHTML = was; line.textContent = said;
        return a.top < 0 || a.left < 0 || a.right > innerWidth ? 'the held card leaves the screen' : hit.length ? 'the held card covers the ' + hit : '';
      });
      assert.equal(held, '');
      if (!seen.back) await shot('map-held');
      assert.ok(map.watcher.holds.includes(offer.name), 'the boss holds the move');
      await p.click('#mapWatcher');
      await p.waitForTimeout(400);
      assert.ok((await p.locator('#mapMenu').textContent()).includes('It holds ' + map.watcher.holds), 'and its tray says so');
      await shot('watcher-holds');
      await p.click('#detailCloseBtn');
      if (!seen.back) seen.back = await comesBack(p, s.token, map.watcher, tidy, shot);
    }
  }
  assert.deepEqual(Object.keys(seen).filter(k => !seen[k]), [], 'every way the table can go was met');
  assert.deepEqual(errors, [], 'no page errors');
  await ctx.close();
  console.log('ok  ' + size.name + ' table');
}

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const sizes = SIZES.filter(z => !process.env.SIEGE_SIZES || process.env.SIEGE_SIZES.split(',').includes(z.name));
  const parts = { land1: check, land2: checkSecondLand, table: checkTable };
  let failed = 0;
  // Each size plays its own run in its own browser context, so they can go side by side.
  await Promise.all(sizes.map(async size => {
    for (const part of Object.keys(parts)) {
      if (process.env.SIEGE_PART && process.env.SIEGE_PART !== part) continue;
      try { await parts[part](browser, size); } catch (e) { failed++; console.error('FAIL ' + size.name + ' ' + part + ': ' + e.message + (Array.isArray(e.actual) && e.actual.length ? '\n  ' + e.actual.join('\n  ') : '')); }
    }
  }));
  await browser.close();
  process.exit(failed ? 1 : 0);
})();
