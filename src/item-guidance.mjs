
const IG_escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// Give a recommendation, then explain its strongest reason and exceptions.
// A small loss never automatically cancels a much more useful improvement.
function quickItemGuidance(item, equipped = {}, options = {}) {
  const current = equipped?.[item?.slot];
  const worn = !!options.equipped || !!current && (current === item || item?.uid != null && current.uid != null && String(current.uid) === String(item.uid));
  const assessment = assessItemUpgrade(item, equipped, options.picks || {});
  const power = piece => Object.values(RELIC_POWERS).find(entry => entry.itemId === piece?.named && entry.slot === piece?.slot) || null;
  const nextPower = power(item), oldPower = power(current);
  const changedPower = nextPower?.id !== oldPower?.id;
  const powerNote = !changedPower ? '' : [nextPower && `Adds ${nextPower.name}`, oldPower && `Loses ${oldPower.name}`].filter(Boolean).join(' · ');
  const context = [];
  if (assessment.before.kind !== assessment.after.kind) context.push(`Switches to ${assessment.after.kind}`);
  if (assessment.before.kind === 'ranged' && assessment.after.kind === 'ranged' && assessment.before.reach !== assessment.after.reach) {
    context.push(`${assessment.after.reach > assessment.before.reach ? 'Longer' : 'Shorter'} auto-aim range`);
  }
  const darkness = assessment.after.darkMul - assessment.before.darkMul;
  if (Math.abs(darkness) > 1e-9) context.push(`${darkness > 0 ? '+' : '−'}${Number(Math.abs(darkness * 100).toFixed(1)) || '<0.1'}% in darkness`);
  const kind = worn ? 'equipped' : assessment.kind;
  const changed = assessment.factors.length || changedPower || itemStatDirections(item, equipped, options.picks || {}).some(value => value !== 'same');
  const labels = {equipped:'Equipped', up:'Better', down:'Worse', same:changed ? 'Similar' : 'Same'};
  const symbols = {equipped:'◆', up:'▲', down:'▼', same:'='};
  const rarity = item?.named ? 'named' : Object.hasOwn(RARITY, item?.rarity) ? item.rarity : 'worn';
  return { kind, delta:Math.abs(assessment.delta) < 1e-9 ? 0 : assessment.delta, label: labels[kind],
    symbol: symbols[kind],
    reason:worn ? '' : assessment.reason, tradeoff:worn ? '' : assessment.tradeoff,
    powerNote:worn ? '' : powerNote, contextNote:worn ? '' : context.join(' · '), hasTradeoffs:assessment.mixed,
    rarity, rarityName: rarity === 'worn' ? 'Worn (common)' : RARITY[rarity].name,
    shortRarityName: rarity === 'worn' ? 'Common' : RARITY[rarity].name, rarityColor: RARITY[rarity].color };
}

function renderItemGuidance(item, equipped = {}, options = {}) {
  const guide = quickItemGuidance(item, equipped, options);
  const label = options.compact ? guide.shortRarityName : guide.rarityName;
  const verdict = options.rarityOnly ? '' : `<span class="gv-delta ${guide.kind}" title="${guide.kind === 'equipped' ? 'Currently equipped' : 'Estimated balanced recommendation compared with your equipped '+IG_escape(item?.slot || 'item')+' slot; powers and darkness bonuses shown separately'}">${options.compact && guide.kind === 'equipped' ? '' : guide.symbol+' '}${guide.label}</span>`;
  const reason = options.rarityOnly || !guide.reason ? '' : `<span class="gv-guidance-reason">${IG_escape(guide.reason === 'Same core stats' && guide.contextNote ? guide.contextNote : guide.reason)}</span>`;
  const cautions = options.compact ? [guide.powerNote || (guide.reason !== 'Same core stats' ? guide.contextNote : '')] : [guide.tradeoff,guide.powerNote,guide.reason !== 'Same core stats' ? guide.contextNote : ''];
  const caution = options.rarityOnly ? '' : cautions.filter(Boolean).map(note=>`<span class="gv-guidance-caution">${IG_escape(note)}</span>`).join('');
  return `<span class="gv-item-guidance"><span class="gv-rarity-badge" data-rarity-kind="${guide.rarity}" style="--rarity:${guide.rarityColor}">${IG_escape(label)}</span>${verdict}${reason}${caution}</span>`;
}
