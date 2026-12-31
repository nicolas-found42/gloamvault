// Continuous ink contours and dimensional materials, authored in world units.
// The original sprite registry remains the timing/identity source; no pixel grid is read.

const IA_TAU = Math.PI * 2;
const IA_CLAMP = (v, a, b) => Math.max(a, Math.min(b, v));
const IA_CACHE_LIMIT = 12 * 1024 * 1024;
const IA_CACHE_COUNT = 128;
const IA_RASTER_SCALE = 3;
const IA_CACHE = new Map();
let IA_cacheBytes = 0;
const IA_THEMES = {
  lamp: { ink:'#19151d', deep:'#302936', cloth:'#817577', light:'#ece1c6', metal:'#9e7748', shine:'#f1c98a', fire:'#ffd68c' },
  husk: { ink:'#211a22', deep:'#443a45', cloth:'#6b5e60', light:'#c9baa3', metal:'#7e6661', shine:'#ddd0b3', fire:'#eab472' },
  sentinel: { ink:'#161b20', deep:'#27303a', cloth:'#5a6265', light:'#a1aaa4', metal:'#938570', shine:'#e2d1aa', fire:'#efb978' },
  cantor: { ink:'#211b2d', deep:'#33283e', cloth:'#685773', light:'#b5a2bd', metal:'#a68f6c', shine:'#e2d2ae', fire:'#d2b4ff' },
  tallow: { ink:'#231a20', deep:'#4a3740', cloth:'#98836c', light:'#e2d1a7', metal:'#8c6845', shine:'#f1d89c', fire:'#ffc67d' },
  drowned: { ink:'#17252d', deep:'#29434b', cloth:'#637f83', light:'#c4d8c9', metal:'#6f8c87', shine:'#d7e4c5', fire:'#b7e6da' },
  cinder: { ink:'#211821', deep:'#392730', cloth:'#6d4b4c', light:'#bd9383', metal:'#86604e', shine:'#e4bc91', fire:'#ffb469' },
};

// Only known silhouettes enter the raster key. Item names, UIDs and affix rolls
// never multiply the actor cache. All materials share the same pose/ground rig.
const IA_GUARD_LOOKS = {
  cowl: { id:'cowl', shape:'cowl', cloth:['#25212b','#5b494d','#9c8580'], hood:['#3b3039','#8f7970','#d8bd9b'], edge:'#b19778', metal:'#9d7a4d' },
  mail: { id:'mail', shape:'mail', cloth:['#20272e','#3c474e','#6d7b7f'], hood:['#303842','#657075','#aab3af'], edge:'#bec6bb', metal:'#98a8aa' },
  cloak: { id:'cloak', shape:'cloak', cloth:['#16232d','#30494e','#648081'], hood:['#233640','#5a7372','#a5b5a5'], edge:'#8da494', metal:'#a88c5c' },
  mantle: { id:'mantle', shape:'mantle', cloth:['#3b2e2c','#76614d','#b09a73'], hood:['#62574e','#b4a585','#e7d4ac'], edge:'#dcc494', metal:'#b69356' },
  'lampwrights-coat': { id:'lampwrights-coat', shape:'coat', cloth:['#172a31','#344e51','#6e8b82'], hood:['#4c5e5d','#b5baa0','#eee1ba'], edge:'#d4b16d', metal:'#c0a066' },
};
function IA_equipmentLook(equipment) {
  const item=equipment&&equipment.guard;
  const id=item&&item.named==='lampwrights-coat'?'lampwrights-coat':item&&Object.hasOwn(IA_GUARD_LOOKS,item.base)?item.base:null;
  return id?IA_GUARD_LOOKS[id]:null;
}
/** A bounded visual identity for the actual worn armor, useful for previews. */
function illustratedEquipmentAppearance(equipment={}) {
  return { armor:IA_equipmentLook(equipment)?.id||'traveler' };
}

