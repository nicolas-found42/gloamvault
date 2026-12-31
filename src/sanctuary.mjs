
// A small walkable home. Solid props agree with the tile map; station prompts
// stand on clear floor in front of them, so touch users never need a precise tap.
const SAN_TILE = 32;
// One authored clearing outline drives both walkable ground and its painted
// bank. The camp is a place worn into a hillside, not a rectangular room.
const SAN_CLEARING = [[7,1.8],[12,1.5],[16.6,2.1],[20.1,2.8],[22.8,4.7],[23.1,8.1],[22.4,11.8],[22,14.8],[20.2,16.8],[17.4,17.4],[13.7,17.1],[10.8,17.6],[7.1,17.2],[4.2,15.8],[3.1,13.1],[2.6,10.2],[2.8,7.5],[3.4,5.1],[5,2.9]];
function sanInside(x, y) {
  let inside = false;
  for (let i = 0, j = SAN_CLEARING.length - 1; i < SAN_CLEARING.length; j = i++) {
    const a = SAN_CLEARING[i], b = SAN_CLEARING[j];
    if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}
function buildSanctuary() {
  const w = 25, h = 19, tiles = new Uint8Array(w * h).fill(T.ROCK);
  const put = (x, y, value) => { tiles[y * w + x] = value; };
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) if (sanInside(x + .5, y + .5)) put(x, y, T.FLOOR);
  // The canvas art's tent, chest, fire and market have honest footprints.
  for (let y = 4; y <= 7; y++) for (let x = 3; x <= 7; x++) put(x, y, T.WALL);
  put(19, 8, T.PILLAR);
  put(12, 9, T.PILLAR);
  for (let y = 12; y <= 13; y++) for (let x = 18; x <= 20; x++) put(x, y, T.WALL);
  const stations = [
    { id: 'stash', kind: 'stash', name: 'The endless coffer', x: 624, y: 320, radius: 54 },
    { id: 'trainer', kind: 'trainer', name: 'The Wickkeeper', x: 208, y: 352, radius: 54 },
    { id: 'descent', kind: 'descent', name: 'The vault gate', x: 400, y: 152, radius: 56 },
    { id: 'return', kind: 'return', name: 'Return portal', x: 240, y: 464, radius: 48 },
    { id: 'merchant', kind: 'merchant', name: 'Mara’s wares', x: 624, y: 464, radius: 54 },
  ];
  return {
    seed: 0, w, h, tiles, camp: true, name: 'The Last Hearth',
    entry: { x: 400, y: 464 }, exit: null, bossCell: -1, vault: null,
    cells: [{ cell: 0, cx: 0, cy: 0, entry: true, boss: false, name: 'The Last Hearth', centre: { x: 12.5, y: 9.5 } }],
    stations, hearth: { x: 400, y: 304 },
    torches: [
      { x: 320, y: 160, lit: true }, { x: 480, y: 160, lit: true },
      { x: 176, y: 304, lit: true }, { x: 656, y: 304, lit: true },
      { x: 336, y: 464, lit: true }, { x: 464, y: 464, lit: true },
    ],
    spawns: [], props: [], landmarks: [],
    lesson: { torch: null, crack: null, husk: null, cache: null },
  };
}

