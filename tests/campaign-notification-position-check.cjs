// Serve src/main/resources/static locally; set CAMPAIGN_TEST_URL and CHROMIUM_EXECUTABLE as needed.
const assert = require('node:assert/strict');
const { chromium, devices } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = process.env.CAMPAIGN_TEST_URL || 'http://127.0.0.1:8789';
const message = 'Progress saved at the Dewmoor waystone.';
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE,
    args: ['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
  try {
    for (const [label, opts, flat] of [
      ['iPhone 13', devices['iPhone 13'], false],
      ['small portrait', { ...devices['iPhone 13'], viewport: {width:320,height:568} }, true],
      ['phone landscape', { ...devices['iPhone 13'], viewport: {width:844,height:390} }, true],
      ['desktop', {viewport:{width:1920,height:1080}}, true],
    ]) {
      const page = await browser.newPage({...opts,reducedMotion:'reduce'});
      const errors = []; page.on('pageerror', error => errors.push(error.stack));
      const run = {token:'notification-fixture',area:'wildlands',interior:'dewmoor',phase:'WORLD',
        playerName:'Bob',gold:127,level:1,starterId:'sundile',roster:[],
        story:{sparDone:true},unlockedLandIds:[],ralliedLandIds:[],lands:[],wilds:{},lastMessage:'Old Marrow: “Welcome to Dewmoor.”'};
      let saved = 0, presets = 0;
      await page.addInitScript(() => {
        localStorage.setItem('sieglingsCampaignToken','notification-fixture');
        sessionStorage.setItem('sieglingsAdventureBattleLocation',JSON.stringify({token:'notification-fixture',area:'wildlands',player:{x:560,y:438,facing:'up'},at:Date.now()}));
        document.addEventListener('DOMContentLoaded',()=>document.documentElement.style.setProperty('--sn-sat',innerWidth<innerHeight?'47px':'0px'));
      });
      await page.route('**/js/campaign.js?*', async route => {
        const response=await route.fetch();
        const body=(await response.text()).replace("  if (document.readyState === 'loading')",
          "  window.__noticeTest = { state, pressAct, renderWalking, openPresetFrom };\n  if (document.readyState === 'loading')");
        await route.fulfill({response,body});
      });
      await page.route('**/api/**', route => {
        const path = new URL(route.request().url()).pathname;
        if (path.endsWith('/village/point')) {
          assert.deepEqual(route.request().postDataJSON(),{action:'save'});
          saved++;
          return route.fulfill({json:{...run,lastMessage:message}});
        }
        if (path.endsWith('/preset')) { presets++; return route.fulfill({json:{...run,lastMessage:'Arena party set (2).',presetCells:{}}}); }
        return route.fulfill({json:path.endsWith('/options')?{starters:[]}:run});
      });
      await page.goto(origin+'/campaign.html'+(flat?'?hd=0':''),{waitUntil:'domcontentloaded'});
      await page.waitForFunction(()=>window.__noticeTest?.state.overworld?.active, null, {timeout:15000});
      await page.locator('.cm-bob-say:visible').filter({hasText:'Welcome to Dewmoor.'}).waitFor();
      await page.evaluate(() => {
        const game = window.__noticeTest, map = game.state.overworld;
        const stone = map.area.actors.find(actor => actor.act==='village-save');
        if (!stone) throw new Error('Missing village waystone');
        map.near=stone; game.pressAct();
      });
      const toast=page.locator('#cmToast'), bubble=page.locator('.cm-bob-say.is-up:visible');
      await bubble.filter({hasText:message}).waitFor();
      assert.equal(saved,1);
      assert.equal(await toast.isVisible(),false);
      await page.waitForTimeout(450);
      const noOverlap = (a,b) => a.x+a.width <= b.x-8 || a.x >= b.x+b.width+8 || a.y+a.height <= b.y-8 || a.y >= b.y+b.height+8;
      const b=await bubble.boundingBox(), j=await page.locator('.cm-road-stick:visible').boundingBox();
      assert.ok(b && j && noOverlap(b,j),label+': '+JSON.stringify({bubble:b,stick:j}));
      assert.ok(b.y>=0 && b.y+b.height <= await page.evaluate(()=>innerHeight),label+': bubble in viewport');
      await page.screenshot({path:'/tmp/campaign-notices-'+label.replace(/[^a-z0-9]/ig,'-')+'.png'});
      await page.evaluate(() => document.querySelector('.cm-bob-say').click());
      await page.evaluate(() => { const g=window.__noticeTest; g.renderWalking(g.state.run); });
      assert.equal(await bubble.count(),0,'rerender must not replay saved message');
      await page.evaluate(()=>window.__noticeTest.openPresetFrom());
      await page.locator('#cmPresetSave').click();
      await toast.filter({hasText:'ArenaTeam saved.'}).waitFor();
      assert.equal(presets,1);
      assert.equal(await bubble.count(),0,'ArenaTeam receipt should not also show as Bob bubble');
      const t=await toast.boundingBox(), j2=await page.locator('.cm-road-stick:visible').boundingBox();
      assert.ok(t && j2 && noOverlap(t,j2),label+': '+JSON.stringify({toast:t,stick:j2}));
      assert.equal(await toast.evaluate(el=>getComputedStyle(el).pointerEvents),'none');
      assert.deepEqual(errors,[]);
      await page.close();
      console.log(label+': one save bubble and one ArenaTeam toast clear of joystick');
    }
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