function IA_curve(c, points, close = false) {
  if(!points.length)return;
  c.beginPath();c.moveTo(points[0][0],points[0][1]);
  const n=points.length;
  for(let i=0;i<(close?n:n-1);i++){
    const p0=points[close?(i+n-1)%n:Math.max(0,i-1)],p1=points[i],p2=points[(i+1)%n],p3=points[close?(i+2)%n:Math.min(n-1,i+2)];
    c.bezierCurveTo(p1[0]+(p2[0]-p0[0])/6,p1[1]+(p2[1]-p0[1])/6,p2[0]-(p3[0]-p1[0])/6,p2[1]-(p3[1]-p1[1])/6,p2[0],p2[1]);
  }
  if(close)c.closePath();
}
// Gloam pass: every authored body colour is pulled toward worn charcoal before
// it reaches the canvas. Saturation drops, highlights are compressed far more
// than shadows, and a little cold soot is mixed in, so cloth, bone and metal
// sit inside the painted stone instead of on top of it. Flames and the emissive
// layer bypass this. The memo is keyed only by authored hex literals (a small
// fixed set), never by light, time or position.
const IA_GLOAM = new Map();
const IA_GLOAM_LIMIT = 512;
const IA_SOOT = [34, 32, 40];
function IA_gloam(color) {
  if(typeof color!=='string'||color.length!==7||color[0]!=='#')return color;
  const hit=IA_GLOAM.get(color);if(hit)return hit;
  const n=parseInt(color.slice(1),16);if(!Number.isFinite(n))return color;
  const rgb=[n>>16&255,n>>8&255,n&255],lum=(rgb[0]*.3+rgb[1]*.59+rgb[2]*.11)/255;
  // Shadows keep most of their value; anything brighter than mid-grey is folded down.
  const target=lum<.3?lum*.92:.276+(lum-.3)*.62,gain=lum>0?target/lum:1;
  const out=rgb.map((v,i)=>{
    const grey=lum*255,muted=grey+(v-grey)*.66,soot=muted*gain*.92+IA_SOOT[i]*.08;
    return Math.round(IA_CLAMP(soot,0,255)).toString(16).padStart(2,'0');
  });
  const mapped='#'+out.join('');
  if(IA_GLOAM.size<IA_GLOAM_LIMIT)IA_GLOAM.set(color,mapped);
  return mapped;
}
function IA_mix(a,b,t) {
  const x=parseInt(a.slice(1),16),y=parseInt(b.slice(1),16);
  return '#'+[16,8,0].map(k=>Math.round((x>>k&255)*(1-t)+(y>>k&255)*t).toString(16).padStart(2,'0')).join('');
}
function IA_litMaterial(color,amount) {
  // Recover authored reflectance only on named lit material planes. Broad
  // cloth/shadow colours still use the charcoal mapping; no colour is emissive.
  const mapped=IA_gloam(color);
  return amount&&typeof color==='string'&&/^#[0-9a-f]{6}$/i.test(color)?IA_mix(mapped,color,amount):mapped;
}
function IA_grad(c, x, y, r, colors, solid, key=0) {
  if(solid)return solid;
  const dark=IA_gloam(colors[0]),mid=IA_litMaterial(colors[1],key*.3),lit=IA_litMaterial(colors[2],key*.6);
  const g=c.createRadialGradient(x-r*.34,y-r*.48,.1,x+r*.15,y+r*.2,Math.max(1,r*1.25));
  // Retain a small readable lit plane after the charcoal material mapping.
  // The broad lower/right shadow remains dark; this is reflected body colour,
  // not emission or an outline drawn after the world's darkness pass.
  g.addColorStop(0,IA_mix(lit,mid,.24));g.addColorStop(.3,IA_mix(mid,lit,.12));g.addColorStop(.72,IA_mix(mid,dark,.7));g.addColorStop(1,dark);return g;
}
// One hard-edged shadow plane across a filled form (upper-left key, like the
// radial highlight). It gives cloth and plate a second facet. Skipped where the
// canvas cannot build it; geometry and anchor are unaffected.
function IA_plane(c, x0, y0, x1, y1) {
  if(typeof c.createLinearGradient!=='function'||!(x1-x0>2.2||y1-y0>2.2))return null;
  const g=c.createLinearGradient(x0,y0,x1,y1);
  // The material ramp already supplies its shadow side. A second heavy veil
  // collapsed bone, hood and steel into the same value at phone body scale.
  g.addColorStop(0,'rgba(9,8,13,0)');g.addColorStop(.46,'rgba(9,8,13,0)');g.addColorStop(.56,'rgba(9,8,13,.12)');g.addColorStop(1,'rgba(9,8,13,.26)');
  return g;
}
function IA_rig(c, angle, theme, mode, po) {
  const cs=Math.cos(angle),sn=Math.sin(angle),solid=mode==='flash'?'#fff4de':mode==='sil'?'#111018':null;
  const ink=solid||theme.ink,state={raw:mode==='glow'},body=mode==='base'||mode==='rim';
  const tone=(color,key=0)=>state.raw?color:IA_litMaterial(color,key);
  const p=(f,s,z=0)=>[cs*f-sn*s,sn*f+cs*s-z*po.height+po.bob];
  const paint=(color,key=0)=>mode==='rimonly'?'rgba(0,0,0,0)':solid||tone(color,key);
  // Contours are thinner and drawn in the form's own shadow tone at reduced
  // opacity: an edge you read as a turn of the surface, not a cartoon outline.
  const contour=(edge,width)=>{
    c.strokeStyle=mode==='rimonly'?theme.light:solid||tone(edge);c.lineWidth=body&&!state.raw?width*.72:width;
    if(body&&!state.raw){const a=c.globalAlpha;c.globalAlpha=a*.62;c.stroke();c.globalAlpha=a;}else c.stroke();
  };
  const path=(points,fill,edge=ink,width=.65,key=0)=>{
    IA_curve(c,points,true);c.fillStyle=paint(fill,key);c.fill();
    if(body&&!state.raw){
      let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;for(const q of points){x0=Math.min(x0,q[0]);y0=Math.min(y0,q[1]);x1=Math.max(x1,q[0]);y1=Math.max(y1,q[1]);}
      const plane=IA_plane(c,x0,y0,x1,y1);if(plane){c.fillStyle=plane;c.fill();}
    }
    contour(edge,width);
  };
  const line=(points,color,width=.7,key=0)=>{IA_curve(c,points);c.strokeStyle=solid||tone(color,key);c.lineWidth=width;c.lineCap='round';c.lineJoin='round';c.stroke();};
  const oval=(f,s,z,rx,ry,colors,rotation=angle,edge=ink,width=.6,key=0)=>{
    const q=p(f,s,z);c.beginPath();c.ellipse(q[0],q[1],Math.max(.05,rx),Math.max(.05,ry),rotation,0,IA_TAU);
    c.fillStyle=mode==='rimonly'?'rgba(0,0,0,0)':IA_grad(c,q[0],q[1],Math.max(rx,ry),colors,solid,key);c.fill();
    if(body){const m=Math.max(rx,ry),plane=IA_plane(c,q[0]-m,q[1]-m,q[0]+m,q[1]+m);if(plane){c.fillStyle=plane;c.fill();}}
    contour(edge,width);
  };
  const limb=(points,width,colors,key=0)=>{
    const pts=points.map(q=>p(...q));line(pts,ink,width+.7);line(pts,colors[0],width);line(pts.map(([x,y])=>[x-.22,y-.38]),colors[1],width*.5,key*.3);if(colors[2])line(pts.map(([x,y])=>[x-.36,y-.62]),colors[2],Math.max(.2,width*.09),key*.6);
  };
  return {p,path,line,oval,limb,paint,ink,solid,theme,mode,c,state};
}
function IA_flame(r, f,s,z,size,color,phase=0) {
  const {c,p,path,solid}=r,q=p(f,s,z),sway=Math.sin(phase)*size*.15,raw=r.state.raw;
  r.state.raw=true;
  path([[q[0]-size*.5,q[1]+size*.35],[q[0]-size*.75,q[1]-size*.2],[q[0]-.2,q[1]-size*1.45],[q[0]+sway,q[1]-size*.55],[q[0]+size*.6,q[1]-.15],[q[0]+size*.48,q[1]+size*.4]],color,color,.25);
  c.beginPath();c.ellipse(q[0],q[1]-.05,size*.2,size*.58,-.12,0,IA_TAU);c.fillStyle=solid||'#fff1bf';c.fill();
  r.state.raw=raw;
}
function IA_eye(r,f,s,z,size,color) {
  // A pinpoint caught under a hood or brow, not a cartoon eye.
  const q=r.p(f,s,z),small=size*.58,a=r.c.globalAlpha;
  r.c.beginPath();r.c.ellipse(q[0],q[1],small,small*.5,0,0,IA_TAU);r.c.fillStyle=r.solid||color;r.c.globalAlpha=a*(r.solid?1:.82);r.c.fill();r.c.globalAlpha=a;
}
// Sparse hand-engraved lines follow the material, rather than screen-space noise.
// These remain sub-pixel strokes in world space and resolve when the camera zooms in.
function IA_weather(r,f,s,z,rf,rs,count,seed=0,color=r.theme.light) {
  if(r.mode!=='base'&&r.mode!=='rim')return;
  r.c.save();r.c.globalAlpha*=.34;
  for(let i=0;i<count;i++){
    const a=(i*.754877666+seed)*IA_TAU,t=Math.sqrt(((i*.56984029+seed*.17)%1+1)%1)*.9;
    const ff=f+Math.cos(a)*rf*t,ss=s+Math.sin(a)*rs*t,len=.45+(i%4)*.25;
    r.line([r.p(ff,ss,z),r.p(ff-len,ss+.25,z+.14),r.p(ff-len*1.25,ss+.32,z+.11)],i%3===0?color:r.theme.ink,i%3===0?.2:.3);
  }
  r.c.restore();
}
function IA_lantern(r,f,s,z,lit,phase=0,size=1) {
  let {theme}=r;const {p,path,line,oval}=r,w=2.4*size,h=3.7*size,q=p(f,s,z);
  if(lit)IA_flame(r,f,s,z+.1,1.8*size,theme.fire,phase);
  if(r.mode==='glow')return;
  const pts=[[q[0]-w,q[1]-h],[q[0]+w,q[1]-h],[q[0]+w*.82,q[1]+h],[q[0]-w*.82,q[1]+h]];
  // Dull brass, but only half as muted as cloth: the lamp is the keeper's one warm object.
  const brass=color=>IA_mix(color,IA_gloam(color),.55),raw=r.state.raw;
  theme={...theme,metal:brass(theme.metal),shine:brass(theme.shine)};r.state.raw=true;
  path(pts,lit?'rgba(126,82,35,.22)':theme.deep,theme.metal,.65);
  line([[q[0]-w,q[1]-h],[q[0],q[1]-h-1.5*size],[q[0]+w,q[1]-h]],theme.shine,.6);
  line([[q[0]-w*.75,q[1]+h],[q[0]+w*.75,q[1]+h]],theme.shine,.8);
  line([[q[0]-w*.6,q[1]-h],[q[0]-w*.5,q[1]+h]],theme.metal,.5);
  line([[q[0]+w*.6,q[1]-h],[q[0]+w*.5,q[1]+h]],theme.metal,.5);
  // A proper open brass handle remains distinct at inventory-phone scale.
  const top=p(f,s,z+h+1.5);r.c.beginPath();r.c.ellipse(top[0],top[1],1.4*size,1.7*size,0,Math.PI,IA_TAU);r.c.strokeStyle=r.solid||theme.metal;r.c.lineWidth=.7;r.c.stroke();
  r.state.raw=raw;
}

