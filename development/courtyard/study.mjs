import {frameFor,toGround,keyName} from './geometry.mjs';
import {createState,renderFrame,update,setDestination,nearestPlace,inspect,closeInspection,strike,PLACES,LOADOUTS} from './scene.mjs';
import {preloadIllustratedLoot} from './art/illustrated-items.mjs';

const canvas=document.querySelector('#courtyard'),ctx=canvas.getContext('2d'),feedback=document.querySelector('#feedback'),use=document.querySelector('#inspect'),strikeButton=document.querySelector('#strike'),dialog=document.querySelector('#inspection');
const state=createState(),keys=new Set(),touch=new Map();let plate=null,last=performance.now(),size={width:1200,height:675};
const editable=e=>!!e.target?.closest?.('input,select,textarea,[contenteditable]');
function clearInput(){keys.clear();touch.clear();document.querySelectorAll('.is-down').forEach(el=>el.classList.remove('is-down'));state.player.moving=false;state.path=[];}
function focusScene(){canvas.focus({preventScroll:true});}
function resize(){const r=canvas.getBoundingClientRect(),d=Math.min(1.5,window.devicePixelRatio||1);size={width:r.width,height:r.height};canvas.width=Math.max(1,Math.round(r.width*d));canvas.height=Math.max(1,Math.round(r.height*d));ctx.setTransform(d,0,0,d,0,0);}
function showInspection(){
  if(!inspect(state))return;clearInput();const place=PLACES.find(p=>p.id===state.inspection);
  document.querySelector('#inspection-title').textContent=place.title;document.querySelector('#inspection-copy').textContent=place.text;document.querySelector('#inspection-note').textContent=place.hint;
  dialog.hidden=false;document.querySelector('#close-inspection').focus({preventScroll:true});
}
function hideInspection(){closeInspection(state);dialog.hidden=true;focusScene();}
window.addEventListener('keydown',event=>{
  if(event.altKey||event.ctrlKey||event.metaKey||editable(event))return;
  const key=keyName(event);
  if(state.inspection){if(key==='Escape'){event.preventDefault();hideInspection();}return;}
  if(key.startsWith('Arrow')){event.preventDefault();keys.add(key);focusScene();}
  else if(key==='Use'&&!event.repeat){event.preventDefault();showInspection();}
  else if(key==='Strike'&&!event.repeat&&!event.target?.closest?.('button,a,summary')){event.preventDefault();strike(state);}
});
window.addEventListener('keyup',event=>keys.delete(keyName(event)));window.addEventListener('blur',clearInput);
document.addEventListener('visibilitychange',()=>{clearInput();state.path=[];last=performance.now();});
document.querySelectorAll('[data-move]').forEach(button=>{
  button.addEventListener('pointerdown',event=>{event.preventDefault();if(state.inspection)return;touch.set(event.pointerId,'Arrow'+button.dataset.move);button.classList.add('is-down');button.setPointerCapture?.(event.pointerId);focusScene();});
  for(const kind of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(kind,event=>{touch.delete(event.pointerId);button.classList.remove('is-down');});
  // Keyboard and assistive activation dispatch click without a pointer hold.
  button.addEventListener('click',event=>{if(event.detail!==0||state.inspection)return;clearInput();const name=button.dataset.move,direction={x:Number(name==='Right')-Number(name==='Left'),y:Number(name==='Down')-Number(name==='Up')};for(let n=0;n<4;n++)update(state,.05,direction);focusScene();});
});
canvas.addEventListener('pointerdown',event=>{if(!plate||state.inspection||event.isPrimary===false)return;event.preventDefault();clearInput();const r=canvas.getBoundingClientRect();setDestination(state,toGround({x:event.clientX-r.left,y:event.clientY-r.top},frameFor(size.width,size.height,state.player)));focusScene();});
use.addEventListener('click',showInspection);document.querySelector('#close-inspection').addEventListener('click',hideInspection);
strikeButton.addEventListener('pointerdown',event=>{event.preventDefault();strike(state);focusScene();});strikeButton.addEventListener('click',event=>{if(event.detail===0)strike(state);});
document.querySelector('#practice').addEventListener('click',event=>{state.practice=!state.practice;event.currentTarget.setAttribute('aria-pressed',String(state.practice));strikeButton.hidden=!state.practice;state.feedback=state.practice?'A harmless practice shade waits on the right. The keeper faces it automatically when nearby.':'The practice shade fades. Explore the quiet courtyard.';clearInput();focusScene();});
const selector=document.querySelector('#loadout');for(const [id,loadout]of Object.entries(LOADOUTS)){const option=document.createElement('option');option.value=id;option.textContent=loadout.name;selector.append(option);}selector.addEventListener('change',()=>{state.loadout=selector.value;clearInput();});
window.addEventListener('resize',resize);window.addEventListener('orientationchange',resize);resize();
const image=new Image();image.decoding='async';image.onload=()=>{plate=image;canvas.setAttribute('aria-busy','false');document.querySelector('#loading').hidden=true;};image.onerror=()=>{document.querySelector('#loading').textContent='The painting could not load. Reload this study to try again.';};image.src='./art/courtyard.png';preloadIllustratedLoot();
function frame(now){
  const dt=document.hidden?0:Math.min(.05,Math.max(0,(now-last)/1000));last=now;
  const all=new Set([...keys,...touch.values()]);update(state,dt,{x:Number(all.has('ArrowRight'))-Number(all.has('ArrowLeft')),y:Number(all.has('ArrowDown'))-Number(all.has('ArrowUp'))});
  if(plate)renderFrame(ctx,state,{...size,plate});
  const place=nearestPlace(state);use.disabled=!place||!!state.inspection;use.textContent=place?'Inspect '+place.name:'Find something to inspect';
  if(feedback.textContent!==state.feedback)feedback.textContent=state.feedback;document.querySelector('#discoveries').textContent=state.visited.length+' / '+PLACES.length+' places inspected';
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
