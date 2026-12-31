// Pure inspection views. Inventory rules, focus, selection and saving stay with
// the game. The painted-art readiness listener can replace these images in place.

const LU_SLOTS = [
  { id: 'weapon', label: 'Weapon' },
  { id: 'guard', label: 'Armor' },
  { id: 'charm', label: 'Charm' },
  { id: 'ring', label: 'Ring' },
  { id: 'amulet', label: 'Amulet' },
];
const LU_escape = value => String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
const LU_type = item => LU_SLOTS.find(slot => slot.id === item?.slot)?.label || 'Equipment';
function LU_art(item, size) {
  const payload = JSON.stringify({ base: item.base, named: item.named, slot: item.slot, rarity: item.rarity });
  return `<img src="${LU_escape(illustratedItemDataUrl(item, size))}" data-item-art="${LU_escape(payload)}" alt="" width="${size}" height="${size}" decoding="async">`;
}

function LU_figure() {
  // No IDs or gradients are used, so multiple panels never collide in the DOM.
  return `<svg class="gv-loadout-figure" viewBox="0 0 500 300" aria-hidden="true" focusable="false">
    <ellipse cx="250" cy="277" rx="99" ry="13" fill="#06070c" opacity=".7"/>
    <path d="M211 105Q205 51 250 27Q295 51 289 105L277 122Q251 107 222 122Z" fill="#292832" stroke="#97866b" stroke-width="1.7"/>
    <path d="M230 71Q250 54 271 71L272 102Q251 117 229 102Z" fill="#10121b" stroke="#6b655c" stroke-width="1.1"/>
    <path d="M220 112Q195 122 184 158L165 249Q195 274 225 274L250 251L276 274Q307 274 336 249L316 157Q304 122 280 112L265 133L250 145L235 133Z" fill="#242832" stroke="#a39073" stroke-width="1.7"/>
    <path d="M221 119Q228 174 203 249M279 119Q272 174 298 249M249 147L250 250M190 157L211 197M309 157L290 197" fill="none" stroke="#887d6c" stroke-width="1.2"/>
    <path d="M228 143Q251 159 274 143L270 180Q250 192 231 180Z" fill="#47443d" stroke="#a99572" stroke-width="1.2"/>
    <path d="M226 190Q251 200 276 190M241 202L234 247M260 202L267 247" fill="none" stroke="#9c8a6d" stroke-width="1.2"/>
    <path d="M212 271L212 284L234 284L239 266M263 266L269 284L290 284L289 271" fill="#191b23" stroke="#776d5e" stroke-width="1.3"/>
    <circle cx="250" cy="163" r="6" fill="#cfad71" opacity=".8"/>
    <path d="M198 155H140M301 155H359M250 181V220" fill="none" stroke="#aa8b54" stroke-width="1" stroke-dasharray="3 5" opacity=".7"/>
  </svg>`;
}

/** A character outline with the supported equipment positions. */
function renderEquipmentFigure(equipped = {}) {
  const items = equipped && typeof equipped === 'object' ? equipped : {};
  const slots = LU_SLOTS.map(slot => {
    const item = items[slot.id] && typeof items[slot.id] === 'object' ? items[slot.id] : null;
    const name = item?.name || 'Empty';
    const guide = item ? quickItemGuidance(item, items, { equipped: true }) : null;
    const label = item ? `Inspect equipped ${slot.label.toLowerCase()}: ${name}, ${guide.rarityName}, ${guide.label}` : `${slot.label} slot is empty`;
    return `<button type="button" class="gv-loadout-slot gv-loadout-slot-${slot.id}${item ? '' : ' is-empty'}" data-review-equipped="${slot.id}" aria-label="${LU_escape(label)}" ${item ? '' : 'disabled'}>
      <span class="gv-loadout-slot-kind">${slot.label}</span>
      <span class="gv-loadout-object">${item ? LU_art(item, 128) : '<span class="gv-loadout-empty-mark" aria-hidden="true">◇</span>'}</span>
      <span class="gv-loadout-item-name">${LU_escape(name)}</span>
      ${item ? renderItemGuidance(item, items, { compact: true, equipped: true }) : ''}
      <span class="gv-loadout-action">${item ? 'Inspect' : 'Not equipped'}</span>
    </button>`;
  }).join('');
  return `<section class="gv-loadout" aria-label="Equipped gear">
    <header class="gv-loadout-heading"><h2>Your equipment</h2><p>Tap a slot to inspect.</p></header>
    <div class="gv-loadout-stage">${LU_figure()}${slots}</div>
  </section>`;
}

/** Eight visible item spaces; this view does not change pack capacity or packing. */
function renderPackGrid(items = [], { capacity = 8, equipped = {}, picks = {} } = {}) {
  const cap = Number.isInteger(capacity) && capacity > 0 && capacity <= 64 ? capacity : 8;
  const packed = Array.isArray(items) ? items.filter(item => item && typeof item === 'object') : [];
  const occupied = packed.map((item, index) => {
    const name = item.name || 'Unnamed item', type = LU_type(item), identified = item.uid !== undefined && item.uid !== null;
    const guide = quickItemGuidance(item, equipped, {picks});
    const explanation=[guide.reason,guide.powerNote||guide.contextNote||guide.tradeoff].filter(Boolean).join(', ');
    return `<div class="gv-pack-grid-cell" role="listitem"><button type="button" class="gv-pack-grid-item" ${identified ? `data-review-pack="${LU_escape(item.uid)}"` : 'disabled'} aria-label="${LU_escape(`Inspect pack item ${index + 1}: ${name}, ${type.toLowerCase()}, ${guide.rarityName}, ${guide.label}${explanation?', '+explanation:''}`)}">
      <span class="gv-pack-grid-number" aria-hidden="true">${index + 1}</span>
      <span class="gv-pack-grid-object">${LU_art(item, 96)}</span>
      <span class="gv-pack-grid-name">${LU_escape(name)}</span>
      ${renderItemGuidance(item, equipped, { compact: true, picks })}
      <span class="gv-pack-grid-kind">${type}</span>
    </button></div>`;
  });
  const empty = Array.from({ length: Math.max(0, cap - packed.length) }, (_, offset) => `<div class="gv-pack-grid-cell gv-pack-grid-empty" role="listitem" aria-label="Empty pack space ${packed.length + offset + 1}"><span class="gv-pack-grid-number" aria-hidden="true">${packed.length + offset + 1}</span><span class="gv-pack-grid-empty-mark" aria-hidden="true">◇</span><span>Empty</span></div>`);
  return `<section class="gv-pack-grid" aria-label="Expedition pack overview">
    <header class="gv-pack-grid-heading"><div><h2>Expedition pack</h2><p>Compared with equipped gear. Tap to inspect.</p></div><span class="gv-pack-grid-count">${packed.length} / ${cap} item spaces</span></header>
    <details class="gv-comparison-help"><summary>How we compare</summary><p>General combat guidance: attack rate, survival, mobility and reach. Pickup has little weight. Powers and darkness bonuses are shown separately.</p></details>
    <div class="gv-pack-grid-spaces" role="list" aria-label="Pack item spaces">${occupied.join('')}${empty.join('')}</div>
    ${packed.length > cap ? '<p class="gv-pack-grid-overflow">All carried items are shown. The pack is over capacity.</p>' : ''}
  </section>`;
}
