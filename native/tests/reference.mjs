import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { createModel, stepModel } from '../../development/painted-chapel/model.mjs';
import * as scene from '../../development/painted-chapel/projection.mjs';
const target = process.argv[2] || '.scratch/proof';
fs.mkdirSync(target, { recursive: true });
const write = (file, object) => fs.writeFileSync(target + '/' + file, JSON.stringify(object));
const ref = vm.runInNewContext(
  ['rng', 'floor', 'save'].map((name) => fs.readFileSync('src/' + name + '.mjs', 'utf8')).join('\n') +
    '\n;({buildFloor,emptySave})',
);
for (let depth = 1; depth <= 3; depth++) {
  const floor = ref.buildFloor(35177, { depth });
  write('act' + depth + '.json', { ...floor, tiles: [...floor.tiles] });
}
const save = ref.emptySave();
write('legacy.json', { 'gloamvault.camp.v2': JSON.stringify(save) });
save.char.level = 12;
save.char.picks = { dmg: 4, flame: 4, light: 2, move: 1 };
write('veteran.json', { 'gloamvault.camp.v3': JSON.stringify(save) });
write('scene.json', { ...scene.sceneConfig, calibration: scene.CALIBRATION, routes: scene.ROUTES_IMAGE });
const lines = [];
const emit = (pts) => lines.push(pts.length + ' ' + pts.map(({ x, z }) => x + ' ' + z).join(' '));
emit(scene.WALK_POLYGON);
for (const s of scene.SOLID_POLYGONS) emit(s.points);
emit(scene.NAVIGATION_WAYPOINTS);
fs.writeFileSync(target + '/court.txt', lines.join('\n'));
for (const mode of ['loss', 'restore', 'pursuit', 'apron', 'cover', 'turn']) {
  const m = createModel(scene.createSceneConfig()),
    h = m.hero,
    e = m.enemy;
  let dodged = false,
    way = 1,
    out = '',
    events = [];
  const afterFight = mode === 'apron' || mode === 'cover';
  const turning = mode === 'turn';
  const route = (
    mode === 'cover'
      ? [
          [1130, 610],
          [1180, 315],
          [1020, 285],
          [820, 290],
          [610, 303],
          [504, 315],
          [610, 303],
          [814, 306],
          [826, 465],
          [920, 482],
        ]
      : mode === 'apron'
        ? scene.ROUTES_IMAGE.west_apron
        : scene.ROUTES_IMAGE.right_column_loop
  ).map((p) => scene.unproject(...p));
  for (let i = 0; i < (turning ? 416 : afterFight ? 3000 : 1350); i++) {
    const goal =
      (mode === 'pursuit' || (afterFight && !e.health)) && way < route.length
        ? route[way]
        : e.health
          ? e
          : scene.sceneConfig.encounter.altar;
    const d = Math.hypot(goal.x - h.x, goal.z - h.z);
    const input = { interact: i === 1 || m.won, toggleLight: i === 11 || i === 66 };
    if ((mode === 'pursuit' || (afterFight && !e.health)) && d < 0.045) way++;
    if (d > (goal === e ? 0.445 : 0.03)) {
      input.moveX = (goal.x - h.x) / d;
      input.moveZ = (goal.z - h.z) / d;
    }
    if ((mode === 'restore' || afterFight) && e.health) {
      if (!dodged && e.phase === 'windup' && e.phaseTime > 0.36) {
        input.dodge = true;
        input.moveX = 0;
        input.moveZ = 0;
        dodged = true;
      }
      if (dodged && d <= 0.475 && ['walk', 'idle'].includes(h.phase)) input.attack = true;
    }
    if (turning) {
      const a = (Math.floor(i / 52) * Math.PI) / 4;
      input.moveX = i % 52 < 18 ? Math.sin(a) : 0;
      input.moveZ = i % 52 < 18 ? Math.cos(a) : 0;
      input.toggleLight = false;
    }
    const tick = stepModel(m, input);
    events.push(...tick.map((t) => [i, t.type, t.actor]));
    out +=
      [
        input.moveX || 0,
        input.moveZ || 0,
        +!!input.attack,
        +!!input.dodge,
        +input.interact,
        +input.toggleLight,
        h.x,
        h.z,
        h.health,
        h.phase,
        e.x,
        e.z,
        e.health,
        e.phase,
        +m.won,
        +m.lost,
        +m.encounter.altarLit,
        +m.lantern,
        tick.map((t) => t.type + '-' + t.actor).join(',') || '-',
      ].join(' ') + '\n';
    if (afterFight ? way === route.length : m.encounter.altarLit || m.lost) break;
  }
  console.log(mode, events, way);
  fs.writeFileSync(target + '/' + mode + '.trace', out);
  if (afterFight) assert.equal(way, route.length);
  if (mode === 'loss') assert(m.lost);
  if (mode === 'restore') assert(m.encounter.altarLit);
}
