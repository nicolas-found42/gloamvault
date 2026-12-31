// Presentation only: no world, RNG, audio, storage, DOM or damage dependencies.
const COMBAT_FEEDBACK_LIMITS=Object.freeze({combat:8,pickups:8,mergeSeconds:.18});
const CF_KINDS=new Set(['damage','hurt','shield','heal','gold','pickup']);
const CF_clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const CF_number=(n,d=0)=>typeof n==='number'&&Number.isFinite(n)?n:d;
const CF_color=(c,fallback)=>typeof c==='string'&&/^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(c)?c:fallback;
const CF_priority=e=>e.kind==='hurt'?5:e.kind==='shield'?4:e.critical?3:e.kind==='damage'&&e.source!=='burn'?2:e.kind==='heal'?1:0;
const CF_amount=n=>String(Number.isInteger(n)?n:Math.round(n*10)/10);
const CF_label=e=>e.kind==='pickup'?e.text:e.kind==='shield'?e.text||'Guarded':e.kind==='hurt'?'−'+CF_amount(e.amount):e.kind==='heal'?'+'+CF_amount(e.amount):e.kind==='gold'?'+'+CF_amount(e.amount)+' gold':CF_amount(e.amount)+(e.critical?'!':'');
const CF_overlap=(a,b)=>a.x<b.x+b.w+3&&a.x+a.w+3>b.x&&a.y<b.y+b.h+3&&a.y+a.h+3>b.y;

function combatFeedbackPickupSlots({height=768,showPickups=true}={}){return !showPickups||height<350?0:height<500?1:2;}

function emitCombatFeedback(texts,event={}){
 const entries=Array.isArray(texts)?texts:[];
 if(!CF_KINDS.has(event.kind)||!Number.isFinite(event.x)||!Number.isFinite(event.y))return entries.slice();
 const kind=event.kind,text=typeof event.text==='string'?event.text:'';
 const amount=CF_number(event.amount);
 if((kind==='pickup'&&!text)||(!['pickup','shield'].includes(kind)&&amount<=0))return entries.slice();
 // An opaque live foe/player reference is compared only by identity. Never
 // inspect or mutate it; duplicate procedural seeds cannot merge two actors.
 const target=event.target!==null&&typeof event.target==='object'||typeof event.target==='string'||typeof event.target==='number'&&Number.isFinite(event.target)?event.target:null;
 const source=typeof event.source==='string'?event.source:'direct';
 const critical=kind==='damage'&&event.critical===true;
 const color=CF_color(event.color||event.c,kind==='hurt'?'#ff7666':kind==='shield'?'#b9cfdb':critical?'#ffd58a':kind==='heal'||kind==='gold'?'#e8bd6d':'#d7d1c4');
 const life=kind==='pickup'?2.6*Math.max(1,Math.ceil(Array.from(text).length/64)):kind==='hurt'||critical?1:kind==='shield'?.85:.8;
 // Fixed short windows; merging never resets age or prolongs a label forever.
 const match=target===null||critical||kind==='hurt'||kind==='pickup'?-1:entries.findIndex(e=>e.kind===kind&&e.target===target&&e.source===source&&!e.critical&&e.age<=COMBAT_FEEDBACK_LIMITS.mergeSeconds);
 let result;
 if(match>=0){
  result=entries.map((e,i)=>i===match?{...e,amount:e.amount+amount,count:e.count+1,x:event.x,y:event.y}:e);
 }else result=[...entries,{kind,target,source,critical,x:event.x,y:event.y,amount,text,color,life,age:0,count:1}];
 const isPickup=e=>e.kind==='pickup';
 let combat=result.filter(e=>!isPickup(e));
 while(combat.length>COMBAT_FEEDBACK_LIMITS.combat){
  let drop=0;for(let i=1;i<combat.length;i++)if(CF_priority(combat[i])<CF_priority(combat[drop]))drop=i;
  const victim=combat[drop];result=result.filter(e=>e!==victim);combat.splice(drop,1);
 }
 const pickups=result.filter(isPickup);
 if(pickups.length>COMBAT_FEEDBACK_LIMITS.pickups){const discard=new Set(pickups.slice(0,pickups.length-COMBAT_FEEDBACK_LIMITS.pickups));result=result.filter(e=>!discard.has(e));}
 return result;
}

function advanceCombatFeedback(texts,elapsed,options={}){
 const dt=Math.max(0,CF_number(elapsed)),slots=combatFeedbackPickupSlots(options);
 let result=(Array.isArray(texts)?texts:[]).map(e=>({...e,age:e.kind==='pickup'?e.age:e.age+dt})).filter(e=>e.kind==='pickup'||e.age<e.life);
 // Only visible pickup slots age. Queued names get their full readable lifetime.
 let budget=dt;
 for(let guard=0;budget>1e-9&&slots>0&&guard<=COMBAT_FEEDBACK_LIMITS.pickups;guard++){
  const active=result.filter(e=>e.kind==='pickup').slice(0,slots);if(!active.length)break;
  const step=Math.min(budget,...active.map(e=>e.life-e.age));
  result=result.map(e=>active.includes(e)?{...e,age:e.age+step}:e).filter(e=>e.age<e.life);
  budget=Math.max(0,budget-step);
 }
 return result;
}

