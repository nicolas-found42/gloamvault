// Authored rooms keep their architecture: corridors connect wall doors, never room centres.

const T = { ROCK: 0, FLOOR: 1, WALL: 2, PILLAR: 3, CRACK: 4 };
const CELL_W = 24, CELL_H = 16;
const ROOM_W = 17, ROOM_H = 11;
const ROOM_OX = 3, ROOM_OY = 2;
const GRID_W = 6, GRID_H = 2;
const MAP_W = CELL_W * GRID_W, MAP_H = CELL_H * GRID_H;

const FLOOR_REGIONS = [
  { id: 'reliquary', name: 'The Ash Reliquary', subtitle: 'Where the last lamps were kept',
    palette: { stone: '#504958', shade: '#211e2c', metal: '#a78652', edge: '#d4bd87', wax: '#d4c8a1', cloth: '#4e2832', water: '#273a45', glow: '#edba63' } },
  { id: 'ossuary', name: 'The Drowned Ossuary', subtitle: 'Every name beneath the water',
    palette: { stone: '#455563', shade: '#192b34', metal: '#798b8b', edge: '#b0cdc0', wax: '#c2c9ad', cloth: '#293e50', water: '#254f5c', glow: '#90cdbd' } },
  { id: 'foundry', name: 'The Cinder Works', subtitle: 'The furnaces still remember',
    palette: { stone: '#514348', shade: '#2a2029', metal: '#ad7250', edge: '#dfb279', wax: '#c3ad8c', cloth: '#50312b', water: '#3a252c', glow: '#ffad5c' } },
];

// Each region ends with its own keeper. The combat engine reads variant rather than
// inferring a boss from a translated name; old checkpoints can still use plain warden.
const REGION_BOSSES = [
  { id: 'tallow-warden', name: 'The Tallow Warden', title: 'Keeper of the Last Wick', variant: 'tallow',
    arena: 'The Lantern Court', phaseName: 'The Last Wick', color: '#edba63', rewardNamed: 'ember-glaive',
    clue: 'His snuffer follows the flame. Leave the sweep, then take the opening.' },
  { id: 'drowned-bellkeeper', name: 'The Drowned Bellkeeper', title: 'The Voice Beneath the Water', variant: 'drowned',
    arena: 'The Bell of Names', phaseName: 'The Ninth Toll', color: '#90cdbd', rewardNamed: 'vesper-bell',
    clue: 'The water remembers every toll. Watch the circles before the bell falls silent.' },
  { id: 'cinder-regent', name: 'The Cinder Regent', title: 'The Furnace That Would Not Die', variant: 'cinder',
    arena: 'The Furnace Court', phaseName: 'The Unquenched', color: '#ffad5c', rewardNamed: 'lampwrights-coat',
    clue: 'A cold seam survives between the fires. Move with it, then strike the heart.' },
];

