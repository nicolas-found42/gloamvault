// Elite packs: one marked leader among bodies a room already holds.
// Pure: no spawning, no drawing, no saving. The game owns light sampling,
// nameplates, drops and persistence; this module only decides and bounds.
// Fairness contract: an elite never gains immunity, a new attack, or a
// shorter tell. Only health, movement and damage change, within fixed caps.

const ELITE_BLOCKED_ROLES = Object.freeze(['lesson', 'threshold', 'entry', 'boss']);
const ELITE_BLOCKED_ROOMS = Object.freeze(['threshold', 'warden']);
const ELITE_BLOCKED_KINDS = Object.freeze(['warden']);
// Sturdier bodies make clearer leaders; every ordinary kind remains possible.
const ELITE_LEADER_WEIGHT = Object.freeze({ sentinel: 4, husk: 3, cantor: 2, wisp: 2, skitter: 1 });
const ELITE_MAX_MINIONS = 4;
const ELITE_LIMITS = Object.freeze({ hp: [1, 1.75], speed: [0.75, 1.2], damage: [1, 1.25] });
// Timing and geometry an elite must inherit unchanged from its base identity.
const ELITE_TELL_KEYS = Object.freeze(['windup', 'strike', 'recover', 'reach', 'arc', 'lunge', 'startRange', 'keep', 'aggro', 'r']);

const ELITE_MODIFIERS = Object.freeze({
  waxbound: Object.freeze({
    id: 'waxbound', name: 'Waxbound', color: '#e9d6a4', aura: 'wax',
    hp: 1.6, speed: 0.82, damage: 1, lightSensitive: false,
    description: 'Sealed in old wax: far harder to put down, slower to reach you.',
  }),
  lampless: Object.freeze({
    id: 'lampless', name: 'Lampless', color: '#8f7fc4', aura: 'gloom',
    hp: 1, speed: 1, damage: 1, lightSensitive: true,
    // Full pressure in darkness, none once the body stands in half light or better.
    darkSpeed: 1.18, darkDamage: 1.25, litAt: 0.5,
    description: 'Bolder where the light fails: quicker and crueller in the dark, ordinary beside a lit lamp.',
  }),
});
const ELITE_MODIFIER_IDS = Object.freeze(Object.keys(ELITE_MODIFIERS));

const ELITE_clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));
const ELITE_round = (value) => Math.round(value * 1000) / 1000;
function ELITE_draw(rng) {
  const value = typeof rng === 'function' ? Number(rng()) : 0;
  return Number.isFinite(value) ? ELITE_clamp(value, 0, 0.999999) : 0;
}
function ELITE_depth(depth) { return ELITE_clamp(Math.floor(Number(depth) || 1), 1, 3); }

/** Accepts an id, a modifier object, or a rolled pack; anything else is no modifier. */
function eliteModifier(value) {
  const id = typeof value === 'string' ? value : value?.modifier?.id || (typeof value?.modifier === 'string' ? value.modifier : value?.id);
  return Object.prototype.hasOwnProperty.call(ELITE_MODIFIERS, id) ? ELITE_MODIFIERS[id] : null;
}

/** May this room hold an elite pack at all? Needs a leader and at least one companion. */
function eliteEligible({ roomId, kinds, role } = {}) {
  if (ELITE_BLOCKED_ROLES.includes(role) || ELITE_BLOCKED_ROOMS.includes(roomId)) return false;
  if (!Array.isArray(kinds) || kinds.some((kind) => ELITE_BLOCKED_KINDS.includes(kind))) return false;
  return kinds.filter((kind) => ELITE_LEADER_WEIGHT[kind] > 0).length >= 2;
}

/**
 * Marks one existing body as leader. `kinds` lists the room's bodies in spawn
 * order; the indices returned refer to that same list. Returns null for an
 * ineligible room. Always consumes exactly two draws when eligible, so callers
 * can reason about the stream. Choosing which room (one per floor) is the caller's.
 */
