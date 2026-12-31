// The item hunt: bases, rarities, affixes, uniques, and the rolled stats they produce.
// Pure: everything here takes an rng and returns plain data, so it can be tested in Node.

const SLOTS = ['weapon', 'guard', 'charm', 'ring', 'amulet'];

const RARITY = {
  worn: { id: 'worn', name: 'Worn', color: '#b9b0a0', glow: 0, affixes: 0, weight: 58 },
  fine: { id: 'fine', name: 'Fine', color: '#86c9a4', glow: 16, affixes: 1, weight: 27 },
  rare: { id: 'rare', name: 'Rare', color: '#7fb0ff', glow: 24, affixes: 2, weight: 12 },
  relic: { id: 'relic', name: 'Relic', color: '#ffb45a', glow: 34, affixes: 3, weight: 3 },
  named: { id: 'named', name: 'Named', color: '#ff7a3d', glow: 44, affixes: 0, weight: 0 },
};
const RARITY_ORDER = ['worn', 'fine', 'rare', 'relic', 'named'];

// Weapons differ in how they feel, not only in their numbers.
const WEAPONS = {
  knife: { base: 'knife', slot: 'weapon', name: 'Knife', kind: 'melee', dmg: 11, swing: 0.30, reach: 34, arc: 1.5, knock: 70, stagger: false, light: 0, blade: 11 },
  glaive: { base: 'glaive', slot: 'weapon', name: 'Glaive', kind: 'melee', dmg: 21, swing: 0.42, reach: 58, arc: 2.2, knock: 130, stagger: true, light: 8, blade: 30 },
  maul: { base: 'maul', slot: 'weapon', name: 'Maul', kind: 'melee', dmg: 33, swing: 0.62, reach: 46, arc: 2.7, knock: 230, stagger: true, light: -10, blade: 20 },
  censer: { base: 'censer', slot: 'weapon', name: 'Censer', kind: 'ranged', dmg: 13, swing: 0.52, reach: 250, arc: 0.3, knock: 45, stagger: false, light: 12, blade: 13 },
};
const GUARDS = {
  cowl: { base: 'cowl', slot: 'guard', name: 'Cowl', flame: 10, light: 6 },
  mail: { base: 'mail', slot: 'guard', name: 'Mail', flame: 26, light: -4 },
  cloak: { base: 'cloak', slot: 'guard', name: 'Cloak', flame: 14, move: 0.06 },
  mantle: { base: 'mantle', slot: 'guard', name: 'Mantle', flame: 12, light: 12 },
};
const CHARMS = {
  token: { base: 'token', slot: 'charm', name: 'Token' },
  sigil: { base: 'sigil', slot: 'charm', name: 'Sigil' },
  knot: { base: 'knot', slot: 'charm', name: 'Knot' },
  bell: { base: 'bell', slot: 'charm', name: 'Bell', pickup: 12 },
};
const JEWELRY = {
  band: { base: 'band', slot: 'ring', name: 'Pilgrim Ring', pickup: 3 },
  pendant: { base: 'pendant', slot: 'amulet', name: 'Vigil Amulet', light: 3 },
};
const BASES = { ...WEAPONS, ...GUARDS, ...CHARMS, ...JEWELRY };
const BASE_MOD_KEYS = ['flame', 'light', 'move', 'pickup'];