// Blueprints are deliberately small enough to read as a room on a phone. All four edge ports
// have walkable approaches; internal architecture survives assembly unchanged.
function regionRoom(marks) {
  const rows = Array.from({ length: 9 }, () => Array(15).fill('.'));
  for (const [ch, x, y, width = 1, height = 1] of marks) {
    for (let yy = y; yy < y + height; yy++) for (let xx = x; xx < x + width; xx++) rows[yy][xx] = ch;
  }
  return rows.map((row) => row.join(''));
}
// Cathedral rooms keep their two-tile wall ports, but the usable interior is
// shaped by actual stone and void rather than another rectangular floor motif.
// Cuts may never silently remove an enemy, an offering or a structural pier.
function cathedralRoom(marks, cuts) {
  const rows = regionRoom(marks).map(row => row.split(''));
  for (const [ch, x, y, width = 1, height = 1] of cuts) {
    for (let yy = y; yy < y + height; yy++) for (let xx = x; xx < x + width; xx++) {
      if (rows[yy]?.[xx] !== '.') throw new Error('Cathedral carving overlaps an authored encounter');
      rows[yy][xx] = ch;
    }
  }
  return rows.map(row => row.join(''));
}
const REGION_ROOMS = [
  { id: 'nave', name: 'The Lantern Nave', motif: 'procession', landmark: { kind: 'lantern', col: 7, row: 1 },
    rows: cathedralRoom([['o', 7, 1], ['o', 2, 2], ['o', 12, 2], ['o', 2, 6], ['o', 12, 6], ['h', 5, 3], ['h', 10, 5], ['L', 4, 7]],
      [['#',0,0,2,2],['#',13,0,2,2],['#',0,7,2,2],['#',12,7,3,2],['#',4,1,1,2],['#',10,6,1,2]]) },
  { id: 'galleries', name: 'The Widow Galleries', motif: 'webs', landmark: { kind: 'effigy', col: 3, row: 2 },
    rows: regionRoom([['#', 5, 1, 1, 3], ['#', 9, 5, 1, 3], ['o', 3, 2], ['s', 3, 6], ['s', 8, 4], ['h', 7, 4], ['C', 12, 6], ['L', 2, 7]]) },
  { id: 'reliquary', name: 'The Sealed Testament', motif: 'sun', landmark: { kind: 'sarcophagus', col: 3, row: 2 },
    rows: regionRoom([['#', 3, 1, 3], ['#', 10, 1, 2], ['#', 3, 7, 3], ['#', 10, 7, 2], ['o', 3, 2], ['o', 11, 6], ['C', 11, 2], ['w', 9, 4], ['h', 5, 5], ['L', 2, 6]]) },
  { id: 'belfry', name: 'The Fallen Belfry', motif: 'rubble', landmark: { kind: 'bell', col: 7, row: 1 },
    rows: regionRoom([['o', 7, 1], ['o', 2, 2, 2], ['o', 11, 6, 2], ['#', 3, 6, 2], ['w', 11, 2], ['s', 5, 5], ['s', 9, 7], ['L', 3, 4]]) },
  { id: 'distillery', name: 'The Oil Distillery', motif: 'channels', landmark: { kind: 'pump', col: 3, row: 2 },
    rows: regionRoom([['o', 3, 2], ['#', 5, 1, 1, 3], ['#', 9, 5, 1, 3], ['o', 11, 6], ['w', 10, 2], ['h', 3, 6], ['h', 11, 4], ['L', 2, 7], ['C', 12, 2]]) },
  { id: 'vigil', name: 'The Quiet Vigil', motif: 'vigil', landmark: { kind: 'waxaltar', col: 7, row: 1 },
    rows: cathedralRoom([['o', 7, 1], ['o', 3, 3], ['o', 11, 3], ['C', 11, 6], ['L', 4, 6], ['L', 9, 6]],
      [['#',0,0,4,2],['#',12,0,3,3],['#',0,7,3,2],['#',13,6,2,3],['#',5,6,1,2]]) },
  { id: 'tribunal', name: 'The Witness Court', motif: 'procession', landmark: { kind: 'effigy', col: 3, row: 2 },
    rows: regionRoom([['o', 3, 2], ['o', 11, 2], ['o', 3, 6], ['o', 11, 6], ['h', 6, 3], ['h', 9, 5], ['s', 5, 7], ['L', 12, 7]]) },
  { id: 'archive', name: 'The Burned Archive', motif: 'rubble', landmark: { kind: 'archive', col: 3, row: 2 },
    rows: regionRoom([['#', 2, 1, 3], ['o', 3, 2], ['#', 10, 6, 3], ['#', 11, 1, 2], ['o', 11, 2], ['C', 3, 6], ['w', 9, 3], ['s', 6, 6], ['L', 12, 4]]) },
  { id: 'ashchoir', name: 'The Choir of Ash', motif: 'sun', landmark: { kind: 'lantern', col: 7, row: 1 },
    rows: cathedralRoom([['o', 7, 1], ['o', 3, 3], ['o', 11, 3], ['o', 3, 6], ['o', 11, 6], ['S', 5, 4], ['v', 10, 2], ['C', 12, 7], ['L', 2, 7]],
      [['#',0,0,3,3],['#',12,0,3,3],['#',0,8,3],['#',13,7,2,2],
        ...[3,6].flatMap(row=>[0,1,2,4,5,6,9,10,12,13,14].map(col=>['~',col,row]))]) },
];
const REGION_DEEP_ROOMS = [
  [
    { id: 'names', name: 'The Gallery of Names', motif: 'procession', landmark: { kind: 'sarcophagus', col: 3, row: 2 },
      rows: regionRoom([['o',3,2],['o',11,2],['#',3,5,2,2],['#',10,5,2,2],['h',7,3],['w',8,6],['h',8,3],['s',2,7],['L',12,7]]) },
    { id: 'blackwater', name: 'The Blackwater Court', motif: 'channels', landmark: { kind: 'waxaltar', col: 7, row: 1 },
      rows: regionRoom([['o',7,1],['#',4,2,1,2],['#',10,5,1,2],['w',11,3],['s',3,5],['s',7,6],['s',8,6],['C',12,7],['L',2,2]]) },
    { id: 'mourning', name: 'The Mourning Chapel', motif: 'vigil', landmark: { kind: 'effigy', col: 7, row: 1 },
      rows: regionRoom([['o',7,1],['o',3,3],['o',11,3],['o',3,6],['o',11,6],['h',7,5],['C',12,6],['L',2,6]]) },
    { id: 'bonewalk', name: 'The Bone Walk', motif: 'rubble', landmark: { kind: 'sarcophagus', col: 3, row: 2 },
      rows: regionRoom([['o',3,2],['#',5,1,1,2],['#',9,6,1,2],['o',11,2],['h',6,6],['w',11,4],['s',4,7],['L',2,7]]) },
    { id: 'bellbridge', name: 'The Bridge of Bells', motif: 'channels', landmark: { kind: 'bell', col: 7, row: 1 },
      rows: regionRoom([['o',7,1],['#',3,2,1,2],['#',11,5,1,2],['v',11,2],['w',4,5],['s',8,6],['L',2,7]]) },
    { id: 'nameguard', name: 'The Procession of Names', motif: 'procession', landmark: { kind: 'sarcophagus', col: 3, row: 2 },
      rows: regionRoom([['o',3,2],['o',11,2],['o',3,6],['o',11,6],['S',7,3],['h',10,5],['L',2,7]]) },
    { id: 'blackchoir', name: 'The Blackwater Choir', motif: 'sun', landmark: { kind: 'waxaltar', col: 7, row: 1 },
      rows: regionRoom([['o',7,1],['o',3,3],['o',11,6],['S',5,4],['v',11,2],['s',10,6],['C',2,6],['L',12,7]]) },
    { id: 'namesrest', name: 'The Chapel of Unspoken Names', motif: 'vigil', landmark: { kind: 'effigy', col: 7, row: 1 },
      rows: regionRoom([['o',7,1],['o',3,3],['o',11,3],['C',11,6],['L',4,6],['L',9,6]]) },
  ],
  [
    { id: 'chainpress', name: 'The Chain Press', motif: 'channels', landmark: { kind: 'pump', col: 3, row: 2 },
      rows: regionRoom([['o',3,2],['#',5,1,1,3],['#',9,5,1,3],['C',12,2],['h',6,3],['h',7,3],['w',11,6],['s',3,6],['L',2,7]]) },
    { id: 'furnaceaisle', name: 'The Furnace Aisle', motif: 'procession', landmark: { kind: 'furnace', col: 7, row: 1 },
      rows: regionRoom([['o',7,1],['o',2,2],['o',12,2],['o',2,6],['o',12,6],['h',4,3],['h',10,6],['w',8,5],['L',12,7]]) },
    { id: 'condenser', name: 'The Ash Condenser', motif: 'channels', landmark: { kind: 'pump', col: 11, row: 2 },
      rows: regionRoom([['o',11,2],['#',3,2,3],['#',9,6,3],['s',5,6],['w',7,4],['h',10,5],['h',11,5],['C',2,6],['L',12,7]]) },
    { id: 'forgevigil', name: 'The Forge Vigil', motif: 'vigil', landmark: { kind: 'furnace', col: 3, row: 2 },
      rows: regionRoom([['o',3,2],['o',11,2],['o',3,6],['C',12,6],['L',2,6],['h',8,4]]) },
    { id: 'chainward', name: 'The Chainward', motif: 'procession', landmark: { kind: 'pump', col: 3, row: 2 },
      rows: regionRoom([['o',3,2],['#',5,1,1,2],['#',9,6,1,2],['S',7,3],['h',4,6],['h',11,5],['L',2,7]]) },
    { id: 'furnacechoir', name: 'The Furnace Choir', motif: 'channels', landmark: { kind: 'furnace', col: 7, row: 1 },
      rows: regionRoom([['o',7,1],['o',3,3],['o',11,3],['v',11,2],['w',4,5],['s',7,6],['s',10,7],['L',2,7]]) },
    { id: 'crucible', name: 'The Crucible of Vows', motif: 'sun', landmark: { kind: 'furnace', col: 7, row: 1 },
      rows: regionRoom([['o',7,1],['o',3,3],['o',11,6],['S',5,4],['v',11,2],['w',9,6],['C',2,6],['L',12,7]]) },
    { id: 'coalrest', name: 'The Coal-Sleep Chapel', motif: 'vigil', landmark: { kind: 'furnace', col: 3, row: 2 },
      rows: regionRoom([['o',3,2],['o',11,2],['o',3,6],['C',12,6],['L',2,6],['L',10,6]]) },
  ],
];
const ROOM_LIBRARY = [...REGION_ROOMS, ...REGION_DEEP_ROOMS.flat()];
const ROOMS = ROOM_LIBRARY.map((room) => room.rows);
const BOSS_ROOM = regionRoom([['o', 7, 1], ['o', 2, 2], ['o', 12, 2], ['o', 2, 6], ['o', 12, 6], ['B', 7, 4]]);