function rollElitePack(rng, { depth = 1, roomId = '', kinds = [], role = '' } = {}) {
  if (!eliteEligible({ roomId, kinds, role })) return null;
  const candidates = kinds.map((kind, index) => ({ kind, index, weight: ELITE_LEADER_WEIGHT[kind] || 0 })).filter((c) => c.weight > 0);
  const total = candidates.reduce((sum, c) => sum + c.weight, 0);
  let roll = ELITE_draw(rng) * total, leader = candidates[candidates.length - 1];
  for (const c of candidates) { roll -= c.weight; if (roll < 0) { leader = c; break; } }
  const modifier = ELITE_MODIFIERS[ELITE_MODIFIER_IDS[Math.floor(ELITE_draw(rng) * ELITE_MODIFIER_IDS.length)]];
  const minionIndices = candidates.filter((c) => c.index !== leader.index).slice(0, ELITE_MAX_MINIONS).map((c) => c.index);
  const tier = ELITE_depth(depth);
  return {
    roomId: String(roomId), depth: tier, modifier: modifier.id,
    leaderIndex: leader.index, leaderKind: leader.kind, minionIndices,
    reward: eliteReward(modifier, { depth: tier }),
  };
}

/**
 * Multipliers for a marked leader. `light` is the game's 0..1 sample at the
 * body (0 dark, 1 fully lit). Unknown or missing light counts as lit, so a
 * sampling fault can only make the fight easier. Same inputs, same answer.
 */
function eliteMultipliers(modifier, { light = 1 } = {}) {
  const m = eliteModifier(modifier);
  if (!m) return { hp: 1, speed: 1, damage: 1, pressure: 0 };
  let speed = m.speed, damage = m.damage, pressure = 0;
  if (m.lightSensitive) {
    const lit = Number.isFinite(light) ? ELITE_clamp(light, 0, 1) : 1;
    pressure = ELITE_clamp((m.litAt - lit) / m.litAt, 0, 1);
    speed = 1 + (m.darkSpeed - 1) * pressure;
    damage = 1 + (m.darkDamage - 1) * pressure;
  }
  return {
    hp: ELITE_round(ELITE_clamp(m.hp, ...ELITE_LIMITS.hp)),
    speed: ELITE_round(ELITE_clamp(speed, ...ELITE_LIMITS.speed)),
    damage: ELITE_round(ELITE_clamp(damage, ...ELITE_LIMITS.damage)),
    pressure: ELITE_round(pressure),
  };
}

/**
 * A leader's stats from its base identity (an ENCOUNTER_ENEMIES entry, or that
 * entry after depth scaling). Only hp, speed and dmg change; every tell and
 * reach value is carried over untouched. The base object is never mutated.
 */
function eliteStats(baseStats, modifier, { light = 1 } = {}) {
  const base = baseStats && typeof baseStats === 'object' ? baseStats : {};
  const out = { ...base };
  const m = eliteModifier(modifier);
  if (!m) return out;
  const mul = eliteMultipliers(m, { light });
  if (Number.isFinite(base.hp)) out.hp = Math.max(1, Math.round(base.hp * mul.hp));
  if (Number.isFinite(base.speed)) out.speed = Math.max(1, Math.round(base.speed * mul.speed));
  if (Number.isFinite(base.dmg)) out.dmg = Math.max(1, Math.round(base.dmg * mul.damage));
  for (const key of ELITE_TELL_KEYS) if (key in base) out[key] = base[key];
  out.elite = m.id;
  return out;
}

/** Nameplate and tint data. `pressure` (0..1) lets a Lampless aura swell in the dark. */
function eliteVisual(modifier, { baseName = '', light = 1 } = {}) {
  const m = eliteModifier(modifier);
  if (!m) return null;
  const name = String(baseName || '').trim();
  return {
    id: m.id, name: m.name, color: m.color, aura: m.aura, description: m.description,
    nameplate: name ? m.name + ' ' + name : m.name,
    pressure: eliteMultipliers(m, { light }).pressure,
  };
}

/**
 * What the leader's fall promises: a richer source tier, never a guaranteed
 * upgrade over worn gear. The loot lane maps `source`/`tier` to its own tables.
 */
function eliteReward(modifier, { depth = 1 } = {}) {
  const m = eliteModifier(modifier);
  if (!m) return null;
  const tier = ELITE_depth(depth);
  return {
    source: 'elite', tier, modifier: m.id, drops: 1, guaranteed: true,
    minRarity: 'fine', luck: ELITE_round(0.3 + 0.05 * (tier - 1)),
    promise: 'A richer find than the room alone would give. It may not beat what you wear.',
  };
}

