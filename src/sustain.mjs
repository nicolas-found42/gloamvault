// Shared weapon-leech budget. Pure and independent of saved item rolls.
const LEECH_HELP = 'Weapon hits only: leech restores at most 20% of damage dealt and 3 flame at once, with a shared budget replenishing at 3 flame per second.';
const LEECH_PER_SECOND = 3;
const LEECH_DAMAGE_FRACTION = .2;
function weaponLeech(state, {now, drink, damage, healthBefore, directWeapon, active}) {
  const time = Number.isFinite(now) ? now : 0;
  const prior = state && Number.isFinite(state.at) && Number.isFinite(state.credit) ? state : {at:time,credit:LEECH_PER_SECOND};
  const credit = Math.min(LEECH_PER_SECOND, Math.max(0,prior.credit) + Math.max(0,time-prior.at)*LEECH_PER_SECOND);
  const eligible = active && directWeapon && [drink,damage,healthBefore].every(Number.isFinite);
  const amount = eligible ? Math.max(0, Math.min(drink, Math.max(0,Math.min(damage,healthBefore))*LEECH_DAMAGE_FRACTION, credit)) : 0;
  return {amount,state:{at:time,credit:credit-amount}};
}

// Optional checkpoint field; old saves start with one bounded burst.
function restoreLeech(state, now=0) {
  const time = Number.isFinite(now) ? Math.max(0,now) : 0;
  const valid = state && Number.isFinite(state.credit) && Number.isFinite(state.at);
  const credit = valid ? Math.min(LEECH_PER_SECOND,Math.max(0,state.credit)+Math.max(0,time-state.at)*LEECH_PER_SECOND) : LEECH_PER_SECOND;
  return {at:time,credit};
}