// Continuous ink contours and shaded materials are rendered once at 3× world
// resolution. Geometry above remains the authority for movement and interaction.
const SAN_SCALE = 3;
let sanStill = null, sanStillGroundVersion = -1, sanGrain = null, sanGrainPattern = new WeakMap();
function clearSanctuaryCache() {
  releaseRaster(sanStill); releaseRaster(sanGrain);
  sanStill = null; sanStillGroundVersion = -1; sanGrain = null; sanGrainPattern = new WeakMap();
}
const sanInk = '#242629';
// A tiny, reusable material grain breaks the clean vector sheen. It is painted
// into the static camp surface, never allocated or regenerated per frame.
function sanMaterialGrain(c) {
  if (!c.createPattern) return null;
  if (sanGrain && !rasterUsable(sanGrain)) { releaseRaster(sanGrain); sanGrain = null; sanGrainPattern = new WeakMap(); }
  if (!sanGrain) {
    sanGrain = createRaster(96, 96);
    if (!sanGrain) return null;
    const p = sanGrain.getContext('2d');
    for (let i = 0; i < 760; i++) {
      const x = sanNoise(i, 171) * 96, y = sanNoise(i, 172) * 96;
      p.fillStyle = i % 4 ? 'rgba(8,13,14,.12)' : 'rgba(180,163,132,.09)';
      p.fillRect(x, y, .25 + sanNoise(i, 173) * .75, .25 + sanNoise(i, 174) * .55);
    }
  }
  // Keep patterns with their contexts, including the direct-paint fallback.
  if (!sanGrainPattern.has(c)) sanGrainPattern.set(c, c.createPattern(sanGrain, 'repeat'));
  return sanGrainPattern.get(c);
}
function sanEllipse(c, x, y, rx, ry, fill, stroke, width = 1) {
  c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(); }
}
function sanGradient(c, x, y, w, h, colors, horizontal = false) {
  const g = c.createLinearGradient(x, y, x + (horizontal ? w : 0), y + (horizontal ? 0 : h));
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color)); return g;
}
function sanForm(c, trace, fill, stroke = sanInk, width = .55) {
  c.beginPath(); trace(c); c.closePath(); c.fillStyle = fill; c.fill();
  if (stroke) { const grain = sanMaterialGrain(c); if (grain) { c.fillStyle = grain; c.fill(); } }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.lineJoin = 'round'; c.stroke(); }
}
function sanLine(c, trace, color, width = 1) {
  c.beginPath(); trace(c); c.strokeStyle = color; c.lineWidth = width; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke();
}
// The ground uses the painted kit's broken material edges: narrow contact
// seams, a worn top plane and interrupted light, without a rounded icon rim.
// All variation is position-seeded and is baked only when the camp cache builds.
function sanStone(c, x, y, w, h, light = false, seed = x * 3.17 + y * 11.61) {
  const n = sanNoise(seed, 121), points = [
    [.07,.14],[.29,.025],[.65,.04],[.91,.11],[.99,.37],
    [.94,.77],[.76,.96],[.4,.94],[.1,.98],[.015,.63],
  ].map(([u,v],i) => [x + (u + (sanNoise(seed,i+122)-.5)*.07)*w, y + (v + (sanNoise(seed,i+143)-.5)*.09)*h]);
  const trace = (p,dy=0) => points.forEach(([xx,yy],i) => p[i ? 'lineTo' : 'moveTo'](xx,yy+dy));
  sanForm(c, p => trace(p, Math.min(1.1,h*.12)), 'rgba(14,18,17,.58)', null);
  c.save();c.beginPath();trace(c);c.closePath();
  const top = light ? ['#88806f','#716b5d','#4c4c44'] : n>.55 ? ['#726e60','#595b51','#42483f'] : ['#6c685c','#55554d','#3c433c'];
  c.fillStyle=sanGradient(c,x,y,w,h,top);c.fill();c.clip();
  // The same decoded earth supplies quiet mineral breakup. This is a local,
  // clipped material layer on each slab, not a full-screen photographic filter.
  paintCampGround(c,{x,y,w,h,opacity:.22});
  for(let i=0;i<3;i++){
    const xx=x+sanNoise(seed,i+101)*w,yy=y+sanNoise(seed,i+111)*h,r=Math.max(w,h)*(.2+sanNoise(seed,i+131)*.25);
    const m=c.createRadialGradient(xx,yy,0,xx,yy,r);
    m.addColorStop(0,i===1?'rgba(158,144,113,.14)':'rgba(13,27,23,.18)');m.addColorStop(1,'rgba(28,34,28,0)');
    sanEllipse(c,xx,yy,r,r*.65,m);
  }
  const grain=sanMaterialGrain(c);if(grain){c.fillStyle=grain;c.fill();}
  // Broad shallow fissures and tiny mineral pits belong to this stone, not
  // a noise overlay across the scene. Most edges stay lost into the earth.
  for(let i=0;i<8;i++){
    const xx=x+sanNoise(seed,i+161)*w,yy=y+sanNoise(seed,i+181)*h;
    sanLine(c,p=>{p.moveTo(xx,yy);p.lineTo(xx+w*(.05+sanNoise(seed,i+201)*.09),yy-.25);},i%3?'rgba(19,25,22,.17)':'rgba(195,182,151,.18)',.18+sanNoise(seed,i+221)*.28);
  }
  if(w>9&&n>.37){
    const xx=x+w*(.25+n*.35);
    sanLine(c,p=>{p.moveTo(xx,y-.3);p.lineTo(xx-w*.07,y+h*.32);p.lineTo(xx+w*.06,y+h*.58);p.lineTo(xx-w*.015,y+h*.86);},'rgba(24,29,25,.52)',.33);
  }
  c.restore();
  sanLine(c,p=>{p.moveTo(points[0][0]+w*.03,points[0][1]);p.lineTo(points[1][0],points[1][1]+.1);p.lineTo(points[2][0]-w*.09,points[2][1]+.1);},light?'rgba(198,181,144,.49)':'rgba(169,159,130,.32)',.36);
}
function sanMetal(c, x, y, w, h) {
  c.beginPath(); c.roundRect(x, y, w, h, Math.min(w / 3, 2));
  c.fillStyle = sanGradient(c, x, y, w, h, ['#332e27', '#9e875b', '#685b3e', '#302d28'], true); c.fill();
  c.strokeStyle = '#29232d'; c.lineWidth = .8; c.stroke();
  if (h > 12) for (let yy = y + 4; yy < y + h - 3; yy += 11) sanEllipse(c, x + w / 2, yy, .75, .8, '#e8c997');
}
function sanFlame(c, x, y, h, phase = 0) {
  const sway = Math.sin(phase) * h * .1;
  const g = sanGradient(c, x - h * .2, y - h, h * .4, h, ['#e37537', '#ffcb6a', '#fff1bd']);
  sanForm(c, p => { p.moveTo(x, y); p.bezierCurveTo(x - h * .42, y - h * .2, x - h * .07, y - h * .65, x + sway, y - h); p.bezierCurveTo(x + h * .1, y - h * .64, x + h * .38, y - h * .25, x, y); }, g, null);
  sanForm(c, p => { p.moveTo(x, y - .5); p.quadraticCurveTo(x - h * .15, y - h * .19, x + sway * .4, y - h * .57); p.quadraticCurveTo(x + h * .19, y - h * .17, x, y - .5); }, '#fff4cd', null);
}
function sanWax(c, x, y, width = 4, height = 15) {
  sanEllipse(c, x + width / 2, y + 1, width + 1, 2, '#493d3e');
  c.beginPath(); c.roundRect(x, y - height, width, height, Math.min(1.5, width / 3));
  c.fillStyle = sanGradient(c, x, y, width, height, ['#b8a382', '#eddfb3', '#a18d73'], true); c.fill();
  sanLine(c, p => { p.moveTo(x + width * .25, y - height + 2); p.bezierCurveTo(x - 1, y - height + 1, x + 1, y - height + 7, x - .4, y - height + 8); }, '#eadbb0', 1.5);
  sanEllipse(c, x + width / 2, y - height, width / 2, .9, '#dcd0aa');
  sanLine(c, p => { p.moveTo(x + width / 2, y - height); p.lineTo(x + width / 2, y - height - 2); }, '#372730', .7);
  sanFlame(c, x + width / 2, y - height - 1, Math.min(6,width*1.55));
}
function sanLamp(c, x, y, large = false) {
  const k = large ? 1.3 : 1;
  c.save(); c.translate(x, y); c.scale(k, k);
  sanEllipse(c, 1, 2, 12, 3, 'rgba(8,10,18,.5)');
  sanMetal(c, -2, -15, 4, 17);
  sanForm(c, p => { p.moveTo(-8, -31); p.quadraticCurveTo(0, -37, 8, -31); p.lineTo(7, -14); p.quadraticCurveTo(0, -9, -7, -14); }, sanGradient(c, -8, -31, 16, 19, ['#5d422e', '#d6a455', '#f3cf82'], true));
  sanForm(c, p => { p.moveTo(-11, -32); p.quadraticCurveTo(-2, -34, 0, -39); p.quadraticCurveTo(3, -34, 11, -32); p.lineTo(10, -29); p.quadraticCurveTo(0, -31, -10, -29); }, '#6a533d', '#c9a46a', .7);
  sanEllipse(c, 0, -12, 10, 2.5, '#7f603f', '#cfaa6d', .7);
  sanFlame(c, 0, -15, 14);
  for (const side of [-1, 1]) sanLine(c, p => { p.moveTo(side * 7, -30); p.quadraticCurveTo(side * 9, -22, side * 6, -14); }, '#29252e', 2);
  sanLine(c, p => { p.moveTo(0, -40); p.bezierCurveTo(-5, -46, 7, -47, 5, -41); }, '#bda271', 1.1);
  c.restore();
}
function sanRug(c, x, y, w, h) {
  sanForm(c, p => { p.moveTo(x + 3, y); p.bezierCurveTo(x + w * .35, y + 2, x + w * .7, y - 2, x + w - 4, y + 1); p.lineTo(x + w, y + h - 3); p.quadraticCurveTo(x + w * .5, y + h + 2, x + 1, y + h); }, sanGradient(c, x, y, w, h, ['#54443a', '#3d3631', '#272928']), '#211e2a', 1.2);
  c.strokeStyle = '#ad8a61'; c.lineWidth = .8;
  c.strokeRect(x + 5, y + 4, w - 11, h - 9);
  for (let xx = x + 5; xx < x + w - 4; xx += 5) {
    sanLine(c, p => { p.moveTo(xx, y); p.lineTo(xx - 1.5, y - 3); p.moveTo(xx, y + h); p.lineTo(xx + 1.4, y + h + 3); }, '#a68a65', .6);
  }
  if (w > 45) sanLine(c, p => { p.moveTo(x + w / 2 - 12, y + h / 2); p.lineTo(x + w / 2, y + 6); p.lineTo(x + w / 2 + 12, y + h / 2); p.lineTo(x + w / 2, y + h - 6); p.closePath(); }, '#a98964', .8);
}
function sanKeeper(c) {
  c.save(); c.translate(208, 323); c.scale(.55, .55);
  sanEllipse(c, 1, 2, 14, 4, 'rgba(6,9,16,.5)');
  sanForm(c, p => { p.moveTo(-8, -27); p.quadraticCurveTo(-15, -18, -14, 1); p.quadraticCurveTo(-4, 5, 11, 0); p.lineTo(7, -24); }, sanGradient(c, -14, -28, 28, 32, ['#827566', '#4f505b', '#292d3b'], true));
  sanLine(c, p => { p.moveTo(-5, -22); p.quadraticCurveTo(-11, -7, -8, 0); p.moveTo(5, -22); p.quadraticCurveTo(1, -9, 6, 1); }, '#b5a386', 1);
  sanForm(c, p => { p.moveTo(-10, -27); p.quadraticCurveTo(-12, -38, -2, -42); p.quadraticCurveTo(9, -39, 10, -28); p.lineTo(4, -21); p.lineTo(-5, -21); }, '#75665b', '#29232d');
  sanEllipse(c, 0, -29.5, 5.3, 7, '#c4a27f');
  sanForm(c, p => { p.moveTo(-6, -31); p.quadraticCurveTo(0, -39, 7, -29); p.quadraticCurveTo(2, -33, -6, -31); }, '#37313b', null);
  sanLine(c, p => { p.moveTo(-2.7, -29); p.lineTo(-1.4, -29); p.moveTo(3, -29); p.lineTo(4, -29); }, '#2e2934', .8);
  sanForm(c, p => { p.moveTo(-4, -26); p.quadraticCurveTo(0, -17, 5, -25); p.lineTo(2, -18); }, '#dad0ad', null);
  sanLine(c, p => { p.moveTo(-2, -17); p.lineTo(-2, -3); }, '#c4aa73', 1.5);
  // Open prayer book rests on curved sleeves rather than a square torso.
  sanForm(c, p => { p.moveTo(-16, -13); p.quadraticCurveTo(-9, -17, -1, -12); p.quadraticCurveTo(7, -17, 14, -12); p.lineTo(12, -4); p.quadraticCurveTo(5, -7, -1, -3); p.quadraticCurveTo(-8, -7, -16, -5); }, '#dfceaa', '#503f39', .9);
  sanLine(c, p => { p.moveTo(-1, -12); p.lineTo(-1, -4); p.moveTo(-12, -11); p.quadraticCurveTo(-7, -13, -4, -10); p.moveTo(3, -10); p.lineTo(10, -11); }, '#9f8767', .65);
  sanLine(c, p => { p.moveTo(19, 6); p.lineTo(19, -33); p.quadraticCurveTo(12, -42, 20, -42); p.quadraticCurveTo(27, -42, 23, -35); }, '#a3875c', 2);
  sanWax(c, 17, -30, 4, 8);
  c.restore();
}
function sanMara(c) {
  c.save(); c.translate(624, 398); c.scale(.55, .55);
  sanForm(c, p => { p.moveTo(-10, -20); p.quadraticCurveTo(-17, -12, -14, 7); p.lineTo(13, 7); p.quadraticCurveTo(17, -9, 8, -21); }, sanGradient(c, -14, -24, 29, 31, ['#5b8282', '#34535d', '#263543'], true));
  sanForm(c, p => { p.moveTo(-9, -22); p.quadraticCurveTo(-10, -35, -1, -37); p.quadraticCurveTo(10, -36, 10, -23); p.lineTo(5, -17); p.lineTo(-5, -17); }, '#486d72', '#1d2937');
  sanEllipse(c, 0, -25, 5.3, 6.5, '#d4aa86');
  sanForm(c, p => { p.moveTo(-6, -28); p.quadraticCurveTo(-2, -36, 6, -29); p.lineTo(5, -22); p.quadraticCurveTo(3, -26, 2, -30); p.quadraticCurveTo(-2, -26, -6, -28); }, '#382c32', null);
  sanLine(c, p => { p.moveTo(-3, -25); p.lineTo(-1.7, -25); p.moveTo(2, -25); p.lineTo(3.3, -25); }, '#3a3034', .8);
  sanLine(c, p => { p.moveTo(-8, -19); p.quadraticCurveTo(-4, -8, 9, 2); }, '#c8a06a', 2.3);
  sanForm(c, p => { p.moveTo(4, -5); p.quadraticCurveTo(14, -8, 15, 2); p.lineTo(6, 5); }, '#9e704b', '#392f37');
  sanEllipse(c, 12, -1, 1, 1, '#e2bb7c');
  sanLine(c, p => { p.moveTo(-11, -11); p.quadraticCurveTo(-19, -1, -21, 1); p.moveTo(11, -10); p.quadraticCurveTo(18, -2, 22, 1); }, '#587e7d', 5);
  sanEllipse(c, -21, 1, 3, 2, '#c6a17e'); sanEllipse(c, 22, 1, 3, 2, '#c6a17e');
  c.restore();
}
function sanShelter(c) {
  sanEllipse(c, 178, 249, 94, 23, 'rgba(7,9,17,.35)');
  sanForm(c, p => { p.moveTo(104, 176); p.lineTo(251, 176); p.lineTo(251, 246); p.quadraticCurveTo(180, 252, 104, 246); }, '#211e2a');
  // A tensioned ridge and long draped seams give the tent a recognizable cloth volume.
  sanForm(c, p => { p.moveTo(86, 165); p.quadraticCurveTo(129, 124, 176, 96); p.bezierCurveTo(175, 127, 176, 151, 178, 180); p.quadraticCurveTo(125, 174, 97, 183); }, sanGradient(c, 87, 98, 92, 86, ['#746b55', '#514e42', '#2b3331'], true));
  sanForm(c, p => { p.moveTo(176, 96); p.quadraticCurveTo(226, 124, 269, 165); p.lineTo(255, 184); p.quadraticCurveTo(211, 176, 178, 180); p.quadraticCurveTo(173, 140, 176, 96); }, sanGradient(c, 176, 96, 91, 90, ['#675f4d', '#45483d', '#29312e']));
  for (let i = 1; i < 5; i++) {
    const left = 89 + i * 17, right = 267 - i * 17;
    sanLine(c, p => { p.moveTo(176, 100); p.quadraticCurveTo(left + 18, 142, left, 176); p.moveTo(180, 101); p.quadraticCurveTo(right - 12, 140, right, 176); }, i % 2 ? '#8e8164' : '#34382f', .5);
  }
  sanLine(c, p => { p.moveTo(86, 165); p.quadraticCurveTo(181, 151, 269, 165); }, '#9c8d6b', .7);
  sanForm(c, p => { p.moveTo(104, 184); p.quadraticCurveTo(126, 192, 157, 184); p.quadraticCurveTo(144, 216, 149, 245); p.quadraticCurveTo(128, 240, 107, 248); }, sanGradient(c, 105, 184, 53, 63, ['#544d40', '#383c34', '#222b29']));
  sanForm(c, p => { p.moveTo(195, 184); p.quadraticCurveTo(223, 191, 251, 183); p.lineTo(247, 248); p.quadraticCurveTo(227, 239, 203, 245); p.quadraticCurveTo(207, 212, 195, 184); }, sanGradient(c, 195, 184, 56, 64, ['#625948', '#414239', '#28302c']));
  for (const xx of [117, 131, 221, 236]) sanLine(c, p => { p.moveTo(xx, 191); p.quadraticCurveTo(xx - 4, 219, xx + 1, 240); }, '#80765b', .45);
  sanLine(c, p => { p.moveTo(108, 192); p.lineTo(108, 255); p.moveTo(247, 191); p.lineTo(247, 255); }, '#382f35', 4);
  sanLine(c, p => { p.moveTo(109, 190); p.lineTo(109, 254); p.moveTo(248, 190); p.lineTo(248, 254); }, '#bd9b6b', 1);
  sanLine(c, p => { p.moveTo(88, 165); p.lineTo(76, 252); p.moveTo(268, 166); p.lineTo(281, 251); }, '#a69478', .8);
  sanStone(c, 72, 250, 9, 5); sanStone(c, 277, 249, 9, 5);
  sanRug(c, 150, 238, 53, 25);
  sanForm(c, p => { p.moveTo(157, 216); p.quadraticCurveTo(174, 212, 192, 216); p.lineTo(192, 239); p.quadraticCurveTo(176, 242, 155, 237); }, sanGradient(c, 155, 214, 37, 27, ['#777671', '#4b545e', '#353542']));
  sanEllipse(c, 175, 217, 18, 5, '#9a9783', '#3a3942', .8);
  sanStone(c, 117, 222, 22, 22); sanMetal(c, 122, 221, 3, 23); sanMetal(c, 132, 221, 3, 23);
  sanLine(c, p => { p.moveTo(230, 240); p.lineTo(239, 205); }, '#a4afb0', 2.5);
  sanLine(c, p => { p.moveTo(230, 220); p.lineTo(243, 223); }, '#b79b6e', 2);
  sanLamp(c, 176, 256);
}
function sanGate(c) {
  sanEllipse(c, 400, 143, 65, 11, 'rgba(6,8,17,.45)');
  sanForm(c, p => { p.moveTo(338, 141); p.lineTo(338, 87); p.bezierCurveTo(339, 55, 373, 36, 400, 31); p.bezierCurveTo(431, 37, 462, 58, 463, 88); p.lineTo(463, 141); }, sanGradient(c, 338, 32, 125, 111, ['#716e60', '#474d47', '#2a3331']));
  sanForm(c, p => { p.moveTo(352, 141); p.lineTo(352, 89); p.bezierCurveTo(353, 66, 377, 51, 400, 44); p.bezierCurveTo(422, 51, 447, 66, 448, 89); p.lineTo(448, 141); }, '#111b20', '#777967', .65);
  sanLine(c, p => { p.moveTo(344, 137); p.lineTo(344, 87); p.bezierCurveTo(347, 61, 375, 43, 400, 37); p.bezierCurveTo(427, 44, 454, 62, 457, 87); p.lineTo(457, 137); }, '#8f8b72', .45);
  for (let i = 0; i < 6; i++) {
    const yy = 105 + i * 6, width = 54 + i * 6;
    sanStone(c, 400 - width / 2, yy, width, 7, false);
  }
  for (const side of [-1, 1]) {
    sanStone(c, 400 + side * 58 - 8, 126, 16, 17);
    sanStone(c, 400 + side * 58 - 10, 116, 20, 10, true);
    for (let yy = 76; yy < 116; yy += 14) sanLine(c, p => { p.moveTo(400 + side * 47, yy); p.lineTo(400 + side * 60, yy - 1); }, '#272b39', .8);
  }
  sanForm(c, p => { p.moveTo(394, 33); p.quadraticCurveTo(400, 26, 406, 33); p.lineTo(404, 48); p.lineTo(396, 48); }, '#a68c69', '#38313b');
  sanLine(c, p => { p.moveTo(400, 49); p.lineTo(400, 67); }, '#b99b6a', 1);
  sanLamp(c, 400, 107, true);
}
function sanCoffer(c) {
  sanRug(c, 580, 251, 88, 75);
  sanEllipse(c, 628, 286, 40, 11, 'rgba(8,8,15,.45)');
  sanForm(c, p => { p.moveTo(596, 251); p.lineTo(658, 251); p.lineTo(658, 280); p.quadraticCurveTo(628, 287, 597, 280); }, sanGradient(c, 596, 251, 62, 32, ['#79503c', '#503d38', '#302b34']));
  sanForm(c, p => { p.moveTo(595, 253); p.bezierCurveTo(596, 231, 650, 229, 659, 250); p.lineTo(659, 257); p.quadraticCurveTo(626, 262, 595, 256); }, sanGradient(c, 595, 235, 64, 25, ['#b18a58', '#76533d', '#3e3137']));
  for (const xx of [605, 644]) {
    sanForm(c, p => { p.moveTo(xx - 2, 238); p.quadraticCurveTo(xx - 6, 246, xx - 4, 281); p.lineTo(xx + 2, 282); p.quadraticCurveTo(xx, 245, xx + 4, 237); }, sanGradient(c, xx - 4, 237, 8, 45, ['#d4b47a', '#947347', '#574432'], true));
    for (const yy of [249, 274]) sanEllipse(c, xx - .5, yy, 1, 1, '#e6c894', '#4d3a2d', .6);
  }
  sanLine(c, p => { p.moveTo(598, 258); p.quadraticCurveTo(625, 263, 657, 258); }, '#191e2b', 1.5);
  sanMetal(c, 620, 256, 10, 14); sanEllipse(c, 625, 262, 1.5, 2.4, '#282530');
  sanLine(c, p => { p.moveTo(625, 263); p.lineTo(625, 266); }, '#282530', 1.2);
  for (let i = 0; i < 3; i++) sanStone(c, 670 - i, 268 + i * 4, 20, 4, i === 1);
  sanWax(c, 670, 257, 5, 18);
}
function sanMarket(c) {
  sanRug(c, 574, 433, 104, 31);
  sanEllipse(c, 625, 433, 57, 12, 'rgba(8,9,18,.38)');
  for (const xx of [580, 667]) {
    sanLine(c, p => { p.moveTo(xx, 426); p.lineTo(xx, 354); }, '#302b34', 5);
    sanLine(c, p => { p.moveTo(xx - 1, 425); p.lineTo(xx - 1, 354); }, '#a88a61', 1.2);
  }
  sanMara(c);
  sanForm(c, p => { p.moveTo(574, 355); p.quadraticCurveTo(594, 343, 612, 340); p.quadraticCurveTo(626, 338, 640, 341); p.quadraticCurveTo(657, 347, 676, 355); p.lineTo(673, 363); p.quadraticCurveTo(624, 369, 576, 363); }, sanGradient(c, 574, 340, 104, 27, ['#695b45', '#464438', '#2b302b']));
  for (let i = 0; i < 6; i++) {
    const xx = 578 + i * 16;
    sanForm(c, p => { p.moveTo(xx, 357); p.lineTo(xx + 15, 357); p.quadraticCurveTo(xx + 15, 370, xx + 7, 372); p.quadraticCurveTo(xx - 1, 368, xx, 357); }, i % 2 ? '#514a3a' : '#3a4e4b', '#81795e', .4);
  }
  sanForm(c, p => { p.moveTo(577, 402); p.lineTo(674, 402); p.lineTo(674, 429); p.quadraticCurveTo(626, 434, 577, 428); }, sanGradient(c, 577, 402, 97, 29, ['#785d48', '#44323a', '#2e2935']));
  sanForm(c, p => { p.moveTo(574, 399); p.lineTo(672, 398); p.lineTo(677, 405); p.quadraticCurveTo(626, 410, 575, 406); }, '#aa8762', '#332c34');
  sanLine(c, p => { p.moveTo(579, 411); p.quadraticCurveTo(628, 414, 671, 410); p.moveTo(590, 411); p.lineTo(590, 425); p.moveTo(659, 411); p.lineTo(659, 426); }, '#bd9a6c', .8);
  sanForm(c, p => { p.moveTo(609, 394); p.quadraticCurveTo(621, 391, 632, 395); p.lineTo(630, 402); p.lineTo(607, 402); }, '#dbc29a', '#715345', .7);
  sanLine(c, p => { p.moveTo(614, 395); p.lineTo(624, 400); p.moveTo(625, 395); p.lineTo(617, 400); }, '#967d59', .6);
  sanLine(c, p => { p.moveTo(639, 402); p.lineTo(650, 389); }, '#c3c6bb', 2.5); sanLine(c, p => { p.moveTo(639, 395); p.lineTo(646, 400); }, '#c4a170', 2);
  sanForm(c, p => { p.moveTo(650, 400); p.quadraticCurveTo(648, 393, 652, 392); p.lineTo(652, 388); p.lineTo(656, 388); p.lineTo(656, 392); p.quadraticCurveTo(661, 395, 658, 401); }, '#718c86', '#283840', .8);
  sanLamp(c, 585, 398); sanWax(c, 665, 389, 4, 13);
}
function sanStillCanvas() {
  const canvas = createRaster(800 * SAN_SCALE, 608 * SAN_SCALE);
  if (!canvas) return null;
  const c = canvas.getContext('2d'); c.scale(SAN_SCALE, SAN_SCALE); c.imageSmoothingEnabled = true;
  sanPaintStill(c); return canvas;
}
const sanNoise = (a, b = 0) => { const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return n - Math.floor(n); };
function sanClearingPath(c) {
  c.beginPath();
  SAN_CLEARING.forEach((point, i) => c[i ? 'lineTo' : 'moveTo'](point[0] * SAN_TILE, point[1] * SAN_TILE));
  c.closePath();
}
function sanTrack(c, points, width, seed) {
  // A path is wear in the existing painted earth, not an opaque ribbon laid
  // above it. Overlapping low-opacity patches lose their edges into the grass.
  for (let i=0;i<points.length-1;i++) {
    const a=points[i],b=points[i+1],distance=Math.hypot(b[0]-a[0],b[1]-a[1]);
    for(let j=0;j<distance;j+=8){
      const t=j/distance,k=seed+i*47+j,n=sanNoise(k,1);
      const x=a[0]+(b[0]-a[0])*t+(sanNoise(k,2)-.5)*width*.35,y=a[1]+(b[1]-a[1])*t+(sanNoise(k,3)-.5)*width*.24;
      const radius=width*(.55+n*.42),g=c.createRadialGradient(x,y,0,x,y,radius);
      g.addColorStop(0,'rgba(103,85,58,.13)');g.addColorStop(.48,'rgba(92,77,55,.08)');g.addColorStop(1,'rgba(81,72,51,0)');
      sanEllipse(c,x,y,radius,radius*.68,g);
      if(j%16===0)for(let chip=0;chip<3;chip++){
        const xx=x+(sanNoise(k,chip+11)-.5)*width*1.5,yy=y+(sanNoise(k,chip+21)-.5)*width*.9;
        sanEllipse(c,xx,yy,.35+sanNoise(k,chip+31)*.8,.25+sanNoise(k,chip+41)*.4,chip?'rgba(21,30,24,.28)':'rgba(161,144,109,.22)');
      }
    }
    for(let j=2+sanNoise(seed,i+51)*5;j<distance;j+=17+sanNoise(seed,i+j)*5){
      const t=j/distance,k=seed+i*71+j,n=sanNoise(k,5);if(n<.16)continue;
      const x=a[0]+(b[0]-a[0])*t+(sanNoise(k,6)-.5)*width*.55,y=a[1]+(b[1]-a[1])*t+(sanNoise(k,7)-.5)*width*.32;
      const w=8+n*7,h=4.5+sanNoise(k,8)*4;
      c.save();c.translate(x,y);c.rotate((sanNoise(k,9)-.5)*.36);
      sanStone(c,-w/2,-h/2,w,h,n>.85,k);c.restore();
    }
  }
}
function sanGround(c) {
  c.save();
  // Hide the dungeon tile layer under the whole camp, including its banks.
  // This avoids leaving square paving fragments beyond the clearing outline.
  c.fillStyle = sanGradient(c, 0, 0, 800, 608, ['#171e1d', '#18221d', '#101918']); c.fillRect(0, 0, 800, 608);
  sanClearingPath(c);
  c.fillStyle = sanGradient(c, 80, 70, 660, 490, ['#2d3831', '#354034', '#29362e']); c.fill();
  c.clip();
  // Terrain texture follows the actual walkable clearing, never an invented
  // backdrop. Paths, broken paving and station geometry paint above it.
  paintCampGround(c,{x:0,y:0,w:800,h:608,opacity:.72});
  // Broad, broken soil and moss patches give the clearing a material surface,
  // rather than a flat green silhouette. They stay in the static raster.
  for (let i = 0; i < 95; i++) {
    const x = 70 + sanNoise(i, 81) * 690, y = 50 + sanNoise(i, 82) * 520;
    const w = 12 + sanNoise(i, 83) * 75, h = 7 + sanNoise(i, 84) * 27;
    const colors = i % 3 ? ['rgba(88,98,57,.18)', 'rgba(54,73,45,.13)', 'rgba(45,64,40,0)'] : ['rgba(103,86,61,.23)', 'rgba(72,67,50,.17)', 'rgba(67,61,46,0)'];
    sanForm(c, p => { p.moveTo(x - w, y); p.lineTo(x - w * .6, y - h * .7); p.lineTo(x + w * .1, y - h); p.lineTo(x + w * .8, y - h * .4); p.lineTo(x + w, y + h * .2); p.lineTo(x + w * .3, y + h); p.lineTo(x - w * .6, y + h * .7); }, sanGradient(c, x - w, y - h, w * 2, h * 2, colors), null);
  }
  // Remains of the old stone court survive beneath the hearth and paths.
  // A fractured outline and missing slabs let earth reclaim the old masonry.
  c.save();
  c.beginPath(); c.moveTo(310, 284); c.lineTo(346, 263); c.lineTo(388, 269); c.lineTo(419, 256); c.lineTo(472, 278); c.lineTo(486, 310); c.lineTo(466, 343); c.lineTo(478, 369); c.lineTo(432, 390); c.lineTo(394, 381); c.lineTo(360, 394); c.lineTo(319, 371); c.lineTo(330, 335); c.lineTo(309, 316); c.closePath(); c.clip();
  for (let row = 0; row < 7; row++) for (let col = 0; col < 7; col++) {
    const seed = row * 7 + col;
    if (sanNoise(seed, 91) < .45) continue;
    const x = 303 + col * 27 + (row % 2) * 12, y = 261 + row * 20;
    sanStone(c, x + sanNoise(seed, 92) * 7, y + sanNoise(seed, 93) * 5, 15 + sanNoise(seed, 94) * 11, 9 + sanNoise(seed, 95) * 8, sanNoise(seed, 96) > .82,seed+800);
    if(sanNoise(seed,97)>.62)sanLine(c,p=>{p.moveTo(x+1,y+13);p.quadraticCurveTo(x+4,y+11,x+8,y+14);},'rgba(62,83,45,.48)',.7);
  }
  c.restore();
  // Overlapping grain and worn patches replace the square dungeon paving.
  // The quiet greens make the hearth a refuge without brightening the vaults.
  for (let i = 0; i < 1700; i++) {
    const x = 70 + sanNoise(i, 2) * 690, y = 40 + sanNoise(i, 3) * 535;
    const length = 2 + sanNoise(i, 4) * 9;
    sanLine(c, p => { p.moveTo(x, y); p.lineTo(x + length, y + (sanNoise(i, 5) - .5) * 4); }, i % 3 ? 'rgba(139,143,99,.14)' : 'rgba(10,24,20,.26)', .25 + sanNoise(i, 6) * .65);
  }
  sanTrack(c, [[400,495],[391,457],[405,417],[390,380],[398,344]], 20, 31);
  sanTrack(c, [[398,271],[410,242],[398,205],[400,165]], 17, 53);
  sanTrack(c, [[366,337],[333,344],[296,332],[258,343],[208,352]], 13, 71);
  sanTrack(c, [[438,325],[480,314],[523,325],[569,309],[624,320]], 15, 89);
  sanTrack(c, [[439,375],[487,386],[526,409],[575,438],[624,464]], 17, 107);
  sanTrack(c, [[351,412],[315,432],[276,444],[240,464]], 12, 127);
  for (let i = 0; i < 540; i++) {
    const x = 84 + sanNoise(i, 201) * 655, y = 62 + sanNoise(i, 202) * 490;
    const radius = .35 + sanNoise(i, 203) * 1.4;
    sanEllipse(c, x, y, radius, radius * .48, i % 3 ? 'rgba(128,116,73,.13)' : 'rgba(10,22,19,.28)');
  }
  c.restore();
  // Broken bank stones and low, windblown growth soften the tile-mask edge.
  // They follow the same authored outline rather than a decorative square.
  for (let edge = 0; edge < SAN_CLEARING.length; edge++) {
    if (sanNoise(edge, 31) < .43) continue;
    const a = SAN_CLEARING[edge], b = SAN_CLEARING[(edge + 1) % SAN_CLEARING.length];
    for (let j = 0; j < 5; j++) {
      const seed = edge * 7 + j, n = sanNoise(seed, 11);
      if (n < .17) continue;
      const t = (j + sanNoise(seed, 12) * .8) / 5;
      const x = (a[0] + (b[0] - a[0]) * t) * SAN_TILE + (sanNoise(seed, 13) - .5) * 9, y = (a[1] + (b[1] - a[1]) * t) * SAN_TILE + (sanNoise(seed, 14) - .5) * 10;
      const rock = 4 + n * 6;
      c.save();c.translate(x,y);c.rotate((sanNoise(seed,14)-.5)*.5);
      sanStone(c,-rock,-3,rock*1.7,4+sanNoise(seed,15)*3,n>.8,seed+500);c.restore();
      for(let leaf=0;leaf<3+Math.floor(sanNoise(seed,16)*4);leaf++){
        const angle=-2.8+sanNoise(seed,leaf+20)*2.6,length=3.5+sanNoise(seed,leaf+30)*9;
        const tx=x+Math.cos(angle)*length,ty=y+Math.sin(angle)*length,bend=(sanNoise(seed,leaf+40)-.5)*3;
        sanLine(c,p=>{p.moveTo(x+(leaf-2)*.7,y+1);p.quadraticCurveTo(x+bend,ty+length*.35,tx,ty);},leaf%2?'rgba(51,73,43,.72)':'rgba(102,113,71,.6)',.3+sanNoise(seed,leaf+50)*.32);
      }
      if (edge > 10 && edge < 17 && j % 2 === 0) {
        sanLine(c, p => { p.moveTo(x + 7, y); p.lineTo(x + 10, y - 10); }, '#7a8c57', .7);
        sanEllipse(c, x + 10, y - 11, 1.6, 1.2, j ? '#c0afc3' : '#d7d5af');
      }
    }
  }
}
function sanPaintStill(c) {
  c.lineCap = 'round'; c.lineJoin = 'round';
  sanGround(c);
  // Major structures are separate world entries; this cache is ground only.
  // The Wickkeeper's painted workbench owns its footing, without the old rug.
  sanEllipse(c,240,466,39,16,'rgba(8,15,17,.38)');
  const pool=c.createRadialGradient(237,461,1,240,464,30);
  pool.addColorStop(0,'#182325');pool.addColorStop(.7,'#131d20');pool.addColorStop(1,'#26312c');
  sanEllipse(c,240,464,30,11,pool);
  for(let i=0;i<15;i++){
    const a=i*Math.PI*2/15,seed=600+i;
    c.save();c.translate(240+Math.cos(a)*32,464+Math.sin(a)*12);c.rotate(Math.sin(a)*.16);
    sanStone(c,-3.9,-1.8,6.5+sanNoise(seed,1)*2,3.1+sanNoise(seed,2),i<6&&i%2===0,seed);c.restore();
  }
  for (const [x, y] of [[300, 338], [503, 339], [292, 418], [514, 419], [577, 202]]) {
    sanWax(c, x - 3, y, 2.6, 8); sanWax(c, x + 3, y + 2, 1.7, 5.5);
  }
  for (const x of [310, 494]) {
    sanLine(c, p => { p.moveTo(x - 15, 60); p.lineTo(x + 15, 60); }, '#ad8a59', 2);
    sanForm(c, p => { p.moveTo(x - 13, 61); p.lineTo(x + 13, 61); p.quadraticCurveTo(x + 8, 86, x + 12, 104); p.lineTo(x, 99); p.lineTo(x - 10, 105); p.quadraticCurveTo(x - 7, 86, x - 13, 61); }, sanGradient(c, x - 13, 61, 26, 44, ['#6f4b51', '#413343', '#242b3b']));
    sanLine(c, p => { p.moveTo(x, 69); p.lineTo(x - 6, 78); p.lineTo(x, 87); p.lineTo(x + 6, 78); p.closePath(); p.moveTo(x, 86); p.lineTo(x, 94); }, '#b89a6c', .8);
  }
  for (const [x, y] of [[110, 283], [712, 239], [123, 425], [713, 407]]) {
    sanStone(c, x - 7, y - 3, 14, 6); sanWax(c, x - 1.2, y - 3, 2.4, 7);
  }
}
function sanHearthStill(c) {
  sanEllipse(c, 400, 313, 45, 25, 'rgba(8,10,18,.6)');
  sanEllipse(c, 400, 310, 35, 18, '#28252d', '#aaa08b', 1);
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6 + (sanNoise(i, 70) - .5) * .12, x = 400 + Math.cos(a) * (34 + sanNoise(i, 71) * 5), y = 310 + Math.sin(a) * (17 + sanNoise(i, 72) * 4);
    c.save(); c.translate(x, y); c.rotate(Math.sin(a) * .25 + (sanNoise(i, 73) - .5) * .2);
    sanStone(c, -8, -4, 14 + sanNoise(i, 74) * 4, 8 + sanNoise(i, 75) * 2, i < 6); c.restore();
  }
  for (const [x, y, angle] of [[386, 310, .35], [412, 313, -.45], [397, 320, -.15]]) {
    c.save(); c.translate(x, y); c.rotate(angle);
    sanForm(c, p => { p.moveTo(-17, -3); p.quadraticCurveTo(0, -6, 17, -3); p.lineTo(18, 3); p.quadraticCurveTo(0, 5, -17, 3); }, '#48302c', '#1d202b');
    sanLine(c, p => { p.moveTo(-13, -1); p.quadraticCurveTo(0, -3, 13, -1); }, '#a65e3b', .8); c.restore();
  }
}
function sanFire(c, time) {
  // The painted hearth owns its logs/coals. Flame roots stay in that pit;
  // slender, phase-separated tongues replace the old row of giant icons.
  c.save();const opacity=c.globalAlpha;
  const glow=c.createRadialGradient(400,302,2,400,302,39);
  glow.addColorStop(0,'rgba(255,156,59,.2)');glow.addColorStop(.5,'rgba(226,94,33,.065)');glow.addColorStop(1,'rgba(205,70,29,0)');
  sanEllipse(c,400,307,39,22,glow);
  for(let layer=0;layer<2;layer++)for(let i=0;i<7;i++){
    if(layer&&i!==2&&i!==4)continue;
    const phase=time*(2.3+i*.11)+i*2.17+layer*1.3,x=386+i*4.6+Math.sin(phase*.73)*1.2;
    const base=313+Math.sin(i*1.9)*1.5-layer*.8;
    const h=(layer?6:13)+Math.sin(phase)*3+(i%3===1?6:0),w=layer?1.2:2.9;
    const lean=Math.sin(phase*.91)*3.5,tip=x+lean,mid=base-h*.53;
    const flame=c.createLinearGradient(x,base,x,base-h);
    flame.addColorStop(0,layer?'rgba(255,220,144,.83)':'rgba(198,66,24,.38)');
    flame.addColorStop(.4,layer?'rgba(255,206,119,.8)':'rgba(244,133,40,.66)');
    flame.addColorStop(1,layer?'rgba(255,228,161,0)':'rgba(255,177,69,0)');
    sanForm(c,p=>{p.moveTo(x-w,base);p.bezierCurveTo(x-w*1.4,base-h*.2,tip-w*.7,mid,tip,base-h);p.bezierCurveTo(tip+w*.45,base-h*.68,x-w*.2,base-h*.47,x+w*.5,base-h*.36);p.bezierCurveTo(x+w*.95,base-h*.22,x+w*.8,base-h*.12,x+w,base);},flame,null);
  }
  for(let i=0;i<5;i++){
    const a=(time*(.16+i*.005)+i*.193)%1;
    c.globalAlpha=opacity*(1-a)*.48;
    sanEllipse(c,400+Math.sin(i*2.8+a*5)*(3+a*12),301-a*43,.32-a*.1,.65,'#f6bd73');
  }
  c.globalAlpha=opacity*.025;
  for(let i=0;i<3;i++){
    const a=(time*.085+i/3)%1;
    sanEllipse(c,398+Math.sin(a*7)*7,283-a*44,4+a*8,3+a*5,'#b1aaa0');
  }
  c.restore();
}
function sanLabel(c, text, x, y, bounds = null, player = null) {
  c.save(); c.font = '8px Georgia, serif'; c.textAlign = 'center';
  const w = c.measureText(text).width + 13;
  const visible=sanValidBounds(bounds);
  if (visible) {
    if(x<bounds.x||x>bounds.x+bounds.w||y<bounds.y||y>bounds.y+bounds.h||w+4>bounds.w||bounds.h<17){c.restore();return false;}
    x=Math.max(bounds.x+w/2+2,Math.min(bounds.x+bounds.w-w/2-2,x));
  }
  const fitY=value=>visible?Math.max(bounds.y+10,Math.min(bounds.y+bounds.h-5,value)):value;
  const overlapsKeeper=baseline=>player&&[player.x,player.y].every(Number.isFinite)&&
    x-w/2<player.x+12&&x+w/2>player.x-12&&baseline-8<player.y+8&&baseline+5>player.y-28;
  y=fitY(y);
  if(overlapsKeeper(y)) {
    const alternative=[player.y+24,player.y-36].map(fitY).find(baseline=>!overlapsKeeper(baseline));
    if(alternative===undefined){c.restore();return false;}
    y=alternative;
  }
  c.beginPath(); c.roundRect(x - w / 2, y - 8, w, 13, 4); c.fillStyle = 'rgba(15,20,30,.7)'; c.fill();
  c.strokeStyle = 'rgba(181,154,105,.26)'; c.lineWidth = .5; c.stroke();
  c.fillStyle = '#d2bd94'; c.fillText(text, x, y + .5); c.restore();return true;
}
function drawSanctuary(ctx, time = 0, options = {}) {
  const groundVersion=campGroundArtVersion();
  if (sanStill && (!rasterUsable(sanStill)||sanStillGroundVersion!==groundVersion)) { releaseRaster(sanStill); sanStill = null; }
  if (!sanStill) { sanStill = sanStillCanvas(); sanStillGroundVersion=groundVersion; }
  const ticks = Number.isFinite(time) ? time : 0;
  ctx.save(); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'low';
  if (!sanStill || !drawRaster(ctx, sanStill, 0, 0, 800, 608)) sanPaintStill(ctx);
  const warmth = ctx.createRadialGradient(400, 294, 10, 400, 294, 200);
  warmth.addColorStop(0, 'rgba(242,163,84,.09)'); warmth.addColorStop(1, 'rgba(228,141,70,0)');
  sanEllipse(ctx, 400, 294, 200, 155, warmth);
  // The gate's dark mouth belongs behind people; its stone frame remains in
  // the sorted foreground pass. This prevents a whole translucent gate.
  const structures=sanctuaryStructureEntries({camp:true},{bounds:options.bounds,player:options.player});
  const gate=structures.find(entry=>entry.kind==='gate');
  if(gate)sanPaintGateInterior(ctx,gate);
  if (!options.layered) for(const entry of structures)drawSanctuaryStructure(ctx,entry,{time:ticks,player:options.player});
  for (let i = 0; i < 7; i++) {
    const a = (ticks * .025 + i * .153) % 1;
    ctx.globalAlpha = Math.sin(a * Math.PI) * .16;
    sanEllipse(ctx, 318 + i * 29 + Math.sin(a * 6 + i) * 11, 245 - a * 81, .7, .7, '#f0d9aa');
  }
  ctx.globalAlpha = 1;
  if (options.portalActive !== false) {
    sanEllipse(ctx, 240, 464, 24, 8, 'rgba(92,146,168,.12)', 'rgba(155,207,216,.5)', .9);
    for (let i = 0; i < 6; i++) {
      const a = (ticks * .12 + i / 6) % 1;
      ctx.globalAlpha = (1 - a) * .55;
      sanEllipse(ctx, 240 + Math.sin(i * 2 + a * 4) * 17, 463 - a * 33, .7, 1.2, '#c7e6e0');
    }
  }
  ctx.globalAlpha = 1;
  if (options.labels===true||(!options.layered&&options.labels!==false))drawSanctuaryLabels(ctx,options);
  ctx.restore();
}


