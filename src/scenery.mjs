
// Architectural illustrations share the authored world's exact anchors. The
// remembered pass contains immutable stone and cloth only; live discoveries and
// embers never enter these caches. Continuous contours are rasterized at 2–3×.
const SC_SCENES = new WeakMap();
const SC_LIMIT = 32 * 1024 * 1024, SC_LRU = new Map();
let SC_bytes = 0, SC_active = null;
function SC_forget(art) {
  if (!art) return;
  if (SC_LRU.delete(art)) SC_bytes -= art.bytes;
  art.owner?.delete(art.key); releaseRaster(art.canvas);
}
function SC_get(cached, key) {
  const art = cached.get(key);
  if (!art) return null;
  if (!rasterUsable(art.canvas)) { SC_forget(art); return null; }
  SC_LRU.delete(art); SC_LRU.set(art, true); return art;
}
function SC_remember(cached, key, art) {
  if (!art) return;
  art.owner = cached; art.key = key; art.bytes = art.canvas.width * art.canvas.height * 4;
  cached.set(key, art); SC_LRU.set(art, true); SC_bytes += art.bytes;
}
function sceneryCacheStats() { return { entries: SC_LRU.size, bytes: SC_bytes, limit: SC_LIMIT }; }
function clearSceneryCache() { for (const art of SC_LRU.keys()) SC_forget(art); }
const SC_FALLBACK = { stone: '#504958', shade: '#211e2c', metal: '#a78652', edge: '#d4bd87', wax: '#d4c8a1', cloth: '#4e2832', water: '#273a45', glow: '#edba63' };
const SC_REGION_MATERIALS = {
  reliquary:{stone:'#65594e',shade:'#30262d',metal:'#ac8c5d',edge:'#dccba4',wax:'#e6d9b5',cloth:'#593b38',water:'#35434a'},
  ossuary:{stone:'#3c5860',shade:'#152a37',metal:'#718f90',edge:'#aec9c0',wax:'#d6d5ba',cloth:'#253f4e',water:'#2d6670'},
  foundry:{stone:'#494242',shade:'#1d252d',metal:'#b27448',edge:'#d5a773',wax:'#c4ad86',cloth:'#4a3030',water:'#282e35'},
};
function SC_regionId(floor){return floor?.region?.id||floor?.theme||['reliquary','ossuary','foundry'][(floor?.depth||1)-1]||'reliquary';}
function SC_palette(floor){return {...SC_FALLBACK,...(floor?.region?.palette||{}),...(SC_REGION_MATERIALS[SC_regionId(floor)]||{})};}
const SC_hash = (a, b = 0) => { let n = Math.imul(a + 17, 374761393) ^ Math.imul(b + 11, 668265263); n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967295; };
function SC_surface(w, h) {
  const bytes = w * h * 4;
  if (bytes > SC_LIMIT) return null;
  // Free backing memory before allocating the next room, rather than waiting
  // for garbage collection after a floor has been explored or a boss dies.
  while (SC_LRU.size && SC_bytes + bytes > SC_LIMIT) {
    const victim = [...SC_LRU.keys()].find(art => art.owner !== SC_active?.owner || !SC_active.keys.has(art.key));
    // An unusually broad view can exceed the budget. Paint its overflow as
    // vectors instead of evicting visible art and rebuilding it every frame.
    if (!victim) return null;
    SC_forget(victim);
  }
  return createRaster(w, h);
}
function SC_gradient(c, x, y, w, h, colors, horizontal = false) {
  const g = c.createLinearGradient(x, y, x + (horizontal ? w : 0), y + (horizontal ? 0 : h));
  if (!g?.addColorStop) return colors[0];
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color)); return g;
}
function SC_form(c, trace, fill, edge = '#171b28', width = 1.3) {
  c.beginPath(); trace(c); c.closePath(); c.fillStyle = fill; c.fill();
  if (edge) { c.strokeStyle = edge; c.lineWidth = width; c.lineJoin = 'round'; c.stroke(); }
}
function SC_line(c, trace, color, width = 1) {
  c.beginPath(); trace(c); c.strokeStyle = color; c.lineWidth = width; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke();
}
function SC_block(c, x, y, w, h, color, edge = '#9e9384') {
  // Beveled dressed stone has a continuous cut edge and a curved mineral vein,
  // rather than a one-pixel highlight or a grid of stippled square noise.
  c.beginPath(); c.roundRect(x, y, w, h, Math.min(3.5, h * .2, w * .15));
  c.fillStyle = SC_gradient(c, x, y, w, h, [edge, color, '#252735']); c.fill();
  c.strokeStyle = '#171b28'; c.lineWidth = 1.1; c.stroke();
  SC_line(c, p => { p.moveTo(x + 2.5, y + 1.4); p.lineTo(x + w - 3, y + 1.4); }, edge, .6);
  if (w > 24 && h > 16) {
    SC_line(c, p => { p.moveTo(x + w * .62, y + 2); p.quadraticCurveTo(x + w * .52, y + h * .3, x + w * .67, y + h * .48); }, 'rgba(12,17,29,.28)', .6);
    SC_line(c, p => { p.moveTo(x + 4, y + h - 3); p.quadraticCurveTo(x + w * .4, y + h - 5, x + w * .7, y + h - 2); }, 'rgba(182,166,139,.16)', .6);
  }
}
function SC_ellipse(c, x, y, rx, ry, fill, edge = null, width = 1) {
  c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (edge) { c.strokeStyle = edge; c.lineWidth = width; c.stroke(); }
}
function SC_flame(c, x, y, h, color = '#f0b765') {
  SC_form(c, p => { p.moveTo(x, y); p.bezierCurveTo(x - h * .4, y - h * .15, x - h * .15, y - h * .6, x + h * .08, y - h); p.bezierCurveTo(x + h * .06, y - h * .57, x + h * .39, y - h * .2, x, y); }, color, null);
  SC_form(c, p => { p.moveTo(x, y); p.quadraticCurveTo(x - h * .12, y - h * .12, x, y - h * .57); p.quadraticCurveTo(x + h * .2, y - h * .12, x, y); }, '#fff0bf', null);
}
function SC_candle(c, x, y, h, p, width = 4) {
  SC_ellipse(c, x, y + 1, width * 1.1, 1.8, '#60544e');
  c.beginPath(); c.roundRect(x - width / 2, y - h, width, h + 1, width * .2);
  c.fillStyle = SC_gradient(c, x - width / 2, y, width, h, ['#978c76', p.wax, '#80725f'], true); c.fill();
  SC_ellipse(c, x, y - h, width / 2, .8, p.wax);
  SC_line(c, q => { q.moveTo(x - width * .2, y - h + 1); q.bezierCurveTo(x - width * .8, y - h + 1, x - width * .3, y - h + 6, x - width * .6, y - h + 7); }, p.wax, 1.4);
  SC_line(c, q => { q.moveTo(x, y - h); q.lineTo(x, y - h - 2); }, '#342a30', .7);
  SC_flame(c, x, y - h - 1, 7, p.glow);
}
function SC_sigil(c, x, y, r, p, strong = false) {
  c.save(); c.globalAlpha *= strong ? .56 : .32;
  SC_ellipse(c, x, y, r, r * .63, null, p.metal, strong ? 1.5 : 1);
  SC_ellipse(c, x, y, r - 7, (r - 7) * .63, null, p.metal, .7);
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6, lo = r - (i % 3 ? 2 : 9), hi = r + (i % 3 ? 4 : 12);
    SC_line(c, q => { q.moveTo(x + Math.cos(a) * lo, y + Math.sin(a) * lo * .63); q.lineTo(x + Math.cos(a) * hi, y + Math.sin(a) * hi * .63); }, p.edge, .8);
  }
  SC_line(c, q => { q.moveTo(x - 17, y); q.quadraticCurveTo(x - 4, y - 12, x, y - 25); q.quadraticCurveTo(x + 5, y - 12, x + 17, y); q.quadraticCurveTo(x + 5, y + 12, x, y + 25); q.quadraticCurveTo(x - 5, y + 12, x - 17, y); }, p.metal, 1);
  c.restore();
}
function SC_relief(c, x, y, p, kind = 'lantern', scale = 1) {
  c.save(); c.translate(x, y); c.scale(scale, scale);
  SC_line(c, q => { q.moveTo(0, -22); q.quadraticCurveTo(5, -12, 13, -5); q.lineTo(10, 12); q.lineTo(0, 22); q.lineTo(-10, 12); q.lineTo(-13, -5); q.quadraticCurveTo(-5, -12, 0, -22); }, p.metal, 1);
  if (kind === 'bell') {
    SC_form(c, q => { q.moveTo(-4, -11); q.quadraticCurveTo(-7, -11, -8, 1); q.quadraticCurveTo(-8, 6, -12, 8); q.quadraticCurveTo(0, 12, 12, 8); q.quadraticCurveTo(8, 6, 8, 1); q.quadraticCurveTo(7, -11, 4, -11); }, p.edge, null);
    SC_ellipse(c, 0, 12, 2.5, 2.5, p.metal);
  } else {
    SC_form(c, q => { q.moveTo(-8, 11); q.lineTo(-8, -8); q.quadraticCurveTo(0, -18, 8, -8); q.lineTo(8, 11); }, p.shade, p.metal, 1);
    SC_flame(c, 0, 7, 13, p.edge);
    if (kind === 'furnace') for (const xx of [-4, 0, 4]) SC_line(c, q => { q.moveTo(xx, -6); q.lineTo(xx, 11); }, p.metal, 1);
  }
  c.restore();
}
function SC_inlay(c, floor, cell, p) {
  const b = cell.bounds, cx = cell.centre.x * 32, cy = cell.centre.y * 32;
  c.save(); c.globalAlpha = .44;
  c.beginPath(); c.roundRect(b.x + 10, b.y + 10, b.w - 20, b.h - 20, 6); c.strokeStyle = p.metal; c.lineWidth = .8; c.stroke();
  c.beginPath(); c.roundRect(b.x + 14, b.y + 14, b.w - 28, b.h - 28, 4); c.strokeStyle = '#1e2633'; c.stroke();
  for (const [x, y, sx, sy] of [[b.x+11,b.y+11,1,1],[b.x+b.w-11,b.y+11,-1,1],[b.x+11,b.y+b.h-11,1,-1],[b.x+b.w-11,b.y+b.h-11,-1,-1]]) {
    SC_line(c, q => { q.moveTo(x + sx * 5, y + sy * 21); q.lineTo(x + sx * 5, y + sy * 5); q.lineTo(x + sx * 22, y + sy * 5); }, p.edge, .9);
    SC_ellipse(c, x + sx * 11, y + sy * 11, 1.8, 1.8, p.metal);
  }
  c.restore();
  if (cell.boss) {
    SC_sigil(c, cx, cy, 102, p, true);
    SC_relief(c, cx, cy, p, floor.depth === 2 ? 'bell' : floor.depth === 3 ? 'furnace' : 'lantern', .8);
  }
  if (floor.depth === 2 || floor.depth === 3) for (const side of [-1, 1]) {
    const x = cx + side * (floor.depth === 2 && cell.boss ? 174 : 178), w = floor.depth === 2 ? 30 : 26;
    c.beginPath(); c.roundRect(x - w / 2, b.y + 23, w, b.h - 46, 5);
    c.fillStyle = SC_gradient(c, x - w / 2, b.y, w, b.h, floor.depth === 2 ? ['#131f2c', '#315460', '#162333'] : ['#201d28', '#483338', '#1d1f2c'], true); c.fill();
    c.strokeStyle = p.metal; c.lineWidth = .8; c.stroke();
    for (let y = b.y + 34; y < b.y + b.h - 26; y += floor.depth === 2 ? 46 : 9) SC_line(c, q => { q.moveTo(x - w / 2 + 1, y); q.quadraticCurveTo(x, y + 1.5, x + w / 2 - 1, y); }, floor.depth === 2 ? '#7b908b' : '#765443', 1.6);
  }
}
function SC_regionalFloor(c,floor,cell,p){
  const b=cell.bounds,cx=cell.centre.x*32,cy=cell.centre.y*32,id=SC_regionId(floor);
  c.save();
  if(id==='reliquary'){
    // Worn wax and small loose pages collect at the margins, away from the fight.
    for(const side of [-1,1])for(let i=0;i<3;i++){
      const x=cx+side*(b.w*.5-31),y=b.y+43+i*65;
      c.globalAlpha=.52;SC_ellipse(c,x,y,12+i%2*6,4+i%2,'#aa9674');
      if(i%2===0){SC_form(c,q=>{q.moveTo(x-6,y-7);q.quadraticCurveTo(x,y-9,x+8,y-7);q.lineTo(x+6,y+3);q.lineTo(x-7,y+2);},'#c1b296','#786c5b',.4);SC_line(c,q=>{q.moveTo(x-3,y-4);q.lineTo(x+4,y-4);q.moveTo(x-3,y-1);q.lineTo(x+3,y-1);},'#77654e',.4);}
    }
  }else if(id==='ossuary'){
    // A dark, shallow floor wash and pale reflected window-bars, not a deep gap.
    c.globalAlpha=.18;
    SC_form(c,q=>{q.moveTo(b.x+5,cy-13);q.bezierCurveTo(cx-70,cy-40,cx+90,cy+28,b.x+b.w-5,cy-9);q.lineTo(b.x+b.w-5,cy+48);q.bezierCurveTo(cx+70,cy+62,cx-90,cy+12,b.x+5,cy+34);},'#3c7c84',null);
    c.globalAlpha=.17;
    for(let i=0;i<5;i++){const x=cx-35+i*17;SC_line(c,q=>{q.moveTo(x,cy+12);q.bezierCurveTo(x-4,cy+21,x+3,cy+29,x-1,cy+41);},'#c0d7cc',1.5);}
    c.globalAlpha=.38;
    for(const side of [-1,1]){
      const x=cx+side*(b.w*.5-23);SC_line(c,q=>{q.moveTo(x,b.y+18);q.lineTo(x,b.y+b.h-18);},'#88aaa8',1.2);
      for(let y=b.y+28;y<b.y+b.h-18;y+=34)SC_line(c,q=>{q.moveTo(x-5,y);q.lineTo(x+5,y);},'#192f3c',2.3);
    }
  }else if(id==='foundry'){
    // Broad, quiet cast-metal planes carry the room. Detailed small plates are
    // reserved for narrow corridors; threat rings and dropped weapons need space.
    c.fillStyle=SC_gradient(c,b.x,b.y,b.w,b.h,['#3f4142','#30363c','#262d34']);c.fillRect(b.x,b.y,b.w,b.h);
    for(let row=0;row<2;row++)for(let col=0;col<3;col++){
      const x=b.x+col*b.w/3+1,y=b.y+row*b.h/2+1,w=b.w/3-2,h=b.h/2-2;
      c.beginPath();c.roundRect(x,y,w,h,2);c.fillStyle=SC_gradient(c,x,y,w,h,['#44494b','#343b41','#2a3138']);c.fill();c.strokeStyle='#1f2831';c.lineWidth=1.1;c.stroke();
      c.save();c.globalAlpha=.23;for(const side of [-1,1])SC_ellipse(c,x+w/2+side*(w/2-7),y+6,1.2,1,p.metal);c.restore();
    }
    // One recessed service rail hugs the margin; the fighting plane stays calm.
    c.globalAlpha=.65;
    for(const side of [-1,1]){
      const x=cx-148+side*18;
      SC_line(c,q=>{q.moveTo(x-2,b.y+8);q.lineTo(x-2,b.y+b.h-8);},'#131c25',5);
      SC_line(c,q=>{q.moveTo(x,b.y+8);q.lineTo(x,b.y+b.h-8);},'#6c6358',2);
      SC_line(c,q=>{q.moveTo(x+.7,b.y+8);q.lineTo(x+.7,b.y+b.h-8);},'#a59477',.5);
    }
    c.globalAlpha=.2;
    for(let y=b.y+25;y<b.y+b.h-15;y+=64)SC_line(c,q=>{q.moveTo(cx-174,y);q.lineTo(cx-122,y);},'#20252b',4);
    c.globalAlpha=.12;SC_ellipse(c,cx+93,cy+50,61,17,'#080f18');SC_ellipse(c,cx-113,cy-31,47,13,'#ba723c');
  }
  c.restore();
}
function SC_wallBookcase(c,x,y,p,seed){
  SC_block(c,x-28,y-56,56,55,'#453a37',p.metal);
  for(let row=0;row<3;row++){
    const yy=y-49+row*15;SC_block(c,x-23,yy,46,12,'#1c2028','#705c46');
    for(let col=0;col<8;col++){
      const xx=x-21+col*5.5,h=8+SC_hash(seed+col,row)*3;
      c.beginPath();c.roundRect(xx,yy+11-h,4.2,h,.5);c.fillStyle=['#7b6150','#9b7954','#616d68','#71524f'][(seed+col+row)%4];c.fill();
      SC_line(c,q=>{q.moveTo(xx+.5,yy+12-h+1.7);q.lineTo(xx+3.5,yy+12-h+1.7);},p.edge,.4);
    }
  }
  SC_line(c,q=>{q.moveTo(x-29,y-58);q.lineTo(x+29,y-58);},p.edge,1);
}
function SC_wallNiche(c,x,y,p,seed){
  SC_form(c,q=>{q.moveTo(x-26,y);q.lineTo(x-26,y-31);q.bezierCurveTo(x-26,y-55,x-11,y-64,x,y-67);q.bezierCurveTo(x+11,y-64,x+26,y-55,x+26,y-31);q.lineTo(x+26,y);},SC_gradient(c,x-26,y-67,52,67,[p.edge,p.stone,p.shade],true),p.shade,.9);
  SC_form(c,q=>{q.moveTo(x-20,y-4);q.lineTo(x-20,y-30);q.bezierCurveTo(x-20,y-46,x-8,y-54,x,y-57);q.bezierCurveTo(x+8,y-54,x+20,y-46,x+20,y-30);q.lineTo(x+20,y-4);},'#142631',p.metal,.65);
  for(let shelf=0;shelf<2;shelf++){
    const yy=y-10-shelf*20;SC_block(c,x-20,yy,40,3,p.stone,p.metal);
    for(let i=0;i<3;i++){
      const xx=x-12+i*12;SC_ellipse(c,xx,yy-5,3.7,4,'#aeb8a4');SC_ellipse(c,xx-1.4,yy-5.3,.9,.85,'#1a2b31');SC_ellipse(c,xx+1.4,yy-5.3,.9,.85,'#1a2b31');
      SC_line(c,q=>{q.moveTo(xx-2,yy-1.5);q.lineTo(xx+2,yy-1.5);},'#c3c9b2',1);
    }
  }
  // Hanging mineral deposits make the burial architecture feel wet and old.
  for(let i=0;i<3;i++)SC_line(c,q=>{q.moveTo(x-19+i*18,y-43);q.lineTo(x-20+i*18,y-29+(seed+i)%7);},'#4c797b',1.1);
}
function SC_wallMachine(c,x,y,p,seed){
  SC_block(c,x-31,y-56,62,55,'#303941',p.metal);
  SC_block(c,x-24,y-47,48,30,'#151f29','#796247');
  for(let i=0;i<6;i++)SC_line(c,q=>{q.moveTo(x-20+i*8,y-44);q.lineTo(x-20+i*8,y-20);},'#69716f',2.5);
  for(const side of [-1,1]){
    SC_line(c,q=>{q.moveTo(x+side*34,y-51);q.lineTo(x+side*34,y-13);q.quadraticCurveTo(x+side*34,y-5,x+side*24,y-5);},'#17212b',8);
    SC_line(c,q=>{q.moveTo(x+side*34-1,y-51);q.lineTo(x+side*34-1,y-13);q.quadraticCurveTo(x+side*34-1,y-5,x+side*24,y-5);},p.metal,4);
  }
  SC_ellipse(c,x,y-8,7,7,'#262d33',p.edge,1.3);
  for(let i=0;i<4;i++){const a=i*Math.PI/2;SC_line(c,q=>{q.moveTo(x,y-8);q.lineTo(x+Math.cos(a)*5,y-8+Math.sin(a)*5);},p.metal,1);}
  for(const xx of [-27,27])for(const yy of [-51,-4])SC_ellipse(c,x+xx,y+yy,1,1,p.edge);
}
function SC_regionalArchitecture(c,floor,cell,p){
  const b=cell.bounds,id=SC_regionId(floor),wallRow=Math.floor(b.y/32)-1;
  if(id==='reliquary' && paintGothicWall(c,floor,cell))return;
  // Large objects are fixed to existing solid north-wall spans, never walkable space.
  for(const col of [2,7,12]){
    const gx=Math.floor(b.x/32)+col;
    if(floor.tiles[wallRow*floor.w+gx]!==2||floor.tiles[wallRow*floor.w+gx-1]!==2||floor.tiles[wallRow*floor.w+gx+1]!==2)continue;
    const x=b.x+(col+.5)*32,y=b.y-2;
    if(id==='reliquary')SC_wallBookcase(c,x,y,p,cell.cell+col);
    else if(id==='ossuary')SC_wallNiche(c,x,y,p,cell.cell+col);
    else if(id==='foundry')SC_wallMachine(c,x,y,p,cell.cell+col);
  }
}
function SC_floor(c, floor, cell, p, grounded = false) {
  const b = cell.bounds, cx = cell.centre.x * 32, cy = cell.centre.y * 32;
  c.save(); c.beginPath();
  for (let yy = 0; yy < 9; yy++) for (let xx = 0; xx < 15; xx++) if (floor.tiles[(b.y / 32 + yy) * floor.w + b.x / 32 + xx] === 1) c.rect(b.x + xx * 32, b.y + yy * 32, 32, 32);
  c.clip(); SC_regionalFloor(c,floor,cell,p);
  // Painted foreground stone supplies the architecture. Keep its floor quiet:
  // gold UI-like borders and ritual circles otherwise form a second art layer.
  if (!grounded) SC_inlay(c, floor, cell, p);
  if (!grounded && SC_regionId(floor)==='reliquary' && ['procession', 'court', 'threshold'].includes(cell.motif)) {
    const width = cell.boss ? 140 : 94;
    c.save(); c.globalAlpha = .6;
    SC_form(c, q => { q.moveTo(cx - width / 2, b.y); q.bezierCurveTo(cx - width / 2 + 4, b.y + b.h * .3, cx - width / 2 - 2, b.y + b.h * .7, cx - width / 2 + 1, b.y + b.h); q.lineTo(cx + width / 2, b.y + b.h); q.quadraticCurveTo(cx + width / 2 - 3, cy, cx + width / 2, b.y); }, SC_gradient(c, cx - width / 2, b.y, width, b.h, [p.shade, p.cloth, p.shade], true), null);
    for (const side of [-1, 1]) SC_line(c, q => { q.moveTo(cx + side * (width / 2 - 6), b.y); q.quadraticCurveTo(cx + side * (width / 2 - 8), cy, cx + side * (width / 2 - 6), b.y + b.h); }, p.metal, .9);
    c.restore(); SC_sigil(c, cx, cy, cell.boss ? 102 : 53, p, cell.boss);
  } else if (!grounded && ['sun', 'vigil'].includes(cell.motif)) {
    SC_ellipse(c, cx, cy, 111, 69, 'rgba(10,16,26,.14)'); SC_sigil(c, cx, cy, 88, p, true); SC_sigil(c, cx, cy, 43, p);
  } else if (!grounded && cell.motif === 'channels') {
    for (const x of [cx - 135, cx + 135]) {
      c.beginPath(); c.roundRect(x - 11, b.y + 9, 22, b.h - 18, 5); c.fillStyle = SC_gradient(c, x - 11, b.y, 22, b.h, ['#172331', p.water, '#182431'], true); c.fill(); c.strokeStyle = p.metal; c.lineWidth = 1; c.stroke();
      for (let y = b.y + 23; y < b.y + b.h - 10; y += 33) SC_line(c, q => { q.moveTo(x - 12, y); q.lineTo(x + 12, y); }, '#687579', 1.8);
    }
    SC_sigil(c, cx, cy, 42, p);
  }
  if (floor.depth === 2) for (let i = 0; i < 5; i++) {
    const x = b.x + 35 + SC_hash(i, cell.cell) * (b.w - 70), y = b.y + 30 + SC_hash(cell.cell, i + 13) * (b.h - 60);
    SC_form(c, q => { q.moveTo(x - 24, y); q.bezierCurveTo(x - 15, y - 11, x + 8, y - 7, x + 28, y - 2); q.bezierCurveTo(x + 50, y + 6, x - 6, y + 12, x - 24, y); }, 'rgba(66,115,125,.12)', null);
  }
  for (let i = 0; i < 14; i++) {
    const x = b.x + (i % 2 ? b.w - 31 : 15) + SC_hash(i, cell.cell) * 13, y = b.y + 13 + SC_hash(cell.cell, i + 37) * (b.h - 26);
    if (cell.motif === 'rubble' || i < 5) {
      c.save(); c.globalAlpha = .6; const w = 7 + SC_hash(i + 7, cell.cell) * 10;
      SC_form(c, q => { q.moveTo(x - 2, y + 4); q.quadraticCurveTo(x, y - 4, x + w * .5, y - 3); q.lineTo(x + w, y + 1); q.lineTo(x + w - 1, y + 6); q.quadraticCurveTo(x + 3, y + 8, x - 2, y + 4); }, SC_gradient(c, x, y - 3, w, 10, ['#81787b', p.stone, p.shade]), '#202331', .6); c.restore();
    } else SC_ellipse(c, x, y, 1.7, .7, 'rgba(180,173,151,.25)');
  }
  if (cell.motif === 'webs') {
    c.save(); c.globalAlpha = .2;
    for (const [wx, wy, d] of [[b.x+8,b.y+9,1],[b.x+b.w-8,b.y+b.h-9,-1]]) {
      for (let n = 0; n < 5; n++) SC_line(c, q => { q.moveTo(wx, wy); q.quadraticCurveTo(wx + d * (8+n*4), wy + d * (29-n*4), wx + d * (12+n*10), wy + d * (58-n*9)); }, '#bdc7c1', .65);
      for (let n = 1; n < 5; n++) SC_line(c, q => { q.moveTo(wx, wy+d*n*12); q.quadraticCurveTo(wx+d*n*10, wy+d*n*15, wx+d*n*12, wy); }, '#bdc7c1', .5);
    }
    c.restore();
  }
  c.restore();
}
function SC_pier(c, x, y, p, heavy = false) {
  const h = heavy ? 69 : 46;
  SC_ellipse(c, x + 8, y + 10, 26, 8, 'rgba(5,9,18,.26)');
  SC_block(c, x - 17, y - 3, 34, 12, p.shade, p.stone);
  SC_form(c, q => { q.moveTo(x - 12, y - h); q.lineTo(x + 12, y - h); q.quadraticCurveTo(x + 9, y - h * .5, x + 12, y - 1); q.lineTo(x - 12, y - 1); q.quadraticCurveTo(x - 9, y - h * .5, x - 12, y - h); }, SC_gradient(c, x - 12, y - h, 24, h, [p.metal, p.stone, p.shade], true));
  for (const side of [-1, 1]) SC_line(c, q => { q.moveTo(x + side * 5, y - h + 6); q.quadraticCurveTo(x + side * 3, y - h * .5, x + side * 5, y - 8); }, side < 0 ? p.edge : '#242b39', .8);
  SC_block(c, x - 18, y - h - 7, 36, 9, p.shade, p.metal);
  SC_block(c, x - 14, y - h - 13, 28, 6, p.stone, p.edge);
  SC_ellipse(c, x, y - h - 3, 2, 2, p.edge);
}
function SC_roomArchitecture(c, floor, cell, p) {
  const b = cell.bounds;
  for (let col = 0; col < 15; col++) {
    const gx = b.x / 32 + col, gy = b.y / 32 - 1;
    if (floor.tiles[gy * floor.w + gx] !== 2) continue;
    const x = b.x + col * 32, y = b.y - 14;
    SC_block(c, x, y, 32, 11, '#34313e', '#81736c');
    SC_line(c, q => { q.moveTo(x + 7, y + 8); q.quadraticCurveTo(x + 16, y - 2, x + 25, y + 8); }, p.metal, .8);
    SC_ellipse(c, x + 16, y + 5.5, 1.5, 1.5, p.edge);
  }
  for (let row = 0; row < 9; row++) for (let col = 0; col < 15; col++) {
    if (floor.tiles[(b.y / 32 + row) * floor.w + b.x / 32 + col] !== 3) continue;
    const x = b.x + col * 32 + 16, y = b.y + row * 32 + 22;
    if (cell.landmark && Math.hypot(cell.landmark.x - x, cell.landmark.y - y) < 29) continue;
    SC_pier(c, x, y, p, cell.boss);
  }
}
function SC_lantern(c, x, y, p, scale = 1) {
  c.save(); c.translate(x, y); c.scale(scale, scale);
  SC_form(c, q => { q.moveTo(-23, -25); q.lineTo(-25, -69); q.quadraticCurveTo(0, -88, 25, -69); q.lineTo(23, -25); q.quadraticCurveTo(0, -18, -23, -25); }, SC_gradient(c, -25, -75, 50, 55, ['#6a442d', '#d9a355', '#f3d48b', '#755037'], true));
  SC_flame(c, 0, -29, 33, p.glow);
  for (const xx of [-22, -9, 9, 22]) SC_line(c, q => { q.moveTo(xx, -70); q.quadraticCurveTo(xx * .95, -48, xx * .9, -25); }, '#272b37', 2.7);
  SC_ellipse(c, 0, -24, 26, 4.5, '#6b533b', p.edge, .9);
  SC_form(c, q => { q.moveTo(-28, -72); q.quadraticCurveTo(-8, -80, 0, -94); q.quadraticCurveTo(8, -80, 28, -72); q.lineTo(26, -68); q.quadraticCurveTo(0, -73, -26, -68); }, SC_gradient(c, -28, -94, 56, 26, [p.edge, p.metal, '#44383a']));
  SC_line(c, q => { q.moveTo(0, -94); q.bezierCurveTo(-7, -104, 9, -109, 6, -99); }, p.metal, 1.8);
  SC_block(c, -16, -20, 32, 13, p.metal, p.edge);
  SC_candle(c, -24, -3, 12, p); SC_candle(c, 24, 0, 18, p);
  c.restore();
}
function SC_bell(c, x, y, p, scale = 1) {
  c.save(); c.translate(x, y); c.scale(scale, scale);
  SC_line(c, q => { q.moveTo(0, -85); q.lineTo(0, -67); }, p.metal, 5);
  SC_form(c, q => { q.moveTo(-11, -71); q.bezierCurveTo(-25, -69, -18, -36, -29, -27); q.quadraticCurveTo(-32, -23, -35, -22); q.lineTo(-35, -15); q.quadraticCurveTo(0, -5, 35, -15); q.lineTo(35, -22); q.quadraticCurveTo(24, -30, 22, -47); q.quadraticCurveTo(20, -68, 11, -71); }, SC_gradient(c, -35, -70, 70, 62, [p.edge, '#82938b', '#405e64', '#263a49'], true));
  SC_ellipse(c, 0, -15, 35, 5, '#263c47', p.metal, 1);
  for (const yy of [-54, -31, -22]) SC_line(c, q => { const w = yy === -54 ? 21 : yy === -31 ? 27 : 33; q.moveTo(-w, yy); q.quadraticCurveTo(0, yy + 5, w, yy); }, p.edge, .9);
  SC_line(c, q => { q.moveTo(0, -15); q.lineTo(0, -5); }, p.metal, 3);
  SC_ellipse(c, 0, -5, 4, 3, p.metal);
  SC_relief(c, 0, -46, p, 'bell', .35); c.restore();
}
function SC_furnace(c, x, y, p, scale = 1) {
  c.save(); c.translate(x, y); c.scale(scale, scale);
  SC_form(c, q => { q.moveTo(-26, -10); q.lineTo(-26, -58); q.quadraticCurveTo(-23, -76, 0, -78); q.quadraticCurveTo(23, -76, 26, -58); q.lineTo(26, -10); }, SC_gradient(c, -26, -78, 52, 68, ['#82736b', '#443d47', '#252a39'], true));
  SC_form(c, q => { q.moveTo(-19, -18); q.lineTo(-19, -52); q.quadraticCurveTo(0, -76, 19, -52); q.lineTo(19, -18); }, SC_gradient(c, -19, -61, 38, 43, ['#b94f2d', '#eb9b4e', '#f4d48c']), p.metal, 2);
  for (let xx = -14; xx <= 14; xx += 7) SC_line(c, q => { q.moveTo(xx, -53 + Math.abs(xx) * .4); q.quadraticCurveTo(xx - 2, -37, xx, -17); }, '#252c39', 2.5);
  for (const side of [-1, 1]) { SC_block(c, side * 22 - 4, -89, 8, 22, '#49454c', p.metal); SC_ellipse(c, side * 22, -89, 5, 2, '#36323d', p.edge, .7); }
  SC_block(c, -29, -14, 58, 9, p.shade, p.metal); c.restore();
}
function SC_bossArchitecture(c, floor, cell, p, grounded = false) {
  const lm = cell.landmark; if (!lm) return;
  const { x, y } = lm, kind = floor.depth === 2 ? 'bell' : floor.depth === 3 ? 'furnace' : 'lantern';
  if (!grounded) for (const side of [-1, 1]) {
    // Swept ribs have a continuous arched profile and sit on the same old piers.
    SC_form(c, q => { q.moveTo(x + side * 151, y + 30); q.bezierCurveTo(x + side * 150, y - 49, x + side * 99, y - 109, x + side * 18, y - 146); q.lineTo(x + side * 27, y - 157); q.bezierCurveTo(x + side * 113, y - 123, x + side * 172, y - 54, x + side * 169, y + 30); }, SC_gradient(c, x - 170, y - 157, 340, 187, ['#a3947c', p.stone, p.shade]), '#1c2331', 1.5);
    SC_line(c, q => { q.moveTo(x + side * 159, y + 22); q.bezierCurveTo(x + side * 160, y - 49, x + side * 104, y - 111, x + side * 25, y - 149); }, p.metal, .9);
    SC_form(c, q => { q.moveTo(x + side * 108, y - 91); q.quadraticCurveTo(x + side * 128, y - 74, x + side * 141, y - 58); q.quadraticCurveTo(x + side * 135, y - 29, x + side * 139, y - 7); q.lineTo(x + side * 128, y - 17); q.lineTo(x + side * 123, y - 8); q.lineTo(x + side * 112, y - 24); q.quadraticCurveTo(x + side * 116, y - 57, x + side * 108, y - 91); }, SC_gradient(c, x + side * 108, y - 90, 33, 83, [p.cloth, p.shade, '#232938']));
    SC_line(c, q => { q.moveTo(x + side * 116, y - 80); q.quadraticCurveTo(x + side * 134, y - 54, x + side * 129, y - 24); }, p.metal, .7);
  }
  SC_ellipse(c, x + 3, y + 14, 63, 17, 'rgba(5,9,19,.4)');
  if (paintIllustratedMonument(c, kind, x, y + 14, 190, 146)) return;
  // First-frame fallback is also continuous illustration; an image decode never
  // makes the landmark disappear or changes its location.
  SC_block(c, x - 29, y - 3, 58, 17, p.shade, p.metal);
  if (kind === 'bell') {
    for (const side of [-1, 1]) SC_pier(c, x + side * 49, y + 5, p, true);
    SC_form(c, q => { q.moveTo(x - 55, y - 77); q.bezierCurveTo(x - 54, y - 115, x - 23, y - 147, x, y - 157); q.bezierCurveTo(x + 23, y - 147, x + 54, y - 115, x + 55, y - 77); q.lineTo(x + 47, y - 77); q.bezierCurveTo(x + 45, y - 110, x + 20, y - 135, x, y - 143); q.bezierCurveTo(x - 20, y - 135, x - 45, y - 110, x - 47, y - 77); }, p.stone, p.metal, 1);
    SC_bell(c, x, y - 9, p, 1.55);
  } else if (kind === 'furnace') SC_furnace(c, x, y, p, 1.8);
  else SC_lantern(c, x, y + 5, p, 1.65);
  for (const side of [-1, 1]) for (let i = 0; i < 3; i++) SC_candle(c, x + side * (36 + i * 8), y + 11 + i, 16 + i % 2 * 11, p);
}
function SC_landmark(c, lm, p) {
  const { x, y } = lm;
  if (paintGloamLandmark(c,lm)) return;
  SC_ellipse(c, x + 3, y + 10, 31, 13, 'rgba(5,9,17,.44)');
  SC_block(c, x - 25, y + 1, 50, 13, p.shade, p.stone); SC_block(c, x - 21, y - 8, 42, 13, p.stone, '#9a9090');
  if (lm.kind === 'lantern') SC_lantern(c, x, y, p);
  else if (lm.kind === 'bell') SC_bell(c, x, y, p);
  else if (lm.kind === 'furnace') SC_furnace(c, x, y, p);
  else if (lm.kind === 'effigy') {
    SC_form(c, q => { q.moveTo(x - 6, y - 62); q.quadraticCurveTo(x - 17, y - 54, x - 19, y - 13); q.quadraticCurveTo(x, y - 6, x + 18, y - 13); q.quadraticCurveTo(x + 15, y - 50, x + 6, y - 62); }, SC_gradient(c, x - 19, y - 62, 37, 54, [p.edge, p.stone, p.shade], true));
    SC_form(c, q => { q.moveTo(x - 10, y - 58); q.quadraticCurveTo(x - 11, y - 74, x, y - 76); q.quadraticCurveTo(x + 12, y - 73, x + 10, y - 58); q.lineTo(x + 5, y - 51); q.lineTo(x - 5, y - 51); }, SC_gradient(c, x - 10, y - 76, 20, 25, [p.wax, p.stone]), '#282b38');
    SC_ellipse(c, x, y - 61, 5, 7, '#30313e');
    for (const side of [-1, 1]) SC_line(c, q => { q.moveTo(x + side * 8, y - 47); q.quadraticCurveTo(x + side * 2, y - 32, x + side * 10, y - 16); }, p.wax, 1.2);
    SC_relief(c, x, y - 31, p, 'lantern', .45);
  } else if (lm.kind === 'sarcophagus') {
    SC_form(c, q => { q.moveTo(x - 13, y - 60); q.quadraticCurveTo(x, y - 65, x + 13, y - 60); q.lineTo(x + 19, y - 13); q.quadraticCurveTo(x, y - 6, x - 19, y - 13); }, SC_gradient(c, x - 19, y - 61, 38, 55, ['#b1a797', p.stone, p.shade]));
    SC_line(c, q => { q.moveTo(x - 10, y - 55); q.quadraticCurveTo(x, y - 59, x + 10, y - 55); q.lineTo(x + 14, y - 17); q.quadraticCurveTo(x, y - 12, x - 14, y - 17); q.closePath(); }, p.metal, .8);
    SC_ellipse(c, x, y - 46, 4.5, 5.5, p.wax); SC_line(c, q => { q.moveTo(x, y - 39); q.lineTo(x, y - 20); q.moveTo(x - 7, y - 34); q.quadraticCurveTo(x, y - 30, x + 7, y - 34); }, p.wax, 2.5);
  } else if (lm.kind === 'waxaltar') {
    SC_block(c, x - 28, y - 24, 56, 14, p.shade, p.metal);
    for (let i = 0; i < 7; i++) SC_candle(c, x - 22 + i * 7, y - 23, 15 + SC_hash(i, lm.cell) * 23, p, 5);
    SC_ellipse(c, x + 18, y + 3, 14, 4, '#aba18b');
  } else if (lm.kind === 'pump') {
    SC_block(c, x - 22, y - 68, 44, 59, '#293846', '#7d8580');
    SC_ellipse(c, x, y - 44, 14, 14, '#23323f', p.metal, 3);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; SC_line(c, q => { q.moveTo(x, y - 44); q.lineTo(x + Math.cos(a) * 12, y - 44 + Math.sin(a) * 12); }, p.edge, 1.8); }
    SC_ellipse(c, x, y - 44, 3, 3, p.metal);
    SC_line(c, q => { q.moveTo(x - 12, y - 68); q.lineTo(x - 12, y - 79); q.quadraticCurveTo(x - 12, y - 85, x - 5, y - 85); q.lineTo(x + 8, y - 85); }, p.metal, 5);
    SC_block(c, x - 28, y - 16, 56, 7, p.metal, p.edge);
  } else if (lm.kind === 'archive') {
    SC_block(c, x - 24, y - 72, 48, 62, '#493d3f', p.metal);
    for (let r = 0; r < 3; r++) {
      SC_block(c, x - 19, y - 64 + r * 17, 38, 14, '#202433', '#64524b');
      for (let n = 0; n < 6; n++) {
        const bx = x - 17 + n * 6, by = y - 62 + r * 17, h = 10 - n % 3;
        c.beginPath(); c.roundRect(bx, by, 4.6, h, .9); c.fillStyle = ['#877065', '#a7865f', '#687e82'][(r+n)%3]; c.fill();
        SC_line(c, q => { q.moveTo(bx + .7, by + 2.5); q.lineTo(bx + 3.7, by + 2.5); }, p.edge, .6);
      }
    }
  } else if (lm.kind === 'threshold') {
    SC_form(c, q => { q.moveTo(x - 15, y - 10); q.lineTo(x - 15, y - 58); q.quadraticCurveTo(x, y - 79, x + 15, y - 58); q.lineTo(x + 15, y - 10); }, SC_gradient(c, x - 15, y - 72, 30, 62, [p.edge, p.stone, p.shade], true));
    SC_relief(c, x, y - 43, p, 'lantern', .65);
  }
}
function SC_cellSurface(floor, cell, grounded = false) {
  const width = cell.bounds.w + 64, height = cell.bounds.h + 208, scale = cell.boss ? 3 : 2;
  const canvas = SC_surface(width * scale, height * scale); if (!canvas) return null;
  const c = canvas.getContext('2d'); c.scale(scale, scale); c.imageSmoothingEnabled = true;
  c.translate(32 - cell.bounds.x, 192 - cell.bounds.y);
  const p = SC_palette(floor);
  SC_floor(c, floor, cell, p, grounded);
  if (!grounded) SC_roomArchitecture(c, floor, cell, p);
  SC_regionalArchitecture(c,floor,cell,p);
  if (cell.boss) SC_bossArchitecture(c, floor, cell, p, grounded); else if (cell.landmark) SC_landmark(c, cell.landmark, p);
  return { canvas, width, height, version: illustratedMonumentsVersion(), materialVersion:gothicMaterialsVersion(), worldArtVersion:gloamWorldArtVersion() };
}
function SC_door(c, door, p) {
  const x = door.x + (door.axis === 'y' ? 16 : 0), y = door.y + (door.axis === 'x' ? 16 : 0), accent = door.optional ? '#b0c3c9' : p.edge;
  if (door.axis === 'y') {
    SC_form(c, q => { q.moveTo(x - 31, y - 10); q.lineTo(x + 31, y - 10); q.lineTo(x + 31, y + 10); q.lineTo(x - 31, y + 10); }, SC_gradient(c, x - 31, y - 10, 62, 20, ['#222c3a', '#424452', '#202838']), '#272835', .6);
    for (const yy of [-7, 7]) SC_line(c, q => { q.moveTo(x - 29, y + yy); q.lineTo(x + 29, y + yy); }, p.metal, .8);
    for (const side of [-1, 1]) {
      SC_pier(c, x + side * 39, y + 5, p);
      SC_form(c, q => { q.moveTo(x + side * 47, y - 47); q.quadraticCurveTo(x + side * 35, y - 66, x + side * 8, y - 69); q.lineTo(x + side * 8, y - 61); q.quadraticCurveTo(x + side * 28, y - 58, x + side * 38, y - 43); }, SC_gradient(c, x - 49, y - 69, 98, 27, [p.edge, p.stone, p.shade]), '#242a38');
      SC_line(c, q => { q.moveTo(x + side * 45, y - 49); q.quadraticCurveTo(x + side * 30, y - 64, x + side * 9, y - 66); }, accent, .8);
    }
  } else {
    SC_block(c, x - 10, y - 31, 21, 62, '#303442', p.metal);
    for (const xx of [-7, 7]) SC_line(c, q => { q.moveTo(x + xx, y - 29); q.lineTo(x + xx, y + 29); }, p.metal, .8);
    for (const side of [-1, 1]) {
      SC_block(c, x - 9, y + side * 39 - 12, 19, 20, p.shade, p.stone);
      SC_block(c, x - 12, y + side * 39 - 20, 25, 9, p.stone, p.metal);
      SC_line(c, q => { q.moveTo(x - 5, y + side * 39 - 10); q.lineTo(x - 5, y + side * 39 + 1); }, accent, .8);
    }
  }
  SC_form(c, q => { q.moveTo(x, y - 3); q.lineTo(x + 3, y); q.lineTo(x, y + 3); q.lineTo(x - 3, y); }, accent, '#3a3440', .6);
}
function SC_doorSurface(door, p) {
  const scale = 3, canvas = SC_surface(144 * scale, 176 * scale); if (!canvas) return null;
  const c = canvas.getContext('2d'); c.scale(scale, scale); c.translate(72 - door.x, 112 - door.y); SC_door(c, door, p);
  return { canvas, width: 144, height: 176 };
}
function SC_atmosphere(c, floor, cell, time, p) {
  const b = cell.bounds, cx = cell.centre.x * 32, ticks = Number.isFinite(time) ? time : 0;
  c.save();
  if (floor.depth === 2) for (let i = 0; i < 7; i++) {
    const x = cx + (i % 2 ? -1 : 1) * 178, y = b.y + 42 + ((i * 47 + ticks * 5) % Math.max(1, b.h - 78));
    if (floor.tiles[Math.floor(y / 32) * floor.w + Math.floor(x / 32)] !== 1) continue;
    c.globalAlpha = .12 + Math.sin(ticks * 1.3 + i) * .04;
    SC_line(c, q => { q.moveTo(x - 7, y); q.quadraticCurveTo(x, y - 2, x + 8, y); }, '#a0c4bc', .7);
  }
  const lm = cell.landmark;
  if (lm && (cell.boss || ['lantern', 'furnace', 'waxaltar', 'bell'].includes(lm.kind))) {
    const cool = floor.depth === 2;
    for (let i = 0; i < (cell.boss ? 8 : 4); i++) {
      const age = ((ticks * (cool ? .07 : .12) + i * .171) % 1 + 1) % 1;
      c.globalAlpha = (1 - age) * (cool ? .22 : .45);
      SC_ellipse(c, lm.x + Math.sin(i * 3.1 + age * 5) * (cell.boss ? 34 : 16), lm.y - 20 - age * (cell.boss ? 112 : 60), .55, i % 3 ? .55 : 1.1, cool ? '#bbd9d1' : p.glow);
    }
  }
  c.restore();
}
function SC_seenAt(floor, seen, x, y) {
  if (!seen || !Number.isFinite(x) || !Number.isFinite(y)) return false;
  const col = Math.floor(x / 32), row = Math.floor(y / 32);
  return col >= 0 && row >= 0 && col < floor.w && row < floor.h && !!seen[row * floor.w + col];
}
function SC_roomVisited(floor, cell, seen) {
  const b = cell.bounds; if (!seen || !b) return false;
  for (let row = 0; row < 9; row++) for (let col = 0; col < 15; col++) {
    const gx = b.x / 32 + col, gy = b.y / 32 + row;
    if (floor.tiles[gy * floor.w + gx] === 1 && seen[gy * floor.w + gx]) return true;
  }
  return false;
}
/** Draw after tiles, before entities and the existing lighting/visibility mask. */
function drawRegionScenery(ctx, floor, time = 0, options = {}) {
  if (!floor || !Array.isArray(floor.cells)) return;
  let cached = SC_SCENES.get(floor); if (!cached) { cached = new Map(); SC_SCENES.set(floor, cached); }
  const view = options.bounds, remembered = options.remembered === true;
  const grounded = options.foregroundCathedral === true && (floor.depth ?? 1) === 1 && SC_regionId(floor) === 'reliquary';
  const foregroundIds = new Set(Array.isArray(options.foregroundArchIds) || options.foregroundArchIds instanceof Set ? options.foregroundArchIds : []);
  const cellKey = cell => grounded ? 'cathedral-cell-' + cell.cell : cell.cell;
  const cells = floor.cells.filter(cell => {
    if (!cell.bounds || (remembered && !SC_roomVisited(floor, cell, options.seen))) return false;
    const b = cell.bounds;
    return !view || !(b.x + b.w + 32 < view.x || b.y + b.h + 16 < view.y || b.x - 32 > view.x + view.w || b.y - 192 > view.y + view.h);
  });
  const doors = (floor.doorways || []).map((door, i) => ({ door, key: (grounded ? 'cathedral-door-' : 'door-') + i })).filter(({ door }) => {
    if (!Number.isFinite(door.x) || !Number.isFinite(door.y)) return false;
    const archId = 'cathedral-arch-' + Math.floor(door.x/32) + '-' + Math.floor(door.y/32);
    if (grounded && door.axis === 'y' && foregroundIds.has(archId)) return false;
    if (remembered && !SC_seenAt(floor, options.seen, door.x, door.y) && !SC_seenAt(floor, options.seen, door.x + (door.axis === 'y' ? 32 : 0), door.y + (door.axis === 'x' ? 32 : 0))) return false;
    return !view || !(door.x + 72 < view.x || door.y + 64 < view.y || door.x - 72 > view.x + view.w || door.y - 112 > view.y + view.h);
  });
  const previous = SC_active;
  SC_active = { owner: cached, keys: new Set([...cells.map(cellKey), ...doors.map(entry => entry.key)]) };
  ctx.save(); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'low';
  try {
  for (const cell of cells) {
    const b = cell.bounds;
    const key = cellKey(cell);
    let art = SC_get(cached, key);
    if (art && (art.worldArtVersion !== gloamWorldArtVersion() || art.materialVersion !== gothicMaterialsVersion() || (cell.boss && art.version !== illustratedMonumentsVersion()))) { SC_forget(art); art = null; }
    if (!art) { art = SC_cellSurface(floor, cell, grounded); SC_remember(cached, key, art); }
    if (!art || !drawRaster(ctx, art.canvas, b.x - 32, b.y - 192, art.width, art.height)) {
      const p = SC_palette(floor);
      SC_floor(ctx, floor, cell, p, grounded);
      if (!grounded) SC_roomArchitecture(ctx, floor, cell, p);
      SC_regionalArchitecture(ctx,floor,cell,p);
      if (cell.boss) SC_bossArchitecture(ctx, floor, cell, p, grounded); else if (cell.landmark) SC_landmark(ctx, cell.landmark, p);
    }
    if (!remembered) SC_atmosphere(ctx, floor, cell, time, SC_palette(floor));
  }
  const basePalette = SC_palette(floor);
  const p = grounded ? {...basePalette,metal:'#79716b',edge:'#a39988'} : basePalette;
  for (const { door, key } of doors) {
    let art = SC_get(cached, key); if (!art) { art = SC_doorSurface(door, p); SC_remember(cached, key, art); }
    if (!art || !drawRaster(ctx, art.canvas, door.x - 72, door.y - 112, art.width, art.height)) SC_door(ctx, door, p);
  }
  } finally { SC_active = previous; ctx.restore(); }
  // Caller opacity is untouched. Dynamic rewards remain outside every room cache.
  if (!remembered) drawRegionDiscoveries(ctx, floor, time, options);
}
/** Ritual books/tablets are low walkable objects. Marked lamp art is owned by torches. */
function drawRegionDiscoveries(ctx, floor, time = 0, options = {}) {
  if (!Array.isArray(floor?.discoveries)) return;
  const view = options.bounds;
  for (const d of floor.discoveries) {
    if (!Number.isFinite(d.x) || !Number.isFinite(d.y)) continue;
    if (view && (d.x < view.x - 40 || d.x > view.x + view.w + 40 || d.y < view.y - 40 || d.y > view.y + view.h + 40)) continue;
    const requirements = d.requirements || {};
    const ready = !d.claimed && (d.awakened || (requirements.torchIds ? requirements.torchIds.every(id => floor.torches?.some(t => t.id === id && t.lit)) : false));
    ctx.save(); ctx.translate(d.x, d.y); ctx.imageSmoothingEnabled = true;
    SC_ellipse(ctx, 2, 7, 22, 8, 'rgba(5,9,18,.4)');
    if (d.kind === 'votive-reliquary') {
      SC_block(ctx, -18, -3, 36, 12, '#4c4652', '#96866c'); SC_block(ctx, -15, -9, 30, 9, '#655760', '#bb9b67');
      if (d.claimed) {
        SC_form(ctx, q => { q.moveTo(-13, -14); q.quadraticCurveTo(0, -18, 14, -14); q.lineTo(13, -8); q.quadraticCurveTo(0, -10, -13, -8); }, '#927e65', '#433441', .8);
      } else {
        SC_form(ctx, q => { q.moveTo(-13, -16); q.quadraticCurveTo(-6, -19, 0, -13); q.quadraticCurveTo(6, -19, 13, -16); q.lineTo(12, -5); q.quadraticCurveTo(6, -8, 0, -4); q.quadraticCurveTo(-6, -8, -13, -6); }, SC_gradient(ctx, -13, -17, 26, 13, ['#e4d0a7', '#a89578']), '#725b4c', .8);
        SC_line(ctx, q => { q.moveTo(0, -13); q.lineTo(0, -4); q.moveTo(-10, -13); q.quadraticCurveTo(-5, -15, -3, -12); q.moveTo(-10, -10); q.lineTo(-4, -10); q.moveTo(3, -12); q.quadraticCurveTo(7, -15, 10, -13); }, '#89704f', .55);
        SC_ellipse(ctx, 7, -8, 2, 2, ready ? '#e5b66c' : '#795266');
      }
      SC_ellipse(ctx, -16, 3, 2, 1, '#b4a07a'); SC_ellipse(ctx, 17, 5, 1.6, 1, '#b4a07a');
    } else {
      SC_block(ctx, -19, -8, 38, 16, '#424253', '#9b8e9d');
      SC_form(ctx, q => { q.moveTo(-14, -5); q.lineTo(14, -5); q.lineTo(15, 3); q.lineTo(-15, 3); }, '#262c3c', '#625e73', .6);
      const ink = d.claimed ? '#6f675e' : ready ? '#f1ad62' : '#9faeca';
      for (let row = 0; row < 2; row++) for (let col = 0; col < 5; col++) {
        const x = -11 + col * 5.5, y = -3 + row * 3.5;
        SC_line(ctx, q => { q.moveTo(x, y); q.lineTo(x + 1.3, y + 1.4); q.lineTo(x + 2.8, y - .2); if ((row + col) % 2) { q.moveTo(x + 1.3, y + 1.4); q.lineTo(x + 1.3, y + 2); } }, ink, .65);
      }
    }
    if (ready) {
      SC_ellipse(ctx, 0, 7, 25, 10, null, 'rgba(230,186,106,.48)', .8);
      const a = ((Number.isFinite(time) ? time : 0) * .3) % 1;
      ctx.globalAlpha *= 1 - a; SC_ellipse(ctx, Math.sin(a * 5) * 3, -18 - a * 10, .7, 1.2, '#f5d392');
    }
    ctx.restore();
  }
}
