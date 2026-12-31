// Original engraved ability illustrations. Pure SVG data URLs work in DOM cards and Node.
// The same wax, brass, ink and ember palette is shared with the sanctuary interface.
const SEAL_COLORS = {
  ember: ['#f2a35f', '#8b3c27', '#fff0bf'],
  binding: ['#bda6eb', '#4a365f', '#f0defe'],
  ward: ['#a7c9c6', '#36565a', '#e9f4d8'],
  flame: ['#f2bc6b', '#78532b', '#fff0c0'],
  dmg: ['#d8a78c', '#684239', '#f7dfbc'],
  light: ['#edd18a', '#6e5c36', '#fff5ce'],
  move: ['#a7b9d5', '#3b4b68', '#e0eaf9'],
  portal: ['#b6afd9', '#4d426d', '#eee1ff'],
};
const sealUrls = new Map();

function sealSubject(kind, accent, ink, highlight) {
  if (kind === 'ember' || kind === 'flame') return `
    <path d="M43 77C25 68 28 52 39 43c-1 10 3 13 7 14-4-18 9-24 11-40 17 17 9 25 9 35 5-3 6-8 5-13 15 19 15 34-4 43Z" fill="${ink}" stroke="${accent}" stroke-width="1.6"/>
    <path d="M48 75c-9-8-7-17 0-24 0 8 4 11 7 12 0-7 3-10 5-15 11 13 9 23 0 30Z" fill="${accent}"/>
    <path d="M50 75c-3-5-1-10 4-14-1 5 3 7 3 12l-3 5Z" fill="${highlight}"/>
    <path d="m26 31 3-8 3 8-3 3Zm46-8 2-5 2 5-2 3ZM23 55l2-5 2 5-2 3Z" fill="${accent}"/>
    <path d="M24 81h48M30 85h36" stroke="${accent}" opacity=".45"/>`;
  if (kind === 'binding') return `
    <path d="M31 28c-16 18-17 35 0 47M65 28c16 18 17 35 0 47" fill="none" stroke="${accent}" stroke-width="2"/>
    <path d="m29 32-8-3m4 13-8 2m6 11-7 5m10 4-4 8m47-40 8-3m-4 13 8 2m-6 11 7 5m-10 4 4 8" stroke="${accent}" stroke-width="1.5"/>
    <path d="m48 20 21 28-21 30-21-30Z" fill="${ink}" stroke="${accent}" stroke-width="1.4"/>
    <ellipse cx="48" cy="49" rx="22" ry="11" fill="none" stroke="${accent}" stroke-width="2" transform="rotate(-35 48 49)"/>
    <ellipse cx="48" cy="49" rx="22" ry="11" fill="none" stroke="${highlight}" stroke-width="1" transform="rotate(35 48 49)"/>
    <path d="m48 36 7 13-7 13-7-13Z" fill="${accent}"/>
    <path d="M48 42v14m-4-7h8" stroke="${highlight}" stroke-width="1.5"/>`;
  if (kind === 'ward') return `
    <path d="m48 20 26 11-3 25c-3 13-12 21-23 28-11-7-20-15-23-28l-3-25Z" fill="${ink}" stroke="${accent}" stroke-width="2"/>
    <path d="m48 27 19 8-3 20c-2 10-8 16-16 22-8-6-14-12-16-22l-3-20Z" fill="none" stroke="${accent}" opacity=".5"/>
    <path d="M48 33v35m-14-23 14 7 14-7" fill="none" stroke="${accent}" stroke-width="2"/>
    <path d="m48 37 5 13-5 12-5-12Z" fill="${highlight}"/>
    <path d="M17 42h-5m7-11-4-3m62 14h7m-9-11 4-3" stroke="${accent}" stroke-width="1.5"/>`;
  if (kind === 'dmg') return `
    <path d="m28 76 38-47 4-12-11 7-38 47Z" fill="${accent}" stroke="${highlight}" stroke-width="1"/>
    <path d="m26 64 10 9m-5-14 11 10" stroke="${ink}" stroke-width="4"/>
    <path d="m23 70-7 9 5 4 8-9" stroke="${accent}" stroke-width="5"/>
    <path d="m62 37 10 8m-6-17 8 3M42 25l-5-6m-7 20-8-1M66 68l8 7" stroke="${accent}" stroke-width="1.5"/>
    <path d="m48 59 13-3-3 12" fill="none" stroke="${accent}" opacity=".65"/>`;
  if (kind === 'light') return `
    <path d="M40 37h16l6 10-4 27H38l-4-27Z" fill="${ink}" stroke="${accent}" stroke-width="1.6"/>
    <path d="M41 34v-9a7 7 0 0 1 14 0v9M35 46h26M39 70h18" fill="none" stroke="${accent}" stroke-width="2"/>
    <path d="M43 48h10v19H43Z" fill="${accent}" opacity=".5"/>
    <path d="M48 63c-8-5-3-10 1-16 0 6 7 10-1 16Z" fill="${highlight}"/>
    <path d="M48 10V5M25 21l-5-5m54 5 5-5M20 47h-7m63 0h7M25 72l-5 5m54-5 5 5" stroke="${accent}" stroke-width="1.5"/>`;
  if (kind === 'move') return `
    <path d="M55 23c10 12 14 27 9 43-4-10-8-16-15-20 2 11 0 20-6 28l-14 1c14-13 18-30 14-48Z" fill="${ink}" stroke="${accent}" stroke-width="1.7"/>
    <path d="m45 34 10 7m-11 1 11 8m-13 0 10 7" stroke="${highlight}" stroke-width="1.5"/>
    <path d="M24 44h11m-15 9h12m-15 9h10M52 77h18m-8 5h14" stroke="${accent}" stroke-width="1.5"/>`;
  return `
    <ellipse cx="48" cy="50" rx="23" ry="32" fill="${ink}" stroke="${accent}" stroke-width="2"/>
    <ellipse cx="48" cy="50" rx="15" ry="25" fill="#151020" stroke="${accent}" stroke-width="1"/>
    <path d="M41 68c15-3 18-15 10-25-5 8-12 3-10-5-10 8-12 20 0 30Z" fill="${accent}" opacity=".65"/>
    <path d="m48 12 4 6-4 6-4-6ZM22 48l4 3-4 3-4-3Zm52 0 4 3-4 3-4-3ZM48 78l4 6-4 6-4-6Z" fill="${highlight}"/>
    <path d="M27 82h42M34 87h28" stroke="${accent}" opacity=".5"/>`;
}

