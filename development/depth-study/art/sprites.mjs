// Gloamvault sprites. All art is authored here as data and small pose functions that compile
// to palette-index grids; nothing is loaded from a file. A grid is pure data (testable in Node),
// and drawSprite() turns grids into cached canvases in the browser.
//
// Creatures are built per facing (16 directions) rather than rotated as bitmaps, so pixels stay
// on the grid and the light always falls from the upper left whichever way a figure turns.
// Every top-level name is prefixed SPR_ (plus drawSprite) because the build concatenates all
// modules into one scope.

// ------------------------------------------------------------------ palette
// Index 0 is transparent. Ash and cold violet for stone and cloth; ember orange is reserved for
// light, loot and danger; sickly green and wisp violet belong to enemies; wax, leather and
// crypt-water tones for materials. See ART.md.
export const SPR_PALETTE = [
  null,
  '#07060b', '#12101a', '#1d1a28', '#2b2738', '#3d384d', '#575066', '#787089', '#a39bb3', '#d9d3e2',
  '#5a1f10', '#a8381a', '#e8702a', '#ffb14a', '#ffe9a8',
  '#1b2e22', '#3f6b3a', '#8fd66a',
  '#45306f', '#9a7bd0', '#dccbff',
  '#55452f', '#a38a58', '#e9dcae',
  '#2c1d16', '#6a4628',
  '#123032', '#2c6a63',
  '#6ab9b2', '#b9e7d4', '#7d3d28', '#c16f3e',
];
export const SPR_C = {
  NONE: 0, VOID: 1, S1: 2, S2: 3, S3: 4, S4: 5, S5: 6, S6: 7, ASH: 8, BONE: 9,
  E1: 10, E2: 11, E3: 12, E4: 13, E5: 14,
  G1: 15, G2: 16, G3: 17,
  V1: 18, V2: 19, V3: 20,
  W1: 21, W2: 22, W3: 23,
  B1: 24, B2: 25,
  T1: 26, T2: 27,
  T3: 28, T4: 29, R1: 30, R2: 31,
};
export const SPR_DIRS = 16;

const SPR_BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const SPR_LX = -0.55, SPR_LY = -0.83;   // direction towards the light: upper left
const SPR_ZK = 0.5;                     // how far a unit of height lifts a part up the screen

export function SPR_hash(x, y, n = 0) {
  const s = Math.sin(x * 127.1 + y * 311.7 + n * 74.7) * 43758.5453;
  return s - Math.floor(s);
}
const SPR_lerp = (a, b, t) => a + (b - a) * t;
const SPR_TAU = Math.PI * 2;

// ------------------------------------------------------------------ the pixel canvas
// d holds palette indices, e marks emissive pixels (eyes, flames) that show through the dark.
export class SPR_Canvas {
  constructor(w, h) {
    this.w = w; this.h = h;
    this.d = new Uint8Array(w * h);
    this.e = new Uint8Array(w * h);
    this.anchors = {};
  }
  set(x, y, c, emis) {
    x = Math.floor(x); y = Math.floor(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = y * this.w + x;
    this.d[i] = c; this.e[i] = emis && c ? 1 : 0;
  }
  get(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : this.d[y * this.w + x]; }
  rect(x, y, w, h, c, emis) {
    x = Math.round(x); y = Math.round(y);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c, emis);
  }
  /** A shaded, optionally rotated ellipse. ramp runs dark to light. */
  ell(cx, cy, ra, rb, rot, ramp, o = {}) {
    if (typeof ramp === 'number') ramp = [ramp];
    const cs = Math.cos(rot), sn = Math.sin(rot), R = Math.max(ra, rb) + 1;
    const n = ramp.length, dith = o.dither ?? 0.9, bias = o.bias ?? 0, gain = o.gain ?? 0.6;
    for (let y = Math.floor(cy - R); y <= Math.ceil(cy + R); y++) {
      for (let x = Math.floor(cx - R); x <= Math.ceil(cx + R); x++) {
        const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
        const u = dx * cs + dy * sn, v = -dx * sn + dy * cs;
        const q = (u * u) / (ra * ra) + (v * v) / (rb * rb);
        if (q > 1) continue;
        let c = ramp[0];
        if (n > 1) {
          let nu = u / (ra * ra), nv = v / (rb * rb);
          const nl = Math.hypot(nu, nv) || 1; nu /= nl; nv /= nl;
          const nx = nu * cs - nv * sn, ny = nu * sn + nv * cs;
          const t = 0.52 + bias + (nx * SPR_LX + ny * SPR_LY) * Math.sqrt(q) * gain;
          const k = Math.floor(t * n + (SPR_BAYER[(y & 3) * 4 + (x & 3)] / 16 - 0.5) * dith);
          c = ramp[k < 0 ? 0 : k >= n ? n - 1 : k];
        }
        this.set(x, y, c, o.emis);
      }
    }
    return this;
  }
  /** A thick line (capsule), lighter on its lit side. */
  limb(x0, y0, x1, y1, w, ramp, o = {}) {
    if (typeof ramp === 'number') ramp = [ramp];
    const hw = w / 2, n = ramp.length;
    const vx = x1 - x0, vy = y1 - y0, L2 = vx * vx + vy * vy || 1e-6;
    for (let y = Math.floor(Math.min(y0, y1) - hw - 1); y <= Math.ceil(Math.max(y0, y1) + hw + 1); y++) {
      for (let x = Math.floor(Math.min(x0, x1) - hw - 1); x <= Math.ceil(Math.max(x0, x1) + hw + 1); x++) {
        const px = x + 0.5 - x0, py = y + 0.5 - y0;
        let t = (px * vx + py * vy) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ox = px - vx * t, oy = py - vy * t, dist = Math.hypot(ox, oy);
        if (dist > hw) continue;
        let c = ramp[0];
        if (n > 1) {
          const lit = 0.5 + ((ox * SPR_LX + oy * SPR_LY) / (hw || 1)) * 0.6;
          const k = Math.floor(lit * n);
          c = ramp[k < 0 ? 0 : k >= n ? n - 1 : k];
        }
        this.set(x, y, c, o.emis);
      }
    }
    return this;
  }
  line(x0, y0, x1, y1, c, emis) {
    x0 = Math.floor(x0); y0 = Math.floor(y0); x1 = Math.floor(x1); y1 = Math.floor(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (let guard = 0; guard < 400; guard++) {
      this.set(x0, y0, c, emis);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
    return this;
  }
  /** Flat-filled polygon, points as [x, y] pairs. */
  poly(pts, c, emis) {
    let y0 = Infinity, y1 = -Infinity;
    for (const p of pts) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    for (let y = Math.floor(y0); y <= Math.ceil(y1); y++) {
      const yc = y + 0.5, xs = [];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        if ((a[1] <= yc && b[1] > yc) || (b[1] <= yc && a[1] > yc)) xs.push(a[0] + ((yc - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
      }
      xs.sort((p, q) => p - q);
      for (let i = 0; i + 1 < xs.length; i += 2) for (let x = Math.round(xs[i]); x < Math.round(xs[i + 1]); x++) this.set(x, y, c, emis);
    }
    return this;
  }
  /** String rows; map turns a character into a palette index, emis lists glowing characters. */
  stamp(x, y, rows, map, o = {}) {
    x = Math.round(x); y = Math.round(y);
    for (let j = 0; j < rows.length; j++) {
      const row = rows[j];
      for (let i = 0; i < row.length; i++) {
        const ch = row[o.flip ? row.length - 1 - i : i];
        const c = map[ch];
        if (c === undefined || c === 0) continue;
        this.set(x + i, y + j, c, o.emis && o.emis.includes(ch));
      }
    }
    return this;
  }
  /** Copies the opaque pixels of another canvas onto this one. */
  blit(src, dx = 0, dy = 0) {
    for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
      const c = src.d[y * src.w + x];
      if (c) this.set(x + dx, y + dy, c, src.e[y * src.w + x]);
    }
    return this;
  }
  /** A one-pixel outline around everything opaque, so figures hold their edge on lit floor. */
  outline(c = SPR_C.VOID) {
    const { w, h, d } = this, add = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (d[y * w + x]) continue;
      if ((x > 0 && d[y * w + x - 1]) || (x < w - 1 && d[y * w + x + 1]) || (y > 0 && d[(y - 1) * w + x]) || (y < h - 1 && d[(y + 1) * w + x])) add.push(y * w + x);
    }
    for (const i of add) d[i] = c;
    return this;
  }
  /** Sprinkles a colour over pixels that currently hold one of `over`. */
  speckle(c, over, chance, seed = 0, emis) {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (!over.includes(this.d[y * this.w + x])) continue;
      if (SPR_hash(x, y, seed) < chance) this.set(x, y, c, emis);
    }
    return this;
  }
  /** Body-space helper: forward, side (right hand positive) and height to a pixel position. */
  rig(cx, cy, ang) {
    const fx = Math.cos(ang), fy = Math.sin(ang);
    const p = (f, s = 0, z = 0) => [cx + f * fx - s * fy, cy + f * fy + s * fx - z * SPR_ZK];
    return { p, ang, cx, cy };
  }
  mark(name, pt) { this.anchors[name] = [Math.round(pt[0] * 2) / 2, Math.round(pt[1] * 2) / 2]; return this; }
}

/** Crumbles a figure towards a pile of ash. t runs 0 (whole) to 1 (only ash). */
export function SPR_ashify(src, t, cx, cy, pile = 6) {
  const out = new SPR_Canvas(src.w, src.h);
  const C = SPR_C, greys = [C.S3, C.S4, C.S5, C.S6];
  let rmax = 1;
  for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) if (src.d[y * src.w + x]) rmax = Math.max(rmax, Math.hypot(x - cx, y - cy));
  for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
    const c = src.d[y * src.w + x];
    if (!c) continue;
    const r = Math.hypot(x - cx, y - cy) / rmax, n = SPR_hash(x, y, 3);
    if (n < t * 1.5 - (1 - r) * 0.55) continue;                // the edges go first
    // what is left slumps towards the middle and greys over
    const k = 1 - t * 0.45;
    const nx = Math.round(cx + (x - cx) * k), ny = Math.round(cy + (y - cy) * k + t * 1.5);
    const grey = SPR_hash(x, y, 5) < t * 1.25;
    out.set(nx, ny, grey ? greys[Math.min(3, Math.floor(SPR_hash(x, y, 7) * 4))] : c, !grey && t < 0.45 && src.e[y * src.w + x]);
  }
  if (t > 0.35) {
    const g = (t - 0.35) / 0.65;
    out.ell(cx, cy + 2, pile * (0.6 + 0.4 * g), pile * 0.6 * (0.6 + 0.4 * g), 0, [C.S2, C.S3, C.S4, C.S5, C.S6], { dither: 2.2 });
    for (let i = 0; i < 14 * g; i++) {
      const a = SPR_hash(i, 1, 9) * SPR_TAU, rr = pile * (0.7 + SPR_hash(i, 2, 9) * 0.9);
      out.set(cx + Math.cos(a) * rr, cy + 2 + Math.sin(a) * rr * 0.65, SPR_hash(i, 3, 9) < 0.3 ? C.S6 : C.S4);
    }
    if (t < 0.95) out.set(cx + 1, cy + 1, C.E2, true);         // a last ember
  }
  return out;
}

