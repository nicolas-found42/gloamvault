// Presentation only. The caller retains the current room text, visited-room
// bookkeeping and one replaceable visible-lifetime counter. No room queue,
// clock, random source, DOM, save or world state is owned by this module.
const ARRIVAL_PRESENTATION_SECONDS = 4;

/**
 * Advance only the card's unblocked visible lifetime. Reset `remaining` to
 * ARRIVAL_PRESENTATION_SECONDS when a newer room replaces the current card.
 * The CSS animation stays paused; apply animationDelay to sample this clock
 * rather than letting wall time expire while the game or card is suspended.
 */
function stepArrivalPresentation(remaining, elapsed = 0, blockers = {}) {
  const options = blockers && typeof blockers === 'object' ? blockers : {};
  const left = Number.isFinite(remaining)
    ? Math.max(0, Math.min(ARRIVAL_PRESENTATION_SECONDS, remaining)) : 0;
  const dt = Number.isFinite(elapsed) ? Math.max(0, elapsed) : 0;
  const blocked = !!(options.combat || options.menu || options.banner ||
    options.boss || options.paused || options.playing === false);
  const next = blocked ? left : Math.max(0, left - dt);
  const expired = next === 0;
  const age = ARRIVAL_PRESENTATION_SECONDS - next;
  return {
    remaining: next,
    expired,
    suppressed: !expired && blocked,
    ariaHidden: expired || blocked,
    animationDelay: `${age === 0 ? 0 : -age}s`,
  };
}
