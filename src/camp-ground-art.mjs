// Quiet original terrain material, not a painted layout. The actual sanctuary
// geometry and clearing clip stay authoritative. Each world tile is 160 units.
const CGA_ASSET='assets/hearth-ground.png';
const CGA_SIZE=1254, CGA_TILE=160, CGA_MAX_TILES=64;
let CGA_image=null,CGA_source=null,CGA_ready=false,CGA_loading=null,CGA_pending=null,CGA_version=0;
function CGA_finish(job,success){
  if(job.settled)return;
  job.settled=true;job.image.onload=null;job.image.onerror=null;
  const current=CGA_pending===job;
  if(current){CGA_ready=!!success;if(success)CGA_version++;}
  job.resolve(!!success&&current);
}
/** One asynchronous load. A failed or superseded source leaves vector terrain. */
function preloadCampGroundArt(sourceOverride){
  const source=sourceOverride===undefined?CGA_ASSET:sourceOverride;
  if(typeof source!=='string'||!source||source.startsWith('__')||typeof Image!=='function')return Promise.resolve(false);
  if(CGA_source===source&&CGA_loading)return CGA_loading;
  let image;try{image=new Image();}catch(_){return Promise.resolve(false);}
  if(CGA_pending&&!CGA_pending.settled)CGA_finish(CGA_pending,false);
  if(CGA_ready)CGA_version++;
  CGA_ready=false;CGA_image=image;CGA_source=source;
  let resolve;CGA_loading=new Promise(finish=>{resolve=finish;});
  const job={image,resolve,settled:false};CGA_pending=job;
  const decoded=()=> (image.naturalWidth||image.width||0)===CGA_SIZE && (image.naturalHeight||image.height||0)===CGA_SIZE;
  image.onload=()=>{CGA_finish(job,decoded());};image.onerror=()=>{CGA_finish(job,false);};
  try{image.src=source;if(image.complete&&decoded())CGA_finish(job,true);}catch(_){CGA_finish(job,false);}
  return CGA_loading;
}
function campGroundArtVersion(){return CGA_version;}

/** Repeat on a fixed world grid and crop edge tiles rather than rescale them.
 * Existing caller clipping remains in force. The ordinary800×608clearing uses
 * 20 draws when its static cache is built; no image, canvas or pattern allocation
 * happens here. Oversized unsupported requests retain the procedural fallback.
 */
function paintCampGround(ctx,placement={}){
  const {x,y,w,h,opacity=.78}=placement||{};
  if(!CGA_ready||!CGA_image||!ctx||typeof ctx.drawImage!=='function'||typeof ctx.save!=='function'||typeof ctx.restore!=='function'||
    ![x,y,w,h,opacity,x+w,y+h].every(Number.isFinite)||w<=0||h<=0)return false;
  const c0=Math.floor(x/CGA_TILE),r0=Math.floor(y/CGA_TILE),c1=Math.ceil((x+w)/CGA_TILE),r1=Math.ceil((y+h)/CGA_TILE);
  if((c1-c0)*(r1-r0)>CGA_MAX_TILES)return false;
  ctx.save();
  try{
    ctx.globalAlpha*=Math.max(0,Math.min(1,opacity));ctx.imageSmoothingEnabled=true;
    if('imageSmoothingQuality'in ctx)ctx.imageSmoothingQuality='high';
    for(let row=r0;row<r1;row++)for(let col=c0;col<c1;col++){
      const tx=col*CGA_TILE,ty=row*CGA_TILE,dx=Math.max(x,tx),dy=Math.max(y,ty);
      const dw=Math.min(x+w,tx+CGA_TILE)-dx,dh=Math.min(y+h,ty+CGA_TILE)-dy;
      ctx.drawImage(CGA_image,(dx-tx)*CGA_SIZE/CGA_TILE,(dy-ty)*CGA_SIZE/CGA_TILE,dw*CGA_SIZE/CGA_TILE,dh*CGA_SIZE/CGA_TILE,dx,dy,dw,dh);
    }
    return true;
  }catch(_){return false;}finally{ctx.restore();}
}
