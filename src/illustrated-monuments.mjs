// Original painted architectural triptych generated for Gloamvault, 15 November 2026.
// One shared compressed image; room caches contain only their own scaled monument.
// No network fetch and no changes to the collision map or landmark coordinates.
const MONUMENT_SOURCE = '__ASSET_DATA_URI__:assets/illustrated-monuments.webp';
const MONUMENT_FRAMES = [[166, 4, 384, 716], [810, 4, 553, 715], [1559, 13, 546, 706]];
let monumentImage = null, monumentReady = false, monumentStarted = false;
function preloadIllustratedMonuments() {
  if (monumentStarted || typeof Image === 'undefined') return;
  monumentStarted = true;
  monumentImage = new Image();
  monumentImage.onload = () => { monumentReady = true; };
  monumentImage.src = MONUMENT_SOURCE;
  if (monumentImage.complete && monumentImage.naturalWidth) monumentReady = true;
}
function illustratedMonumentsVersion() { return monumentReady ? 1 : 0; }
function paintIllustratedMonument(ctx, kind, x, y, height = 190, maxWidth = 146) {
  preloadIllustratedMonuments();
  if (!monumentReady) return false;
  const index = kind === 'bell' ? 1 : kind === 'furnace' ? 2 : 0;
  const [sx, sy, sw, sh] = MONUMENT_FRAMES[index];
  const scale = Math.min(height / sh, maxWidth / sw), width = sw * scale, h = sh * scale;
  ctx.save(); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(monumentImage, sx, sy, sw, sh, x - width / 2, y - h, width, h);
  ctx.restore(); return true;
}
preloadIllustratedMonuments();