// ------------------------------------------------------------------ registry
// name -> { w, h, ax, ay, frames, dirs, fps, loop, build(frame, angle) -> SPR_Canvas }
export const SPR_DEFS = {};
const SPR_gridCache = new Map();

function SPR_def(name, o) {
  SPR_DEFS[name] = { w: 32, h: 32, ax: 16, ay: 16, frames: 1, dirs: 1, fps: 8, loop: true, kind: 'prop', ...o, name };
}
export function SPR_names() { return Object.keys(SPR_DEFS); }
export function SPR_info(name) { return SPR_DEFS[name] || null; }
/** Nearest built direction for a facing angle in radians (0 is east, positive turns clockwise on screen). */
export function SPR_dirOf(angle, dirs = SPR_DIRS) {
  return ((Math.round((angle / SPR_TAU) * dirs) % dirs) + dirs) % dirs;
}
/** The palette-index grid for one frame and direction: { w, h, d, e, anchors }. Cached. */
export function SPR_frame(name, frame = 0, dir = 0) {
  const def = SPR_DEFS[name];
  if (!def) return null;
  frame = ((Math.floor(frame) % def.frames) + def.frames) % def.frames;
  dir = def.dirs > 1 ? ((Math.floor(dir) % def.dirs) + def.dirs) % def.dirs : 0;
  const key = name + '|' + frame + '|' + dir;
  let g = SPR_gridCache.get(key);
  if (!g) {
    g = def.build(frame, (dir / def.dirs) * SPR_TAU);
    if (g.w !== def.w || g.h !== def.h) throw new Error(`${name}: frame ${frame} is ${g.w}x${g.h}, expected ${def.w}x${def.h}`);
    SPR_gridCache.set(key, g);
  }
  return g;
}
/** Where a named point (lantern, hand, eyes) sits, in pixels from the sprite anchor. */
export function SPR_anchor(name, frame, dir, point) {
  const def = SPR_DEFS[name], g = SPR_frame(name, frame, dir);
  if (!g || !g.anchors[point]) return null;
  return { x: g.anchors[point][0] - def.ax, y: g.anchors[point][1] - def.ay };
}
/** Frame index for a clock in seconds, honouring the sprite's fps and whether it loops. */
export function SPR_frameAt(name, seconds) {
  const def = SPR_DEFS[name];
  if (!def) return 0;
  const i = Math.floor(seconds * def.fps);
  return def.loop ? i % def.frames : Math.min(def.frames - 1, i);
}

// ------------------------------------------------------------------ rasterising (browser only)
const SPR_canvasCache = new Map();
const SPR_rgb = SPR_PALETTE.map((hex) => (hex ? [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)] : [0, 0, 0]));

function SPR_makeCanvas(w, h) {
  if (typeof document !== 'undefined') { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  return new OffscreenCanvas(w, h);
}
/**
 * Turns a grid into a canvas at an integer scale.
 * layer: base | flash (all white) | sil (all black) | glow (emissive pixels only)
 *        | rim (base plus a pale edge) | rimonly (just that edge, for drawing over the dark)
 */
export function SPR_raster(g, scale = 1, layer = 'base', rimIndex = SPR_C.ASH, flip = false) {
  const { w, h, d, e } = g, s = Math.max(1, Math.floor(scale));
  const cv = SPR_makeCanvas(w * s, h * s), cx = cv.getContext('2d');
  const img = cx.createImageData(w * s, h * s), px = img.data;
  const rim = SPR_rgb[rimIndex] || SPR_rgb[SPR_C.ASH];
  const solid = (x, y) => x >= 0 && y >= 0 && x < w && y < h && d[y * w + x] !== 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const sx = flip ? w - 1 - x : x, i = y * w + sx, c = d[i];
    if (!c) continue;
    let r, gg, b, a = 255;
    if (layer === 'flash') { r = 255; gg = 250; b = 240; }
    else if (layer === 'sil') { r = gg = b = 0; }
    else if (layer === 'glow') { if (!e[i]) continue; [r, gg, b] = SPR_rgb[c]; }
    else {
      [r, gg, b] = SPR_rgb[c];
      if (layer === 'rim' || layer === 'rimonly') {
        // an edge pixel is one on the outside of the figure; the lit side gets the stronger rim
        const up = !solid(sx, y - 1) || !solid(sx, y - 2), side = !solid(sx - 1, y) || !solid(sx + 1, y) || !solid(sx - 2, y) || !solid(sx + 2, y);
        const k = up ? 0.8 : side ? 0.5 : 0;
        if (layer === 'rimonly') { if (!k || e[i]) continue; r = rim[0]; gg = rim[1]; b = rim[2]; a = Math.round(255 * k); }
        else if (k && !e[i]) { r = Math.round(r + (rim[0] - r) * k); gg = Math.round(gg + (rim[1] - gg) * k); b = Math.round(b + (rim[2] - b) * k); }
      }
    }
    for (let j = 0; j < s; j++) for (let ii = 0; ii < s; ii++) {
      const o = ((y * s + j) * w * s + x * s + ii) * 4;
      px[o] = r; px[o + 1] = gg; px[o + 2] = b; px[o + 3] = a;
    }
  }
  cx.putImageData(img, 0, 0);
  return cv;
}
/** The cached canvas for a sprite frame. */
export function SPR_canvas(name, frame = 0, dir = 0, scale = 1, layer = 'base', rimIndex = SPR_C.ASH, flip = false) {
  const def = SPR_DEFS[name];
  if (!def) return null;
  frame = ((Math.floor(frame) % def.frames) + def.frames) % def.frames;
  dir = def.dirs > 1 ? ((Math.floor(dir) % def.dirs) + def.dirs) % def.dirs : 0;
  const key = `${name}|${frame}|${dir}|${scale}|${layer}|${rimIndex}|${flip ? 1 : 0}`;
  let cv = SPR_canvasCache.get(key);
  if (!cv) { cv = SPR_raster(SPR_frame(name, frame, dir), scale, layer, rimIndex, flip); SPR_canvasCache.set(key, cv); }
  return cv;
}
export function SPR_clearCache() { SPR_canvasCache.clear(); }

/**
 * Draws a sprite with its anchor at (x, y).
 * opts.scale   integer: canvas pixels per sprite pixel in the cached raster (default 1)
 * opts.unit    context units per sprite pixel when drawing (default: scale). Use scale 3, unit 1
 *              to draw crisp art under a transform where one world unit is about three pixels.
 * opts.dir     0..7, eight-way facing (0 east, 2 south, 4 west, 6 north)
 * opts.angle   facing in radians; creatures snap to the nearest of 16 built directions,
 *              anything without directions (swing arcs, shots) is rotated freely
 * opts.flip    mirror left to right
 * opts.flash   draw the white hit-flash
 * opts.rim     true or a palette index: add the pale rim highlight
 * opts.layer   'glow' (only eyes and flames, for drawing over the darkness), 'rimonly', 'sil'
 * opts.alpha   0..1
 */
export function drawSprite(ctx, name, frame, x, y, opts = {}) {
  const def = SPR_DEFS[name];
  if (!def) return false;
  const scale = Math.max(1, Math.floor(opts.scale || 1)), unit = opts.unit || scale;
  let dir = 0, rot = opts.rotate || 0;
  if (def.dirs > 1) dir = opts.angle !== undefined ? SPR_dirOf(opts.angle, def.dirs) : Math.round(((opts.dir || 0) * def.dirs) / 8);
  else if (opts.angle !== undefined) rot += opts.angle;
  else if (opts.dir) rot += (opts.dir * SPR_TAU) / 8;
  const rimIndex = typeof opts.rim === 'number' ? opts.rim : SPR_C.ASH;
  const layer = opts.flash ? 'flash' : opts.layer ? opts.layer : opts.rim ? 'rim' : 'base';
  const cv = SPR_canvas(name, frame, dir, scale, layer, rimIndex, !!opts.flip);
  const ax = opts.flip ? def.w - def.ax : def.ax;
  const prevA = ctx.globalAlpha, prevS = ctx.imageSmoothingEnabled;
  if (opts.alpha !== undefined) ctx.globalAlpha = prevA * opts.alpha;
  ctx.imageSmoothingEnabled = !!opts.smooth;
  if (rot) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    ctx.drawImage(cv, -ax * unit, -def.ay * unit, def.w * unit, def.h * unit);
    ctx.restore();
  } else {
    ctx.drawImage(cv, x - ax * unit, y - def.ay * unit, def.w * unit, def.h * unit);
  }
  ctx.globalAlpha = prevA; ctx.imageSmoothingEnabled = prevS;
  return true;
}

// ================================================================== the lampbearer
const SPR_LANTERN = ['.#o#.', '#oyo#', 'oyWyo', '#oyo#', '.#o#.'];
const SPR_LANTERN_OUT = ['.###.', '#.-.#', '#---#', '#.-.#', '.###.'];

