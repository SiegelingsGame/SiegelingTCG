// Start a static server in src/main/resources/static and set SIEGE_URL if needed.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.SIEGE_URL || 'http://127.0.0.1:8768';
const sigil = {id:'evolution-2-sigil',kind:'EVOLUTION2',icon:'✨',name:'Evolution 2 Sigil',effect:'Allows a third-stage evolution'};
const heal = {id:'healing-potion',kind:'HEAL',icon:'🧪',name:'Healing Potion',effect:'Restore 50% HP to one ally'};
const revive = {id:'revive-card',kind:'REVIVE',icon:'🪶',name:'Revive Card',effect:'Revive a fallen Siegeling at 50% HP'};
const trinket = {id:'oak-charm',kind:'CHARM',icon:'🍂',name:'Oak Charm',effect:'Carry the protection of the forest'};
const unit = (id,name,element,hp,maxHp,gear,stage3) => ({
  id,name,element,hp,maxHp,alive:hp>0,item:gear,cards:[],speed:8,hasStage3Evolution:stage3,
  artUrl:'/swarm/art/'+name.toLowerCase()+'.webp'
});
const run = {
  token:'t', mode:'STANDARD', status:'ACTIVE', slot:'SIEGE', gold:33,
  knight:{...unit('b','Squire Bob','NEUTRAL',42,42),unitId:'knight-unit',artUrl:'/img/sprites/squire-bob/portrait.webp'},
  party:[unit('d','Draco','FIRE',12,30,null,false),unit('s','Sundile','FIRE',26,26,sigil,true),unit('w','Spookweed','UNDEAD',0,24)],
  deckSize:12, deckList:[], knightBag:[revive,heal], inventory:[],
  land:{kind:'ELEMENTAL',name:'Ironhold',feature:'Iron Foundry',terrain:'Iron cover',elements:['METAL'],background:'/img/lands/metal.webp'},
  map:[
    {id:'start',label:'Start',type:'START',row:0,col:0,cleared:true,next:['forge','treasure']},
    {id:'forge',label:'Forge',type:'SMITH',row:1,col:0,reachable:true,next:['rest','rest2']},
    {id:'treasure',label:'Cache',type:'CACHE',row:1,col:1,reachable:true,next:['rest','rest2']},
    {id:'rest',label:'Rest Camp',type:'REST',row:2,col:0,next:[]},
    {id:'rest2',label:'Rest Camp',type:'REST',row:2,col:1,next:[]}
  ], currentNodeId:'start'
};
const embers = {
  name:'Embers',element:'FIRE',ownerId:'s',effect:'DAMAGE',target:'ENEMY_SINGLE',
  cardArt:{url:'/swarm/art/sundile.webp'},value:5,actionCost:0,status:'BURN',statusChance:20,mods:[]
};
const infused = {
  ...embers,infuse:'RUST',infuseChance:30,mods:[{id:'INFUSE_RUST',name:'Infuse',rarity:'UNCOMMON',icon:'🧪'}]
};
const ampChoice = {
  unitId:'s',unitName:'Sundile',element:'FIRE',level:2,
  options:[
    {id:'i',moveName:'Embers',mod:'INFUSE_RUST',modName:'Infuse',modIcon:'🧪',modShort:'+Rust status',
      modRarity:'UNCOMMON',element:'FIRE',faceFrom:embers,faceTo:infused},
    {id:'n',moveName:'Ember Strike',element:'FIRE',faceFrom:embers,faceTo:{...embers,value:6}}
  ]
};
async function check() {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try {
    for (const [width,height] of [[390,844],[320,568],[844,390],[1920,1080]]) {
      const phone = width < 1000;
      const p = await browser.newPage({viewport:{width,height},isMobile:phone,hasTouch:phone,reducedMotion:'reduce'});
      const errors = [], requests = [];
      p.on('pageerror', e => errors.push(e.message));
      await p.addInitScript(() => localStorage.setItem('siegeToken','t'));
      let result = structuredClone(run);
      await p.route('**/api/**', async route => {
        const req = route.request();
        const path = new URL(req.url()).pathname;
        if (!path.startsWith('/api/siege/')) return route.fulfill({json:{}});
        if (req.method() === 'POST' && /\/(knight\/use|item\/equip|item\/unequip)$/.test(path)) {
          const body = req.postDataJSON();
          requests.push({path,body});
          const member = result.party.find(u => u.id === (body.memberId || body.targetId));
          if (path.endsWith('/unequip')) {
            result.inventory.push(member.item);
            // Force the short-form tray to scroll with a large loot haul.
            result.inventory.push(...Array.from({length:8}, (_, i) => ({...trinket,id:'oak-'+i,name:'Oak Charm '+(i+1)})));
            member.item = null;
          } else if (path.endsWith('/equip')) {
            member.item = result.inventory.find(it => it.id === body.itemId);
            result.inventory = result.inventory.filter(it => it.id !== body.itemId);
          } else {
            result.knightBag = result.knightBag.filter(it => it.id !== body.itemId);
            member.hp = body.itemId === heal.id ? member.maxHp : member.maxHp/2;
            member.alive = true;
          }
        }
        await route.fulfill({json:path.endsWith('/run/active') ? {runs:[result]} : result});
      });
      await p.goto(base+'/adventure.html');
      await p.locator('#resumeContinueBtn').first().click();
      const portrait = width < height;
      await p.locator(portrait ? '#sfabItemsBtn' : '#inventoryBtn').click();
      const tray = p.getByRole('dialog',{name:'Warband Inventory'});
      await tray.waitFor();
      assert.equal(await tray.locator('.inv-pack-unit').count(),4);
      assert.equal(await tray.locator('.inv-pack-portrait img').count(),4);
      assert.match(await tray.locator('#invBag').textContent(), /No gear packed/);
      assert.deepEqual(await tray.evaluate(el => {
        const r=el.getBoundingClientRect(), b=el.querySelector('.inv-body');
        return [r.top>=0,r.bottom<=innerHeight+1,b.scrollWidth<=b.clientWidth+1];
      }),[true,true,true]);
      if (process.env.SIEGE_INV_SHOTS) {
        await p.waitForFunction(() => Array.from(document.querySelectorAll('.inv-pack-portrait img')).every(i => i.complete && i.naturalWidth));
        await p.screenshot({path:process.env.SIEGE_INV_SHOTS+'/pack-'+width+'.png'});
      }
      await tray.getByRole('button',{name:'Use Healing Potion'}).click();
      assert.deepEqual(await tray.locator('.inv-target-action').evaluateAll(xs => xs.map(x => x.getAttribute('aria-label'))), ['Heal Draco']);
      assert.equal(requests.length,0,'Choosing a supply must not spend it');
      assert.match(await tray.getByRole('status').textContent(), /Choose an injured ally/);
      await tray.getByRole('button',{name:'Heal Draco'}).click();
      await tray.getByText('30 / 30 HP').waitFor();
      assert.equal(requests.at(-1).body.targetId,'d');
      await tray.getByRole('button',{name:'Use Revive Card'}).click();
      assert.deepEqual(await tray.locator('.inv-target-action').evaluateAll(xs => xs.map(x => x.getAttribute('aria-label'))), ['Revive Spookweed']);
      await tray.getByRole('button',{name:'Cancel'}).click();
      assert.equal(requests.length,1,'Cancel must not consume an item');
      await tray.getByRole('button',{name:'Return Evolution 2 Sigil from Sundile to backpack'}).click();
      const equip = tray.getByRole('button',{name:'Equip Evolution 2 Sigil',exact:true});
      await equip.click();
      assert.deepEqual(await tray.locator('.inv-target-action').evaluateAll(xs => xs.map(x => x.getAttribute('aria-label'))), ['Equip Sundile']);
      if (process.env.SIEGE_INV_SHOTS) await p.screenshot({path:process.env.SIEGE_INV_SHOTS+'/equip-'+width+'.png'});
      await tray.getByRole('button',{name:'Equip Sundile'}).click();
      await tray.getByRole('button',{name:'Return Evolution 2 Sigil from Sundile to backpack'}).waitFor();
      assert.equal(requests.at(-1).body.memberId,'s');
      await tray.getByRole('button',{name:'Use Revive Card'}).click();
      await tray.getByRole('button',{name:'Revive Spookweed'}).click();
      await tray.getByText('12 / 24 HP').waitFor();
      await (portrait ? p.locator('#detailCloseBtn') : tray.getByRole('button',{name:'Close inventory'})).click();
      await tray.waitFor({state:'hidden'});
      result = {...result,ampChoice};
      await p.reload();
      await p.locator('#resumeContinueBtn').first().click();
      const card = p.locator('#ampGrid [data-id="i"]');
      await card.locator('.pcf-panel-infused').waitFor();
      assert.equal(await card.locator('.spoil-ribbon').count(),1);
      assert.equal(await card.locator('.pcf-mod, .spoil-stamp').count(),0);
      assert.match(await card.locator('.pcf-infuse').textContent(), /30% Rust/);
      assert.match(await card.locator('.pcf-status:not(.pcf-infuse)').textContent(), /20% Burn/);
      const aboveSeal = await card.locator('.pcf-infuse').evaluate(row => {
        const face = row.closest('.pc-framed').getBoundingClientRect();
        return (face.bottom - row.getBoundingClientRect().bottom) / face.height;
      });
      assert.ok(aboveSeal > .087, 'Infuse status should clear the bottom seal');
      if (process.env.SIEGE_INV_SHOTS) await p.screenshot({path:process.env.SIEGE_INV_SHOTS+'/infuse-'+width+'.png'});
      assert.deepEqual(errors,[]);
      console.log('Siege inventory and Infuse passed:',width,height);
      await p.close();
    }
  } finally { await browser.close(); }
}
check().catch(e => { console.error(e); process.exitCode=1; });
