// Original painted exit frame. Transparent source margins are omitted at draw
// time, never resampled in source; the frame's native pixel aspect is preserved.
const GAA_ASSET = 'assets/gloam-ascent-frame.png';
const GAA_CROP = { x:32, y:26, w:1134, h:1262 };
const GAA_WIDTH = 112, GAA_HEIGHT = GAA_WIDTH * GAA_CROP.h / GAA_CROP.w;
let GAA_image = null, GAA_source = null, GAA_ready = false;
let GAA_loading = null, GAA_pending = null, GAA_version = 0;

function GAA_finish(job, success) {
  if (job.settled) return;
  job.settled = true; job.image.onload = null; job.image.onerror = null;
  const current = GAA_pending === job;
  if (current) { GAA_ready = !!success; if (success) GAA_version++; }
  job.resolve(!!success && current);
}

/** Nonblocking and idempotent. A missing image leaves ascent's existing frame. */
function preloadGloamAscentArt(sourceOverride) {
  const source = sourceOverride === undefined ? GAA_ASSET : sourceOverride;
  if (typeof source !== 'string' || !source || source.startsWith('__') || typeof Image !== 'function') return Promise.resolve(false);
  if (GAA_source === source && GAA_loading) return GAA_loading;
  let image;
  try { image = new Image(); } catch (_) { return Promise.resolve(false); }
  if (GAA_pending && !GAA_pending.settled) GAA_finish(GAA_pending, false);
  if (GAA_ready) GAA_version++;
  GAA_ready = false; GAA_image = image; GAA_source = source;
  let resolve;
  GAA_loading = new Promise(finish => { resolve = finish; });
  const job = { image, resolve, settled:false }; GAA_pending = job;
  const decoded = () => (image.naturalWidth || image.width || 0) >= GAA_CROP.x + GAA_CROP.w &&
    (image.naturalHeight || image.height || 0) >= GAA_CROP.y + GAA_CROP.h;
  image.onload = () => { GAA_finish(job, decoded()); };
  image.onerror = () => { GAA_finish(job, false); };
  try { image.src = source; if (image.complete && decoded()) GAA_finish(job, true); }
  catch (_) { GAA_finish(job, false); }
  return GAA_loading;
}

function gloamAscentArtVersion() { return GAA_version; }

/** Ground anchor follows the existing exit: frame feet at y + 25, top at y - 99.64.
 * illustrated-world.mjs protects its real opening with an outside clip first.
 */
function paintGloamAscentFrame(ctx, placement = {}) {
  const { x, y, scale = 1 } = placement || {};
  if (!GAA_ready || !GAA_image || !Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(scale) || scale <= 0 ||
      !ctx || typeof ctx.drawImage !== 'function' || typeof ctx.save !== 'function' || typeof ctx.restore !== 'function') return false;
  const width = GAA_WIDTH * scale, height = GAA_HEIGHT * scale;
  ctx.save();
  try {
    ctx.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(GAA_image,GAA_CROP.x,GAA_CROP.y,GAA_CROP.w,GAA_CROP.h,x-width/2,y+25*scale-height,width,height);
    return true;
  } catch (_) { return false; }
  finally { ctx.restore(); }
}