function SPR_lampbearer(po, ang) {
  const C = SPR_C, c = new SPR_Canvas(32, 32), R = c.rig(16, 17, ang), p = R.p;
  const o = { bob: 0, step: 0, lean: 0, tail: 0, lArm: [6.5, -6.5], rArm: [4.5, 7], squash: 1, stretch: 1, hood: 0, flat: 0, lit: 1, ...po };
  const cloak = o.flat ? [C.S1, C.S2, C.S2, C.S3] : [C.S1, C.S2, C.S3, C.S4];
  const cape = o.flat ? [C.S3, C.S4, C.S5, C.S6] : [C.S4, C.S5, C.S6, C.ASH];
  const hoodR = [C.S5, C.S6, C.ASH, C.ASH, C.BONE];
  const z = (v) => v * o.squash + o.bob;
  let q, a, b;
  // boots
  if (!o.flat) {
    for (const sd of [-1, 1]) { q = p(1.5 + o.lean * 0.4 + 3.4 * o.step * sd, 3 * sd, 0); c.ell(q[0], q[1], 2.4, 2, ang, [C.S1, C.B1, C.B2]); }
  }
  // cloak: three diminishing lobes trailing behind, dark so the pale cape and hood read over it
  const st = o.stretch, w = o.flat ? 1.3 : 1;
  q = p(-10.5 * st, o.tail * 1.5, z(0.5)); c.ell(q[0], q[1], 2.8 * st, 2.4 * w, ang, cloak);
  q = p(-7.5 * st, o.tail * 0.9, z(1)); c.ell(q[0], q[1], 4.2 * st, 4.4 * w, ang, cloak);
  q = p(-3.5 * st + o.lean * 0.3, o.tail * 0.3, z(1.5)); c.ell(q[0], q[1], 5.6 * st, 6.6 * w, ang, cloak);
  // folds: two pale creases running back from the shoulders, and a notched hem
  for (const sd of [-1, 1]) {
    a = p(-2 + o.lean, sd * 3.6 * w, z(1.5)); b = p(-8.5 * st, sd * 2 * w + o.tail * 0.9, z(1));
    c.line(a[0], a[1], b[0], b[1], C.S4);
  }
  for (let i = -1; i <= 1; i++) { q = p(-12.6 * st + Math.abs(i) * 1.6, i * 2 * w + o.tail * 1.5, z(0.5)); c.set(q[0], q[1], C.S5); }
  // arms and hands, under the cape
  const lh = p(o.lArm[0] + o.lean, o.lArm[1], z(3)), rh = p(o.rArm[0] + o.lean, o.rArm[1], z(3));
  a = p(o.lean + 0.5, -5.5 * w, z(3)); c.limb(a[0], a[1], lh[0], lh[1], 2.8, [C.S2, C.S4]);
  a = p(o.lean + 0.5, 5.5 * w, z(3)); c.limb(a[0], a[1], rh[0], rh[1], 2.8, [C.S2, C.S4]);
  c.ell(rh[0], rh[1], 1.5, 1.5, 0, [C.W2, C.W3]);
  c.mark('hand', rh);
  // the lantern, held out on the left
  const lp = p(o.lArm[0] + o.lean + 2.2, o.lArm[1] - 0.6, z(2.5));
  c.ell(lh[0], lh[1], 1.4, 1.4, 0, [C.W2, C.W3]);
  if (o.lit > 0) c.stamp(lp[0] - 2.5, lp[1] - 2.5, SPR_LANTERN, { '#': C.S1, o: o.lit > 0.5 ? C.E3 : C.E2, y: o.lit > 0.5 ? C.E4 : C.E3, W: o.lit > 0.5 ? C.E5 : C.E4 }, { emis: 'oyW' });
  else c.stamp(lp[0] - 2.5, lp[1] - 2.5, SPR_LANTERN_OUT, { '#': C.S1, '-': C.S3 });
  c.mark('lantern', lp);
  // a short pale cape over the shoulders, with a strap and buckle across it
  q = p(o.lean - 0.6, 0, z(3.5)); c.ell(q[0], q[1], 3.9, 6.9 * w, ang, cape);
  a = p(o.lean - 3, -4.6 * w, z(3.6)); b = p(o.lean + 2, 5 * w, z(3.6)); c.line(a[0], a[1], b[0], b[1], C.B2);
  q = p(o.lean - 0.6, 0.2, z(3.6)); c.set(q[0], q[1], C.E3);
  // hood: a peak trailing back, the dome, and the dark of the opening
  q = p(o.lean - 2.4 + o.hood, 0, z(5.5)); c.ell(q[0], q[1], 3, 3, ang, [C.S4, C.S5, C.S6]);
  const hd = p(o.lean + 1.4 + o.hood, 0, z(6.5));
  c.ell(hd[0], hd[1], 4.4, 4.3, ang, hoodR);
  a = p(o.lean - 4.4 + o.hood, 0, z(5.6)); b = p(o.lean + 0.6 + o.hood, 0, z(6.8)); c.line(a[0], a[1], b[0], b[1], C.S5);
  q = p(o.lean + 4.4 + o.hood, 0, z(6.5)); c.ell(q[0], q[1], 1.7, 2.9, ang, [C.VOID, C.VOID, C.S1], { dither: 0 });
  q = p(o.lean + 5.4 + o.hood, 0, z(6.5)); c.set(q[0], q[1], C.W2);            // a glimpse of chin
  c.mark('head', hd);
  return c.outline();
}
function SPR_lampSet(name, frames, fps, loop, pose) {
  SPR_def('lamp.' + name, { frames, fps, loop, dirs: SPR_DIRS, kind: 'lampbearer', ay: 17, build: (f, ang) => SPR_lampbearer(pose(f, frames), ang) });
}
SPR_lampSet('idle', 4, 4, true, (f, n) => { const s = Math.sin((f / n) * SPR_TAU); return { bob: s * 0.5, tail: s * 0.4, lArm: [6.5, -6.5 + s * 0.4] }; });
SPR_lampSet('walk', 6, 11, true, (f, n) => { const s = Math.sin((f / n) * SPR_TAU), k = Math.cos((f / n) * SPR_TAU); return { step: s, bob: Math.abs(k) * 0.9, tail: -s * 1.5, lean: 0.8, lArm: [6.5 + s * 0.8, -6.5], rArm: [4.5 - s * 2, 7] }; });
SPR_lampSet('strike', 4, 14, false, (f) => [
  { lean: -0.8, rArm: [-3, 9.5], tail: 1.2, lArm: [5.5, -7] },
  { lean: 1.6, rArm: [7.5, 6], tail: -1.2, step: 0.6 },
  { lean: 2.6, rArm: [9, -1], tail: -2.2, step: 1, stretch: 1.08 },
  { lean: 1.4, rArm: [5.5, -4.5], tail: -1, step: 0.5 }][f]);
SPR_lampSet('dodge', 3, 12, false, (f) => [
  { lean: 2, squash: 0.7, stretch: 1.2, lArm: [3, -5], rArm: [2, 5], hood: 1.2, tail: 0 },
  { lean: 3, squash: 0.45, stretch: 1.42, lArm: [1, -4.5], rArm: [0, 4.5], hood: 2, tail: 0.8 },
  { lean: 1.5, squash: 0.75, stretch: 1.15, lArm: [4.5, -6], rArm: [3, 6], hood: 0.8, tail: -0.6 }][f]);
SPR_lampSet('hurt', 2, 9, false, (f) => [
  { lean: -2.2, hood: -1.2, lArm: [1.5, -9.5], rArm: [0.5, 9.5], tail: 0, squash: 0.9 },
  { lean: -1.2, hood: -0.6, lArm: [4, -8.5], rArm: [2.5, 8.5], tail: 0.6 }][f]);
SPR_lampSet('dead', 4, 5, false, (f) => [
  { lean: -1, squash: 0.7, hood: -1, lArm: [3, -9], rArm: [1, 9], lit: 0.4 },
  { lean: -1.5, squash: 0.4, hood: 1.5, lArm: [1, -10.5], rArm: [-2, 9.5], flat: 1, lit: 0.4 },
  { lean: -1.5, squash: 0.15, hood: 2.5, lArm: [0, -11], rArm: [-4, 9], flat: 1, stretch: 1.1, lit: 0.4 },
  { lean: -1.5, squash: 0.1, hood: 2.5, lArm: [0, -11], rArm: [-4, 9], flat: 1, stretch: 1.1, lit: 0 }][f]);

