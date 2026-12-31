import{createModel,stepModel,snapshot}from'./model.mjs';
import{createSceneConfig}from'./projection.mjs';
import{createRenderer,screenMoveToWorld}from'./renderer.mjs';
import{loadMotionResources}from'./actor-resources.mjs';
const $=id=>document.getElementById(id),canvas=$('view'),stick=$('move'),keys=new Set();
const FIXED_STEP=1/60,MAX_FRAME_GAP=.25,MAX_STEPS=15,STICK_DEADZONE=.08,ACTION_MAX_AGE_MS=600;
const pendingActions={attack:null,dodge:null,toggleLight:null,interact:null};
let movementPointer=null,stickX=0,stickY=0;
let last=null,accumulator=0,paused=!!document.hidden,windowFocused=true,model,renderer,dpr=1,ready=false;
const observation={ready:false,renderer:null,frames:0,lastFrameMs:null,averageFrameMs:null,fixedStepMs:FIXED_STEP*1000,actionMaxAgeMs:ACTION_MAX_AGE_MS,simulationSteps:0,discardedElapsedMs:0,deviceVerified:false,storage:false,audio:false,network:'same-origin study assets only'};
let rawTotal=0,samples=0;

function releaseMovement(){
 const old=movementPointer;movementPointer=null;stickX=stickY=0;
 stick.querySelector('i').style.transform='';
 if(old&&old.target.hasPointerCapture(old.id))old.target.releasePointerCapture(old.id);
}
function clearActions(){for(const action of Object.keys(pendingActions))pendingActions[action]=null;}
function queueAction(action){pendingActions[action]=performance.now();}
function consumeActions(){
 const now=performance.now(),input={};
 // Allow a press to wait through a 500ms visible frame plus 100ms headroom.
 // This is only first-step delivery, never a retry across gameplay locks.
 for(const[action,at]of Object.entries(pendingActions))input[action]=at!==null&&now>=at&&now-at<=ACTION_MAX_AGE_MS;
 clearActions();return input;
}
function clearInput(){keys.clear();clearActions();if(model)model.bufferedAction=null;releaseMovement();}
function resetClock(){last=null;accumulator=0;}
const codeFor=e=>{
 if(e.code&&e.code!=='Unidentified')return e.code;
 const k=e.key?.length===1?e.key.toLowerCase():e.key;
 return{' ':'Space',Shift:'ShiftLeft',w:'KeyW',a:'KeyA',s:'KeyS',d:'KeyD',l:'KeyL',e:'KeyE'}[k]||k;
};
document.addEventListener('keydown',e=>{
 if(e.ctrlKey||e.metaKey||e.altKey||e.target.closest?.('a,summary,input,textarea,select,[contenteditable],.gv-dev-header'))return;
 const k=codeFor(e);if(k==='Space'&&e.target.closest?.('button'))return;
 if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyA','KeyS','KeyD','Space','ShiftLeft','ShiftRight','KeyL','KeyE'].includes(k)){
  e.preventDefault();keys.add(k);
  if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyA','KeyS','KeyD'].includes(k))canvas.focus({preventScroll:true});
  if(!e.repeat){if(k==='Space')queueAction('attack');if(k.startsWith('Shift'))queueAction('dodge');if(k==='KeyL')queueAction('toggleLight');if(k==='KeyE')queueAction('interact');}
 }
});
document.addEventListener('keyup',e=>keys.delete(codeFor(e)));
function reconcileFocus(){paused=document.hidden||!windowFocused;resetClock();clearInput();}
window.addEventListener('blur',()=>{windowFocused=false;reconcileFocus();});
window.addEventListener('focus',()=>{windowFocused=true;reconcileFocus();});
document.addEventListener('visibilitychange',reconcileFocus);
for(const[id,action]of[['strike','attack'],['dodge','dodge']]){
 $(id).addEventListener('pointerdown',e=>{e.preventDefault();queueAction(action);});
 $(id).addEventListener('click',e=>{if(e.detail===0)queueAction(action);});
}
$('light').onclick=()=>queueAction('toggleLight');
$('interact').onclick=()=>queueAction('interact');
$('camera').onclick=()=>{
 if(!ready)return;
 const modes=['follow','overview','close'];model.cameraView=modes[(modes.indexOf(model.cameraView)+1)%modes.length];
 $('camera').textContent={follow:'View: follow',overview:'View: whole room',close:'View: closer'}[model.cameraView];
};
$('restart').onclick=()=>{
 model=createModel(createSceneConfig());renderer?.reset();resetClock();clearInput();
 observation.simulationSteps=0;observation.discardedElapsedMs=0;
 $('message').textContent='The vigil is broken. Carry your light through the court.';
 $('camera').textContent='View: follow';
 canvas.focus({preventScroll:true});
};
$('reload').onclick=()=>location.reload();

