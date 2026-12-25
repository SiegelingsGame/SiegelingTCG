// Arena tutorial walker: plays the /play tutorial match like a player and
// reports every coach step that does not advance, every tip that covers what it
// points at, and how the match ended. Needs the app running.
//
//   BASE=http://localhost:8080 SHOTS=./tutorial-walk-shots node tests/arena-tutorial-walk.cjs
//   ADV=1        walks the advanced match instead
//   W=320 H=568  another viewport (over 1000 wide is a mouse desktop)
//
// It exits 1 on a stall, a page error, a covered target, a tip lying on what it
// says to read (READ), a tip still asking for a tap that has landed, or no finale. Taps are
// real touches on the control the step marks. Only the free play after the
// guided rounds is a bot, and that also taps the board.
// Locally the card data is the classpath catalog unless Firestore credentials
// are present, so a step that depends on the deal may be skipped here.
let chromium; try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const fs = require('fs');
const BASE = process.env.BASE || 'http://localhost:8080';
const SHOTS = process.env.SHOTS || 'tutorial-walk-shots';
const W = +process.env.W || 390, H = +process.env.H || 844;
const ADV = !!process.env.ADV, DESK = W > 1000;
const MAXMS = +process.env.MAXMS || 900000;
fs.rmSync(SHOTS, { recursive: true, force: true });
fs.mkdirSync(SHOTS, { recursive: true });

const ACCESSOR = `active: function () { return ACTIVE; },
  __cur: function () { var s = current(); if (!s) return null;
    function v(x) { try { return typeof x === 'function' ? x() : x; } catch (e) { return null; } }
    return { id: s.id, title: v(s.title), until: !!s.until, held: held, parked: !!parked, quiet: !!s.quiet, finish: !!s.finish,
      collapsed: collapsed, asks: !!s.recommend, target: v(s.target) || null, rec: v(s.recommend) || null }; },`;

