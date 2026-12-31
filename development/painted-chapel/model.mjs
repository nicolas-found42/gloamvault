import {circleInsidePolygon,circleHitsPolygon} from './projection.mjs';
import {segmentWalkable,nextRoutePoint} from './navigation.mjs';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const length=(x,z)=>Math.hypot(x,z);
const yawTo=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);
const distance=(a,b)=>length(b.x-a.x,b.z-a.z);
const inArc=(a,b,range,angle)=>{
  const dx=b.x-a.x,dz=b.z-a.z,d=length(dx,dz);
  return d<=range&&(d<1e-8||(dx*Math.sin(a.yaw)+dz*Math.cos(a.yaw))/d>=Math.cos(angle*Math.PI/180));
};

export function createModel(config){
  const make=(settings)=>({x:settings.spawn[0],z:settings.spawn[1],yaw:0,health:settings.health,maxHealth:settings.health,phase:'idle',phaseTime:0,hitDone:false});
  return {time:0,hero:make(config.hero),enemy:make(config.enemy),events:[],won:false,lost:false,lantern:true,config,cameraView:'follow',bufferedAction:null,encounter:{awake:!config.encounter,stage:config.encounter?'arrival':'combat',altarLit:false}};
}
function circleHitsBox(x,z,r,b){
  const nx=clamp(x,b.minX,b.maxX),nz=clamp(z,b.minZ,b.maxZ);
  return (x-nx)**2+(z-nz)**2<r*r-1e-10;
}
export function isWalkable(model,x,z,r){
  const b=model.config.bounds;
  return Number.isFinite(x)&&Number.isFinite(z)&&Number.isFinite(r)&&r>=0&&x-r>=b.minX&&x+r<=b.maxX&&z-r>=b.minZ&&z+r<=b.maxZ&&(!model.config.walkPolygon||circleInsidePolygon(x,z,r,model.config.walkPolygon))&&!(model.config.solids||[]).some(s=>circleHitsBox(x,z,r,s))&&!(model.config.solidPolygons||[]).some(s=>circleHitsPolygon(x,z,r,s.points))&&!(model.config.visibilityExclusions||[]).some(s=>circleHitsPolygon(x,z,r,s.points));
}
function move(model,actor,dx,dz,r){
  const other=actor===model.hero?model.enemy:model.hero;
  const otherRadius=actor===model.hero?model.config.enemy.radius:model.config.hero.radius;
  function canMove(x,z){
    if(!isWalkable(model,x,z,r))return false;
    if(other.health<=0)return true;
    const clearance=(r+otherRadius)**2;
    const next=(x-other.x)**2+(z-other.z)**2;
    // A malformed/debug spawn may already overlap. Permit escape, never a
    // deeper move or crossing; ordinary valid play stays outside both bodies.
    const current=(actor.x-other.x)**2+(actor.z-other.z)**2;
    if(current<clearance-1e-10){
      const outward=(x-actor.x)*(actor.x-other.x)+(z-actor.z)*(actor.z-other.z);
      return outward>=-1e-10&&next>current+1e-10;
    }
    return next>=clearance-1e-10;
  }
  // Axis-separated substeps permit sliding around walls and living bodies.
  // Corpse/fall artwork has no collision once health reaches zero.
  const n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/(r*.45)));
  for(let i=0;i<n;i++){
    if(canMove(actor.x+dx/n,actor.z))actor.x+=dx/n;
    if(canMove(actor.x,actor.z+dz/n))actor.z+=dz/n;
  }
}
function phase(actor,name){actor.phase=name;actor.phaseTime=0;actor.hitDone=false;}
function event(m,type,actor){m.events.push({type,actor,time:m.time});}
function heroInvulnerable(h){return h.phase==='dodge'&&h.phaseTime>=.035&&h.phaseTime<=.34;}
function attackLineClear(m,a,b){
 // Use ground footprints for melee; a tall decorative occluder is not a wall.
 const n=Math.max(1,Math.ceil(distance(a,b)/.03));
 for(let i=0;i<=n;i++){
  const x=a.x+(b.x-a.x)*i/n,z=a.z+(b.z-a.z)*i/n;
  if((m.config.solids||[]).some(s=>circleHitsBox(x,z,.001,s))||(m.config.solidPolygons||[]).some(s=>circleHitsPolygon(x,z,.001,s.points)))return false;
 }
 return true;
}
function damage(m,target,amount,who){
  if(target.health<=0)return;
  if(who==='hero'&&heroInvulnerable(target)){event(m,'dodge','hero');return;}
  target.health=Math.max(0,target.health-amount);
  event(m,'hit',who);
  if(target.health===0){phase(target,'fall');event(m,'fall',who);}
  else if(who==='hero'||target.phase==='idle'||target.phase==='walk')phase(target,'hurt');
  // Damage cannot restart an enemy's committed tell, strike, recovery or
  // remaining flinch. A fresh flinch is only an idle/approach interruption.
}

