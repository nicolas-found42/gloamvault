import {cameraFor,project,depth,occluderAlpha,moveWithCollision,clearSegment,clamp} from './geometry.mjs';
import {drawIllustratedActor} from './art/illustrated-actors.mjs';

export const THEMES={
  archive:{name:'The Ash Archive',material:'Cut stone · books · brass',note:'A reading hall, with shelving and tables that have volume and a purpose.',stone:'#625b62',top:'#817680',shadow:'#302b37',floor:'#37313c',accent:'#d2ad6d',cool:'#53647b'},
  ossuary:{name:'The Drowned Ossuary',material:'Wet slate · bells · cold water',note:'A sunken chapel, with burial niches, a bronze bell and water below the stone.',stone:'#53696e',top:'#79908e',shadow:'#253b44',floor:'#2c4047',accent:'#c7b784',cool:'#385c72'},
  forge:{name:'The Cinder Works',material:'Iron · furnace brick · ember',note:'A work hall, with an anvil, raised furnace and glowing metal channels.',stone:'#665655',top:'#91726a',shadow:'#352c35',floor:'#46383e',accent:'#e2aa68',cool:'#654b58'},
  fields:{name:'The Mourning Fields',material:'Grass · dirt trail · dead trees',note:'An outdoor prototype: a foggy burial field, with a winding dirt trail, broken low fences and lanterns. It is not an additional campaign level.',stone:'#6a7166',top:'#919383',shadow:'#333d3a',floor:'#344237',accent:'#d0b881',cool:'#4d6965'},
};
const TAU=Math.PI*2;
const mix=(a,b,t)=>{const n=x=>[1,3,5].map(i=>parseInt(x.slice(i,i+2),16));const x=n(a),y=n(b);return '#'+x.map((v,i)=>Math.round(v+(y[i]-v)*t).toString(16).padStart(2,'0')).join('');};
const noise=(x,y)=>{let n=Math.imul(x+19,374761393)^Math.imul(y+71,668265263);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295;};

