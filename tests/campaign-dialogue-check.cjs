// Conversations: nobody repeats themselves within a talk, people remember Bob between talks, and leaving ends a talk.
// `node tests/campaign-dialogue-check.cjs tables` runs the tables alone, without a browser.
const assert = require('node:assert/strict');
const D = require('../src/main/resources/static/js/campaign-dialogue.js');
globalThis.CampaignDialogue = D; require('../src/main/resources/static/js/campaign-dialogue-voices.js');

const CTX = { won: true, opening: '“Fancy a duel?”', firstSolo: true, knight: 'Glacia', gold: 500, starter: 'Sundile', partner: '', speaker: undefined, foilName: 'Nia', line: undefined, village: true };
const EVERYTHING = { ...CTX, rallied: true, sparred: true, training: true, line: '“Now.”', caves: '1', need: '2', iternity: 'Iternity', lords: true, opening: '“Well?”', followup: '“Well?”', partner: 'Fawny', knight: 'Glacia' };
const tables = {
  'every conversation runs dry without a word said twice'() {
    let talks = 0;
    for (const id of Object.keys(D.trees)) for (const base of [CTX, EVERYTHING]) {
      const ctx = { ...base }; if (id === 'passer-by' && !ctx.line) ctx.line = '“Hm.”';
      if (/outer-knight|act2-guide|spar-after/.test(id) && !ctx.line) continue;
      const book = {}, s = D.start(id, ctx, book), said = [], answered = [];
      for (let step = 0; ; step++) {
        assert.ok(step < 60, id + ' never ends');
        const v = D.view(s); assert.ok(v.text, id + ' says nothing'); assert.ok(v.choices.length, id + ' leaves no way on at ' + s.node);
        assert.ok(!/[{}]|undefined/.test(v.text + v.choices.map(c => c.text).join()), id + ' unfilled: ' + v.text);
        assert.ok(v.text !== said[said.length - 1], id + ' says the same thing twice running: ' + v.text);
        if (s.node !== 'start' || !said.length) assert.ok(!said.includes(v.text), id + ' repeats: ' + v.text);
        said.push(v.text);
        const node = D.trees[id].nodes[s.node];
        // ask whatever is still open, then go back, then whatever ends it
        const pick = v.choices.find(c => s.node === 'start' ? c.i >= 1000 || c.i >= 200 || (node.choices[c.i] && node.choices[c.i].next) : c.i < 100 && node.choices[c.i].next && node.choices[c.i].next !== 'start')
          || v.choices.find(c => c.i < 100 && node.choices[c.i].next === 'start') || v.choices[v.choices.length - 1];
        if (s.node === 'start') answered.push(pick.text);
        const out = D.choose(s, pick.i); if (out) break;
      }
      assert.equal(new Set(answered).size, answered.length, id + ' offers an answered question again: ' + answered);
      talks++;
    }
    assert.ok(talks > 100, String(talks));
  },
  'people know Bob the second time, and the third'() {
    for (const id of Object.keys(D.trees)) {
      if (/^(note\d|raider-(siege|arena)$|spar-|road-|town|passer|outer|act2|optional|new-knight)/.test(id)) continue;
      const book = {}, first = D.view(D.start(id, { ...CTX }, book)).text;
      if (/-home$/.test(id)) { const s = D.start(id, CTX, book); D.choose(s, 0); assert.equal(book[id].told.story, 1); }
      const second = D.view(D.start(id, { ...CTX }, book)).text, third = D.view(D.start(id, { ...CTX }, book)).text;
      assert.notEqual(second, first, id + ' greets a stranger again');
      if (!/-home$|^city-(?!shop|broker|trader)/.test(id)) assert.notEqual(third, second, id + ' has one greeting');
    }
  },
  'what was told is offered as a reminder, not as news'() {
    const book = {}, s = D.start('v-dewmoor', CTX, book), pick = (t, q) => { const c = D.view(q).choices.find(c => c.text.includes(t)); assert.ok(c, t + ' not in ' + D.view(q).choices.map(c => c.text)); return D.choose(q, c.i); };
    pick('stories', s); assert.match(D.view(s).text, /grandmother/); pick('something else', s);
    assert.match(D.view(s).text, /Anything else/); assert.ok(!D.view(s).choices.some(c => c.text.includes('stories')));
    pick('Farewell', s);
    const t = D.start('v-dewmoor', CTX, JSON.parse(JSON.stringify(book)));   // through storage and back
    assert.ok(D.view(t).choices.some(c => c.text === 'Got another story?'), 'the part he did not stay for');
    pick('Remind me', t); pick('stories', t); assert.match(D.view(t).text, /^“(As I said|Once more).*grandmother/);
  },
  'people react to what Bob did and to what others told him'() {
    const book = {}, open = (id, ctx) => D.view(D.start(id, { ...CTX, ...ctx }, book));
    open('v-ashgrove', {}); assert.match(open('v-ashgrove', { 'beat-cinder-maw': true }).text, /Cinder Maw went dark/);
    assert.doesNotMatch(open('v-ashgrove', { 'beat-cinder-maw': true }).text, /Cinder Maw went dark/, 'said once');
    assert.ok(!open('pyla', {}).choices.some(c => /ladle/.test(c.text)));
    book['v-cinderrest'] = { n: 1, told: { lore: 1 }, met: {} };
    const s = D.start('pyla', CTX, book), c = D.view(s).choices.find(c => /ladle/.test(c.text)); assert.ok(c);
    D.choose(s, c.i); assert.match(D.view(s).text, /nine bowls/);
    const bram = D.start('v-cinderrest', CTX, book); assert.ok(D.view(bram).choices.some(c => /very large ladle/.test(c.text)), 'and back again');
    const cut = D.start('v-harrow', CTX, book); D.cutOff(cut); assert.match(open('v-harrow', {}).text, /middle of my sentence/);
    for (const id of Object.keys(D.trees)) for (const q of [...(D.trees[id].asks || []), ...(D.trees[id].notes || [])]) for (const f of (q.if || '').split('&')) {
      const m = /^!?heard-([^:]+):(.+)$/.exec(f); if (!m) continue;
      assert.ok([m[1], 'city-' + m[1]].some(k => D.trees[k]?.nodes[m[2]]), id + ' waits for a line nobody has: ' + f);
    }
  },
  'a street has something new to say until it has not'() {
    const book = {}, heard = Array.from({ length: 6 }, () => D.folkLine('fire', book)); assert.equal(new Set(heard).size, 6, heard.join(' '));
  }
};

