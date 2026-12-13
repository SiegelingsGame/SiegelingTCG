// Screenshots of the Act 2 slice (draft #1425) on a phone. Scratch-branch tool, not part of the game.
const fs = require('node:fs');
const path = require('node:path');
const { chromium, devices } = require('playwright');
const origin = 'http://127.0.0.1:8789';
const out = path.join(__dirname, 'out');
fs.mkdirSync(out, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

const scenes = { notice: 11, watch: 11, friends: 9, elder: 4, legend: 3, elderPassed: 3, trueKnighting: 10 };

(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const phone = devices['iPhone 13'];
  for (const [scene, steps] of Object.entries(scenes)) {
    const page = await browser.newPage({ ...phone, reducedMotion: 'reduce' });
    page.on('pageerror', e => console.error(scene, 'pageerror', e.message));
    await page.goto(origin + '/campaign-cutscene-fixture.html?scene=' + scene, { waitUntil: 'load' });
    await sleep(1500);
    for (let i = 0; i < steps; i++) {
      await page.screenshot({ path: path.join(out, `scene-${scene}-${String(i).padStart(2, '0')}.png`) });
      if (await page.evaluate(() => window.__done)) break;
      await page.mouse.click(phone.viewport.width / 2, phone.viewport.height * 0.55);
      await sleep(900);
    }
    await page.close();
  }

  const options = JSON.parse(fs.readFileSync(path.join(__dirname, 'options.json'), 'utf8'));
  for (const [state, spot] of [['watch', [905, 700]], ['watch', [720, 440]], ['knight', [720, 440]], ['knight', [905, 700]]]) {
    const run = JSON.parse(fs.readFileSync(path.join(__dirname, `run-${state}.json`), 'utf8'));
    for (const flat of [false, true]) {
      const page = await browser.newPage({ ...phone, reducedMotion: 'reduce' });
      page.on('pageerror', e => console.error('map', state, 'pageerror', e.message));
      await page.addInitScript(({ token, spot }) => {
        localStorage.setItem('sieglingsCampaignToken', token);
        sessionStorage.setItem('sieglingsAdventureBattleLocation', JSON.stringify({
          token, area: 'sanctuary', player: { x: spot[0], y: spot[1], facing: 'up' }, at: Date.now()
        }));
      }, { token: run.token, spot });
      await page.route('**/api/**', route => route.fulfill({ json: route.request().url().includes('/options') ? options : run }));
      await page.goto(origin + '/campaign.html' + (flat ? '?hd=0' : ''), { waitUntil: 'load' });
      await sleep(9000);
      const name = `map-${state}-${spot.join('x')}-${flat ? 'flat' : 'hd'}`;
      await page.screenshot({ path: path.join(out, name + '.png') });
      // Open what is in reach (the action button), then capture the talk or scene.
      const btn = page.locator('[data-act-btn]:visible').first();
      if (await btn.count()) { await btn.click({ timeout: 3000 }).catch(() => {}); }
      else { await page.keyboard.press('Space').catch(() => {}); }
      await sleep(2500);
      await page.screenshot({ path: path.join(out, name + '-act.png') });
      await page.close();
    }
  }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