(async () => {
  const browser = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, hasTouch: !DESK, isMobile: !DESK, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  const errors = [], stalls = [], covers = [], stale = [], seen = [], copy = [];
  await p.route('**/js/coach.js*', async (r) => {
    const res = await r.fetch();
    r.fulfill({ response: res, body: (await res.text()).replace('active: function () { return ACTIVE; },', ACCESSOR) });
  });
  p.on('pageerror', (e) => { errors.push(e.message.slice(0, 200)); console.log('PAGEERR', e.message.slice(0, 200)); });
  const tap = (x, y) => (DESK ? p.mouse.click(x, y) : p.touchscreen.tap(x, y));

  await p.goto(BASE + '/play', { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('#tutorialMatchTab', { state: 'visible', timeout: 120000 });
  await p.waitForTimeout(2500);
  await p.click('#tutorialMatchTab');
  for (let i = 0; i < 6; i++) {
    if (await p.evaluate(() => typeof gameState !== 'undefined' && !!gameState)) break;
    await p.evaluate(() => document.getElementById('btnStartLoadout').click());
    await p.waitForTimeout(1500);
  }
  await p.waitForFunction(() => window.TutorialCoach && TutorialCoach.__cur && TutorialCoach.__cur(), null, { timeout: 150000 });
  if (ADV) {
    await p.evaluate(() => { TutorialCoach.stop(); startAdvancedTutorialMatch(); });
    await p.waitForFunction(() => /^adv/.test((TutorialCoach.__cur() || {}).id || ''), null, { timeout: 60000 });
  }

  const look = () => p.evaluate(() => {
    const c = TutorialCoach.__cur();
    const g = (typeof gameState !== 'undefined' && gameState) || {};
    if (!c) return null;
    window.__evos = window.__evos || {};
    ((g.player && g.player.hand) || []).forEach((h) => { if (h && h.evolvesFromId) window.__evos[h.id] = true; });
    const box = (sel) => { try { const n = sel && document.querySelector(sel); const r = n && n.getBoundingClientRect(); return r && r.width > 0 ? [r.left, r.top, r.right, r.bottom] : null; } catch (e) { return null; } };
    const card = document.querySelector('.tut-layer:not(.hidden) .tut-card');
    return { ...c, tapBox: box(c.rec || c.target), targetBox: box(c.target), cardBox: box('.tut-layer:not(.hidden) .tut-card'),
      asking: !!(card && card.querySelector('.tut-do')), recGone: !!c.asks && !box(c.rec),
      text: card ? card.innerText.replace(/\s+/g, ' ') : '', bar: (document.querySelector('#arenaDockHint') || {}).innerText || '',
      ph: g.currentPhase, turn: g.turnNumber, side: g.activeSide, winner: g.winner, hp: [g.player && g.player.health, g.enemy && g.enemy.health],
      busy: !!(window.SieglingsActionQueue && SieglingsActionQueue.isPresentationBusy()) };
  });
  // What a tip tells the player to read or tap beyond its ring. Neither the tip
  // nor the one line it folds to may lie on any of it.
  const READ = { 't2-end': ['[data-walk-evolved]'] };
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
  // The page's own messages must not lie over an open tip: it is there to be read.
  const toastCheck = async (id) => {
    const part = await p.evaluate(() => {
      const card = document.querySelector('.tut-layer:not(.hidden) .tut-card:not(.is-quiet)');
      if (!card || !card.getClientRects().length) return 0;
      const a = card.getBoundingClientRect(), tz = +getComputedStyle(card.closest('.tut-layer')).zIndex || 0;
      let worst = 0;
      document.querySelectorAll('.sgl-toast, #matchNoticeToast.visible').forEach((n) => {
        if ((+getComputedStyle(n.closest('.sgl-toast-stack') || n).zIndex || 0) < tz) return;
        const q = n.getBoundingClientRect();
        worst = Math.max(worst, Math.min(a.bottom, q.bottom) - Math.max(a.top, q.top));
      });
      return Math.round(worst);
    });
    if (part > 14 && !covers.some((x) => x.startsWith(id + ':toast'))) { covers.push(`${id}:toast over tip ${part}px`); console.log('  TOAST OVER TIP', id, part); }
  };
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
  const hit = (x, y) => p.evaluate(([x, y]) => {
    const out = [];
    for (let n = document.elementFromPoint(x, y); n && n !== document.body && out.length < 4; n = n.parentElement) out.push(n.id ? '#' + n.id : '.' + String(n.className).split(' ')[0]);
    return out.join(' < ') || 'none';
  }, [x, y]);

  // The free play: one sensible action per call, on the same functions a tap runs.
  const bot = () => p.evaluate(() => {
    const g = gameState;
    if (g.winner) return 'over';
    if (g.currentPhase === 'DRAW' && g.activeSide === 'PLAYER') { playerDraw(); return 'draw'; }
    const confirm = document.querySelector('#arenaFabDock #btnBattleTargetPick:not([hidden])');
    if (confirm && confirm.getClientRects().length && /confirm/i.test(confirm.textContent)) { confirm.click(); return 'confirm'; }
    const targets = [...document.querySelectorAll('#enemyGrid .board-cell.targetable, #playerGrid .board-cell.targetable')];
    if (targets.length) { targets[0].click(); return 'target'; }
    if (g.currentPhase === 'SETUP' && g.activeSide === 'PLAYER') {
      const legal = [...document.querySelectorAll('#playerGrid .board-cell.legal')];
      const left = Number((ArenaTutorialBridge.setupActions() || {}).remaining) || 0;
      window.__tried = window.__tried && window.__tried.turn === g.turnNumber ? window.__tried : { turn: g.turnNumber, n: 0 };
      if (left > 0 && legal.length) { legal[0].click(); return 'place'; }
      const kids = [...document.querySelectorAll('#playerHand .hand-card')];
      while (left > 0 && window.__tried.n < kids.length) {
        const i = window.__tried.n++;
        const card = g.player.hand[i];
        if (card && card.type === 'SIEGLING') { kids[i].click(); return 'pick ' + card.name; }
      }
      endTurn(); return 'end';
    }
    if (g.pendingBattle && g.battleWaitingOn !== 'ENEMY') {
      const moves = (g.pendingBattle.abilities || []).filter((a) => a.affordable);
      const best = moves.sort((a, b) => (Number(b.effectValue) || 0) * /ENEM/.test(b.targetType) - (Number(a.effectValue) || 0) * /ENEM/.test(a.targetType))[0];
      if (best) { chooseBattleAbility(best.index); return 'move ' + best.name; }
      passBattleAction(); return 'pass';
    }
    return '';
  });

  const read = {};
  let last = null, tries = 0, since = Date.now(), settled = false, finale = null;
  const t0 = Date.now();
  while (Date.now() - t0 < MAXMS) {
    await p.waitForTimeout(450);
    let c;
    try { c = await look(); } catch (e) { console.log('EVALERR', e.message.slice(0, 120)); continue; }
    if (!c) { console.log('COACH ENDED'); break; }
    if (c.parked) { if (Date.now() - since > 25000) { console.log('  LONG PARK at', c.id); since = Date.now(); } continue; }
    if (c.id !== last) {
      last = c.id; tries = 0; since = Date.now(); settled = false;
      seen.push(c.id);
      console.log(`STEP ${c.id} t=${c.turn} ${c.ph}/${c.side} hp=${c.hp}`);
      continue;
    }
    if (!settled) {
      settled = true;
      await p.screenshot({ path: `${SHOTS}/${String(seen.length).padStart(3, '0')}-${c.id}.png` }).catch(() => {});
      copy.push(`[${c.id}] ${c.text}   || BAR: ${c.bar.replace(/\s+/g, ' ')}`);
      const over = (a, b) => (a && b ? Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1])) / ((b[2] - b[0]) * (b[3] - b[1])) : 0);
      const big = c.targetBox && (c.targetBox[2] - c.targetBox[0]) * (c.targetBox[3] - c.targetBox[1]) > W * H * 0.25;
      const part = Math.max(over(c.cardBox, c.tapBox), big ? 0 : over(c.cardBox, c.targetBox));
      if (!c.held && !c.quiet && part > 0.05) { covers.push(`${c.id}:${Math.round(part * 100)}%`); console.log('  COVERED', c.id, Math.round(part * 100) + '%'); }
      if (c.cardBox && (c.cardBox[0] < 0 || c.cardBox[1] < 0 || c.cardBox[2] > W + 1 || c.cardBox[3] > H + 1)) { covers.push(c.id + ':offscreen'); console.log('  OFFSCREEN', c.id, c.cardBox); }
    }
    if (c.finish) { finale = { id: c.id, winner: c.winner, hp: c.hp, text: c.text }; await p.waitForTimeout(1200); await p.screenshot({ path: `${SHOTS}/900-finale.png` }); }
    await staleCheck(c);
    if (c.busy) continue;
    if (READ[c.id] && c.asking && !read[c.id]) {
      read[c.id] = true;
      // The card that evolved this Setup: the tip that follows must leave it in view.
      await p.evaluate(() => (gameState.playerBoard || []).forEach((row, r) => row.forEach((card, k) => {
        const n = document.querySelector(`#playerGrid .board-cell[data-row="${r}"][data-col="${k}"]`);
        if (n && card && (window.__evos || {})[card.cardId]) n.setAttribute('data-walk-evolved', '');
      })));
      await readCheck(c.id, '');
    }
    await toastCheck(c.id);
    if (c.held || c.quiet) {
      if (Date.now() - since < 1200) continue;
      const did = await bot();
      if (did && did !== 'over') { console.log('   play', did, c.hp.join('v')); await p.waitForTimeout(700); }
      continue;
    }
    // A menu opened over a tip shows whole: no hand, tip, ring or shade on it.
    if ((c.id === 'endturn' || c.id === 'adv-shield') && !read.menus) {
      read.menus = true;
      for (const how of ["(document.querySelector('.mobile-hud-player') || {}).offsetParent && toggleMobileHudSheet('player')", "openDrawer('energy')", "openDrawer('knight')"]) {
        await p.evaluate(how);
        await p.waitForTimeout(700);
        const bad = await p.evaluate(() => {
          const menu = document.querySelector('#mobileStatSheet.is-open, #drawerKey.visible, #drawerKnight.visible');
          if (!menu) return '';
          const on = (n) => n.getClientRects().length && getComputedStyle(n).visibility !== 'hidden';
          return [...document.querySelectorAll('.tut-lift, .tut-layer .tut-card, .tut-ring:not(.off), .tut-dim:not(.hidden)')].filter(on).map((n) => n.id || n.className).join(', ');
        });
        if (bad) { covers.push(`${c.id}:menu under ${bad}`); console.log('  MENU COVERED', c.id, bad); }
        await p.evaluate(() => { closeMobileHudSheet(); if (activeDrawer) closeDrawer(); });
        await p.waitForTimeout(500);
      }
      continue;
    }
    if (!c.until) {
      try { await p.click('.tut-layer .tut-next', { timeout: 2500 }); } catch (e) { stalls.push(c.id + ':next'); console.log('  NEXT-BLOCKED', c.id); await p.evaluate(() => document.querySelector('.tut-layer .tut-next')?.click()); }
      if (c.finish) { await p.waitForTimeout(1200); await p.screenshot({ path: `${SHOTS}/901-after.png` }); }
      continue;
    }
    if (++tries > 30) {
      const h = c.tapBox ? await hit((c.tapBox[0] + c.tapBox[2]) / 2, (c.tapBox[1] + c.tapBox[3]) / 2) : 'no-rect';
      console.log(`  STALL ${c.id} rec=${c.rec} tgt=${c.target} box=${c.tapBox} hit=${h} text=${c.text}`);
      await p.screenshot({ path: `${SHOTS}/stall-${c.id}.png` });
      stalls.push(c.id);
      break;
    }
    if (!c.tapBox) { console.log('  no box', c.id, c.rec, c.target); await p.waitForTimeout(500); continue; }
    let x = (c.tapBox[0] + c.tapBox[2]) / 2, y = (c.tapBox[1] + c.tapBox[3]) / 2;
    // The phone's move plates are wedges sharing one box, so the middle can be a
    // neighbour's. Only then look for a point of its own: a tip lying over a
    // button must still count as a stall.
    const own = await p.evaluate(([sel, x, y, b]) => {
      const n = sel && document.querySelector(sel);
      const mid = document.elementFromPoint(x, y), plate = mid && mid.closest('.bc-slot');
      if (!n || !n.matches('.bc-slot') || !plate || plate === n) return null;
      for (let j = 1; j < 12; j++) for (let i = 1; i < 12; i++) {
        const px = b[0] + (b[2] - b[0]) * i / 12, py = b[1] + (b[3] - b[1]) * j / 12;
        const h = document.elementFromPoint(px, py);
        if (h && n.contains(h)) return [px, py];
      }
      return null;
    }, [c.rec, x, y, c.tapBox]);
    if (own) [x, y] = own;
    if (tries > 1) { console.log(`   tap ${tries} ${c.id} ${c.rec || c.target} hit=${await hit(x, y)}`); await p.screenshot({ path: `${SHOTS}/${String(seen.length).padStart(3, '0')}-${c.id}-tap${tries}.png` }).catch(() => {}); }
    await tap(x, y);
    await p.waitForTimeout(900);
  }
  fs.writeFileSync(`${SHOTS}/copy.txt`, copy.join('\n'));
  console.log('SEEN', seen.length, seen.join(' '));
  console.log('FINALE', JSON.stringify(finale));
  // A lesson that skips itself never stalls, so ask for it by name.
  if (seen.includes('t3-link-combo') && !seen.includes('t3-combo-chip')) stalls.push('t3-combo-chip:skipped');
  console.log('RESULT', JSON.stringify({ W, H, ADV, stalls, covers, stale, errors, seconds: Math.round((Date.now() - t0) / 1000) }));
  await browser.close();
  process.exit(stalls.length || covers.length || stale.length || errors.length || !finale ? 1 : 0);
})();
