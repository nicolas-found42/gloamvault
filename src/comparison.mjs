// A balanced recommendation for the actual replacement loadout. Rarity, gold,
// conditional darkness and named powers never masquerade as ordinary damage.

const CMP_clamp = (value, low, high) => Math.max(low, Math.min(high, value));

/** Continuous single-target estimate, before darkness, enemy defenses or powers.
 * Critical chance follows the actual random roll; burn refreshes, never stacks.
 */
function sustainedWeaponDamage(stats) {
  const direct = stats.dmg / stats.swing * (1 + CMP_clamp(stats.crit, 0, 1));
  return { direct, total: direct + Math.max(0, stats.burn) };
}

/** Guidance tuning, not a change to combat, item rolls or sale values.
 * Fixed-reference utility keeps reverse comparisons symmetric and sorting
 * coherent. Logarithms give proportional gains comparable weight. Ordinary
 * damage and survival dominate; pickup convenience contributes < 0.8 points.
 * Ranged reach only affects auto-aim; it is not scored as projectile range.
 */
function CMP_profile(stats) {
  const damage = sustainedWeaponDamage(stats);
  return {
    output: damage.total,
    flame: stats.maxFlame,
    move: stats.move,
    dodge: stats.dodgeCd,
    light: stats.light,
    reach: stats.reach,
    sweep: stats.kind === 'melee' ? stats.arc : 2.2,
    interrupt: stats.stagger ? 1 : 0,
    knock: stats.knock,
    leech: Math.min(3, Math.max(0, stats.drink) / stats.swing, .2 * damage.direct),
    pickup: stats.pickup,
  };
}

const CMP_LOG_METRICS = [
  { key:'output', weight:40, reference:50, floor:1, label:'damage/sec' },
  { key:'flame', weight:32, reference:100, floor:30, label:'max flame' },
  { key:'move', weight:18, reference:118, floor:1, label:'move speed' },
  { key:'dodge', weight:-8, reference:1.1, floor:.3, label:'dodge recovery' },
  { key:'light', weight:8, reference:104, floor:44, label:'light' },
  { key:'reach', weight:5, reference:46, floor:1, label:'reach' },
  { key:'sweep', weight:2, reference:2.2, floor:.1, label:'sweep width' },
];
const CMP_number = value => Number(Math.abs(value).toFixed(1));
const CMP_signed = value => `${value > 0 ? '+' : '−'}${CMP_number(value) || '<0.1'}`;

function CMP_factorText(key, before, after) {
  const difference = after - before;
  if (key === 'output') return `${CMP_signed(difference / before * 100)}% damage/sec`;
  if (key === 'flame') return `${CMP_signed(difference)} max flame`;
  if (key === 'move') return `${CMP_signed(difference / before * 100)}% move speed`;
  if (key === 'dodge') return difference < 0 ? 'Faster dodge recovery' : 'Slower dodge recovery';
  if (key === 'light') return `${CMP_signed(difference)} light`;
  if (key === 'reach') return `${CMP_signed(difference)} reach`;
  if (key === 'sweep') return difference > 0 ? 'Wider melee sweep' : 'Narrower melee sweep';
  if (key === 'interrupt') return difference > 0 ? 'Stronger hit stagger' : 'Less hit stagger';
  if (key === 'knock') return difference > 0 ? 'More knockback' : 'Less knockback';
  if (key === 'leech') return difference > 0 ? 'More sustained leech' : 'Less sustained leech';
  return `${CMP_signed(difference)} pickup radius`;
}

/** Compare replacing only this slot, retaining all other gear and level picks.
 * A mixed item can still be clearly better/worse. Only a close mixed result is
 * Similar; a pure gain/loss stays visible even when small. The returned reasons
 * explain the largest contribution, not the old arbitrary itemScore.
 */
