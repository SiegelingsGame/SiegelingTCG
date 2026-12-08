// Start a static server in src/main/resources/static, then run with BASE_URL.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || '/opt/node22/lib/node_modules/playwright');
const base = process.env.BASE_URL || 'http://127.0.0.1:8938';
const assets = {
  water: ['Conchious', 'conchious'], metal: ['Siegebot','siegebot'], poison: ['Toxsleaf','toxsleaf'],
  electric: ['Zeel','new-siegli'], light: ['Patience','patience'], shadow: ['Penitence','penitence'],
  psychic: ['Gos','gos'], undead: ['Mors','mors']
};
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  try {
    const seen = [];
    for (const [width,height] of [[390,844],[1920,1080]]) {
      const p = await b.newPage({ viewport: {width,height}, reducedMotion: width === 1920 ? 'reduce' : 'no-preference' });
      p.setDefaultTimeout(6000);
      const errors = [];
      const local = process.env.STATIC_DIR;
      if (local) await p.route(base+'/**', r => {
        const file = path.join(local, new URL(r.request().url()).pathname);
        return fs.existsSync(file) && fs.statSync(file).isFile() ? r.fulfill({path:file}) : r.fulfill({status:404});
      });
      p.on('pageerror', e => { errors.push(e.message); console.error(e.stack); });
      await p.route('**/js/campaign-adventure-map.js?*', r => r.fulfill({contentType:'application/javascript',
        body:'window.CampaignAdventureMap = function () {this.load = function (host) {this.root = host;}; this.enable = function (v) {window.__walking = v;};};'}));
      await p.route('**/js/campaign-hd-map.js?*', r => r.fulfill({contentType:'application/javascript',body:''}));
      await p.route('**/api/campaign/options', r => r.fulfill({json:{starters:[], accountRunToken:'chapter-fixture'}}));
      const sigils = Object.keys(assets).map(element => ({element,landId:element,shrineOpen:element==='water',earned:false}));
      await p.route('**/api/campaign/settle', r => r.fulfill({json:{token:'chapter-fixture',phase:'LAND',area:'water',sigils}}));
      await p.goto(base+'/campaign.html', {waitUntil:'domcontentloaded'});
      await p.locator('.cm-intro-dock').getByRole('button',{name:'Continue',exact:true}).click();
      await p.locator('[data-legendary-chapter=water]').waitFor();
      assert.equal(await p.evaluate(() => window.__walking), false);
      await p.getByRole('button',{name:'Continue',exact:true}).click();
      await p.locator('[data-legendary-chapter]').waitFor({state:'detached'});
      assert.equal(await p.evaluate(() => window.__walking), true);
      await p.reload({waitUntil:'domcontentloaded'});
      await p.locator('.cm-intro-dock').getByRole('button',{name:'Continue',exact:true}).click();
      await p.waitForFunction(() => document.body.dataset.screen === 'land');
      assert.equal(await p.locator('[data-legendary-chapter]').count(), 0);
      await p.locator('.sn-fab').click();
      await p.locator('#cmMenu [data-panel="journal"]').click();
      await p.locator('#cmMenu [data-panel="log"]').click();
      assert.equal(await p.locator('#cmMenuBody [data-chapter-page]').count(),1);
      assert.equal(await p.locator('#cmMenuBody [data-chapter-page]').textContent(),'Conchious');
      await p.locator('#cmMenuBody [data-chapter-page=water]').click();
      await p.locator('[data-legendary-chapter=water]').waitFor();
      await p.keyboard.press('Escape');
      await p.locator('[data-legendary-chapter]').waitFor({state:'detached'});
      assert.equal(await p.locator('#cmMenu').evaluate(menu => menu.hidden),false,'Escape closes only the page');

      for (const [element,[label,asset]] of Object.entries(assets)) {

        await p.evaluate(el=>window.CampaignIntro.playChapter(el), element);
        const chapter=p.locator('[data-legendary-chapter='+element+']');
        assert.equal(await chapter.locator('h1').textContent(),label);
        await p.waitForFunction(path=>{
          const img=new Image(); img.src=path;
          return img.complete && img.naturalWidth>0;
        },'/img/sprites/legendaries/'+asset+'-paper.webp');
        await p.waitForTimeout(width===390?850:75);
        const canvas=chapter.locator('canvas');
        const hash=await canvas.evaluate(c=>c.toDataURL().slice(-1500));
        assert.ok(!seen.slice(-8).includes(hash),'each page paints distinct artwork');
        seen.push(hash);
        const box=await chapter.getByRole('button',{name:'Continue',exact:true}).boundingBox();
        assert.ok(box.x>=0 && box.x+box.width<=width && box.y>=0 && box.y+box.height<=height);
        if(process.env.SCREEN_DIR) await p.screenshot({path:process.env.SCREEN_DIR+'/'+width+'-'+element+'.png'});
        await p.keyboard.press('Escape');
        await chapter.waitFor({state:'detached'});
      }
      assert.deepEqual(errors,[]);
      console.log(width+'x'+height+': all eight pages, locked Journal entries, replay, and once-per-save reveal passed');
      await p.close();
    }
  } finally { await b.close(); }
})().catch(e=>{ console.error(e); process.exitCode=1; });
