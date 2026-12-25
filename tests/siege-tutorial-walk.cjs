// Siege tutorial walker: plays the whole practice run at /siege?tutorial=1, boss
// included, and reports every coach step that does not advance and every tip
// that covers what it points at. The run is simulated in the browser, so a
// static server is enough.
//
//   BASE=http://localhost:8080 SHOTS=./siege-walk-shots node tests/siege-tutorial-walk.cjs
//   LANE=1       takes the other road at each fork
//   W=320 H=568  another viewport (over 1000 wide is a mouse desktop)
//
// Exits 1 on a stall, a page error, a covered target, a tip lying on what it says
// to read (READ), a tip still asking for a tap that has landed, or no finale.
let chromium; try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const fs = require('fs');
const BASE = process.env.BASE || 'http://localhost:8080';
const SHOTS = process.env.SHOTS || 'siege-walk-shots';
const W = +process.env.W || 390, H = +process.env.H || 844, LANE = +process.env.LANE || 0;
const DESK = W > 1000, MAXMS = +process.env.MAXMS || 600000;
fs.rmSync(SHOTS, { recursive: true, force: true });
fs.mkdirSync(SHOTS, { recursive: true });

const ACCESSOR = `active: function () { return ACTIVE; },
  __cur: function () { var d = detour(); var s = d || current(); if (!s) return null;
    function v(x) { try { return typeof x === 'function' ? x() : x; } catch (e) { return null; } }
    return { id: (d ? 'detour:' : '') + (current() || {}).id, until: !!s.until && !d, parked: !!parked, quiet: !!s.quiet, detour: !!d,
      finish: !!s.finish, target: v(s.target) || null, rec: v(s.recommend) || null }; },`;