function IA_pose(name,frame,options,info) {
  const action=name.slice(name.indexOf('.')+1),loop=info.loop;
  let u=Number.isFinite(options.progress)?IA_CLAMP(options.progress,0,1):loop?((Math.floor(frame)%info.frames)+info.frames)%info.frames/info.frames:IA_CLAMP(frame/Math.max(1,info.frames-1),0,1);
  if(loop&&Number.isFinite(options.time))u=((options.time*info.fps/info.frames)%1+1)%1;
  u=Math.round(u*(loop?16:24))/(loop?16:24);
  const walk=action==='walk'||action==='move',s=Math.sin(u*IA_TAU),k=Math.cos(u*IA_TAU);
  const dead=action==='death'||action==='dead',wind=action==='windup'||action==='sweepwind',strike=action==='strike'||action==='sweep';
  return {action,u,walk,dead,wind,strike,step:walk?s:0,bob:walk?-Math.abs(k)*.7:Math.sin(u*IA_TAU)*.2,height:dead?Math.max(.1,1-u*.94):action==='dodge'?.55:1,lean:wind?-u*1.9:strike?Math.sin(Math.min(1,u*1.7)*Math.PI)*3:action==='hurt'?-1.9*(1-u):walk?.7:0,lit:dead?Math.max(0,1-u*1.7):1};
}

