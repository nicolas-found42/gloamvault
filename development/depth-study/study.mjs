import {cameraFor,screenDirection,keyName} from './geometry.mjs';
import {createState,renderScene,update,strike,THEMES} from './scene.mjs';

const canvas=document.querySelector('#world'),ctx=canvas.getContext('2d'),feedback=document.querySelector('#feedback');
let state=createState(),keys=new Set(),touch=new Map(),last=performance.now(),size={width:1200,height:760};
const editable=e=>!!e.target?.closest?.('input,select,textarea,[contenteditable],button,a,summary');
function resize(){const r=canvas.getBoundingClientRect(),d=Math.min(1.65,window.devicePixelRatio||1);size={width:r.width,height:r.height};canvas.width=Math.max(1,Math.round(r.width*d));canvas.height=Math.max(1,Math.round(r.height*d));ctx.setTransform(d,0,0,d,0,0);}
function clearInput(){keys.clear();touch.clear();document.querySelectorAll('.is-down').forEach(e=>e.classList.remove('is-down'));}
window.addEventListener('keydown',e=>{
  if(e.altKey||e.metaKey||e.ctrlKey||editable(e))return;
  const key=keyName(e);
  if(key.startsWith('Arrow')){e.preventDefault();keys.add(key);if(document.activeElement===document.body)canvas.focus({preventScroll:true});}
  if(key==='Space'&&!e.repeat&&!e.target?.closest?.('button,a,summary')){e.preventDefault();strike(state);}
});
window.addEventListener('keyup',e=>keys.delete(keyName(e)));
window.addEventListener('blur',clearInput);document.addEventListener('visibilitychange',()=>{clearInput();last=performance.now();});
document.querySelectorAll('[data-move]').forEach(button=>{
  const direction='Arrow'+button.dataset.move[0].toUpperCase()+button.dataset.move.slice(1);
  button.addEventListener('pointerdown',e=>{e.preventDefault();touch.set(e.pointerId,direction);button.classList.add('is-down');button.setPointerCapture?.(e.pointerId);});
  for(const event of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(event,e=>{touch.delete(e.pointerId);button.classList.remove('is-down');});
});
const strikeButton=document.querySelector('#strike');strikeButton.addEventListener('pointerdown',e=>{e.preventDefault();strike(state);strikeButton.classList.add('is-down');strikeButton.setPointerCapture?.(e.pointerId);});
for(const event of ['pointerup','pointercancel','lostpointercapture'])strikeButton.addEventListener(event,()=>strikeButton.classList.remove('is-down'));
strikeButton.addEventListener('click',e=>{if(e.detail===0)strike(state);});
document.querySelectorAll('[data-theme]').forEach(button=>button.addEventListener('click',event=>{
  const mode=state.mode;state=createState(button.dataset.theme);state.mode=mode;clearInput();
  for(const e of document.querySelectorAll('[data-theme]'))e.setAttribute('aria-pressed',String(e===button));
  document.querySelector('#room-name').textContent=THEMES[state.theme].name;document.querySelector('#material').textContent=THEMES[state.theme].material;document.querySelector('#room-note').textContent=THEMES[state.theme].note;
  if(event.detail>0)button.blur();
}));
document.querySelectorAll('[data-camera]').forEach(button=>button.addEventListener('click',event=>{state.mode=button.dataset.camera;clearInput();for(const e of document.querySelectorAll('[data-camera]'))e.setAttribute('aria-pressed',String(e===button));if(event.detail>0)button.blur();}));
canvas.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse')canvas.focus({preventScroll:true});});
canvas.addEventListener('blur',clearInput);
window.addEventListener('resize',resize);window.addEventListener('orientationchange',resize);resize();
function frame(now){
  const dt=document.hidden?0:Math.min(.05,(now-last)/1000);last=now;
  const all=new Set([...keys,...touch.values()]),dx=(all.has('ArrowRight')?1:0)-(all.has('ArrowLeft')?1:0),dy=(all.has('ArrowDown')?1:0)-(all.has('ArrowUp')?1:0);
  update(state,dt,screenDirection(dx,dy,cameraFor(state.mode,size.width,size.height)));
  renderScene(ctx,state,{...size});if(feedback.textContent!==state.lastMessage)feedback.textContent=state.lastMessage;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
