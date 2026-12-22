const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.SIEGE_URL || 'http://127.0.0.1:8768';
const art = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><circle cx="32" cy="32" r="28" fill="teal"/></svg>');
const unit = (id,name,element) => ({id,name,element,artUrl:art, hp:50,maxHp:60,alive:true,speed:8,cards:[]});
const golork = unit('w0','Golork','METAL');
const start = {token:'t',mode:'STANDARD',status:'ACTIVE',slot:'SIEGE',gold:16,party:[
  unit('p0','Breezee','WIND'), unit('p1','Fawny','ICE'), {...unit('p2','Sundile','FIRE'),alive:false}
], map:[{id:1,label:'The Foundry Keeper',type:'EVENT',row:0,col:0,next:[]}],currentNodeId:1,
 watcher:{name:'Squire Vex',seals:0,holds:'Frost Nip',holdsOwner:'p1'},
 inventory:[], deckList:[], event:{title:'The Foundry Keeper',prompt:'A stranger steps forward.',options:[{id:'e0',title:'Offer a place',affordable:true}]}};
const offer = {...start,event:null,lastReward:'Golork wants to travel with you, but the warband is full.',
 broker:{encounter:true,partyFull:true,offers:[{...golork,kind:'BROKER'},{...golork,id:'w1',kind:'MERC'}]}};
(async()=>{
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try {
 for(const [width,height] of [[390,844],[375,667],[844,390]]) {
  const p = await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true});
  const theme = width === 375
   ? {source:'event',title:'The Fen Herbalist',icon:'🍄',land:'poison',art:'journey'}
   : {source:'event',title:'The Foundry Keeper',icon:'⚒️',land:'metal',art:'shelter'};
  const event = {...start,event:{...start.event,title:theme.title}};
  const themedOffer = {...offer,broker:{...offer.broker,scene:theme}};
  let result=event, chosen=null;
  p.on('pageerror', e=>console.error('page error:',e.message));
  await p.addInitScript(() => localStorage.setItem('siegeToken','t'));
  await p.route('**/api/siege/**',async route=>{
   const uri = new URL(route.request().url()).pathname;
   if(uri.endsWith('/event/choose')) result = themedOffer;
   if(uri.endsWith('/broker/hire')) {
    chosen=route.request().postDataJSON();
    result={...themedOffer,party:start.party.map(x=>x.id===chosen.replaceId?golork:x),recruit:{...golork,stage:1},broker:{...themedOffer.broker,offers:offer.broker.offers.map(o=>({...o,used:true}))}};
   }
   if (uri.endsWith('/broker/leave')) result={...start,event:null};
   await route.fulfill({json:uri.endsWith('/run/active')?{runs:[result]}:result});
  });
  const boot = async () => {
   await p.goto(base+'/adventure.html');
   await p.locator('#resumeContinueBtn').first().click({timeout:15000});
  };
  await boot();
  console.log(width, await p.locator('.siege-screen:not(.hidden)').evaluateAll(xs=>xs.map(x=>x.id)));
  await p.getByRole('button',{name:'Offer a place'}).click({timeout:5000});
  await p.getByRole('heading',{name:theme.title}).waitFor();
  await p.locator('.wanderer-incoming').waitFor();
  const stage = p.locator('#eventScreen .location-stage');
  assert.equal(await stage.getAttribute('data-land-location'),theme.land+'-'+theme.art);
  assert.equal(await p.locator('#brokerScreen').isVisible(),false);
  assert.equal(await p.locator('.wanderer-incoming strong').textContent(),'Golork');
  assert.equal(await p.locator('.wanderer-slot').count(),3);
  assert.equal(await p.locator('.wanderer-slot img').count(),3);
  assert.equal(await p.getByRole('button',{name:'Confirm swap'}).isDisabled(),true);
  assert.equal(await p.locator('#interactionResultScreen').isVisible(),false);
  await boot();
  console.log(width, await p.locator('.siege-screen:not(.hidden)').evaluateAll(xs=>xs.map(x=>x.id)));
  assert.equal(await stage.getAttribute('data-land-location'),theme.land+'-'+theme.art);
  await p.getByRole('button',{name:'Swap out Fawny',exact:true}).first().click();
  assert.equal(chosen,null,'selecting a portrait must not commit');
  assert.equal(await p.locator('.wanderer-held').textContent(),'Squire Vex holds Frost Nip. It goes with Fawny.');
  assert.ok(await p.locator('.wanderer-actions .primary').isVisible());
  if (process.env.SIEGE_SWAP_SHOTS) {
   await p.waitForFunction(() => [...document.querySelectorAll('.wanderer-panel img')].every(img => img.complete && img.naturalWidth));
   await p.screenshot({path:process.env.SIEGE_SWAP_SHOTS+'/'+width+'.png'});
  }
  if(width===375) {
   await p.getByRole('button',{name:'Keep Warband & Take Gift'}).click();
   await p.locator('#mapScreen').waitFor();
   assert.equal(chosen,null);
  } else {
   await p.locator('.wanderer-actions .primary').click();
   await p.locator('#recruitScreen').waitFor();
   assert.equal(chosen.replaceId,'p1');
   assert.equal(chosen.optionId,'w0');
   assert.equal(result.gold,16);
  }
  await p.close();
 }
 // An ordinary broker, full warband: the warning clears the dock as soon as the swap list opens.
 for (const [width,height] of [[390,844],[360,740],[320,568],[844,390]]) {
  const p = await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true});
  const party = [...start.party.filter(x=>x.id!=='p1'),unit('p3','Cacty','EARTH'),start.party.find(x=>x.id==='p1')];
  const stall = {...start,event:null,party,gold:200,broker:{partyFull:true,hireCost:60,swapCost:45,offers:[{...golork,kind:'BROKER',cost:60},{...unit('w1','Sprig','EARTH'),kind:'BROKER',cost:60}]}};
  await p.addInitScript(() => localStorage.setItem('siegeToken','t'));
  await p.route('**/api/siege/**',route=>route.fulfill({json:route.request().url().endsWith('/run/active')?{runs:[stall]}:stall}));
  await p.goto(base+'/adventure.html');
  await p.locator('#resumeContinueBtn').first().click({timeout:15000});
  for (const i of [0,1]) {
   await p.locator('.broker-btn.swap').nth(i).click();
   const warning = p.locator('.broker-swap-row').nth(i).locator('.broker-member small');
   await warning.waitFor();
   await p.waitForTimeout(500);
   if (process.env.SIEGE_SWAP_SHOTS) await p.screenshot({path:process.env.SIEGE_SWAP_SHOTS+'/broker-'+width+'-'+i+'.png'});
   const gap = await warning.evaluate(n => {
    const dock = [...document.querySelectorAll('#mapDock *')].filter(d=>d.checkVisibility()&&d.getBoundingClientRect().height).map(d=>d.getBoundingClientRect()), b = n.getBoundingClientRect();
    return Math.round(Math.min(...dock.map(d=>d.top)) - b.bottom);
   });
   assert.ok(gap >= 0, width+': the swap warning sits '+-gap+'px behind the dock');
   await p.locator('.broker-btn.swap').nth(i).click();
  }
  await p.close();
 }
} finally {await browser.close();}
console.log('PASS: Foundry offer, resume, selection, confirm and decline across phone layouts.');
})().catch(e=>{console.error(e);process.exitCode=1;});