const base = process.env.CAMPAIGN_TEST_URL || 'http://127.0.0.1:8080';
async function open(b, more, at) {
  const p = await b.newPage({ viewport: { width: 390, height: 844 } }), errors = []; p.on('pageerror', e => errors.push(e.message));
  let run = { token: 'talk', area: 'wildlands', phase: 'WORLD', playerName: 'Squire', gold: 30, level: 1, rooms: [], starterId: 'sundile', starterElement: 'FIRE', roster: [], story: { sparDone: true }, unlockedLandIds: ['fire'], ralliedLandIds: [], clearedRivalLandIds: ['fire', 'ice', 'wind', 'earth'], lands: [], wilds: {}, currentLand: { name: 'x', id: 'wildlands' }, ...more };
  await p.addInitScript(([area, at]) => { localStorage.setItem('sieglingsCampaignToken', 'talk'); sessionStorage.setItem('sieglingsAdventureBattleLocation', JSON.stringify({ token: 'talk', area, player: { x: at[0], y: at[1], facing: 'up', atlas: 1 }, at: Date.now() })); }, [run.area, at]);
  await p.route('**/api/**', r => r.fulfill({ json: r.request().url().includes('/options') ? { starters: [] } : run }));
  await p.route('**/js/campaign-hd-map.js?*', async r => { const q = await r.fetch(); await r.fulfill({ response: q, body: await q.text() + '\n;(()=>{const l=CampaignAdventureMap.prototype.load;CampaignAdventureMap.prototype.load=function(...a){window.__m=this;return l.apply(this,a)}})();' }); });
  await p.goto(base + '/campaign.html?hd=0', { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => window.__m?.active && __m.area, null, { timeout: 45000 });
  return { p, errors };
}
const says = p => p.evaluate(() => JSON.parse(render_game_to_text()).dialogue);
const pick = async (p, t) => { await p.click('.cm-talk-text'); await p.locator('.cm-talk-choices button', { hasText: t }).click(); };
const pages = {
  async 'on the road: ask, be asked, walk away, be remembered'(b) {
    const { p, errors } = await open(b, {}, [2500, 2400]);
    const walkUp = () => p.evaluate(() => { const a = __m.area.actors.find(a => a.act === 'villager'); __m.onInteract('villager', a); return a.person; });
    const who = await walkUp(), hello = (await says(p)).text;
    await pick(p, 'advice'); const advice = (await says(p)).text; await pick(p, 'something else');
    const hub = await says(p); assert.notEqual(hub.text, hello); assert.ok(!hub.choices.some(c => /advice for the road/.test(c.text)), 'the answered question is gone');
    // a held key does not end it, a fresh push does, and Bob walks
    await p.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', repeat: true, bubbles: true }))); assert.ok(await says(p));
    const y = await p.evaluate(() => __m.player.y); await p.keyboard.down('ArrowDown'); assert.equal(await says(p), null, 'walking ends it');
    await p.waitForFunction(y => Math.abs(__m.player.y - y) > 8, y, { timeout: 8000 }); await p.keyboard.up('ArrowDown');
    await p.reload(); await p.waitForFunction(() => window.__m?.active && __m.area, null, { timeout: 45000 });
    assert.equal(await walkUp(), who); const back = await says(p); assert.notEqual(back.text, hello, 'remembered after a reload');
    await pick(p, 'Remind me'); await pick(p, 'advice'); assert.ok((await says(p)).text.endsWith(advice));
    await p.click('.cm-talk-leave'); assert.equal(await says(p), null); assert.ok(await p.evaluate(() => __m.active));
    assert.deepEqual(errors, []); await p.close();
  },
  async 'leaving any other way ends it too, unless a squire has stopped him'(b) {
    const { p, errors } = await open(b, { clearedRivalLandIds: ['ice', 'wind', 'earth'], story: { sparDone: true, foil: 'Kellan' } }, [2500, 2400]);
    const villager = () => p.evaluate(() => __m.onInteract('villager', __m.area.actors.find(a => a.act === 'villager')));
    await villager(); await p.mouse.move(200, 200); await p.mouse.down(); await p.mouse.move(200, 260, { steps: 4 }); await p.mouse.up(); assert.equal(await says(p), null, 'a push on the map');
    await villager(); await p.keyboard.press('Escape'); assert.equal(await says(p), null, 'Escape');
    await villager(); await p.evaluate(() => CampaignPaperMap.open()); await p.waitForFunction(() => CampaignPaperMap.isOpen(), null, { timeout: 8000 }); assert.equal(await says(p), null, 'the map');
    await p.evaluate(() => CampaignPaperMap.close()); await p.waitForFunction(() => __m.active, null, { timeout: 8000 });
    await p.evaluate(() => __m.onInteract('road-rival', __m.area.actors.find(a => a.act === 'road-rival')));
    assert.ok(await says(p)); assert.ok(await p.isHidden('.cm-talk-leave')); await p.keyboard.press('Escape'); await p.keyboard.press('ArrowDown'); await p.mouse.move(200, 200); await p.mouse.down(); await p.mouse.move(200, 270, { steps: 4 }); await p.mouse.up();
    assert.equal(await p.evaluate(() => { CampaignPaperMap.open(); return CampaignPaperMap.isOpen(); }), false, 'nor travel away');
    assert.ok(await says(p), 'a squire lets nobody walk off'); assert.ok(!(await p.evaluate(() => __m.active)));
    assert.deepEqual(errors, []); await p.close();
  }
};

(async () => {
  const only = process.argv[2] || ''; let failed = 0, b = null;
  const go = async (n, f) => { try { await f(); console.log('passed', n); } catch (e) { failed++; console.log('FAILED', n, '\n  ', e.message); } };
  for (const n of Object.keys(tables)) if (!only || only === 'tables' || n.includes(only)) await go(n, tables[n]);
  const list = Object.keys(pages).filter(n => !only || n.includes(only));
  if (list.length) { b = await require(process.env.PLAYWRIGHT_MODULE || 'playwright').chromium.launch({ args: ['--no-sandbox'] }); for (const n of list) await go(n, () => pages[n](b)); await b.close(); }
  process.exitCode = failed ? 1 : 0;
})();