// The little corner cell teaches lighting, one enemy and a real cracked-wall cache.
const ENTRY_ROOM = [
  '....t......#...', '.@.........X.g.', '....#......####', '#####..........',
  '.........h.....', '...............', '...............', '..L............', '...............'];
const VAULT = ['.......', '..CCC..', '.......'];
const key = (x, y) => y * MAP_W + x;
const cellRoomX = (cx) => cx * CELL_W + ROOM_OX;
const cellRoomY = (cy) => cy * CELL_H + ROOM_OY;
const roomCentre = (cx, cy) => ({ x: cellRoomX(cx) + ROOM_W / 2, y: cellRoomY(cy) + ROOM_H / 2 });
function neighbours(i) {
  const cx = i % GRID_W, cy = (i / GRID_W) | 0, out = [];
  if (cx > 0) out.push(i - 1); if (cx < GRID_W - 1) out.push(i + 1);
  if (cy > 0) out.push(i - GRID_W); if (cy < GRID_H - 1) out.push(i + GRID_W);
  return out;
}

// Compose a main procession and one optional respite before placing architecture.
// A branch attaches before the final approach, so the keeper is always the deepest
// destination. This avoids assigning a supposedly later encounter to an early side room.
function regionRoute(rng, count) {
  const start = rng.int(0, GRID_W * GRID_H - 1), branching = count >= 5;
  const length = branching ? count - 1 : count;
  function walk(path) {
    if (path.length === length) {
      if (!branching) return { main: path, branch: null, parent: null };
      const options = path.slice(1, -2).flatMap(parent => neighbours(parent)
        .filter(cell => !path.includes(cell)).map(cell => ({ cell, parent })));
      if (!options.length) return null;
      const option = rng.pick(options);
      return { main: path, branch: option.cell, parent: option.parent };
    }
    for (const next of rng.shuffle(neighbours(path[path.length - 1]).filter(cell => !path.includes(cell)))) {
      const found = walk([...path, next]);
      if (found) return found;
    }
    return null;
  }
  return walk([start]);
}

// These are spatial compositions, not shuffled names on the same route. The
// Reliquary folds around intimate courts; the Ossuary gives a choice around a
// processional ring; the Works stretches into a long line with a service lane.
// All keep the last trial as the only route into the keeper's court.
const REGION_DEFAULT_ROOMS = [8, 9, 10];
const REGION_LAYOUTS = [
  { id: 'linked-courts', name: 'The Linked Courts', kind: 'courts', corridorWidth: 2,
    description: 'Small courts fold around the archive. A quiet vigil waits off the procession.' },
  { id: 'drowned-ring', name: 'The Drowned Procession', kind: 'ring', corridorWidth: 2,
    description: 'Two ways circle the drowned procession. Both return to the last choir before the keeper.' },
  { id: 'furnace-line', name: 'The Furnace Line', kind: 'workline', corridorWidth: 3,
    description: 'A long work line connects the presses. A narrow service passage skirts part of the machinery.' },
];
const REGION_ROUTE_CATALOGS = new Map();
function regionRouteCatalog(depth) {
  if (REGION_ROUTE_CATALOGS.has(depth)) return REGION_ROUTE_CATALOGS.get(depth);
  const length = REGION_DEFAULT_ROOMS[depth - 1] - 1, catalog = [];
  const hasLongLine = path => path.some((_, i) => path.slice(i, i + 4).length === 4 && path.slice(i, i + 4).every(cell => Math.floor(cell / GRID_W) === Math.floor(path[i] / GRID_W)));
  const complete = main => {
    for (const parent of main.slice(1, -2)) for (const branch of neighbours(parent).filter(cell => !main.includes(cell))) {
      if (depth === 1) {
        const columns = [...main, branch].map(cell => cell % GRID_W);
        if (Math.max(...columns) - Math.min(...columns) > 3) continue;
        catalog.push({ main: main.slice(), branch, parent, shortcuts: [], service: null });
      } else if (depth === 2) {
        // A single four-room ring sits between the threshold and the keeper.
        // No additional edge enters the keeper room or bypasses the last trial.
        const middle = main.slice(1, -1);
        for (let a = 0; a < middle.length; a++) for (let b = a + 2; b < middle.length; b++) {
          if (!neighbours(middle[a]).includes(middle[b])) continue;
          catalog.push({ main: main.slice(), branch, parent, shortcuts: [[middle[a], middle[b]]], service: null });
        }
      } else if (hasLongLine(main)) {
        for (let i = 1; i < main.length - 3; i++) {
          const pair = [main[i], main[i + 1]];
          if (Math.floor(pair[0] / GRID_W) !== Math.floor(pair[1] / GRID_W)) continue;
          catalog.push({ main: main.slice(), branch, parent, shortcuts: [], service: pair });
        }
      }
    }
  };
  const walk = path => {
    if (path.length === length) { complete(path); return; }
    for (const next of neighbours(path[path.length - 1])) if (!path.includes(next)) walk([...path, next]);
  };
  for (let start = 0; start < GRID_W * GRID_H; start++) walk([start]);
  REGION_ROUTE_CATALOGS.set(depth, catalog);
  return catalog;
}
function regionLayoutRoute(rng, depth, count) {
  const layout = REGION_LAYOUTS[depth - 1];
  if (count !== REGION_DEFAULT_ROOMS[depth - 1]) {
    return { ...regionRoute(rng, count), shortcuts: [], service: null,
      layout: { id: layout.id + '-expedition', name: layout.name, kind: layout.kind,
        description: layout.description, corridorWidth: layout.corridorWidth, variant: 'custom-size' } };
  }
  const catalog = regionRouteCatalog(depth), planIndex = rng.int(0, catalog.length - 1), plan = catalog[planIndex];
  return { main: plan.main.slice(), branch: plan.branch, parent: plan.parent,
    shortcuts: plan.shortcuts.map(pair => pair.slice()), service: plan.service?.slice() || null,
    layout: { id: layout.id, name: layout.name, kind: layout.kind, description: layout.description,
      corridorWidth: layout.corridorWidth, variant: String(planIndex) } };
}

