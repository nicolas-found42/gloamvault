// Small authored rooms use a bounded visibility graph. Every edge is checked
// with the same radius-aware floor predicate as movement; no path cuts a pier.
export function segmentWalkable(model,a,b,r,isWalkable){
 const distance=Math.hypot(b.x-a.x,b.z-a.z),steps=Math.max(1,Math.ceil(distance/Math.min(.05,Math.max(.015,r*.4))));
 for(let i=0;i<=steps;i++){
  const t=i/steps;
  if(!isWalkable(model,a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t,r))return false;
 }
 return true;
}
export function nextRoutePoint(model,actor,target,r,isWalkable){
 if(!isWalkable(model,target.x,target.z,r)){
  let nearest=null,best=Infinity;
  for(const radius of[.06,.12,.18,.24,.3])for(let i=0;i<16;i++){
   const angle=i*Math.PI/8,p={x:target.x+Math.cos(angle)*radius,z:target.z+Math.sin(angle)*radius};
   if(!isWalkable(model,p.x,p.z,r))continue;
   const score=radius+Math.hypot(p.x-actor.x,p.z-actor.z)*.01;
   if(score<best){best=score;nearest=p;}
  }
  if(!nearest)return null;
  target=nearest;
 }
 if(segmentWalkable(model,actor,target,r,isWalkable))return target;
 const nodes=[{x:actor.x,z:actor.z},{x:target.x,z:target.z},...(model.config.navigationWaypoints||[]).filter(p=>isWalkable(model,p.x,p.z,r))];
 const count=Math.min(nodes.length,50),cost=Array(count).fill(Infinity),previous=Array(count).fill(-1),visited=new Set();cost[0]=0;
 for(let iteration=0;iteration<count;iteration++){
  let best=-1;
  for(let i=0;i<count;i++)if(!visited.has(i)&&(best<0||cost[i]<cost[best]))best=i;
  if(best<0||!Number.isFinite(cost[best]))return null;
  if(best===1){let step=1;while(previous[step]>0)step=previous[step];return nodes[step];}
  visited.add(best);
  for(let i=1;i<count;i++){
   if(i===best||visited.has(i)||!segmentWalkable(model,nodes[best],nodes[i],r,isWalkable))continue;
   const next=cost[best]+Math.hypot(nodes[i].x-nodes[best].x,nodes[i].z-nodes[best].z);
   if(next<cost[i]){cost[i]=next;previous[i]=best;}
  }
 }
 return null;
}
