// Durable world lights share their radius/origin with shadow rendering and AI.
// Treasure, spell flashes and boss ambience are decorative, never safe ground.
const GLOAM_EXPOSURE = Object.freeze({
  darkness: .985, rememberedStone: .055, rememberedScenery: .022,
  shadow: '#020409', warmBloom: .10, coolBloom: .12,
});
function gloamSanctuaryLights(floor, origin = value => value) {
  const lights = [];
  for (const torch of floor?.torches || []) {
    if (!torch.lit) continue;
    const foot = origin(torch);
    if (!Number.isFinite(foot?.x) || !Number.isFinite(foot?.y)) continue;
    lights.push({x:foot.x,y:foot.y,r:96,a:.94,warm:1,kind:'sconce',priority:0});
  }
  for (const landmark of floor?.landmarks || []) {
    if (!['lantern','waxaltar','furnace'].includes(landmark.kind)) continue;
    if (!Number.isFinite(landmark.x) || !Number.isFinite(landmark.y)) continue;
    // The authored pedestal occupies a real pillar tile. Like a wall sconce,
    // cast from its walkable foot so the mounting stone cannot snuff the lamp.
    const foot=origin({x:landmark.x,y:landmark.y+12});
    if (!Number.isFinite(foot?.x) || !Number.isFinite(foot?.y)) continue;
    lights.push({x:foot.x,y:foot.y,r:82,a:.86,warm:1,kind:landmark.kind,priority:0});
  }
  return lights;
}
function gloamLightAt(x,y,lights,clearLine = () => true) {
  let level = 0;
  for (const light of lights) {
    if (!(light.r > 0)) continue;
    const distance = Math.hypot(x-light.x,y-light.y);
    if (distance < light.r && clearLine(light.x,light.y,x,y)) level = Math.max(level,1-distance/light.r);
  }
  return level;
}
// An item drop cannot evict a nearby wall lamp. Stable ties avoid frame shimmer.
function selectGloamLights(lights,centre,budget=9,bounds=null) {
  return lights.filter(light=>Number.isFinite(light.x)&&Number.isFinite(light.y)&&Number.isFinite(light.r)&&light.r>0)
    .filter(light=>!bounds||Math.hypot(light.x-Math.max(bounds.x,Math.min(bounds.x+bounds.w,light.x)),light.y-Math.max(bounds.y,Math.min(bounds.y+bounds.h,light.y)))<light.r)
    .map((light,index)=>({light,index,distance:(light.x-centre.x)**2+(light.y-centre.y)**2}))
    .sort((a,b)=>(a.light.priority??1)-(b.light.priority??1)||a.distance-b.distance||a.index-b.index)
    .slice(0,Math.max(0,budget)).map(entry=>entry.light);
}
// A grounded shadow trailing away from the nearest real lamp. Pure canvas art;
// no extra raster, cache key, light source, collision or gameplay mutation.
function drawGloamCastShadow(ctx,x,y,lights,{width=8,height=23}={}) {
  let nearest=null,best=Infinity;
  for(const light of lights){
    const distance=Math.hypot(x-light.x,y-light.y);
    if(distance<light.r&&distance<best){nearest=light;best=distance;}
  }
  if(!nearest)return;
  const dx=x-nearest.x,dy=y-nearest.y,length=Math.min(height*1.8,8+best*.25);
  const magnitude=Math.hypot(dx,dy)||1,ex=x+dx/magnitude*length,ey=y+dy/magnitude*length*.62;
  ctx.save();
  const shade=ctx.createLinearGradient(x,y,ex,ey);
  shade.addColorStop(0,'rgba(0,0,0,.48)');shade.addColorStop(1,'rgba(0,0,0,0)');
  ctx.fillStyle=shade;ctx.beginPath();ctx.moveTo(x-width,y+3);ctx.quadraticCurveTo(ex-width*.65,ey,ex,ey);
  ctx.quadraticCurveTo(ex+width*.65,ey,x+width,y+3);ctx.closePath();ctx.fill();ctx.restore();
}
