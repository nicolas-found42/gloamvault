// Grid pathfinding for the things that hunt you. A flow field: one breadth-first flood out from
// the player's tile gives every reachable tile its step count, and each enemy just walks downhill.
// Pure: it takes an `open(x, y)` test and plain numbers, so it can be tested in Node.

const FAR = 65535;

/** Steps from (sx, sy) to every tile within `limit` steps. Unreached tiles hold FAR. */
function flowField(open, w, h, sx, sy, limit = 60, out) {
  const d = out && out.length === w * h ? out : new Uint16Array(w * h);
  d.fill(FAR);
  if (sx < 0 || sy < 0 || sx >= w || sy >= h || !open(sx, sy)) return d;
  const queue = new Int32Array(w * h);
  let head = 0, tail = 0;
  d[sy * w + sx] = 0;
  queue[tail++] = sy * w + sx;
  while (head < tail) {
    const i = queue[head++], di = d[i];
    if (di >= limit) continue;
    const x = i % w, y = (i / w) | 0;
    if (x > 0 && d[i - 1] === FAR && open(x - 1, y)) { d[i - 1] = di + 1; queue[tail++] = i - 1; }
    if (x < w - 1 && d[i + 1] === FAR && open(x + 1, y)) { d[i + 1] = di + 1; queue[tail++] = i + 1; }
    if (y > 0 && d[i - w] === FAR && open(x, y - 1)) { d[i - w] = di + 1; queue[tail++] = i - w; }
    if (y < h - 1 && d[i + w] === FAR && open(x, y + 1)) { d[i + w] = di + 1; queue[tail++] = i + w; }
  }
  return d;
}

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

/** The neighbouring tile that is closest to the field's source, or null if there is none.
    A diagonal is only taken when both tiles beside it are open, so nothing cuts a corner. */
function stepToward(field, open, w, h, x, y) {
  if (x < 0 || y < 0 || x >= w || y >= h) return null;
  let bd = field[y * w + x];
  if (bd === FAR || bd === 0) return null;
  let best = null;
  for (const [dx, dy] of DIRS) {
    const nx = x + dx, ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
    const nd = field[ny * w + nx];
    if (nd >= bd) continue;
    if (dx && dy && (!open(nx, y) || !open(x, ny))) continue;
    best = { x: nx, y: ny }; bd = nd;
  }
  return best;
}

/** Every tile on the way from (x, y) down to the source, not including the start. */
function tracePath(field, open, w, h, x, y, max = 512) {
  const out = [];
  let c = { x, y };
  while (out.length < max) {
    const n = stepToward(field, open, w, h, c.x, c.y);
    if (!n) break;
    out.push(n); c = n;
  }
  return out;
}