// ================================================================== husk
function SPR_husk(po, ang) {
  // Padding keeps the extended strike claws inside the raster without changing world size.
  const C = SPR_C, c = new SPR_Canvas(48, 48), R = c.rig(24, 24.5, ang), p = R.p;
  const o = { bob: 0, lean: 0, sway: 0, ext: [0, 0], spread: [0, 0], head: 0, headS: 0, rag: 0, flat: 0, eyes: 1, ...po };
  const flesh = [C.S1, C.B1, C.B1, C.W1, C.W1], arm = [C.B1, C.W1, C.W2];
  const z = (v) => v * (1 - o.flat * 0.8) + o.bob;
  let q, a, b;
  // rags trailing behind
  for (const sd of [-1, 0, 1]) {
    a = p(-3.5 + o.lean, sd * 3.6, z(1)); b = p(-10 + o.lean - (sd === 0 ? 2 : 0), sd * 5 + o.rag * (1 + sd * 0.3), 0);
    c.limb(a[0], a[1], b[0], b[1], 2.2, [C.S2, C.S3]);
    c.set(b[0], b[1], C.S4);
  }
  // arms first, so the body overlaps their roots: shoulder, elbow, a long forearm, three claws
  for (const sd of [-1, 1]) {
    const i = sd < 0 ? 0 : 1;
    const sh = p(1 + o.lean, sd * 5.4 + o.sway, z(3));
    const el = p(3.5 + o.lean + o.ext[i] * 0.4, sd * (9.4 + o.spread[i] * 0.55), z(3.5));
    const hd = p(9.5 + o.lean + o.ext[i], sd * (6.4 + o.spread[i]), z(1.5));
    c.limb(sh[0], sh[1], el[0], el[1], 3, arm);
    c.limb(el[0], el[1], hd[0], hd[1], 2.4, arm);
    c.ell(el[0], el[1], 1.6, 1.6, 0, [C.W1, C.W2]);
    const base = Math.atan2(hd[1] - el[1], hd[0] - el[0]);
    for (const da of [-0.7, 0, 0.7]) c.line(hd[0], hd[1], hd[0] + Math.cos(base + da) * 3.6, hd[1] + Math.sin(base + da) * 3.6, da === 0 ? C.BONE : C.ASH);
    if (i === 1) c.mark('hand', hd);
  }
  // the hunched back: dark, narrow, with ribs standing out of it
  q = p(-1.5 + o.lean, o.sway, z(2)); c.ell(q[0], q[1], 5.4, 5.8 + o.flat * 1.5, ang, flesh);
  for (let i = 0; i < 3; i++) {
    for (const sd of [-1, 1]) {
      a = p(-4.6 + i * 2.2 + o.lean, sd * 1.2 + o.sway, z(4.5)); b = p(-5.2 + i * 2.2 + o.lean, sd * 4.2 + o.sway, z(3.5));
      c.line(a[0], a[1], b[0], b[1], sd < 0 ? C.S6 : C.S5);
    }
    q = p(-4.6 + i * 2.2 + o.lean, o.sway, z(5)); c.set(q[0], q[1], C.ASH);
  }
  // a lump of old tallow on one shoulder
  q = p(0.6 + o.lean, 3.4 + o.sway, z(5)); c.ell(q[0], q[1], 2, 2.2, ang, [C.W1, C.W2, C.W3]);
  // head: a pale, bald skull pushed forward, sockets dark
  const hx = 5.6 + o.lean + o.head;
  const hp = p(hx, o.headS, z(6));
  c.ell(hp[0], hp[1], 3.5, 3.3, ang, [C.W1, C.W2, C.W3, C.W3, C.BONE]);
  a = p(hx - 2.2, o.headS - 1.2, z(6.5)); b = p(hx + 0.2, o.headS + 0.4, z(6.5)); c.line(a[0], a[1], b[0], b[1], C.W1);
  for (const sd of [-1, 1]) { q = p(hx + 1.7, o.headS + sd * 1.7, z(6)); c.ell(q[0], q[1], 1.3, 1.2, ang, C.VOID); }
  q = p(hx + 3.1, o.headS, z(6)); c.set(q[0], q[1], C.B1);                          // the jaw's gap
  // the eyes: the only thing you see of it in the dark
  if (o.eyes) for (const sd of [-1, 1]) {
    q = p(hx + 1.9, o.headS + sd * 1.7, z(6));
    c.set(q[0], q[1], o.eyes > 1 ? C.E5 : C.E4, true);
  }
  c.mark('eyes', p(hx + 1.9, o.headS, z(6)));
  return c.outline();
}
function SPR_deathSet(prefix, kind, builder, poses, ashFrames, o = {}) {
  const frames = poses.length + ashFrames, size = o.size || 32, mid = size / 2;
  SPR_def(prefix + '.death', {
    frames, fps: o.fps || 9, loop: false, dirs: SPR_DIRS, kind, w: size, h: size, ax: mid, ay: o.ay || mid,
    build: (f, ang) => {
      if (f < poses.length) return builder(poses[f], ang);
      const t = (f - poses.length + 1) / ashFrames;
      const out = SPR_ashify(builder(poses[poses.length - 1], ang), t, mid, (o.ay || mid) + 0.5, o.pile || 6);
      return t >= 1 ? out : out.outline();
    },
  });
}
function SPR_foeSet(prefix, kind, builder, sets, o = {}) {
  for (const [name, frames, fps, loop, pose] of sets) {
    SPR_def(prefix + '.' + name, { frames, fps, loop, dirs: SPR_DIRS, kind, w: o.size || 32, h: o.size || 32, ax: (o.size || 32) / 2, ay: o.ay || (o.size || 32) / 2, build: (f, ang) => builder(pose(f, frames), ang) });
  }
}
SPR_foeSet('husk', 'husk', SPR_husk, [
  ['idle', 4, 4, true, (f, n) => { const s = Math.sin((f / n) * SPR_TAU); return { bob: s * 0.4, sway: s * 0.5, rag: s, ext: [s * 0.6, -s * 0.6] }; }],
  ['move', 4, 7, true, (f, n) => { const s = Math.sin((f / n) * SPR_TAU), k = Math.cos((f / n) * SPR_TAU); return { sway: s * 1.1, rag: -s * 2, ext: [s * 2.6, -s * 2.6], spread: [k, -k], lean: 0.6, head: Math.abs(s) * 0.5, bob: Math.abs(k) * 0.6 }; }],
  ['windup', 3, 7, false, (f) => [
    { lean: -1, ext: [-3, -3], spread: [3, 3], head: -0.5 },
    { lean: -2.2, ext: [-6, -6], spread: [5.5, 5.5], head: -1, eyes: 2 },
    { lean: -3, ext: [-7.5, -7.5], spread: [6.8, 6.8], head: -1.4, eyes: 2, bob: 0.6 }][f]],
  ['strike', 2, 12, false, (f) => [
    { lean: 3, ext: [3.5, 3.5], spread: [-2.6, -2.6], head: 1.2, rag: 0, eyes: 2 },
    { lean: 2, ext: [2, 2.6], spread: [-3.4, -1.5], head: 0.8, eyes: 2 }][f]],
  ['hurt', 2, 9, false, (f) => [
    { lean: -2.6, ext: [-4, 1], spread: [5, 2], head: -1.6, headS: 1.6, sway: -1 },
    { lean: -1.4, ext: [-2, 0], spread: [3, 1], head: -0.8, headS: 0.8, sway: -0.5 }][f]],
], { size: 48 });
SPR_deathSet('husk', 'husk', SPR_husk, [
  { lean: -1, ext: [-4, -5], spread: [6, 5], head: 1, headS: -1.5, flat: 0.4, eyes: 1 },
  { lean: 1, ext: [-6, -3], spread: [7.5, 6.5], head: 2, headS: -2, flat: 1, eyes: 0 },
], 4, { size: 48 });

// ================================================================== skitter
function SPR_skitter(po, ang) {
  const C = SPR_C, c = new SPR_Canvas(32, 32), R = c.rig(16, 16.5, ang), p = R.p;
  const o = { bob: 0, lean: 0, gait: 0, rear: 0, curl: 0, back: 0, splay: 0, eyes: 1, twitch: 0, ...po };
  const shell = o.back ? [C.G1, C.G2, C.W1, C.W2] : [C.VOID, C.S1, C.G1, C.G1, C.G2];
  let q;
  // six legs: hip, a raised knee, a foot. Alternate legs step together.
  const hips = [3.2, 0.2, -2.8], reach = [3.5, 0.5, -3.5];
  for (let i = 0; i < 3; i++) for (const sd of [-1, 1]) {
    const ph = (i % 2 === 0 ? 1 : -1) * sd * o.gait;
    const front = i === 0 ? o.rear : 0;
    const k = 1 - o.curl;
    const hip = p(hips[i] + o.lean, sd * 2.2, 2 + o.bob);
    const knee = p(hips[i] + o.lean + reach[i] * 0.5 * k + front * 2, sd * (7 * k + 2 + o.splay), 6 + front * 3 + o.bob - o.curl * 3);
    const foot = p(hips[i] + o.lean + reach[i] * k + ph * 2.4 + front * 5 + (i === 2 ? -o.twitch : 0), sd * (10.6 * k + 1.5 + o.splay * 2 - front * 3.5), front * 5);
    c.line(hip[0], hip[1], knee[0], knee[1], C.S4);
    c.line(knee[0], knee[1], foot[0], foot[1], C.S3);
    c.set(knee[0], knee[1], C.G2);
    c.set(foot[0], foot[1], C.S5);
  }
  // abdomen, with three pale marks
  q = p(-5.4 + o.lean - o.rear, 0, 2.5 + o.bob + o.rear * 2); c.ell(q[0], q[1], 4.4, 3.5, ang, shell);
  const mark = o.back ? C.W3 : C.G3;
  for (const [f, s] of [[-4.2, 0], [-6.6, -1.5], [-6.6, 1.5]]) { q = p(f + o.lean - o.rear, s, 4 + o.bob + o.rear * 2); c.set(q[0], q[1], mark); }
  // thorax and head
  q = p(-0.2 + o.lean, 0, 3 + o.bob); c.ell(q[0], q[1], 2.9, 2.8, ang, shell);
  const hx = 3.4 + o.lean;
  q = p(hx, 0, 3 + o.bob + o.rear * 2); c.ell(q[0], q[1], 2.5, 2.7, ang, o.back ? shell : [C.S1, C.G1, C.G2]);
  // mandibles
  for (const sd of [-1, 1]) {
    const a = p(hx + 1.6, sd * 1.8, 2.5 + o.bob + o.rear * 2), b = p(hx + 4.2 + o.rear, sd * (0.7 + o.rear * 1.2), 2 + o.bob + o.rear * 2);
    c.line(a[0], a[1], b[0], b[1], C.BONE);
  }
  // a cluster of eyes
  if (o.eyes) {
    for (const sd of [-1, 1]) {
      q = p(hx + 1.3, sd * 1.3, 3.6 + o.bob + o.rear * 2); c.set(q[0], q[1], C.G3, true);
      q = p(hx + 0.2, sd * 2.2, 3.6 + o.bob + o.rear * 2); c.set(q[0], q[1], C.G2, true);
    }
  }
  c.mark('eyes', p(hx + 1.3, 0, 3.6 + o.bob));
  return c.outline();
}
SPR_foeSet('skitter', 'skitter', SPR_skitter, [
  ['idle', 4, 5, true, (f) => [{ twitch: 0 }, { twitch: 1.2, bob: 0.3 }, { twitch: 0 }, { bob: 0.3, gait: 0.2 }][f]],
  ['move', 4, 16, true, (f, n) => { const s = Math.sin((f / n) * SPR_TAU); return { gait: s, lean: 0.6, bob: Math.abs(s) * 0.5 }; }],
  ['windup', 2, 8, false, (f) => [{ rear: 0.5, lean: -1.2 }, { rear: 1, lean: -2.2, bob: 0.5 }][f]],
  ['strike', 2, 14, false, (f) => [{ lean: 4, gait: -1, splay: -0.6, rear: 0.3 }, { lean: 2.6, gait: -0.4 }][f]],
  ['hurt', 2, 9, false, (f) => [{ lean: -2.4, splay: 1.4, curl: 0.15, bob: 1 }, { lean: -1.2, splay: 0.7 }][f]],
]);
SPR_deathSet('skitter', 'skitter', SPR_skitter, [
  { curl: 0.35, back: 1, bob: 1, eyes: 1 },
  { curl: 0.7, back: 1, eyes: 0 },
], 3, { pile: 4 });