/** A self-contained, original ability illustration; unknown kinds use the portal seal. */
function spellSealDataUrl(kind = 'ember', size = 128) {
  const key = Object.hasOwn(SEAL_COLORS, kind) ? kind : 'portal';
  const edge = Number.isFinite(size) ? Math.max(32, Math.min(512, Math.round(size))) : 128;
  const cacheKey = key + ':' + edge;
  if (sealUrls.has(cacheKey)) return sealUrls.get(cacheKey);
  const [accent, ink, highlight] = SEAL_COLORS[key];
  let ticks = '';
  for (let i = 0; i < 16; i++) {
    ticks += `<path d="M48 6v${i % 2 ? 2 : 4}" transform="rotate(${i * 22.5} 48 48)"/>`;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${edge}" height="${edge}" viewBox="0 0 96 96">
    <defs><radialGradient id="vellum"><stop stop-color="${ink}" stop-opacity=".7"/><stop offset="1" stop-color="#14111b"/></radialGradient></defs>
    <path d="m48 1 33 14 14 33-14 33-33 14-33-14L1 48l14-33Z" fill="#0c0b10" stroke="#65543d"/>
    <circle cx="48" cy="48" r="41" fill="url(#vellum)" stroke="${accent}" stroke-opacity=".35"/>
    <circle cx="48" cy="48" r="36" fill="none" stroke="${accent}" stroke-opacity=".14"/>
    <g fill="none" stroke="${accent}" stroke-opacity=".6" stroke-width="1">${ticks}</g>
    ${sealSubject(key, accent, ink, highlight)}
    <path d="m12 19 6-6m60 0 6 6M12 77l6 6m60 0 6-6" stroke="#d1b27c" opacity=".6"/>
  </svg>`;
  const url = 'data:image/svg+xml,' + encodeURIComponent(svg);
  sealUrls.set(cacheKey, url);
  return url;
}

// Original painted rites, optimized as 480px WebP illustrations. The matching
// engraved seals remain the compact identity used by the live spell control.
const RITE_PAINTINGS = Object.freeze({
  ember: '__ASSET_DATA_URI__:assets/rite-ember.webp',
  binding: '__ASSET_DATA_URI__:assets/rite-binding.webp',
  ward: '__ASSET_DATA_URI__:assets/rite-ward.webp',
});
const RITE_ART_ALT = Object.freeze({
  ember: 'A wax-mantled knight sends a brilliant lance of fire through the cathedral shadows.',
  binding: 'A knight inscribes a violet circle surrounded by luminous suspended chains.',
  ward: 'A lantern-bearing knight raises a temporary shield of golden candlelight.',
});

function spellPaintingDataUrl(kind = 'ember') {
  return RITE_PAINTINGS[Object.hasOwn(RITE_PAINTINGS, kind) ? kind : 'ember'];
}

/** Illustrated skill-card header; the seal stays in the same visual vocabulary. */
function renderSpellArtwork(kind = 'ember') {
  const id = Object.hasOwn(RITE_PAINTINGS, kind) ? kind : 'ember';
  return `<div class="gv-rite-art" data-rite="${id}"><img class="gv-rite-painting" src="${spellPaintingDataUrl(id)}" alt="${RITE_ART_ALT[id]}" decoding="async"><span class="gv-rite-art-shade" aria-hidden="true"></span><img class="gv-rite-seal" src="${spellSealDataUrl(id, 96)}" width="56" height="56" alt=""></div>`;
}
