// A small spell vocabulary, shared by combat, the trainer and save recovery.
// Casting uses cooldowns, never the flame that already controls life and sight.
const SPELLS = Object.freeze({
  ember: Object.freeze({
    id: 'ember', name: 'Ember Lance', role: 'Strike', short: 'Lance',
    description: 'A piercing lance of fire. It passes through up to three enemies and leaves them burning.',
    cooldown: 4.5, color: '#ffaf59', castcolor: '#ffaf59',
    damage: 22, damageScale: 0.65, speed: 420, range: 350,
    pierce: 3, burn: 5, burnDuration: 3,
    lesson: 'Line up a group. The flame keeps travelling after its first hit.',
  }),
  binding: Object.freeze({
    id: 'binding', name: 'Binding Sigil', role: 'Control', short: 'Bind',
    description: 'Inscribe a broad violet seal. Enemies crossing it move slowly, giving you room to reposition.',
    cooldown: 8, color: '#c3a0f0', castcolor: '#c3a0f0',
    duration: 3.5, radius: 76, range: 140, slow: 0.45,
    lesson: 'Place it across an approach, then step out of the enemy’s attack.',
  }),
  ward: Object.freeze({
    id: 'ward', name: 'Wick Ward', role: 'Protect', short: 'Ward',
    description: 'Gather a brief shell of candlelight. It absorbs a finite amount of damage before breaking.',
    cooldown: 11, color: '#f1daa0', castcolor: '#f1daa0',
    duration: 3.2, absorb: 28,
    lesson: 'Raise it before an impact. It protects a moment, not an entire fight.',
  }),
});

function normaliseSpell(id) {
  return typeof id === 'string' && Object.hasOwn(SPELLS, id) ? id : 'ember';
}

/** A modest link to equipment makes a spell useful on an established character. */
function spellDamage(id, weaponDamage = 0) {
  const spell = SPELLS[normaliseSpell(id)];
  if (!spell.damage) return 0;
  const weapon = Number.isFinite(weaponDamage) ? Math.max(0, weaponDamage) : 0;
  return Math.round(spell.damage + weapon * spell.damageScale);
}

/** Resolve only this hit. Remaining damage still follows the normal hurt path. */
function resolveWardHit(ward, incoming) {
  const damage = Number.isFinite(incoming) ? Math.max(0, incoming) : 0;
  const amount = typeof ward === 'number' ? ward : ward && ward.amount;
  const remaining = Number.isFinite(amount) ? Math.max(0, amount) : 0;
  const absorbed = Math.min(remaining, damage);
  return { absorbed, damage: damage - absorbed, remaining: remaining - absorbed };
}

/** Binding changes movement only; it cannot repeatedly cancel a committed strike. */
function bindingMultiplier(effect, now = 0) {
  if (!effect || !Number.isFinite(now) || !Number.isFinite(effect.until) || effect.until <= now) return 1;
  const slow = Number.isFinite(effect.slow) ? effect.slow : SPELLS.binding.slow;
  return Math.max(0.25, Math.min(1, slow));
}