// ================================================================== wick-wisp
function SPR_wisp(po, ang) {
  const C = SPR_C, c = new SPR_Canvas(32, 32), R = c.rig(16, 17, ang), p = R.p;
  const o = { bob: 0, lean: 0, wob: 0, orbit: 0, gather: 0, flame: 1, spike: 0, tail: 1, crack: 0, smoke: 0, tilt: 0, eyes: 1, ...po };
  const zf = 5 + o.bob;
  let q;
  // smoke rings, when it is put out
  if (o.smoke > 0) {
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * SPR_TAU + o.smoke, rr = 4 + o.smoke * 7;
      q = p(Math.cos(a) * rr, Math.sin(a) * rr, zf + 3 + o.smoke * 4);
      if (SPR_hash(i, 4, 1) > o.smoke * 0.5) c.set(q[0], q[1], i % 2 ? C.S4 : C.S5);
    }
  }
  // a guttering tail of violet flame streaming behind
  if (o.flame > 0) {
    const segs = [[-4.5, 3.2], [-8, 2.5], [-11, 1.7], [-13.4, 1]];
    segs.forEach(([f, r], i) => {
      q = p(f * o.tail + o.lean, Math.sin(o.wob + i * 1.1) * (0.6 + i * 0.5), zf);
      c.ell(q[0], q[1], r * o.flame + 0.3, r * o.flame * 0.9 + 0.2, ang, [C.V1, C.V1, C.V2]);
    });
  }
  // three motes that circle it, and gather at the front when it draws breath
  for (let i = 0; i < 3; i++) {
    const a = o.orbit + i * 2.094, g = o.gather;
    const mf = SPR_lerp(Math.cos(a) * 9.5, 9 + i * 0.4, g), ms = SPR_lerp(Math.sin(a) * 8.5, (i - 1) * 1.6 * (1 - g), g);
    q = p(mf + o.lean, ms, zf + 1);
    if (o.flame > 0) { c.set(q[0], q[1], C.V2, true); if (g < 0.5) c.set(q[0] + 1, q[1], C.V1); }
  }
  // the candle cup: a ring of wax seen from above, dripping
  const cup = p(o.lean + o.tilt, o.tilt * 0.6, zf);
  if (o.crack < 1) {
    c.ell(cup[0], cup[1], 5.6, 5.4, ang, [C.W1, C.W2, C.W2, C.W3, C.W3]);
    for (const [a, l] of [[2.2, 2.6], [3.9, 2], [5.3, 3], [0.9, 1.6]]) {
      q = p(o.lean + o.tilt + Math.cos(a) * 5.6, Math.sin(a) * 5.6, zf - 2);
      c.set(q[0], q[1], C.W2); c.set(q[0], q[1] + 1, C.W2); if (l > 2) c.set(q[0], q[1] + 2, C.W1);
    }
    c.ell(cup[0], cup[1], 3.7, 3.6, ang, [C.VOID, C.S1, C.V1], { dither: 0.4 });
    if (o.crack > 0) {      // fractures across the cup
      for (const a of [0.4, 2.5, 4.4]) { q = p(o.lean + Math.cos(a) * 5.4, Math.sin(a) * 5.4, zf); c.line(cup[0], cup[1], q[0], q[1], C.S1); }
    }
  } else {                  // the cup in three wedges, drifting apart
    for (const a of [1.4, 3.5, 5.5]) {
      q = p(Math.cos(a) * (3 + o.crack * 1.5), Math.sin(a) * (3 + o.crack * 1.5), zf - (o.crack - 1) * 4);
      c.ell(q[0], q[1], 3, 2.2, a + ang + 1.57, [C.W1, C.W2, C.W3]);
    }
  }
  // the flame in the cup
  if (o.flame > 0) {
    c.ell(cup[0], cup[1], 2.3 * o.flame + o.gather * 0.6, 2.3 * o.flame + o.gather * 0.6, ang, [C.V1, C.V2, C.V3], { emis: true, dither: 0.4 });
    c.set(cup[0], cup[1], C.BONE, true);
    if (o.spike > 0) { q = p(o.lean + 4 + o.spike * 9, 0, zf); c.limb(cup[0], cup[1], q[0], q[1], 2, [C.V2, C.V3], { emis: true }); }
    if (o.gather > 0.4 && !o.spike) { q = p(o.lean + 9.5, 0, zf + 1); c.ell(q[0], q[1], 1 + o.gather * 1.4, 1 + o.gather * 1.4, 0, [C.V2, C.V3, C.BONE], { emis: true, dither: 0 }); }
  }
  // two pale eyes at the front lip
  if (o.eyes && o.flame > 0) for (const sd of [-1, 1]) { q = p(o.lean + o.tilt + 3.2, sd * 1.9, zf + 0.5); c.set(q[0], q[1], C.V3, true); }
  c.mark('eyes', p(o.lean + 3.2, 0, zf + 0.5));
  c.mark('mouth', p(o.lean + 9.5, 0, zf + 1));
  return c.outline();
}
SPR_foeSet('wisp', 'wisp', SPR_wisp, [
  ['idle', 4, 6, true, (f, n) => ({ bob: Math.sin((f / n) * SPR_TAU) * 1.2, wob: f * 1.57, orbit: (f / n) * 2.094, flame: 1 + (f % 2) * 0.08 })],
  ['move', 4, 8, true, (f, n) => ({ bob: Math.sin((f / n) * SPR_TAU) * 0.8, wob: f * 1.57, orbit: (f / n) * 2.094, lean: 1.5, tail: 1.2 })],
  ['windup', 3, 5, false, (f) => [{ gather: 0.35, orbit: 0.4, flame: 1.1 }, { gather: 0.75, flame: 1.2, lean: -0.8 }, { gather: 1, flame: 1.3, lean: -1.6, bob: 0.6 }][f]],
  ['strike', 2, 10, false, (f) => [{ spike: 1, lean: -2.4, flame: 0.8, tail: 0.6, gather: 1 }, { spike: 0.4, lean: -1.2, flame: 0.7, tail: 0.8, orbit: 1 }][f]],
  ['hurt', 2, 9, false, (f) => [{ flame: 0.55, tilt: -2, crack: 0.5, wob: 2, lean: -2, tail: 0.6 }, { flame: 0.75, tilt: -1, crack: 0.5, wob: 3, lean: -1 }][f]],
], { ay: 17 });
SPR_deathSet('wisp', 'wisp', SPR_wisp, [
  { flame: 0.4, crack: 0.5, tail: 0.5, smoke: 0.01 },
  { flame: 0, crack: 0.6, smoke: 0.4, eyes: 0 },
  { flame: 0, crack: 1.3, smoke: 0.9, eyes: 0, bob: -4 },
  { flame: 0, crack: 2.4, smoke: 0, eyes: 0, bob: -9 },
], 3, { ay: 17, pile: 4 });

