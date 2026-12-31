export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function cameraFor(mode='angled',width=1200,height=760){
  return {yaw:Math.PI/4,elevation:mode==='overhead'?Math.PI/2:Math.PI/5,scale:Math.min(width/15,height/(mode==='overhead'?15:12)),ox:width/2,oy:height*(mode==='overhead'?.5:.55),width,height};
}
export function project(p,c){
  const co=Math.cos(c.yaw),si=Math.sin(c.yaw),sn=Math.sin(c.elevation),cs=Math.cos(c.elevation);
  return {x:c.ox+(p.x*co-p.y*si)*c.scale,y:c.oy+((p.x*si+p.y*co)*sn-(p.z||0)*cs)*c.scale};
}
export function unproject(p,c,z=0){
  const u=(p.x-c.ox)/c.scale,v=((p.y-c.oy)/c.scale+z*Math.cos(c.elevation))/Math.sin(c.elevation);
  return {x:u*Math.cos(c.yaw)+v*Math.sin(c.yaw),y:-u*Math.sin(c.yaw)+v*Math.cos(c.yaw),z};
}
export function depth(p,c){return (p.x*Math.sin(c.yaw)+p.y*Math.cos(c.yaw))*Math.cos(c.elevation)+(p.z||0)*Math.sin(c.elevation);}
export function screenDirection(dx,dy,c){
  if(!dx&&!dy)return {x:0,y:0};
  const a=unproject({x:c.ox,y:c.oy},c),b=unproject({x:c.ox+dx,y:c.oy+dy},c),x=b.x-a.x,y=b.y-a.y,m=Math.hypot(x,y);
  return {x:x/m,y:y/m};
}
export function intersects(p,r,b){
  const qx=clamp(p.x,b.x,b.x+b.w),qy=clamp(p.y,b.y,b.y+b.d);
  return (p.x-qx)**2+(p.y-qy)**2<r*r;
}
export function blocked(p,obstacles,r=.22){
  return p.x<-4.75+r||p.x>4.75-r||p.y<-3.75+r||p.y>3.75-r||obstacles.some(b=>b.solid!==false&&intersects(p,r,b));
}
export function moveWithCollision(p,dx,dy,obstacles,r=.22){
  // Substeps keep the study's movement from crossing a thin shelf at low frame rates.
  const steps=Math.max(1,Math.ceil(Math.hypot(dx,dy)/.09));
  let out={...p};
  for(let n=0;n<steps;n++){
    const x={...out,x:out.x+dx/steps};if(!blocked(x,obstacles,r))out=x;
    const y={...out,y:out.y+dy/steps};if(!blocked(y,obstacles,r))out=y;
  }
  return out;
}
export function clearSegment(a,b,obstacles){
  const steps=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/.06));
  for(let n=1;n<steps;n++){const t=n/steps;if(blocked({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t},obstacles,.015))return false;}
  return true;
}
export function occluderAlpha(bounds,objectDepth,player,c){
  const foot=project(player,c);
  const nearer=objectDepth>depth(player,c)+.08;
  return nearer&&foot.x>bounds.left-12&&foot.x<bounds.right+12&&foot.y>bounds.top-12&&foot.y<bounds.bottom+48?.2:1;
}
export function keyName(e){
  if(/^Arrow(Up|Down|Left|Right)$/.test(e.key||''))return e.key;
  if(/^Arrow(Up|Down|Left|Right)$/.test(e.code||''))return e.code;
  const aliases={KeyW:'ArrowUp',KeyA:'ArrowLeft',KeyS:'ArrowDown',KeyD:'ArrowRight',w:'ArrowUp',a:'ArrowLeft',s:'ArrowDown',d:'ArrowRight',Up:'ArrowUp',Left:'ArrowLeft',Down:'ArrowDown',Right:'ArrowRight',' ':'Space',Spacebar:'Space'};
  return aliases[e.code]||aliases[e.key?.toLowerCase?.()]||aliases[e.key]||e.code||e.key||'';
}
