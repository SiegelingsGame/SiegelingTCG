const { chromium, webkit } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const path = require('node:path');

const base = process.env.HUB_BASE_URL || 'http://127.0.0.1:8937';
const engine = process.env.HUB_BROWSER === 'webkit' ? webkit : chromium;
const executablePath = process.env.CHROMIUM_PATH || undefined;

(async function () {
  const browser = await engine.launch({ executablePath, headless: true });
  try {
    for (const [width, height] of [[390, 844], [320, 568], [844, 390], [1440, 900]]) {
      const portrait = width < height;
      const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce', hasTouch: width < 1000 });
      const errors = [];
      page.setDefaultTimeout(10000);
      await page.addInitScript(() => localStorage.setItem('siegelingsInstallGuideDismissed.v2', '1'));
      page.on('pageerror', error => errors.push(error.message));
      await page.route('**/api/**', route => route.fulfill({ status: 503, body: '{}' }));
      // Model Hosting's static rewrites, while keeping the real hub boot and navigation.
      await page.route(/\/(home|battle|siege|campaign|dominion|swarm)(?:\?|$)/, async route => {
        if (!route.request().isNavigationRequest()) return route.continue();
        const routePath = new URL(route.request().url()).pathname;
        if (routePath === '/home') return route.fulfill({ response: await route.fetch({ url: base + '/home-next.html' }) });
        return route.fulfill({ contentType: 'text/html', body: '<title>Destination</title><body><script src="/js/shield-navigation.js?v=19"></script><script>SiegelingsShieldNavigation.mountLinks()</script>' });
      });
      const ready = () => page.waitForFunction(() => document.documentElement.classList.contains('sn-settled'));
      const home = async () => { await page.goto(base + '/home'); await ready(); };
      const arrived = destination => page.waitForURL(url => url.pathname === destination);
      const beta = async () => {
        await page.locator('.sn-fab').click();
        await page.waitForFunction(() => document.querySelector('.sn-root').dataset.state === 'open');
        await page.getByRole('button', { name: 'Beta modes' }).click();
        assert.deepEqual(await page.locator('.sn-beta [data-destination]').evaluateAll(buttons => buttons.map(button => button.dataset.destination)), ['dominion', 'swarm']);
      };
      await home();
      const hero = page.locator('.sg-stage-play');
      const arena = page.locator('.sg-stage-mode.is-arena');
      const siege = page.locator('.sg-stage-mode:not(.is-arena)');
      assert.equal((await hero.textContent()).trim(), 'Adventure');
      assert.equal(await hero.getAttribute('href'), '/campaign');
      assert.match(await arena.innerText(), /Arena/);
      assert.equal(await arena.getAttribute('href'), '/battle');
      assert.equal(await siege.getAttribute('href'), '/siege');
      assert.equal(await page.locator('.sg-stage a[href="/dominion"]').count(), 0);
      if (portrait) {
        const [crown, left, right, fab] = await Promise.all([hero, siege, arena, page.locator('.sn-fab')].map(locator => locator.boundingBox()));
        assert(crown.y < right.y && left.x < fab.x && right.x > fab.x, 'Adventure crown and Siege/Arena flanks');
      }
      if (process.env.FAB_SHOTS) await page.screenshot({ path: path.join(process.env.FAB_SHOTS, 'fab-home-' + width + '.png') });
      await hero.click();
      await arrived('/campaign');
      // From a game page, the common shield router must also open Dominion.
      await beta();
      await page.getByRole('button', { name: /Dominion/ }).click();
      await arrived('/dominion');
      await home();
      await arena.click();
      await arrived('/battle');
      await home();
      await page.locator('.sg-stage-cards a[data-screen="play"]').click();
      const tiles = page.locator('.sg-modes .sg-mode');
      await tiles.first().waitFor();
      assert.deepEqual(await tiles.locator('h3').allTextContents(), ['Adventure', 'Siege', 'Arena', 'Events']);
      assert.deepEqual(await tiles.evaluateAll(nodes => nodes.map(node => node.getAttribute('href'))), ['/campaign', '/siege', '/battle', '/events']);
      await page.waitForFunction(() => Array.from(document.querySelectorAll('.sg-mode-bg')).every(img => img.complete && img.naturalWidth > 0));
      const [a, s, b, e] = await tiles.evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().toJSON()));
      assert.equal(a.y, s.y, 'Adventure and Siege share the first row');
      if (portrait) {
        assert(a.bottom < b.y && b.bottom < e.y && b.width >= 2 * a.width, 'Arena and Events take the next full-width rows');
      } else {
        assert.equal(a.y, b.y);
        assert.equal(b.y, e.y);
      }
      await ready();
      if (process.env.FAB_SHOTS) await page.screenshot({ path: path.join(process.env.FAB_SHOTS, 'fab-play-' + width + '.png') });
      await beta();
      if (process.env.FAB_SHOTS) await page.screenshot({ path: path.join(process.env.FAB_SHOTS, 'fab-beta-' + width + '.png') });
      await page.getByRole('button', { name: '‹ Back' }).click();
      assert.equal(await page.locator('.sn-beta').isVisible(), false);
      await page.getByRole('button', { name: 'Beta modes' }).click();
      await page.getByRole('button', { name: /Dominion/ }).click();
      await arrived('/dominion');
      assert.deepEqual(errors, []);
      console.log(width + '×' + height + ': Home, Play, Beta, and routes passed');
      await page.close();
    }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