// Affixes change how a run plays, not just a number on a sheet.
const AFFIXES = [
  { id: 'keen', word: 'Keen', where: 'pre', slots: ['weapon'], roll: (r, lv) => ({ dmgMul: 0.12 + 0.04 * lv * r.range(0.6, 1.2) }), text: (v) => `+${Math.round(v.dmgMul * 100)}% damage` },
  { id: 'cruel', word: 'Cruel', where: 'pre', slots: ['weapon'], roll: (r, lv) => ({ crit: 0.06 + 0.02 * lv * r.range(0.5, 1.1) }), text: (v) => `${Math.round(v.crit * 100)}% chance to hit double` },
  { id: 'quick', word: 'Quick', where: 'pre', slots: ['weapon'], roll: (r, lv) => ({ swingMul: -(0.08 + 0.02 * lv * r.range(0.5, 1)) }), text: (v) => `${Math.round(-v.swingMul * 100)}% faster swing` },
  { id: 'long', word: 'Long', where: 'pre', slots: ['weapon'], roll: (r, lv) => ({ reach: 6 + 2 * lv * r.range(0.5, 1.2) }), text: (v) => `+${Math.round(v.reach)} reach` },
  { id: 'heavy', word: 'Heavy', where: 'pre', slots: ['weapon'], roll: (r, lv) => ({ knock: 50 + 14 * lv * r.range(0.6, 1.2), dmg: 2 + lv * r.range(0.4, 1) }), text: (v) => `+${Math.round(v.knock)} knockback, +${Math.round(v.dmg)} damage` },
  { id: 'lantern', word: 'the Lantern', where: 'suf', slots: ['weapon', 'guard', 'charm'], roll: (r, lv) => ({ light: 12 + 3 * lv * r.range(0.6, 1.3) }), text: (v) => `+${Math.round(v.light)} light` },
  { id: 'embers', word: 'Embers', where: 'suf', slots: ['weapon', 'charm'], roll: (r, lv) => ({ burn: 3 + 1.4 * lv * r.range(0.6, 1.2) }), text: (v) => `sets enemies burning for ${Math.round(v.burn)}` },
  { id: 'thirst', word: 'Thirst', where: 'suf', slots: ['weapon', 'charm'], roll: (r, lv) => ({ drink: 1 + 0.5 * lv * r.range(0.6, 1.2) }), text: (v) => `leeches up to ${Math.round(v.drink)} flame per weapon hit` },
  { id: 'vigil', word: 'Vigil', where: 'suf', slots: ['guard', 'charm'], roll: (r, lv) => ({ flame: 12 + 5 * lv * r.range(0.6, 1.2) }), text: (v) => `+${Math.round(v.flame)} max flame` },
  { id: 'swiftness', word: 'Swiftness', where: 'suf', slots: ['guard', 'charm'], roll: (r, lv) => ({ move: 0.05 + 0.015 * lv * r.range(0.5, 1.1) }), text: (v) => `+${Math.round(v.move * 100)}% move speed` },
  { id: 'fleet', word: 'the Fleet', where: 'suf', slots: ['guard', 'charm'], roll: (r, lv) => ({ dodgeCd: -(0.12 + 0.04 * lv * r.range(0.5, 1.1)) }), text: (v) => `${Math.round(-v.dodgeCd * 100)}% faster dodge recovery` },
  { id: 'grasping', word: 'Grasping', where: 'suf', slots: ['guard', 'charm'], roll: (r, lv) => ({ pickup: 14 + 4 * lv * r.range(0.5, 1.2) }), text: (v) => `+${Math.round(v.pickup)} pickup range` },
  { id: 'nightfall', word: 'Nightfall', where: 'suf', slots: ['weapon', 'charm'], roll: (r, lv) => ({ darkMul: 0.3 + 0.08 * lv * r.range(0.6, 1.2), light: -14 }), text: (v) => `+${Math.round(v.darkMul * 100)}% damage in darkness, -14 light` },
];
const AFFIX_BY_ID = Object.fromEntries(AFFIXES.map((a) => [a.id, a]));

// Hand-made items worth hunting for. Their special powers are defined by relics.mjs.
const NAMED = [
  {
    id: 'ember-glaive', base: 'glaive', name: 'Ember Glaive', rarity: 'named',
    flavour: 'Forged for a vigil that was never kept.',
    mods: { dmg: 9, light: 26, burn: 7, alwaysStagger: true },
    lines: ['+9 damage', '+26 light', 'sets enemies burning for 7', 'breaks an enemy wind-up'],
  },
  {
    id: 'widows-tithe', base: 'knife', name: "Widow's Tithe", rarity: 'named',
    flavour: 'It takes a little back from everything it touches.',
    mods: { swingMul: -0.22, drink: 3, flame: -18, crit: 0.1 },
    lines: ['22% faster swing', 'leeches up to 3 flame per weapon hit', '10% chance to hit double', '-18 max flame'],
  },
  {
    id: 'long-night', base: 'maul', name: 'The Long Night', rarity: 'named',
    flavour: 'Carried by someone who stopped needing the light.',
    mods: { light: -34, darkMul: 0.9, knock: 140, dmg: 6 },
    lines: ['-34 light', '+90% damage in darkness', '+140 knockback', '+6 damage'],
  },
  {
    id: 'vesper-bell', base: 'bell', name: 'Vesper Bell', rarity: 'named',
    flavour: 'Rung at dusk to call the lamps in. It remembers every blow that missed.',
    mods: { pickup: 12, light: -10 },
    lines: ['+12 pickup range', '-10 light'],
  },
  {
    id: 'lampwrights-coat', base: 'mantle', name: "Lampwright's Coat", rarity: 'named',
    flavour: 'Not a drop of light was ever wasted in its keeping.',
    mods: { flame: 18, light: 14, move: -0.04 },
    lines: ['+18 max flame', '+14 light', '-4% move speed'],
  },
];

let nextId = 1;
function resetItemIds(n = 1) { nextId = n; }
/** Loading merchant stock can raise the allocator, but must never rewind IDs already used in a run. */
function reserveItemIdsAbove(n = 0) {
  if (Number.isFinite(n)) nextId = Math.max(nextId, Math.floor(n) + 1);
}

