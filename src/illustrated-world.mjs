// Smooth material illustration for the existing 32-unit world. Geometry remains the game's.
// The artwork is authored with curves and gradients at four physical pixels per world unit;
// no low-resolution pixel raster is enlarged or blurred.
const ILLUSTRATED_WORLD_SCALE = 4;
const IW_TILE = 32, IW_TAU = Math.PI * 2, IW_LIMIT = 192;
const IW_CACHE = new Map();
const IW_PALETTES = {
  reliquary: { stone:'#665b50', top:'#827568', edge:'#b3a48c', shade:'#3b3334', joint:'#211c24', metal:'#a68a5d', metalHi:'#ddc89a', wax:'#e8d8ad' },
  ossuary: { stone:'#364e58', top:'#57717a', edge:'#8eaea9', shade:'#1c303d', joint:'#0f1e28', metal:'#617e80', metalHi:'#b6d1c9', wax:'#d4d4b6' },
  foundry: { stone:'#3c3738', top:'#61514b', edge:'#9d7b60', shade:'#24242a', joint:'#12161d', metal:'#a36542', metalHi:'#d6a56f', wax:'#c4a87e' },
  camp: { stone:'#615850', top:'#8b7c67', edge:'#bbaa87', shade:'#38323a', joint:'#231c27', metal:'#a58b59', metalHi:'#ead7a4', wax:'#e9dab6' },
};
const IW_FINITE = values => values.every(Number.isFinite);
const IW_CLAMP = (n,a,b) => Math.max(a,Math.min(b,n));
function IW_theme(value) {
  const id=typeof value==='object' ? value?.id||value?.theme : value;
  return ['sanctuary','hearth','last-hearth'].includes(id) ? 'camp' : Object.hasOwn(IW_PALETTES,id) ? id : 'reliquary';
}
function IW_noise(x,y,s=0) { const n=Math.sin(x*91.73+y*157.13+s*47.61)*43758.5453;return n-Math.floor(n); }
function IW_mix(a,b,t){
  const channel=(hex,at)=>Number.parseInt(hex.slice(at,at+2),16);
  return 'rgb('+[1,3,5].map(at=>Math.round(channel(a,at)*(1-t)+channel(b,at)*t)).join(',')+')';
}
function IW_gradient(c,x0,y0,x1,y1,stops) {
  if(!c.createLinearGradient)return stops[Math.floor(stops.length/2)][1];
  const g=c.createLinearGradient(x0,y0,x1,y1);
  for(const [at,color]of stops)g.addColorStop(at,color);
  return g;
}
function IW_radial(c,x,y,r,stops) {
  if(!c.createRadialGradient)return stops[0][1];
  const g=c.createRadialGradient(x,y,0,x,y,r);
  for(const [at,color]of stops)g.addColorStop(at,color);
  return g;
}
function IW_outline(c,points,fill,edge,width=.65) {
  c.beginPath();c.moveTo(points[0][0],points[0][1]);
  for(let i=1;i<points.length;i++)c.lineTo(points[i][0],points[i][1]);
  c.closePath();c.fillStyle=fill;c.fill();
  if(edge){c.strokeStyle=edge;c.lineWidth=width;c.stroke();}
}
function IW_round(c,x,y,w,h,r,fill,edge,width=.65) {
  const q=Math.min(r,w/2,h/2);
  c.beginPath();c.moveTo(x+q,y);c.lineTo(x+w-q,y);c.quadraticCurveTo(x+w,y,x+w,y+q);
  c.lineTo(x+w,y+h-q);c.quadraticCurveTo(x+w,y+h,x+w-q,y+h);c.lineTo(x+q,y+h);
  c.quadraticCurveTo(x,y+h,x,y+h-q);c.lineTo(x,y+q);c.quadraticCurveTo(x,y,x+q,y);c.closePath();
  c.fillStyle=fill;c.fill();if(edge){c.strokeStyle=edge;c.lineWidth=width;c.stroke();}
}
function IW_ellipse(c,x,y,rx,ry,color) { c.fillStyle=color;c.beginPath();c.ellipse(x,y,rx,ry,0,0,IW_TAU);c.fill(); }
function IW_stone(c,x,y,w,h,p,seed,wall=false) {
  const skew=(IW_noise(seed,7)-.5)*1.4,bow=(IW_noise(seed,11)-.5)*.65,r=wall?.8:1.25;
  const value=IW_noise(seed,19),tone=value>.5?p.edge:p.shade,strength=Math.abs(value-.5);
  c.beginPath();c.moveTo(x+r,y+.2);c.quadraticCurveTo(x+w*.52,y+bow,x+w-r,y+skew*.3);
  c.quadraticCurveTo(x+w,y-.1,x+w-.15,y+r);c.quadraticCurveTo(x+w-.1+bow,y+h*.5,x+w-.35,y+h-r);
  c.quadraticCurveTo(x+w-.5,y+h,x+w-r,y+h-.15);
  if(!wall&&w>15&&value>.62){c.lineTo(x+w*.68,y+h-.1);c.lineTo(x+w*.64,y+h-.44);}
  c.lineTo(x+r,y+h+.1);
  c.quadraticCurveTo(x,y+h,x+.1,y+h-r);c.quadraticCurveTo(x+.05-bow,y+h*.5,x+.25,y+r);
  c.quadraticCurveTo(x+.15,y+.3,x+r,y+.2);c.closePath();
  c.fillStyle=IW_gradient(c,x,y,x+w,y+h,[[0,IW_mix(p.top,tone,strength*.15)],[.42,IW_mix(p.stone,tone,strength*.23)],[1,p.shade]]);c.fill();
  c.strokeStyle=wall?p.joint:p.shade;c.lineWidth=wall?.65:.48;c.stroke();
  // Separate reflected upper bevel and shaded lower edge; the texture stays quiet.
  c.beginPath();c.moveTo(x+r+.2,y+.8);c.quadraticCurveTo(x+w*.5,y+.35,x+w-r-.2,y+.65);
  const reflected=.28+IW_noise(seed,13)*.23;
  c.strokeStyle=p.edge;c.lineWidth=.45;c.globalAlpha*=reflected;c.stroke();c.globalAlpha/=reflected;
  c.beginPath();c.moveTo(x+.8,y+h-1);c.quadraticCurveTo(x+w*.58,y+h-.1,x+w-1,y+h-1.15);
  c.strokeStyle=p.joint;c.lineWidth=.6;c.globalAlpha*=.3;c.stroke();c.globalAlpha/=.3;
  if(w>11&&h>9&&IW_noise(seed,3)>.45){
    const xx=x+w*(.28+.35*IW_noise(seed,4)),yy=y+h*(.2+.2*IW_noise(seed,5));
    c.beginPath();c.moveTo(xx,yy);c.bezierCurveTo(xx-2,yy+2,xx+2.2,yy+4,xx+.6,Math.min(y+h-2,yy+6));
    c.strokeStyle=p.joint;c.lineWidth=.45;c.globalAlpha*=.45;c.stroke();c.globalAlpha/=.45;
  }
}
function IW_ironFloor(c,p,variant) {
  c.fillStyle=p.joint;c.fillRect(0,0,32,32);
  IW_round(c,.65,.65,30.7,30.7,1.1,IW_gradient(c,0,0,32,32,[[0,p.top],[.22,p.stone],[1,p.shade]]),p.joint,.85);
  // Cast panels, bolt heads and inset grates are walkable material, not holes.
  c.save();c.globalAlpha*=.4;
  for(const [x,y]of [[3,3],[29,3],[3,29],[29,29]]){
    IW_ellipse(c,x+.35,y+.5,.95,.85,p.joint);IW_ellipse(c,x,y,.75,.65,p.metal);
    c.beginPath();c.moveTo(x-.3,y-.15);c.lineTo(x+.3,y-.15);c.strokeStyle=p.metalHi;c.lineWidth=.3;c.stroke();
  }
  c.restore();
  if(variant%8===0){
    IW_round(c,7,5,18,22,.8,'#171e27','#66564a',.55);
    for(let i=0;i<7;i++){const y=7+i*2.8;c.beginPath();c.moveTo(8,y);c.lineTo(24,y);c.strokeStyle=i%2?'#343c42':'#514e47';c.lineWidth=.7;c.stroke();}
  }else{
    c.save();c.globalAlpha*=.12;c.strokeStyle=p.metal;c.lineWidth=.35;
    for(let i=0;i<3;i++){c.beginPath();c.moveTo(8+i*7,5);c.bezierCurveTo(6+i*7,12,11+i*7,20,8+i*7,27);c.stroke();}c.restore();
  }
  if(variant%4===0){c.save();c.globalAlpha*=.09;IW_ellipse(c,24,7,4.5,2.8,'#a2653f');IW_ellipse(c,7,25,5,2,'#0b1118');c.restore();}
}
function IW_burialFloor(c,p,variant) {
  c.fillStyle=p.joint;c.fillRect(0,0,32,32);
  // Long ledger stones read as a burial place even without a colour difference.
  const split=variant%2?14:18;
  IW_stone(c,.5,.5,split-1,31,p,variant+17);
  IW_stone(c,split+.2,.5,31.3-split,31,p,variant+39);
  if(variant%3===1){
    c.save();c.globalAlpha*=.22;c.strokeStyle=p.edge;c.lineWidth=.4;
    const x=split*.5;
    for(let row=0;row<3;row++){c.beginPath();c.moveTo(x-2.2,9+row*3);c.lineTo(x+2.2-(row%2),9+row*3);c.stroke();}
    c.restore();
  }
  c.save();c.globalAlpha*=.2;
  c.fillStyle='#345e63';c.beginPath();c.moveTo(0,23);c.bezierCurveTo(9,20,14,28,24,25);c.quadraticCurveTo(29,23,32,26);c.lineTo(32,32);c.lineTo(0,32);c.closePath();c.fill();
  c.strokeStyle='#a1c2b8';c.lineWidth=.35;c.beginPath();c.moveTo(3,26);c.quadraticCurveTo(10,23,17,26);c.stroke();c.restore();
}
function IW_floor(c,p,variant,theme) {
  if(theme==='foundry'){IW_ironFloor(c,p,variant);return;}
  if(theme==='ossuary'){IW_burialFloor(c,p,variant);return;}
  c.fillStyle=p.joint;c.fillRect(0,0,32,32);
  const cut=variant%5;
  if(cut===0)IW_stone(c,.35,.35,31.3,31.3,p,variant);
  else if(cut===1){const y=13+(variant%3);IW_stone(c,.4,.4,31.2,y-.9,p,variant);IW_stone(c,.4,y+.25,31.2,31.3-y,p,variant+31);}
  else if(cut===2){const x=13+(variant%4);IW_stone(c,.4,.4,x-.8,31.2,p,variant);IW_stone(c,x+.25,.4,31.3-x,31.2,p,variant+53);}
  else {
    const split=12+variant%6;
    IW_stone(c,.4,.4,31.2,split-.8,p,variant);
    IW_stone(c,.4,split+.3,12.6,31.3-split,p,variant+7);
    IW_stone(c,13.7,split+.3,17.9,31.3-split,p,variant+23);
  }
  c.save();c.globalAlpha*=.06;
  for(let i=0;i<6;i++)IW_ellipse(c,3+IW_noise(variant,i,5)*26,3+IW_noise(i,variant,9)*26,.23+IW_noise(i,9)*.42,.16,p.edge);
  c.restore();
  if(theme==='ossuary'&&variant%7===0){
    c.save();c.globalAlpha*=.16;c.fillStyle='#52808a';c.beginPath();c.ellipse(19,22,11,4,-.15,0,IW_TAU);c.fill();
    c.strokeStyle='#adcecb';c.lineWidth=.35;c.beginPath();c.moveTo(10,21);c.quadraticCurveTo(18,18.5,26,21);c.stroke();c.restore();
  }
  if(theme==='foundry'&&variant%11===0){
    c.save();c.globalAlpha*=.22;c.strokeStyle=p.metal;c.lineWidth=.5;
    for(let i=0;i<3;i++){c.beginPath();c.moveTo(4+i*2,25);c.bezierCurveTo(10+i,19,17+i,28,25+i,22);c.stroke();}
    c.restore();
  }
}
function IW_wall(c,p,variant,south,cracked=false,theme='reliquary') {
  c.fillStyle=p.joint;c.fillRect(0,0,32,32);
  for(let row=0;row<3;row++){
    const y=row*10.5+.4,offset=row%2?-10:0;
    for(let col=0;col<3;col++){
      const x=offset+col*20.6+.35,left=Math.max(.3,x),right=Math.min(31.7,x+19.9);
      if(right-left>1)IW_stone(c,left,y,right-left,9.85,p,variant+row*5+col,true);
    }
  }
  if(south){
    IW_round(c,.2,15.2,31.6,5.4,.75,IW_gradient(c,0,15,0,21,[[0,p.edge],[.18,p.top],[1,p.shade]]),p.joint,.55);
    c.save();c.globalAlpha*=.35;IW_stone(c,.5,22,12,9.6,p,variant+11,true);IW_stone(c,13.1,22,18.4,9.6,p,variant+13,true);c.restore();
    c.strokeStyle=p.edge;c.lineWidth=.45;c.globalAlpha*=.4;c.beginPath();c.moveTo(.8,15.8);c.lineTo(31.2,15.8);c.stroke();c.globalAlpha/=.4;
  }
  if(theme==='ossuary'&&variant%5===0){
    // Occasional recessed burial niches live wholly in the existing solid masonry.
    IW_round(c,4,4,24,19,3,'#12212c',p.shade,.8);
    IW_round(c,7,6,18,14,4,IW_gradient(c,0,6,0,20,[[0,'#304652'],[1,'#172732']]),p.metal,.6);
    IW_ellipse(c,16,11.5,3,2.8,p.wax);IW_ellipse(c,14.9,11.1,.65,.6,p.joint);IW_ellipse(c,17.1,11.1,.65,.6,p.joint);
    c.beginPath();c.moveTo(11,16.5);c.lineTo(21,16.5);c.moveTo(12,18.2);c.lineTo(20,18.2);c.strokeStyle='#a9b8a5';c.lineWidth=.85;c.stroke();
  }else if(theme==='foundry'){
    IW_round(c,1,1,30,29,1.2,IW_gradient(c,0,0,32,32,[[0,p.top],[.45,'#373c42'],[1,p.shade]]),p.joint,.9);
    for(const x of [5,27])for(const y of [5,25])IW_ellipse(c,x,y,1,1,p.metal);
    c.beginPath();c.moveTo(11,2);c.lineTo(11,29);c.moveTo(20,2);c.lineTo(20,29);c.strokeStyle='#1b242e';c.lineWidth=1.2;c.stroke();
    c.beginPath();c.moveTo(12,3);c.lineTo(12,28);c.moveTo(21,3);c.lineTo(21,28);c.strokeStyle='#88745c';c.lineWidth=.55;c.stroke();
    if(south){IW_round(c,0,17,32,6,.8,p.shade,p.metal,.7);}
  }
  if(cracked){
    c.lineCap='round';c.lineJoin='round';c.strokeStyle='#100e19';c.lineWidth=1.65;
    c.beginPath();c.moveTo(7,-1);c.bezierCurveTo(9,4,16,7,13,13);c.lineTo(10,19);c.bezierCurveTo(8,25,18,26,19,33);
    c.moveTo(13,13);c.bezierCurveTo(19,14,22,7,29,9);c.moveTo(10,19);c.lineTo(1,25);c.stroke();
    c.strokeStyle=p.metalHi;c.lineWidth=.4;c.globalAlpha*=.32;c.beginPath();c.moveTo(8,1);c.quadraticCurveTo(11,8,14,10);c.moveTo(11,20);c.quadraticCurveTo(10,24,17,28);c.stroke();c.globalAlpha/=.32;
  }
}
function IW_pillar(c,p,variant,theme) {
  IW_floor(c,p,variant,theme);
  IW_ellipse(c,18,28,14,4,'rgba(0,0,0,.44)');
  IW_outline(c,[[4,24],[26,24],[29,28],[25,31],[5,31],[2,28]],IW_gradient(c,2,25,29,31,[[0,p.top],[.55,p.stone],[1,p.shade]]),p.joint);
  IW_round(c,8,6,16,21,2,IW_gradient(c,8,0,24,0,[[0,p.shade],[.23,p.top],[.4,p.stone],[1,p.shade]]),p.joint,.85);
  c.strokeStyle=p.edge;c.lineWidth=.45;c.globalAlpha*=.5;c.beginPath();c.moveTo(10.2,9);c.quadraticCurveTo(9.2,18,10.1,25);c.stroke();c.globalAlpha/=.5;
  for(const x of [14,19]){c.strokeStyle=p.joint;c.lineWidth=.55;c.beginPath();c.moveTo(x,9);c.lineTo(x-.6,25);c.stroke();}
  IW_outline(c,[[5,2],[27,2],[30,5],[27,9],[5,9],[2,5]],IW_gradient(c,0,2,0,9,[[0,p.edge],[.3,p.top],[1,p.shade]]),p.joint,.75);
  c.strokeStyle=p.edge;c.lineWidth=.45;c.beginPath();c.moveTo(5,3);c.lineTo(26,3);c.stroke();
  if(theme==='foundry'){
    for(const y of [9,23]){IW_round(c,6,y,20,4,.6,p.shade,p.metal,.65);for(const x of [9,23])IW_ellipse(c,x,y+2,.8,.8,p.metalHi);}
    c.beginPath();c.moveTo(10,14);c.lineTo(22,21);c.moveTo(22,14);c.lineTo(10,21);c.strokeStyle=p.metal;c.lineWidth=1;c.stroke();
  }else if(theme==='ossuary'){
    IW_ellipse(c,16,5,3.5,2.2,p.wax);c.beginPath();c.moveTo(12,14);c.quadraticCurveTo(16,11,20,14);c.moveTo(12,17);c.quadraticCurveTo(16,14,20,17);c.strokeStyle=p.metalHi;c.lineWidth=.6;c.stroke();
  }
}
function IW_paintTile(c,tile,p,variant,south,theme) {
  c.lineCap='round';c.lineJoin='round';
  if(tile===1)IW_floor(c,p,variant,theme);
  else if(tile===2||tile===4)IW_wall(c,p,variant,south,tile===4,theme);
  else if(tile===3)IW_pillar(c,p,variant,theme);
  else {c.fillStyle=IW_gradient(c,0,0,32,32,[[0,'#0c0a13'],[1,'#07060c']]);c.fillRect(0,0,32,32);}
}
function IW_surface(w,h) {
  return createRaster(w,h);
}
/** All art surfaces are high-resolution originals, with a bounded shared material cache. */
function illustratedWorldCacheStats(){return {tiles:IW_CACHE.size,maximum:IW_LIMIT,scale:ILLUSTRATED_WORLD_SCALE,tileBytes:IW_CACHE.size*128*128*4,ascentBytes:(IW_ASCENT_BACK?512*576*4:0)+(IW_ASCENT_FRONT?512*576*4:0)};}
function clearIllustratedWorldCache(){for(const art of IW_CACHE.values())releaseRaster(art);IW_CACHE.clear();releaseRaster(IW_ASCENT_BACK);releaseRaster(IW_ASCENT_FRONT);IW_ASCENT_BACK=null;IW_ASCENT_FRONT=null;IW_ASCENT_VERSION=-1;}