const SAN_STRUCTURES = Object.freeze([
  {kind:'shelter',x:178,y:256,width:208,height:170},
  {kind:'gate',x:400,y:144,width:132,height:120},
  {kind:'coffer',x:624,y:288,width:48,height:42},
  {kind:'wickkeeper',x:208,y:328,width:30,height:36},
  {kind:'market',x:624,y:448,width:112,height:112},
  {kind:'hearth',x:400,y:320,width:48,height:36},
]);
const sanValidBounds=b=>!!b&&[b.x,b.y,b.w,b.h].every(Number.isFinite)&&b.w>0&&b.h>0;
const sanSmooth=(a,b,value)=>{const t=Math.max(0,Math.min(1,(value-a)/(b-a)));return t*t*(3-2*t);};
function sanStructureSize(entry) {
  const aspect=campPaintedArtMetrics(entry.kind)?.aspect;
  if(!(Number.isFinite(aspect)&&aspect>0))return {width:entry.width,height:entry.height};
  const width=Math.min(entry.width,entry.height*aspect);
  return {width,height:width/aspect};
}
// Calibrated to the painted gate's actual dark mouth, in contained-image UVs.
// Sharing these points between clipping and body tests keeps the opening real.
const SAN_GATE_MOUTH=Object.freeze([
  [.33,1],[.36,.95],[.36,.50],[.39,.43],[.45,.38],[.54,.35],
  [.62,.40],[.68,.47],[.69,.53],[.69,.95],[.74,1],
]);
function sanGateOpeningPoints(entry) {
  const {width,height}=sanStructureSize(entry),left=entry.x-width/2,top=entry.y-height;
  return SAN_GATE_MOUTH.map(([u,v])=>[left+u*width,top+v*height]);
}
function sanGateOpeningPath(ctx,entry,append=false) {
  const points=sanGateOpeningPoints(entry);
  if(!append)ctx.beginPath();
  for(let i=0;i<points.length;i++)ctx[i?'lineTo':'moveTo'](...points[i]);
  ctx.closePath();
}
function sanPointInPolygon(point,points) {
  let inside=false;
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const a=points[i],b=points[j];
    if((a[1]>point.y)!==(b[1]>point.y)&&point.x<(b[0]-a[0])*(point.y-a[1])/(b[1]-a[1])+a[0])inside=!inside;
  }
  return inside;
}
function sanGateContainsBody(entry,player) {
  const points=sanGateOpeningPoints(entry);
  return [player.x-12,player.x+12].every(x=>[player.y-28,player.y+6].every(y=>sanPointInPolygon({x,y},points)));
}
function sanStructureAlpha(entry,player) {
  if(!player||![player.x,player.y].every(Number.isFinite)||player.y>=entry.sortY)return 1;
  if(entry.kind==='gate'&&sanGateContainsBody(entry,player))return 1;
  const size=sanStructureSize(entry),top=entry.y-size.height,bottom=player.y+6;
  // Test the complete projected body, not only its centre: a north-facing
  // keeper's lower body can enter an awning before its head reaches the roof.
  if(bottom<=top||player.y-28>=entry.y||Math.abs(player.x-entry.x)>=size.width*.44+12)return 1;
  const horizontal=1-sanSmooth(size.width*.28+12,size.width*.44+12,Math.abs(player.x-entry.x));
  const vertical=sanSmooth(top,top+8,bottom)*(1-sanSmooth(entry.y-8,entry.y,player.y));
  return 1-.76*horizontal*vertical;
}
function sanPaintStructureBody(ctx,entry) {
  let painted=false;
  try{painted=paintCampStructure(ctx,{kind:entry.kind,x:entry.x,y:entry.y,width:entry.width,height:entry.height});}catch{}
  if(!painted){
    const fallback={shelter:sanShelter,gate:sanGate,coffer:sanCoffer,wickkeeper:sanKeeper,market:sanMarket,hearth:sanHearthStill}[entry.kind];
    fallback(ctx);
  }
}
function sanPaintGateInterior(ctx,entry) {
  ctx.save();
  try{sanGateOpeningPath(ctx,entry);ctx.clip();sanPaintStructureBody(ctx,entry);}
  finally{ctx.restore();}
}
/** Major camp art joins the same y-order as actors. It never changes terrain,
 * station reach or save data. Taller art is culled by its top, not just its foot.
 */
