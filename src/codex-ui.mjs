// Gloamvault's illustrated frontispiece and expedition atlas.
// Original key art is embedded below as an optimized WebP: no network image dependency.
// Illustration provenance: generated for Gloamvault, 14 November 2026; original PNG retained.
const GLOAM_KEYART = '__ASSET_DATA_URI__:assets/gloam-keyart.webp';
const CODEX_REGIONS = Object.freeze([
  { depth: 1, roman: 'I', name: 'The Ash Reliquary', subtitle: 'Where the last lamps were kept', color: '#dfb971', description: 'Waxbound halls. A light that refuses to die.', boss: 'The Tallow Warden' },
  { depth: 2, roman: 'II', name: 'The Drowned Ossuary', subtitle: 'The dead remember the tide', color: '#9fcfc7', description: 'Black water. Buried bells. Names without voices.', boss: 'The Bellkeeper' },
  { depth: 3, roman: 'III', name: 'The Cinder Works', subtitle: 'A furnace beneath the world', color: '#efa477', description: 'Cold iron. Furnace light. An unfinished vigil.', boss: 'The Cinder Regent' },
]);
const codexArtCache = new Map();
const codexEscape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Original concept-art frontispiece, isolated from playable scenery. */
function gloamKeyArtDataUrl() { return GLOAM_KEYART; }

/** Main title preserves the start/resume controls and an explicit input explanation. */
function renderGloamTitle({ resumeAvailable = false, touch = false, controls = null } = {}) {
  const guidance = controls || (touch
    ? 'Drag the left half of the screen to move. Strike and Dodge sit under your right thumb. Best held sideways.'
    : 'WASD or arrows to move. Space or click to strike. Shift or right-click to dodge. I for the pack, Q to cast, R for town portal, V for map, P to pause, M to mute.');
  return `<section class="gv-frontispiece">
    <img class="gv-frontispiece-art" src="${GLOAM_KEYART}" alt="A lantern-bearing knight approaches a vast cathedral sealed in ivory wax." decoding="async" fetchpriority="high">
    <div class="gv-frontispiece-shade" aria-hidden="true"></div>
    <div class="gv-frontispiece-frame" aria-hidden="true"></div>
    <div class="gv-frontispiece-copy">
      <span class="gv-title-sigil" aria-hidden="true">${codexLanternMark()}</span>
      <p class="gv-title-eyebrow">An expedition into the last light</p>
      <h1>Gloamvault</h1>
      <p class="gv-title-promise">Carry something worth <br>remembering home.</p>
      <div class="gv-title-rule" aria-hidden="true"><i></i><b>✦</b><i></i></div>
      <p class="gv-line gv-title-intro">Your flame is your life and your only light. It burns down when something hits you, and the darker it gets, the less you see coming.</p>
      <div class="gv-actions gv-title-actions"><button type="button" class="gv-go" id="gv-begin">Enter camp <span aria-hidden="true">↗</span></button>${resumeAvailable ? '<button type="button" class="gv-mini" id="gv-resume">Resume expedition</button>' : ''}<a class="gv-mini gv-dev-link" href="/development/workshop/" target="_blank" rel="noopener" aria-label="Open Gloamvault art and development in a new tab">Art &amp; making <span aria-hidden="true">↗</span></a></div>
      <details class="gv-title-controls"><summary>${touch ? 'Touch controls' : 'Keyboard & mouse'}</summary><p>${codexEscape(guidance)}</p></details>
    </div>
    <p class="gv-title-footer"><span>Explore the forgotten. Defy the dark.</span><span class="gv-title-footer-seal" aria-hidden="true">I · II · III</span></p>
  </section>`;
}

function codexLanternMark() {
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 100" fill="none"><path d="M40 3 66 18v54L40 96 14 72V18Z" stroke="currentColor" opacity=".35"/><path d="M31 34V23a9 9 0 0 1 18 0v11M23 37h34l-5 37H28Z" stroke="currentColor" stroke-width="1.5"/><path d="M23 37 31 29h18l8 8M27 68h26M40 39v24" stroke="currentColor"/><path d="M40 65c-13-8-2-17 1-26-1 11 12 15-1 26Z" fill="currentColor"/><path d="M7 48H2m71 0h5M40 6V1M40 96v4" stroke="currentColor"/></svg>';
}