/** Paint an existing grid cell, without changing geometry, opacity, transforms or clipping. */
function drawIllustratedTile(ctx,tile,col,row,options={}) {
  if(!ctx||!IW_FINITE([tile,col,row])||!Number.isInteger(tile)||tile<0||tile>4)return false;
  const theme=IW_theme(options.theme),p=IW_PALETTES[theme];
  const material=(theme==='camp'||theme==='foundry')?0:gothicTilesVersion(),materialTile=material>0 && theme!=='camp' && theme!=='foundry' && (tile===1||tile===2);
  const variant=materialTile?((col%4+4)%4)+((row%4+4)%4)*4:Math.abs(Math.floor(Number.isFinite(options.variant)?options.variant:((col*17+row*31)%16)))%16;
  const south=options.neighbours?.south===1,key=[theme,tile,variant,south?1:0,material].join('|');
  let surface=IW_CACHE.get(key);
  if(surface&&!rasterUsable(surface)){releaseRaster(surface);IW_CACHE.delete(key);surface=null;}
  if(!surface){
    if(IW_CACHE.size>=IW_LIMIT){const first=IW_CACHE.keys().next().value;releaseRaster(IW_CACHE.get(first));IW_CACHE.delete(first);}
    surface=IW_surface(128,128);
    if(surface){const c=surface.getContext('2d');c.scale(4,4);IW_paintTile(c,tile,p,variant,south,theme);paintGothicTile(c,tile,col,row,theme);IW_CACHE.set(key,surface);}
  }
  ctx.save();ctx.imageSmoothingEnabled=true;
  try {
  if(!surface||!drawRaster(ctx,surface,col*32,row*32,32,32)){ctx.translate(col*32,row*32);IW_paintTile(ctx,tile,p,variant,south,theme);paintGothicTile(ctx,tile,col,row,theme);}
  } finally { ctx.restore(); } return true;
}