function sanctuaryStructureEntries(floor,{bounds,player}={}) {
  if(!floor?.camp)return [];
  return SAN_STRUCTURES.map(shape=>{
    const entry={...shape,id:'camp-'+shape.kind,sortY:shape.y};
    return {...entry,alpha:sanStructureAlpha(entry,player)};
  }).filter(entry=>{
    if(!sanValidBounds(bounds))return true;
    const size=sanStructureSize(entry),pad=24;
    return entry.x+size.width/2+pad>=bounds.x&&entry.x-size.width/2-pad<=bounds.x+bounds.w&&entry.y+pad>=bounds.y&&entry.y-size.height-pad<=bounds.y+bounds.h;
  }).sort((a,b)=>a.sortY-b.sortY||a.x-b.x);
}
/** Art decode failure retains the original painter at its original anchor. */
function drawSanctuaryStructure(ctx,entry,{player,time=0}={}) {
  if(!ctx||!entry||!SAN_STRUCTURES.some(shape=>shape.kind===entry.kind)||![entry.x,entry.y,entry.width,entry.height].every(Number.isFinite)||entry.width<=0||entry.height<=0)return false;
  const ticks=Number.isFinite(time)?time:0;
  const alpha=player?sanStructureAlpha(entry,player):Number.isFinite(entry.alpha)?Math.max(.24,Math.min(1,entry.alpha)):1;
  ctx.save();ctx.globalAlpha*=alpha;ctx.imageSmoothingEnabled=true;
  try {
    if(entry.kind==='gate'){
      const size=sanStructureSize(entry),pad=24;
      const left=entry.x-size.width/2-pad,right=entry.x+size.width/2+pad,top=entry.y-size.height-pad,bottom=entry.y+pad;
      ctx.beginPath();ctx.moveTo(left,top);ctx.lineTo(right,top);ctx.lineTo(right,bottom);ctx.lineTo(left,bottom);ctx.closePath();
      sanGateOpeningPath(ctx,entry,true);ctx.clip('evenodd');
    }
    sanPaintStructureBody(ctx,entry);
    // The atlas contains the pit/logs/coals only. Actual flames, smoke and
    // drifting embers remain live and paint above that pit in the actor layer.
    if(entry.kind==='hearth')sanFire(ctx,ticks);
  } finally {ctx.restore();}
  return true;
}
/** World labels are a separate pass so roofs and actors cannot overpaint them.
 * Hide offscreen centres; clamp whole words, then keep their boxes off the keeper.
 */
function drawSanctuaryLabels(ctx,{bounds,portalActive=true,player}={}) {
  if(!ctx)return 0;
  const labels=[['THE VAULT',400,166],['WICKKEEPER',208,376],['STASH',624,244],[portalActive?'RETURN PORTAL':'QUIET WAYSTONE',240,494],['MARA · LAMPLIGHTER',624,494]];
  let drawn=0;for(const [text,x,y]of labels)if(sanLabel(ctx,text,x,y,bounds,player))drawn++;
  return drawn;
}
