// Arena Card View: tap a move to pick it, tap again (or the gold flank) to aim, Menu on
// the left flank, and the guidance line under the dock. Plays real matches, so it needs
// the app running (./mvnw spring-boot:run).
//   BASE=http://localhost:8080 node tests/arena-card-view-moves-check.cjs phone 390x844x34
// Arguments: a label and width x height x bottom safe area. SHOTS=dir saves screenshots.
let chromium;try{({chromium}=require('playwright'));}catch(e){({chromium}=require('/opt/node22/lib/node_modules/playwright'));}
const BASE=process.env.BASE||'http://localhost:8080';
const start=async(vp={width:390,height:844},o={})=>{const b=await chromium.launch();const c=await b.newContext({viewport:vp,isMobile:o.mobile!==false,hasTouch:o.mobile!==false,deviceScaleFactor:o.dpr||1});const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
 if(o.safe)await p.addInitScript(s=>{document.addEventListener('DOMContentLoaded',()=>{const r=document.documentElement;r.style.setProperty('--device-safe-bottom',s+'px')})},o.safe);
 await p.goto(BASE+'/play',{waitUntil:'domcontentloaded'});
 for(let i=0;i<40;i++){if(await p.evaluate(()=>typeof gameState!=='undefined'&&!!gameState))break;await p.evaluate(()=>{const x=document.getElementById('btnStartLoadout');x&&x.click()});await p.waitForTimeout(1200)}
 return {b,p,errs}};
const st=p=>p.evaluate(()=>{const g=gameState||{};return {ph:g.currentPhase,t:g.turnNumber,side:g.activeSide,mul:!!(g.mulligan&&g.mulligan.active),pend:g.pendingBattle&&g.pendingBattle.name,wait:g.battleWaitingOn,over:g.gameOver,busy:!!(window.SieglingsActionQueue&&SieglingsActionQueue.isPresentationBusy&&SieglingsActionQueue.isPresentationBusy()),proc:!!(window.SieglingsActionQueue&&SieglingsActionQueue.isProcessing&&SieglingsActionQueue.isProcessing()),hint:(document.getElementById('arenaDockHint')||{}).innerText}});
// play dully until want(state)
const until=async(p,want,ms=150000)=>{const end=Date.now()+ms;while(Date.now()<end){const s=await st(p);if(!s.busy&&!s.proc&&await want(s))return s;if(s.over)return null;if(!s.busy&&!s.proc)await p.evaluate(()=>{const g=gameState;if(g.mulligan&&g.mulligan.active){if(g.mulligan.youPending)submitMulliganKeep();return}
 if(g.activeSide!=='PLAYER'&&g.currentPhase!=='BATTLE')return;if(g.currentPhase==='DRAW'){playerDraw();return}
 if(g.currentPhase==='SETUP'){const h=g.player.hand;for(let i=0;i<h.length;i++){if(h[i].type==='SIEGLING'&&!getHandCardLockReason(h[i])){const m=getLegalPlacementsForCard(h[i])[0];if(m){selectedCard=h[i];selectedHandIndex=i;placeCard(m[0],m[1]);return}}}endTurn();return}
 if(g.pendingBattle&&g.battleWaitingOn!=='ENEMY')passBattleAction();});await p.waitForTimeout(350)}return null};
