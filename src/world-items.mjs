// The same authored treasures in the pack, in the hand and lying on the stone.
// These are transparent object rasters, not inventory cards. Position, age and the
// contact shadow belong to the world; an item's silhouette and palette stay its own.

const wiRasterCache = new Map();
const wiWeaponBases = new Set(['knife', 'glaive', 'maul', 'censer', 'sickle', 'pike', 'brand']);
const wiProfiles = {
  knife: { width: 25, height: 21, turn: 0.12, grip: [3, 12], axis: -Math.PI / 4, span: 14 },
  glaive: { width: 30, height: 25, turn: -0.12, grip: [2, 13], axis: -Math.PI / 4, span: 17 },
  maul: { width: 29, height: 24, turn: 0.14, grip: [2, 13], axis: -Math.PI / 4, span: 16 },
  censer: { width: 25, height: 23, turn: -0.32, grip: [8, 1], axis: Math.PI / 2, span: 12 },
  guard: { width: 27, height: 22, turn: 0.12 },
  charm: { width: 22, height: 19, turn: -0.14 },
};

/** Stable display geometry. Nothing here affects collision or pickup distance. */
function worldItemPose(item) {
  const weapon = item && (item.slot === 'weapon' || wiWeaponBases.has(item.base));
  const base = item && item.base;
  const profile = wiProfiles[base] || wiProfiles[weapon ? 'glaive' : item && item.slot === 'guard' ? 'guard' : 'charm'];
  const id = item && Number.isFinite(item.uid) ? Math.abs(item.uid) : 1;
  return {
    key: iconKey(item),
    width: profile.width,
    height: profile.height,
    angle: profile.turn + ((id % 9) - 4) * 0.028,
    weapon: !!weapon,
  };
}

function wiSurface(item) {
  const key = iconKey(item) + '|' + ((item && item.rarity) || 'worn');
  if (wiRasterCache.has(key)) return wiRasterCache.get(key);
  let surface = null;
  if (typeof OffscreenCanvas !== 'undefined') surface = new OffscreenCanvas(ICON_SIZE, ICON_SIZE);
  else if (typeof document !== 'undefined' && document.createElement) {
    surface = document.createElement('canvas');
    surface.width = surface.height = ICON_SIZE;
  }
  if (!surface) return null;
  const pen = surface.getContext('2d');
  if (!pen) return null;
  drawIcon(pen, item, 0, 0, ICON_SIZE);
  // At most one tiny raster per authored silhouette/rarity, never one per dropped UID.
  if (wiRasterCache.size >= 256) wiRasterCache.delete(wiRasterCache.keys().next().value);
  wiRasterCache.set(key, surface);
  return surface;
}

function wiPaint(ctx, item, x, y, width, height) {
  const surface = wiSurface(item);
  if (surface) ctx.drawImage(surface, x, y, width, height);
  else {
    // A canvas-free context can still exercise every original palette run.
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(width / ICON_SIZE, height / ICON_SIZE);
    drawIcon(ctx, item, 0, 0, ICON_SIZE);
    ctx.restore();
  }
}

/**
 * Draw a physical treasure centred on its floor position. Time only moves the
 * restrained relic glint; it never makes armor or a maul float above the floor.
 * Pass {age: drop.t} for the brief landing, {accent:false} to omit rarity glints.
 */
function drawWorldItem(ctx, item, x, y, time = 0, options = {}) {
  if (!ctx || ![x, y].every(Number.isFinite)) return false;
  const pose = worldItemPose(item);
  const clock = Number.isFinite(time) ? time : 0;
  const age = Number.isFinite(options.age) ? Math.max(0, options.age) : 1;
  const settle = age < 0.32 ? Math.sin(Math.PI * Math.min(1, age / 0.32)) * 3 : 0;
  const scale = Number.isFinite(options.scale) ? Math.max(0.25, Math.min(3, options.scale)) : 1;
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.scale(scale, scale);
  ctx.imageSmoothingEnabled = false;

  // Tight dark contact and a softer cast shadow make the item sit on the tiles.
  ctx.fillStyle = 'rgba(2,2,7,0.23)';
  ctx.beginPath(); ctx.ellipse(2, 3, pose.width * 0.46, pose.height * 0.24, pose.angle, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(2,2,7,0.55)';
  ctx.beginPath(); ctx.ellipse(0, 2, pose.width * 0.3, pose.height * 0.16, pose.angle, 0, Math.PI * 2); ctx.fill();

  ctx.save();
  ctx.translate(0, -settle);
  ctx.rotate(pose.angle);
  wiPaint(ctx, item, -pose.width / 2, -pose.height / 2, pose.width, pose.height);
  ctx.restore();

  if (options.accent !== false && item && item.rarity !== 'worn') {
    const rarity = rarityColor(item.rarity);
    ctx.save();
    ctx.globalAlpha *= 0.36;
    ctx.fillStyle = rarity;
    ctx.fillRect(-pose.width * 0.27, pose.height * 0.3, 3, 1);
    ctx.fillRect(pose.width * 0.21, pose.height * 0.22, 2, 1);
    ctx.restore();
    if (item.rarity === 'named' || item.rarity === 'relic') {
      const glint = Math.max(0, Math.sin(clock * 2 + (item.uid || 0)) - 0.86) / 0.14;
      if (glint > 0) {
        ctx.save(); ctx.globalAlpha *= glint * 0.7;
        ctx.fillStyle = '#fff0ce';
        ctx.fillRect(3, -6 - settle, 1, 4);
        ctx.fillRect(2, -5 - settle, 3, 1);
        ctx.restore();
      }
    }
  }
  ctx.restore();
  return true;
}

/**
 * Draw matching held art with its grip at (x,y), facing along angle. Existing
 * combat animation supplies that attachment and length; hit geometry is untouched.
 * Censers use the top chain attachment. Returns false for non-weapons.
 */
function drawHeldItem(ctx, item, x, y, angle, length = 25) {
  if (!ctx || !item || !(item.slot === 'weapon' || wiWeaponBases.has(item.base))) return false;
  if (![x, y, angle, length].every(Number.isFinite)) return false;
  const profile = wiProfiles[item.base] || wiProfiles.glaive;
  const scale = Math.max(0.25, Math.min(6, length / profile.span));
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle - profile.axis);
  ctx.scale(scale, scale);
  ctx.imageSmoothingEnabled = false;
  wiPaint(ctx, item, -profile.grip[0], -profile.grip[1], ICON_SIZE, ICON_SIZE);
  ctx.restore();
  return true;
}