/** Small original scenes support region selection without external assets. */
function regionArtworkDataUrl(depth = 1) {
  const index = Math.max(0, Math.min(2, Math.floor(Number(depth) || 1) - 1));
  const key = 'region-' + index;
  if (codexArtCache.has(key)) return codexArtCache.get(key);
  const palette = [
    ['#151220', '#30263a', '#b69765', '#eecb84', '#866c5e'],
    ['#0d1820', '#203d45', '#6c9b9d', '#b7d8b9', '#537078'],
    ['#1d1119', '#46282a', '#af7351', '#f4b575', '#754c45'],
  ][index];
  const [night, stone, metal, glow, edge] = palette;
  const arch = (x, w, h, opacity = 1) => `<path d="M${x-w/2} 160V${160-h/2}Q${x-w/2} ${160-h*.8} ${x} ${160-h}Q${x+w/2} ${160-h*.8} ${x+w/2} ${160-h/2}V160Z" fill="${night}" stroke="${edge}" stroke-width="2" opacity="${opacity}"/>`;
  let scene = '';
  if (index === 0) {
    scene = `${arch(64,70,165,.55)}${arch(256,70,165,.55)}${arch(160,132,185)}
      <path d="M98 142 109 35 160 11 211 35 222 142Z" fill="${metal}" opacity=".25"/>
      <path d="M124 145V74l36-27 36 27v71Z" fill="#1b1720" stroke="${metal}" stroke-width="2"/>
      <path d="M127 78h66M131 137h58M137 71v66m46-66v66m-23-82v82" stroke="${metal}" stroke-width="3"/>
      <path d="M143 132 151 86 160 70 169 86 177 132Z" fill="url(#codex-fire)"/>
      <path d="M151 132c-9-15 5-29 10-43-2 17 17 30 0 43Z" fill="${glow}"/>
      <path d="M94 138v-30l6 4 5-27 7 7 7-36 7 29 3-16 5 31 7-15v54m38 0 6-47 5 21 9-49 7 15 9-29 4 42 7-13 6 49" fill="none" stroke="#c6b89d" stroke-width="4" opacity=".75"/>`;
  } else if (index === 1) {
    scene = `${arch(59,82,170,.55)}${arch(261,82,170,.55)}${arch(160,146,200)}
      <path d="M142 5h36v36h-36Z" fill="#5f9394" opacity=".4"/><path d="M160 5v36m-18-20h36" stroke="${metal}"/>
      <path d="M154 30h12v29h-12Z" fill="${metal}"/>
      <path d="M128 114c14-12 4-45 32-55 28 10 18 43 32 55l7 6h-78Z" fill="${stone}" stroke="${metal}" stroke-width="2"/>
      <path d="M136 111c6-10 8-36 24-43m-25 39h51m-58 9h64" fill="none" stroke="${glow}" stroke-opacity=".55"/>
      <ellipse cx="160" cy="120" rx="39" ry="5" fill="#101e27" stroke="${metal}"/><path d="M155 120v17h10v-17" fill="${metal}"/>
      <path d="M30 136h260v44H30Z" fill="#23404c" opacity=".6"/>
      <path d="M56 140h54m27 6h67m-89 7h40m35 7h66m-162 5h80m-97 9h30m63-4h69" stroke="${glow}" stroke-opacity=".27"/>
      <path d="M74 132V95l12-9 12 9v37m125 0V99l12-9 12 9v33" fill="${stone}" stroke="${metal}"/>
      <path d="M82 99h8m-4-4v15m145-8h8m-4-4v15" stroke="${glow}" opacity=".7"/>`;
  } else {
    scene = `${arch(52,65,160,.45)}${arch(268,65,160,.45)}
      <path d="M105 146V39l20-12h70l20 12v107Z" fill="#221d25" stroke="${metal}" stroke-width="3"/>
      <path d="M116 133V72q44-46 88 0v61Z" fill="url(#codex-fire)" stroke="${metal}" stroke-width="3"/>
      <path d="M119 133c15-26 10-38 29-57-3 20 4 22 10 33 1-27 18-35 20-58 13 20 5 37 18 54l5 28Z" fill="${glow}" opacity=".85"/>
      <path d="M131 67v66m20-83v83m20-83v83m20-66v66" stroke="#382531" stroke-width="5"/>
      <path d="M120 41h80m-80 9h80M96 146h128v9H96Z" stroke="${metal}" stroke-width="3"/>
      <path d="M90 0v98m140-98v98" stroke="${edge}" stroke-width="5" stroke-dasharray="8 4"/>
      <path d="M52 140h34V69H52Zm182 0h34V69h-34Z" fill="${stone}" stroke="${metal}"/>
      <path d="M58 75h22m-22 11h22m-22 11h22m160-22h22m-22 11h22m-22 11h22" stroke="${metal}" opacity=".6"/>`;
  }
  const candles = Array.from({ length: 12 }, (_, i) => {
    const x = i < 6 ? 28 + i * 13 : 228 + (i - 6) * 13, y = 145 - (i % 3) * 7, h = 7 + (i % 4) * 3;
    return `<path d="M${x} ${y}v-${h}" stroke="#c2b09a" stroke-width="3"/><path d="M${x} ${y-h-1}c-4-5 1-6 0-10 5 5 4 7 0 10Z" fill="${glow}"/>`;
  }).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180"><defs><radialGradient id="codex-halo"><stop stop-color="${glow}" stop-opacity=".3"/><stop offset="1" stop-color="${night}" stop-opacity="0"/></radialGradient><linearGradient id="codex-fire" x2="0" y2="1"><stop stop-color="${glow}"/><stop offset="1" stop-color="#874b35"/></linearGradient><linearGradient id="codex-floor" x2="0" y2="1"><stop stop-color="${stone}"/><stop offset="1" stop-color="${night}"/></linearGradient></defs><path fill="${night}" d="M0 0h320v180H0Z"/><path d="M0 112h320v68H0Z" fill="url(#codex-floor)"/><ellipse cx="160" cy="112" rx="150" ry="105" fill="url(#codex-halo)"/>${scene}<path d="M88 157h144m-160 8h176m-192 8h208" stroke="${edge}" stroke-opacity=".5"/>${candles}<path d="M5 5h310v170H5Z" fill="none" stroke="${metal}" stroke-opacity=".2"/><path d="M11 20v-9h9m280 0h9v9M11 160v9h9m280 0h9v-9" fill="none" stroke="${metal}" stroke-opacity=".8"/></svg>`;
  const url = 'data:image/svg+xml,' + encodeURIComponent(svg);
  codexArtCache.set(key, url); return url;
}