const name=process.argv[2],[w,hh,safe]=(process.argv[3]||'390x844x0').split('x').map(Number);
const shot=(p,n)=>process.env.SHOTS&&p.screenshot({path:`${process.env.SHOTS}/${name}-${n}.png`});let fails=0;const ok=(c,m,x='')=>{console.log(name,c?'ok  ':'FAIL',m,c?'':JSON.stringify(x));if(!c)fails++};
(async()=>{const {b,p,errs}=await start({width:w,height:hh},{safe:safe||0,mobile:w<1000,dpr:w<1000?2:1});
 const flank=()=>p.evaluate(()=>['arenaFabQuit','arenaFabClose'].map(i=>{const e=document.getElementById(i);return e.hidden?null:e.innerText.replace(/\n/g,' ')}));
 const hint=()=>p.evaluate(()=>document.getElementById('arenaDockHint').innerText);
 const geo=()=>p.evaluate(()=>{const q=document.getElementById('arenaDockHint'),r=q.getBoundingClientRect(),f=document.querySelector('.sn-fab').getBoundingClientRect();const kids=[...q.children].map(k=>k.getBoundingClientRect());return {top:Math.min(...kids.map(k=>k.top)),bot:Math.max(...kids.map(k=>k.bottom)),L:Math.min(...kids.map(k=>k.left)),R:Math.max(...kids.map(k=>k.right)),fab:f.bottom,ih:innerHeight,iw:innerWidth}});
 const fits=async m=>{const g=await geo();ok(g.top>=g.fab-1&&g.bot<=g.ih&&g.L>=0&&g.R<=g.iw,'hint fits: '+m+' "'+(await hint()).replace(/\n/g,' / ')+'"',g)};
 const phone=w<768;
 let s=await until(p,s=>s.ph==='SETUP'&&s.side==='PLAYER');await p.waitForTimeout(500);await shot(p,1);if(phone)await fits('setup');
 // place a Siegeling, then open its card in Setup
 s=await until(p,s=>p.evaluate(()=>gameState.currentPhase==='SETUP'&&gameState.activeSide==='PLAYER'&&gameState.playerBoard.flat().some(Boolean)));
 if(phone&&s){await fits('after placing');
  await p.evaluate(()=>{const g=gameState.playerBoard;for(let r=0;r<3;r++)for(let c=0;c<3;c++)if(g[r][c]&&!arenaSelection){onArenaCardClick(true,r,c)}openSelectedCardDrawer()});await p.waitForTimeout(900);
  let f=await flank();ok(f[0]==='Menu'&&f[1]==='Close tray','card view flanks',f);
  await p.locator('#drawerSelected .pv-move-name').first().click();await p.waitForTimeout(200);ok(/Battle/.test(await hint()),'setup tap explains',await hint());await fits('setup tap');f=await flank();ok(f[0]==='Menu','no action offered in setup',f);await shot(p,2);
  await p.click('#arenaFabQuit');await p.waitForTimeout(700);f=await flank();ok(f[0]==='Quit Battle'&&f[1]==='Close menu'&&await p.locator('#arenaFabOptions').isVisible()&&!await p.locator('#drawerSelected').isVisible(),'Menu opens the options',f);await shot(p,3);
  await p.click('#arenaFabClose');await p.waitForTimeout(500)}
 s=await until(p,s=>s.pend&&s.wait!=='ENEMY'&&p.evaluate(()=>gameState.pendingBattle.abilities.some(a=>a.affordable&&a.targetType==='SINGLE_ENEMY')&&gameState.enemyBoard.flat().some(Boolean)));
 if(!s){console.log(name,'no suitable fight came up in this match; run it again');await b.close();process.exit(2)}
if(phone)await fits('battle');await shot(p,4);
 if(phone){await p.click('#btnBattleCardView');await p.waitForTimeout(900);
  const nm=await p.evaluate(()=>gameState.pendingBattle.abilities.find(a=>a.affordable&&a.targetType==='SINGLE_ENEMY').name);
  const row=p.locator('#drawerSelected .pv-move',{hasText:nm}).locator('.pv-move-name');
  ok(await p.locator('#drawerSelected .pv-move.is-usable').count()>0,'usable move is marked');
  await row.click();await p.waitForTimeout(250);let f=await flank();ok(f[0]==='Cancel'&&/^Choose Target/.test(f[1]),'one tap picks',f);ok(await p.locator('#drawerSelected .pv-move.is-picked').count()===1,'picked row lights');await fits('picked');await shot(p,5);
  await p.click('#arenaFabQuit');await p.waitForTimeout(250);f=await flank();ok(f[0]==='Menu'&&await p.locator('#drawerSelected').isVisible()&&!await p.locator('.is-picked').count(),'Cancel drops the pick, tray stays',f);
  await row.click();await row.click();await p.waitForTimeout(600);
  ok(await p.evaluate(()=>targetMode&&targetContext.mode==='battle'&&!activeDrawer),'second tap enters targeting');await fits('aiming');await shot(p,6);
  await p.click('#btnCancelBattleMove');await p.waitForTimeout(500);ok(await p.evaluate(()=>!targetMode),'Cancel Move leaves targeting');
  await p.click('#btnBattleCardView');await p.waitForTimeout(800);
  await p.locator('#drawerSelected [data-page-dot="1"]').click();await p.waitForTimeout(400);await p.locator('#drawerSelected .battle-standby-ability',{hasText:nm}).click();await p.waitForTimeout(250);await shot(p,7);
  await p.click('#arenaFabClose');await p.waitForTimeout(600);ok(await p.evaluate(()=>targetMode&&targetContext.mode==='battle'),'Moves tab + Choose Target flank enters targeting');
  await p.click('#btnBattleTargetPick');await p.waitForTimeout(700);await p.evaluate(()=>{const x=getBattleTargetCandidates()[0];pickBattleTarget(x.row,x.col)});await p.waitForTimeout(400);await fits('target picked');await shot(p,8);
  const before=await p.evaluate(()=>JSON.stringify([gameState.battleCursor,gameState.pendingBattle&&gameState.pendingBattle.instanceId,(gameState.gameLog||[]).length]));await p.evaluate(()=>confirmBattleTargetPick());await p.waitForTimeout(3500);ok(before!==await p.evaluate(()=>JSON.stringify([gameState.battleCursor,gameState.pendingBattle&&gameState.pendingBattle.instanceId,(gameState.gameLog||[]).length])),'the move is played');
  // Rarer states, set up on the live page: the real functions read them.
  s=await until(p,s=>s.pend&&s.wait!=='ENEMY'&&p.evaluate(()=>gameState.enemyBoard.flat().some(Boolean)));ok(!!s,'second fight reached');
  if(s){const say=async(m,re,f)=>{const v=await p.evaluate(f);await p.waitForTimeout(60);const x=await hint();ok(re.test(x),m,x);await fits(m);return v};
   const mk=`(o)=>({index:90,name:'Test Blast',description:'Deal 3 damage to 1 enemy',targetType:'SINGLE_ENEMY',effectType:'damage',effectValue:3,effectValueMode:'FIXED',effectValueMax:3,requiredElement:'FIRE',requiredEnergy:0,affordable:true,...o})`;
   await p.evaluate(mk=>{window.__mk=eval(mk);gameState.enemyBoard.flat().filter(Boolean).forEach(c=>Object.assign(c,{hp:50,element:'NEUTRAL'}));window.__e=gameState.enemyBoard.flat().find(Boolean);Object.assign(__e,{hp:5,shieldHp:0,element:'NEUTRAL'});window.__set=o=>{gameState.pendingBattle.abilities=[__mk(o)];renderArenaDockHint()}},mk);
   await say('hits hardest',/hits hardest, for 3/,()=>{__set({})});
   await say('defeats',/can defeat/,()=>{__e.hp=3;__set({})});
   await say('a shield stops the defeat claim',/hits hardest/,()=>{__e.shieldHp=1;__set({})});
   await say('a random hit promises nothing',/Tap a move to use it, or Pass/,()=>{__e.shieldHp=0;__set({targetType:'RANDOM_ENEMY'})});
   await say('no energy',/Not enough energy.*Pass/,()=>{__set({affordable:false})});
   await p.evaluate(()=>{__set({affordable:false,requiredEnergy:3});const id=gameState.pendingBattle.instanceId,c=findBoardCellByInstanceId(id);c.abilities=[__mk({})];updateSelectedInfo(boardCellToPreviewCard(c));openSelectedCardDrawer()});await p.waitForTimeout(700);
   const tap=()=>p.locator('#drawerSelected .pv-move-name').first().click();
   await tap();await say('locked move says its cost',/Test Blast needs 3 Fire energy/,()=>{});ok((await flank())[0]==='Menu','a locked move is not picked');
   await p.evaluate(()=>{__set({index:91,targetType:'SELF',effectType:'heal'});syncArenaFabPlayFlanks()});await tap();await p.waitForTimeout(150);ok(/^Use Move/.test((await flank())[1]),'untargeted move offers Use Move',await flank());
   await p.evaluate(()=>{window.__sent=null;submitBattleAction=(...a)=>{__sent=a;return Promise.resolve()}});await tap();await p.waitForTimeout(500);ok(await p.evaluate(()=>JSON.stringify(__sent)==='[91,-1,-1]'&&!activeDrawer),'second tap plays it and shuts the tray');
   await p.evaluate(()=>{__e.abilities=[__mk({})];gameState.enemyBoard.forEach((w,r)=>w.forEach((x,c)=>{if(x===__e)onArenaCardClick(false,r,c)}));openSelectedCardDrawer()});await p.waitForTimeout(700);await tap();await say('enemy move explained',/Enemy move/,()=>{});}
 }
 ok(!errs.length,'no script errors',errs);console.log(name,'fails',fails);await b.close();process.exit(fails?1:0)})().catch(e=>{console.log(name,'ERR',e.message.slice(0,500));process.exit(1)});
