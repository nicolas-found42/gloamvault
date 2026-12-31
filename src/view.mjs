// Presentation preferences are separate from characters and expedition saves.
const VIEW_PREFERENCE_KEY = 'gloamvault.view.v1';
const VIEW_DISTANCES = ['far', 'wide', 'near'];
function viewDistanceLabel(distance) {
  return distance === 'far' ? 'Wider' : distance === 'wide' ? 'Original' : 'Closer';
}
function loadViewDistance(storage) {
  try { const saved = storage?.getItem(VIEW_PREFERENCE_KEY); return VIEW_DISTANCES.includes(saved) ? saved : 'near'; }
  catch { return 'near'; }
}
function saveViewDistance(storage, distance) {
  if (!VIEW_DISTANCES.includes(distance)) return false;
  try { if (!storage) return false; storage.setItem(VIEW_PREFERENCE_KEY, distance); return true; }
  catch { return false; }
}
function gameViewScale(width, height, { camp = false, distance = 'near' } = {}) {
  const w = Number.isFinite(width) && width > 0 ? width : 1;
  const h = Number.isFinite(height) && height > 0 ? height : 1;
  const base = Math.max(.95, Math.min(2.6, Math.sqrt(w * h) / 430));
  if (camp) return base;
  if (distance === 'far') return base * .78;
  if (distance === 'wide') return base;
  // Never crop the short world dimension below256 units unless Wide already
  // shows less. Portrait and landscape receive the same conservative cap.
  return base * Math.min(1.25, Math.max(1, Math.min(w, h) / base / 256));
}
function courtViewBias(height, scale, distance = 'near') {
  if (distance === 'wide') return 36;
  if (!Number.isFinite(height) || !Number.isFinite(scale) || scale <= 0) return 0;
  // Keep the familiar raised court view only where there is room. Map-edge
  // camera clamps and HUD overlays require their own visibility checks.
  return Math.min(36, Math.max(0, height / scale / 2 - 128));
}