// ================================================================== the Tallow Warden
const SPR_WLAMP = ['..###..', '.#ooo#.', '#oyyyo#', '#oyWyo#', '#oyyyo#', '.#ooo#.', '..###..'];
function SPR_warden(po, ang) {
  // Its long snuffer swings beyond the old 64px crop. Anchor and rig move together.
  const C = SPR_C, c = new SPR_Canvas(112, 112), R = c.rig(56, 58, ang), p = R.p;
  const o = {
    phase: 1, bob: 0, lean: 0, sway: 0, wob: 0, pole: -0.55, poleLen: 25, grip: [7, -13], lampArm: [6, 16], lamp: 'ember', lampUp: 0,
    candles: 1, flare: 0, head: 0, headS: 0, melt: 0, helmOff: 0, eyes: 1, ...po,
  };
  const p2 = o.phase === 2;
  const wax = p2 ? [C.S1, C.B1, C.B1, C.W1, C.W1] : [C.B1, C.B1, C.W1, C.W1, C.W2, C.W2];
  const rimWax = p2 ? [C.S1, C.B1, C.W1] : [C.B1, C.W1, C.W1, C.W2];
  const iron = [C.S1, C.S2, C.S3, C.S4, C.S5];
  const z = (v) => v * (1 - o.melt * 0.85) + o.bob;
  const spread = 1 + o.melt * 0.42;
  let q, a, b;
  // what it leaves behind it: drips and a smear
  for (let i = 0; i < (p2 ? 9 : 5); i++) {
    q = p(-17 - SPR_hash(i, 1, 2) * (p2 ? 9 : 5) + o.lean, (SPR_hash(i, 2, 2) - 0.5) * (p2 ? 26 : 18) + o.sway, 0);
    c.ell(q[0], q[1], 1 + SPR_hash(i, 3, 2) * 1.4, 0.8 + SPR_hash(i, 4, 2), ang, rimWax);
  }
  // the hem of the mantle: lobes of slumped wax. In its second phase they run long, like wicks.
  const lobes = 13;
  for (let i = 0; i < lobes; i++) {
    const t = (i / lobes) * SPR_TAU + 0.24, wv = Math.sin(o.wob + i * 1.7) * 0.9;
    const long = p2 && i % 2 === 0 ? 4.5 + SPR_hash(i, 5, 2) * 3 : 0;
    const rf = (14.5 + wv + long) * spread, rs = (17 + wv + long) * spread;
    if (Math.cos(t) > 0.82 && !o.melt) continue;                    // open at the front, where the head is
    q = p(-2 + o.lean + Math.cos(t) * rf, Math.sin(t) * rs + o.sway, z(1));
    c.ell(q[0], q[1], 3.8 + (long ? 0.3 : 0), 3.6, t + ang, rimWax);
    if (long) { const q2 = p(-2 + o.lean + Math.cos(t) * (rf + 4), Math.sin(t) * (rs + 4) + o.sway, 0); c.set(q2[0], q2[1], C.W1); }
  }
  // the mantle itself
  q = p(-2 + o.lean, o.sway, z(3)); c.ell(q[0], q[1], 14 * spread, 16.5 * spread, ang, wax, { dither: 1.3 });
  // runnels of soot down it
  for (let i = 0; i < 9; i++) {
    const t = 0.9 + i * 0.58, r0 = 4 + SPR_hash(i, 6, 2) * 3, r1 = 11 + SPR_hash(i, 7, 2) * 3;
    a = p(-2 + o.lean + Math.cos(t) * r0, Math.sin(t) * r0 * 1.15 + o.sway, z(3.5)); b = p(-2 + o.lean + Math.cos(t) * r1 * spread, Math.sin(t) * r1 * 1.15 * spread + o.sway, z(2));
    c.line(a[0], a[1], b[0], b[1], p2 ? C.S1 : C.B1);
  }
  if (p2) {
    // the second phase: the mantle has split, and what burns underneath shows through
    const cracks = [[[-11, -9], [-6, -4], [-8, 1], [-2, 4], [-4, 10]], [[-2, -12], [1, -7], [-3, -3]], [[2, 9], [-1, 13]], [[-12, 3], [-9, 7], [-12, 11]]];
    for (const path of cracks) for (let i = 0; i + 1 < path.length; i++) {
      a = p(path[i][0] + o.lean, path[i][1] + o.sway, z(3.5)); b = p(path[i + 1][0] + o.lean, path[i + 1][1] + o.sway, z(3.5));
      c.limb(a[0], a[1], b[0], b[1], 1.9, C.E2, { emis: true });
      c.line(a[0], a[1], b[0], b[1], i % 2 ? C.E3 : C.E4, true);
    }
    q = p(-6 + o.lean, -4 + o.sway, z(3.5)); c.ell(q[0], q[1], 1.6, 1.6, 0, [C.E4, C.E5], { emis: true, dither: 0 });
  } else {
    // a chain slung across the back, and the ring of keys
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      q = p(-9 + o.lean + Math.sin(t * Math.PI) * 4, SPR_lerp(-13, 12, t) + o.sway, z(4));
      c.set(q[0], q[1], i % 2 ? C.S6 : C.S3);
    }
    q = p(-10 + o.lean, 13 + o.sway, z(3)); c.ell(q[0], q[1], 2, 2, 0, [C.S5]); c.ell(q[0], q[1], 1, 1, 0, [C.B1]);
    c.set(q[0] + 2, q[1] + 2, C.ASH); c.set(q[0] + 1, q[1] + 3, C.S6);
  }
  // the pole arm (its left): a long snuffer, bell at the end
  const sh = p(3 + o.lean, -11 + o.sway, z(7));
  const gr = p(o.grip[0] + o.lean, o.grip[1], z(6));
  if (!o.helmOff) {
    const pa = ang + o.pole;
    const tip = [gr[0] + Math.cos(pa) * o.poleLen, gr[1] + Math.sin(pa) * o.poleLen];
    const butt = [gr[0] - Math.cos(pa) * 7, gr[1] - Math.sin(pa) * 7];
    c.limb(butt[0], butt[1], tip[0], tip[1], 2.3, [C.B1, C.B2]);
    for (const k of [0.3, 0.62]) c.set(SPR_lerp(gr[0], tip[0], k), SPR_lerp(gr[1], tip[1], k), C.S6);
    c.ell(tip[0], tip[1], 4.2, 4.2, 0, [C.S1, C.S2, C.S4, C.S6]);
    c.ell(tip[0], tip[1], 2.2, 2.2, 0, C.VOID);
    c.set(tip[0] + Math.cos(pa) * 4, tip[1] + Math.sin(pa) * 4, C.S6);
    c.mark('pole', tip);
  }
  c.limb(sh[0], sh[1], gr[0], gr[1], 4.4, rimWax);
  c.ell(gr[0], gr[1], 2.4, 2.4, 0, [C.W1, C.W2, C.W3]);
  // the lamp arm (its right)
  const sh2 = p(3 + o.lean, 11 + o.sway, z(7));
  const lh = p(o.lampArm[0] + o.lean, o.lampArm[1], z(6 + o.lampUp));
  c.limb(sh2[0], sh2[1], lh[0], lh[1], 4.4, rimWax);
  c.ell(lh[0], lh[1], 2.4, 2.4, 0, [C.W1, C.W2, C.W3]);
  const lp = p(o.lampArm[0] + o.lean + 1, o.lampArm[1] + 3.6, z(2 + o.lampUp * 2));
  c.line(lh[0], lh[1], lp[0], lp[1], C.S5);
  const lampMap = o.lamp === 'ember' ? { '#': C.S1, o: p2 ? C.E3 : C.E2, y: p2 ? C.E4 : C.E3, W: p2 ? C.E5 : C.E4 }
    : o.lamp === 'violet' ? { '#': C.S1, o: C.V1, y: C.V2, W: C.V3 } : { '#': C.S1, o: C.S2, y: C.S2, W: C.S3 };
  c.stamp(lp[0] - 3.5, lp[1] - 3.5, SPR_WLAMP, lampMap, { emis: o.lamp === 'out' ? '' : 'oyW' });
  c.mark('lamp', lp);
  // iron pauldrons, riveted
  for (const sd of [-1, 1]) {
    q = p(2 + o.lean, sd * 12 + o.sway, z(8)); c.ell(q[0], q[1], 3.2, 4, ang, iron);
    c.set(q[0], q[1], C.S6); c.set(q[0] - 2, q[1] + 1, C.S5);
  }
  // candle stubs sunk in its back
  const stubs = [[-7, -8], [-9, 4], [-2, 9], [-12, -2], [-3, -2]];
  stubs.forEach(([f, s], i) => {
    q = p(f + o.lean, s + o.sway, z(8));
    c.ell(q[0], q[1], 2, 2, 0, [C.W2, C.W3, C.W3]);
    const lit = o.candles > i / stubs.length && (p2 || i % 2 === 0 || o.flare);
    if (lit) {
      c.set(q[0], q[1] - 1, C.E4, true);
      c.set(q[0], q[1] - 2, o.flare || p2 ? C.E5 : C.E3, true);
      if (o.flare || p2) { c.set(q[0], q[1] - 3, C.E4, true); if (o.flare) c.set(q[0], q[1] - 4, C.E3, true); }
    } else c.set(q[0], q[1], C.S1);
  });
  // the helm: an iron hood with a tall crest, and a pale mask at the front with two coals in it
  const hx = 9 + o.lean + o.head + o.helmOff * 9, hs = o.headS + o.helmOff * 7, hz = (v) => z(v) * (o.helmOff ? 0.2 : 1);
  const hp = p(hx, hs, hz(11));
  c.ell(hp[0], hp[1], 6.6, 6, ang, iron);
  // crest: a row of spikes down the middle
  for (let i = 0; i < 4; i++) { q = p(hx - 5 + i * 2.6, hs, hz(13 + (i % 2) * 2)); c.ell(q[0], q[1], 1.3, 1.3, 0, [C.S5, C.S6]); c.set(q[0], q[1] - 1, C.ASH); }
  // mask
  q = p(hx + 3.4, hs, hz(11)); c.ell(q[0], q[1], 3, 4.6, ang, p2 ? [C.W1, C.W2, C.ASH] : [C.S6, C.ASH, C.BONE, C.BONE]);
  a = p(hx + 3.6, hs - 4, hz(11)); b = p(hx + 3.6, hs + 4, hz(11)); c.line(a[0], a[1], b[0], b[1], C.VOID);
  a = p(hx + 4.6, hs, hz(11)); b = p(hx + 6.2, hs, hz(11)); c.line(a[0], a[1], b[0], b[1], C.S3);
  for (const sd of [-1, 1]) {
    q = p(hx - 2, hs + sd * 4, hz(11.5)); c.set(q[0], q[1], C.ASH);    // rivets
    if (o.eyes) {
      q = p(hx + 3.6, hs + sd * 2.2, hz(11));
      c.set(q[0], q[1], p2 || o.eyes > 1 ? C.E5 : C.E4, true);
      const q2 = p(hx + 3.6, hs + sd * 3.2, hz(11)); c.set(q2[0], q2[1], C.E3, true);
    }
  }
  if (p2 && !o.helmOff) {      // the helm has split down one side
    a = p(hx - 4, hs + 1.5, hz(12)); b = p(hx + 1, hs + 5, hz(11)); c.line(a[0], a[1], b[0], b[1], C.E3, true);
    q = p(hx - 1.5, hs + 3.4, hz(11.5)); c.set(q[0], q[1], C.E5, true);
  }
  c.mark('eyes', p(hx + 3.6, hs, z(11)));
  return c.outline();
}
function SPR_wardenSets(prefix, phase) {
  const P = (o) => ({ phase, ...o });
  SPR_foeSet(prefix, 'warden', SPR_warden, [
    ['idle', 4, 4, true, (f, n) => { const s = Math.sin((f / n) * SPR_TAU); return P({ bob: s * 0.6, wob: f * 0.9, lampArm: [6, 16 + s * 0.6], candles: 1 - (f % 2) * 0.3 }); }],
    ['move', 4, 5, true, (f, n) => { const s = Math.sin((f / n) * SPR_TAU), k = Math.cos((f / n) * SPR_TAU); return P({ sway: s * 1.4, wob: f * 1.6, lean: 1 + Math.abs(k) * 0.8, bob: Math.abs(k), pole: -0.55 + s * 0.12, lampArm: [6 - s, 16], head: Math.abs(s) * 0.6 }); }],
    ['sweepwind', 3, 5, false, (f) => [
      P({ pole: -1.2, grip: [4, -15], lean: -1, headS: -1 }),
      P({ pole: -2.0, grip: [0, -16], lean: -2, headS: -2, sway: -1, eyes: 2 }),
      P({ pole: -2.6, grip: [-3, -15.5], lean: -3, headS: -2.6, sway: -1.6, eyes: 2, bob: 0.8, flare: phase === 2 ? 1 : 0 })][f]],
    ['sweep', 3, 11, false, (f) => [
      P({ pole: -1.1, grip: [6, -14], poleLen: 28, lean: 1, headS: -1, eyes: 2 }),
      P({ pole: 0.15, grip: [12, -5], poleLen: 29, lean: 3, sway: 1, eyes: 2 }),
      P({ pole: 1.35, grip: [11, 4], poleLen: 28, lean: 2.4, sway: 2, headS: 1.6, lampArm: [1, 17], eyes: 2 })][f]],
    ['snuff', 4, 4, false, (f) => [
      P({ lampArm: [10, 12], lampUp: 2, pole: -0.2, grip: [9, -10], candles: 0.7 }),
      P({ lampArm: [13, 7], lampUp: 5, pole: 0.35, grip: [12, -6], poleLen: 12, lamp: 'violet', candles: 0.35, lean: 1 }),
      P({ lampArm: [14, 4], lampUp: 8, pole: 0.6, grip: [13, -4], poleLen: 9, lamp: 'violet', candles: 0.01, lean: 1.6, bob: 0.8 }),
      P({ lampArm: [14, 4], lampUp: 8, pole: 0.9, grip: [14, -2], poleLen: 6, lamp: 'out', candles: 0, lean: 2, eyes: 2 })][f]],
    ['call', 3, 5, false, (f) => [
      P({ lean: -1.5, head: -2, lampArm: [2, 19], grip: [2, -17], pole: -1.5, flare: 1 }),
      P({ lean: -2.6, head: -3.4, lampArm: [-1, 21], lampUp: 5, grip: [-1, -19], pole: -1.7, flare: 1, bob: 1, eyes: 2 }),
      P({ lean: -2.2, head: -3, lampArm: [0, 20.5], lampUp: 5, grip: [0, -18.5], pole: -1.65, flare: 1, bob: 0.4, eyes: 2, wob: 2 })][f]],
    ['hurt', 2, 8, false, (f) => [
      P({ lean: -3, head: -1.5, headS: 2.4, sway: -1.4, lampArm: [3, 19], pole: -0.9, candles: 0.5 }),
      P({ lean: -1.5, head: -0.8, headS: 1.2, sway: -0.7, lampArm: [5, 17.5], pole: -0.7 })][f]],
  ], { size: 112, ay: 58 });
}
SPR_wardenSets('warden', 1);
SPR_wardenSets('warden2', 2);
// It does not burn to ash like the rest: it slumps into a pool of its own tallow and the helm rolls clear.
SPR_def('warden.death', {
  frames: 8, fps: 6, loop: false, dirs: SPR_DIRS, kind: 'warden', w: 112, h: 112, ax: 56, ay: 58,
  build: (f, ang) => {
    const poses = [
      { lean: -2, head: -2, headS: 2, lamp: 'ember', candles: 1, flare: 1, eyes: 2 },
      { lean: -3, head: -3, headS: -2, melt: 0.2, lamp: 'ember', candles: 0.8, lampArm: [3, 19], eyes: 2 },
      { melt: 0.45, lamp: 'violet', candles: 0.5, lampArm: [1, 21], grip: [3, -17], pole: -1.2, head: 1, eyes: 1 },
      { melt: 0.7, lamp: 'out', candles: 0.2, lampArm: [-1, 23], grip: [0, -19], pole: -1.6, helmOff: 0.3, eyes: 1 },
      { melt: 0.9, lamp: 'out', candles: 0, lampArm: [-2, 24], grip: [-2, -20], helmOff: 0.7, eyes: 0 },
      { melt: 1, lamp: 'out', candles: 0, lampArm: [-3, 25], grip: [-3, -21], helmOff: 1, eyes: 0 },
    ];
    const g = SPR_warden({ phase: 2, ...poses[Math.min(f, poses.length - 1)] }, ang);
    if (f < 6) return g;
    // the last light goes out of the cracks
    for (let i = 0; i < g.d.length; i++) if (g.e[i]) { g.e[i] = 0; g.d[i] = f === 6 ? SPR_C.E1 : SPR_C.S1; }
    return g;
  },
});