function IA_lamp(r,po,look=null) {
  const {p,path,line,oval,limb,theme}=r,lean=po.lean,tail=Math.sin(po.u*IA_TAU)*.55;
  const shape=look?.shape||'traveler',cloth=look?.cloth||['#211e26','#514449','#8b7969'];
  const edge=look?.edge||'#9b8580',metal=look?.metal||theme.metal;
  const lantern=[6.9+lean,-6.1+tail,3.8];
  if(r.mode==='glow'){if(po.lit>0)IA_lantern(r,...lantern,true,po.u*IA_TAU);return;}
  for(const side of [-1,1])limb([[-1,side*2.7,2],[1+side*po.step*2.8,side*3.1,0]],2.4,[theme.ink,'#51424a','#8c7772']);
  for(const side of [-1,1]){
    const foot=1+side*po.step*2.8;
    path([p(foot-1.8,side*3.1-.9,.6),p(foot+2,side*3.1-.9,.3),p(foot+2.8,side*3.1+.8,0),p(foot-1.5,side*3.1+1,.3)],'#332b2c','#19171c',.4);
  }
  let cape;
  if(shape==='cowl')cape=[p(-1+lean,-4.5,4.3),p(-5.4,-5.4+tail,3),p(-7.5,-3+tail,2),p(-7.8,.3+tail,1.9),p(-7,3.5+tail,2),p(-4.7,5+tail,3),p(-.9+lean,4.5,4.3)];
  else if(shape==='mail')cape=[p(-1+lean,-5,4),p(-5.5,-5.1+tail,2),p(-8.1,-3.2+tail,.8),p(-7.3,.2+tail,1),p(-8.1,3.5+tail,.8),p(-5.1,5.2+tail,2),p(-.9+lean,5,4)];
  else if(shape==='cloak')cape=[p(-1+lean,-5.6,4),p(-8.6,-6.5+tail,2),p(-16,-3.5+tail,.2),p(-13.5,.5+tail,.8),p(-15.1,4.4+tail,.1),p(-8,6.4+tail,1.7),p(-.9+lean,5.6,4)];
  else if(shape==='coat')cape=[p(-1+lean,-5.8,4),p(-8.6,-6.5+tail,2.6),p(-14,-4.4+tail,.1),p(-14.8,-1.5+tail,.1),p(-8.7,0+tail,1.5),p(-14.2,2.1+tail,.1),p(-13.5,5.2+tail,.1),p(-7.8,6.4+tail,2.1),p(-.9+lean,5.6,4)];
  else cape=[p(-1+lean,-5.8,4),p(-7.7,-6.7+tail,1.5),p(-12.5,-2.7+tail,0),p(-10.9,.4+tail,1),p(-12,3.6+tail,0),p(-7.2,6.4+tail,1.4),p(-.9+lean,5.6,4)];
  const center=p(-5,0,2);path(cape,IA_grad(r.c,...center,9,cloth,r.solid));
  // Faceted heavy-cloth fold, not a bright rounded shoulder blob.
  const fold=shape==='cowl'?.65:shape==='mail'?.7:1;
  path([p(-3+lean,-2.8,4),p(-8*fold,-3+tail,1.8),p(-10*fold,0+tail,.6),p(-5*fold,1.2,2.4)],cloth[0],cloth[0],.2);
  const hem=shape==='cowl'?-6.5:shape==='mail'?-6.7:shape==='cloak'?-13:shape==='coat'?-11.8:-10;
  for(const side of [-1,1])line([p(-2+lean,side*3.8,4.2),p(look?-5.7:-6.2,side*3.4+tail,2.6),p(hem,side*(look?2.6:2)+tail,.7)],edge,.42);
  if(shape==='coat')for(const side of [-1,1])line([p(-3.3+lean,side*5,4.4),p(-8.6,side*5.5+tail,1.8),p(-13.4,side*3.8+tail,.3)],metal,.52);
  const swing=po.strike?Math.sin(po.u*Math.PI):0;
  limb([[0+lean,-4.8,4],[3.4+lean,-7,3.8],lantern],2.6,[theme.deep,theme.cloth,theme.light]);
  limb([[.4+lean,4.8,4],[3.3+lean-swing*2,7.5,4],[5.4+lean+swing*3,6-swing*7,3.4]],2.5,[theme.deep,theme.cloth,theme.light]);
  IA_lantern(r,...lantern,po.lit>0,po.u*IA_TAU);
  const mantle=p(-.5+lean,0,4.8),width=shape==='mail'?1.1:shape==='mantle'?1.16:shape==='cowl'?.78:.88;
  path([p(-4.3+lean,-3.5*width,5.4),p(-1.6+lean,-5.8*width,6.1),p(2.2+lean,-4.7*width,4.3),p(4+lean,-.4,3.8),p(1.4+lean,4.9*width,4.3),p(-2.6+lean,5.4*width,5.1),p(-4.8+lean,1.6*width,6)],IA_grad(r.c,...mantle,7,cloth,r.solid,.65));
  path([p(-3.5+lean,-3.4,5.5),p(-1.2+lean,-5.2,5.9),p(2.4+lean,-4,4.3),p(.4+lean,-2.9,4.5)],look?cloth[2]:'#a18f72',look?cloth[1]:theme.cloth,.22,.5);
  if(shape==='mail'){
    for(const side of [-1,1]){
      const plate=p(-.5+lean,side*5.8,6);
      path([p(-3.3+lean,side*4.5,6.3),p(-2+lean,side*7.6,6.5),p(1.2+lean,side*8,5),p(3+lean,side*5.8,4.3),p(.4+lean,side*4.6,5.6)],IA_grad(r.c,...plate,4,['#26323c','#7c9097','#cbd2c3'],r.solid,.8),metal,.6);
      line([p(-2.4+lean,side*5.7,6.8),p(-.5+lean,side*7,6.3),p(1.7+lean,side*6.3,5)],'#dce0c9',.45);
    }
    for(let band=0;band<3;band++)line([p(-3.7+lean+band*1.7,-3.4,5.9),p(-3.3+lean+band*1.7,0,6.5),p(-3.7+lean+band*1.7,3.6,5.7)],'#a4b2b1',.8);
  }else if(shape==='mantle'){
    for(const side of [-1,1])line([p(-4+lean,side*3.1,6),p(-2+lean,side*7,6.4),p(1.7+lean,side*5.2,4.6)],'#e7d0a0',.85);
    for(const side of [-1,1])for(let i=0;i<2;i++)limb([[-3+i*1.9+lean,side*6.5,5.2],[-3+i*1.9+lean,side*6.8,3.8]],.4,[metal,edge]);
  }else if(shape==='coat'){
    for(const side of [-1,1])path([p(-3.5+lean,side*2.6,6.2),p(-1.8+lean,side*5.3,6.4),p(2.4+lean,side*4.2,4.5),p(.5+lean,side*1.5,5.4)],'#d7d7ba',metal,.3);
    const badge=p(-5.2+lean,.2,3.5);
    path([p(-6.5+lean,-1.3,3.6),p(-3.9+lean,-1.3,3.6),p(-3.9+lean,1.6,3.6),p(-6.5+lean,1.6,3.6)],'#b29458',metal,.3);
    line([[badge[0]-.5,badge[1]-1],[badge[0]-.5,badge[1]+.8]],'#f5deb1',.6);
  }
  IA_weather(r,-5,0,2.7,shape==='cowl'?2.7:5,4.5,look?(shape==='mail'?8:15):21,.8,look?edge:'#c4afa2');
  line([p(-2+lean,-4.9,5),p(.2+lean,0,5.2),p(1.5+lean,5,4.8)],'#665044',1);
  oval(.4+lean,.2,5.2,.85,.75,[theme.metal,theme.shine,'#ffe3a1']);
  const lift=shape==='cowl'?1.4:0;
  const hp=(f,s,z)=>p(.4+lean+(f-.4-lean)*.78,s*.78,z);
  const hood=[hp(-4+lean,-2.8,6.5),hp(-2.3+lean,-4.3,8.7+lift),hp(2+lean,-3.7,9+lift),hp(5+lean,0,7.1),hp(2+lean,4,6.9),hp(-2.4+lean,3.6,6.4)];
  const h=hp(.4+lean,0,7.4);path(hood,IA_grad(r.c,...h,4.7,look?.hood||['#3b3438','#9b8970','#e0cca3'],r.solid,1));
  path([hp(3.6+lean,-2.4,7.4),hp(5.2+lean,0,7.1),hp(3.5+lean,2.5,7.4),hp(2.6+lean,0,6.5)],'#28212c',theme.deep,.45);
  line([hp(3.6+lean,-1.6,6.9),hp(4.1+lean,.3,6.6),hp(3.3+lean,1.8,6.9)],'#b7a58e',.45);
  line([hp(-3+lean,-2.3,8),hp(-.7+lean,-3,8.7),hp(2.2+lean,-2.7,8.4)],'#fbefcf',.32);
  for(const side of [-1,1])for(let i=0;i<3;i++)line([p(-8+i*.7,side*(3.7-i*.24)+tail,1.4),p(-8.6+i*.75,side*(3.9-i*.24)+tail,.6)],'#312834',.3);
}