// Randomize situations inside an authored arc. The first Nave remains a clear melee
// lesson, and each region retains its shield-and-song trial and genuinely quiet refuge.
// Later-region approaches can draw on lessons already taught in the Reliquary.
const REGION_ROOM_POOLS = [
  { approach: ['nave'], flank: ['galleries', 'reliquary', 'belfry', 'distillery', 'tribunal', 'archive'], trial: ['ashchoir'], respite: 'vigil' },
  { approach: ['nameguard', 'names', 'mourning', 'bonewalk'], flank: ['bellbridge', 'blackwater', 'names', 'bonewalk', 'mourning', 'nameguard'], trial: ['blackchoir'], respite: 'namesrest' },
  { approach: ['chainward', 'furnaceaisle', 'forgevigil'], flank: ['furnacechoir', 'chainpress', 'condenser', 'furnaceaisle', 'forgevigil', 'chainward'], trial: ['crucible'], respite: 'coalrest' },
];
const ROOM_ENCOUNTERS = {
  nave: ['A light to follow', 'Broken side aisles lead toward the chancel lamps. Two husks wait among the pillars; the central procession leaves room to turn.'],
  galleries: ['The web opens', 'A husk and skitter hold the center while another hunter waits at the edge. Leave yourself a way through.'],
  reliquary: ['The testament stands sealed', 'A husk guards the near aisle while a wisp waits beyond the stone. Break their line before reaching for the chest.'],
  belfry: ['Under the fallen bell', 'Skitters move between the fallen stones. Keep an escape lane while the wisp draws you across the room.'],
  distillery: ['What the lamps were fed', 'Two husks and a wisp keep the narrow work lanes. Let the walls divide them before you claim the old stores.'],
  tribunal: ['The witnesses stir', 'The court wakes from both sides of its pillars. Keep moving until the pursuers leave an opening.'],
  archive: ['What the fire spared', 'A wisp watches over the burned shelves while a skitter closes the aisle. The chest can wait until the path is yours.'],
  ashchoir: ['The crossing of ash', 'The shield keeps a narrow crossing while the singer watches from the far landing. Read the circles, leave a retreat, then turn the guard.'],
  names: ['A procession broken', 'Two husks hold a close formation among the names, watched by a wisp and skitter. Choose a side of the stonework before they gather.'],
  blackwater: ['Something under the water', 'Three skitters wait beneath the wisp; two hunt shoulder to shoulder. Keep one crossing clear while you draw them out.'],
  mourning: ['A vigil interrupted', 'A single husk keeps the mourning lamps. Approach the offering carefully; quiet is not always safety.'],
  bonewalk: ['The narrow way of bones', 'Stone divides the walk but not its hunters. Keep the wisp at a distance while the husk and skitter close in.'],
  bellbridge: ['A song across water', 'The singer casts its warning onto the stone while a wisp and skitter guard the crossing. Read the circles, then close the distance.'],
  nameguard: ['The names stand watch', 'A shield keeps the procession. Its brass face is strongest from the front.'],
  blackchoir: ['The drowned answer', 'The keeper of names has put shield and song together. A clear lane is worth more than haste.'],
  chainpress: ['Between the old presses', 'Two husks hold the press lane while a wisp and skitter cover the flanks. Let the machinery separate them before reaching for the chest.'],
  furnaceaisle: ['A heat that still walks', 'Two husks keep the aisle while a wisp hangs behind them. Use the furnace pillars to control who reaches you first.'],
  condenser: ['Where the ash settles', 'The wisp holds the center behind a close pair of husks while a skitter flanks. Clear a side lane before committing.'],
  forgevigil: ['The last worker', 'One husk remains beside the cold furnace and its offering. Take the space while it is yours.'],
  chainward: ['The chain still holds', 'A furnace guard keeps the old work line. Take the long side around its shield.'],
  furnacechoir: ['The furnace choir', 'A singer, a wisp and two skitters share the firelight. Keep moving as the circles gather.'],
  crucible: ['The last tempering', 'The crucible asks for every lesson: space, patience, and one opening that is truly yours.'],
};
function regionRoomPlan(rng, depth, ordinaryCount) {
  const pools = REGION_ROOM_POOLS[depth - 1], used = new Set();
  return Array.from({ length: ordinaryCount }, (_, i) => {
    const role = i === 0 ? 'approach' : ordinaryCount >= 3 && i === ordinaryCount - 1 ? 'trial' : 'flank';
    const available = pools[role].filter(id => !used.has(id));
    const id = rng.pick(available.length ? available : pools[role]);
    used.add(id);
    return { id, role };
  });
}
function blit(f, rows, ox, oy, out) {
  const h = rows.length, w = rows[0].length;
  for (let y = -1; y <= h; y++) for (let x = -1; x <= w; x++) {
    const gx = ox + x, gy = oy + y;
    if (gx < 0 || gy < 0 || gx >= MAP_W || gy >= MAP_H) continue;
    const edge = x < 0 || y < 0 || x >= w || y >= h, ch = edge ? '#' : rows[y][x];
    if (ch === '~') { f.tiles[key(gx, gy)] = T.ROCK; continue; }
    if (ch === '#') { f.tiles[key(gx, gy)] = T.WALL; continue; }
    if (ch === 'o') { f.tiles[key(gx, gy)] = T.PILLAR; continue; }
    if (ch === 'X') { f.tiles[key(gx, gy)] = T.CRACK; out.push({ ch, x: gx + 0.5, y: gy + 0.5 }); continue; }
    if (ch === 't') { f.tiles[key(gx, gy)] = T.WALL; out.push({ ch, x: gx + 0.5, y: gy + 0.5 }); continue; }
    f.tiles[key(gx, gy)] = T.FLOOR;
    if (ch !== '.') out.push({ ch, x: gx + 0.5, y: gy + 0.5 });
  }
}
// Carve only between the room wall faces. This cannot erase an authored interior.
function regionCorridor(f, x0, y0, x1, y1, width = 2) {
  const horizontal = y0 === y1, steps = Math.abs(x1 - x0) + Math.abs(y1 - y0);
  const dx = Math.sign(x1 - x0), dy = Math.sign(y1 - y0);
  for (let n = 0; n <= steps; n++) {
    const x = x0 + dx * n, y = y0 + dy * n;
    for (let offset = 0; offset < width; offset++) f.tiles[key(x + (horizontal ? 0 : offset), y + (horizontal ? offset : 0))] = T.FLOOR;
    for (const side of [-1, width]) {
      const sx = x + (horizontal ? 0 : side), sy = y + (horizontal ? side : 0);
      if (f.tiles[key(sx, sy)] === T.ROCK) f.tiles[key(sx, sy)] = T.WALL;
    }
  }
}
function regionDoorLink(f, a, b) {
  const A = f.cells.find((c) => c.cell === a), B = f.cells.find((c) => c.cell === b);
  let x0, y0, x1, y1;
  if (A.cy === B.cy) {
    const left = A.cx < B.cx ? A : B, right = left === A ? B : A;
    x0 = cellRoomX(left.cx) + ROOM_W - 1; x1 = cellRoomX(right.cx);
    y0 = y1 = Math.floor(left.centre.y);
  } else {
    const top = A.cy < B.cy ? A : B, bottom = top === A ? B : A;
    x0 = x1 = Math.floor(top.centre.x);
    y0 = cellRoomY(top.cy) + ROOM_H - 1; y1 = cellRoomY(bottom.cy);
  }
  regionCorridor(f, x0, y0, x1, y1, f.layout.corridorWidth);
  const shortcut = f.shortcutLinks.some(([p, q]) => p === a && q === b || p === b && q === a);
  const leftOrTop = A.cx < B.cx || A.cy < B.cy ? A : B;
  // Endpoints are geometric left/top first, independent of the route's direction.
  const other = leftOrTop === A ? B : A;
  const addDoor = (from, to, x, y) => f.doorways.push({ a: from.cell, b: to.cell,
    x: (x + 0.5) * 32, y: (y + 0.5) * 32, axis: y0 === y1 ? 'x' : 'y',
    route: shortcut ? 'shortcut' : from.optional || to.optional ? 'optional' : 'main', optional: !!(from.optional || to.optional),
    ...(shortcut ? { shortcut: true } : {}),
    destination: to.name, destinationCell: to.cell, boss: !!to.boss,
    forward: to.routeDepth > from.routeDepth, color: f.region.palette.glow });
  addDoor(leftOrTop, other, x0, y0);
  addDoor(other, leftOrTop, x1, y1);
}

