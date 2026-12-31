// Original Last Hearth props share one transparent atlas. Runtime crops preserve
// native pixel aspect; world placement, sorting and cutaways belong to sanctuary.
const CPA_ASSET = 'assets/last-hearth-kit.png';
const CPA_SOURCE_WIDTH = 1536, CPA_SOURCE_HEIGHT = 1024;
const CPA_CROPS = Object.freeze({
  shelter:Object.freeze({x:15,y:142,w:486,h:338}),
  gate:Object.freeze({x:530,y:3,w:462,h:501}),
  coffer:Object.freeze({x:1078,y:185,w:419,h:292}),
  wickkeeper:Object.freeze({x:50,y:533,w:413,h:471}),
  market:Object.freeze({x:540,y:520,w:452,h:488}),
  hearth:Object.freeze({x:1056,y:672,w:450,h:302}),
});
let CPA_image=null, CPA_source=null, CPA_ready=false, CPA_loading=null, CPA_pending=null, CPA_version=0;
function CPA_finish(job,success) {
  if(job.settled)return;
  job.settled=true;job.image.onload=null;job.image.onerror=null;
  const current=CPA_pending===job;
  if(current){CPA_ready=!!success;if(success)CPA_version++;}
  job.resolve(!!success&&current);
}

/** One nonblocking load, shared by all six props. Failed art leaves the existing
 * procedural fallback; obsolete decode callbacks cannot replace newer art. */
function preloadCampPaintedArt(sourceOverride) {
  const source=sourceOverride===undefined?CPA_ASSET:sourceOverride;
  if(typeof source!=='string'||!source||source.startsWith('__')||typeof Image!=='function')return Promise.resolve(false);
  if(CPA_source===source&&CPA_loading)return CPA_loading;
  let image;
  try{image=new Image();}catch(_){return Promise.resolve(false);}
  if(CPA_pending&&!CPA_pending.settled)CPA_finish(CPA_pending,false);
  if(CPA_ready)CPA_version++;
  CPA_ready=false;CPA_image=image;CPA_source=source;
  let resolve;CPA_loading=new Promise(finish=>{resolve=finish;});
  const job={image,resolve,settled:false};CPA_pending=job;
  const decoded=()=> (image.naturalWidth||image.width||0)===CPA_SOURCE_WIDTH && (image.naturalHeight||image.height||0)===CPA_SOURCE_HEIGHT;
  image.onload=()=>{CPA_finish(job,decoded());};
  image.onerror=()=>{CPA_finish(job,false);};
  try{image.src=source;if(image.complete&&decoded())CPA_finish(job,true);}catch(_){CPA_finish(job,false);}
  return CPA_loading;
}
function campPaintedArtVersion(){return CPA_version;}

/** Source coordinates describe only one prop and its narrow transparent margin.
 * Return a copy so callers cannot mutate the shared crop or atlas dimensions. */
function campPaintedArtMetrics(kind) {
  const crop=Object.hasOwn(CPA_CROPS,kind)?CPA_CROPS[kind]:null;
  return crop?{kind,aspect:crop.w/crop.h,crop:{...crop},sourceWidth:CPA_SOURCE_WIDTH,sourceHeight:CPA_SOURCE_HEIGHT,ready:CPA_ready}:null;
}

/** x/y is the ground anchor, at the bottom center of the contained native crop.
 * width/height are maximum bounds, not independent scale factors. No allocations
 * of canvases or images occur while painting, and caller alpha is preserved. */
function paintCampStructure(ctx,placement={}) {
  const {kind,x,y,width,height,opacity=1}=placement||{};
  const crop=Object.hasOwn(CPA_CROPS,kind)?CPA_CROPS[kind]:null;
  if(!CPA_ready||!CPA_image||!crop||!ctx||typeof ctx.drawImage!=='function'||typeof ctx.save!=='function'||typeof ctx.restore!=='function'||
    ![x,y,width,height,opacity].every(Number.isFinite)||width<=0||height<=0)return false;
  const scale=Math.min(width/crop.w,height/crop.h),w=crop.w*scale,h=crop.h*scale;
  ctx.save();
  try{
    ctx.globalAlpha*=Math.max(0,Math.min(1,opacity));
    ctx.imageSmoothingEnabled=true;
    if('imageSmoothingQuality'in ctx)ctx.imageSmoothingQuality='high';
    ctx.drawImage(CPA_image,crop.x,crop.y,crop.w,crop.h,x-w/2,y-h,w,h);
    return true;
  }catch(_){return false;}finally{ctx.restore();}
}