function rollRarity(rng, luck = 0) {
  const pool = ['worn', 'fine', 'rare', 'relic'];
  return rng.weighted(pool, (id) => {
    const w = RARITY[id].weight;
    return id === 'worn' ? Math.max(6, w - luck * 22) : w * (1 + luck * (RARITY_ORDER.indexOf(id) * 0.5));
  });
}

function makeNamed(id) {
  const spec = NAMED.find((n) => n.id === id);
  if (!spec) throw new Error('no named item ' + id);
  const base = BASES[spec.base];
  return { uid: nextId++, base: spec.base, slot: base.slot, rarity: 'named', named: spec.id, name: spec.name, flavour: spec.flavour, affixes: [], mods: { ...spec.mods }, lines: spec.lines.slice(), level: 1 };
}

/** Rolls one item. `luck` (0..1) pushes rarity up; `slot` and `base` force a kind. */
function rollEquipmentSlot(rng, level = 1) {
  const slots = level >= 4 ? SLOTS : ['weapon', 'guard', 'charm'];
  return rng.weighted(slots, s => s === 'weapon' ? 5 : s === 'guard' ? 3 : level < 4 ? 2 : s === 'charm' ? 1 : .5);
}

function generateItem(rng, opts = {}) {
  const level = Math.max(1, Math.min(99, Number.isFinite(opts.level) ? Math.floor(opts.level) : 1));
  // New rolls stop growing at the current adventure's upper band. Saved rolls retain their stats.
  const rollLevel = Math.min(12, level);
  const luck = opts.luck || 0;
  if (opts.named) return makeNamed(opts.named);
  if (!opts.base && !opts.slot && rng.chance(Math.min(0.06, 0.012 + luck * 0.05))) {
    return makeNamed(rng.pick(NAMED).id);
  }
  // A forced base decides its own slot; rolling one for it could put a maul in the guard slot.
  // Jewelry shares the old accessory allocation rather than adding more drops.
  // It appears from item level four; forced recipes remain available for tests/rewards.
  const slot = opts.slot || (opts.base && BASES[opts.base] ? BASES[opts.base].slot : rollEquipmentSlot(rng, level));
  const pool = Object.values(BASES).filter((b) => b.slot === slot);
  const base = opts.base ? BASES[opts.base] : rng.pick(pool);
  const rarity = opts.rarity || rollRarity(rng, luck);
  const count = RARITY[rarity].affixes;
  const jewelry = slot === 'ring' || slot === 'amulet';
  const usable = rng.shuffle(AFFIXES.filter(a => jewelry ? ['lantern','grasping','fleet'].includes(a.id) : a.slots.includes(slot)));
  const chosen = [];
  for (const a of usable) {
    if (chosen.length >= count) break;
    if (a.where === 'pre' && chosen.some((c) => AFFIX_BY_ID[c.id].where === 'pre' && chosen.length >= 2)) continue;
    const rolled = a.roll(rng, rollLevel);
    // Utility, not another full-strength combat multiplier. Existing saved rolls are untouched.
    const values = jewelry ? Object.fromEntries(Object.entries(rolled).map(([key,value]) => [key, value * .35])) : rolled;
    chosen.push({ id: a.id, v: values });
  }
  const mods = {};
  for (const c of chosen) for (const [k, v] of Object.entries(c.v)) mods[k] = (mods[k] || 0) + v;
  for (const key of BASE_MOD_KEYS) {
    // Weapon light already belongs to its weapon base in deriveStats. Older saved rolls stay intact.
    if (key === 'light' && slot === 'weapon') continue;
    if (base[key]) mods[key] = (mods[key] || 0) + base[key];
  }
  const pre = chosen.find((c) => AFFIX_BY_ID[c.id].where === 'pre');
  const suf = chosen.find((c) => AFFIX_BY_ID[c.id].where === 'suf');
  const name = [pre ? AFFIX_BY_ID[pre.id].word : '', base.name, suf ? 'of ' + AFFIX_BY_ID[suf.id].word : ''].filter(Boolean).join(' ');
  return {
    uid: nextId++, base: base.base, slot, rarity, name, level,
    affixes: chosen, mods,
    lines: chosen.map((c) => AFFIX_BY_ID[c.id].text(c.v)),
  };
}

const ZERO = { dmg: 0, dmgMul: 0, swingMul: 0, reach: 0, arc: 0, knock: 0, light: 0, flame: 0, move: 0, drink: 0, burn: 0, crit: 0, darkMul: 0, dodgeCd: 0, pickup: 0 };