// The industrial bypass has its own two-tile service lane between the rows,
// with ports in the room's outer wall. It never cuts an authored interior.
function regionServicePassage(f, pair) {
  if (!pair) return;
  const rooms = pair.map(id => f.cells.find(cell => cell.cell === id));
  const [a, b] = rooms, below = a.cy === 0;
  const portY = cellRoomY(a.cy) + (below ? ROOM_H - 1 : 0);
  const laneY = below ? CELL_H - 2 : CELL_H - 1;
  const ax = Math.floor(a.centre.x), bx = Math.floor(b.centre.x);
  regionCorridor(f, ax, portY, ax, laneY);
  regionCorridor(f, ax, laneY, bx, laneY);
  regionCorridor(f, bx, laneY, bx, portY);
  const points = [{ x: (ax + 0.5) * 32, y: (portY + 0.5) * 32 },
    { x: (ax + 0.5) * 32, y: (laneY + 0.5) * 32 },
    { x: (bx + 0.5) * 32, y: (laneY + 0.5) * 32 },
    { x: (bx + 0.5) * 32, y: (portY + 0.5) * 32 }];
  f.servicePassages.push({ cells: pair.slice(), points, name: 'The Cold Service Lane' });
  for (const [from, to, point] of [[a, b, points[0]], [b, a, points[3]]]) {
    f.doorways.push({ a: from.cell, b: to.cell, ...point, axis: 'y', route: 'shortcut', shortcut: true,
      optional: false, destination: to.name, destinationCell: to.cell, boss: false,
      forward: to.routeDepth > from.routeDepth, color: f.region.palette.glow });
  }
}