export function stepModel(m,input={},elapsed=1/60){
  // A bounded simulation step keeps an interrupted tab from skipping an entire tell.
  const dt=clamp(Number.isFinite(elapsed)?elapsed:0,0,.05);
  m.events=[];m.time+=dt;
  const h=m.hero,e=m.enemy,c=m.config;
  h.phaseTime+=dt;e.phaseTime+=dt;
  if(input.toggleLight)m.lantern=!m.lantern;
  if(input.dodge)m.bufferedAction={type:'dodge',expires:m.time+.18};
  else if(input.attack&&m.bufferedAction?.type!=='dodge')m.bufferedAction={type:'attack',expires:m.time+.18};
  if(m.bufferedAction&&m.bufferedAction.expires<m.time)m.bufferedAction=null;
  if(!m.encounter.awake&&e.health>0&&h.health>0&&distance(h,e)<=c.encounter.wakeRadius&&attackLineClear(m,h,e)){
    m.encounter.awake=true;m.encounter.stage='combat';event(m,'awaken','enemy');
  }
  if(m.encounter.stage==='arrival'&&distance(h,{x:c.hero.spawn[0],z:c.hero.spawn[1]})>.3)m.encounter.stage='approach';
  let mx=Number.isFinite(input.moveX)?input.moveX:0,mz=Number.isFinite(input.moveZ)?input.moveZ:0;
  let magnitude=length(mx,mz);if(magnitude>1){mx/=magnitude;mz/=magnitude;magnitude=1;}
  if(h.health>0){
    const free=h.phase==='idle'||h.phase==='walk';
    const recoveryDodge=h.phase==='strike'&&h.hitDone&&h.phaseTime>=(c.hero.dodgeRecoveryTime??c.hero.attackDuration);
    if((free||recoveryDodge)&&m.bufferedAction?.type==='dodge'){
      let dx=mx,dz=mz;
      if(length(dx,dz)<.1){dx=h.x-e.x;dz=h.z-e.z;}
      const n=length(dx,dz)||1;h.dodgeX=dx/n;h.dodgeZ=dz/n;
      phase(h,'dodge');m.bufferedAction=null;event(m,'evade','hero');
    }else if(free&&m.bufferedAction?.type==='attack'){
      if(e.health>0)h.yaw=yawTo(h,e);phase(h,'strike');m.bufferedAction=null;event(m,'swing','hero');
    }else if(free){
      if(magnitude>.03){move(m,h,mx*c.hero.speed*dt,mz*c.hero.speed*dt,c.hero.radius);h.yaw=Math.atan2(mx,mz);if(h.phase!=='walk')phase(h,'walk');}
      else{if(h.phase!=='idle')phase(h,'idle');if(m.encounter.awake&&e.health>0)h.yaw=yawTo(h,e);}
    }
    if(h.phase==='strike'){
      if(!h.hitDone&&h.phaseTime>=c.hero.attackHitTime){
        h.hitDone=true;
        if(e.health>0&&inArc(h,e,c.hero.attackRange,70)&&attackLineClear(m,h,e))damage(m,e,1,'enemy');
      }
      if(h.phaseTime>=c.hero.attackDuration)phase(h,'idle');
    }else if(h.phase==='dodge'){
      move(m,h,h.dodgeX*c.hero.dodgeSpeed*dt,h.dodgeZ*c.hero.dodgeSpeed*dt,c.hero.radius);
      if(h.phaseTime>=c.hero.dodgeDuration)phase(h,'idle');
    }else if(h.phase==='hurt'&&h.phaseTime>=c.hero.hurtDuration)phase(h,'idle');
  }
  if(e.health>0&&h.health>0&&m.encounter.awake){
    if(e.phase==='idle'||e.phase==='walk'){
      e.yaw=yawTo(e,h);
      if(distance(h,e)<=c.enemy.attackRange&&attackLineClear(m,e,h)){phase(e,'windup');event(m,'tell','enemy');}
      else{
        // Reuse a safe next waypoint for a short interval, but take the direct
        // route as soon as it becomes clear. No path teleports the actor.
        if(!e.routePoint||e.routeAt<=m.time||distance(e,e.routePoint)<.07||segmentWalkable(m,e,h,c.enemy.radius,isWalkable)){
          e.routePoint=nextRoutePoint(m,e,h,c.enemy.radius,isWalkable);e.routeAt=m.time+.24;
        }
        const target=e.routePoint;
        if(target){const d=distance(e,target)||1;move(m,e,(target.x-e.x)/d*c.enemy.speed*dt,(target.z-e.z)/d*c.enemy.speed*dt,c.enemy.radius);}
        if(e.phase!=='walk')phase(e,'walk');
      }
    }else if(e.phase==='windup'&&e.phaseTime>=c.enemy.windupDuration){phase(e,'strike');event(m,'swing','enemy');}
    else if(e.phase==='strike'){
      if(!e.hitDone&&e.phaseTime>=c.enemy.attackHitTime){
        e.hitDone=true;
        if(inArc(e,h,c.enemy.attackRange,60)&&attackLineClear(m,e,h))damage(m,h,1,'hero');
      }
      if(e.phaseTime>=c.enemy.attackDuration)phase(e,'recover');
    }else if(e.phase==='recover'&&e.phaseTime>=c.enemy.recoveryDuration)phase(e,'idle');
    else if(e.phase==='hurt'&&e.phaseTime>=c.enemy.hurtDuration)phase(e,'idle');
  }
  if(e.health===0&&e.phaseTime>=c.enemy.fallDuration&&e.phase==='fall'){phase(e,'dead');m.won=true;m.encounter.stage='cleared';}
  if(input.interact&&m.won&&c.encounter&&!m.encounter.altarLit&&distance(h,c.encounter.altar)<=c.encounter.altarRadius){
    m.encounter.altarLit=true;m.encounter.stage='restored';m.lantern=true;event(m,'relight','altar');
  }
  if(h.health===0&&h.phaseTime>=c.hero.fallDuration){m.lost=true;}
  return m.events;
}

export function snapshot(m){
  return {time:m.time,hero:{...m.hero},enemy:{...m.enemy,...(m.enemy.routePoint?{routePoint:{x:m.enemy.routePoint.x,z:m.enemy.routePoint.z}}:{})},won:m.won,lost:m.lost,lantern:m.lantern,cameraView:m.cameraView,encounter:{...m.encounter},altar:m.config.encounter?{...m.config.encounter.altar,radius:m.config.encounter.altarRadius}:null};
}