export function makeRoom(theme='archive'){
  const objects=[];
  const box=(id,x,y,w,d,h,kind='stone',solid=true)=>objects.push({id,x,y,w,d,h,kind,solid});
  if(theme==='fields'){
    for(const [x,y,h] of [[-3.5,-2.7,2.7],[3.5,-1.8,3.1],[-3.8,1.8,2.4]])box('dead-tree'+x+y,x,y,.3,.32,h,'tree');
    for(const [x,y,w] of [[-4.5,-3.4,2.9],[1.3,-3.4,3],[-4.4,3.2,2.2],[2.2,3.2,1.8],[-4.4,-.9,.8]])box('broken-fence'+x+y,x,y,w,.24,.38,'fence');
    for(const [x,y] of [[-2.2,-.5],[-2.8,.8],[2.5,1.6]]){
      box('grave-earth'+x+y,x-.1,y-.12,.8,1.05,.045,'grave-earth',false);
      box('headstone'+x+y,x,y,.55,.22,.68,'grave');
    }
    for(const [x,y] of [[-1.45,2.4],[1.05,-2.8]])box('lantern-post'+x+y,x,y,.14,.14,1.1,'lamp');
    box('field-chest',2.65,.15,.95,.65,.55,'chest');
    return objects;
  }
  // Leave a real doorway at the far end; front segments can fade when they conceal the bearer.
  box('west-wall',-5,-4,.3,8,1.8,'wall');box('east-wall',4.7,-4,.3,8,1.8,'wall');
  box('back-left',-4.7,-4,3.5,.3,2.1,'wall');box('back-right',1.2,-4,3.5,.3,2.1,'wall');
  box('front-left',-4.7,3.7,3,.3,1.15,'wall');box('front-right',1.7,3.7,3,.3,1.15,'wall');
  for(const [x,y] of [[-2.7,-1.1],[2.7,-1.1],[-2.7,2],[2.7,2]]){
    box('plinth'+x+y,x-.38,y-.38,.76,.76,.18,'plinth');
    box('column'+x+y,x-.22,y-.22,.44,.44,2.45,'column');
    box('capital'+x+y,x-.36,y-.36,.72,.72,.22,'capital',false);objects.at(-1).z=2.45;
  }
  box('threshold',-1.15,-3.7,2.3,.9,.22,'step');
  box('altar',-.8,-3.5,1.6,.65,.9,'altar');
  box('chest',2.8,.55,1,.65,.55,'chest');
  if(theme==='archive'){
    for(const [x,y,w,d] of [[-4.65,-2.9,.55,2.2],[4.1,-2.9,.55,2.2],[-3.8,-3.6,2,.45],[1.8,-3.6,2,.45]])box('shelf'+x+y,x,y,w,d,1.65,'shelf');
    box('reading-table',-.85,-.4,1.7,.85,.63,'table');
    box('bench',-.7,.75,1.4,.28,.34,'wood');
  }else if(theme==='ossuary'){
    box('tomb-left',-4.1,-.5,1,.65,.6,'tomb');box('tomb-right',3.1,-.5,1,.65,.6,'tomb');
    box('bell-post-left',-.85,-1.5,.18,.4,1.85,'wood');box('bell-post-right',.67,-1.5,.18,.4,1.85,'wood');
    box('bell-lintel',-.9,-1.5,1.8,.4,.2,'wood',false);objects.at(-1).z=1.75;
    box('hanging-bell',-.35,-1.45,.7,.3,.02,'bell',false);objects.at(-1).z=.85;
  }else{
    box('furnace',-4.35,-2.7,1.6,1.4,1.85,'furnace');
    box('anvil',-.65,-.6,1.3,.7,.78,'anvil');
    box('workbench',3.2,-2.8,1.2,1.1,.8,'table');
  }
  return objects;
}
export function createState(theme='archive'){
  return {theme,mode:'angled',objects:makeRoom(theme),player:{x:0,y:2.65,z:0,angle:-Math.PI/2,moving:false,strike:0,flash:0},enemy:{x:-1,y:1,z:0,angle:0,state:'approach',timer:1.5,flash:0,hp:3,locked:null},time:0,hit:0,lastMessage:theme==='fields'?'Follow the dirt trail through the open burial field.':'Walk behind a column. Its foreground face will soften.',strikes:0,avoided:0};
}
export function strike(state){
  if(state.player.strike>0)return false;
  state.player.strike=.45;state.strikes++;
  const e=state.enemy,p=state.player;
  if(e.state!=='fallen'&&Math.hypot(e.x-p.x,e.y-p.y)<1.35&&clearSegment(p,e,state.objects)){e.hp--;e.flash=.22;state.lastMessage=e.hp?'A clean strike. Watch for the red warning.':'The husk rests. It will rise again for the study.';if(e.hp<=0){e.state='fallen';e.timer=3;}}
  else state.lastMessage='Strike when the husk is close. There is no character progress to lose.';
  return true;
}
export function update(state,dt,direction={x:0,y:0}){
  dt=clamp(dt,0,.05);state.time+=dt;state.hit=Math.max(0,state.hit-dt);const p=state.player,e=state.enemy;
  p.strike=Math.max(0,p.strike-dt);p.flash=Math.max(0,p.flash-dt);e.flash=Math.max(0,e.flash-dt);
  const next=moveWithCollision(p,direction.x*2.35*dt,direction.y*2.35*dt,state.objects);
  p.moving=Math.hypot(next.x-p.x,next.y-p.y)>.0001;
  if(p.moving)p.angle=Math.atan2(next.y-p.y,next.x-p.x);
  p.x=next.x;p.y=next.y;e.timer-=dt;
  if(e.state==='fallen'){if(e.timer<=0){Object.assign(e,{x:-1,y:1,hp:3,state:'approach',timer:1.7});state.lastMessage='The husk rises. This chamber is a repeatable experiment.';}return;}
  const dist=Math.hypot(e.x-p.x,e.y-p.y);e.angle=Math.atan2(p.y-e.y,p.x-e.x);
  if(e.state==='approach'){
    if(dist>1.25){const n=moveWithCollision(e,Math.cos(e.angle)*.65*dt,Math.sin(e.angle)*.65*dt,state.objects);e.x=n.x;e.y=n.y;}
    if(dist<1.8&&e.timer<=0&&clearSegment(e,p,state.objects)){e.state='warning';e.timer=1.2;e.locked={x:p.x,y:p.y};state.lastMessage='The red circle is a ground warning. Step out before it closes.';}
  }else if(e.state==='warning'&&e.timer<=0){
    if(Math.hypot(p.x-e.locked.x,p.y-e.locked.y)<.8){p.flash=.3;state.hit=.45;state.lastMessage='The blow lands. In this study you cannot die.';}else{state.avoided++;state.lastMessage='You stepped clear. The warning stayed on the ground.';}
    e.state='recover';e.timer=1.4;
  }else if(e.state==='recover'&&e.timer<=0){e.state='approach';e.timer=.8;}
}

