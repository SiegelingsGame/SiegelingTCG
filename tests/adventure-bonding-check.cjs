/*
 * The bonding moment on the Adventure results card: each reaction must look different, score and explain itself.
 * Serves the static files itself and answers /api/campaign/bond, so no app is needed.
 * Usage: node tests/adventure-bonding-check.cjs [screenshot dir]
 */
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const ROOT = path.join(__dirname, '../src/main/resources/static');
const SHOTS = process.argv[2];
const TYPES = { '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp' };

const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (url === '/') {
    res.setHeader('content-type', 'text/html');
    return res.end('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/css/adventure-battle-results.css">'
      + '<body style="background:#0b101d"><script src="/js/siege-sprites.js"></script><script src="/js/adventure-battle-results.js"></script>');
  }
  const file = path.join(ROOT, url);
  if (!file.startsWith(ROOT) || !fs.existsSync(file)) { res.statusCode = 404; return res.end(); }
  res.setHeader('content-type', TYPES[path.extname(file)] || 'application/octet-stream');
  fs.createReadStream(file).pipe(res);
});

const view = (points, hearts, progress, toNext, health) => ({ points, hearts, maxHearts: 5, progress, toNext, health, nextHealthHeart: 3 });
const nature = { id: 'GENTLE', label: 'Gentle', summary: 'Loves warmth and care, and likes a quiet talk. Hates roughhousing.' };
const offer = {
  companion: { id: 'spoutyl', name: 'Spoutyl', element: 'WATER' },
  prompt: 'A quiet night on the trail. How do you spend it?', tell: 'Spoutyl leans in close and lets out a small sigh.',
  options: [{ id: 'COMFORT', label: 'Share a meal by the fire.' }, { id: 'GUARD', label: 'Take first watch together.' }, { id: 'SPAR', label: 'Challenge it to a practice bout.' }],
  bond: view(2, 0, 2 / 3, 1, 0)
};
const base = { nature, natureLearned: true, newHeart: false, healthGained: 0 };
const OUTCOMES = {
  LOVED: { ...base, choice: 'COMFORT', reaction: 'LOVED', headline: 'Spoutyl loved that!', text: 'Spoutyl curls up against you and closes its eyes. It feels safe with you.', change: 3, bond: view(5, 1, 0.5, 2, 1), newHeart: true, healthGained: 1 },
  UNMOVED: { ...base, choice: 'GUARD', reaction: 'UNMOVED', headline: 'Spoutyl wasn\'t moved.', text: 'Spoutyl stays for a while, then drifts off to sleep.', change: 0, bond: view(2, 0, 2 / 3, 1, 0) },
  DISLIKED: { ...base, choice: 'SPAR', reaction: 'DISLIKED', headline: 'Spoutyl didn\'t like that.', text: 'Spoutyl flinches and backs away. It needed kindness, and you raised your fists.', change: -1, bond: view(1, 0, 1 / 3, 2, 0) }
};