function updateMovement(e){
 const p=movementPointer,dx=(e.clientX-p.x)/p.radius,dy=(e.clientY-p.y)/p.radius,n=Math.hypot(dx,dy);
 // A small radial deadzone filters resting fingers. The response curve makes a
 // modest deliberate drag useful: 25% travel gives 43% of full movement speed.
 const amount=n<=STICK_DEADZONE?0:Math.sqrt(Math.min(1,(n-STICK_DEADZONE)/(1-STICK_DEADZONE)));
 stickX=n?dx/n*amount:0;stickY=n?dy/n*amount:0;
 const r=stick.getBoundingClientRect(),visualRadius=r.width*.36;
 stick.querySelector('i').style.transform=`translate(${stickX*visualRadius}px,${stickY*visualRadius}px)`;
}
function beginMovement(e,target,origin,radius){
 if(movementPointer!==null||paused||(e.button!==undefined&&e.button!==0))return;
 e.preventDefault();movementPointer={id:e.pointerId,target,x:origin.x,y:origin.y,radius};
 target.setPointerCapture(e.pointerId);updateMovement(e);
}
stick.addEventListener('pointerdown',e=>{
 const r=stick.getBoundingClientRect();
 beginMovement(e,stick,{x:r.left+r.width/2,y:r.top+r.height/2},r.width*.36);
});
canvas.addEventListener('pointerdown',e=>{
 canvas.focus({preventScroll:true});
 const r=canvas.getBoundingClientRect();
 // Sibling buttons never enter this handler. Leave the right playfield free
 // for the action hand rather than starting an unintended movement gesture.
 if(e.clientX-r.left>r.width*.62)return;
 beginMovement(e,canvas,{x:e.clientX,y:e.clientY},Math.max(36,Math.min(56,Math.min(r.width,r.height)*.12)));
});
for(const target of[stick,canvas]){
 target.addEventListener('pointermove',e=>{if(movementPointer?.id===e.pointerId&&movementPointer.target===target)updateMovement(e);});
 for(const event of['pointerup','pointercancel','lostpointercapture'])target.addEventListener(event,e=>{
  if(movementPointer?.id===e.pointerId&&movementPointer.target===target)releaseMovement();
 });
}
function heldMovement(){
 const x=stickX+(keys.has('ArrowRight')||keys.has('KeyD')?1:0)-(keys.has('ArrowLeft')||keys.has('KeyA')?1:0);
 const y=stickY+(keys.has('ArrowDown')||keys.has('KeyS')?1:0)-(keys.has('ArrowUp')||keys.has('KeyW')?1:0);
 return screenMoveToWorld(x,y);
}
function resize(){
 dpr=Math.min(devicePixelRatio||1,1.5);
 const w=Math.max(1,Math.round(canvas.clientWidth*dpr)),h=Math.max(1,Math.round(canvas.clientHeight*dpr));
 if(canvas.width!==w||canvas.height!==h){releaseMovement();canvas.width=w;canvas.height=h;}
}
const createCanvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};
function loadImage(src){return new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(Error('A chamber image could not load.'));im.src=src;});}
function frame(now){
 requestAnimationFrame(frame);
 if(!ready||paused){resetClock();return;}
 resize();
 const raw=last===null?null:(now-last)/1000;last=now;
 const events=[];
 if(raw!==null){
  if(raw<0){
   observation.discardedElapsedMs+=accumulator*1000;accumulator=0;clearActions();
  }else{
   // Even a slow visible cadence makes bounded progress. Drop only excess
   // elapsed time, keeping every simulation step below the model's safety cap.
   const accepted=Math.min(raw,MAX_FRAME_GAP);
   observation.discardedElapsedMs+=(raw-accepted)*1000;accumulator+=accepted;
   let steps=0;
   while(accumulator+1e-10>=FIXED_STEP&&steps<MAX_STEPS){
    events.push(...stepModel(model,{...heldMovement(),...consumeActions()},FIXED_STEP));
    accumulator=Math.max(0,accumulator-FIXED_STEP);steps++;observation.simulationSteps++;
   }
  }
 }
 const rendered=renderer.render(canvas.getContext('2d'),model,{width:canvas.clientWidth,height:canvas.clientHeight,pixelRatio:dpr});
 observation.view={...rendered.view};observation.events=events.map(e=>({...e}));
 $('health').setAttribute('aria-valuenow',model.hero.health);
 $('health').setAttribute('aria-valuemax',model.hero.maxHealth);
 $('health').querySelector('i').style.width=(model.hero.health/model.hero.maxHealth*100)+'%';
 $('enemy-panel').hidden=!model.encounter.awake||model.enemy.health<=0;
 $('restart').hidden=!model.won&&!model.lost;
 $('enemy-health').setAttribute('aria-valuemax',model.enemy.maxHealth);
 $('enemy-health').setAttribute('aria-valuenow',model.enemy.health);
 $('enemy-health').querySelector('i').style.width=(model.enemy.health/model.enemy.maxHealth*100)+'%';
 $('light').textContent=model.lantern?'Narrow light':'Widen light';$('light').setAttribute('aria-pressed',String(model.lantern));
 const altar=model.config.encounter.altar,nearAltar=Math.hypot(model.hero.x-altar.x,model.hero.z-altar.z)<=model.config.encounter.altarRadius;
 $('interact').hidden=!(model.won&&!model.encounter.altarLit&&nearAltar);
 if(model.encounter.altarLit)$('message').textContent='The vigil answers. For a moment, the chapel is a refuge.';
 else if(model.won)$('message').textContent='The shadow is spent. Bring your lantern to the altar and renew the vigil.';
 else if(model.lost)$('message').textContent='The flame is spent. Begin again.';
 else if(events.some(e=>e.type==='dodge'))$('message').textContent='A breath beyond its reach.';
 else if(events.some(e=>e.type==='tell'))$('message').textContent='The shadow commits. Dodge back, then answer.';
 else if(events.some(e=>e.type==='hit'&&e.actor==='hero'))$('message').textContent='Watch its windup. Dodge before answering.';
 else if(events.some(e=>e.type==='awaken'))$('message').textContent='Something stirs. Let it commit, then step beyond its reach.';
 observation.frames++;
 if(raw!==null){rawTotal+=raw*1000;samples++;}
 observation.lastFrameMs=raw===null?null:raw*1000;observation.averageFrameMs=samples?rawTotal/samples:null;
}
window.gloamPaintedChapel={
 get status(){return structuredClone({...observation,paused,windowFocused,documentVisible:!document.hidden})},
 get state(){return model?snapshot(model):null},restart:()=>$('restart').click()
};
async function start(){
 const cfg=await(await fetch('./assets.json')).json();
 const motionResources=await loadMotionResources(cfg,{loadJSON:url=>fetch(url).then(r=>r.json()),loadImage});
 const[background,atlas,cleanSheet,registration,shadeSheet]=await Promise.all([loadImage(cfg.background),motionResources.keeper?null:loadImage(cfg.keeper),motionResources.keeper?null:loadImage(cfg.cleanBody),motionResources.keeper?null:fetch(cfg.registration).then(r=>r.json()),!motionResources.enemy&&cfg.shade?loadImage(cfg.shade):null]);
 renderer=createRenderer({background,atlas,cleanSheet,registration,shadeSheet,shadeFrame:cfg.shadeFrame,createCanvas,motionResources});
 model=createModel(createSceneConfig());resize();new ResizeObserver(resize).observe(canvas);ready=true;
 observation.ready=true;observation.renderer=renderer.metadata;$('loading').hidden=true;requestAnimationFrame(frame);
}
start().catch(e=>{$('loading').querySelector('h2').textContent='The landing could not be opened.';$('loading-message').textContent=e.message;$('reload').hidden=false;console.error(e);});