function IW_chest(c,pr) {
  const p=pr.vault?IW_PALETTES.camp:IW_PALETTES.reliquary;
  IW_ellipse(c,2,9,15,5,'rgba(0,0,0,.36)');
  IW_round(c,-13,-5,26,15,1.8,IW_gradient(c,-12,-5,12,10,[[0,'#82613f'],[.48,'#5f402c'],[1,'#30232a']]),'#17131d',.85);
  c.strokeStyle='#2c2025';c.lineWidth=.65;
  for(const x of [-5,4]){c.beginPath();c.moveTo(x,-3);c.bezierCurveTo(x-1,0,x+.8,3,x,8);c.stroke();}
  c.strokeStyle='rgba(209,164,102,.22)';c.lineWidth=.38;
  for(let i=0;i<4;i++){c.beginPath();c.moveTo(-10,-2+i*2.4);c.bezierCurveTo(-2,-4+i*2.4,3,1+i*2.4,10,-1+i*2.4);c.stroke();}
  if(pr.open){
    IW_round(c,-11,-6,22,5,1,'#14101b','#bd9b60',.5);
    c.beginPath();c.moveTo(-13,-8);c.bezierCurveTo(-13,-25,13,-25,13,-8);c.lineTo(10,-4);c.lineTo(-10,-4);c.closePath();
    c.fillStyle=IW_gradient(c,0,-22,0,-5,[[0,'#89643e'],[.55,'#4f3429'],[1,'#281e25']]);c.fill();c.strokeStyle=p.metal;c.lineWidth=1.2;c.stroke();
    c.beginPath();c.moveTo(-10,-9);c.bezierCurveTo(-9,-20,9,-20,10,-9);c.strokeStyle='#b99a66';c.lineWidth=.6;c.stroke();
  }else{
    c.beginPath();c.moveTo(-13,-3);c.bezierCurveTo(-13,-17,13,-17,13,-3);c.lineTo(12,1);c.lineTo(-12,1);c.closePath();
    c.fillStyle=IW_gradient(c,0,-13,0,2,[[0,'#a27b4b'],[.38,'#785335'],[1,'#4d3128']]);c.fill();c.strokeStyle='#201822';c.lineWidth=.8;c.stroke();
    c.strokeStyle='rgba(41,25,28,.7)';c.lineWidth=.55;for(const y of [-7,-3]){c.beginPath();c.moveTo(-11,y);c.quadraticCurveTo(0,y-2,11,y);c.stroke();}
  }
  for(const x of [-9,9]){
    c.strokeStyle=IW_gradient(c,x-1,0,x+1,0,[[0,p.metalHi],[.4,p.metal],[1,'#4a3d35']]);c.lineWidth=2.2;
    c.beginPath();c.moveTo(x,pr.open?-18:-9);c.quadraticCurveTo(x-1,-2,x,8);c.stroke();
    IW_ellipse(c,x-.3,5,.45,.45,p.metalHi);
  }
  c.beginPath();c.moveTo(-12,8);c.lineTo(12,8);c.strokeStyle=p.metal;c.lineWidth=1.2;c.stroke();
  if(!pr.open){IW_round(c,-3.3,-1.7,6.6,6.8,1,p.metal,'#30242a',.6);IW_ellipse(c,0,.5,.85,.95,'#392e2c');c.fillStyle='#392e2c';c.fillRect(-.4,1,.8,1.8);}
}
function IW_oil(c,pr,time) {
  const scale=pr.small?.72:1;c.scale(scale,scale);
  IW_ellipse(c,1,7,7,2.8,'rgba(0,0,0,.34)');
  c.beginPath();c.moveTo(-2.5,-9);c.lineTo(-2.5,-5.8);c.bezierCurveTo(-8,-2.3,-7.2,6.2,-3,7);c.quadraticCurveTo(0,8.2,4,6.8);c.bezierCurveTo(7,4.6,7,-1,2.6,-5.8);c.lineTo(2.6,-9);c.closePath();
  c.fillStyle=IW_gradient(c,-6,0,7,0,[[0,'#21313a'],[.23,'#688b91'],[.45,'#263e4b'],[1,'#142430']]);c.fill();c.strokeStyle='#0e1721';c.lineWidth=.7;c.stroke();
  c.save();c.clip();c.fillStyle=IW_gradient(c,0,-1,0,8,[[0,'#e1a85b'],[1,'#784a2a']]);c.beginPath();c.moveTo(-6,.5);c.quadraticCurveTo(0,-.6+Math.sin(time*.8)*.2,6,.5);c.lineTo(6,9);c.lineTo(-6,9);c.closePath();c.fill();c.restore();
  c.strokeStyle='rgba(224,237,224,.66)';c.lineWidth=.7;c.beginPath();c.moveTo(-3.9,-3.4);c.bezierCurveTo(-5.4,-1.6,-5.1,2,-4.4,3.4);c.stroke();
  IW_round(c,-3,-11,6,3,1,IW_gradient(c,-3,0,3,0,[[0,'#c3a276'],[1,'#6b4a35']]),'#32252b',.55);
  c.strokeStyle='#a98b5e';c.lineWidth=.6;c.beginPath();c.moveTo(-3,-8);c.lineTo(3,-8);c.stroke();
}
function IW_gold(c,pr) {
  IW_ellipse(c,1,5,10,3.8,'rgba(0,0,0,.33)');
  const coins=[[-4,2,4.2],[3,3,4.2],[0,-1.2,4.5],[5,-1.5,3.8],[-5,-2.5,3.8]];
  for(const [x,y,r]of coins){
    c.fillStyle=IW_gradient(c,x-r,y-2,x+r,y+2,[[0,'#edcf88'],[.4,'#bd8c41'],[1,'#76522f']]);
    c.beginPath();c.ellipse(x,y,r,2.2,0,0,IW_TAU);c.fill();c.strokeStyle='#5e402b';c.lineWidth=.45;c.stroke();
    c.strokeStyle='#f6df9b';c.lineWidth=.4;c.beginPath();c.ellipse(x-.2,y-.25,r-1,1.25,0,Math.PI,Math.PI*2);c.stroke();
    c.strokeStyle='#79542c';c.lineWidth=.35;c.beginPath();c.moveTo(x-.8,y);c.lineTo(x+.8,y);c.stroke();
  }
}
/** The same game data and positions, now with curved silhouettes and material shading. */
function drawIllustratedProp(ctx,prop,time=0) {
  if(!ctx||!prop||!IW_FINITE([prop.x,prop.y])||!['chest','oil','gold'].includes(prop.kind))return false;
  const clock=Number.isFinite(time)?time:0;
  ctx.save();ctx.translate(prop.x,prop.y);ctx.imageSmoothingEnabled=true;ctx.lineCap='round';ctx.lineJoin='round';
  if(paintGothicProp(ctx,prop)){ctx.restore();return true;}
  if(prop.kind==='chest')IW_chest(ctx,prop);else if(prop.kind==='gold')IW_gold(ctx,prop);else IW_oil(ctx,prop,clock);
  ctx.restore();return true;
}