function polygon(ctx,points,fill,stroke){ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=.75;ctx.stroke();}}
function ellipseGround(ctx,c,x,y,rx,ry,fill,stroke){const points=[];for(let n=0;n<48;n++){const a=n/48*TAU;points.push(project({x:x+Math.cos(a)*rx,y:y+Math.sin(a)*ry,z:.02},c));}polygon(ctx,points,fill,stroke);}
function worldLine(ctx,c,a,b,color,width=1){const p=project(a,c),q=project(b,c);ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();}
function cubeFaces(o,c,palette){
  const z=o.z||0,x=o.x,y=o.y,w=o.w,d=o.d,h=o.h;
  const points=[[x,y,z],[x+w,y,z],[x+w,y+d,z],[x,y+d,z],[x,y,z+h],[x+w,y,z+h],[x+w,y+d,z+h],[x,y+d,z+h]].map(([x,y,z])=>({x,y,z}));
  let top=palette.top,front=palette.stone,side=palette.shadow;
  if(['wood','table','shelf','tree','lamp'].includes(o.kind)){top='#79604c';front='#493d37';side='#2d2728';}
  if(o.kind==='grave-earth'){top='#4a3c31';front='#3b332d';side='#292e29';}
  if(['chest','bell'].includes(o.kind)){top='#aa8950';front='#6c573c';side='#3c3531';}
  if(o.kind==='anvil'){top='#898990';front='#525661';side='#292c35';}
  return [[4,5,6,7,top],[1,2,6,5,front],[2,3,7,6,side]].map(face=>{
    const vertices=face.slice(0,4).map(i=>points[i]),screen=vertices.map(p=>project(p,c));
    return {o,vertices,screen,color:face[4],sort:vertices.reduce((sum,p)=>sum+depth(p,c),0)/4};
  });
}
function faceBounds(screen){return {left:Math.min(...screen.map(p=>p.x)),right:Math.max(...screen.map(p=>p.x)),top:Math.min(...screen.map(p=>p.y)),bottom:Math.max(...screen.map(p=>p.y))};}
function drawBooks(ctx,c,o){
  const wide=o.w>o.d,n=wide?9:7;
  for(let row=0;row<3;row++)for(let n0=0;n0<n;n0++){
    const u=(n0+.5)/n;
    const pos=wide?{x:o.x+u*o.w,y:o.y+o.d+.012,z:.2+row*.46}:{x:o.x+o.w+.012,y:o.y+u*o.d,z:.2+row*.46};
    const a=project(pos,c),b=project({...pos,z:pos.z+.29+noise(row,n0)*.1},c);
    ctx.strokeStyle=['#936454','#8a7e56','#596e77','#83717f','#b09267'][n0%5];ctx.lineWidth=Math.max(2,c.scale*.055);ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
  }
}
function candle(ctx,c,x,y,z,time,size=1){
  const p=project({x,y,z},c),q=project({x,y,z:z+.2*size},c);ctx.strokeStyle='#d5c6a5';ctx.lineWidth=3*size;ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);ctx.stroke();
  const h=(8+Math.sin(time*5+x)*1.5)*size;const glow=ctx.createRadialGradient(q.x,q.y-3,0,q.x,q.y-3,29*size);glow.addColorStop(0,'#e8a35455');glow.addColorStop(1,'#e8a35400');ctx.fillStyle=glow;ctx.fillRect(q.x-29*size,q.y-32*size,58*size,58*size);
  ctx.fillStyle='#ffd994';ctx.beginPath();ctx.ellipse(q.x,q.y-h/2,2.2*size,h/2,0,0,TAU);ctx.fill();
}
function decorate(ctx,c,o,palette,time){
  if(o.kind==='tree'){
    const x=o.x+o.w*.5,y=o.y+o.d*.5;
    for(let n=0;n<6;n++){
      const side=n%2?1:-1,z=o.h*(.43+n*.065),reach=.55+(n%3)*.22;
      const a={x,y,z},b={x:x+side*reach,y:y+(n%3-1)*.38,z:z+.35};
      worldLine(ctx,c,a,b,'#3a3533',Math.max(2,c.scale*.065));
      worldLine(ctx,c,b,{x:b.x+side*.25,y:b.y+.18,z:b.z+.4},'#48433b',Math.max(1,c.scale*.032));
      worldLine(ctx,c,b,{x:b.x-side*.12,y:b.y-.24,z:b.z+.3},'#48433b',Math.max(1,c.scale*.025));
    }
    for(const [dx,dy] of [[-.5,.15],[.3,.38],[.24,-.32]])worldLine(ctx,c,{x,y,z:.12},{x:x+dx,y:y+dy,z:.02},'#423c32',Math.max(1,c.scale*.065));
  }
  if(o.kind==='fence')for(let x=o.x+.45;x<o.x+o.w;x+=.55)worldLine(ctx,c,{x,y:o.y+o.d+.012,z:.03},{x,y:o.y+o.d+.012,z:o.h},palette.shadow,1);
  if(o.kind==='grave'){
    worldLine(ctx,c,{x:o.x+o.w*.5,y:o.y+o.d+.015,z:.2},{x:o.x+o.w*.5,y:o.y+o.d+.015,z:.54},palette.shadow,1.3);
    worldLine(ctx,c,{x:o.x+o.w*.25,y:o.y+o.d+.015,z:.42},{x:o.x+o.w*.75,y:o.y+o.d+.015,z:.42},palette.shadow,1.3);
  }
  if(o.kind==='lamp'){
    const q=project({x:o.x+.07,y:o.y+.07,z:o.h},c);ctx.fillStyle='#b49762';ctx.fillRect(q.x-4,q.y-7,8,11);candle(ctx,c,o.x+.07,o.y+.07,o.h-.03,time,.65);
  }
  if(o.kind==='shelf')drawBooks(ctx,c,o);
  if(o.kind==='column'){
    for(let n=1;n<4;n++)worldLine(ctx,c,{x:o.x+o.w+.01,y:o.y+o.d*n/4,z:.25},{x:o.x+o.w+.01,y:o.y+o.d*n/4,z:o.h-.15},palette.top,.8);
    for(let z=.55;z<o.h;z+=.55)worldLine(ctx,c,{x:o.x+o.w+.015,y:o.y,z},{x:o.x+o.w+.015,y:o.y+o.d,z},palette.shadow,.7);
  }
  if(o.kind==='chest'){
    for(const u of [.2,.8])worldLine(ctx,c,{x:o.x+o.w*u,y:o.y+o.d+.02,z:.04},{x:o.x+o.w*u,y:o.y+o.d+.02,z:o.h},'#d8b879',2.5);
    worldLine(ctx,c,{x:o.x,y:o.y+o.d+.02,z:o.h*.7},{x:o.x+o.w,y:o.y+o.d+.02,z:o.h*.7},'#d8b879',2);
  }
  if(o.kind==='furnace'){
    const q=project({x:o.x+o.w+.02,y:o.y+o.d*.5,z:.65},c),g=ctx.createRadialGradient(q.x,q.y,0,q.x,q.y,c.scale*.9);g.addColorStop(0,'#ffb34a99');g.addColorStop(1,'#ea743000');ctx.fillStyle=g;ctx.fillRect(q.x-c.scale,q.y-c.scale,c.scale*2,c.scale*2);
    ctx.fillStyle='#ffbf67';ctx.beginPath();ctx.ellipse(q.x,q.y,c.scale*.13,c.scale*.32,0,0,TAU);ctx.fill();
  }
  if(o.kind==='bell'){
    const q=project({x:o.x+o.w*.5,y:o.y+o.d,z:(o.z||0)+.3},c);ctx.fillStyle='#ab8f5e';ctx.strokeStyle='#e0c38e';ctx.lineWidth=1;
    ctx.beginPath();ctx.moveTo(q.x-5,q.y-20);ctx.quadraticCurveTo(q.x-14,q.y-15,q.x-13,q.y+6);ctx.lineTo(q.x-20,q.y+14);ctx.quadraticCurveTo(q.x,q.y+23,q.x+20,q.y+14);ctx.lineTo(q.x+13,q.y+6);ctx.quadraticCurveTo(q.x+14,q.y-15,q.x+5,q.y-20);ctx.closePath();ctx.fill();ctx.stroke();
  }
  if(o.kind==='altar')for(const u of [.15,.3,.7,.85])candle(ctx,c,o.x+o.w*u,o.y+o.d*.5,o.h,time,.8);
  if(o.kind==='table'){
    const pts=[{x:o.x+.25,y:o.y+.2,z:o.h+.01},{x:o.x+.8,y:o.y+.2,z:o.h+.01},{x:o.x+.8,y:o.y+.55,z:o.h+.01},{x:o.x+.25,y:o.y+.55,z:o.h+.01}].map(p=>project(p,c));polygon(ctx,pts,'#c4b392','#88765d');candle(ctx,c,o.x+o.w*.8,o.y+.3,o.h,time,.8);
  }
}
export function renderScene(ctx,state,{width=1200,height=760,time=state.time}={}){
  const c=cameraFor(state.mode,width,height),pal=THEMES[state.theme]||THEMES.archive;
  ctx.clearRect(0,0,width,height);ctx.fillStyle='#090b11';ctx.fillRect(0,0,width,height);
  const bg=ctx.createRadialGradient(width*.5,height*.45,50,width*.5,height*.5,width*.65);bg.addColorStop(0,pal.cool+'55');bg.addColorStop(1,'#05050b');ctx.fillStyle=bg;ctx.fillRect(0,0,width,height);
  // A genuine lower plane gives the floor a visible slab edge.
  for(const face of cubeFaces({x:-5,y:-4,w:10,d:8,h:.32,z:-.32},c,{top:pal.floor,stone:'#28252d',shadow:'#171922'}))polygon(ctx,face.screen,face.color,'#16151d');
  for(let y=-4;y<4;y++)for(let x=-5;x<5;x++){
    const cut=noise(x,y),outdoor=state.theme==='fields',fill=outdoor?pal.floor:mix(pal.floor,pal.top,cut*.16),inset=outdoor?0:.025,p=[{x:x+inset,y:y+inset,z:.005},{x:x+1-inset,y:y+inset,z:.005},{x:x+1-inset,y:y+1-inset,z:.005},{x:x+inset,y:y+1-inset,z:.005}].map(p=>project(p,c));polygon(ctx,p,fill,outdoor?null:'#11151d');
    if(!outdoor&&cut>.7)worldLine(ctx,c,{x:x+.25,y:y+.1,z:.01},{x:x+.42,y:y+.5,z:.01},pal.shadow,.7);
  }
  if(state.theme==='fields'){
    // Continuous dirt path and individual grass blades read as land, not tiled masonry.
    for(let n=0;n<15;n++)ellipseGround(ctx,c,-3.7+noise(n,71)*7.4,-2.8+noise(n,75)*5.6,.6+noise(n,77)*.8,.4+noise(n,79)*.5,n%2?'#59674a16':'#243a3518');
    const edge=(y,side)=>({x:Math.sin(y*.65)*.45+side*(.72+noise(Math.round(y*4),33)*.1),y,z:.012});
    const trail=[];for(let y=-4;y<=4;y+=.25)trail.push(edge(y,-1));for(let y=4;y>=-4;y-=.25)trail.push(edge(y,1));polygon(ctx,trail.map(p=>project(p,c)),'#685a45');
    for(let n=0;n<185;n++){
      const x=-4.8+noise(n,9)*9.6,y=-3.8+noise(n,12)*7.6;if(Math.abs(x-Math.sin(y*.65)*.45)<.9)continue;
      const z=.08+noise(n,17)*.1,color=n%4?'#71806388':'#b7ad7b66';
      for(const d of [-.045,0,.05])worldLine(ctx,c,{x,y,z:.015},{x:x+d+Math.sin(time*.6+n)*.018,y:y+.018,z},color,Math.max(.5,c.scale*.011));
    }
    for(const o of state.objects.filter(o=>o.kind==='tree'))ellipseGround(ctx,c,o.x+.35,o.y+.3,.95,.6,'#0a161733');
  }
  if(state.theme==='ossuary'){
    polygon(ctx,[{x:-6,y:-4,z:-.48},{x:-5.05,y:-4,z:-.48},{x:-5.05,y:4,z:-.48},{x:-6,y:4,z:-.48}].map(p=>project(p,c)),'#183544','#41636c');
    for(let n=0;n<24;n++){const y=-3.8+n*.32;worldLine(ctx,c,{x:-5.8+Math.sin(n+time)*.08,y,z:-.47},{x:-5.2,y:y+.08,z:-.47},n%3?'#3b5967':'#a58d6355',1);}
  }
  if(state.theme==='forge')for(const x of [-1.8,1.8]){const q=[{x:x-.06,y:-3,z:.02},{x:x+.06,y:-3,z:.02},{x:x+.06,y:3,z:.02},{x:x-.06,y:3,z:.02}].map(p=>project(p,c));polygon(ctx,q,'#b9653e99');}
  for(const o of state.objects)if(o.kind!=='wall'&&o.kind!=='capital')ellipseGround(ctx,c,o.x+o.w*.6+.2,o.y+o.d*.55+.25,o.w*.75,o.d*.7,'#05050a66');
  ellipseGround(ctx,c,state.player.x,state.player.y,.29,.23,'#03040a88');
  if(state.enemy.state!=='fallen')ellipseGround(ctx,c,state.enemy.x,state.enemy.y,.32,.25,'#03040a88');
  if(state.enemy.state==='warning'){
    const l=state.enemy.locked,t=clamp(1-state.enemy.timer/1.2,0,1);ellipseGround(ctx,c,l.x,l.y,.8,.8,'#b0443633','#e88c70');ellipseGround(ctx,c,l.x,l.y,.8*t,.8*t,'#d7614433','#f3b08b');
  }
  if(state.player.strike>0)ellipseGround(ctx,c,state.player.x,state.player.y,1.18,1.18,'#d1a36b10','#e4c08b88');
  const draws=[];
  for(const o of state.objects){
    const faces=cubeFaces(o,c,pal),bounds=faceBounds(faces.flatMap(f=>f.screen)),d=depth({x:o.x+o.w/2,y:o.y+o.d/2,z:0},c),alpha=occluderAlpha(bounds,d,state.player,c);
    for(const face of faces)draws.push({sort:face.sort,draw(){ctx.save();ctx.globalAlpha=alpha;polygon(ctx,face.screen,face.color,'#17141e');ctx.restore();}});
    draws.push({sort:Math.max(...faces.map(f=>f.sort))+.001,draw(){ctx.save();ctx.globalAlpha=alpha;decorate(ctx,c,o,pal,time);ctx.restore();}});
  }
  const actor=(p,name,frame,alpha=1)=>{
    const screen=project(p,c),facing={x:p.x+Math.cos(p.angle),y:p.y+Math.sin(p.angle),z:0},q=project(facing,c),angle=Math.atan2(q.y-screen.y,q.x-screen.x);
    draws.push({sort:depth(p,c)+.04,draw(){drawIllustratedActor(ctx,name,frame,screen.x,screen.y,{unit:c.scale*.044,angle,alpha,cache:false,flash:p.flash>0});}});
  };
  const p=state.player;actor(p,p.strike>0?'lamp.strike':p.moving?'lamp.walk':'lamp.idle',p.strike>0?Math.floor((1-p.strike/.45)*4)%4:Math.floor(time*(p.moving?11:4))%(p.moving?6:4));
  const e=state.enemy;if(e.state!=='fallen')actor(e,e.state==='warning'?'husk.windup':e.state==='recover'?'husk.idle':'husk.move',e.state==='warning'?Math.min(2,Math.floor((1-e.timer/1.2)*3)):Math.floor(time*7)%4);
  draws.sort((a,b)=>a.sort-b.sort).forEach(d=>d.draw());
  const lamp=project({x:p.x,y:p.y,z:.45},c),glow=ctx.createRadialGradient(lamp.x,lamp.y,5,lamp.x,lamp.y,c.scale*2);glow.addColorStop(0,'#ffbd7620');glow.addColorStop(1,'#d78d3500');ctx.fillStyle=glow;ctx.fillRect(lamp.x-c.scale*2,lamp.y-c.scale*2,c.scale*4,c.scale*4);
  for(let n=0;n<15;n++){const x=(noise(n,1)*width+Math.sin(time*.15+n)*5),y=(noise(n,2)*height-time*(2+noise(n,3)*3))%height;ctx.fillStyle='#ddc79b33';ctx.beginPath();ctx.arc(x,y<0?y+height:y,noise(n,4)*1.1+.3,0,TAU);ctx.fill();}
  if(state.theme==='fields')for(let n=0;n<3;n++){
    const x=width*(.2+n*.3)+Math.sin(time*.06+n)*25,y=height*(.32+n*.12),r=width*.33,g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,'#a8c5c310');g.addColorStop(1,'#a8c5c300');ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);
  }
  const vignette=ctx.createRadialGradient(width/2,height*.45,Math.min(width,height)*.25,width/2,height/2,Math.max(width,height)*.68);vignette.addColorStop(0,'#07070b00');vignette.addColorStop(1,'#05050bbb');ctx.fillStyle=vignette;ctx.fillRect(0,0,width,height);
  if(state.hit>0){ctx.strokeStyle='#d76d58';ctx.lineWidth=6;ctx.globalAlpha=state.hit;ctx.strokeRect(3,3,width-6,height-6);ctx.globalAlpha=1;}
  return c;
}
