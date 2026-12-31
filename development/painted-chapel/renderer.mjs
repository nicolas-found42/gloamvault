import {project,unproject,CALIBRATION}from'./projection.mjs';
import{createPaintedRig,SOURCE,STRIDE}from'./rig.mjs';
import{projectedAim,attackAimOffset}from'./aim.mjs';
import{frameView}from'./camera.mjs';
import{createAtlasActor}from'./actor-atlas.mjs';
export{frameView}from'./camera.mjs';
export const FOREGROUNDS=[
 {id:'left-pier',depth:450,polygon:[[445,0],[525,0],[526,70],[548,120],[540,200],[557,300],[560,348],[592,385],[592,402],[506,450],[420,407],[420,380],[440,338],[430,290],[443,200],[443,100]]},
 {id:'right-pier',depth:510,polygon:[[1305,0],[1416,0],[1429,70],[1420,293],[1447,336],[1445,427],[1478,467],[1358,510],[1290,446],[1290,353],[1303,307]]},
 {id:'gate-plinth',depth:790,polygon:[[490,655],[555,535],[585,407],[660,331],[692,289],[746,245],[783,188],[829,240],[853,292],[907,330],[967,390],[1018,471],[1038,567],[1045,678],[1114,757],[786,823],[678,781],[612,733],[514,691]]},
];
export const FIXED_LIGHTS=[{x:1020,y:140,r:300,a:.78},{x:1510,y:545,r:200,a:.68},{x:175,y:790,r:190,a:.72},{x:775,y:760,r:140,a:.45}];
const poly=(c,points)=>{c.moveTo(...points[0]);for(const p of points.slice(1))c.lineTo(...p);c.closePath();};
export function screenMoveToWorld(x,y){
 const n=Math.hypot(x,y);if(!n)return{moveX:0,moveZ:0};x/=n;y/=n;const p=unproject(1130+x,610+y),len=Math.hypot(p.x,p.z);return{moveX:p.x/len*Math.min(1,n),moveZ:p.z/len*Math.min(1,n)};
}
export function createRenderer({background,atlas,cleanSheet,registration,createCanvas,shadeSheet=null,shadeFrame=null,motionResources=null}){
 const keeperActor=motionResources?.keeper?createAtlasActor(motionResources.keeper):null,enemyActor=motionResources?.enemy?createAtlasActor(motionResources.enemy):null;
 const rig=atlas?createPaintedRig(atlas,createCanvas,{cleanBodySheet:cleanSheet,cleanBodyTransform:registration.approximate_affine_new_to_old_rows_2x3}):null;
 let shadePaint=shadeSheet;
 if(shadeSheet){shadePaint=createCanvas(shadeSheet.width,shadeSheet.height);const sc=shadePaint.getContext('2d');sc.drawImage(shadeSheet,0,0);sc.globalCompositeOperation='source-atop';sc.fillStyle='rgba(13,32,53,.18)';sc.fillRect(0,0,shadePaint.width,shadePaint.height);sc.globalCompositeOperation='source-over';}
 const veil=createCanvas(1672,941),vc=veil.getContext('2d');let occludedPose=null,lastPoint=null,lastTime=-1,phase=0,walkDirection={x:0,y:1},flip=1;
 const metadata={lighting:'Authored painting and moving darkness masks; not recovered normal maps or true material relighting',enemyArt:enemyActor?'Original dressed ash revenant on licensed skinned motion':shadeSheet?'Original painted floating shade fallback':'Procedural fallback',floor:CALIBRATION,occluders:FOREGROUNDS,actorHeightInPlatePixels:keeperActor?120:88,view:'One authored painting; followed crop, immediate overview/close modes',gait:keeperActor?'Eight independently rendered facings of original dressed skinned motion; gait follows actual projected travel and declared source stride':'Single-view painted fallback with capped gait and foot sliding',motion:{keeper:keeperActor?.metadata||null,enemy:enemyActor?.metadata||null,loadFailures:motionResources?.failures||[]},verification:'Native and browser/device acceptance are separate; this metadata is not performance evidence'};
 function reset(){lastPoint=null;lastTime=-1;phase=0;walkDirection={x:0,y:1};flip=1;}
 function shadow(c,p,rx=17,alpha=.28){c.save();c.fillStyle=`rgba(1,3,5,${alpha})`;c.beginPath();c.ellipse(p.x,p.y+1,rx,5,0,0,Math.PI*2);c.fill();c.restore();}
 function drawHero(c,m,ghost=false){
  const p=project(m.hero),enemy=project(m.enemy),moving=m.hero.phase==='walk';if(m.time<lastTime)reset();
  if(keeperActor){
   const pose=keeperActor.prepare(m,m.hero,m.config.hero,p,{height:120,role:'hero'});
   if(!ghost)shadow(c,p,18,m.hero.health?.3:.18);
   if(ghost){occludedPose??=createCanvas(512,512);pose.drawOccluded(c,occludedPose);}else pose.draw(c,m.hero.health?1:.7);return pose;
  }
  if(lastPoint&&m.time!==lastTime){const dx=p.x-lastPoint.x,dy=p.y-lastPoint.y,d=Math.hypot(dx,dy);if(d>.00001&&moving){phase+=Math.min(d/(STRIDE*4*(88/SOURCE.heightBasis)),Math.max(0,m.time-lastTime)*2);walkDirection={x:dx/d,y:dy/d};if(Math.abs(dx)>.02)flip=dx>0?-1:1;}}
  const attack=m.hero.phase==='strike',aim=projectedAim(m.hero.yaw);
  if(attack&&Math.abs(aim.x)>.001)flip=aim.x>0?-1:1;else if(m.hero.phase!=='walk'&&m.enemy.health>0&&Math.abs(enemy.x-p.x)>1)flip=enemy.x>p.x?-1:1;lastPoint=p;lastTime=m.time;
  if(!ghost)shadow(c,p,17,m.hero.health?.32:.2);c.save();c.translate(p.x,p.y);c.scale(flip,1);if(ghost)c.globalAlpha*=.3;else if(m.hero.phase==='dodge')c.globalAlpha=.68;if(m.hero.health===0)c.globalAlpha*=.4;
  const offset=attack?attackAimOffset(m.hero.yaw,flip):0;rig.draw(c,0,0,{height:88,time:attack?m.hero.phaseTime:moving?phase:0,attack,motion:'committed',attackAimOffset:offset,walkVector:[walkDirection.x*flip,walkDirection.y]});c.restore();return{phase,flip,walkDirection:{...walkDirection},projected:p,committedAim:attack?aim:null,attackAimOffset:offset};
 }
 function drawShade(c,m){
  const e=m.enemy,p=project(e);
  if(enemyActor){const pose=enemyActor.prepare(m,e,m.config.enemy,p,{height:120,role:'enemy'});shadow(c,p,20,e.health?.28:.17);pose.draw(c,e.phase==='dead'?.65:1);return pose;}
  if(e.phase==='dead')return;const death=e.health===0?Math.min(1,e.phaseTime/m.config.enemy.fallDuration):0,bob=Math.sin(m.time*2.2)*2.5;
  shadow(c,p,20,(1-death)*.34);c.save();c.translate(p.x,p.y+bob+death*12);c.scale(1+death*.15,1-death*.65);c.globalAlpha=1-death;
  if(shadeSheet){const f=shadeFrame||{rect:[0,0,shadeSheet.width,shadeSheet.height],pivot:[shadeSheet.width/2,shadeSheet.height*.92],heightBasis:shadeSheet.height*.9},s=80/f.heightBasis;const pulse=e.phase==='windup'?1+Math.sin(e.phaseTime*13)*.018:1;c.scale(pulse,pulse);c.shadowColor='rgba(72,111,145,.42)';c.shadowBlur=5;c.drawImage(shadePaint,...f.rect,-f.pivot[0]*s,-f.pivot[1]*s,f.rect[2]*s,f.rect[3]*s);c.restore();return;}
  const aura=c.createRadialGradient(0,-37,5,0,-37,48);aura.addColorStop(0,'rgba(5,5,12,.8)');aura.addColorStop(.6,'rgba(5,5,12,.3)');aura.addColorStop(1,'rgba(5,5,12,0)');c.fillStyle=aura;c.fillRect(-55,-93,110,105);
  for(let i=0;i<7;i++){const x=(i-3)*6,wave=Math.sin(m.time*2.5+i)*5;c.strokeStyle=`rgba(12,10,19,${.55-i*.025})`;c.lineWidth=8-i*.55;c.beginPath();c.moveTo(x*.4,-47);c.bezierCurveTo(x+wave,-25,x-wave,3,x+wave*.6,7+Math.sin(i+m.time)*5);c.stroke();}
  const body=c.createLinearGradient(-18,-70,22,2);body.addColorStop(0,'#18151e');body.addColorStop(.5,'#05060b');body.addColorStop(1,'#22202a');c.fillStyle=body;c.beginPath();c.moveTo(-17,-2);c.bezierCurveTo(-17,-21,-21,-47,-10,-64);c.bezierCurveTo(-4,-77,8,-74,13,-62);c.bezierCurveTo(24,-44,18,-13,24,4);c.bezierCurveTo(10,-3,-2,9,-17,-2);c.fill();
  c.fillStyle='#020309';c.beginPath();c.ellipse(0,-53,9,11,0,0,Math.PI*2);c.fill();const h=project(m.hero),eyeX=Math.max(-3,Math.min(3,(h.x-p.x)/20));c.shadowColor=e.phase==='windup'?'#ff8b51':'#ce8d5a';c.shadowBlur=7;c.fillStyle=e.phase==='windup'?'#ffb06c':'#c89468';for(const x of[-4,4]){c.beginPath();c.ellipse(x+eyeX,-54,1.6,.9,0,0,Math.PI*2);c.fill();}c.shadowBlur=0;
  if(death>0){c.fillStyle='rgba(219,152,82,.55)';for(let i=0;i<7;i++)c.fillRect(Math.sin(i*8.4)*18+Math.sin(m.time+i)*death*20,-10-i*8-death*15,1.5,1.5);}c.restore();
 }
 function drawTell(c,m){
  const e=m.enemy;if(!['windup','strike'].includes(e.phase))return;const p=project(e),r=m.config.enemy.attackRange,half=Math.PI/3,progress=e.phase==='windup'?e.phaseTime/m.config.enemy.windupDuration:1;
  c.save();c.translate(p.x,p.y);c.transform(80,-40,70,35,0,0);c.rotate(-e.yaw);c.strokeStyle=`rgba(244,154,99,${.3+.3*progress})`;c.lineWidth=.016;c.fillStyle=`rgba(160,64,37,${.025+.045*progress})`;c.beginPath();c.moveTo(0,0);c.arc(0,0,r,Math.PI/2-half,Math.PI/2+half);c.closePath();c.fill();c.stroke();c.restore();
 }
 function lightMask(m,heroState){
  vc.clearRect(0,0,1672,941);vc.globalCompositeOperation='source-over';vc.fillStyle='rgba(1,3,8,.74)';vc.fillRect(0,0,1672,941);vc.globalCompositeOperation='destination-out';const p=project(m.hero);
  // The small pool must still reach the hood and the feet. Darkness outside it
  // and the wide/fixed pools are unchanged; this is authored masking, not PBR.
  const carried=heroState?.lantern||{x:p.x,y:p.y-32},refuge=m.encounter?.altarLit?[{x:940,y:330,r:590,a:.55}]:[];
  for(const l of[...FIXED_LIGHTS,...refuge,{x:carried.x,y:carried.y,r:m.lantern?220:94,a:m.lantern?.93:.8}]){const g=vc.createRadialGradient(l.x,l.y,5,l.x,l.y,l.r);g.addColorStop(0,`rgba(0,0,0,${l.a})`);g.addColorStop(.55,`rgba(0,0,0,${l.a*.58})`);g.addColorStop(1,'rgba(0,0,0,0)');vc.fillStyle=g;vc.fillRect(l.x-l.r,l.y-l.r,l.r*2,l.r*2);}vc.globalCompositeOperation='source-over';return veil;
 }
 function render(ctx,m,{width=ctx.canvas.width,height=ctx.canvas.height,pixelRatio=1,foreground=true,lighting=true,heroVisible=true}={}){
  const view=frameView(width,height,m);ctx.save();ctx.setTransform(pixelRatio,0,0,pixelRatio,0,0);ctx.fillStyle='#05070a';ctx.fillRect(0,0,width,height);ctx.translate(view.offsetX,view.offsetY);ctx.scale(view.scale,view.scale);ctx.drawImage(background,0,0);
  const ents=[{type:'hero',depth:project(m.hero).y},{type:'enemy',depth:project(m.enemy).y},...FOREGROUNDS.map(f=>({type:'foreground',depth:f.depth,data:f}))].sort((a,b)=>a.depth-b.depth);let heroState;
  for(const e of ents){if(e.type==='hero'){if(heroVisible)heroState=drawHero(ctx,m);}else if(e.type==='enemy')drawShade(ctx,m);else if(foreground){ctx.save();ctx.beginPath();poly(ctx,e.data.polygon);ctx.clip();ctx.drawImage(background,0,0);ctx.restore();}}
  // Preserve the painting's real foreground. Only the covered part of the
  // keeper receives a quiet navigation silhouette; buildings never vanish.
  if(foreground&&heroVisible&&m.hero.health>0){
   const fronts=FOREGROUNDS.filter(f=>project(m.hero).y<f.depth);
   if(fronts.length){ctx.save();ctx.beginPath();for(const f of fronts)poly(ctx,f.polygon);ctx.clip();drawHero(ctx,m,true);ctx.restore();}
  }
  if(lighting)ctx.drawImage(lightMask(m,heroState),0,0);drawTell(ctx,m);ctx.restore();return{view,hero:heroState,targetHUD:{kind:'dom-enemy-meter',canvasDrawn:false},metadata};
 }
 return{render,reset,metadata};
}