function IA_husk(r,po) {
  const {p,path,line,oval,limb,theme}=r,lean=po.lean;
  if(r.mode==='glow'){if(po.lit>.05)for(const side of [-1,1])IA_eye(r,7.6+lean,side*1.5,7,.63,theme.fire);return;}
  // Chalky exposed bone separates from grey stone without emitting light.
  // The ragged shroud and cavities remain charcoal; the world light mask still
  // controls whether any of these reflected planes can be seen.
  for(const side of [-1,1])limb([[-2,side*2.6,3],[-5+po.step*side*2,side*3.2,0]],1.7,[theme.deep,'#b7a58b','#e5d6b9'],1);
  path([p(-1,-5,5),p(-7,-4.5,3),p(-9,-1.5,0),p(-6,1.1,1),p(-8,4.2,0),p(-2,5,4.8),p(3,2,5.7)],'#4c414b');
  oval(-1+lean,0,5.2,6.8,4.4,[theme.deep,'#a4937e','#dfd2b7'],undefined,undefined,undefined,1);
  // Thin broken ribs and wax deposits sit on the continuous torso surface.
  for(let i=0;i<4;i++)for(const side of [-1,1])line([p(-4.2+i*2+lean,side*.8,7),p(-4.7+i*2+lean,side*3.5,5.8)],'#e1d1b3',.48,.75);
  oval(.6+lean,3.1,6.2,1.8,1.7,['#6c5a50','#ae9878','#d8c6a0']);
  for(const side of [-1,1]){
    const ext=po.wind?-po.u*3:po.strike?Math.sin(po.u*Math.PI)*11:po.step*side*2;
    limb([[1+lean,side*4.2,4.7],[4+lean+ext*.45,side*(7.2-po.u*(po.strike?2:0)),4.5],[9+lean+ext,side*5.1,2.8]],1.6,[theme.deep,'#c0ad92','#eee0c6'],1);
    for(let finger=0;finger<3;finger++)line([p(9+lean+ext,side*5.1,2.8),p(12+lean+ext+finger*.6,side*(4.1+finger*.9),2.4)],'#eadbc0',.52,.85);
  }
  const skull=p(5.3+lean,0,7);path([p(1.8+lean,-1.7,7.8),p(4.5+lean,-3.3,8.2),p(7.3+lean,-2.7,7.4),p(9.4+lean,-1.2,5.9),p(9.5+lean,.8,5.4),p(7.4+lean,2.8,7),p(4+lean,3.1,8),p(1.6+lean,1.1,8)],IA_grad(r.c,...skull,5,['#514249','#c7b79d','#f2e6ca'],r.solid,1));
  for(const side of [-1,1])path([p(6.6+lean,side*1,7.8),p(8.2+lean,side*2.3,7),p(7.1+lean,side*2.8,6.8),p(6.2+lean,side*1.8,7)],theme.ink,theme.deep,.25);
  line([p(2.1+lean,-.5,8.2),p(3.8+lean,-.1,8.4),p(4.7+lean,-1.1,8)],'#66585c',.34);
  IA_weather(r,-1,0,6,4,3,12,2.3,'#cab69b');
  line([p(7+lean,-1.7,5.2),p(8.4+lean,0,4.8),p(7+lean,1.8,5.2)],'#3a2d34',.85);
}

function IA_skitter(r,po) {
  const {p,path,line,oval,limb}=r,ext=po.wind?po.u*-.6:po.strike?Math.sin(po.u*Math.PI)*3:0;
  if(r.mode==='glow'){if(po.lit>.05)for(const side of [-1,1])for(let i=0;i<2;i++)IA_eye(r,7.4+i*.7,side*(1+i*.8),3.4,.48,'#b7efc7');return;}
  for(const side of [-1,1])for(let i=0;i<4;i++){
    const root=-4.5+i*3.3,wave=po.walk?Math.sin(po.u*IA_TAU+i*1.2)*1.2:0;
    limb([[root,side*3,2.1],[root-4+i*2+wave,side*(7.4+i*.1),3],[root-6+i*3+wave+ext,side*(11.8-i*.4),0]],.88,['#222a32','#667278','#a8b5ae'],.65);
  }
  oval(-3.3,0,2.7,7.3,5.6,['#202932','#46515b','#87928b']);
  oval(3.7+ext,0,3.3,4.6,3.8,['#27323b','#56656c','#a2b3a6']);
  for(const side of [-1,1])line([p(7.2+ext,side*1.8,2.5),p(10.7+ext,side*2.4,1.4),p(10.4+ext,side*.4,.8)],'#d2d0b0',.85);
  const shell=[p(-8,-2.3,5),p(-4.6,-3,6.8),p(-.2,-2,5.7),p(-.5,2.1,5.7),p(-4.7,3.1,6.5),p(-8,2.1,4.8)];path(shell,'#555f64','#9aa49b',.45);
  line([p(-7.5,0,6),p(-4,0,7.1),p(-.4,0,6)],'#b5b9a4',.38);
  for(const side of [-1,1])for(let i=0;i<4;i++)line([p(-7+i*1.5,side*(1.6+(i%2)*.6),5.5),p(-6.1+i*1.5,side*(2.3+(i%2)*.6),5.1)],'#89978e',.24);
  IA_weather(r,-3.5,0,5.5,4.4,2.4,15,5,'#d0d6c1');
}

function IA_wisp(r,po) {
  const {p,path,line,oval}=r,phase=po.u*IA_TAU,raise=po.wind?po.u:po.strike?1-po.u:0;
  if(r.mode==='glow'){
    if(po.lit>.05){IA_flame(r,.5,0,11,3.3+raise,'#c8b5f0',phase);IA_eye(r,4.2,-1.1,7,.65,'#f0e3ff');IA_eye(r,4.2,1.1,7,.65,'#f0e3ff');}return;
  }
  const q=p(0,0,7),g=IA_grad(r.c,...q,11,['#272439','#655379','#b5a4cd'],r.solid);
  path([p(3,-4,6),p(-2,-6,8),p(-6,-4,5),p(-10+Math.sin(phase),-1,1),p(-6,1.5,2.5),p(-10,5,0),p(-3,4,5),p(3,3.3,6)],g);
  oval(1.5,0,7,4.6,4.3,['#3f344f','#827196','#d1c3df']);
  path([p(3.1,-2.5,7.2),p(5.3,0,7),p(3.1,2.5,7.2),p(2.5,0,5.5)],'#292135');
  for(const side of [-1,1])line([p(-1,side*3.8,6),p(-4,side*(5.4+raise),3),p(-6+Math.sin(phase+side),side*7,1)],'#a797bf',.6);
  IA_flame(r,.5,0,11,3.3+raise,'#c8b5f0',phase);
}