(async () => {
  const browser = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, hasTouch: !DESK, isMobile: !DESK });
  const p = await ctx.newPage();
  const errors = [], stalls = [], covers = [], stale = [], seen = [], copy = [];
  await p.route('**/js/coach.js*', async (r) => {
    const res = await r.fetch();
    r.fulfill({ response: res, body: (await res.text()).replace('active: function () { return ACTIVE; },', ACCESSOR) });
  });
  p.on('pageerror', (e) => { errors.push(e.message.slice(0, 200)); console.log('PAGEERR', e.message.slice(0, 200)); });
  await p.goto(BASE + '/siege?tutorial=1', { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => window.TutorialCoach && TutorialCoach.__cur && TutorialCoach.__cur(), null, { timeout: 60000 });

  const look = () => p.evaluate(() => {
    const c = TutorialCoach.__cur();
    if (!c) return null;
    const box = (sel) => { try { const n = sel && document.querySelector(sel); const r = n && n.getBoundingClientRect(); return r && r.width > 0 ? [r.left, r.top, r.right, r.bottom] : null; } catch (e) { return null; } };
    const card = document.querySelector('.tut-layer:not(.hidden) .tut-card');
    return { ...c, targetBox: box(c.target), cardBox: box('.tut-layer:not(.hidden) .tut-card'), next: !!(card && card.querySelector('.tut-next')), asking: !!(card && card.querySelector('.tut-do')),
      text: card ? card.innerText.replace(/\s+/g, ' ') : '', screen: document.body.dataset.screen, busy: SiegeClient.presentationBusy() };
  });
  // What a tip tells the player to read or tap beyond its ring. Neither the tip
  // nor the one line it folds to may lie on any of it.
  const READ = {
    'event-a': ['#eventTitle', '#eventPrompt', '#eventChoices button'], 'equip-b': ['.inv-target-action'], levelup: ['#ampGrid > *'],
    'land-rules': ['#landDetails .land-rule:nth-of-type(1)', '#landDetails .land-rule:nth-of-type(2)'], 'smith-a': ['#smithGrid .camp-card'],
    'rift-a': ['#riftCrossBtn', '#riftPassBtn'], 'broker-a': ['#brokerGrid .hire'], 'boss-play': ['#speedTrack']
  };
  const readCover = (sels) => p.evaluate((sels) => {
    const card = document.querySelector('.tut-layer:not(.hidden) .tut-card');
    const a = card && card.getClientRects().length && card.getBoundingClientRect();
    let worst = null;
    if (a) sels.forEach((sel) => document.querySelectorAll(sel).forEach((n) => {
      const q = n.getBoundingClientRect();
      const l = Math.max(0, q.left), r = Math.min(innerWidth, q.right), t = Math.max(0, q.top), b = Math.min(innerHeight, q.bottom);
      if (r - l < 12 || b - t < 6) return;
      const part = Math.max(0, Math.min(a.right, r) - Math.max(a.left, l)) * Math.max(0, Math.min(a.bottom, b) - Math.max(a.top, t)) / ((r - l) * (b - t));
      if (part > 0.05 && (!worst || part > worst.part)) worst = { sel, part };
    }));
    return worst;
  }, sels);
  const readCheck = async (id, tag) => {
    const w = await readCover(READ[id]);
    if (w) { covers.push(`${id}${tag}:${w.sel}:${Math.round(w.part * 100)}%`); console.log('  READ-COVERED', id + tag, w.sel, Math.round(w.part * 100) + '%'); await p.screenshot({ path: `${SHOTS}/read-${id}${tag}.png` }); }
    if (tag) return;
    const hide = p.locator('.tut-layer .tut-hide');
    if (!(await hide.count())) return;
    await hide.click({ timeout: 1500 }).catch(() => {});
    await p.waitForTimeout(250);
    await readCheck(id, '(folded)');
    await p.screenshot({ path: `${SHOTS}/fold-${id}.png` });
    await p.locator('.tut-layer .tut-hint').click({ timeout: 1500 }).catch(() => {});
    await p.waitForTimeout(200);
  };
  // A tip that still asks for its tap while the screen plays out what that tap
  // did, or whose marked card has gone.
  const asked = {};
  const staleCheck = async (c) => {
    if (!c.asking || !c.text || c.held || c.quiet || !(c.busy || c.recGone)) { asked[c.id] = 0; return; }
    asked[c.id] = (asked[c.id] || 0) + 1;
    if (asked[c.id] !== 2 || stale.includes(c.id)) return;
    stale.push(c.id);
    console.log('  STALE', c.id, '|', c.text);
    await p.screenshot({ path: `${SHOTS}/stale-${c.id}.png` });
  };
  // These go on asking after a card on purpose: the turn is not over.
  const REPEATS = /^(endturn|finish)$/;
  const click = async (sel, nth = 0) => { try { await p.locator(sel).locator('visible=true').nth(nth).click({ timeout: 900 }); return true; } catch (e) { return false; } };

  // One attack card dragged onto the first living foe, or End Turn.
  const fight = async () => {
    if (await p.evaluate(() => !!document.querySelector('.sn-fab.is-ult-ready, #knightUltBtn:not(.hidden):not([disabled])')) && DESK) await click('#knightUltBtn');
    const at = await p.evaluate(() => {
      const mid = (e) => { const q = e.getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; };
      const vis = (e) => { const q = e.getBoundingClientRect(); return q.width > 0 && q.left + q.width / 2 > 8 && q.left + q.width / 2 < innerWidth - 8; };
      const cards = [...document.querySelectorAll('#handRow [data-owner]')].filter((e) => vis(e) && !/unplayable|disabled|evo-card/.test(e.className) && /dmg|damage/i.test(e.textContent));
      const foes = [...document.querySelectorAll('#enemyRow .sprite')].filter((e) => !/dead|ko|fallen/.test(e.className));
      // On a narrow phone the fan overlaps: grab a card where a finger could.
      const grip = (e) => { const q = e.getBoundingClientRect(); for (const fx of [0.5, 0.15, 0.85]) for (const fy of [0.5, 0.2, 0.8]) { const x = q.left + q.width * fx, y = q.top + q.height * fy; if (e.contains(document.elementFromPoint(x, y))) return [x, y]; } return null; };
      return { c: cards.map(grip).filter(Boolean)[0], f: foes.map(mid)[0], n: cards.length };
    });
    if (at.c && at.f) {
      await p.mouse.move(...at.c); await p.mouse.down();
      await p.mouse.move(at.c[0], at.c[1] - 60, { steps: 4 }); await p.mouse.move(...at.f, { steps: 6 });
      await p.waitForTimeout(120); await p.mouse.up();
      return 'drag';
    }
    return (await click('#endTurnBtn')) ? 'end' : '';
  };

  const pick = {
    'camp-a': ['#campGrid button', '#campGrid .camp-card'], 'caravan-a': ['#caravanGrid button', '#caravanGrid .camp-card'],
    'broker-a': ['#brokerGrid .hire'], 'smith-a': ['#smithGrid button', '#smithGrid .camp-card'],
    levelup: ['#ampPick > *', '#ampConfirmBtn', '.sn-flank.is-gold'], reward: ['#rewardPick > *', '#rewardTakeBtn', '.sn-flank.is-gold'],
    'equip-b': ['#invBag > *', '.inv-target-action'], 'event-a': ['#eventChoices button', '#eventChoices > *']
  };
  const read = {};
  let shot = 0, last = null, tries = 0, settled = false, finale = null, fights = 0;
  const t0 = Date.now();
  while (Date.now() - t0 < MAXMS) {
    await p.waitForTimeout(400);
    let c;
    try { c = await look(); } catch (e) { console.log('EVALERR', e.message.slice(0, 100)); continue; }
    if (!c) {
      await p.waitForTimeout(600);
      await p.screenshot({ path: `${SHOTS}/901-after.png` });
      const again = await p.evaluate(() => [...document.querySelectorAll('button')].some((b) => b.getClientRects().length && /start tutorial/i.test(b.textContent)));
      if (again && finale) { errors.push('after Finish the page offers Start Tutorial'); }
      console.log('COACH ENDED on', await p.evaluate(() => document.body.dataset.screen)); break;
    }
    if (c.parked) continue;
    // One step can span two screens (travel, then the stop itself): look at both.
    const key = c.id + '@' + c.screen;
    if (key !== last) {
      if (!last || last.split('@')[0] !== c.id) { seen.push(c.id); tries = 0; }
      last = key; settled = false; shot++;
      console.log(`STEP ${c.id} (${c.screen})`);
      continue;
    }
    if (!settled) {
      settled = true;
      await p.waitForTimeout(350);
      c = (await look()) || c;
      await p.screenshot({ path: `${SHOTS}/${String(shot).padStart(3, '0')}-${c.id.replace(':', '-')}.png` }).catch(() => {});
      copy.push(`[${c.id}] ${c.text}`);
      const a = c.cardBox, t = c.targetBox;
      if (a && t && !c.quiet) {
        const area = (t[2] - t[0]) * (t[3] - t[1]);
        const part = Math.max(0, Math.min(a[2], t[2]) - Math.max(a[0], t[0])) * Math.max(0, Math.min(a[3], t[3]) - Math.max(a[1], t[1])) / area;
        if (part > 0.05) { covers.push(`${c.id}:${Math.round(part * 100)}%`); console.log('  COVERED', c.id, Math.round(part * 100) + '%'); }
      }
      if (a && (a[0] < 0 || a[1] < 0 || a[2] > W + 1 || a[3] > H + 1)) { covers.push(c.id + ':offscreen'); console.log('  OFFSCREEN', c.id, a); }
    }
    // The Land lesson must open the real panel over the real art (this replaces
    // the old siege-lands-tutorial-check.cjs, which stopped at the map).
    if (c.id === 'land-open' && !tries ) {
      const map = await p.evaluate(async () => {
        const nodes = [...document.querySelectorAll('#mapScreen, #mapScreen *')];
        const url = nodes.map((el) => el.currentSrc || el.getAttribute('href') || getComputedStyle(el).backgroundImage).map((s) => (String(s).match(/[^"(]*\/img\/lands\/[^")]+/) || [])[0]).filter(Boolean)[0];
        const image = new Image(); if (url) { image.src = url; await image.decode(); }
        return { w: image.naturalWidth, h: image.naturalHeight, land: document.querySelector('#mapLand').textContent,
          types: [...document.querySelectorAll('.map-node-g')].map((n) => (n.getAttribute('class').match(/type-([A-Z]+)/) || [])[1]) };
      });
      if (!map.w || !map.land.includes('Emberfall') || !map.types.includes('TREASURE') || !map.types.includes('RIFT')) errors.push('land map: ' + JSON.stringify(map));
    }
    if (c.id === 'land-rules' && !tries) {
      const land = await p.evaluate(() => {
        const b = (s) => document.querySelector(s).getBoundingClientRect(), t = b('#landDetails .land-rule'), r = b('.tut-ring');
        const x = t.left + t.width / 2, y = t.top + t.height / 2;
        return { text: document.querySelector('#landDetails').textContent, ringed: x >= r.left && x <= r.right && y >= r.top && y <= r.bottom };
      });
      if (!land.text.includes('FIRE Siegelings start battles with +1 Attack.') || !land.ringed) errors.push('land panel: ' + JSON.stringify(land));
    }
    if (!REPEATS.test(c.id)) await staleCheck(c);
    if (c.busy) continue;
    if (READ[c.id] && !c.detour && !c.quiet) {
      // Each stage of the step once: the event before and after travel, the bag
      // with an item picked, and the second item after the first is worn.
      const stage = await p.evaluate((sels) => sels.some((s) => [...document.querySelectorAll(s)].some((n) => n.getClientRects().length)), READ[c.id]) && c.id + '|' + c.text;
      if (stage && !read[stage]) { read[stage] = true; await readCheck(c.id, ''); }
    } else if (c.detour && !c.quiet && c.screen === 'interactionResultScreen' && !read.result) {
      read.result = true;
      const w = await readCover(['#interactionResultTitle', '#interactionResultText']);
      if (w) { covers.push(`result:${w.sel}:${Math.round(w.part * 100)}%`); console.log('  READ-COVERED result', w.sel, Math.round(w.part * 100) + '%'); }
    } else if (c.id === 'boss-play' && !read.boss) { read.boss = true; await readCheck(c.id, '(quiet)'); }
    // The story itself must be on screen: a phone on its side used to hide it.
    if (c.id === 'event-a' && c.screen === 'eventScreen' && !read.story) {
      read.story = true;
      const shown = await p.evaluate(() => { const q = document.querySelector('#eventPrompt').getBoundingClientRect(), d = document.querySelector('.sn-dock:not([hidden])'); return q.height > 0 && q.bottom <= (d && d.getClientRects().length ? d.getBoundingClientRect().top : innerHeight) + 2; });
      if (!shown) { covers.push('event-a:story cut off'); console.log('  STORY CUT OFF'); }
    }
    if (c.id === 'equip-b' && /Done/.test(c.text) && !read.second) {
      read.second = true;
      await click('#invBag > *'); await p.waitForTimeout(500);
      await readCheck('equip-b', '(second item)'); continue;
    }
    if (c.quiet && c.detour) { await click('#interactionResultBtn'); continue; }
    if (c.id === 'targeting' || c.id === 'finish' || c.id === 'boss-play' || (c.id === 'endturn' && !tries)) {
      const did = await fight();
      if (++fights > 160) { stalls.push(c.id); console.log('  STALL (fight)', c.id); break; }
      if (c.id === 'endturn') tries++;
      await p.waitForTimeout(did === 'end' ? 1500 : 700);
      continue;
    }
    if (c.finish) { finale = c.text; await p.waitForTimeout(800); await p.screenshot({ path: `${SHOTS}/900-finale.png` }); }
    if (!c.until) {
      try { await p.click('.tut-layer .tut-next', { timeout: 2000 }); } catch (e) { stalls.push(c.id + ':next'); console.log('  NEXT-BLOCKED', c.id); await p.evaluate(() => document.querySelector('.tut-layer .tut-next')?.click()); }
      continue;
    }
    if (++tries > 14) { stalls.push(c.id); console.log('  STALL', c.id, c.target, c.text); await p.screenshot({ path: `${SHOTS}/stall-${c.id}.png` }); break; }
    if (/^branch-/.test(c.id) && !/TravelBtn/.test(c.target || '')) { await click('.map-node-g.reachable', LANE); continue; }
    if (pick[c.id] && !/LeaveBtn|Close|TravelBtn|map-node/i.test(c.target || '')) { for (const s of pick[c.id]) await click(s); continue; }
    if (c.target) await click(c.target);
    if (tries > 3 && /land-rules|passive-cards|equip-b/.test(c.id)) for (const s of ['#menuLeftBtn', '#menuRightBtn', '#detailCloseBtn', '#unitModalClose', '#landClose']) await click(s);
  }
  fs.writeFileSync(`${SHOTS}/copy.txt`, copy.join('\n'));
  console.log('SEEN', seen.length, seen.join(' '));
  console.log('FINALE', finale);
  console.log('RESULT', JSON.stringify({ W, H, LANE, stalls, covers, stale, errors, seconds: Math.round((Date.now() - t0) / 1000) }));
  await browser.close();
  process.exit(stalls.length || covers.length || stale.length || errors.length || !finale ? 1 : 0);
})();
