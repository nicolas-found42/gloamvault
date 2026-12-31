// A keeper's bequest is a choice of play style, with optional precise comparisons.
// Rendering is pure: selection, claim transactions and focus belong to the caller.

const RU_escape = value => String(value ?? '').replace(/[&<>"']/g, character => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));
const RU_slots = { weapon:'Weapon', guard:'Armor', charm:'Charm', ring:'Ring', amulet:'Amulet' };
const RU_signatures = {
  'ember-glaive': { intent:'Crowd fighting', color:'#eab572', effect:'Burning kills send a moth to strike another nearby foe.', use:'Fighting groups: a burning kill gives you another attack.', tradeoff:'The moth needs a burning kill; moth kills cannot chain.' },
  'vesper-bell': { intent:'Dodge and cast', color:'#c1a6e5', effect:'A precise dodge through an attack strengthens your next spell.', use:'Dodging through incoming attacks, then casting within 8 seconds.', tradeoff:'Less light. The power needs a precisely timed dodge and a spell.' },
  'lampwrights-coat': { intent:'Protection', color:'#a8c9c0', effect:'Healing past full flame gives you a brief damage shield.', use:'Healing when nearly full: the excess can absorb up to 18 damage.', tradeoff:'Slower movement. The shield needs excess healing and lasts briefly.' },
  'widows-tithe': { intent:'Fast melee', color:'#c8a0b6', effect:'Fast, close-range hits restore a little flame.', use:'Staying close and landing frequent hits to recover flame.', tradeoff:'Lower maximum flame and short reach leave less room for mistakes.' },
  'long-night': { intent:'Heavy attacks', color:'#a7b8cf', effect:'Heavy strikes deal more damage to enemies in darker areas.', use:'Hitting enemies away from bright light with heavy, forceful strikes.', tradeoff:'Less light and a slower swing make positioning important.' },
};

function RU_power(item) {
  return Object.values(RELIC_POWERS).find(power => power.itemId === item?.named && power.slot === item?.slot) || null;
}
function RU_identity(item) { return item?.named || String(item?.uid ?? item?.base ?? 'relic'); }
function RU_signature(item) {
  return RU_signatures[item?.named] || { intent:RU_slots[item?.slot] || 'A remembered treasure', color:'#d6b67e', effect:relicPowerDescription(item) || 'An authored treasure with its own strengths and tradeoffs.' };
}

/** Explain an item relative to its own slot, without pretending to rank powers. */
function relicChoiceGuidance(item, equipped={}) {
  const signature=RU_signature(item),current=equipped?.[item?.slot],slot=RU_slots[item?.slot]||item?.slot||'Equipment';
  const base=BASES[item?.base]?.name||item?.base||'';
  const duplicate=!!(item?.named&&current?.named===item.named);
  return {
    typeLabel:base?`${slot} · ${base}`:slot,
    relationship:duplicate?'Already equipped':current?`Replaces ${current.name}`:`Fills your empty ${slot.toLowerCase()} slot`,
    duplicate,
    use:signature.use||signature.effect,
    tradeoff:signature.tradeoff||'Compare its stats and power with the item in the same slot.',
    slotExplanation:item?.slot==='charm'?'Charms are accessories. This uses your charm slot, not your weapon slot.':item?.slot==='guard'?'This uses your armor slot, not your weapon slot.':item?.slot==='ring'?'This uses your ring slot, alongside your weapon.':item?.slot==='amulet'?'This uses your amulet slot, alongside your weapon.':'This uses your weapon slot.',
  };
}
function RU_verdict(item, equipped, picks) {
  // Rewards use the same loadout recommendation as the pack and shop, while
  // the authored power remains an explicit, separate part of the decision.
  const guide=quickItemGuidance(item,equipped,{picks});
  return { ...guide, label:guide.kind==='up'?'Better stats':guide.kind==='down'?'Worse stats':guide.kind==='equipped'?'Equipped':guide.label==='Same'?'Same stats':'Similar stats' };
}
function RU_powerChange(item, equipped) {
  const next=RU_power(item),current=RU_power(equipped?.[item.slot]);
  if(next&&next.itemId!==current?.itemId)return {label:'New power',name:next.name};
  if(next)return {label:'Power retained',name:next.name};
  if(current)return {label:'Replaces power',name:current.name};
  return null;
}

/**
 * choices are complete item previews; no IDs are allocated while rendering.
 * selected is a named-item ID (the same value as data-select-relic).
 * One explicit claim action stays separate from the three selection controls.
 */
function renderRelicOffering({ choices=[], selected=null, equipped={}, picks={}, note='', depth=1, title='' }={}) {
  const items=Array.isArray(choices)?choices.filter(item=>item&&typeof item==='object'):[];
  const chosen=items.find(item=>RU_identity(item)===selected)||null;
  const cards=items.map(item=>{
    const id=RU_identity(item),signature=RU_signature(item),guide=relicChoiceGuidance(item,equipped),verdict=RU_verdict(item,equipped,picks),power=RU_powerChange(item,equipped),active=id===selected;
    return `<button type="button" class="gv-relic-option${active?' is-selected':''}" data-select-relic="${RU_escape(id)}" aria-pressed="${active}" style="--relic-accent:${signature.color}">
      <span class="gv-relic-object"><img src="${illustratedItemDataUrl(item,192)}" data-item-art="${RU_escape(JSON.stringify({base:item.base,named:item.named,slot:item.slot,rarity:item.rarity}))}" alt="" width="128" height="128"><span class="gv-relic-check" aria-hidden="true">${active?'✓':''}</span></span>
      <span class="gv-relic-copy"><span class="gv-relic-type">${RU_escape(guide.typeLabel)}</span><span class="gv-relic-name">${RU_escape(item.name)}</span>${renderItemGuidance(item,equipped,{compact:true,rarityOnly:true,picks})}<span class="gv-relic-equipped${guide.duplicate?' is-duplicate':''}">${RU_escape(guide.relationship)}</span><span class="gv-relic-effect"><strong>${RU_escape(signature.intent)}.</strong> ${RU_escape(signature.effect)}</span><span class="gv-relic-core">${itemCoreStats(item).map(stat=>`<span>${RU_escape(stat)}</span>`).join('')}</span><span class="gv-relic-assessment"><span class="gv-relic-stat ${verdict.kind}">${verdict.symbol} ${verdict.label}</span>${power?`<span class="gv-relic-power-change">${RU_escape(power.label)}</span>`:''}</span>${verdict.reason?`<span class="gv-guidance-reason">${RU_escape(verdict.reason)}</span>`:''}</span>
    </button>`;
  }).join('');
  let comparison='<p class="gv-relic-guidance">Select a reward to see what it adds to your gear.</p>';
  if(chosen){
    const current=equipped?.[chosen.slot],guide=relicChoiceGuidance(chosen,equipped),rows=compareItemStats(chosen,equipped,picks),changed=rows.filter(row=>row.verdict!=='same'),power=RU_powerChange(chosen,equipped);
    comparison=`<div class="gv-relic-comparison"><p class="gv-eyebrow">Your selected reward</p><h2 class="gv-relic-selected-name">${RU_escape(chosen.name)}</h2><p class="gv-relic-compared">When equipped · compared with <b>${RU_escape(current?.name||'an empty '+(RU_slots[chosen.slot]||chosen.slot).toLowerCase()+' slot')}</b></p><p class="gv-relic-slot-help">${RU_escape(guide.slotExplanation)}</p><p class="gv-relic-use"><b>When it helps:</b> ${RU_escape(guide.use)}</p><p class="gv-relic-cost"><b>Trade-off:</b> ${RU_escape(guide.tradeoff)}</p>${guide.duplicate?'<p class="gv-relic-duplicate">You already wear this named relic. Its power does not stack with another copy.</p>':''}<div class="gv-relic-tradeoffs">${changed.slice(0,3).map(row=>`<span class="${row.verdict}">${RU_escape(row.label)} <b>${RU_escape(row.deltaText||row.afterText)}</b></span>`).join('')||'<span>Same core stats.</span>'}${power?`<span class="gv-relic-compared-power">${power.label==='Replaces power'?'Power lost when equipped':RU_escape(power.label)}: ${RU_escape(power.name)}</span>`:''}</div><details class="gv-relic-details"><summary>Details &amp; full comparison</summary><dl class="gv-stat-compare">${rows.map(row=>`<div class="gv-stat-row"><dt>${RU_escape(row.label)}</dt><dd><span>${RU_escape(row.beforeText)} → ${RU_escape(row.afterText)}</span><span class="gv-stat-change ${row.verdict}">${row.verdict==='up'?'▲ Better':row.verdict==='down'?'▼ Worse':row.verdict==='different'?'Different':'= Same'}${row.deltaText?' ('+RU_escape(row.deltaText)+')':''}</span></dd></div>`).join('')}</dl>${relicPowerDescription(chosen)?`<p class="gv-relic-full-power">${RU_escape(relicPowerDescription(chosen))}</p>`:''}${(chosen.lines||[]).length?`<ul>${chosen.lines.map(line=>`<li>${RU_escape(line)}</li>`).join('')}</ul>`:''}${chosen.flavour?`<p class="gv-relic-flavour">${RU_escape(chosen.flavour)}</p>`:''}</details></div>`;
  }
  return `<section class="gv-relic-offering" aria-label="${RU_escape(title||'Keeper’s bequest')}" data-offering-depth="${RU_escape(depth)}"><header class="gv-relic-header"><p class="gv-eyebrow">Keeper’s bequest · Act ${RU_escape(depth)} · Choose one</p><h1>Choose your reward</h1><p>Each gift fits the slot shown. A weapon replaces yours; armor and accessories can complement it.</p></header>${note?`<p class="gv-note gv-relic-note" role="status">${RU_escape(note)}</p>`:''}<div class="gv-relic-layout"><div class="gv-relic-options" role="group" aria-label="Reward choices">${cards||'<p class="gv-empty">No offering is available.</p>'}</div><section class="gv-relic-decision" aria-label="Selected reward and claim">${comparison}<footer class="gv-relic-footer"><div class="gv-relic-footer-copy"><small>Claim to your stash. Equip later at camp.</small></div><div class="gv-relic-footer-actions"><button type="button" class="gv-mini" id="gv-close">Choose later</button><button type="button" class="gv-go" id="gv-claim-selected" data-selected-relic="${chosen?RU_escape(RU_identity(chosen)):''}" ${chosen?'':'disabled'}>${chosen?'Claim '+RU_escape(chosen.name):'Select a reward'}</button></div></footer></section></div></section>`;
}