function IA_sentinel(r,po) {
  const {p,path,line,oval,limb,theme}=r,raise=po.wind?po.u:po.strike?Math.max(0,1-po.u*2):0,lean=po.lean;
  if(r.mode==='glow'){
    if(po.lit>.05){IA_flame(r,0,0,23,2.1,theme.fire,po.u*IA_TAU);for(const side of [-1,1])IA_eye(r,6.1+lean,side*1.8,15.4,.7,theme.fire);IA_eye(r,-7,0,9,1.1,theme.fire);}return;
  }
  for(const side of [-1,1]){
    limb([[-2,side*3,5],[1.6+po.step*side*3,side*4.3,0]],3.6,[theme.ink,theme.cloth,theme.light]);
    const ff=2+po.step*side*3,ss=side*4.3;
    path([p(ff-2,ss-1.8,1.2),p(ff+3.8,ss-1.6,.4),p(ff+4.6,ss+.7,.2),p(ff+1.6,ss+2.1,.1),p(ff-2.4,ss+1.4,1.4)],theme.cloth,theme.ink,.65);
    line([p(ff-1,ss-1,1.8),p(ff+2.7,ss-.8,1.1)],theme.light,.42);
  }
  path([p(-4,-6,10),p(-9,-6,4),p(-11,-2,1),p(-7.4,0,2),p(-10,3.5,1),p(-7,6.7,4),p(-3.2,6,10)],'#3a303b');
  const cuirass=p(-1+lean,0,10);
  path([p(-6+lean,-4.7,12.5),p(-2+lean,-7.8,13),p(3.8+lean,-6.7,11),p(6.2+lean,-2.6,7.8),p(4.7+lean,3.9,7.4),p(.2+lean,7.4,10),p(-5.2+lean,5.5,12.5)],IA_grad(r.c,...cuirass,10,[theme.deep,theme.cloth,theme.light],r.solid,.65));
  path([p(-4.5+lean,-4.8,13),p(-.4+lean,-6.5,13.3),p(4.5+lean,-2.9,9),p(1.1+lean,-.2,10.4),p(-3.7+lean,-1.4,13.3)],'#82908e',theme.deep,.3);
  line([p(-4+lean,1.5,13.6),p(1.1+lean,1.3,10.5),p(4.6+lean,4,8)],'#b0b8aa',.45);
  for(const side of [-1,1]){
    const ss=side*5.9,plate=p(.1+lean,ss,13);
    path([p(-2.6+lean,ss-2.4,13.6),p(.7+lean,ss-3.1,14.4),p(4+lean,ss-1,12),p(3.5+lean,ss+2.2,11.3),p(-.9+lean,ss+2.9,13)],IA_grad(r.c,...plate,5,[theme.deep,'#7b8384','#b7bab0'],r.solid,.8));
    line([p(-1.6+lean,ss-1.5,14),p(.5+lean,ss-1.8,14.7),p(2.4+lean,ss-.5,13)],theme.light,.4);
  }
  line([p(-4.8+lean,-4.7,14),p(-1+lean,-5.4,16),p(3+lean,-3.8,14.8)],'#d1c9b4',.5);
  const hand=[5+lean,7+raise*3,10+raise*12],head=[8+lean+(po.strike?po.u*12:0),9+raise*5,9+raise*19];
  limb([[0+lean,5.3,12],[2+lean,8.8,11+raise*6],hand],2.9,[theme.deep,theme.cloth,theme.light]);
  limb([[hand[0]-2,hand[1]-1,hand[2]-4],head],1.25,['#382c29','#9c7951','#d8b97d']);
  oval(...head,4.2,5.5,['#222832','#626c73','#bdc4b8']);
  line([p(head[0]-2,head[1],head[2]+3),p(head[0]+2,head[1],head[2]+3)],'#e0d4ac',.6);
  // Tall, convex shield has a rim, a visible spine and wax rivets; its front is unmistakable.
  const sf=9+lean-(po.wind?po.u*3:0),ss=-4.8+(po.strike?2.2:0),q=p(sf,ss,11);
  path([p(sf,ss-6.7,14),p(sf+3.1,ss-3.7,17),p(sf+4.4,ss+2,15),p(sf+2.2,ss+6.4,10),p(sf-2.1,ss+5.5,6),p(sf-3.6,ss-1.8,7)],IA_grad(r.c,...q,10,['#2e3940','#79868a','#c3c8b9'],r.solid,.8),theme.metal,.95);
  line([p(sf+.2,ss-6,14),p(sf+1.4,ss,13),p(sf-.6,ss+5.5,7.5)],'#e2d4b1',.7);
  for(const side of [-1,1])line([p(sf+.3,ss+side*2.9,13.5),p(sf+2.3,ss+side*1.8,14),p(sf+1.4,ss,13)],'#998f7a',.35);
  IA_weather(r,sf,ss,12.8,2.5,4,13,2.2,'#e6d9b4');
  const helm=p(2+lean,0,16);
  path([p(-2.7+lean,-2.8,17.3),p(.4+lean,-4.7,18.5),p(4.7+lean,-3.8,17.1),p(7.4+lean,-1.4,14.8),p(6.5+lean,2.8,15),p(2.2+lean,4.7,18),p(-1.9+lean,2.4,18.5)],IA_grad(r.c,...helm,7,[theme.deep,'#7d8587','#d0d2bc'],r.solid,.9));
  line([p(-.4+lean,-3.6,18.3),p(2+lean,-1,19),p(5.7+lean,0,16.9)],'#e5dfc5',.5);
  path([p(5.2+lean,-2.8,16.2),p(7.7+lean,0,15.6),p(5.3+lean,2.8,16.2),p(4.5+lean,0,14.1)],'#1d222b');
  IA_flame(r,0,0,23,2.1,theme.fire,po.u*IA_TAU);
  IA_weather(r,-2+lean,0,12.2,4,4.8,21,1.3,'#dad4bd');
}

function IA_cantor(r,po) {
  const {p,path,line,oval,limb,theme}=r,raise=po.wind||po.action==='call'?po.u:po.strike?1-po.u:0,lean=po.lean;
  if(r.mode==='glow'){if(po.lit>.05){for(const side of [-1,1])IA_eye(r,4.5+lean,side*1.5,15.7,.5,theme.fire);IA_flame(r,7,-7,25,1.35,theme.fire,po.u*IA_TAU);}return;}
  path([p(-1+lean,-5,11),p(-5,-7.3,4),p(-10+po.step,-5.6,0),p(-7.2,-1.8,1.5),p(-10,-.1,0),p(-6.7,3.2,1.4),p(-8.8-po.step,6.3,0),p(-3,7.8,4),p(1+lean,5.3,11)],'#3c304c');
  const q=p(-1+lean,0,10);oval(-1+lean,0,10,5.8,6.1,[theme.deep,theme.cloth,theme.light]);
  for(const side of [-1,1])path([p(.4+lean,side*2,14),p(-2,side*3.2,8),p(-6,side*4.5,2),p(-3.8,side*1.7,3),p(1.8+lean,side*.7,13)],'#b5a58d',theme.metal,.42);
  const staffHand=[4+lean,-6.4,10],bookHand=[5.2+lean,6.2,8+raise*7];
  limb([[0+lean,-4.9,12],staffHand],2,[theme.deep,theme.cloth,theme.light]);
  limb([[1+lean,4.5,12],[3+lean,7.8,10+raise*4],bookHand],2.1,[theme.deep,theme.cloth,theme.light]);
  limb([[6,-7,0],[7,-7,24],[9.7,-7,28],[12,-7,25.5]],.9,['#4b3a34',theme.metal,theme.shine],.6);
  for(let i=0;i<3;i++){const bell=p(8.2+i*2,-7,22.7-i*.8);path([[bell[0]-1.1,bell[1]-1],[bell[0]+1.1,bell[1]-1],[bell[0]+1.7,bell[1]+1.6],[bell[0]-1.7,bell[1]+1.6]],theme.metal,theme.shine,.4);}
  const b=bookHand;path([p(b[0]-2,b[1]-2.6,b[2]+.5),p(b[0]+3.6,b[1]-1.5,b[2]+1.7),p(b[0]+3.3,b[1]+3,b[2]+.6),p(b[0]-2,b[1]+2.5,b[2])],'#c8bda0',theme.metal,.65);
  line([p(b[0]+.4,b[1]-1.6,b[2]+1.3),p(b[0]+.3,b[1]+2.2,b[2]+.7)],'#705d64',.4);
  oval(.7+lean,0,16.2,4.2,4.4,[theme.deep,'#87758c','#c0aec6']);
  path([p(-2.4+lean,-3.4,18),p(1.4+lean,-4,20),p(5+lean,0,16.5),p(2+lean,3.9,15.5),p(-2.4+lean,2.7,15.4)],'#74637e',theme.light,.55);
  path([p(3.7+lean,-2.1,16.5),p(5.5+lean,0,15.5),p(3.6+lean,2.2,16.5),p(2.8+lean,0,14)],'#252033');
  IA_flame(r,7,-7,25,1.35,theme.fire,po.u*IA_TAU);
  for(const side of [-1,1])for(let i=0;i<4;i++)line([p(-3.8+i*.65,side*(3.7-i*.3),5.2+i*.65),p(-4.6+i*.65,side*(3.5-i*.3),4.2+i*.65)],'#6d5b76',.28);
  IA_weather(r,-3,0,7.6,3.5,4,18,3.3,'#cdbbc8');
}