/** Rolls equipped items plus level picks into the numbers the game actually runs on. */
function deriveStats(equipped, picks = {}) {
  const m = { ...ZERO };
  for (const slot of SLOTS) {
    const it = equipped[slot];
    if (!it) continue;
    for (const [k, v] of Object.entries(it.mods || {})) if (k in m) m[k] += v;
  }
  const weapon = equipped.weapon;
  const w = WEAPONS[weapon?.base] || WEAPONS.knife;
  const alwaysStagger = !!(weapon && weapon.mods && weapon.mods.alwaysStagger);
  const lv = picks || {};
  return {
    weaponName: weapon ? weapon.name : w.name,
    kind: w.kind,
    base: w.base,
    blade: w.blade,
    rarity: weapon ? weapon.rarity : 'worn',
    dmg: Math.max(1, Math.round((w.dmg + m.dmg + (lv.dmg || 0) * 3) * (1 + m.dmgMul))),
    swing: Math.max(0.14, w.swing * (1 + m.swingMul)),
    reach: w.reach + m.reach,
    arc: w.arc,
    knock: w.knock + m.knock,
    stagger: w.stagger || alwaysStagger,
    maxFlame: Math.max(30, Math.round(100 + m.flame + (lv.flame || 0) * 18)),
    light: Math.max(44, Math.round(104 + w.light + m.light + (lv.light || 0) * 16)),
    move: 118 * (1 + m.move + (lv.move || 0) * 0.05),
    drink: Math.max(0, Math.min(3, m.drink)), // shared leech burst cap; saved rolls are unchanged
    burn: m.burn,
    crit: m.crit,
    darkMul: m.darkMul,
    dodgeCd: Math.max(0.3, 1.1 * (1 + m.dodgeCd)),
    pickup: 18 + m.pickup,
  };
}

/** A single number for "is this better", used only to sort and to mark an upgrade. */
function itemScore(item) {
  if (!item) return 0;
  const m = item.mods || {};
  const w = WEAPONS[item.base];
  let s = w ? w.dmg / Math.max(0.2, w.swing) * 0.4 : 0;
  s += (m.dmg || 0) * 2 + (m.dmgMul || 0) * 40 + (m.flame || 0) * 0.8 + (m.light || 0) * 0.5;
  s += (m.drink || 0) * 6 + (m.burn || 0) * 2.5 + (m.crit || 0) * 70 + (m.darkMul || 0) * 18;
  s += (m.reach || 0) * 0.8 + (m.knock || 0) * 0.04 + (m.move || 0) * 60;
  // Collecting coins, oil and dropped gear is useful convenience, but should not
  // outrank damage or survival. Keep its score small even on unusually large rolls;
  // this bound affects guidance only, never the item's actual pickup radius.
  s += Math.max(-50, Math.min(50, m.pickup || 0)) * 0.04;
  s += -(m.swingMul || 0) * 60 - (m.dodgeCd || 0) * 30;
  return Math.round(s);
}

function rarityColor(id) { return (RARITY[id] || RARITY.worn).color; }
function rarityGlow(id) { return (RARITY[id] || RARITY.worn).glow; }

const VALUE_BASE = { worn: 8, fine: 45, rare: 120, relic: 300 };
const VALUE_NAMED = 600;
const valueBound = (value, lo, hi) => Math.max(lo, Math.min(hi, value));

/** Relative quality within a rolled affix's supported band, for readable in-game gold prices. */
function affixQuality(affix, level = 1) {
  const spec = affix && AFFIX_BY_ID[affix.id];
  if (!spec || !affix.v || typeof affix.v !== 'object') return 0;
  const lv = valueBound(Number.isFinite(level) ? level : 1, 1, 12);
  const low = spec.roll({ range: (lo) => lo }, lv);
  const high = spec.roll({ range: (_lo, hi) => hi }, lv);
  for (const key of Object.keys(low)) {
    const span = high[key] - low[key], actual = affix.v[key];
    if (span && Number.isFinite(actual)) return valueBound((actual - low[key]) / span, 0, 1);
  }
  return 0.5;
}

/** A bounded treasure valuation; buying/selling margins are applied by economy.mjs. */
function itemValue(item) {
  if (!item || !BASES[item.base] || BASES[item.base].slot !== item.slot) return 0;
  if (item.rarity === 'named') return VALUE_NAMED;
  const level = valueBound(Number.isFinite(item.level) ? item.level : 1, 1, 30);
  const affixes = Array.isArray(item.affixes) ? item.affixes : [];
  const quality = affixes.length ? affixes.reduce((sum, affix) => sum + affixQuality(affix, level), 0) / affixes.length : 0;
  return Math.max(1, Math.round((VALUE_BASE[item.rarity] || VALUE_BASE.worn) * (1 + 0.06 * (level - 1)) * (1 + quality * 0.4)));
}
