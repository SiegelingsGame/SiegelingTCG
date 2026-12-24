// Headless routing unit test, without a browser or live save.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const root = 'src/main/resources/static/js/';
const mapSource = fs.readFileSync(root+'campaign-adventure-map.js','utf8');
const script = fs.readFileSync(root+'campaign.js','utf8');
const loadMethod = mapSource.slice(mapSource.indexOf('    load(host, run, follower, arrival, options) {'),mapSource.indexOf('\n    /**',mapSource.indexOf('    load(host, run, follower, arrival, options) {')));
const load = vm.runInNewContext('({' + loadMethod + '}).load', {
  describeArea: run => ({id:run.area, name:run.area, width:100, height:100, spawn:[20,20], actors:[]})
});
const messages = [];
const host = {};
const map = { root:{parentNode:host,classList:{toggle(){}},querySelector(){return {}}}, skipTerrain:true,
  images:new Map(), resetEncounterDistance(){},setBanner(v){messages.push(v)},invalidate(){} };
const run = {token:'one',area:'dewmoor',gold:30,ralliedLandIds:[],lastMessage:'Waystone saved'};
load.call(map,host,run,null,null);
load.call(map,host,run,null,null);
assert.deepEqual(messages,['Waystone saved']);
load.call(map,host,{...run,area:'emberfall'},null,null);
assert.deepEqual(messages,['Waystone saved',null]);
load.call(map,host,{...run,area:'emberfall'},null,null,{repeatBanner:true});
assert.equal(messages.at(-1),'Waystone saved');
load.call(map,host,{...run,lastMessage:'Arena party set (2).'},null,null,{showBanner:false});
assert.equal(messages.at(-1),null);
const count=messages.length;
load.call(map,host,{...run,lastMessage:'Arena party set (2).'},null,null);
assert.equal(messages.length,count);
load.call(map,host,{...run,token:'two'},null,null);
assert.equal(messages.at(-1),'Waystone saved');
const method = script.slice(script.indexOf('  function updatePlace('),script.indexOf('  function handleOverworldAct('));
(async()=>{
 const events=[];
 let menuOpen=false, panel=null;
 const state={menuPanel:panel};
 const context={state,busy:fn=>fn(),api:()=>Promise.resolve(run),menuOpen:()=>menuOpen,
   menuPanel:p=>events.push(['panel',p]),toast:m=>events.push(['toast',m]),
   applyRun:(r,o)=>events.push(['map',o.showBanner,o.repeatBanner]),
   document:{createElement:()=>({setAttribute(){}})},$:()=>({prepend:e=>events.push(['inline',e.textContent])})};
 const update = vm.runInNewContext(method+'\nupdatePlace',context);
 await update('/save',{},null);
 assert.deepEqual(events,[['toast',null],['map',true,true]]);
 events.length=0;menuOpen=true;state.menuPanel='room:shop';
 await update('/buy',{},'room:shop');
 assert.deepEqual(events,[['toast',null],['map',false,false],['panel','room:shop'],['inline','Waystone saved']]);
 events.length=0;state.menuPanel='inventory';
 await update('/equip',{},'inventory');
 assert.deepEqual(events,[['toast',null],['map',false,false],['panel','inventory'],['toast','Waystone saved']]);
 assert.match(script,/returnFromPreset\(run, \{ showBanner: false \}\);\s*toast\(receipt\);/);
 console.log('PASS: walking receipts, intentional repeated actions, stale messages, inline purchases, ArenaTeam routing');
})().catch(e=>{console.error(e);process.exitCode=1});
