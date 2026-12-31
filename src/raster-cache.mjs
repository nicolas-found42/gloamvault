// Canvas backing stores are a scarce resource on mobile WebKit. A lost raster
// is disposable artwork: rebuild it, or use the original vector painter.
const RC_STATE = new WeakMap();
function releaseRaster(canvas) {
  if (!canvas) return;
  try { canvas.width = 0; canvas.height = 0; } catch {}
  RC_STATE.delete(canvas);
}
function createRaster(width, height, forUrl = false) {
  let canvas = null;
  try {
    if (forUrl && typeof document !== 'undefined' && document.createElement) {
      canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
    } else if (typeof OffscreenCanvas !== 'undefined') canvas = new OffscreenCanvas(width, height);
    else if (typeof document !== 'undefined' && document.createElement) {
      canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
    }
    if (!canvas) return null;
    const context = canvas.getContext('2d');
    if (!context || context.isContextLost?.()) { releaseRaster(canvas); return null; }
    const state = { context, lost: false };
    RC_STATE.set(canvas, state);
    canvas.addEventListener?.('contextlost', () => { state.lost = true; });
    return canvas;
  } catch { releaseRaster(canvas); return null; }
}
function rasterUsable(canvas) {
  if (!canvas || !canvas.width || !canvas.height) return false;
  const state = RC_STATE.get(canvas);
  try { const context = state?.context || canvas.getContext('2d'); return !!context && !state?.lost && !context.isContextLost?.(); }
  catch { return false; }
}
function drawRaster(ctx, canvas, ...destination) {
  if (!rasterUsable(canvas)) return false;
  try { ctx.drawImage(canvas, ...destination); return true; }
  catch (error) {
    // A source can be lost between the check above and drawImage. Keep the
    // scene paintable without swallowing unrelated errors in vector painters.
    if (!['InvalidStateError', 'OperationError'].includes(error?.name)) throw error;
    releaseRaster(canvas); return false;
  }
}
