// Foreground architecture belongs to the same depth ordering as the keeper.
// Its feet are anchored to real wall jambs/pillars; it never adds collision.
// The portable build embeds this original image; the Site loads one PNG.
const CA_ASSET = 'assets/cathedral-arch.png';
const CA_TILE = 32;
const CA_ARCH_WIDTH = 188;
const CA_ARCH_HEIGHT = CA_ARCH_WIDTH * 1199 / 1312;
let CA_image = null, CA_source = null, CA_ready = false, CA_started = false;
let CA_loading = null, CA_version = 0;

/** Nonblocking, idempotent loading. A missing/failed image leaves the stone fallback. */
function preloadCathedralArchitecture(sourceOverride) {
  const source = sourceOverride || CA_ASSET;
  if (CA_started && CA_source === source) return CA_loading;
  if (typeof Image === 'undefined' || typeof source !== 'string' || source.startsWith('__')) return Promise.resolve(false);
  CA_started = true; CA_source = source; CA_ready = false;
  const image = new Image(); CA_image = image;
  let finish;
  CA_loading = new Promise(resolve => { finish = resolve; });
  let settled = false;
  const complete = success => {
    if (settled) return;
    settled = true;
    if (CA_image === image) { CA_ready = !!success; if (success) CA_version++; }
    finish(!!success);
  };
  image.onload = () => complete((image.naturalWidth || image.width || 0) > 0);
  image.onerror = () => complete(false);
  try {
    image.src = source;
    if (image.complete && (image.naturalWidth || image.width || 0) > 0) complete(true);
  } catch (_) { complete(false); }
  return CA_loading;
}

function cathedralArchitectureVersion() { return CA_version; }

const CA_reliquary = floor => !!floor && !floor.camp && (floor.depth ?? 1) === 1 &&
  (!floor.region?.id || floor.region.id === 'reliquary');
const CA_finite = point => point && Number.isFinite(point.x) && Number.isFinite(point.y);
const CA_smooth = (low, high, value) => {
  const t = Math.max(0, Math.min(1, (value - low) / (high - low)));
  return t * t * (3 - 2 * t);
};
const CA_tile = (floor, x, y) => x >= 0 && y >= 0 && x < floor.w && y < floor.h ? floor.tiles[y * floor.w + x] : 0;
const CA_solid = value => value === 2 || value === 3;
function CA_visible(entry, bounds) {
  if (!bounds || !Number.isFinite(bounds.w) || !Number.isFinite(bounds.h)) return true;
  return entry.x + entry.width / 2 >= bounds.x && entry.x - entry.width / 2 <= bounds.x + bounds.w &&
    entry.y + 18 >= bounds.y && entry.y - entry.height <= bounds.y + bounds.h;
}

/** Spatial fading is continuous as a player walks behind stone, without timers.
 * protectedPoints lets combat warnings and dropped rewards keep their visibility.
 */
function cathedralOcclusionAlpha(entry, player, protectedPoints = []) {
  let occlusion = 0;
  for (const point of [player, ...(Array.isArray(protectedPoints) ? protectedPoints : [])]) {
    if (!CA_finite(point)) continue;
    const horizontal = 1 - CA_smooth(entry.width * .31, entry.width * .55 + 14, Math.abs(point.x - entry.x));
    const dy = point.y - entry.y;
    const vertical = CA_smooth(-entry.height - 18, -entry.height + 24, dy) * (1 - CA_smooth(2, 34, dy));
    occlusion = Math.max(occlusion, horizontal * vertical);
  }
  return 1 - .78 * occlusion;
}

/** Entries can be merged with actors using sortY. No floor/save data is mutated.
 * Door data in old checkpoints is accepted, but actual tiles remain authoritative.
 */