/** Torch bases and discovery markings share the same smooth iron/brass construction. */
function drawIllustratedTorch(ctx,torch,time=0) {
  if(!ctx||!torch||!IW_FINITE([torch.x,torch.y]))return false;
  const clock=Number.isFinite(time)?time:0;
  ctx.save();ctx.translate(torch.x,torch.y);ctx.lineCap='round';ctx.lineJoin='round';
  IW_ellipse(ctx,2,7,6,2,'rgba(0,0,0,.3)');
  ctx.strokeStyle='#0f1420';ctx.lineWidth=4.4;ctx.beginPath();ctx.moveTo(0,6);ctx.bezierCurveTo(8,2,3,-1,0,-2);ctx.stroke();
  ctx.strokeStyle=IW_gradient(ctx,-4,0,4,0,[[0,'#b39c71'],[.4,'#5a6269'],[1,'#252c38']]);ctx.lineWidth=2.2;
  ctx.beginPath();ctx.moveTo(0,6);ctx.bezierCurveTo(7,2,3,-1,0,-2);ctx.stroke();
  IW_round(ctx,-2.1,-10,4.2,13,.7,IW_gradient(ctx,-2,0,2,0,[[0,'#aa8050'],[1,'#4f372c']]),'#1e1a24',.65);
  for(const y of [-7,-3]){ctx.strokeStyle='#665244';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(-2.8,y);ctx.lineTo(2.8,y);ctx.stroke();}
  if(torch.discovery){
    ctx.strokeStyle=torch.lit?'#b3dbda':'#607d91';ctx.lineWidth=1.1;
    ctx.beginPath();ctx.moveTo(-6,-12);ctx.bezierCurveTo(-10,-5,-7,0,-4,1);ctx.moveTo(6,-12);ctx.bezierCurveTo(10,-5,7,0,4,1);ctx.stroke();
    ctx.beginPath();ctx.moveTo(-3,-13);ctx.quadraticCurveTo(0,-17,3,-13);ctx.stroke();
  }
  if(torch.lit){
    ctx.fillStyle=IW_radial(ctx,0,-11,11,[[0,'rgba(247,161,64,.34)'],[1,'rgba(239,143,48,0)']]);ctx.beginPath();ctx.ellipse(0,-11,11,13,0,0,IW_TAU);ctx.fill();
    // Shared environmental fire language: transparent amber tongues, a small
    // hot root and broken edges, rather than one solid outlined flame symbol.
    // This changes paint only; the torch's light, discovery and position stay
    // with the existing world data and darkness pass.
    for(let i=0;i<3;i++){
      const phase=clock*(4.1+i*.73)+torch.x*.1+torch.y*.07+i*2.3;
      const x=(i-1)*1.3,base=-8.5-i*.35,h=(i===1?14:9)+Math.sin(phase)*1.15;
      const tip=x+Math.sin(phase*.79)*1.2,w=i===1?2.2:1.65;
      ctx.beginPath();ctx.moveTo(x-w,base);
      ctx.bezierCurveTo(x-w*.9,base-h*.3,tip-w*.5,base-h*.65,tip,base-h);
      ctx.bezierCurveTo(tip+w*.35,base-h*.6,x+w,base-h*.22,x+w,base);ctx.closePath();
      ctx.fillStyle=IW_gradient(ctx,x,base,x,base-h,[[0,'rgba(188,62,25,.72)'],[.28,'rgba(247,145,48,.78)'],[.65,'rgba(255,185,86,.57)'],[1,'rgba(255,195,108,0)']]);ctx.fill();
    }
    ctx.beginPath();ctx.moveTo(-1.15,-9);ctx.bezierCurveTo(-1.6,-11,-.3,-12.8,.35,-14);ctx.bezierCurveTo(.15,-12,1.45,-10.8,.9,-9);ctx.closePath();
    ctx.fillStyle=IW_gradient(ctx,0,-9,0,-14,[[0,'rgba(255,226,161,.94)'],[.55,'rgba(255,218,139,.84)'],[1,'rgba(255,215,139,0)']]);ctx.fill();
  }else{
    ctx.beginPath();ctx.moveTo(-2.4,-10);ctx.quadraticCurveTo(-2.1,-14,0,-14.5);ctx.quadraticCurveTo(2.4,-13,2.2,-10);ctx.closePath();ctx.fillStyle='#b6a789';ctx.fill();
    ctx.strokeStyle='#2a222a';ctx.lineWidth=.8;ctx.beginPath();ctx.moveTo(0,-11);ctx.lineTo(.4,-15);ctx.stroke();
  }
  ctx.restore();return true;
}