// ================================================================== the ash sentinel
// Broad pale shield, high shoulders and a small open ember on the back. The armoured
// mass is deliberately distinct from the hunched bare skull and reaching claws of a husk.
function SPR_sentinel(po, ang) {
  const C=SPR_C,c=new SPR_Canvas(80,80),p=c.rig(40,44,ang).p;
  const o={bob:0,step:0,lean:0,guard:1,raise:0,smash:0,flat:0,eyes:1,...po};
  const iron=[C.S1,C.S2,C.S3,C.S5,C.S6],wax=[C.W1,C.W2,C.W3,C.BONE];
  const z=v=>v*(1-o.flat*.8)+o.bob;
  let a,b,q;
  // Split heavy tabard, feet and trailing chain links.
  for(const side of [-1,1]){
    a=p(-4+o.lean,side*4,z(4));b=p(-10+o.lean+o.step*side*2,side*5,0);
    c.limb(a[0],a[1],b[0],b[1],5,[C.T1,C.S2,C.S3]);
    q=p(1+o.step*side*3,side*4,0);c.ell(q[0],q[1],3,2.6,ang,[C.VOID,C.S3,C.S5]);
    c.set(q[0]-1,q[1]-1,C.ASH);
  }
  q=p(-2+o.lean,0,z(7));c.ell(q[0],q[1],7.6,9,ang,iron);
  // Ash-white breastplate with a soot seam and narrow brass rim.
  q=p(1+o.lean,0,z(10));c.ell(q[0],q[1],6.5,7.2,ang,[C.S3,C.S5,C.ASH,C.BONE]);
  a=p(-3+o.lean,-5,z(11));b=p(4+o.lean,5,z(11));c.limb(a[0],a[1],b[0],b[1],1.6,[C.W1,C.W2]);
  for(const side of [-1,1]){
    q=p(1+o.lean,side*8,z(13));c.ell(q[0],q[1],4,4.5,ang,iron);
    a=p(-1+o.lean,side*9,z(14));b=p(3+o.lean,side*8,z(14));c.line(a[0],a[1],b[0],b[1],C.ASH);
    q=p(1+o.lean,side*9,z(15));c.set(q[0],q[1],C.W2);
  }
  // The maul stays obvious beside the shield, lifted high during commitment.
  const grip=p(4+o.lean,9,z(11));
  const tip=p(11+o.smash*12-o.raise*13+o.lean,10-o.smash*4,z(5+o.raise*27));
  a=p(0+o.lean,7,z(12));c.limb(a[0],a[1],grip[0],grip[1],3.4,iron);
  c.limb(grip[0],grip[1],tip[0],tip[1],2,[C.B1,C.B2,C.W2]);
  c.ell(tip[0],tip[1],5.5,4.2,ang+Math.PI/2,[C.VOID,C.S2,C.S4,C.S6]);
  c.ell(tip[0]-1,tip[1]-1,3.5,2.6,ang+Math.PI/2,[C.S3,C.S5,C.ASH]);
  c.mark('hand',grip);c.mark('weapon',tip);
  // Narrow visor under a squared, candle-topped iron helm.
  q=p(4+o.lean,0,z(17));c.ell(q[0],q[1],4.4,4.8,ang,iron);
  for(const side of [-1,1]){
    a=p(6.5+o.lean,side*.8,z(17));b=p(6.5+o.lean,side*3,z(17));c.limb(a[0],a[1],b[0],b[1],1.5,C.VOID);
    if(o.eyes)c.set(b[0],b[1],C.E4,true);
  }
  const eyes=p(6.5+o.lean,0,z(17));c.mark('eyes',eyes);
  q=p(1+o.lean,0,z(23));c.ell(q[0],q[1],2.2,2,ang,wax);
  if(o.eyes){c.set(q[0],q[1]-2,C.E3,true);c.set(q[0],q[1]-3,C.E5,true);}
  // The exposed wick on the back is a real directional material cue, not an aura.
  a=p(-6+o.lean,-1.8,z(10));b=p(-6+o.lean,1.8,z(10));c.limb(a[0],a[1],b[0],b[1],2.2,[C.E2,C.E3],{emis:true});
  q=p(-7+o.lean,0,z(11));c.set(q[0],q[1],C.E5,true);
  // A ribbed oval shield advances into the attack lane while guarding.
  const sh=p(9+o.lean+o.guard*2,-4-o.guard*1.5,z(10));
  c.ell(sh[0],sh[1],4.8,9.2,ang,[C.VOID,C.W1,C.W2,C.W3]);
  c.ell(sh[0],sh[1],3.5,7.6,ang,[C.S3,C.S5,C.ASH,C.BONE]);
  a=p(10+o.lean+o.guard*2,-10-o.guard*1.5,z(10));b=p(10+o.lean+o.guard*2,2-o.guard*1.5,z(10));c.limb(a[0],a[1],b[0],b[1],1.5,[C.W1,C.W2]);
  c.ell(sh[0],sh[1],2,2,0,[C.W1,C.W2,C.W3]);
  for(const side of [-1,1]){q=p(10+o.lean+o.guard*2,-4-o.guard*1.5+side*6,z(10));c.set(q[0],q[1],C.W3);}
  c.mark('shield',sh);
  return c.outline();
}
SPR_foeSet('sentinel','sentinel',SPR_sentinel,[
  ['idle',4,3,true,(f,n)=>({bob:Math.sin(f/n*SPR_TAU)*.3})],
  ['move',4,6,true,(f,n)=>({step:Math.sin(f/n*SPR_TAU),bob:Math.abs(Math.cos(f/n*SPR_TAU))*.65,lean:.5})],
  ['windup',4,5,false,f=>({raise:[.2,.55,.85,1][f],lean:-f*.5,guard:1-f*.35,eyes:2})],
  ['strike',3,10,false,f=>({raise:[.6,.05,0][f],smash:[.4,1,.7][f],lean:[1.5,3.5,2][f],guard:0,step:.8,eyes:2})],
  ['hurt',2,8,false,f=>({lean:f?-1:-2.5,guard:0,raise:.2})],
],{size:80,ay:44});
SPR_deathSet('sentinel','sentinel',SPR_sentinel,[
  {flat:.4,lean:-2,guard:0,raise:0,eyes:1},
  {flat:1,lean:-3,guard:-.5,raise:0,eyes:0},
],5,{size:80,ay:44,pile:9,fps:7});