function cathedralArchitectureEntries(floor, { bounds, player, protectedPoints = [] } = {}) {
  if (!CA_reliquary(floor) || !floor.tiles || !Number.isInteger(floor.w) || !Number.isInteger(floor.h)) return [];
  const entries = [], ids = new Set();
  const add = entry => {
    if (ids.has(entry.id) || !CA_visible(entry, bounds)) return;
    ids.add(entry.id);
    entries.push({ ...entry, sortY:entry.y, alpha:cathedralOcclusionAlpha(entry, player, protectedPoints) });
  };
  for (const door of floor.doorways || []) {
    if (door.axis !== 'y' || !CA_finite(door)) continue;
    const col = Math.floor(door.x / CA_TILE), row = Math.floor(door.y / CA_TILE);
    // A two-tile passage with stone on both sides, not an invented visual gate.
    if (CA_tile(floor,col,row) !== 1 || CA_tile(floor,col+1,row) !== 1 ||
        !CA_solid(CA_tile(floor,col-1,row)) || !CA_solid(CA_tile(floor,col+2,row))) continue;
    add({ id:`cathedral-arch-${col}-${row}`, kind:'arch', x:(col+1)*CA_TILE,
      y:(row+.5)*CA_TILE+12, width:CA_ARCH_WIDTH, height:CA_ARCH_HEIGHT });
  }
  for (const cell of floor.cells || []) {
    const b = cell.bounds;
    if (!b || !Number.isFinite(b.x) || !Number.isFinite(b.y)) continue;
    if (bounds && (b.x+b.w+34 < bounds.x || b.x-34 > bounds.x+bounds.w ||
      b.y+b.h+20 < bounds.y || b.y-130 > bounds.y+bounds.h)) continue;
    const left = Math.max(0,Math.floor(b.x/CA_TILE)), right = Math.min(floor.w,Math.ceil((b.x+b.w)/CA_TILE));
    const top = Math.max(0,Math.floor(b.y/CA_TILE)), bottom = Math.min(floor.h,Math.ceil((b.y+b.h)/CA_TILE));
    for (let row=top;row<bottom;row++) for (let col=left;col<right;col++) {
      if (CA_tile(floor,col,row) !== 3) continue;
      const x=(col+.5)*CA_TILE,y=(row+1)*CA_TILE-5;
      // A landmark already owns its physical pillar (lantern, altar, effigy).
      if (cell.landmark && Math.hypot(cell.landmark.x-x,cell.landmark.y-y)<29) continue;
      add({ id:`cathedral-pier-${col}-${row}`, kind:'pier', x,y,width:44,height:106 });
    }
  }
  return entries.sort((a,b)=>a.sortY-b.sortY || a.x-b.x);
}

function CA_gradient(ctx, x, y, width, height, colors) {
  const gradient = ctx.createLinearGradient(x,y,x+width,y+height);
  colors.forEach((color,index)=>gradient.addColorStop(index/(colors.length-1),color));
  return gradient;
}
function CA_contact(ctx, entry) {
  const feet = entry.kind === 'arch' ? [{x:-48,y:4,w:28},{x:49,y:-8,w:26}] : [{x:0,y:1,w:24}];
  for (const foot of feet) {
    const gradient = ctx.createRadialGradient(foot.x,foot.y,1,foot.x,foot.y,foot.w);
    gradient.addColorStop(0,'rgba(0,0,0,.66)'); gradient.addColorStop(1,'rgba(0,0,0,0)');
    ctx.fillStyle=gradient;ctx.beginPath();ctx.ellipse(foot.x,foot.y,foot.w,foot.w*.34,0,0,Math.PI*2);ctx.fill();
  }
}
function CA_fallbackPier(ctx, x=0, y=0, height=106, width=35) {
  const left=x-width/2;
  ctx.fillStyle=CA_gradient(ctx,left,y-height,width,height,['#77706c','#48434b','#252633']);
  ctx.strokeStyle='#211f29';ctx.lineWidth=.8;
  ctx.beginPath();ctx.moveTo(left,y-8);ctx.lineTo(left+4,y-height+15);ctx.lineTo(x,y-height-3);
  ctx.lineTo(x+width/2-3,y-height+13);ctx.lineTo(x+width/2,y-10);ctx.lineTo(x+width/2-4,y+4);ctx.lineTo(left+2,y+6);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.fillStyle=CA_gradient(ctx,left,y-11,width,15,['#746c63','#4a4650','#242631']);
  ctx.fillRect(left-4,y-11,width+8,13);
  ctx.fillStyle='#8a7b67';ctx.fillRect(left-4,y-11,width+8,1.4);
  ctx.strokeStyle='#b3a28a';ctx.lineWidth=.7;
  for (const off of [-.24,0,.24]) {ctx.beginPath();ctx.moveTo(x+width*off,y-17);ctx.lineTo(x+width*off*.82,y-height+18);ctx.stroke();}
  ctx.strokeStyle='rgba(14,14,22,.72)';
  for (let dy=23;dy<height-13;dy+=19) {ctx.beginPath();ctx.moveTo(left+4,y-dy);ctx.lineTo(x+width/2-3,y-dy-2);ctx.stroke();}
  ctx.fillStyle='#98846a';ctx.fillRect(left-1,y-height+9,width+2,3);
}
function CA_fallbackArch(ctx, entry) {
  const sx=entry.width/188,sy=entry.height/172;
  ctx.save();ctx.scale(sx,sy);
  ctx.beginPath();ctx.moveTo(-64,0);ctx.lineTo(-64,-83);ctx.bezierCurveTo(-64,-122,-34,-148,0,-170);
  ctx.bezierCurveTo(34,-148,64,-122,64,-83);ctx.lineTo(64,0);ctx.closePath();
  ctx.moveTo(-33,1);ctx.lineTo(-33,-81);ctx.bezierCurveTo(-33,-105,-16,-123,0,-139);
  ctx.bezierCurveTo(16,-123,33,-105,33,-81);ctx.lineTo(33,1);ctx.closePath();
  ctx.fillStyle=CA_gradient(ctx,-65,-171,130,171,['#8b8171','#4c4651','#242632']);ctx.fill('evenodd');
  ctx.save();ctx.clip('evenodd');ctx.strokeStyle='rgba(18,17,25,.8)';ctx.lineWidth=1;
  for(let y=-18;y>-170;y-=17){ctx.beginPath();ctx.moveTo(-68,y);ctx.lineTo(68,y-3);ctx.stroke();}
  ctx.restore();
  ctx.strokeStyle='#b29a75';ctx.lineWidth=1.3;ctx.beginPath();ctx.moveTo(-39,-37);ctx.lineTo(-39,-80);ctx.bezierCurveTo(-39,-109,-19,-132,0,-148);ctx.bezierCurveTo(19,-132,39,-109,39,-80);ctx.lineTo(39,-37);ctx.stroke();
  CA_fallbackPier(ctx,-49,0,105,34);CA_fallbackPier(ctx,49,-10,105,34);
  ctx.restore();
}

