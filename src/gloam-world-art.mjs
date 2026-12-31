// Original painted world props. The portable build embeds the source PNG while
// the hosted Site loads it once. All placement, shadow and light remain scenery's.
const GWA_ASSET = 'assets/gloam-lantern-shrine.png';
const GWA_WIDTH = 88;
const GWA_HEIGHT = GWA_WIDTH * 1402 / 1122;
let GWA_image = null, GWA_source = null, GWA_ready = false;
let GWA_loading = null, GWA_pending = null, GWA_version = 0;

function GWA_finish(job, success) {
  if (job.settled) return;
  job.settled = true;
  job.image.onload = null; job.image.onerror = null;
  const current = GWA_pending === job;
  if (current) {
    GWA_ready = !!success;
    if (success) GWA_version++;
  }
  job.resolve(!!success && current);
}

/** Nonblocking, idempotent preload. False leaves the caller's procedural prop.
 * A new source cancels the previous pending result; a late decode cannot replace
 * the current asset. No canvas, DOM node, timers or per-frame raster cache is kept.
 */
function preloadGloamWorldArt(sourceOverride) {
  const source = sourceOverride === undefined ? GWA_ASSET : sourceOverride;
  if (typeof source !== 'string' || !source || source.startsWith('__') || typeof Image !== 'function') return Promise.resolve(false);
  if (GWA_source === source && GWA_loading) return GWA_loading;
  let image;
  try { image = new Image(); } catch (_) { return Promise.resolve(false); }
  if (GWA_pending && !GWA_pending.settled) GWA_finish(GWA_pending, false);
  // A decoded image already in a room cache must be forgotten if it is replaced.
  if (GWA_ready) GWA_version++;
  GWA_ready = false; GWA_image = image; GWA_source = source;
  let resolve;
  GWA_loading = new Promise(finish => { resolve = finish; });
  const job = { image, resolve, settled:false }; GWA_pending = job;
  const decoded = () => (image.naturalWidth || image.width || 0) > 0 && (image.naturalHeight || image.height || 0) > 0;
  image.onload = () => { GWA_finish(job, decoded()); };
  image.onerror = () => { GWA_finish(job, false); };
  try {
    image.src = source;
    if (image.complete && decoded()) GWA_finish(job, true);
  } catch (_) { GWA_finish(job, false); }
  return GWA_loading;
}

/** Changes whenever existing raster caches need to be rebuilt. */
function gloamWorldArtVersion() { return GWA_version; }

/** Paint an ordinary lantern shrine; false asks scenery to draw its old fallback.
 * lm.x/lm.y follow the existing landmark coordinates: the base rests at y + 12.
 * Native PNG aspect is preserved (88 x 109.96 world units), including transparent
 * margins; the visible stone foot is about 54 units wide. Preload during setup.
 */
function paintGloamLandmark(ctx, lm, options = {}) {
  if (!GWA_ready || !GWA_image || lm?.kind !== 'lantern' || !Number.isFinite(lm.x) || !Number.isFinite(lm.y) ||
      !ctx || typeof ctx.drawImage !== 'function' || typeof ctx.save !== 'function' || typeof ctx.restore !== 'function') return false;
  const { scale = 1, opacity = 1 } = options || {};
  if (!Number.isFinite(scale) || scale <= 0 || !Number.isFinite(opacity)) return false;
  const width = GWA_WIDTH * scale, height = GWA_HEIGHT * scale;
  ctx.save();
  try {
    ctx.globalAlpha *= Math.max(0, Math.min(1, opacity));
    ctx.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(GWA_image, lm.x - width / 2, lm.y + 12 * scale - height, width, height);
    return true;
  } catch (_) {
    return false;
  } finally {
    ctx.restore();
  }
}