(async () => {
  await new Promise((r) => server.listen(0, r));
  const origin = 'http://localhost:' + server.address().port;
  const browser = await chromium.launch();
  const problems = [];

  async function run(name, size, mode, { failFirst, mon } = {}) {
    const page = await browser.newPage({ viewport: size });
    page.on('pageerror', (e) => problems.push(name + ': ' + e.message));
    await page.addInitScript(() => localStorage.setItem('sieglingsCampaignToken', 't'));
    const result = OUTCOMES[name];
    const posts = [];
    await page.route('**/api/campaign/bond', (route) => {
      const req = route.request();
      if (req.method() === 'GET') return route.fulfill({ json: mon ? { ...offer, companion: mon } : offer });
      posts.push(req.postDataJSON());
      return route.fulfill({ json: failFirst && posts.length === 1 ? { error: 'down' } : result });
    });
    await page.goto(origin);
    await page.evaluate((m) => AdventureBattleResults.show({ mode: m, theme: 'fire', location: 'Emberfall', encounter: 'Shade of Sundile', outcome: 'WIN',
      summary: 'Victory in the wilds.', stats: [['Rounds', 4], ['Foes defeated', 3], ['Gold earned', 5]], onContinue() {} }), mode);
    const tag = `${name.toLowerCase()}-${mode}-${size.width}x${size.height}`;
    await page.waitForSelector('.abr-answers button');
    assert.equal(await page.locator('.abr-walker').count(), 0, 'no scene for a Siegeling he already has');
    await page.waitForTimeout(400);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, tag + '-ask.png') });
    const spot = () => page.$eval('.abr-mon-spot', (e) => parseFloat(getComputedStyle(e).left));
    const before = await spot();
    const button = page.locator(`[data-choice="${result.choice}"]`);
    await button.click();
    if (failFirst) {
      await page.waitForFunction(() => document.querySelector('.abr-error').textContent);
      assert(await button.isEnabled(), 'a failed answer can be tried again');
      await button.click();
    }
    await page.waitForSelector('.abr-headline');
    await page.waitForTimeout(700);
    assert.equal(await page.locator('.abr-scene').count(), 0);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, tag + '-after.png') });
    const s = await page.evaluate(() => AdventureBattleResults.snapshot());
    assert.equal(s.reaction, name);
    assert(s.reply.includes(result.text) && s.reply.includes(nature.summary), s.reply);
    assert(!(await page.isVisible('.abr-answers')), 'one answer counts');
    assert.equal(posts.length, failFirst ? 2 : 1);
    const after = await spot();
    if (name === 'LOVED') assert(after > before + 5, 'it comes closer');
    if (name === 'DISLIKED') assert(after < before - 5, 'it backs away');
    if (!mon) {
      const strip = await page.$eval('.abr-clip i', (e) => e.style.backgroundImage);
      assert(strip.includes({ LOVED: 'cheer', UNMOVED: 'idle', DISLIKED: 'hurt' }[name]), strip);
    }
    const fit = await page.$eval('.adventure-battle-results', (d) => d.scrollWidth <= d.clientWidth);
    assert(fit, tag + ' scrolls sideways');
    await page.close();
    console.log('ok', tag);
  }

  /** Sizes are the story's: against Bob's own body, not the picture around it. */
  async function scale(id, name, rarity, times, size) {
    const page = await browser.newPage({ viewport: size });
    await page.addInitScript(() => localStorage.setItem('sieglingsCampaignToken', 't'));
    await page.route('**/api/campaign/bond', (route) => route.fulfill({ json: route.request().method() === 'GET'
      ? { ...offer, companion: { id, name, rarity } } : OUTCOMES.LOVED }));
    await page.goto(origin);
    await page.evaluate(() => AdventureBattleResults.show({ mode: 'siege', theme: 'fire', outcome: 'WIN', stats: [], onContinue() {} }));
    await page.waitForSelector('.abr-answers button');
    await page.waitForTimeout(500);
    const stage = page.locator('.abr-stage');
    const tag = `scale-${id}-${size.width}`;
    if (SHOTS) await stage.screenshot({ path: path.join(SHOTS, tag + '.png') });
    const m = await page.evaluate(() => {
      const box = (q) => document.querySelector(q).getBoundingClientRect();
      const s = box('.abr-stage'), mon = box('.abr-mon'), bob = box('.abr-bob');
      return { ratio: mon.height / (bob.height * 0.64), top: mon.top - s.top, bobTop: bob.top + bob.height * 0.33 - s.top };
    });
    assert(Math.abs(m.ratio - times) < 0.03, `${name} is ${m.ratio.toFixed(2)} of Bob, not ${times}`);
    assert(m.top > 0 && m.bobTop > 0, tag + ' leaves the stage');
    await page.click('[data-choice="COMFORT"]');
    await page.waitForSelector('.abr-headline');
    await page.waitForTimeout(700);
    if (SHOTS) await stage.screenshot({ path: path.join(SHOTS, tag + '-loved.png') });
    await page.close();
    console.log('ok', tag);
  }

  /** The approach plays first, the card follows by itself, and the Siegeling ends up in full view. */
  async function arrival(id, name, rarity, size, outcome, level) {
    const page = await browser.newPage({ viewport: size });
    page.on('pageerror', (e) => problems.push('arrival: ' + e.message));
    await page.addInitScript(() => localStorage.setItem('sieglingsCampaignToken', 't'));
    await page.route('**/api/campaign/bond', (route) => route.fulfill({ json: { ...offer, recruit: !level, companion: { id, name, rarity, element: 'FIRE' },
      teamXp: { amount: 25, levelUps: level ? [{ id, name, level, gains: ['+1 Health', '+1 ability power'] }, { id: 'cacty', name: 'Cacty', level: 10, gains: ['+1 Health', '−1 cost on every ability', 'Can evolve into Jackedty'] }] : [] } } }));
    await page.goto(origin);
    await page.evaluate((o) => AdventureBattleResults.show({ mode: 'siege', theme: 'fire', outcome: o, stats: [], onContinue() {} }), outcome);
    const tag = `arrival-${id}-${size.width}${level ? '-level' : ''}`;
    await page.waitForSelector('.abr-walker .abr-clip');
    assert(!(await page.isVisible('.adventure-battle-results')), 'the card waits for the approach');
    const seen = () => page.$eval('.abr-walker .abr-mon', (e) => { const b = e.getBoundingClientRect(); return { top: b.top, bottom: b.bottom, height: b.height }; });
    const sizes = [];
    for (const ms of [900, 800]) {
      await page.waitForTimeout(ms);
      sizes.push((await seen()).height);
      if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${tag}-${sizes.length}.png`) });
    }
    await page.waitForSelector('.abr-scene.has-arrived');
    await page.waitForTimeout(650);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, tag + '-3.png') });
    const end = await seen();
    assert(sizes[0] < sizes[1] && sizes[1] < end.height, 'it keeps coming closer: ' + sizes + ', ' + end.height);
    assert(end.top > 0 && end.bottom <= size.height, tag + ' ends out of view ' + JSON.stringify(end));
    if (level) assert.equal(await page.textContent('.abr-caption'), name + ' reached level ' + level + '!');
    await page.waitForSelector('.abr-answers button');
    assert.equal(await page.locator('.abr-scene').count(), 0);
    assert.match(await page.textContent('.abr-team'), /Each fighter earned 25 XP/);
    assert.equal(await page.locator('.abr-level-up').count(), level ? 2 : 0);
    const button = await page.$eval('.abr-continue', (e) => e.getBoundingClientRect().bottom);
    assert(button <= size.height, tag + ' hides the way out');
    await page.waitForTimeout(400);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, tag + '-card.png') });
    await page.close();
    console.log('ok', tag);
  }

  /** No offer, an offer that never comes, or less motion asked for: straight to the card. */
  async function noArrival(why) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: why === 'calm' ? 'reduce' : 'no-preference' });
    page.on('pageerror', (e) => problems.push(why + ': ' + e.message));
    await page.addInitScript(() => localStorage.setItem('sieglingsCampaignToken', 't'));
    await page.route('**/api/campaign/bond', (route) => (why === 'hangs' ? null : route.fulfill({ json: why === 'none' ? {} : { ...offer, recruit: true } })));
    await page.goto(origin);
    await page.evaluate(() => AdventureBattleResults.show({ mode: 'arena', theme: 'fire', outcome: 'LOSS', stats: [], onContinue() {} }));
    await page.waitForSelector('.adventure-battle-results[open]', { timeout: 2500 });
    assert.equal(await page.locator('.abr-walker').count(), 0);
    assert.equal(await page.isVisible('.abr-bond'), why === 'calm' && await page.waitForSelector('.abr-bond').then(() => true));
    await page.close();
    console.log('ok no approach:', why);
  }

  const phone = { width: 390, height: 844 }, desktop = { width: 1920, height: 1080 }, small = { width: 320, height: 568 };
  // Timed, so they run before the rest load the machine.
  await Promise.all([
    arrival('sundile', 'Sundile', 'COMMON', phone, 'WIN'), arrival('iternity', 'Iternity', 'LEGENDARY', phone, 'WIN'),
    arrival('solgator', 'Solgator', 'EPIC', desktop, 'WIN'), arrival('raydile', 'Raydile', 'UNCOMMON', phone, 'WIN'),
    arrival('sundile', 'Sundile', 'COMMON', phone, 'WIN', 4)
  ]);
  await Promise.all(['none', 'hangs', 'calm'].map(noArrival));
  await Promise.all([
    run('LOVED', phone, 'siege'), run('UNMOVED', phone, 'siege'), run('DISLIKED', phone, 'siege'),
    run('LOVED', desktop, 'arena', { failFirst: true }), run('DISLIKED', small, 'arena'),
    ...[phone, desktop].flatMap((size) => [
      scale('sundile', 'Sundile', 'COMMON', 0.46, size), scale('raydile', 'Raydile', 'UNCOMMON', 1, size),
      scale('solgator', 'Solgator', 'EPIC', 1.5, size), scale('iternity', 'Iternity', 'LEGENDARY', 3.2, size)]),
    run('LOVED', small, 'siege', { mon: { id: 'no-sheet', name: 'Spoutyl', artUrl: '/img/siegelings/iternity.webp' } })
  ]);
  assert.deepEqual(problems, []);
  await browser.close();
  server.close();
})().catch((e) => { console.error(e); process.exit(1); });