/** Region-specific routes; explicit room counts retain the smaller expedition option. */
function buildFloor(seed, opts = {}) {
  const rng = typeof seed === 'function' ? seed : makeRng(seed);
  const depth = Math.max(1, Math.min(3, Math.floor(opts.depth || 1))), region = FLOOR_REGIONS[depth - 1];
  const roomCount = Math.max(2, Math.min(10, opts.rooms || REGION_DEFAULT_ROOMS[depth - 1]));
  const f = { seed, depth, theme: region.id, name: region.name, region,
    w: MAP_W, h: MAP_H, tiles: new Uint8Array(MAP_W * MAP_H), cells: [], links: [], doorways: [], landmarks: [], discoveries: [],
    torches: [], spawns: [], props: [], vault: null, entry: { x: 0, y: 0 }, exit: null, bossCell: -1,
    lesson: { torch: null, crack: null, husk: null, cache: null } };
  const route = regionLayoutRoute(rng, depth, roomCount), start = route.main[0];
  const bossCell = route.main[route.main.length - 1];
  const chosen = [...route.main.slice(0, -1), ...(route.branch === null ? [] : [route.branch]), bossCell];
  const links = route.main.slice(1).map((cell, i) => [route.main[i], cell]);
  if (route.branch !== null) links.push([route.parent, route.branch]);
  links.push(...route.shortcuts);
  const dist = new Map([[start, 0]]), queue = [start];
  while (queue.length) {
    const c = queue.shift();
    for (const [p, q] of links) {
      const n = p === c ? q : q === c ? p : null;
      if (n === null || dist.has(n)) continue;
      dist.set(n, dist.get(c) + 1); queue.push(n);
    }
  }
  f.bossCell = bossCell; f.links = links.map((pair) => pair.slice());
  f.layout = route.layout; f.shortcutLinks = route.shortcuts.map(pair => pair.slice()); f.servicePassages = [];
  f.route = route.main.slice(); f.optionalCell = route.branch;
  f.boss = { ...REGION_BOSSES[depth - 1] };
  const roomPlan = regionRoomPlan(rng, depth, route.main.length - 2);
  // Choose authored situations, not extra random enemies. Their walls, threats and
  // rewards travel together; the readable route and role order remain deliberate.
  const markers = [];
  chosen.forEach((cell, i) => {
    const cx = cell % GRID_W, cy = (cell / GRID_W) | 0;
    const routeIndex = route.main.indexOf(cell), optional = cell === route.branch;
    const ordinaryIndex = Math.max(0, routeIndex - 1), planned = roomPlan[ordinaryIndex];
    const roomId = optional ? REGION_ROOM_POOLS[depth - 1].respite : planned?.id;
    const def = i === 0 ? { id: 'threshold', name: depth === 1 ? 'The Last Threshold' : depth === 2 ? 'The Drowned Steps' : 'The Cinder Threshold', motif: 'threshold', rows: ENTRY_ROOM, landmark: { kind: 'threshold', col: 4, row: 2 } }
      : cell === bossCell ? { id: 'warden', name: f.boss.arena, motif: 'court', rows: BOSS_ROOM, landmark: { kind: depth === 3 ? 'furnace' : depth === 2 ? 'bell' : 'lantern', col: 7, row: 1 } }
      : ROOM_LIBRARY.find(room => room.id === roomId);
    const beat = ROOM_ENCOUNTERS[def.id];
    const ox = cellRoomX(cx) + 1, oy = cellRoomY(cy) + 1;
    blit(f, def.rows, ox, oy, markers);
    const c = { cell, cx, cy, entry: i === 0, boss: cell === bossCell, centre: roomCentre(cx, cy),
      roomId: def.id, name: def.name, motif: def.motif, bounds: { x: ox * 32, y: oy * 32, w: 15 * 32, h: 9 * 32 },
      routeIndex, routeDepth: optional ? route.main.indexOf(route.parent) + 1 : routeIndex, distance: dist.get(cell), optional, role: i === 0 ? 'threshold' : cell === bossCell ? 'boss' : optional ? 'respite' : planned.role,
      encounter: i === 0 ? 'Carry the first light' : cell === bossCell ? f.boss.phaseName : optional ? 'An offering left behind' : beat[0],
      description: i === 0 ? 'Light the threshold lamp. The stone remembers a way forward.' : cell === bossCell ? f.boss.clue
        : optional ? depth === 1 ? 'The side chapel shelters two lamps and an offering. Take a breath; the crossing still waits beyond the procession.' : 'The keeper left oil and a small offering here. Take a breath before the next door.' : beat[1],
      ...(cell === bossCell ? { bossStyle: f.boss.variant } : {}) };
    f.cells.push(c);
    if (def.landmark) {
      const lm = { kind: def.landmark.kind, x: (ox + def.landmark.col + 0.5) * 32, y: (oy + def.landmark.row + 0.5) * 32,
        cell, name: c.name, boss: c.boss };
      c.landmark = lm; f.landmarks.push(lm);
    }
  });
  for (const [a, b] of links) regionDoorLink(f, a, b);
  regionServicePassage(f, route.service);

  // A dedicated vault connector joins the HOST WALL to the VAULT WALL. Neither interior is cut.
  const freeCells = Array.from({ length: GRID_W * GRID_H }, (_, i) => i).filter((i) => !chosen.includes(i));
  const vaultCell = rng.shuffle(freeCells).find((i) => neighbours(i).some((n) => chosen.includes(n) && n !== start && (!route.service || Math.floor(n / GRID_W) === Math.floor(i / GRID_W))));
  if (vaultCell !== undefined) {
    const hosts = neighbours(vaultCell).filter(n => chosen.includes(n) && n !== start);
    // A cross-row vault connector would intersect the Works' service lane and
    // either open the cache early or seal that lane. Its horizontal wall port
    // keeps both exploration features independent.
    const separated = route.service ? hosts.filter(n => Math.floor(n / GRID_W) === Math.floor(vaultCell / GRID_W)) : hosts;
    const hostCell = rng.pick(separated.length ? separated : hosts);
    const host = f.cells.find((c) => c.cell === hostCell);
    const vcx = vaultCell % GRID_W, vcy = (vaultCell / GRID_W) | 0, vx = vcx * CELL_W + 8, vy = vcy * CELL_H + 6;
    const vaultMarkerStart = markers.length;
    blit(f, VAULT, vx, vy, markers);
    for (let m = vaultMarkerStart; m < markers.length; m++) markers[m].vault = true;
    const V = { x: vx + 3.5, y: vy + 1.5 };
    let hx, hy, ex, ey;
    if (host.cy === vcy) {
      hy = ey = Math.floor(V.y); hx = cellRoomX(host.cx) + (host.cx < vcx ? ROOM_W - 1 : 0); ex = host.cx < vcx ? vx - 1 : vx + 7;
    } else {
      hx = ex = Math.floor(V.x); hy = cellRoomY(host.cy) + (host.cy < vcy ? ROOM_H - 1 : 0); ey = host.cy < vcy ? vy - 1 : vy + 3;
    }
    regionCorridor(f, hx, hy, ex, ey);
    const horizontal = hy === ey;
    for (let n = 0; n < 2; n++) f.tiles[key(hx + (horizontal ? 0 : n), hy + (horizontal ? n : 0))] = T.CRACK;
    f.vault = { x: V.x * 32, y: V.y * 32, cell: vaultCell };
  }
  const lit = [];
  for (const m of markers) if (m.ch === 't') lit.push({ x: Math.floor(m.x), y: Math.floor(m.y), lesson: true });
  for (let y = 1; y < MAP_H - 1; y++) for (let x = 1; x < MAP_W - 1; x++) {
    if (f.tiles[key(x, y)] !== T.WALL || f.tiles[key(x, y + 1)] !== T.FLOOR) continue;
    if (lit.some((t) => Math.abs(t.x - x) + Math.abs(t.y - y) < 7) || !rng.chance(0.55)) continue;
    lit.push({ x, y });
  }
  f.torches = lit.map((t, i) => ({ id: 'torch-' + i, x: (t.x + 0.5) * 32, y: (t.y + 1) * 32 - 9, lit: false, ...(t.lesson ? { lesson: true } : {}) }));
  f.lesson.torch = f.torches.find((t) => t.lesson) || null;
  const at = markers.find((m) => m.ch === '@');
  f.entry = { x: at.x * 32, y: at.y * 32 };
  const bossC = f.cells.find((c) => c.boss);
  f.exit = { x: bossC.centre.x * 32, y: (bossC.centre.y + 3) * 32 };
  for (const m of markers) {
    const p = { x: m.x * 32, y: m.y * 32 };
    const cell = f.cells.find(c => p.x >= c.bounds.x && p.y >= c.bounds.y && p.x < c.bounds.x + c.bounds.w && p.y < c.bounds.y + c.bounds.h);
    if ('hswSv'.includes(m.ch)) f.spawns.push({ kind: m.ch === 'h' ? 'husk' : m.ch === 's' ? 'skitter' : m.ch === 'S' ? 'sentinel' : m.ch === 'v' ? 'cantor' : 'wisp', ...p,
      cell: cell?.cell, encounter: cell?.role });
    else if (m.ch === 'B') f.spawns.push({ kind: 'warden', ...p, variant: f.boss.variant, bossId: f.boss.id, name: f.boss.name, title: f.boss.title });
    else if (m.ch === 'C') f.props.push({ kind: 'chest', ...p, vault: !!m.vault });
    else if (m.ch === 'L') f.props.push({ kind: 'oil', ...p });
    else if (m.ch === 'X') f.lesson.crack = { x: Math.floor(m.x), y: Math.floor(m.y) };
    else if (m.ch === 'g') f.lesson.cache = p;
  }
  const er = f.cells[0];
  f.lesson.husk = f.spawns.find((sp) => sp.kind === 'husk' && Math.abs(sp.x / 32 - er.centre.x) < ROOM_W / 2 && Math.abs(sp.y / 32 - er.centre.y) < ROOM_H / 2) || null;
  if (f.lesson.husk) f.lesson.husk.lesson = true;
  regionDiscoveries(f);
  regionGuideLights(f);
  return f;
}