let IW_ASCENT_BACK=null,IW_ASCENT_FRONT=null,IW_ASCENT_VERSION=-1;
function IW_innerArch(c,append=false){
  if(!append)c.beginPath();c.moveTo(-31,21);c.lineTo(-31,-39);c.bezierCurveTo(-31,-60,-16,-72,0,-80);
  c.bezierCurveTo(16,-72,31,-60,31,-39);c.lineTo(31,21);c.closePath();
}
function IW_archPath(c,outer=true) {
  const x=outer?49:32,y=outer?-45:-39,top=outer?-99:-81;
  c.beginPath();c.moveTo(-x,20);c.lineTo(-x,y);c.bezierCurveTo(-x,y-22,-x*.45,top+9,0,top);
  c.bezierCurveTo(x*.45,top+9,x,y-22,x,y);c.lineTo(x,20);
}
function IW_archRing(c){
  IW_archPath(c,true);c.lineTo(32,20);c.lineTo(32,-39);c.bezierCurveTo(32,-60,16,-73,0,-81);
  c.bezierCurveTo(-16,-73,-32,-60,-32,-39);c.lineTo(-32,20);c.closePath();
}
function IW_ascentBack(c){
  c.save();IW_innerArch(c);c.clip();
  c.fillStyle=IW_gradient(c,0,-82,0,22,[[0,'#182330'],[.35,'#2c3540'],[1,'#55443e']]);c.fillRect(-33,-83,66,108);
  c.fillStyle='#372d36';c.beginPath();c.moveTo(-35,-52);c.quadraticCurveTo(-18,-69,-2,-55);c.lineTo(-2,-44);c.lineTo(-35,-42);c.closePath();c.fill();
  c.strokeStyle='#a78258';c.lineWidth=1.3;c.beginPath();c.moveTo(-29,-47);c.lineTo(-29,-34);c.moveTo(-6,-49);c.lineTo(-6,-35);c.stroke();
  // Receding treads are soft-edged stone shapes, not a stack of enlarged raster bars.
  for(let i=8;i>=0;i--){
    const near=i/9,far=(i+1)/9,yn=20-61*Math.pow(near,.82),yf=20-61*Math.pow(far,.82),wn=33-19*near,wf=33-19*far;
    IW_outline(c,[[-wn,yn],[wn,yn],[wf,yf],[-wf,yf]],IW_gradient(c,0,yf,0,yn,[[0,'#aa8d65'],[.4,'#79634f'],[1,'#54434a']]),'#332a34',.6);
    c.strokeStyle='rgba(226,196,141,.38)';c.lineWidth=.65;c.beginPath();c.moveTo(-wn+1,yn-.7);c.quadraticCurveTo(0,yn-1,wn-1,yn-.7);c.stroke();
    c.strokeStyle='rgba(41,28,36,.45)';c.lineWidth=.5;c.beginPath();c.moveTo((i%2?-.22:.33)*wn,yn-1);c.lineTo((i%2?-.22:.33)*wf,yf+1);c.stroke();
  }
  IW_round(c,10,-62,2.8,12,.8,'#d4c4a1','#8b714f',.4);
  c.fillStyle='#f7d58b';c.beginPath();c.moveTo(11.4,-63);c.bezierCurveTo(8,-65,12,-67,12,-70);c.bezierCurveTo(15,-66,14,-64,11.4,-63);c.fill();
  c.restore();
}
function IW_ascentFront(c){
  const p=IW_PALETTES.reliquary;
  IW_ellipse(c,3,24,55,10,'rgba(0,0,0,.4)');
  // Painted stone cannot intrude on the existing staircase or moving iron gate.
  // A narrow dark reveal bridges irregular painted edges to that exact opening.
  c.save();c.beginPath();c.moveTo(-64,-110);c.lineTo(64,-110);c.lineTo(64,34);c.lineTo(-64,34);c.closePath();
  IW_innerArch(c,true);c.clip('evenodd');
  IW_innerArch(c);c.strokeStyle='#29272d';c.lineWidth=13;c.lineJoin='round';c.stroke();
  const painted=paintGloamAscentFrame(c,{x:0,y:0});c.restore();
  if(painted)return;
  IW_outline(c,[[-45,17],[45,17],[52,26],[-52,26]],IW_gradient(c,0,17,0,27,[[0,'#8e7a70'],[1,'#3c3443']]),'#24212e',.75);
  for(const side of [-1,1])for(let row=0;row<5;row++)IW_stone(c,side<0?-49:32,-47+row*13.5,17,13.2,p,row+side+4,true);
  // The arch's continuous carved face has a heavy outside ink line and a narrow warm reveal.
  c.save();IW_archRing(c);
  c.fillStyle=IW_gradient(c,-49,-60,49,10,[[0,'#82707b'],[.45,'#605563'],[1,'#38313f']]);c.fill();c.strokeStyle='#25212e';c.lineWidth=1.5;c.stroke();c.restore();
  c.strokeStyle='#b19a90';c.lineWidth=.8;IW_archPath(c,true);c.stroke();
  c.strokeStyle='#bba37b';c.lineWidth=.65;IW_archPath(c,false);c.stroke();
  c.save();IW_archRing(c);c.clip();
  for(const side of [-1,1])for(let i=0;i<5;i++){
    const a=.3+i*.23,x=side*46*Math.sin(a),y=-99+54*(1-Math.cos(a));
    c.beginPath();c.moveTo(x,y);c.lineTo(x*.7,y+15);c.strokeStyle='#302734';c.lineWidth=.75;c.stroke();
  }
  for(const side of [-1,1])for(const y of [-31,-13,5]){
    c.beginPath();c.moveTo(side*32,y);c.quadraticCurveTo(side*41,y-.5,side*50,y+.7);c.strokeStyle='#302734';c.lineWidth=.65;c.stroke();
    c.beginPath();c.moveTo(side*33,y+1);c.lineTo(side*48,y+1.4);c.strokeStyle='rgba(199,174,153,.2)';c.lineWidth=.4;c.stroke();
  }
  c.restore();
  IW_outline(c,[[-8,-96],[0,-102],[8,-96],[6,-78],[0,-73],[-6,-78]],IW_gradient(c,-8,-96,8,-73,[[0,'#b79a8e'],[1,'#6d5967']]),'#372a38',.8);
  c.strokeStyle='#ead1a0';c.lineWidth=.8;c.beginPath();c.moveTo(0,-95);c.bezierCurveTo(-6,-89,-4,-83,0,-81);c.bezierCurveTo(4,-83,6,-89,0,-95);c.stroke();
  for(const side of [-1,1]){
    IW_round(c,side<0?-54:29,14,25,12,1.7,IW_gradient(c,0,14,0,26,[[0,'#8a7780'],[1,'#403746']]),'#29232f',.8);
    c.strokeStyle='#c7b496';c.lineWidth=1.5;c.beginPath();c.moveTo(side*41,-29);c.bezierCurveTo(side*39,-16,side*44,-11,side*41,-3);c.stroke();
  }
}
function IW_ascentCache(){
  const version=gloamAscentArtVersion();
  if(rasterUsable(IW_ASCENT_BACK)&&rasterUsable(IW_ASCENT_FRONT)&&IW_ASCENT_VERSION===version)return true;
  releaseRaster(IW_ASCENT_BACK);releaseRaster(IW_ASCENT_FRONT);IW_ASCENT_BACK=null;IW_ASCENT_FRONT=null;
  const back=IW_surface(512,576),front=IW_surface(512,576);
  if(!back||!front){releaseRaster(back);releaseRaster(front);return false;}
  const b=back.getContext('2d'),f=front.getContext('2d');
  b.scale(4,4);b.translate(64,110);f.scale(4,4);f.translate(64,110);IW_ascentBack(b);IW_ascentFront(f);
  IW_ASCENT_BACK=back;IW_ASCENT_FRONT=front;IW_ASCENT_VERSION=version;return true;
}
/** The exit point, gate animation and loot-review interaction remain owned by the game. */
function drawIllustratedAscent(ctx,exit,open,time=0) {
  if(!ctx||!exit||!IW_FINITE([exit.x,exit.y]))return false;
  const opened=IW_CLAMP(Number.isFinite(open)?open:0,0,1),cached=IW_ascentCache();
  ctx.save();ctx.translate(exit.x,exit.y);ctx.imageSmoothingEnabled=true;ctx.lineCap='round';ctx.lineJoin='round';
  if(!cached||!drawRaster(ctx,IW_ASCENT_BACK,-64,-110,128,144))IW_ascentBack(ctx);
  ctx.save();IW_innerArch(ctx);ctx.clip();
  if(opened<1){
    const rise=opened*opened*(3-2*opened)*84;ctx.translate(0,-rise);ctx.globalAlpha*=1-opened*.65;
    for(let x=-25;x<=25;x+=10){
      ctx.strokeStyle='#121824';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(x,-64);ctx.lineTo(x,17);ctx.stroke();
      ctx.strokeStyle=IW_gradient(ctx,x-2,0,x+2,0,[[0,'#a0a8a1'],[.35,'#626c77'],[1,'#2f3847']]);ctx.lineWidth=2.2;ctx.beginPath();ctx.moveTo(x,-63);ctx.lineTo(x,16);ctx.stroke();
      IW_outline(ctx,[[x-3.4,15],[x+3.4,15],[x,21]],'#4a5360','#18202c',.6);
    }
    for(const y of [-45,-9])IW_round(ctx,-31,y,62,4.6,.8,IW_gradient(ctx,0,y,0,y+5,[[0,'#7d8587'],[1,'#252e3c']]),'#111824',.75);
    IW_round(ctx,-5.5,-23,11,15,2,IW_gradient(ctx,-6,0,6,0,[[0,'#bea16f'],[1,'#5c4b3e']]),'#25222c',.75);
    IW_ellipse(ctx,0,-17,1.8,2.1,'#252634');ctx.fillStyle='#252634';ctx.fillRect(-.8,-16,1.6,4);
  }
  ctx.restore();
  if(!cached||!drawRaster(ctx,IW_ASCENT_FRONT,-64,-110,128,144))IW_ascentFront(ctx);
  if(opened>.05){ctx.globalAlpha*=opened*.24;ctx.fillStyle=IW_radial(ctx,0,-30,58,[[0,'rgba(251,216,149,.7)'],[1,'rgba(251,216,149,0)']]);ctx.fillRect(-55,-83,110,108);}
  ctx.restore();return true;
}
