// Relic event decisions are pure. The game owns animation, damage and saving;
// every effect carries the limits/provenance its combat integration must honor.
const RELIC_POWERS = Object.freeze({
  emberMoth: Object.freeze({
    id: 'ember-moth', itemId: 'ember-glaive', slot: 'weapon',
    name: 'Ember Moths', color: '#ffaf59', cooldown: 1, range: 140,
    description: 'Burning kills release an ember moth at another visible foe. One moth per second; moth kills cannot chain.',
  }),
  spellEcho: Object.freeze({
    id: 'spell-echo', itemId: 'vesper-bell', slot: 'charm',
    name: 'Vesper Echo', color: '#c3a0f0', cooldown: 1.1, window: 0.13, duration: 8,
    description: 'An early dodge through an attack charges your next spell for 8s: a stronger lance, wider binding, or stronger ward.',
  }),
  excessWard: Object.freeze({
    id: 'excess-ward', itemId: 'lampwrights-coat', slot: 'guard',
    name: 'Gathered Candlelight', color: '#f1daa0', cooldown: 7, duration: 2.2, maximum: 18,
    description: 'Excess healing becomes a brief ward of up to 18 flame (7s recovery). It never replaces an active ward.',
  }),
});

function relicItemPower(item) {
  if (!item || typeof item !== 'object') return null;
  return Object.values(RELIC_POWERS).find(power => item.named === power.itemId && item.slot === power.slot) || null;
}

/** The same description applies to older saved copies of an authored relic. */
function relicPowerDescription(item) { return relicItemPower(item)?.description || ''; }

/** Only worn relics grant powers; loose items and a forged slot do not. */
function deriveRelicPowers(equipped = {}) {
  const powers = {};
  for (const [key, power] of Object.entries(RELIC_POWERS)) {
    powers[key] = relicItemPower(equipped?.[power.slot]) === power ? power : null;
  }
  return powers;
}

const RELIC_STATE_FIELDS = ['mothReadyAt', 'echoReadyAt', 'echoUntil', 'wardReadyAt'];
function relicFinite(value, fallback = 0) { return Number.isFinite(value) ? Math.max(0, Math.min(1e12, value)) : fallback; }
function relicState(state) {
  const copy = {};
  for (const field of RELIC_STATE_FIELDS) copy[field] = relicFinite(state?.[field]);
  return copy;
}
function relicTime(event) { return Number.isFinite(event?.now) && event.now >= 0 && event.now <= 1e12 ? event.now : null; }
function relicPoint(point) { return point && Number.isFinite(point.x) && Number.isFinite(point.y); }
function relicResult(state, effect = null) { return { state, effect }; }

function emptyRelicState() { return relicState(null); }

/**
 * Call for a real enemy death. fromProc MUST describe the killing hit; the
 * resulting moth is a direct damage-only hit with canProc:false and no burn.
 * Missing line-of-sight information fails closed instead of crossing a wall.
 */
function relicOnKill(powers, state, event) {
  const next = relicState(state), now = relicTime(event), power = powers?.emberMoth;
  if (!power || now === null || event?.burning !== true || event?.fromProc !== false
      || now < next.mothReadyAt || !relicPoint(event.origin) || typeof event.canSee !== 'function') return relicResult(next);
  let target = null, nearest = power.range;
  for (const foe of Array.isArray(event.foes) ? event.foes : []) {
    if (!foe || foe.alive !== true || !relicPoint(foe) || !Number.isFinite(foe.hp) || foe.hp <= 0
        || foe === event.origin || (event.origin.seed !== undefined && foe.seed === event.origin.seed)) continue;
    const distance = Math.hypot(foe.x - event.origin.x, foe.y - event.origin.y);
    if (distance > nearest) continue;
    let visible = false;
    try { visible = event.canSee(event.origin.x, event.origin.y, foe.x, foe.y) === true; } catch (_) { /* fail closed */ }
    if (visible) { target = foe; nearest = distance; }
  }
  if (!target) return relicResult(next);
  next.mothReadyAt = now + power.cooldown;
  const weaponDamage = Math.min(80, relicFinite(event.weaponDamage));
  return relicResult(next, {
    kind: 'ember-moth', color: power.color,
    origin: { x: event.origin.x, y: event.origin.y },
    target: { x: target.x, y: target.y, seed: Number.isFinite(target.seed) ? target.seed : null },
    damage: Math.round(8 + weaponDamage * 0.28), speed: 280, range: power.range,
    canProc: false, burn: 0,
  });
}

/**
 * An attack must actually intersect the dodge's early window. General hit or
 * restore invulnerability is not a dodge. A held charge cannot be refreshed.
 */
function relicOnDodge(powers, state, event) {
  const next = relicState(state), now = relicTime(event), power = powers?.spellEcho;
  if (!power || now === null || !Number.isFinite(event?.dodgeTime) || event.dodgeTime < 0
      || event.dodgeTime > power.window || !Number.isFinite(event.incomingDamage) || !(event.incomingDamage > 0)
      || now < next.echoReadyAt || next.echoUntil > now) return relicResult(next);
  next.echoReadyAt = now + power.cooldown;
  next.echoUntil = now + power.duration;
  return relicResult(next, { kind: 'spell-echo-ready', color: power.color, until: next.echoUntil });
}

/** Call only after the normal spell's success/availability checks have passed. */
function relicOnCast(powers, state, event) {
  const next = relicState(state), now = relicTime(event);
  if (!powers?.spellEcho || now === null || next.echoUntil <= now
      || !['ember', 'binding', 'ward'].includes(event?.spellId)) return relicResult(next);
  next.echoUntil = 0;
  const effect = { kind: 'spell-echo', spellId: event.spellId, color: RELIC_POWERS.spellEcho.color };
  if (event.spellId === 'ember') effect.damageMultiplier = 1.5;
  else if (event.spellId === 'binding') { effect.radiusMultiplier = 1.25; effect.durationBonus = 1; }
  else { effect.absorbBonus = 14; effect.durationBonus = 1; }
  return relicResult(next, effect);
}

/**
 * Excess ordinary healing grants a new finite ward. Never stack, replace, or
 * refresh an active ward; never turn a proc's healing back into another proc.
 * If oil grants this benefit at full flame, the caller must consume that oil.
 */
function relicOnHeal(powers, state, event) {
  const next = relicState(state), now = relicTime(event), power = powers?.excessWard;
  const ordinarySource = ['oil', 'weapon', 'torch'].includes(event?.source);
  if (!power || now === null || event?.active !== true || event?.fromProc !== false || !ordinarySource
      || !Number.isFinite(event?.excess) || event.excess < 1 || now < next.wardReadyAt
      || (event.ward && event.ward.amount > 0 && event.ward.until > now)) return relicResult(next);
  next.wardReadyAt = now + power.cooldown;
  return relicResult(next, {
    kind: 'excess-ward', color: power.color,
    amount: Math.min(power.maximum, Math.ceil(event.excess * 2)), until: now + power.duration,
    consumesSource: true,
  });
}

/** Portal/rest/reload clears a captured strike, while retaining proc cooldowns. */
function clearRelicCharge(state) {
  return { ...relicState(state), echoUntil: 0 };
}
