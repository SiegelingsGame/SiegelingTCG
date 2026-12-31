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
  artUrl:'/img/siegelings/'+name.toLowerCase()+'.webp'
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
  cardArt:{url:'/img/siegelings/sundile.webp'},value:5,actionCost:0,status:'BURN',statusChance:20,mods:[]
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
run.party[1].cards = [
  {...infused,name:'Embers ★',description:'Deal 3 Fire Damage',mods:[{...infused.mods[0],short:'+Rust status'}]},
  {...embers,name:'Fire Burst +',value:11,actionCost:2},
  {name:'Move Link ★',element:'NEUTRAL',effect:'SWAP',target:'ALLY_SINGLE',value:0,actionCost:1,rider:'HEAL',riderValue:3},
  {...embers,name:'Cinder Wake',value:8,actionCost:1}
];
run.party[0].cards = [embers, {...embers}, {...embers,name:'Embers +',value:7}, {...embers}];
run.party[1].forms = [
  {name:'Sundile',element:'FIRE',artUrl:'/img/siegelings/sundile.webp',maxHp:26,speed:8,
   learnNext:[{...embers,name:'Solar Flare'}]},
  {name:'Suncrest',element:'FIRE',artUrl:'/img/siegelings/blastro.webp',maxHp:36,speed:9,
   learnNext:[{...embers,name:'Solar Storm'}]},
  {name:'Solgator',element:'FIRE',artUrl:'/img/siegelings/solgator.webp',maxHp:52,speed:10,
   special:{...embers,name:'Solar Crown',signature:true}}
];
run.party[0].forms = [
  {...run.party[0],learnNext:[{...embers,name:'Fire Spiral'}]},
  {name:'Dracoil',element:'FIRE',artUrl:'/img/siegelings/dracoil.webp',maxHp:42,speed:9}
];
run.knight.activeSpec = {name:'Squire Bob: Pep Talk',element:'NEUTRAL',effect:'HEAL',target:'ALLY_SINGLE',value:4,actionCost:2};
run.knight.passiveName = 'Marshal';
run.knight.passive = 'Mustering your warband.';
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
      const moves = p.locator('#unitModal');
      const closeDetail = p.locator('#detailCloseBtn');
      // The map is docked at every size, so every size walks the same trays.
      {
        await p.locator('#sfabKeyBtn').click();
        const row = p.locator('.sfab-wrow').filter({hasText:'Solgator'});
        assert.match(await row.locator('.siege-equipped').textContent(), /Equipped Evolution 2 Sigil/);
        assert.equal(await p.locator('.sfab-wrow').filter({hasText:'Draco'}).locator('.siege-equipped').count(),0);
        if (process.env.SIEGE_INV_SHOTS) await p.screenshot({path:process.env.SIEGE_INV_SHOTS+'/warband-'+width+'.png'});
        await row.click();
      }
      await moves.waitFor();
      assert.match(await moves.locator('.siege-equipped').textContent(), /Allows a third-stage evolution/);
      const tabs = moves.locator('.um-form');
      assert.equal(await tabs.count(),3);
      assert.match(await moves.locator('.um-head.is-sigil-form').textContent(),/Solgator.*52/);
      assert.match(await moves.locator('.um-art').getAttribute('style'),/solgator/);
      assert.equal(await moves.locator('.um-card').count(),7);
      assert.match(await moves.textContent(),/Solar Crown.*Ultimate.*Solar Storm.*Solar Flare/s);
      await tabs.first().click();
      assert.equal(await moves.locator('.um-card').count(),4);
      assert.match(await moves.locator('.um-head').textContent(),/Sundile/);
      assert.equal(await moves.locator('.um-head.is-sigil-form').count(),0);
      await tabs.nth(1).click();
      assert.equal(await moves.locator('.um-card').count(),5);
      assert.match(await moves.locator('.um-head').textContent(),/Suncrest/);
      await tabs.last().click();
      assert.equal(requests.length,0);
      assert.match(await moves.getByText('Cinder Wake',{exact:false}).textContent(), /Cinder Wake/);
      assert.match(await moves.locator('.um-card').filter({hasText:'Embers'}).textContent(), /5 dmg.*20% Burn.*30% Rust.*Infuse/s);
      assert.match(await moves.locator('.um-card').filter({hasText:'Fire Burst'}).textContent(), /Upgraded.*11 dmg · 2 AP/s);
      assert.match(await moves.locator('.um-card').filter({hasText:'Move Link'}).textContent(), /Both allies heal 3 HP/);
      assert.doesNotMatch(await moves.textContent(), /Deal 3 Fire Damage/);
      if (process.env.SIEGE_INV_SHOTS) await p.screenshot({path:process.env.SIEGE_INV_SHOTS+'/moves-'+width+'.png'});
      await closeDetail.click();
      await p.locator('#sfabKeyBtn').click();
      await p.locator('.sfab-wrow').filter({hasText:'Draco'}).click();
      assert.equal(await tabs.count(),2);
      assert.equal(await tabs.first().getAttribute('aria-pressed'),'true');
      await tabs.last().click();
      assert.match(await moves.textContent(),/Dracoil.*Fire Spiral/s);
      await closeDetail.click();
      {
        await p.locator('.sn-fab').click();
        await p.getByRole('button',{name:'War Deck',exact:true}).click();
        const deck = p.locator('#mapMenu');
        assert.equal(await deck.locator('details').count(),3);
        assert.equal(await deck.locator('details[open]').count(),0);
        const group = deck.locator('[data-deck-member="s"]');
        const other = deck.locator('[data-deck-member="d"]');
        assert.match(await group.locator('summary .siege-equipped').textContent(), /Evolution 2 Sigil/);
        assert.equal(await group.getByRole('button',{name:/Cinder Wake/}).isVisible(),false);
        await group.locator('summary').click();
        await other.locator('summary').click();
        assert.equal(await deck.locator('details[open]').count(),2);
        // Copies share a row; the upgraded one keeps its own, marked.
        assert.equal(await other.locator('.um-count').count(),1);
        assert.match(await other.locator('.sfab-qrow').filter({hasText:'×3'}).textContent(), /Embers×3/);
        assert.match(await other.locator('.sfab-qrow.is-modified').textContent(), /Embers \+Upgraded/);
        if (process.env.SIEGE_INV_SHOTS) await p.screenshot({path:process.env.SIEGE_INV_SHOTS+'/wardeck2-'+width+'.png'});
        await other.locator('summary').click();
        assert.equal(await deck.locator('details[open]').count(),1);
        const upgraded = group.getByRole('button',{name:/Embers.*Infuse/});
        assert.match(await upgraded.textContent(), /30% Rust/);
        if (process.env.SIEGE_INV_SHOTS) await p.screenshot({path:process.env.SIEGE_INV_SHOTS+'/wardeck-'+width+'.png'});
        await upgraded.click();
        assert.match(await moves.textContent(), /Infuse.*Rust status/);
        await p.locator('#detailBackBtn').click();
        assert.equal(await deck.locator('details[open]').count(),1,'Back preserves the expanded Siegeling');
        await group.getByRole('button',{name:/Cinder Wake/}).waitFor();
        await group.locator('summary').click();
        assert.equal(await group.getByRole('button',{name:/Cinder Wake/}).isVisible(),false);
        await p.locator('#detailCloseBtn').click();
        const trackTray = p.getByRole('dialog',{name:'Music'});
        const menuMusic = async () => {
          await p.locator('.sn-fab').click();
          await p.locator('#mapMenu [data-act="music"]').click();
          await trackTray.waitFor();
        };
        await menuMusic();
        assert.match(await p.locator('#detailBackBtn').textContent(),/Back/);
        assert.match(await p.locator('#detailCloseBtn').textContent(),/Close/);
        assert.equal(await p.locator('#sfabItemsBtn').isVisible(),false);
        assert.equal(await p.locator('#sfabKeyBtn').isVisible(),false);
        await trackTray.getByRole('button',{name:'Show queue'}).click();
        assert.equal(await trackTray.locator('[data-music-view]').getAttribute('aria-pressed'),'true');
        assert.equal(await p.locator('#detailBackBtn').isVisible(),true);
        if (process.env.SIEGE_INV_SHOTS) await p.screenshot({path:process.env.SIEGE_INV_SHOTS+'/music-'+width+'.png'});
        await p.locator('#detailBackBtn').click();
        await trackTray.waitFor({state:'hidden'});
        await p.locator('#mapMenu [data-act="deck"]').waitFor();
        await p.locator('#mapMenu [data-act="music"]').click();
        await trackTray.waitFor();
        await p.locator('#detailCloseBtn').click();
        await trackTray.waitFor({state:'hidden'});
        assert.equal(await p.locator('#mapMenu').isVisible(),false);
        await p.locator('#sfabItemsBtn').waitFor();
      }
      await p.locator('#sfabItemsBtn').click();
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
      await tray.getByRole('button',{name:'Return Evolution 2 Sigil from Solgator to backpack'}).click();
      const equip = tray.getByRole('button',{name:'Equip Evolution 2 Sigil',exact:true});
      await equip.click();
      assert.match(await p.locator('#partyStrip').textContent(),/Sundile/);
      assert.deepEqual(await tray.locator('.inv-target-action').evaluateAll(xs => xs.map(x => x.getAttribute('aria-label'))), ['Equip Sundile']);
      if (process.env.SIEGE_INV_SHOTS) await p.screenshot({path:process.env.SIEGE_INV_SHOTS+'/equip-'+width+'.png'});
      await tray.getByRole('button',{name:'Equip Sundile'}).click();
      await tray.getByRole('button',{name:'Return Evolution 2 Sigil from Solgator to backpack'}).waitFor();
      assert.equal(requests.at(-1).body.memberId,'s');
      assert.match(await p.locator('#partyStrip').textContent(),/Solgator/);
      await tray.getByRole('button',{name:'Use Revive Card'}).click();
      await tray.getByRole('button',{name:'Revive Spookweed'}).click();
      await tray.getByText('12 / 24 HP').waitFor();
      await p.locator('#detailCloseBtn').click();
      await tray.waitFor({state:'hidden'});
      const tierOne = structuredClone(result);
      tierOne.party[1].item = {...sigil,kind:'EVOLUTION',name:'Evolution Sigil',id:'evolution-sigil'};
      await p.evaluate(run => window.SiegeClient.applyRun(run), tierOne);
      await p.locator('#sfabKeyBtn').click();
      await p.locator('.sfab-wrow.is-sigil-form').filter({hasText:'Suncrest'}).click();
      assert.equal(await tabs.nth(1).getAttribute('aria-pressed'),'true');
      assert.match(await p.evaluate(() => JSON.parse(window.render_game_to_text()).buildForm),/Suncrest/);
      await tabs.last().click();
      await closeDetail.click();
      await p.locator('#sfabKeyBtn').click();
      await p.locator('.sfab-wrow.is-sigil-form').click();
      assert.equal(await tabs.nth(1).getAttribute('aria-pressed'),'true');
      await closeDetail.click();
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
      console.log('Siege inventory, Warband, War Deck, Music, and Infuse passed:',width,height);
      await p.close();
    }
  } finally { await browser.close(); }
}
check().catch(e => { console.error(e); process.exitCode=1; });
