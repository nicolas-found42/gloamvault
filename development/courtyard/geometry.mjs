// The painting fixes the perspective. Positions are measured on its ground plane.
export const ART = Object.freeze({ width:1000, height:941/1672*1000 });
export const WALK = Object.freeze([[111,435],[148,387],[270,344],[307,301],[387,280],[605,280],[689,302],[742,339],[729,385],[798,427],[841,476],[928,493],[959,530],[865,550],[243,550],[143,509]]);
export const WELL = Object.freeze({x:477,y:358,rx:76,ry:30});
export const START = Object.freeze({x:348,y:476});
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function pointInPolygon(p,polygon=WALK){
  let inside=false;
  for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
    const a=polygon[i],b=polygon[j];
    if((a[1]>p.y)!==(b[1]>p.y)&&p.x<(b[0]-a[0])*(p.y-a[1])/(b[1]-a[1])+a[0])inside=!inside;
  }
  return inside;
}
export function walkable(p,radius=5){
  if(!Number.isFinite(p.x)||!Number.isFinite(p.y))return false;
  if(![[0,0],[radius,0],[-radius,0],[0,radius],[0,-radius]].every(([x,y])=>pointInPolygon({x:p.x+x,y:p.y+y})))return false;
  return ((p.x-WELL.x)/(WELL.rx+radius))**2+((p.y-WELL.y)/(WELL.ry+radius))**2>=1;
}
export function moveWithCollision(p,dx,dy){
  let out={...p};const steps=Math.max(1,Math.ceil(Math.hypot(dx,dy)/3));
  for(let i=0;i<steps;i++){
    const x={...out,x:out.x+dx/steps};if(walkable(x))out=x;
    const y={...out,y:out.y+dy/steps};if(walkable(y))out=y;
  }
  return out;
}
export function clearPath(a,b){
  const steps=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/3));
  for(let i=0;i<=steps;i++)if(!walkable({x:a.x+(b.x-a.x)*i/steps,y:a.y+(b.y-a.y)*i/steps}))return false;
  return true;
}
export function perspectiveScale(y){return clamp(1.65+(y-275)/275,1.65,2.65);}
export function frameFor(width,height,player=START){
  const cropped=width/height<1.2,scale=cropped?height/ART.height:Math.min(width/ART.width,height/ART.height);
  return {scale,x:cropped?clamp(width/2-player.x*scale,width-ART.width*scale,0):(width-ART.width*scale)/2,y:(height-ART.height*scale)/2,width,height,cropped};
}
export function toGround(point,frame){return {x:(point.x-frame.x)/frame.scale,y:(point.y-frame.y)/frame.scale};}

// A small click-only navigation grid keeps taps from sending the keeper through the well.
// Keyboard/touch steering uses the same collision predicate directly.
export function findPath(start,target){
  if(!walkable(target))return [];
  if(clearPath(start,target))return [{...target}];
  const size=16,columns=64,rows=36,key=(x,y)=>y*columns+x,point=(x,y)=>({x:x*size+size/2,y:y*size+size/2});
  const nearest=p=>{
    let best=null,distance=Infinity;
    for(let y=0;y<rows;y++)for(let x=0;x<columns;x++){
      const q=point(x,y),d=Math.hypot(q.x-p.x,q.y-p.y);
      if(d<distance&&d<60&&walkable(q)&&clearPath(p,q)){best={x,y};distance=d;}
    }
    return best;
  };
  const origin=nearest(start),end=nearest(target);if(!origin||!end)return [];
  const frontier=[origin],came=new Map([[key(origin.x,origin.y),null]]);let found=false;
  while(frontier.length){
    const a=frontier.shift();if(a.x===end.x&&a.y===end.y){found=true;break;}
    for(const [dx,dy]of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]){
      const x=a.x+dx,y=a.y+dy,k=key(x,y);
      if(x<0||y<0||x>=columns||y>=rows||came.has(k))continue;
      const b=point(x,y);if(!walkable(b)||!clearPath(point(a.x,a.y),b))continue;
      came.set(k,a);frontier.push({x,y});
    }
  }
  if(!found)return [];
  const path=[{...target}];let step=end;
  while(step){path.unshift(point(step.x,step.y));step=came.get(key(step.x,step.y));}
  let from=start;const simplified=[];
  for(let i=0;i<path.length;){let far=i;while(far+1<path.length&&clearPath(from,path[far+1]))far++;simplified.push(path[far]);from=path[far];i=far+1;}
  return simplified;
}
export function keyName(e){
  const values=[e.code,e.key,e.keyIdentifier];
  const directions={ArrowUp:'ArrowUp',ArrowDown:'ArrowDown',ArrowLeft:'ArrowLeft',ArrowRight:'ArrowRight',Up:'ArrowUp',Down:'ArrowDown',Left:'ArrowLeft',Right:'ArrowRight',UIKeyInputUpArrow:'ArrowUp',UIKeyInputDownArrow:'ArrowDown',UIKeyInputLeftArrow:'ArrowLeft',UIKeyInputRightArrow:'ArrowRight'};
  for(const value of values)if(Object.hasOwn(directions,value))return directions[value];
  const aliases={KeyW:'ArrowUp',KeyA:'ArrowLeft',KeyS:'ArrowDown',KeyD:'ArrowRight',w:'ArrowUp',a:'ArrowLeft',s:'ArrowDown',d:'ArrowRight',KeyE:'Use',e:'Use',KeyJ:'Strike',j:'Strike',Space:'Strike',' ':'Strike',Spacebar:'Strike',Escape:'Escape'};
  for(const value of values)if(Object.hasOwn(aliases,value))return aliases[value];
  return {37:'ArrowLeft',38:'ArrowUp',39:'ArrowRight',40:'ArrowDown'}[e.keyCode]||'';
}