function assessItemUpgrade(item, equipped = {}, picks = {}) {
  const before = deriveStats(equipped, picks);
  const after = deriveStats({ ...equipped, [item.slot]: item }, picks);
  const old = CMP_profile(before), next = CMP_profile(after);
  const factors = CMP_LOG_METRICS.map(metric => {
    const utility = (value, stats) => metric.key === 'reach' && stats.kind === 'ranged' ? 0 :
      metric.weight * Math.log(Math.max(metric.floor, value) / metric.reference);
    const styleOnly = before.kind !== after.kind && (metric.key === 'reach' || metric.key === 'sweep');
    return { key:metric.key, before:old[metric.key], after:next[metric.key], styleOnly,
      impact:utility(next[metric.key], after) - utility(old[metric.key], before) };
  });
  factors.push(
    { key:'interrupt', before:old.interrupt, after:next.interrupt, impact:2 * (next.interrupt - old.interrupt) },
    { key:'knock', before:old.knock, after:next.knock,
      impact:2 * (Math.log1p(Math.max(0,next.knock)/130) - Math.log1p(Math.max(0,old.knock)/130)) },
    { key:'leech', before:old.leech, after:next.leech, impact:6 * (next.leech - old.leech) / 3 },
    { key:'pickup', before:old.pickup, after:next.pickup,
      impact:.8 * (Math.exp(-Math.max(0,old.pickup)/40) - Math.exp(-Math.max(0,next.pickup)/40)) },
  );
  const changed = factors.filter(factor => Math.abs(factor.impact) > 1e-9)
    .map(factor => ({...factor, text:factor.styleOnly ? 'Different weapon style' : CMP_factorText(factor.key, factor.before, factor.after)}));
  const gains = changed.filter(factor => factor.impact > 0).sort((a,b) => b.impact - a.impact);
  const losses = changed.filter(factor => factor.impact < 0).sort((a,b) => a.impact - b.impact);
  const delta = factors.reduce((sum, factor) => sum + factor.impact, 0);
  const mixed = gains.length > 0 && losses.length > 0;
  const styleOnly = changed.length > 0 && changed.every(factor=>factor.styleOnly);
  const kind = styleOnly ? 'same' : !mixed && gains.length ? 'up' : !mixed && losses.length ? 'down' : Math.abs(delta) <= .25 ? 'same' : delta > 0 ? 'up' : 'down';
  // Style-normalized ranged reach is not a signed gain/loss in melee units.
  const main = kind === 'down' ? losses.find(factor=>!factor.styleOnly) : kind === 'up' ? gains.find(factor=>!factor.styleOnly) : [...changed].filter(factor=>!factor.styleOnly).sort((a,b)=>Math.abs(b.impact)-Math.abs(a.impact))[0];
  const opposite = main?.impact < 0 ? gains : losses;
  const other = opposite.find(factor=>!factor.styleOnly);
  return { kind, delta, reason:main?.text || (changed.length ? 'Different weapon style' : 'Same core stats'), tradeoff:other && other !== main ? other.text : '',
    mixed, factors:changed, before, after };
}

/** Best upgrades first, with original indices so sorting a view never changes an Equip target. */
function rankItemUpgrades(items, equipped = {}, picks = {}) {
  const rank = { up:0, same:1, down:2 };
  return items.map((item, index) => ({ item, index, ...assessItemUpgrade(item, equipped, picks) }))
    .sort((a, b) => rank[a.kind] - rank[b.kind] || b.delta - a.delta || a.index - b.index);
}

const CMP_METRICS = [
  { key:'output', label:'Estimated damage/sec', slots:['weapon'], digits:1 },
  { key: 'dmg', label: 'Damage', slots: ['weapon'] },
  { key: 'swing', label: 'Swing time', slots: ['weapon'], unit: 's', lower: true, digits: 2 },
  { key: 'reach', label: 'Reach', slots: ['weapon'] },
  { key: 'arc', label: 'Sweep width', unit: '°', factor: 180 / Math.PI, meleeOnly: true },
  { key: 'maxFlame', label: 'Max flame', slots: ['guard'] },
  { key: 'light', label: 'Light radius', slots: ['guard'] },
  { key: 'move', label: 'Move speed', unit: '%', factor: 100 / 118 },
  { key: 'crit', label: 'Critical chance', unit: '%', factor: 100 },
  { key: 'drink', label: 'Leech per weapon hit (3/s cap)', digits: 1 },
  { key: 'burn', label: 'Burn per second', digits: 1 },
  { key: 'darkMul', label: 'Dark damage bonus', unit: '%', factor: 100 },
  { key: 'knock', label: 'Knockback' },
  { key: 'dodgeCd', label: 'Dodge cooldown', unit: 's', lower: true, digits: 2 },
  { key: 'pickup', label: 'Pickup radius' },
];
const cmpRound = (v, digits = 0) => Number(v.toFixed(digits));
const cmpValue = (v, metric) => cmpRound(v * (metric.factor || 1), metric.digits || 0);
const cmpText = (v, metric) => (metric.digits === 2 ? v.toFixed(2) : String(v)) + (metric.unit || '');
const cmpEffectiveStats = (equipped, picks) => {
  const stats = deriveStats(equipped, picks);
  return {...stats, crit:CMP_clamp(stats.crit,0,1), output:sustainedWeaponDamage(stats).total};
};