/** Draw in the actor pass, not into a pre-flattened room image. */
function drawCathedralArchitecture(ctx, entry, { player, protectedPoints = [] } = {}) {
  if (!ctx || !entry || !CA_finite(entry) || !Number.isFinite(entry.height) || !Number.isFinite(entry.width)) return false;
  preloadCathedralArchitecture();
  const alpha = player || protectedPoints.length ? cathedralOcclusionAlpha(entry,player,protectedPoints) : entry.alpha ?? 1;
  ctx.save();ctx.globalAlpha*=alpha;ctx.translate(entry.x,entry.y);
  CA_contact(ctx,entry);
  let painted=false;
  if (CA_ready && CA_image) {
    try {
      if (entry.kind === 'arch') ctx.drawImage(CA_image,-entry.width/2,-entry.height,entry.width,entry.height);
      else ctx.drawImage(CA_image,130,345,360,854,-entry.width/2,-entry.height,entry.width,entry.height);
      painted=true;
    } catch (_) { /* A transient drawing loss uses the live vector fallback. */ }
  }
  if (!painted) { if (entry.kind === 'arch') CA_fallbackArch(ctx,entry); else CA_fallbackPier(ctx); }
  ctx.restore();return true;
}

/** The causeway's drop faces occupy only actual ROCK cells inside the trial.
 * Old saved ashchoir rooms have no such void, so they do not grow fake chasms.
 */
function drawCathedralUnderlays(ctx, floor, { bounds } = {}) {
  const result={voidTiles:0,faces:0};
  if (!ctx || !CA_reliquary(floor) || !floor.tiles) return result;
  for (const cell of floor.cells || []) {
    if (cell.roomId !== 'ashchoir' || !cell.bounds) continue;
    const b=cell.bounds;
    const left=Math.max(0,Math.floor(b.x/CA_TILE)),right=Math.min(floor.w,Math.ceil((b.x+b.w)/CA_TILE));
    const top=Math.max(0,Math.floor(b.y/CA_TILE)),bottom=Math.min(floor.h,Math.ceil((b.y+b.h)/CA_TILE));
    for(let row=top;row<bottom;row++)for(let col=left;col<right;col++){
      if(CA_tile(floor,col,row)!==0)continue;
      const x=col*CA_TILE,y=row*CA_TILE;
      if(bounds&&(x+32<bounds.x||x>bounds.x+bounds.w||y+32<bounds.y||y>bounds.y+bounds.h))continue;
      ctx.save();ctx.beginPath();ctx.rect(x,y,32,32);ctx.clip();
      ctx.fillStyle=CA_gradient(ctx,x,y,0,32,['#0b0d15','#080b12','#11131e']);ctx.fillRect(x,y,32,32);result.voidTiles++;
      if(CA_tile(floor,col,row-1)===1){
        ctx.fillStyle=CA_gradient(ctx,x,y,0,23,['#756b60','#3b3946','#141720']);ctx.fillRect(x,y,32,23);
        ctx.fillStyle='#a68b68';ctx.fillRect(x,y,32,1.3);
        ctx.strokeStyle='#211f29';ctx.lineWidth=.7;ctx.beginPath();ctx.moveTo(x+16,y+1);ctx.lineTo(x+16,y+10);ctx.moveTo(x,y+11);ctx.lineTo(x+32,y+11);ctx.moveTo(x+7,y+11);ctx.lineTo(x+7,y+22);ctx.stroke();result.faces++;
      }
      if(CA_tile(floor,col-1,row)===1){ctx.fillStyle='rgba(135,119,94,.58)';ctx.fillRect(x,y,2,32);}
      ctx.restore();
    }
  }
  return result;
}