function regionDiscoverySpot(f, cell) {
  const choices = [[7, 6], [7, 3], [4, 4], [10, 4], [7, 5], [4, 6], [10, 6]];
  for (const [col, row] of choices) {
    const x = cell.bounds.x + (col + 0.5) * 32, y = cell.bounds.y + (row + 0.5) * 32;
    if (f.tiles[key(Math.floor(x / 32), Math.floor(y / 32))] !== T.FLOOR) continue;
    if ([...f.spawns, ...f.props].some(p => Math.hypot(x - p.x, y - p.y) < 34)) continue;
    return { x, y };
  }
  return { x: cell.centre.x * 32, y: cell.centre.y * 32 };
}
function regionDiscoveries(f) {
  const rooms = f.cells.filter(c => !c.entry && !c.boss);
  if (!rooms.length) return;
  const first = rooms[0], point = regionDiscoverySpot(f, first), torchIds = [];
  for (const col of [2, 12]) {
    const x = first.bounds.x + (col + 0.5) * 32, y = first.bounds.y - 9;
    let torch = f.torches.find(t => Math.hypot(t.x - x, t.y - y) < 24);
    if (!torch) { torch = { id: 'votive-' + first.cell + '-' + col, x, y, lit: false }; f.torches.push(torch); }
    torch.discovery = true;
    torchIds.push(torch.id);
  }
  f.discoveries.push({
    id: 'testament-' + first.cell, kind: 'votive-reliquary', name: 'The Two-Wick Testament',
    ...point, radius: 46, cell: first.cell, awakened: false, claimed: false,
    hint: 'Light the two marked lamps, then read the testament.',
    readyText: 'Both lamps answer. The testament is ready to open.',
    story: 'Two keepers were charged with the same flame. Neither trusted the other to return. Their final offering waited for someone who would light both lamps.',
    requirements: { torchIds }, reward: { gold: 18 + (f.depth - 1) * 8, rarity: 'rare', slot: 'charm' },
  });
  if (!rooms[1]) return;
  const second = rooms[1], emberPoint = regionDiscoverySpot(f, second);
  f.discoveries.push({
    id: 'inscription-' + second.cell, kind: 'ember-inscription', name: 'The Unwritten Vigil',
    ...emberPoint, radius: 46, cell: second.cell, awakened: false, claimed: false,
    hint: 'Wake the cold lettering with Ember Lance, a censer bolt, or a burning weapon. Read it once the seal is burning.',
    readyText: 'Ember runs through the lettering. The hidden vow can be read.',
    story: 'The names were not erased. They were written in a soot that only remembered warmth. A small pledge, kept long after its makers were gone.',
    requirements: { spell: 'ember' }, reward: { gold: 12 + (f.depth - 1) * 6, rarity: 'fine', slot: 'weapon' },
  });
}

