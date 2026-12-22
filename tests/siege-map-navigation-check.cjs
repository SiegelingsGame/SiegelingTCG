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
//   - the keyboard and reduced motion both get through a step.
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
const state = (p, token) => api(p, '/api/siege/state?token=' + token);

/** Clears whatever stop or fight is open through the API, so the check can get back to the map. */
async function finishStop(p, token) {
  const post = (u, b) => api(p, '/api/siege/' + u, Object.assign({ token }, b));
  let s = await state(p, token);
  for (let i = 0; i < 500 && s.status === 'ACTIVE'; i++) {
    const b = s.battle;
    if (b && b.phase === 'PLAYER_INPUT') {
      const card = b.hand.filter(c => c.playable).sort((x, y) => y.value - x.value)[0];
      const foe = b.enemies.filter(e => e.alive).sort((x, y) => x.hp - y.hp)[0];
      const ally = b.allies.filter(e => e.alive).sort((x, y) => x.hp / x.maxHp - y.hp / y.maxHp)[0];
      const next = card && await post('battle/play', { cardId: card.instanceId,
        targetId: card.target === 'ENEMY_SINGLE' ? foe.id : card.target === 'ALLY_SINGLE' ? ally.id : null });
      s = next && !next.error ? next : await post('battle/end-turn');
    } else if (b) s = await post('continue');
    else if (s.recruit) s = await post('recruit/ack');
    else if (s.ampChoice) s = await post('level/amp', { optionId: 'skip' });
    else if ((s.pendingRewards || []).length) s = await post('reward/choose', { optionId: s.pendingRewards[0].id });
    else if (s.camp) s = await post('camp/leave');
    else if (s.broker) s = await post('broker/leave');
    else if (s.smith) s = await post('smith/leave');
    else if (s.caravan) s = await post('caravan/leave');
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
    await p.evaluate(t => localStorage.setItem('siegeToken', t), token);
    await p.goto(BASE + '/siege');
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
  // A scout may have turned over the only dark card beside the party: then walk on until there is another.
  while (s.status === 'ACTIVE' && !s.map.some(n => n.reachable && n.type === 'HIDDEN')) {
    await api(p, '/api/siege/node/enter', { token, nodeId: s.map.find(n => n.reachable).id });
    s = await finishStop(p, token);
    await openMap();
  }
  const dark = s.map.find(n => n.reachable && n.type === 'HIDDEN');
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
      assert.match(await p.locator('#nodePreview').textContent(), /Lit: your warband starts with \d+ shield/);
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

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  let failed = 0;
  for (const size of SIZES) {
    try { await check(browser, size); } catch (e) { failed++; console.error('FAIL ' + size.name + ': ' + e.message); }
  }
  await browser.close();
  process.exit(failed ? 1 : 0);
})();