// ================================================================== the bell cantor
// A tall thin hood, a crook full of hanging bells, and a book of violet wick-script.
// Its raised hand and gathered bells make a ground rite legible before the circle hits.
function SPR_cantor(po,ang){
  const C=SPR_C,c=new SPR_Canvas(80,80),p=c.rig(40,44,ang).p;
  const o={bob:0,step:0,lean:0,raise:0,cast:0,flat:0,eyes:1,...po};
  const cloth=[C.VOID,C.S2,C.V1,C.S5],trim=[C.W1,C.W2,C.W3];
  const z=v=>v*(1-o.flat*.85)+o.bob;
  let a,b,q;
  // Separate pointed hem pieces keep this silhouette slender in every direction.
  for(const side of [-1,0,1]){
    a=p(-1+o.lean,side*3,z(6));b=p(-10+o.lean+Math.abs(side)*2+o.step*side,side*6,z(0));
    c.limb(a[0],a[1],b[0],b[1],3.7,cloth);c.set(b[0],b[1],C.ASH);
  }
  q=p(-1+o.lean,0,z(10));c.ell(q[0],q[1],5.2,5.9,ang,cloth);
  // A pale embroidered stole, deliberately vertical and split at the bottom.
  for(const side of [-1,1]){
    a=p(1+o.lean,side*3,z(13));b=p(-7+o.lean,side*4,z(3));c.limb(a[0],a[1],b[0],b[1],1.8,trim);
    q=p(-3+o.lean,side*3.5,z(8));c.set(q[0],q[1],C.S2);
  }
  // Staff: nearly upright in world height, finished with a brass crooked head.
  const hand=p(3+o.lean,-7,z(11));
  const foot=p(5+o.lean,-9,z(0));
  const tip=p(5+o.lean-o.raise*2,-9,z(32+o.raise*5));
  a=p(o.lean,-4,z(12));c.limb(a[0],a[1],hand[0],hand[1],2.6,cloth);
  c.limb(foot[0],foot[1],tip[0],tip[1],1.8,[C.B1,C.W1,C.W2]);
  c.ell(tip[0]+1,tip[1]-1,3.1,3.5,0,[C.W1,C.W2,C.W3]);
  c.ell(tip[0]+1,tip[1]-1,1.5,2,0,C.VOID);
  const bellLight=o.raise>.45||o.cast>0;
  for(let i=0;i<3;i++){
    const hang=p(5+o.lean+Math.sin(i*1.6+o.raise*2)*2,-9+(i-1)*4,z(23-i*2+o.raise*4));
    c.line(tip[0],tip[1]+2,hang[0],hang[1],C.W1);
    c.ell(hang[0],hang[1],1.8,2.4,0,[C.W1,C.W2,C.W3]);
    c.rect(hang[0]-2,hang[1]+1,4,1,C.W3);
    c.set(hang[0],hang[1]+3,bellLight?C.V3:C.S5,bellLight);
  }
  c.mark('staff',tip);c.mark('hand',hand);
  // Open book held forward, pages brighten as the target is fixed.
  const bh=p(6+o.lean+o.cast*3,5,z(12+o.raise*7));
  a=p(1+o.lean,4,z(13));c.limb(a[0],a[1],bh[0],bh[1],2.6,cloth);
  const book=[p(3+o.lean+o.cast*3,2,z(13+o.raise*7)),p(9+o.lean+o.cast*3,3,z(13+o.raise*7)),p(10+o.lean+o.cast*3,9,z(13+o.raise*7)),p(4+o.lean+o.cast*3,8,z(13+o.raise*7))];
  c.poly(book,C.W1);c.line(book[0][0],book[0][1],book[1][0],book[1][1],C.W3);c.line(book[1][0],book[1][1],book[2][0],book[2][1],C.W2);
  c.limb(book[0][0]+1,book[0][1]+2,book[2][0]-1,book[2][1]-1,1.2,C.V2,{emis:bellLight});
  c.mark('book',bh);
  // Pointed hood with a wax death-mask. The pinprick eyes are violet, not orange.
  const hp=p(2+o.lean,0,z(18));
  c.ell(hp[0],hp[1],4.4,4.8,ang,[C.S1,C.V1,C.S5,C.S6]);
  const peak=p(-2+o.lean,0,z(28));
  c.poly([p(-4+o.lean,-3,z(18)),p(-4+o.lean,3,z(18)),peak],C.V1);
  c.line(peak[0],peak[1],hp[0]-1,hp[1],C.S6);
  q=p(5+o.lean,0,z(18));c.ell(q[0],q[1],1.9,3.5,ang,[C.S1,C.W1,C.W3]);
  for(const side of [-1,1]){
    q=p(5.5+o.lean,side*1.6,z(19));c.set(q[0],q[1],C.VOID);
    if(o.eyes)c.set(q[0],q[1],bellLight?C.V3:C.V2,true);
  }
  c.mark('eyes',p(5.5+o.lean,0,z(19)));
  return c.outline();
}
SPR_foeSet('cantor','cantor',SPR_cantor,[
  ['idle',4,4,true,(f,n)=>({bob:Math.sin(f/n*SPR_TAU)*.6})],
  ['move',4,6,true,(f,n)=>({step:Math.sin(f/n*SPR_TAU),bob:Math.abs(Math.cos(f/n*SPR_TAU))*.5,lean:.5})],
  ['windup',4,5,false,f=>({raise:(f+1)/4,lean:-f*.35,eyes:2})],
  ['strike',3,9,false,f=>({raise:[1,.8,.4][f],cast:[1,.8,.25][f],lean:[1.8,1,.2][f],eyes:2})],
  ['hurt',2,8,false,f=>({lean:f?-1:-2.5,raise:.3})],
],{size:80,ay:44});
SPR_deathSet('cantor','cantor',SPR_cantor,[
  {flat:.4,lean:-2,raise:.2,eyes:1},
  {flat:1,lean:-4,raise:0,eyes:0},
],5,{size:80,ay:44,pile:6,fps:8});

// ================================================================== regional Warden identities
// Original frames and anchors stay untouched. Variants keep their body language but
// change material, light and silhouette: drowned bronze bells, or a basalt furnace crown.
function SPR_wardenVariant(src,variant,ang){
  const C=SPR_C,out=new SPR_Canvas(src.w,src.h);out.blit(src);
  const lit=src.e.some(Boolean);
  const mapping=variant==='drowned'
    ? {[C.B1]:C.T1,[C.B2]:C.T2,[C.W1]:C.T1,[C.W2]:C.T2,[C.W3]:C.T3,[C.E1]:C.T1,[C.E2]:C.T2,[C.E3]:C.T3,[C.E4]:C.T4,[C.E5]:C.BONE}
    : {[C.B1]:C.S1,[C.W1]:C.S2,[C.W2]:C.S4,[C.W3]:C.R1,[C.ASH]:C.R2,[C.E2]:C.E2,[C.E3]:C.E3,[C.E4]:C.E4};
  for(let i=0;i<out.d.length;i++)if(mapping[out.d[i]]!==undefined)out.d[i]=mapping[out.d[i]];
  // Preserve the exact attachment contract used by weapon/light rendering.
  out.anchors=Object.fromEntries(Object.entries(src.anchors).map(([k,v])=>[k,v.slice()]));
  const p=out.rig(56,58,ang).p;
  if(variant==='drowned'){
    for(const side of [-1,1]){
      const top=p(-2,side*16,12),bell=p(-5,side*20,3);
      out.line(top[0],top[1],bell[0],bell[1],C.W1);
      out.ell(bell[0],bell[1],3.2,4,0,[C.W1,C.W2,C.W3]);
      out.rect(bell[0]-4,bell[1]+2,8,2,C.W2);out.set(bell[0],bell[1]+5,lit?C.T4:C.T2,lit);
    }
    // A broken halo of oxidised antlers reads around the existing crest.
    for(const side of [-1,1]){
      const a=p(5,side*4,15),b=p(1,side*8,25),d=p(4,side*11,27);
      out.limb(a[0],a[1],b[0],b[1],2.2,[C.W1,C.W2]);out.line(b[0],b[1],d[0],d[1],C.T3);
    }
  }else{
    for(const side of [-1,0,1]){
      const a=p(-6,side*7,6),b=p(-7,side*7,22+Math.abs(side)*3);
      out.limb(a[0],a[1],b[0],b[1],3.6,[C.S1,C.S3,C.S5]);
      out.ell(b[0],b[1],2.4,1.5,0,lit?[C.R1,C.E2,C.E3]:[C.S1,C.S3]);out.set(b[0],b[1]-1,lit?C.E4:C.S4,lit);
    }
  }
  return out.outline();
}
const SPR_WARDEN_ORIGINALS=Object.values(SPR_DEFS).filter(d=>d.name.startsWith('warden.')||d.name.startsWith('warden2.'));
for(const variant of ['drowned','cinder'])for(const source of SPR_WARDEN_ORIGINALS){
  const suffix=source.name.slice(source.name.indexOf('.')+1),phase=source.name.startsWith('warden2.')?2:1;
  SPR_def('warden-'+variant+(phase===2?'2':'')+'.'+suffix,{...source,build:(frame,ang)=>SPR_wardenVariant(source.build(frame,ang),variant,ang)});
}
/** Registry prefix for regional boss frames; existing tallow names stay identical. */
export function SPR_wardenPrefix(variant='tallow',phase=1){
  return variant==='drowned'||variant==='cinder'?'warden-'+variant+(phase===2?'2':''):(phase===2?'warden2':'warden');
}