function IA_warden(r,po,variant,secondPhase) {
  const {p,path,line,oval,limb,theme}=r,lean=po.lean,spread=secondPhase?1.1:1;
  const ritual=po.action==='snuff'||po.action==='call',charge=po.wind?po.u:po.strike?1-po.u:ritual?Math.sin(po.u*Math.PI)*.75:0;
  if(r.mode==='glow'){
    if(po.lit>.05){for(const side of [-1,1])IA_eye(r,8+lean,side*2.8,21,1,theme.fire);IA_flame(r,1,0,30,3,theme.fire,po.u*IA_TAU);if(secondPhase)for(let i=0;i<4;i++)line([p(-8+i*4,-5+Math.sin(i),10),p(-6+i*4,-2,14),p(-8+i*4,3,6)],theme.fire,1.05);}return;
  }
  for(const side of [-1,1])limb([[-1,side*5.5,4],[2+po.step*side*3.8,side*6.6,0]],4.4,[theme.ink,theme.deep,theme.cloth]);
  // Broad wax mantle, poured over a heavy human shape, never a circular blob.
  const hem=[];for(let i=0;i<18;i++){const a=i/18*IA_TAU;hem.push(p(-3+lean+Math.cos(a)*(14.7+(i%3===0?1.5:0))*spread,Math.sin(a)*16.2*spread,2+(i%2)*1.2));}
  const q=p(-2+lean,0,8);path(hem,IA_grad(r.c,...q,19,[theme.deep,theme.cloth,theme.light],r.solid),theme.ink,1);
  path([p(-11+lean,-7*spread,13),p(-4+lean,-12*spread,17),p(4+lean,-10.8*spread,15),p(10+lean,-6*spread,10),p(9+lean,3*spread,9),p(3+lean,11*spread,13),p(-5+lean,12*spread,16),p(-12+lean,5*spread,13)],IA_grad(r.c,...q,17,[theme.deep,theme.cloth,theme.light],r.solid),theme.ink,.7);
  for(let i=0;i<9;i++){
    const a=.55+i*.68,ff=-2+Math.cos(a)*5,ss=Math.sin(a)*6;
    line([p(ff+lean,ss,14),p(-1.3+Math.cos(a+.1)*10.5*spread+lean,Math.sin(a+.08)*11*spread,7),p(-2+Math.cos(a)*14.5*spread+lean,Math.sin(a)*15*spread,2)],i%2?theme.deep:theme.light,i%2?.9:.45);
    if(i%2===0)line([p(ff+lean-.5,ss,13.8),p(-2+Math.cos(a)*10*spread+lean,Math.sin(a)*11*spread,6.7)],theme.cloth,.8);
  }
  const hand=[7+lean,-10,15+charge*8],poleAngle=po.strike?-1.2+po.u*2.6:po.wind?-1.35*po.u:-.3;
  const poleTip=[hand[0]+Math.cos(poleAngle)*34,hand[1]+Math.sin(poleAngle)*34,hand[2]+(po.wind?charge*4:0)];
  limb([[0+lean,-10.5,14],hand],4.2,[theme.deep,theme.cloth,theme.light]);
  limb([[hand[0]-6,hand[1],hand[2]-2],poleTip],1.6,['#3c2a2a',theme.metal,theme.shine],.8);
  oval(...poleTip,4.5,4.9,[theme.ink,theme.metal,theme.shine]);
  oval(poleTip[0]+.6,poleTip[1],poleTip[2]-.2,2.5,2.6,[theme.ink,theme.ink,theme.deep],0,theme.shine,.4);
  const other=[6+lean,10,12+(ritual?charge*6:0)];limb([[0+lean,10.4,14],other],4.2,[theme.deep,theme.cloth,theme.light]);
  for(let i=0;i<3;i++)line([p(...other),p(other[0]+4+i*.5,other[1]+(i-1)*1.2,other[2]-1)],theme.light,.9);
  // A tall cast face, recessed behind an ornate helm and a candle crown.
  oval(4.2+lean,0,21,7.6,6.4,[theme.deep,theme.cloth,theme.light]);
  path([p(7+lean,-4,21),p(10.1+lean,-2.2,20),p(11+lean,0,18.5),p(9.1+lean,3,20),p(6.8+lean,4,21),p(5+lean,0,20.5)],theme.ink,theme.metal,.55);
  for(const side of [-1,1])line([p(7.5+lean,side*1.1,22),p(8.5+lean,side*3.4,20.8)],theme.shine,.65);
  for(let i=0;i<5;i++){
    const a=(i/4-.5)*Math.PI,ff=1+Math.cos(a)*4.8,ss=Math.sin(a)*6;
    limb([[ff+lean,ss,24],[ff+lean-.6,ss,28+(i%2?0:2)]],1.5,[theme.metal,theme.cloth,theme.light]);
  }
  IA_flame(r,1,0,30,3,theme.fire,po.u*IA_TAU);
  for(let i=0;i<7;i++){
    const ff=-9+i*2.3,ss=Math.sin(i*1.7)*8,z=12+Math.cos(i)*1.6;
    line([p(ff+lean,ss,z),p(ff+.5+lean,ss+.7,z-.8),p(ff+lean,ss+1.3,z-2.8)],theme.deep,.46);
    line([p(ff+.6+lean,ss,z+.1),p(ff+1+lean,ss+.7,z-.7)],theme.light,.28);
  }
  IA_weather(r,-3+lean,0,12.3,10,10,58,4.7,theme.light);
  if(variant==='drowned')for(const side of [-1,1]){
    const bell=p(-6,side*11,12);path([[bell[0]-2,bell[1]-1.5],[bell[0]+2,bell[1]-1.5],[bell[0]+3.5,bell[1]+3],[bell[0]-3.5,bell[1]+3]],theme.metal,theme.shine,.5);
  }
  if(variant==='cinder')for(const side of [-1,1])for(let i=0;i<3;i++)line([p(-4+i*3,side*9,12),p(-5+i*3,side*12,6)],theme.fire,.85);
  if(secondPhase)for(let i=0;i<4;i++)line([p(-8+i*4,-5+Math.sin(i),10),p(-6+i*4,-2,14),p(-8+i*4,3,6)],theme.fire,1.05);
}

