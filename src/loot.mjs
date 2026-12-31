// A deliberately dropped item must be left behind before auto-pickup re-arms.
// Anchor to the player's drop position, not the item's short landing animation.
function canCollectDrop(drop, player, pickupRadius) {
  if (drop.gone || drop.t < 0.35) return false;
  if (drop.leaveBeforePickup) {
    if (Math.hypot(player.x - drop.dropOrigin.x, player.y - drop.dropOrigin.y) <= pickupRadius + 16) return false;
    drop.leaveBeforePickup = false;
  }
  return Math.hypot(drop.x - player.x, drop.y - player.y) <= pickupRadius;
}

// Only newly found random equipment uses expedition pacing. Explicit discovery
// and campaign rarity/slot contracts, existing items and saves remain untouched.
const EXPEDITION_WEIGHTS = {
  enemy: [[78, 20, 2, 0], [67, 27, 6, 0], [57, 31, 11, 1]],
  chest: [[64, 32, 4, 0], [48, 40, 11, 1], [35, 44, 18, 3]],
  vault: [[25, 65, 10, 0], [12, 62, 24, 2], [5, 50, 39, 6]],
  // One marked leader pays one guaranteed Fine-or-better piece. This stays
  // below the boss trophy while making the optional encounter worth noticing.
  elite: [[0, 55, 45, 0], [0, 35, 60, 5], [0, 20, 65, 15]],
  boss:  [[0, 0, 100, 0], [0, 0, 90, 10], [0, 0, 75, 25]],
};
const LOOT_LEVEL_BONUS = Object.freeze({ enemy:0, chest:1, vault:2, elite:2, boss:3, discovery:2 });
const LOOT_tier = depth => {
  const value = typeof depth === 'number' || typeof depth === 'string' ? Number(depth) : 1;
  return Number.isFinite(value) ? Math.max(1, Math.min(3, Math.floor(value))) : 1;
};

/** New treasure follows the chosen region and source, not character level.
 * Ordinary enemies in the three acts roll at levels 2/5/8; chests, vaults and
 * bosses add 1/2/3. Elites and discoveries use the vault band; discoveries retain authored
 * rarity and slot. Shops and explicit item recipes keep their separate rules.
 * Long Vigil changes healing, not enemy stats, so it grants no invented bonus.
 */
function expeditionItemLevel({ source = 'enemy', depth = 1 } = {}) {
  const tier = LOOT_tier(depth);
  const bonus = Object.hasOwn(LOOT_LEVEL_BONUS, source) ? LOOT_LEVEL_BONUS[source] : 0;
  return Math.max(1, Math.min(12, 2 + (tier - 1) * 3 + bonus));
}

function expeditionLootCount(source, depth = 1) {
  // Three caches already make a hidden vault a substantial reward. No nine-item
  // jackpots on the first floor; later caches can yield a second piece.
  return source === 'vault' && depth >= 3 ? 2 : 1;
}
function generateExpeditionLoot(rng, { source = 'enemy', depth = 1 } = {}) {
  const tier = LOOT_tier(depth);
  const pacedSource = Object.hasOwn(EXPEDITION_WEIGHTS, source) ? source : 'enemy';
  const weights = EXPEDITION_WEIGHTS[pacedSource][tier - 1];
  const rarities = ['worn', 'fine', 'rare', 'relic'];
  const rarity = rng.weighted(rarities, id => weights[rarities.indexOf(id)]);
  // Old callers may still supply level; it deliberately has no effect here.
  const level = expeditionItemLevel({source:pacedSource, depth:tier});
  // Explicit slot also suppresses generateItem's unrelated random named roll.
  const slot = rollEquipmentSlot(rng, level);
  return generateItem(rng, { rarity, slot, level });
}