// Canvas receives literal text only. Preserve every non-whitespace character,
// including long unbroken item names; never ellipsize away an item's identity.
function wrapCombatFeedbackText(text,maxWidth,measure){
 const words=String(text).split(/\s+/u).filter(Boolean),lines=[];let line='';
 for(const word of words){
  const attempt=line?line+' '+word:word;
  if(measure(attempt)<=maxWidth){line=attempt;continue;}
  if(line){lines.push(line);line='';}
  if(measure(word)<=maxWidth){line=word;continue;}
  for(const glyph of Array.from(word)){
   if(line&&measure(line+glyph)>maxWidth){lines.push(line);line='';}
   line+=glyph;
  }
 }
 if(line)lines.push(line);return lines.length?lines:[''];
}

function layoutCombatFeedback(ctx,texts,{toScreen,width,height,scale=1,reducedMotion=false,feedX=16,feedY=146,showPickups=true,isWorldVisible=()=>true}={}){
 const w=Math.max(1,CF_number(width,1)),h=Math.max(1,CF_number(height,1)),unit=Math.max(.1,CF_number(scale,1));
 const entries=Array.isArray(texts)?texts:[],feed=[],world=[],feedWidth=Math.max(80,Math.min(220,w*.44));
 ctx.save();
 let feedTop=feedY;
 for(const e of entries.filter(e=>e.kind==='pickup').slice(0,combatFeedbackPickupSlots({height:h,showPickups}))){
  ctx.font='12px system-ui, sans-serif';const allLines=wrapCombatFeedbackText(e.text,feedWidth-20,s=>ctx.measureText(s).width),pages=[];
  for(let start=0;start<allLines.length;start+=4)pages.push(allLines.slice(start,start+4));
  const page=Math.min(pages.length-1,Math.floor(e.age/e.life*pages.length)),lines=pages[page],cardHeight=lines.length*15+14+(pages.length>1?10:0);
  feed.push({entry:e,x:feedX,y:feedTop,w:feedWidth,h:cardHeight,lines,pages,page});feedTop+=cardHeight+5;
 }
 const ordered=entries.map((e,i)=>({e,i})).filter(({e})=>e.kind!=='pickup'&&isWorldVisible(e.x,e.y,e.kind)).sort((a,b)=>CF_priority(b.e)-CF_priority(a.e)||a.i-b.i);
 for(const{e}of ordered){
  const at=toScreen(e.x,e.y);
  if(!Number.isFinite(at[0])||!Number.isFinite(at[1])||at[0]<0||at[0]>w||at[1]<0||at[1]>h)continue;
  const fontSize=CF_clamp((e.kind==='hurt'||e.critical?15:13)*Math.sqrt(unit),12,16),label=CF_label(e),suffix='';
  ctx.font=`600 ${fontSize}px Georgia, serif`;const tw=ctx.measureText(label+suffix).width+8,th=fontSize+5;
  const anchorX=at[0],anchorY=at[1]-36*unit-(reducedMotion?0:Math.min(8,e.age*10));
  const offsets=[[0,0],[0,-th-4],[-tw/2-5,-th/2],[tw/2+5,-th/2],[0,-2*(th+4)],[-tw-10,-th-4],[tw+10,-th-4],[0,-3*(th+4)]];
  let chosen=null;
  for(const[dx,dy]of offsets){
   const box={x:CF_clamp(anchorX+dx-tw/2,4,Math.max(4,w-tw-4)),y:CF_clamp(anchorY+dy-th,4,Math.max(4,h-th-4)),w:tw,h:th};
   if(![...world,...feed].some(other=>CF_overlap(box,other))){chosen=box;break;}
  }
  // Dense saturation never paints several strings on top of one another.
  // Higher-priority hurt/guard/critical entries chose their positions first.
  if(chosen)world.push({...chosen,entry:e,label,suffix,fontSize,alpha:Math.min(1,(e.life-e.age)/.22)});
 }
 ctx.restore();return{world,feed};
}

function drawCombatFeedback(ctx,texts,options){
 const layout=layoutCombatFeedback(ctx,texts,options);ctx.save();const callerAlpha=ctx.globalAlpha;ctx.globalCompositeOperation='source-over';
 for(const b of layout.world){
  const e=b.entry;ctx.globalAlpha=callerAlpha*b.alpha;ctx.font=`600 ${b.fontSize}px Georgia, serif`;ctx.textAlign='center';ctx.textBaseline='alphabetic';
  ctx.lineJoin='round';ctx.lineWidth=3;ctx.strokeStyle='#08090ce8';ctx.strokeText(b.label+b.suffix,b.x+b.w/2,b.y+b.h-4);
  ctx.fillStyle=e.color;ctx.fillText(b.label+b.suffix,b.x+b.w/2,b.y+b.h-4);
 }
 for(const b of layout.feed){
  ctx.globalAlpha=callerAlpha*Math.min(1,(b.entry.life-b.entry.age)/.25);ctx.fillStyle='#090b10dc';ctx.fillRect(b.x,b.y,b.w,b.h);
  ctx.fillStyle=b.entry.color;ctx.fillRect(b.x,b.y,2,b.h);ctx.textAlign='left';ctx.textBaseline='alphabetic';ctx.font='12px system-ui, sans-serif';
  for(let i=0;i<b.lines.length;i++)ctx.fillText(b.lines[i],b.x+10,b.y+17+i*15);
  if(b.pages.length>1){ctx.font='9px system-ui, sans-serif';ctx.textAlign='right';ctx.fillText((b.page+1)+'/'+b.pages.length,b.x+b.w-7,b.y+b.h-5);}
 }
 ctx.restore();return layout;
}