/** Region controls use the existing delegated data-depth contract; no duplicate start ids. */
function renderRegionCards({ unlocked = 1, currentDepth = 1, hasWaitingExpedition = false, compact = true } = {}) {
  const open = Math.max(1, Math.min(3, Math.floor(Number(unlocked) || 1)));
  return `<div class="gv-region-atlas${compact ? ' is-compact' : ''}" aria-label="Expedition regions">${CODEX_REGIONS.map(region => {
    const locked = region.depth > open, disabled = locked || hasWaitingExpedition;
    return `<article class="gv-region-card${locked ? ' is-locked' : ''}${region.depth === currentDepth ? ' is-current' : ''}" style="--region-accent:${region.color}"><img src="${regionArtworkDataUrl(region.depth)}" alt="${codexEscape(region.subtitle)}" decoding="async"><div class="gv-region-card-shade" aria-hidden="true"></div><div class="gv-region-card-copy"><span class="gv-region-number">${region.roman} <i></i> ${locked ? 'Unrevealed' : 'Expedition'}</span><h3>${region.name}</h3><p>${region.description}</p><button type="button" class="gv-mini" data-depth="${region.depth}" ${disabled ? 'disabled' : ''}>${locked ? 'Clear the previous region' : hasWaitingExpedition ? 'An expedition is waiting' : 'Enter the ' + (region.depth === 1 ? 'reliquary' : region.depth === 2 ? 'ossuary' : 'works')}<span aria-hidden="true">${disabled ? '◇' : '↗'}</span></button></div></article>`;
  }).join('')}</div>`;
}

/** An engraved boss portrait can be reused in the journal and final reward panel. */
function bossSealDataUrl(depth = 1) {
  const index = Math.max(0, Math.min(2, Math.floor(Number(depth) || 1) - 1));
  const key = 'boss-' + index;
  if (codexArtCache.has(key)) return codexArtCache.get(key);
  const color = CODEX_REGIONS[index].color;
  const crown = index === 0
    ? '<path d="M26 48 20 27l12 7 8-18 10 13 11-17 7 22 12-9-6 25Z" fill="#bfb29c"/><path d="M31 38v18m12-27v19m16-28v29m10-10v15" stroke="#eee0bd" stroke-width="4" stroke-linecap="round"/>'
    : index === 1
      ? '<path d="M25 49c12-9 3-28 25-35 22 7 13 26 25 35l7 8H18Z" fill="#4d7b7d" stroke="#a6c7bd"/><path d="M47 10h6v8h-6ZM22 57h56v5H22Z" fill="#9caf9e"/>'
      : '<path d="m22 48 8-22 13 11 8-25 9 22 16-10-2 25Z" fill="#936b57" stroke="#d8a46c"/><path d="m33 38 8 8 11-20 9 17 10-5" fill="none" stroke="#ffd298" stroke-width="2"/>';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 120"><defs><radialGradient id="boss-vellum"><stop stop-color="${color}" stop-opacity=".2"/><stop offset="1" stop-color="#111019"/></radialGradient></defs><path d="m50 2 42 21v65l-42 29L8 88V23Z" fill="#0c0b12" stroke="${color}" stroke-opacity=".65"/><path d="m50 8 36 18v58l-36 26-36-26V26Z" fill="url(#boss-vellum)" stroke="${color}" stroke-opacity=".2"/>${crown}<path d="m28 47 22-9 22 9-5 31-17 19-17-19Z" fill="#302c35" stroke="${color}" stroke-opacity=".75"/><path d="m33 58 12 4-5 5-8-3Zm34 0-12 4 5 5 8-3Z" fill="${color}"/><path d="m50 61-4 17h8Zm-11 23 11 6 11-6" fill="none" stroke="${color}" stroke-opacity=".65"/><path d="M22 101h56M29 105h42" stroke="${color}" stroke-opacity=".5"/></svg>`;
  const url = 'data:image/svg+xml,' + encodeURIComponent(svg); codexArtCache.set(key, url); return url;
}
