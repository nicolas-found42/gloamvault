import {ART,START,WALK,WELL,walkable,moveWithCollision,findPath,clearPath,perspectiveScale,frameFor,clamp} from './geometry.mjs';
import {drawIllustratedActor} from './art/illustrated-actors.mjs';
import {drawIllustratedHeldItem} from './art/illustrated-items.mjs';

export const LOADOUTS=Object.freeze({
  lamplighter:{name:'Coat & glaive',guard:{base:'mantle',slot:'guard',named:'lampwrights-coat'},weapon:{base:'glaive',slot:'weapon',named:'ember-glaive',rarity:'named'}},
  steel:{name:'Mail & maul',guard:{base:'mail',slot:'guard'},weapon:{base:'maul',slot:'weapon',rarity:'rare'}},
  duelist:{name:'Cloak & knife',guard:{base:'cloak',slot:'guard'},weapon:{base:'knife',slot:'weapon',named:'widows-tithe',rarity:'named'}},
});
export const PLACES=Object.freeze([
  {id:'well',name:'The remembering well',x:477,y:367,reach:126,title:'The well remembers a light.',text:'Beneath the rainwater, a pale inscription catches your lantern: “Leave a light for the one who follows.” A warm reflection seems to linger a moment longer than it should.',hint:'The well is a real obstacle; you can walk behind its roof and posts.'},
  {id:'sanctuary',name:'The sanctuary door',x:219,y:343,reach:99,title:'Someone has kept the hearth.',text:'Warmth escapes beneath the old teal door. Wax has been carefully scraped from its handle; the little room is still tended. This could become the place where the next descent begins.',hint:'The sanctuary is an inspection point in this visual proof. Its interior is not implemented.'},
  {id:'crypt',name:'The crypt threshold',x:875,y:464,reach:112,title:'A light below the stone.',text:'The bronze door is warm where the night air should have chilled it. From behind it comes a slow metallic note. You have seen the way down; the journey through it is the next part to build.',hint:'The crypt and the balcony are painted destinations here. Entering them, climbing and jumping remain future work.'},
]);
const WELL_LAYERS=[
  [[389,237],[414,220],[453,197],[486,202],[531,224],[559,238],[541,247],[491,228],[459,222],[421,247]],
  [[421,244],[433,245],[433,312],[422,314]],
  [[523,245],[535,245],[535,313],[523,313]],
  [[431,259],[518,259],[520,278],[433,278]],
  [[410,311],[430,303],[473,299],[518,304],[547,313],[548,352],[530,370],[482,382],[431,375],[410,356]],
];
const GROUND_PROJECTION=.43;
const facingAngle=(dx,dy)=>Math.atan2(dy/GROUND_PROJECTION,dx);
const screenAngle=angle=>Math.atan2(Math.sin(angle)*GROUND_PROJECTION,Math.cos(angle));
export function createState(){return {time:0,player:{...START,angle:-.55,moving:false,strike:0},loadout:'lamplighter',path:[],practice:false,target:{x:690,y:398,flash:0,hits:0},visited:[],inspection:null,feedback:'Walk into the courtyard. Tap the ground or use arrows / WASD.'};}
export function nearestPlace(state){return PLACES.map(place=>({place,d:Math.hypot(place.x-state.player.x,place.y-state.player.y)})).filter(row=>row.d<row.place.reach).sort((a,b)=>a.d-b.d)[0]?.place||null;}
export function inspect(state){const place=nearestPlace(state);if(!place)return false;state.inspection=place.id;state.path=[];if(!state.visited.includes(place.id))state.visited.push(place.id);state.feedback=place.title;return true;}
export function closeInspection(state){state.inspection=null;state.feedback='The courtyard holds its place. Keep exploring.';}
export function setDestination(state,p){if(!walkable(p)){state.feedback='That is beyond the courtyard’s walking area.';return false;}const path=findPath(state.player,p);if(!path.length)return false;state.path=path;state.feedback='Follow the wet stone. The well and doorway edges stay solid.';return true;}
export function strike(state){
  if(state.inspection||state.player.strike>0||!state.practice)return false;
  state.player.strike=.4;state.path=[];const p=state.player,t=state.target;
  p.angle=facingAngle(t.x-p.x,t.y-p.y);
  if(Math.hypot(p.x-t.x,p.y-t.y)<85&&clearPath(p,t)){t.hits++;t.flash=.28;state.feedback='A clean practice hit. The keeper turns toward the target for you.';}
  else state.feedback='Step closer to the practice shade. There is no character progress at stake.';
  return true;
}
export function update(state,elapsed,direction={x:0,y:0}){
  const dt=clamp(Number.isFinite(elapsed)?elapsed:0,0,.05);state.time+=dt;state.target.flash=Math.max(0,state.target.flash-dt);state.player.strike=Math.max(0,state.player.strike-dt);
  const p=state.player;if(state.inspection){p.moving=false;return;}
  let dx=direction.x,dy=direction.y,navigating=false;
  if(dx||dy)state.path=[];
  else if(state.path.length){const target=state.path[0],distance=Math.hypot(target.x-p.x,target.y-p.y);if(distance<3)state.path.shift();else{dx=(target.x-p.x)/distance;dy=(target.y-p.y)/distance;navigating=true;}}
  const magnitude=Math.hypot(dx,dy)||1,pace=72*perspectiveScale(p.y)/2.2;
  // Follow a planned segment exactly. Applying the manual perspective speed
  // to a navigation vector would bend it into obstacles beside the well.
  const next=moveWithCollision(p,dx/magnitude*pace*dt,dy/magnitude*pace*dt*(navigating?1:.72));
  p.moving=Math.hypot(next.x-p.x,next.y-p.y)>.001;
  if(p.moving)p.angle=facingAngle(next.x-p.x,next.y-p.y);
  p.x=next.x;p.y=next.y;
  if(state.practice&&Math.hypot(p.x-state.target.x,p.y-state.target.y)<180)p.angle=facingAngle(state.target.x-p.x,state.target.y-p.y);
}
function polygon(ctx,points){ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();}
function shadow(ctx,x,y,scale){ctx.save();ctx.globalAlpha=.3;ctx.fillStyle='#090b16';ctx.beginPath();ctx.ellipse(x,y+2,13*scale,4*scale,-.15,0,Math.PI*2);ctx.fill();ctx.restore();}
function keeper(ctx,state){
  const p=state.player,scale=perspectiveScale(p.y),gear=LOADOUTS[state.loadout]||LOADOUTS.lamplighter;
  const swing=p.strike>0?Math.sin((1-p.strike/.4)*Math.PI)*.9:0,angle=p.angle+swing;
  shadow(ctx,p.x,p.y,scale);
  ctx.save();const glow=ctx.createRadialGradient(p.x+8*scale,p.y-9*scale,0,p.x,p.y,38*scale);glow.addColorStop(0,'rgba(255,184,86,.14)');glow.addColorStop(1,'rgba(255,184,86,0)');ctx.fillStyle=glow;ctx.fillRect(p.x-50*scale,p.y-50*scale,100*scale,100*scale);ctx.restore();
  drawIllustratedHeldItem(ctx,gear.weapon,p.x+Math.cos(angle)*7*scale,p.y+Math.sin(angle)*2*scale-12*scale,screenAngle(angle),25*scale);
  drawIllustratedActor(ctx,p.strike>0?'lamp.strike':p.moving?'lamp.walk':'lamp.idle',0,p.x,p.y,{unit:scale,angle:p.angle,time:state.time,progress:p.strike>0?1-p.strike/.4:undefined,equipment:gear,projection:{ground:GROUND_PROJECTION,height:2.85},cache:false});
}
function practiceShade(ctx,state){
  if(!state.practice)return;const t=state.target,s=perspectiveScale(t.y);
  shadow(ctx,t.x,t.y,s);ctx.save();ctx.globalAlpha=.63;
  drawIllustratedActor(ctx,'husk.idle',0,t.x,t.y,{unit:s*1.1,angle:Math.PI*.75,time:state.time,flash:t.flash>0,projection:{ground:GROUND_PROJECTION,height:2.85},cache:false});
  ctx.globalAlpha=.5;ctx.strokeStyle='#b8d0d0';ctx.lineWidth=1;ctx.setLineDash([3,5]);ctx.beginPath();ctx.ellipse(t.x,t.y+3,21*s,6*s,0,0,Math.PI*2);ctx.stroke();ctx.restore();
}
function foreground(ctx,plate,state){
  if(state.player.y>WELL.y+10)return;
  // These calibrated silhouettes redraw the existing painting as foreground.
  // The gaps between roof/posts remain open, unlike a single bounding rectangle.
  for(const shape of WELL_LAYERS){ctx.save();polygon(ctx,shape);ctx.clip();ctx.drawImage(plate,0,0,ART.width,ART.height);ctx.restore();}
}
export function renderFrame(ctx,state,{width=1200,height=675,plate,debug=false}={}){
  if(!ctx||!plate)return;const frame=frameFor(width,height,state.player);
  ctx.save();ctx.fillStyle='#0c1019';ctx.fillRect(0,0,width,height);ctx.translate(frame.x,frame.y);ctx.scale(frame.scale,frame.scale);ctx.drawImage(plate,0,0,ART.width,ART.height);
  if(state.path.length){const end=state.path.at(-1);ctx.save();ctx.globalAlpha=.38;ctx.strokeStyle='#f2cf8f';ctx.lineWidth=1.2;ctx.beginPath();ctx.ellipse(end.x,end.y,8,3,0,0,Math.PI*2);ctx.stroke();ctx.restore();}
  if(state.practice&&state.target.y<state.player.y){practiceShade(ctx,state);keeper(ctx,state);}else{keeper(ctx,state);practiceShade(ctx,state);}
  foreground(ctx,plate,state);
  if(debug){ctx.save();ctx.globalAlpha=.34;polygon(ctx,WALK);ctx.fillStyle='#41cb8d';ctx.fill();ctx.strokeStyle='#f8d584';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(WELL.x,WELL.y,WELL.rx,WELL.ry,0,0,Math.PI*2);ctx.stroke();ctx.restore();}
  ctx.restore();return frame;
}