/** Raw direction for headlines; display rounding must not erase a trade-off. */
function itemStatDirections(item, equipped = {}, picks = {}) {
  const before = cmpEffectiveStats(equipped, picks);
  const after = cmpEffectiveStats({ ...equipped, [item.slot]: item }, picks);
  const directions = CMP_METRICS.filter(metric => !metric.meleeOnly || before.kind === 'melee' && after.kind === 'melee').map(metric => {
    const delta = (after[metric.key] - before[metric.key]) * (metric.lower ? -1 : 1);
    return Math.abs(delta) < 1e-9 ? 'same' : delta > 0 ? 'up' : 'down';
  });
  if (before.stagger !== after.stagger) directions.push(after.stagger ? 'up' : 'down');
  if (before.kind !== after.kind) directions.push('different');
  return directions;
}

/** Candidate stats after replacing only its slot, with all other gear and level picks retained. */
function compareItemStats(item, equipped = {}, picks = {}) {
  const before = cmpEffectiveStats(equipped, picks);
  const after = cmpEffectiveStats({ ...equipped, [item.slot]: item }, picks);
  const rows = [];
  for (const spec of CMP_METRICS) {
    if (spec.key === 'reach' && before.kind !== after.kind) continue;
    const metric = spec.key === 'reach' && before.kind === 'ranged' && after.kind === 'ranged' ?
      {...spec,label:'Auto-aim range',factor:2.4} : spec;
    if (metric.meleeOnly && (before.kind !== 'melee' || after.kind !== 'melee')) continue;
    const oldValue = cmpValue(before[metric.key], metric), newValue = cmpValue(after[metric.key], metric);
    const delta = cmpRound(newValue - oldValue, metric.digits || 0);
    if (!delta && !(metric.slots || []).includes(item.slot)) continue;
    const benefit = delta * (metric.lower ? -1 : 1);
    rows.push({ key: metric.key, label: metric.label, before: oldValue, after: newValue, delta,
      verdict: benefit > 0 ? 'up' : benefit < 0 ? 'down' : 'same',
      beforeText: cmpText(oldValue, metric), afterText: cmpText(newValue, metric),
      deltaText: delta ? (delta > 0 ? '+' : '−') + cmpText(Math.abs(delta), metric) : '' });
  }
  if (before.stagger !== after.stagger) rows.push({ key: 'stagger', label: 'Interrupt strikes',
    beforeText: before.stagger ? 'Yes' : 'No', afterText: after.stagger ? 'Yes' : 'No',
    verdict: after.stagger ? 'up' : 'down', deltaText: '' });
  if (before.kind !== after.kind) rows.push({ key: 'kind', label: 'Attack type',
    beforeText: before.kind === 'ranged' ? 'Ranged' : 'Melee', afterText: after.kind === 'ranged' ? 'Ranged' : 'Melee',
    verdict: 'different', deltaText: '' });
  return rows;
}

const cmpSigned = (v, suffix = '') => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(cmpRound(v, 1)) + suffix;

/** A compact item summary that stays visible while Details is closed. */
function itemCoreStats(item) {
  const mods = item.mods || {};
  if (WEAPONS[item.base]) {
    const stats = deriveStats({ weapon: item, guard: null, charm: null });
    return [`${stats.dmg} damage`, `${stats.swing.toFixed(2)}s swing`, stats.kind === 'ranged' ? `${cmpRound(stats.reach * 2.4)} auto-aim range` : `${cmpRound(stats.reach)} reach`];
  }
  const core = [];
  const add = (key, label, factor = 1, suffix = '') => { if (mods[key]) core.push(cmpSigned(mods[key] * factor, suffix) + ' ' + label); };
  if (item.slot === 'guard') { add('flame', 'max flame'); add('light', 'light'); add('move', 'move', 100, '%'); }
  else {
    add('drink', 'flame/hit'); add('crit', 'crit', 100, '%'); add('dmg', 'damage'); add('dmgMul', 'damage', 100, '%');
    add('flame', 'max flame'); add('light', 'light'); add('burn', 'burn/s'); add('darkMul', 'dark damage', 100, '%');
    add('move', 'move', 100, '%'); add('pickup', 'pickup');
  }
  if (!core.length) add('dodgeCd', 'dodge time', 100, '%');
  return core.length ? core.slice(0, 3) : ['No bonuses'];
}
