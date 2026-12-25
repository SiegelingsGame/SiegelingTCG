const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const staticDir = 'src/main/resources/static/';
const js = fs.readFileSync(staticDir+'js/landing.js','utf8');
const html=fs.readFileSync(staticDir+'index.html','utf8');
const css=fs.readFileSync(staticDir+'css/landing.css','utf8');
function element() {
  const el={hidden:false,inert:false,style:{},attrs:{},handlers:{},isConnected:true,
    setAttribute(k,v){this.attrs[k]=v},addEventListener(k,fn){this.handlers[k]=fn},
    focus(){document.activeElement=this},querySelector(){return this.first || null},
    querySelectorAll(){return this.controls||[]},closest(){return null},click(){this.handlers.click?.({preventDefault(){}})}};
  return el;
}
const ids={};for(const id of ['ctaPlay','landingPlayTray','landingPlayBack','landingPlayClose','landingPlayList','landingAdventureGuide','landingPlayTitle','landingMenuScrim','landingScroll','landingAdventureTutorial','landingArenaPlay','landingArenaTutorial','landingWingLogin'])ids[id]=element();
ids.landingPlayTray.hidden=true;ids.landingAdventureGuide.hidden=true;
ids.landingPlayTray.first=element();ids.landingPlayList.first=element();ids.landingAdventureGuide.first=element();
const fab=element(),sides=[element(),element()],classes=new Set(),storage={};
const document={getElementById:id=>ids[id],querySelectorAll:()=>sides,querySelector:()=>fab,
  body:{classList:{add:x=>classes.add(x),remove:x=>classes.delete(x)}},activeElement:ids.ctaPlay,addEventListener(){}};
let menuOpened=0;
const context={document,window:{clearTimeout(){},setTimeout:fn=>{fn();return 1}},localStorage:{setItem:(k,v)=>storage[k]=JSON.parse(v)},
  landingDockMenu:{close(){},open(){menuOpened++}},loginTray:null,playTray:null,Date};
const source=js.slice(js.indexOf('    const PENDING_LOADOUT_KEY'),js.indexOf('    function bindLandingCards()'));
vm.runInNewContext(source+'\nbindPlayNow();',context);
ids.ctaPlay.click();assert.ok(classes.has('landing-play-open'));assert.equal(ids.landingPlayTray.hidden,false);
assert.equal(ids.landingScroll.inert,true);assert.equal(fab.attrs['aria-expanded'],'true');assert.equal(ids.landingPlayList.hidden,false);
ids.landingAdventureTutorial.click();assert.equal(ids.landingPlayList.hidden,true);assert.equal(ids.landingAdventureGuide.hidden,false);assert.equal(ids.landingPlayBack.textContent,'Back');
ids.landingPlayBack.click();assert.equal(ids.landingPlayList.hidden,false);
ids.landingArenaTutorial.click();assert.equal(storage.sieglingsPendingLoadout.tutorial,true);assert.equal(storage.sieglingsPendingLoadout.mode,'tutorial');
ids.landingArenaPlay.click();assert.equal(storage.sieglingsPendingLoadout.tutorial,false);
ids.landingPlayBack.click();assert.equal(menuOpened,1);assert.equal(ids.landingScroll.inert,false);assert.ok(!classes.has('landing-play-open'));
ids.ctaPlay.click();ids.landingPlayClose.click();assert.equal(ids.landingPlayTray.hidden,true);assert.ok(!classes.has('landing-play-open'));
const tray=html.slice(html.indexOf('id="landingPlayTray"'),html.indexOf('<!-- ── Trailer modal'));
assert.equal((tray.match(/class="landing-play-card /g)||[]).length,3);
assert.equal((tray.match(/aria-label="(Arena|Siege) tutorial"/g)||[]).length,2);
// Adventure's button opens a short how-to-begin list, so it no longer says Tutorial.
assert.equal((tray.match(/aria-label="Adventure first steps"/g)||[]).length,1);
assert.ok(!/href="\/dominion"|href="\/home"/.test(tray));
assert.match(tray,/href="\/siege\?tutorial=1"/);
assert.match(css,/landing-play-open \.landing-play-tray/);
const siege=fs.readFileSync(staticDir+'js/adventure.js','utf8');
assert.match(siege,/get\('tutorial'\) === '1'[\s\S]{0,180}state\.tutorialFromLanding = true/);
assert.match(siege,/if \(state\.tutorialFromLanding\) \{\s*pickMode\('TUTORIAL'\);\s*confirmModePick\(\);/);
assert.match(siege,/if \(state\.tutorialFromLanding\) \{\s*state\.tutorialFromLanding = false;\s*resumeOrRoster\(\);/);
console.log('PASS: Play opens its own tray, exactly three modes and tutorials, no Explore, back/close, Arena handoff, Siege simulated tutorial entry/exit');