function regionGuideLights(f) {
  const protectedLamp = (x, y) => f.torches.some(t => (t.discovery || t.lesson) && Math.hypot(t.x - x, t.y - y) < 48);
  const mount = (x, y, cell, hero = false) => {
    if (protectedLamp(x, y)) return;
    let torch = f.torches.find(t => !t.discovery && !t.lesson && Math.hypot(t.x - x, t.y - y) < 22);
    if (!torch) {
      torch = { id: (hero ? 'hero-' : 'guide-') + cell + '-' + f.torches.length, x, y, lit: true };
      f.torches.push(torch);
    }
    Object.assign(torch, { lit: true, guide: true, mapOnVisit: true, cell, ...(hero ? { hero: true } : {}) });
  };
  for (const [a, b] of f.links) {
    const A = f.cells.find(c => c.cell === a), B = f.cells.find(c => c.cell === b);
    const destination = A.routeDepth > B.routeDepth ? A : B, source = destination === A ? B : A;
    if (destination.entry) continue;
    const door = f.doorways.find(d => d.a === destination.cell && d.b === source.cell);
    if (!door) continue;
    const tx = Math.floor(door.x / 32), ty = Math.floor(door.y / 32), choices = [];
    for (let y = ty - 2; y <= ty + 2; y++) for (let x = tx - 2; x <= tx + 2; x++) {
      if (x < 1 || y < 1 || x >= f.w - 1 || y >= f.h - 1 || f.tiles[key(x, y)] !== T.WALL) continue;
      if (![[x-1,y],[x+1,y],[x,y-1],[x,y+1]].some(([xx,yy]) => f.tiles[key(xx,yy)] === T.FLOOR)) continue;
      const px = (x + 0.5) * 32, py = (y + 1) * 32 - 9;
      if (!protectedLamp(px, py)) choices.push({ x: px, y: py, score: Math.hypot(px - door.x, py - door.y) + (f.tiles[key(x,y+1)] === T.FLOOR ? 0 : 18) });
    }
    choices.sort((p, q) => p.score - q.score);
    if (choices[0]) mount(choices[0].x, choices[0].y, destination.cell);
  }
  // A keeper's silhouette is framed by a real lamp pool, not an invisible ornament.
  const boss = f.cells.find(c => c.boss);
  if (boss) for (const col of [7, 6, 9, 5, 10]) {
    const x = boss.bounds.x + (col + 0.5) * 32, y = boss.bounds.y - 9;
    if (f.tiles[key(Math.floor(x / 32), Math.floor(y / 32))] !== T.WALL) continue;
    mount(x, y, boss.cell, true); break;
  }
}

/** Plain IDs and booleans survive an expedition checkpoint; object identity is never required. */
function discoveryReady(floor, discovery) {
  if (!discovery || discovery.claimed) return false;
  if(discovery.awakened)return true;
  const requirement = discovery.requirements || {};
  if (Array.isArray(requirement.torchIds)) return requirement.torchIds.length > 0 && requirement.torchIds.every(id => floor.torches?.some(t => t.id === id && t.lit));
  if (requirement.spell) return discovery.awakened === true;
  return true;
}

/** Merged wall edges, used to cast shadows. Each is a segment in world pixels. */
function wallEdges(f, tile = 32) {
  const solid = (x, y) => x < 0 || y < 0 || x >= f.w || y >= f.h || f.tiles[y * f.w + x] === T.WALL || f.tiles[y * f.w + x] === T.ROCK || f.tiles[y * f.w + x] === T.PILLAR || f.tiles[y * f.w + x] === T.CRACK;
  const segs = [];
  for (let y = 0; y < f.h; y++) {
    let runTop = -1, runBot = -1;
    for (let x = 0; x <= f.w; x++) {
      const topEdge = x < f.w && solid(x, y) && !solid(x, y - 1);
      const botEdge = x < f.w && solid(x, y) && !solid(x, y + 1);
      if (topEdge && runTop < 0) runTop = x;
      if (!topEdge && runTop >= 0) { segs.push([runTop * tile, y * tile, x * tile, y * tile]); runTop = -1; }
      if (botEdge && runBot < 0) runBot = x;
      if (!botEdge && runBot >= 0) { segs.push([runBot * tile, (y + 1) * tile, x * tile, (y + 1) * tile]); runBot = -1; }
    }
  }
  for (let x = 0; x < f.w; x++) {
    let runL = -1, runR = -1;
    for (let y = 0; y <= f.h; y++) {
      const lEdge = y < f.h && solid(x, y) && !solid(x - 1, y);
      const rEdge = y < f.h && solid(x, y) && !solid(x + 1, y);
      if (lEdge && runL < 0) runL = y;
      if (!lEdge && runL >= 0) { segs.push([x * tile, runL * tile, x * tile, y * tile]); runL = -1; }
      if (rEdge && runR < 0) runR = y;
      if (!rEdge && runR >= 0) { segs.push([(x + 1) * tile, runR * tile, (x + 1) * tile, y * tile]); runR = -1; }
    }
  }
  return segs;
}
