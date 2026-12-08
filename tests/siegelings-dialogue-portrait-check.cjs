// Standalone campaign-dialogue browser regression; no campaign save or backend required.
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { readFile } = require('node:fs/promises');
const { resolve, extname, sep } = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assets = resolve(__dirname, '../src/main/resources/static');
const types = { '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp' };

const server = createServer(async (req, res) => {
  if (req.url === '/') {
    res.setHeader('Content-Type', 'text/html');
    res.end(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
      <link rel="stylesheet" href="/css/campaign.css">
      <main id="map" style="position:fixed;inset:0"></main>
      <aside id="hud" style="position:fixed;bottom:0;left:0;width:100%;height:88px"></aside>
      <script src="/js/campaign-dialogue.js"></script><script src="/js/campaign-dialogue-ui.js"></script>`);
    return;
  }
  try {
    const filepath = resolve(assets, '.' + new URL(req.url, 'http://localhost').pathname);
    if (!filepath.startsWith(assets + sep)) throw new Error('Outside asset directory');
    const data = await readFile(filepath);
    res.setHeader('Content-Type', types[extname(filepath)] || 'application/octet-stream');
    res.end(data);
  } catch { res.writeHead(404).end(); }
});

(async () => {
  let browser;
  try {
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE, args: ['--no-sandbox'] });
    for (const viewport of [{ width: 1280, height: 720 }, { width: 320, height: 690 }, { width: 568, height: 320 }]) {
      const page = await browser.newPage({ viewport, reducedMotion: 'reduce' });
      await page.goto(`http://127.0.0.1:${server.address().port}`);
      const portrait = page.locator('.cm-talk-portrait');
      const image = portrait.locator('img');
      await page.evaluate(() => {
        window.box = new CampaignDialogueBox(document.querySelector('#map'), act => { window.lastAct = act; });
        box.open('spar-kellan', { starter: 'Generoot' });
      });
      async function checkArt(id) {
        await page.waitForFunction(id => {
          const img = document.querySelector('.cm-talk-portrait img');
          return !img.hidden && img.currentSrc.includes('/' + id + '/') && img.naturalWidth >= 150;
        }, id);
      }
      await checkArt('kellan');
      assert.match(await page.locator('.cm-talk-plate b').textContent(), /Kellan/);
      const checkLayout = async () => {
        const rects = await page.evaluate(() => Object.fromEntries(
          ['.cm-talk-card', '.cm-talk-text', '.cm-talk-choices', '#hud'].map(s => {
            const { x, y, right, bottom } = document.querySelector(s).getBoundingClientRect();
            return [s, { x, y, right, bottom }];
          })
        ));
        assert(rects['.cm-talk-card'].x >= 0 && rects['.cm-talk-card'].right <= viewport.width);
        assert(rects['.cm-talk-card'].bottom < rects['#hud'].y);
        assert(rects['.cm-talk-card'].y > 0);
        assert(rects['.cm-talk-text'].bottom < rects['.cm-talk-choices'].y);
      };
      await checkLayout();

      await page.evaluate(() => box.open('road-milo', { starter: 'Generoot' }));
      await checkArt('milo');
      await checkLayout();
      await page.locator('.cm-talk-choices button', { hasText: 'Who are you?' }).click();
      await checkArt('milo');
      assert.match(await page.locator('.cm-talk-text').textContent(), /Glacia’s squire/);
      await page.evaluate(() => box.open('new-knight', { speaker: 'Nia', knight: 'Ser Airek' }));
      await checkArt('nia');
      assert(await page.locator('.cm-talk-choices button', { hasText: 'You earned it.' }).isVisible());

      await page.evaluate(() => {
        CampaignDialogue.trees['portrait-fixture'] = {
          speaker: 'Tessa',
          nodes: {
            start: { say: 'Take it from here.', choices: [{ text: 'Continue', next: 'bob' }] },
            bob: { speaker: 'Squire Bob', say: 'Thanks.', choices: [{ text: 'Continue', next: 'mira' }] },
            mira: { speaker: 'Mira', say: 'Safe travels.', choices: [{ text: 'Continue', next: 'scene' }] },
            scene: { speaker: '', say: 'Night falls.', choices: [{ text: 'Continue', act: 'end' }] }
          }
        };
        box.open('portrait-fixture', {});
      });
      await checkArt('tessa');
      await page.keyboard.press('1');
      await checkArt('squire-bob');
      await page.keyboard.press('1');
      assert(await portrait.isVisible());
      assert(await image.isHidden());
      assert.equal(await image.getAttribute('src'), null);
      await page.keyboard.press('1');
      assert(await portrait.isHidden());
      assert(await page.locator('.cm-talk-plate').isHidden());
      assert.equal(await page.locator('.cm-talk-text').textContent(), 'Night falls.');
      await page.keyboard.press('1');
      assert(await page.locator('.cm-talk').isHidden());
      assert.equal(await page.evaluate(() => lastAct), 'end');
      await page.evaluate(() => box.open('unknown-tree', {}));
      assert(await portrait.isHidden());
      assert(await page.locator('.cm-talk-text').isVisible());
      await page.close();
    }
    console.log('Campaign dialogue portraits, per-line speaker changes, fallback, keyboard choices, and three viewport layouts passed.');
  } finally {
    await browser?.close();
    server.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
