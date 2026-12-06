// Arena tutorial walker: plays the /play tutorial match like a player on a
// phone (390x844, touch) and reports every coach step that does not advance.
// It reads the coach's current step (via a debug accessor patched into coach.js
// as it is served), taps the step's target with a real touch, clicks "Got it" on
// read-only tips, plays gates forward, and logs STALL with what the tap actually
// hit. Needs the app running (./mvnw spring-boot:run).
//
//   node tests/arena-tutorial-walk.cjs            # BASE=http://localhost:8080 SHOTS=./tutorial-walk-shots
//
// Notes: locally the card data is the classpath catalog unless Firestore
// credentials are present, so data-dependent chapters (round two's row/Burn
// lessons) may be skipped where live data would run them.
// Walks the Arena tutorial like a player: reads the coach's current step, taps
// its target, and logs any step that does not advance after real taps.
let chromium;try{({chromium}=require('playwright'));}catch(e){({chromium}=require('/opt/node22/lib/node_modules/playwright'));}
const BASE=process.env.BASE||'http://localhost:8080';
const SHOTS=process.env.SHOTS||'tutorial-walk-shots';
require('fs').mkdirSync(SHOTS+'/steps',{recursive:true});
const fs=require('fs');
const W=+process.env.W||390,H=+process.env.H||844;
const ADV=!!process.env.ADV;
(async()=>{
 const b=await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium')?{executablePath:'/opt/pw-browsers/chromium'}:{});
 const ctx=await b.newContext({viewport:{width:W,height:H},hasTouch:true,isMobile:true,deviceScaleFactor:1});
 const p=await ctx.newPage();
 await p.route('**/js/coach.js*',async r=>{const res=await r.fetch();let t=await res.text();t=t.replace("active: function () { return ACTIVE; },","active: function () { return ACTIVE; }, __cur: function(){var s=current();if(!s)return null;var tg=null;try{tg=typeof s.target==='function'?s.target():s.target}catch(e){} var rc=null;try{rc=typeof s.recommend==='function'?s.recommend():s.recommend}catch(e){} return {id:s.id,rec:rc||null,until:!!s.until,gate:!!s.gate,held:held,collapsed:collapsed,target:tg||null};},");r.fulfill({response:res,body:t});});
 p.on('pageerror',e=>console.log('PAGEERR',e.message.slice(0,200)));
 await p.goto(BASE+'/play',{waitUntil:'domcontentloaded'});
 await p.waitForSelector('#tutorialMatchTab',{state:'visible',timeout:120000});
 await p.waitForTimeout(2500); await p.click('#tutorialMatchTab');
 for(let i=0;i<4;i++){const has=await p.evaluate(()=>typeof gameState!=='undefined'&&!!gameState);if(has)break;await p.evaluate(()=>document.getElementById('btnStartLoadout').click());await p.waitForTimeout(1500);}
 await p.waitForFunction(()=>window.TutorialCoach&&TutorialCoach.__cur&&TutorialCoach.__cur(),null,{timeout:150000});
 await p.waitForTimeout(3000);
 const cur=()=>p.evaluate(()=>{const c=TutorialCoach.__cur();if(!c)return null;const g=(typeof gameState!=='undefined'&&gameState)||{};
   let rect=null;const broad=!c.target||/^#(playerHand|playerGrid|enemyGrid|handTray)$/.test(c.target);const sel=(broad&&c.rec)||c.target;if(sel){try{const n=document.querySelector(sel);if(n){const r=n.getBoundingClientRect();if(r.width>0)rect=[r.left+r.width/2,r.top+r.height/2,r.width|0,r.height|0];}}catch(e){}}
   const card=document.querySelector('.tut-layer:not(.hidden) .tut-card');
   return {...c,rect,hasNext:!!(card&&card.querySelector('.tut-next')),ph:g.currentPhase,turn:g.turnNumber,side:g.activeSide,pend:!!g.pendingBattle,wait:g.battleWaitingOn,mul:!!g.mulligan?.active,over:!!g.gameOver,aq:!!window.SieglingsActionQueue?.isProcessing?.()};});
 const hit=(x,y)=>p.evaluate(([x,y])=>{const e=document.elementFromPoint(x,y);if(!e)return 'none';const a=[];for(let n=e;n&&n!==document.body&&a.length<5;n=n.parentElement)a.push(n.id?'#'+n.id:'.'+String(n.className).split(' ').slice(0,2).join('.'));return a.join(' < ');},[x,y]);
 const next=async(id)=>{try{await p.click('.tut-layer .tut-next',{timeout:2500});}catch(e){console.log('  NEXT-BLOCKED',id,e.message.split('\n').find(l=>/intercept|outside|not visible|not stable/.test(l))||e.message.slice(0,120));await p.screenshot({path:SHOTS+'/nextblock-'+id+'.png'});await p.evaluate(()=>document.querySelector('.tut-layer .tut-next')?.click());}};
 let last=null,tries=0,stalls=[],seen=[],t0=Date.now(),heldSince=0,shot=0;
 while(Date.now()-t0<(+process.env.MAXMS||1500000)){
  await p.waitForTimeout(900);
  let c; try{c=await cur();}catch(e){console.log('EVALERR',e.message.slice(0,120));continue;}
  if(!c){console.log('COACH ENDED');break;}
  if(c.id!==last){console.log(`STEP ${c.id} until=${c.until} gate=${c.gate} tgt=${c.target} ph=${c.ph} t=${c.turn} side=${c.side}`);seen.push(c.id);last=c.id;if(/^(t2-battle|t3-draw|gate-row)$/.test(c.id)){console.log('  LOG',JSON.stringify(await p.evaluate(()=>{const l=gameState.gameLog||[];return l.slice(-45)})));console.log('  BOARD',JSON.stringify(await p.evaluate(()=>(gameState.playerBoard||[]).map(r=>r.map(x=>x?x.name+'/'+x.hp+'/'+x.spd:'.')))));}await p.screenshot({path:SHOTS+'/steps/'+String(seen.length).padStart(3,'0')+'-'+c.id+'.png'}).catch(()=>{});tries=0;heldSince=Date.now();}
  if(c.over){console.log('GAME OVER');}
  if(Date.now()-heldSince>45000&&!c.__warned){console.log('  IDLE',JSON.stringify({id:c.id,aq:c.aq,held:c.held,hasNext:c.hasNext,collapsed:c.collapsed,ph:c.ph,side:c.side,pend:c.pend,wait:c.wait,rect:c.rect}));await p.screenshot({path:SHOTS+'/idle-'+c.id+'.png'});heldSince=Date.now();}
  if(c.aq) continue;
  if(c.held||c.gate){
    // A gate waits on the match. Play it forward the dull way if the player owes a move.
    if(Date.now()-heldSince>4000){
      const did=await p.evaluate(()=>{const g=gameState;if(g.gameOver)return 'over';if(g.mulligan?.active&&g.mulligan.youPending){submitMulliganKeep();return 'keep'}
        if(g.currentPhase==='DRAW'&&g.activeSide==='PLAYER'){playerDraw();return 'draw'}
        if(g.currentPhase==='SETUP'&&g.activeSide==='PLAYER'){endTurn();return 'end'}
        const tc=document.querySelector('#enemyGrid .board-cell.targetable, #playerGrid .board-cell.targetable');if(tc){tc.click();const cf=document.querySelector('#arenaFabDock #btnBattleTargetPick:not([hidden])');if(cf&&/confirm|target/i.test(cf.textContent))setTimeout(()=>cf.click(),400);return 'target';}
        if(g.pendingBattle&&g.battleWaitingOn!=='ENEMY'){const ab=(g.pendingBattle.abilities||[]).find(a=>a.affordable);if(ab){chooseBattleAbility(ab.index);return 'ability '+ab.name}passBattleAction();return 'pass'}
        if(document.querySelector('#enemyGrid .board-cell.targetable')){document.querySelector('#enemyGrid .board-cell.targetable').click();return 'target'}
        return 'wait';});
      if(did!=='wait'){console.log('  gate-play',did);heldSince=Date.now();}
    }
    continue;
  }
  if(!c.until){ // read-only step
    if(c.hasNext){await next(c.id);}
    continue;
  }
  if(c.hasNext && !c.collapsed){await next(c.id);await p.waitForTimeout(400);continue;}
  tries++;
  if(tries>6){
    const h=c.rect?await hit(c.rect[0],c.rect[1]):'no-rect';
    console.log(`  STALL ${c.id} tgt=${c.target} rect=${JSON.stringify(c.rect)} hit=${h}`);
    await p.screenshot({path:`${SHOTS}/stall-${c.id}.png`});
    stalls.push(c.id);if(stalls.filter(x=>x===c.id).length>=2){console.log('  GIVING UP on',c.id);break;}
    await p.click('.tut-layer .tut-skip',{timeout:3000}).catch(()=>{});tries=0;continue;
  }
  if(c.rect){
    const [x,y]=c.rect; const h=await hit(x,y);
    console.log(`  tap#${tries} ${c.id} @${x|0},${y|0} hit=${h}`);
    if(c.id==='preview-close'){await p.evaluate(()=>{const d=document.getElementById('drawerSelected');const h=d&&d.querySelector('.drawer-handle');h&&h.click();});}
    else await p.touchscreen.tap(x,y);
    await p.waitForTimeout(1200);
  } else console.log(`  no rect for ${c.id} tgt=${c.target}`);
 }
 console.log('SEEN',seen.join(' '));
 console.log('STALLS',JSON.stringify(stalls));
 await b.close();
})();