function IA_bounds(kind) {
  return kind==='warden'?{w:136,h:144,ax:68,ay:88}:kind==='sentinel'?{w:80,h:96,ax:40,ay:62}:kind==='cantor'?{w:72,h:96,ax:36,ay:64}:kind==='husk'?{w:80,h:80,ax:40,ay:46}:kind==='wisp'?{w:56,h:72,ax:28,ay:47}:{w:56,h:56,ax:28,ay:30};
}
function IA_identity(name) {
  const prefix=name.slice(0,name.indexOf('.'));
  if(prefix.startsWith('warden'))return {kind:'warden',variant:prefix.includes('drowned')?'drowned':prefix.includes('cinder')?'cinder':'tallow',secondPhase:prefix.endsWith('2')};
  return {kind:prefix,variant:prefix,secondPhase:false};
}
function IA_paintActor(c,name,frame,angle,options,info) {
  const identity=IA_identity(name),po=IA_pose(name,frame,options,info),look=identity.kind==='lamp'?IA_equipmentLook(options.equipment):null;
  const originalTheme=IA_THEMES[identity.variant]||IA_THEMES.lamp;
  const theme=look?{...originalTheme,deep:look.cloth[0],cloth:look.cloth[1],light:look.cloth[2],metal:look.metal}:originalTheme;
  const layer=options.flash?'flash':options.layer||'base';
  c.save();c.lineCap='round';c.lineJoin='round';
  if(po.dead){c.globalAlpha*=layer==='glow'?po.lit:Math.max(.28,1-po.u*.7);c.scale(1+po.u*.24,1-po.u*.12);}
  const rig=IA_rig(c,angle,theme,layer,po);
  if(identity.kind==='lamp')IA_lamp(rig,po,look);
  else if(identity.kind==='husk')IA_husk(rig,po);
  else if(identity.kind==='skitter')IA_skitter(rig,po);
  else if(identity.kind==='wisp')IA_wisp(rig,po);
  else if(identity.kind==='sentinel')IA_sentinel(rig,po);
  else if(identity.kind==='cantor')IA_cantor(rig,po);
  else IA_warden(rig,po,identity.variant,identity.secondPhase);
  c.restore();
}
function IA_surface(name,frame,angle,options,info) {
  const identity=IA_identity(name),po=IA_pose(name,frame,options,info),dir=((Math.round(angle/IA_TAU*32)%32)+32)%32;
  const layer=options.flash?'flash':options.layer||'base',look=identity.kind==='lamp'?IA_equipmentLook(options.equipment)?.id||'traveler':'',key=name+'|'+po.u+'|'+dir+'|'+layer+'|'+look;
  if(IA_CACHE.has(key)){
    const hit=IA_CACHE.get(key);IA_CACHE.delete(key);
    if(rasterUsable(hit.canvas)){IA_CACHE.set(key,hit);return hit;}
    IA_cacheBytes-=hit.bytes;releaseRaster(hit.canvas);
  }
  const bounds=IA_bounds(identity.kind),w=bounds.w*IA_RASTER_SCALE,h=bounds.h*IA_RASTER_SCALE;
  const bytes=w*h*4;
  while(IA_CACHE.size&&(IA_CACHE.size>=IA_CACHE_COUNT||IA_cacheBytes+bytes>IA_CACHE_LIMIT)){
    const first=IA_CACHE.keys().next().value,old=IA_CACHE.get(first);
    IA_cacheBytes-=old.bytes;IA_CACHE.delete(first);releaseRaster(old.canvas);
  }
  const canvas=createRaster(w,h);
  if(!canvas)return null;
  const c=canvas.getContext('2d');if(!c)return null;
  c.scale(IA_RASTER_SCALE,IA_RASTER_SCALE);c.translate(bounds.ax,bounds.ay);
  IA_paintActor(c,name,frame,dir/32*IA_TAU,{...options,progress:po.u,time:undefined},info);
  const result={canvas,bounds,bytes};
  IA_CACHE.set(key,result);IA_cacheBytes+=result.bytes;return result;
}

/** Same anchor/unit/layer API as drawSprite; all anatomy is freshly drawn with curves. */
function drawIllustratedActor(ctx,name,frame=0,x=0,y=0,options={}) {
  const info=typeof name==='string'?SPR_info(name):null;
  if(!ctx||!info||![frame,x,y].every(Number.isFinite))return false;
  const unit=options.unit??options.scale??1,angle=options.angle??(Number.isFinite(options.dir)?options.dir*Math.PI/4:0);
  if(!Number.isFinite(unit)||unit<=0||!Number.isFinite(angle))return false;
  const alpha=options.alpha===undefined?1:IA_CLAMP(Number.isFinite(options.alpha)?options.alpha:1,0,1);
  ctx.save();ctx.globalAlpha*=alpha;ctx.imageSmoothingEnabled=true;if('imageSmoothingQuality' in ctx)ctx.imageSmoothingQuality='low';
  try {
  ctx.translate(x,y);if(Number.isFinite(options.rotate)&&options.rotate)ctx.rotate(options.rotate);ctx.scale(options.flip?-unit:unit,unit);
  const surface=options.cache===false?null:IA_surface(name,frame,angle,options,info);
  if(!surface||!drawRaster(ctx,surface.canvas,-surface.bounds.ax,-surface.bounds.ay,surface.bounds.w,surface.bounds.h))IA_paintActor(ctx,name,frame,angle,options,info);
  } finally { ctx.restore(); } return true;
}

function illustratedActorCacheStats(){return {entries:IA_CACHE.size,bytes:IA_cacheBytes,limit:IA_CACHE_LIMIT};}
function clearIllustratedActorCache(){for(const art of IA_CACHE.values())releaseRaster(art.canvas);IA_CACHE.clear();IA_cacheBytes=0;}
