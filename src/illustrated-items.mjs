// Continuous, inked object paintings. Inventory, ground and held art share the
// same authored silhouettes; no part of this renderer samples the pixel atlas.

const iiUrls = new Map(), iiScenes = new Map(), iiSurfaces = new Map();
const iiPainted = new Map(), iiPaintedUrls = new Map();
const iiPaintedSources = new Map();
const II_URL_LIMIT = 192, II_SURFACE_LIMIT = 64, II_EDGE = 128;
const iiWeaponBases = new Set(['knife', 'glaive', 'maul', 'censer', 'sickle', 'pike', 'brand']);
const iiNamedBases = {
  'ember-glaive': 'glaive', 'widows-tithe': 'knife', 'long-night': 'maul',
  'candlewrights-pike': 'pike', gutterlight: 'brand', 'the-dwindle': 'sickle',
  pallbearer: 'maul', 'hollow-psalm': 'censer', 'magpies-regret': 'sickle',
  tallowback: 'mail', 'cinder-shroud': 'shroud', 'lampwrights-coat': 'mantle',
  'skin-of-the-unlit': 'cloak', 'debtors-harness': 'harness',
  'chandlers-coin': 'token', sootseer: 'sigil', 'last-wick': 'wick', 'vesper-bell': 'bell',
};
const iiProfiles = {
  knife: { grip: [35, 96], axis: -Math.PI / 4, span: 104 },
  glaive: { grip: [25, 106], axis: -Math.PI / 4, span: 127 },
  maul: { grip: [29, 105], axis: -Math.PI / 4, span: 111 },
  censer: { grip: [64, 12], axis: Math.PI / 2, span: 101 },
  sickle: { grip: [36, 103], axis: -Math.PI / 4, span: 103 },
  pike: { grip: [27, 105], axis: -Math.PI / 4, span: 128 },
  brand: { grip: [37, 103], axis: -Math.PI / 4, span: 103 },
};
function iiRemember(cache, key, value, limit) {
  if (cache.has(key)) cache.delete(key);
  if (cache.size >= limit) {
    const first = cache.keys().next().value;
    if (cache === iiSurfaces) releaseRaster(cache.get(first));
    cache.delete(first);
  }
  cache.set(key, value); return value;
}
function iiKey(item) {
  if (typeof item === 'string' && Object.hasOwn(ICON_ROWS, item)) return item;
  return iconKey(item);
}
function iiPalette(key) {
  const ember = key === 'ember-glaive' || key === 'gutterlight' || key === 'cinder-shroud';
  const violet = key === 'widows-tithe' || key === 'long-night' || key === 'hollow-psalm';
  return {
    ink: '#15151e', steel: violet ? ['#d6d4ec', '#736b94', '#252336'] : ['#eff3ef', '#98a5b0', '#343e50'],
    brass: ['#fff1b3', '#be8b42', '#493222'], cloth: key === 'lampwrights-coat' ? ['#718682', '#34474b', '#18252e'] : violet ? ['#77748e', '#343042', '#191923'] : ['#8d969d', '#46515f', '#222938'],
    leather: ['#9b7155', '#5d3d33', '#291e25'], fire: ember ? ['#fff6b2', '#f7a54b', '#b83821'] : ['#f7eec1', '#bd9761', '#694131'],
    glass: ['#d1efe7', '#75b4b2', '#294951'], tint: ember ? '#e8904b' : violet ? '#a69acb' : '#b8b0a1',
  };
}
function iiPath(nodes, d, fill = 'steel', stroke = 'ink', sw = 1.5, opacity = 1) { nodes.push({ kind: 'path', d, fill, stroke, sw, opacity }); }
function iiLine(nodes, d, stroke = '#e6dfc9', sw = 1, opacity = .7) { iiPath(nodes, d, 'none', stroke, sw, opacity); }
function iiEllipse(nodes, x, y, rx, ry, fill, stroke = 'ink', sw = 1.3, opacity = 1) { nodes.push({ kind: 'ellipse', x, y, rx, ry, fill, stroke, sw, opacity }); }
function iiGrip(nodes, x, y, length = 37) {
  iiPath(nodes, `M ${x - 3} ${y + 3} L ${x + length - 4} ${y - length + 2} L ${x + length + 2} ${y - length + 8} L ${x + 3} ${y + 9} Q ${x - 4} ${y + 10} ${x - 3} ${y + 3} Z`, 'leather');
  for (let i = 4; i < length - 2; i += 5) iiLine(nodes, `M ${x + i - 2} ${y - i + 2} L ${x + i + 5} ${y - i + 5}`, '#c2a079', 1.35, .7);
  iiEllipse(nodes, x, y + 6, 5, 4, 'brass');
}
function iiKnife(nodes, key) {
  iiGrip(nodes, 34, 91, 27);
  iiPath(nodes, 'M 54 66 C 68 53 86 36 108 13 C 109 34 100 57 68 78 Z', 'steel', 'ink', 2);
  iiPath(nodes, 'M 61 68 C 77 51 93 32 108 13 C 100 37 84 61 68 78 Z', 'metalShade', 'none');
  iiLine(nodes, 'M 64 65 Q 89 40 104 20', '#f5f1df', 1.5);
  iiPath(nodes, 'M 43 67 Q 48 62 52 62 L 71 80 Q 70 86 64 87 L 55 77 Q 47 77 43 67 Z', 'brass');
  if (key === 'widows-tithe') {
    iiEllipse(nodes, 57, 74, 5.5, 6, '#a6a0be', 'ink', 1);
    for (let i = 0; i < 3; i++) iiLine(nodes, `M 55 ${72 + i * 2} Q ${43 - i * 2} ${66 + i * 7} ${41 - i * 3} ${72 + i * 7}`, '#9a91ae', 1.5);
    iiLine(nodes, 'M 73 56 Q 87 52 93 36 M 77 51 L 83 55 M 83 44 L 88 48', '#c5bce4', .9);
    iiEllipse(nodes, 57, 72, 1.6, 1.6, '#ede0d5', 'none');
  }
}
function iiGlaive(nodes, key) {
  iiGrip(nodes, 25, 100, 52);
  const ember = key === 'ember-glaive';
  iiPath(nodes, 'M 59 64 C 62 51 69 46 76 37 Q 92 22 108 10 C 115 24 114 41 103 53 C 92 64 75 69 66 75 Z', ember ? 'fire' : 'steel', 'ink', 2.2);
  iiPath(nodes, 'M 63 65 Q 95 52 108 14 C 112 34 105 53 86 62 L 68 73 Z', ember ? '#a3452b' : 'metalShade', 'none');
  iiLine(nodes, 'M 66 60 Q 89 48 105 19', ember ? '#fff0ad' : '#f4f3df', 2);
  iiPath(nodes, 'M 54 65 L 61 58 L 76 73 L 70 80 Z', 'brass');
  iiPath(nodes, 'M 53 55 Q 49 63 57 70 Q 60 73 59 80 L 53 78 Q 44 67 46 59 Z', 'brass');
  iiLine(nodes, 'M 80 48 Q 89 44 93 34 M 73 57 L 80 51', ember ? '#ffcf73' : '#c4b790', 1.1);
  if (ember) { iiEllipse(nodes, 66, 69, 3, 3, '#ffcd6d'); iiLine(nodes, 'M 79 36 Q 80 30 85 28 M 93 64 Q 98 62 101 58', '#eda14e', 1.8); }
}
function iiMaul(nodes, key) {
  iiGrip(nodes, 29, 99, 48);
  iiPath(nodes, 'M 65 36 Q 69 29 77 29 L 109 59 Q 112 64 108 71 L 98 81 Q 94 84 89 80 L 57 51 Q 54 47 58 42 Z', 'steel', 'ink', 2);
  iiPath(nodes, 'M 72 31 L 102 59 L 94 69 L 63 41 Z', key === 'long-night' ? '#42405d' : 'metalShade', 'none');
  iiPath(nodes, 'M 56 40 L 63 33 L 74 43 L 65 54 Z M 94 68 L 104 58 L 114 68 L 105 79 Z', 'brass');
  iiLine(nodes, 'M 64 38 L 94 66 M 71 34 L 100 61', '#e4daca', 1, .6);
  if (key === 'long-night') { iiPath(nodes, 'M 80 40 L 90 52 L 86 55 L 76 44 Z', '#a5a0bf'); iiLine(nodes, 'M 73 42 Q 78 46 77 50 M 88 59 Q 93 64 97 62', '#b3a6d6', 1.3); }
  if (key === 'pallbearer') iiPath(nodes, 'M 78 42 L 86 50 L 82 54 L 74 46 Z', '#d3c8b2');
}
function iiCenser(nodes) {
  iiEllipse(nodes, 64, 13, 6, 5, 'brass');
  iiLine(nodes, 'M 61 18 Q 53 34 45 52 M 67 18 Q 75 34 83 52 M 64 18 L 64 56', '#352b25', 3.7, 1);
  iiLine(nodes, 'M 61 18 Q 53 34 45 52 M 67 18 Q 75 34 83 52 M 64 18 L 64 56', '#d9b773', 1.5, 1);
  iiPath(nodes, 'M 45 52 Q 64 36 83 52 L 89 70 Q 88 93 68 105 L 60 105 Q 40 94 39 70 Z', 'brass', 'ink', 2);
  iiPath(nodes, 'M 44 66 Q 64 57 84 66 L 80 84 Q 64 94 48 83 Z', '#292b32');
  iiPath(nodes, 'M 48 68 Q 64 63 80 68 L 76 79 Q 64 88 52 79 Z', 'fire', 'none');
  for (let i = 0; i < 5; i++) iiLine(nodes, `M ${46 + i * 9} 64 L ${52 + i * 6} 87`, '#a67e42', 2.2, 1);
  iiEllipse(nodes, 64, 58, 20, 5, 'brass'); iiEllipse(nodes, 64, 93, 12, 3, 'brass');
  iiPath(nodes, 'M 57 101 L 71 101 L 70 111 Q 64 116 58 111 Z', 'brass');
  iiLine(nodes, 'M 55 53 Q 64 48 73 53 M 52 93 Q 64 99 76 93', '#fff0b3', 1.2);
}
function iiSickle(nodes) {
  iiGrip(nodes, 36, 97, 43);
  iiPath(nodes, 'M 65 57 Q 73 30 96 24 C 120 20 122 47 105 65 Q 110 42 97 42 Q 84 40 77 66 Z', 'steel', 'ink', 2);
  iiPath(nodes, 'M 75 56 Q 89 32 107 33 Q 111 37 109 44 Q 100 36 91 43 L 78 66 Z', 'metalShade', 'none');
  iiLine(nodes, 'M 75 48 Q 96 21 111 33', '#f5e8ce', 1.4);
  iiPath(nodes, 'M 61 59 L 67 54 L 80 67 L 74 73 Z', 'brass');
}
function iiPike(nodes) {
  iiGrip(nodes, 27, 99, 65);
  iiPath(nodes, 'M 79 45 Q 93 18 113 8 L 106 35 L 92 52 L 86 48 L 84 57 L 76 52 Z', 'steel', 'ink', 1.8);
  iiPath(nodes, 'M 86 45 L 113 8 L 106 35 L 92 52 Z', 'metalShade', 'none');
  iiLine(nodes, 'M 84 44 L 108 16', '#fcf1d7', 1.4);
  iiPath(nodes, 'M 75 47 L 82 41 L 95 53 L 89 59 Z', 'brass');
}
function iiBrand(nodes) {
  iiGrip(nodes, 37, 97, 42);
  iiPath(nodes, 'M 65 53 Q 59 36 77 21 Q 71 33 83 34 Q 97 18 97 10 Q 116 36 103 53 Q 90 67 75 66 Z', 'fire', 'ink', 1.7);
  iiPath(nodes, 'M 74 54 Q 69 45 80 34 Q 77 46 88 43 Q 98 32 97 27 Q 106 45 93 56 Z', '#ffdba1', 'none');
  iiPath(nodes, 'M 60 57 Q 72 51 81 61 L 76 71 L 67 68 Z', 'brass');
  iiLine(nodes, 'M 65 61 L 76 66 M 66 57 L 79 63', '#fff0be', 1.3);
}
function iiGarment(nodes, base, key) {
  const hood = base === 'cowl' || base === 'shroud' || base === 'cloak';
  const coat = key === 'lampwrights-coat';
  if (base === 'cowl') {
    iiPath(nodes, 'M 42 51 Q 34 39 40 23 Q 44 8 64 7 Q 83 8 88 23 Q 94 41 86 51 L 109 84 Q 91 106 64 99 Q 37 106 19 84 Z', 'cloth', 'ink', 2);
    iiPath(nodes, 'M 46 41 Q 44 17 63 15 Q 83 16 82 41 L 74 58 L 55 58 Z', '#1d222d');
    iiPath(nodes, 'M 45 43 Q 48 30 51 24 Q 42 44 55 57 L 64 66 L 47 81 L 29 83 Z', 'cloth');
    iiPath(nodes, 'M 83 43 Q 77 30 76 23 Q 86 44 74 58 L 64 66 L 81 81 L 99 83 Z', 'cloth');
    iiLine(nodes, 'M 42 22 Q 45 12 59 11 M 26 84 Q 45 96 59 91 M 71 91 Q 87 94 103 84', '#bab6a6', 1.3, .65);
    iiEllipse(nodes, 64, 68, 5, 5, 'brass');
  } else if (base === 'cloak') {
    iiPath(nodes, 'M 47 23 Q 64 13 81 23 L 91 43 L 106 108 Q 83 120 64 113 Q 43 120 22 108 L 37 43 Z', 'cloth', 'ink', 2);
    iiPath(nodes, 'M 47 24 Q 64 35 81 24 L 86 42 L 68 57 L 64 111 L 57 57 L 41 42 Z', 'metalShade');
    iiPath(nodes, 'M 47 29 Q 43 9 63 7 Q 84 7 82 29 L 74 44 L 54 43 Z', 'cloth');
    iiPath(nodes, 'M 53 29 Q 52 15 64 14 Q 77 15 76 29 L 69 37 L 58 36 Z', '#191e28');
    iiLine(nodes, 'M 42 52 Q 34 85 30 104 M 85 53 Q 93 90 98 106 M 48 69 L 42 109 M 79 68 L 85 109', '#b2b4ad', 1.1, .55);
    iiEllipse(nodes, 64, 45, 4, 4, 'brass');
  } else if (base === 'harness') {
    iiPath(nodes, 'M 41 23 L 51 17 Q 64 23 77 17 L 88 24 L 86 63 L 99 105 Q 83 115 64 111 Q 44 115 29 105 L 42 63 Z', 'leather', 'ink', 2);
    iiPath(nodes, 'M 44 25 L 55 22 L 81 85 L 74 100 Z M 76 23 L 86 27 L 50 102 L 41 92 Z', 'brass');
    iiPath(nodes, 'M 39 69 L 87 69 L 90 80 L 37 80 Z', 'leather');
    iiPath(nodes, 'M 57 68 L 72 68 L 72 81 L 57 81 Z M 61 72 L 61 77 L 68 77 L 68 72 Z', 'brass');
    iiLine(nodes, 'M 43 90 L 37 104 M 86 91 L 92 104', '#bd9164', 1.5);
  } else {
    iiPath(nodes, 'M 43 24 Q 63 12 85 24 L 100 30 L 116 65 L 100 75 L 88 55 L 94 110 Q 80 117 64 112 Q 48 117 34 110 L 40 55 L 28 75 L 12 65 L 28 30 Z', 'cloth', 'ink', 2);
    iiPath(nodes, 'M 43 25 Q 52 31 60 32 L 56 110 Q 44 115 35 109 L 40 55 L 29 33 Z', 'metalShade', 'none', 0, .55);
    iiPath(nodes, 'M 84 25 L 98 33 L 88 55 L 93 109 Q 81 113 70 110 L 66 32 Z', 'metalShade', 'none', 0, .65);
    iiLine(nodes, 'M 31 34 L 22 61 M 97 34 L 107 61 M 46 61 Q 44 85 43 104 M 82 61 Q 83 85 85 104', '#c4c0b3', 1.2, .45);
    if (hood) {
      iiPath(nodes, 'M 42 30 Q 38 13 54 9 Q 64 5 75 11 Q 88 16 86 31 L 76 44 L 51 42 Z', 'cloth', 'ink', 1.8);
      iiPath(nodes, 'M 51 29 Q 51 14 64 13 Q 77 15 77 29 L 70 38 L 57 37 Z', '#1c202b');
      iiLine(nodes, 'M 47 28 Q 44 17 54 13 M 80 27 Q 82 20 76 15', '#bab4a9', 1.2, .6);
    } else {
      iiPath(nodes, 'M 45 22 L 57 19 L 64 35 L 71 19 L 84 23 L 74 48 L 64 36 L 54 48 Z', coat ? '#c3c0aa' : 'leather');
    }
    if (base === 'mail') {
      for (let row = 0; row < 7; row++) for (let col = 0; col < 7; col++) {
        const x = 43 + col * 7 + (row % 2) * 2, y = 43 + row * 8;
        iiLine(nodes, `M ${x} ${y} Q ${x + 2} ${y + 6} ${x + 5} ${y}`, '#d4d2c6', 1, .6);
      }
      iiPath(nodes, 'M 36 77 L 91 77 L 92 85 L 35 85 Z', 'leather');
      iiPath(nodes, 'M 59 77 L 71 77 L 71 86 L 59 86 Z', 'brass');
    } else if (base === 'mantle' || coat) {
      iiPath(nodes, 'M 42 27 Q 63 37 86 27 L 98 50 Q 81 61 65 53 Q 47 61 30 50 Z', coat ? '#b2b6aa' : 'cloth');
      iiLine(nodes, 'M 36 49 Q 48 54 58 50 M 71 51 Q 83 55 93 49', '#e6ddbc', 1.2);
      iiPath(nodes, 'M 40 82 L 55 80 L 54 94 L 40 95 Z M 75 80 L 89 82 L 89 95 L 76 94 Z', 'leather');
    } else {
      iiPath(nodes, 'M 59 38 Q 62 65 59 109 L 67 112 L 69 39 Z', 'leather');
      iiLine(nodes, 'M 35 106 Q 47 111 57 108 M 73 108 Q 84 112 92 106', '#ae9777', 1.4);
    }
    if (coat) {
      iiPath(nodes, 'M 56 44 L 72 44 L 76 57 L 70 70 L 57 70 L 52 57 Z', 'brass', 'ink', 1.2);
      iiPath(nodes, 'M 59 49 L 69 49 L 70 61 L 58 61 Z', 'fire');
      iiLine(nodes, 'M 63 48 L 63 62 M 57 64 L 71 64', '#fff3bf', 1.2);
      iiLine(nodes, 'M 61 71 Q 63 89 64 104', '#c7a46b', 2);
    } else iiEllipse(nodes, 64, 46, 4, 4, 'brass');
  }
}
function iiCharm(nodes, base, key) {
  if (base === 'bell') {
    iiPath(nodes, 'M 59 22 Q 51 6 64 6 Q 77 6 69 22', 'none', 'brass', 5);
    iiPath(nodes, 'M 54 25 Q 45 37 44 59 Q 44 78 29 89 Q 25 94 30 99 Q 64 111 98 99 Q 104 94 98 89 Q 84 78 84 59 Q 83 37 74 25 Z', 'steel', 'ink', 2);
    iiPath(nodes, 'M 64 29 Q 56 52 57 77 Q 56 90 47 97 L 35 95 Q 48 81 49 57 Q 48 39 55 29 Z', '#e7e6d5', 'none', 0, .6);
    iiPath(nodes, 'M 73 29 Q 82 53 80 75 Q 82 87 92 95 L 76 99 Q 68 76 71 54 Z', 'metalShade', 'none');
    iiEllipse(nodes, 64, 98, 34, 6, 'brass'); iiEllipse(nodes, 64, 108, 7, 8, 'brass');
    iiPath(nodes, 'M 49 28 Q 64 22 79 28 L 78 35 Q 64 31 50 35 Z', 'brass');
    iiLine(nodes, 'M 48 82 Q 64 89 81 82 M 48 86 Q 64 93 82 86', '#c9b683', 1.3);
    if (key === 'vesper-bell') {
      iiPath(nodes, 'M 64 43 Q 76 57 64 73 Q 52 57 64 43 Z', 'none', '#82765d', 1.4);
      iiLine(nodes, 'M 64 44 L 64 72 M 58 57 L 70 57 M 52 48 Q 46 57 51 66 M 76 48 Q 82 57 77 66', '#b79556', 1.2);
    }
  } else if (base === 'vial') {
    iiPath(nodes, 'M 53 17 L 75 17 L 75 41 Q 90 49 91 72 L 88 99 Q 64 114 40 99 L 37 72 Q 38 49 53 41 Z', 'glass', 'ink', 2);
    iiPath(nodes, 'M 42 69 Q 64 76 86 69 L 83 97 Q 64 106 45 97 Z', '#b97b5c');
    iiPath(nodes, 'M 52 9 L 76 9 L 78 25 L 50 25 Z', 'leather');
    iiLine(nodes, 'M 49 48 Q 43 60 45 87 M 80 52 Q 85 64 83 75', '#edffec', 3, .7);
    iiPath(nodes, 'M 56 67 L 74 67 L 74 90 L 55 90 Z', '#d8c6a2');
    iiLine(nodes, 'M 61 73 L 68 73 M 64 71 L 64 84', '#79513e', 2);
  } else if (base === 'wick') {
    iiPath(nodes, 'M 47 54 Q 64 48 81 54 L 85 108 Q 64 117 43 108 Z', '#cfc5a5', 'ink', 2);
    iiEllipse(nodes, 64, 54, 17, 5, '#e5dac0');
    iiPath(nodes, 'M 54 56 L 54 78 Q 58 85 61 77 L 61 57 M 72 57 L 73 94 Q 78 100 79 89 L 77 57', '#f1e7c7', '#afa17e', 1);
    iiPath(nodes, 'M 64 17 Q 48 35 55 45 Q 64 56 73 44 Q 80 34 64 17 Z', 'fire');
    iiLine(nodes, 'M 64 47 L 64 55', '#423127', 2.4, 1);
    iiPath(nodes, 'M 43 105 L 85 105 L 91 115 L 37 115 Z', 'brass');
  } else if (base === 'knot') {
    iiLine(nodes, 'M 45 23 Q 58 4 71 23 Q 83 40 64 59 Q 43 72 40 88 Q 35 108 53 108 Q 74 107 86 89 Q 98 70 80 56 Q 59 43 48 53 Q 34 68 47 83 Q 61 96 79 77 Q 91 62 82 39 Q 77 25 64 20', '#322b2a', 13, 1);
    iiLine(nodes, 'M 45 23 Q 58 4 71 23 Q 83 40 64 59 Q 43 72 40 88 Q 35 108 53 108 Q 74 107 86 89 Q 98 70 80 56 Q 59 43 48 53 Q 34 68 47 83 Q 61 96 79 77 Q 91 62 82 39 Q 77 25 64 20', '#a58b68', 8, 1);
    iiLine(nodes, 'M 44 24 Q 58 9 68 25 M 44 89 Q 41 103 54 103 M 80 38 Q 85 54 78 68', '#e0cba0', 1.5);
    iiEllipse(nodes, 64, 60, 6, 6, 'brass');
  } else {
    iiPath(nodes, 'M 59 25 Q 50 5 64 6 Q 78 6 69 25', 'none', 'brass', 5);
    if (base === 'sigil') {
      iiPath(nodes, 'M 64 23 L 95 39 L 103 72 L 84 103 L 45 109 L 25 78 L 31 43 Z', 'steel', 'ink', 2);
      iiPath(nodes, 'M 64 32 L 86 44 L 94 72 L 77 96 L 48 99 L 34 76 L 40 47 Z', 'glass');
      iiPath(nodes, 'M 64 43 L 80 76 L 48 76 Z M 56 82 L 72 82 L 64 93 Z', 'brass');
      iiEllipse(nodes, 64, 63, 6, 8, '#bad0cf');
    } else {
      iiEllipse(nodes, 64, 69, 38, 41, 'brass', 'ink', 2);
      iiEllipse(nodes, 64, 69, 31, 34, '#8e673b', '#e0c486', 1.5);
      iiPath(nodes, 'M 64 40 L 70 58 L 85 65 L 72 76 L 73 94 L 64 85 L 54 94 L 55 76 L 43 65 L 58 58 Z', 'brass');
      iiLine(nodes, 'M 64 48 L 64 79 M 53 66 L 75 66', '#f3dfa5', 1.5);
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, x = 64 + Math.cos(a) * 33, y = 69 + Math.sin(a) * 36; iiEllipse(nodes, x, y, 1.2, 1.2, '#f1d89a', 'none'); }
    }
  }
}
function iiScene(item) {
  const key = iiKey(item), cacheKey = key + '|' + (item && item.rarity || 'worn');
  if (iiScenes.has(cacheKey)) return iiScenes.get(cacheKey);
  const base = iiNamedBases[key] || key, nodes = [];
  if (base === 'band') {
    iiEllipse(nodes,64,76,31,27,'none','brass',9);
    iiEllipse(nodes,64,76,27,23,'none','#f1d8a1',2);
    iiPath(nodes,'M 49 44 Q 51 31 56 28 L 73 28 Q 78 31 80 44 L 64 56 Z','tint','brass',3);
    iiLine(nodes,'M 56 31 L 64 51 L 73 31','#eee5cf',1.4);
  } else if (base === 'pendant') {
    iiLine(nodes,'M 29 18 Q 20 65 64 70 Q 108 65 99 18','brass',4);
    iiPath(nodes,'M 64 58 L 84 82 L 64 111 L 44 82 Z','tint','brass',4);
    iiPath(nodes,'M 64 68 L 74 82 L 64 98 L 54 82 Z','metalShade','#eee5cf',1.4);
  } else if (base === 'knife') iiKnife(nodes, key);
  else if (base === 'glaive') iiGlaive(nodes, key);
  else if (base === 'maul') iiMaul(nodes, key);
  else if (base === 'censer') iiCenser(nodes);
  else if (base === 'sickle') iiSickle(nodes);
  else if (base === 'pike') iiPike(nodes);
  else if (base === 'brand') iiBrand(nodes);
  else if (['cowl', 'mail', 'cloak', 'shroud', 'mantle', 'harness'].includes(base)) iiGarment(nodes, base, key);
  else iiCharm(nodes, base, key);
  // Individual library relics have engraved maker's marks, not a shared icon
  // with only a different label. Active relics also have authored silhouettes.
  if (iiNamedBases[key] && !Object.hasOwn(ILLUSTRATED_LOOT_CELLS, key)) {
    const seed = Object.keys(iiNamedBases).indexOf(key) * 17;
    const x = 59 + seed % 12, y = 46 + seed % 9;
    iiPath(nodes, `M ${x} ${y} Q ${x + 3} ${y - 6} ${x + 6} ${y} L ${x + 3} ${y + 7} Z`, 'tint', 'ink', .8);
    iiLine(nodes, `M ${x + 3} ${y - 2} L ${x + 3} ${y + 4}`, '#f1e6bf', .8);
  }
  return iiRemember(iiScenes, cacheKey, { key, base, nodes, palette: iiPalette(key) }, II_URL_LIMIT);
}
function iiXml(value) { return String(value).replace(/[&"<>]/g, c => ({ '&': '&amp;', '"': '&quot;', '<': '&lt;', '>': '&gt;' })[c]); }
function iiSvgPaint(value, palette) {
  if (Array.isArray(palette[value])) return `url(#ii-${value})`;
  if (value === 'metalShade') return palette.steel[2];
  return palette[value] || value;
}
function iiSvg(scene, edge) {
  const defs = Object.entries(scene.palette).filter(([, v]) => Array.isArray(v)).map(([k, v]) => `<linearGradient id="ii-${k}" x1="0" y1="0" x2="1" y2=".8"><stop stop-color="${v[0]}"/><stop offset=".42" stop-color="${v[1]}"/><stop offset="1" stop-color="${v[2]}"/></linearGradient>`).join('');
  const shapes = scene.nodes.map(n => {
    const shape = n.kind === 'ellipse' ? `ellipse cx="${n.x}" cy="${n.y}" rx="${n.rx}" ry="${n.ry}"` : `path d="${n.d}"`;
    return `<${shape} fill="${iiXml(iiSvgPaint(n.fill, scene.palette))}" stroke="${iiXml(iiSvgPaint(n.stroke, scene.palette))}" stroke-width="${n.sw}" opacity="${n.opacity}"/>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${edge}" height="${edge}" viewBox="0 0 128 128" fill="none" stroke-linecap="round" stroke-linejoin="round"><defs>${defs}</defs>${shapes}</svg>`;
}

/** A transparent standalone treasure image, with no card frame or baked text. */
function illustratedItemDataUrl(item, size = 128) {
  const key = iiKey(item);
  if (iiPaintedUrls.has(key)) return iiPaintedUrls.get(key);
  const edge = Number.isFinite(size) ? Math.max(32, Math.min(512, Math.round(size))) : 128;
  const cacheKey = key + '|' + (item && item.rarity || 'worn') + '|' + edge;
  if (iiUrls.has(cacheKey)) return iiUrls.get(cacheKey);
  return iiRemember(iiUrls, cacheKey, 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(iiSvg(iiScene(item), edge)), II_URL_LIMIT);
}

function illustratedItemKeys() { return Object.keys(ICON_ROWS); }

function iiCanvas(edge, forUrl = false) {
  // URL crops deliberately use an HTML canvas: OffscreenCanvas has no toDataURL.
  return createRaster(edge, edge, forUrl);
}
function iiCanvasPaint(value, palette, ctx) {
  const colors = palette[value];
  if (Array.isArray(colors)) {
    if (!ctx.createLinearGradient) return colors[1];
    const gradient = ctx.createLinearGradient(20, 15, 105, 110);
    gradient.addColorStop(0, colors[0]); gradient.addColorStop(.42, colors[1]); gradient.addColorStop(1, colors[2]);
    return gradient;
  }
  if (value === 'metalShade') return palette.steel[2];
  return colors || value;
}
function iiTrace(ctx, d) {
  // Only the small M/L/C/Q/Z vocabulary authored above is accepted. Relative
  // coordinates are also supported, so SVG and canvas contours stay identical.
  const tokens = d.match(/[MLCQZmlcqz]|[-+]?(?:\d*\.)?\d+(?:e[-+]?\d+)?/g) || [];
  let i = 0, command = '', x = 0, y = 0, startX = 0, startY = 0;
  while (i < tokens.length) {
    if (/^[a-z]$/i.test(tokens[i])) command = tokens[i++];
    const op = command.toUpperCase(), relative = command !== op;
    const count = { M: 2, L: 2, C: 6, Q: 4, Z: 0 }[op];
    if (count === undefined || i + count > tokens.length) break;
    if (op === 'Z') { ctx.closePath(); x = startX; y = startY; command = ''; continue; }
    const args = tokens.slice(i, i + count).map(Number); i += count;
    if (!args.every(Number.isFinite)) break;
    if (relative) for (let j = 0; j < args.length; j += 2) { args[j] += x; args[j + 1] += y; }
    if (op === 'M') { ctx.moveTo(...args); startX = args[0]; startY = args[1]; command = relative ? 'l' : 'L'; }
    else if (op === 'L') ctx.lineTo(...args);
    else if (op === 'Q') ctx.quadraticCurveTo(...args);
    else if (op === 'C') ctx.bezierCurveTo(...args);
    x = args[args.length - 2]; y = args[args.length - 1];
  }
}
function iiVector(ctx, scene) {
  const alpha = Number.isFinite(ctx.globalAlpha) ? ctx.globalAlpha : 1;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const node of scene.nodes) {
    ctx.globalAlpha = alpha * node.opacity;
    ctx.beginPath();
    if (node.kind === 'ellipse') ctx.ellipse(node.x, node.y, node.rx, node.ry, 0, 0, Math.PI * 2);
    else iiTrace(ctx, node.d);
    if (node.fill !== 'none') { ctx.fillStyle = iiCanvasPaint(node.fill, scene.palette, ctx); ctx.fill(); }
    if (node.stroke !== 'none' && node.sw > 0) { ctx.strokeStyle = iiCanvasPaint(node.stroke, scene.palette, ctx); ctx.lineWidth = node.sw; ctx.stroke(); }
  }
  ctx.globalAlpha = alpha;
}
function iiSurface(item) {
  const scene = iiScene(item), key = scene.key + '|' + (item && item.rarity || 'worn');
  if (iiSurfaces.has(key)) {
    const cached = iiSurfaces.get(key);
    if (rasterUsable(cached)) return cached;
    releaseRaster(cached); iiSurfaces.delete(key);
  }
  if (iiSurfaces.size >= II_SURFACE_LIMIT) {
    const first = iiSurfaces.keys().next().value; releaseRaster(iiSurfaces.get(first)); iiSurfaces.delete(first);
  }
  const canvas = iiCanvas(192), pen = canvas && canvas.getContext('2d');
  if (!pen) return null;
  pen.scale(1.5, 1.5); iiVector(pen, scene);
  return iiRemember(iiSurfaces, key, canvas, II_SURFACE_LIMIT);
}
function iiPaint(ctx, item, x, y, width, height, painted = true) {
  const surface = painted && iiPaintedSurface(iiKey(item)) || iiSurface(item);
  if (!surface || !drawRaster(ctx, surface, x, y, width, height)) {
    ctx.save(); ctx.translate(x, y); ctx.scale(width / II_EDGE, height / II_EDGE);
    iiVector(ctx, iiScene(item)); ctx.restore();
  }
}
function iiPaintedSurface(key) {
  let canvas = iiPainted.get(key);
  if (canvas && rasterUsable(canvas)) return canvas;
  if (canvas) { releaseRaster(canvas); iiPainted.delete(key); }
  const source = iiPaintedSources.get(key);
  if (!source || source.pending || Date.now() < source.retryAfter || typeof Image === 'undefined') return null;
  // Keep compressed crops for recovery, rather than retaining the two decoded
  // six-megabyte source sheets. While decoding, the authored vector art paints.
  source.pending = true;
  try {
  const image = new Image();
  image.onload = () => {
    let restored = null;
    try {
      restored = iiCanvas(256, true);
      if (restored) { restored.getContext('2d').drawImage(image, 0, 0, 256, 256); iiPainted.set(key, restored); }
      else source.retryAfter = Date.now() + 1000;
    } catch {
      releaseRaster(restored); source.retryAfter = Date.now() + 1000;
    } finally { source.pending = false; }
  };
  image.onerror = () => { source.pending = false; source.retryAfter = Date.now() + 1000; };
  image.src = source.url;
  } catch { source.pending = false; source.retryAfter = Date.now() + 1000; }
  return null;
}

/** Resting treasure with contact/cast shadows. No permanent floating loot. */
function drawIllustratedWorldItem(ctx, item, x, y, time = 0, options = {}) {
  if (!ctx || !item || ![x, y].every(Number.isFinite)) return false;
  options = options || {};
  const scene = iiScene(item), weapon = iiWeaponBases.has(scene.base);
  const guard = ['cowl', 'mail', 'cloak', 'shroud', 'mantle', 'harness'].includes(scene.base);
  const width = weapon ? 33 : guard ? 31 : 27, height = weapon ? 30 : guard ? 29 : 26;
  const uid = Number.isFinite(item.uid) ? Math.abs(item.uid) : 1;
  const angle = (weapon ? -.12 : guard ? .11 : -.09) + ((uid % 9) - 4) * .028;
  const scale = Number.isFinite(options.scale) ? Math.max(.25, Math.min(3, options.scale)) : 1;
  const age = Number.isFinite(options.age) ? Math.max(0, options.age) : 1;
  const settle = age < .32 ? Math.sin(Math.PI * age / .32) * 2.4 : 0;
  ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'low';
  ctx.fillStyle = 'rgba(2,2,7,.24)'; ctx.beginPath(); ctx.ellipse(2.5, 3, width * .44, height * .23, angle, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(2,2,7,.56)'; ctx.beginPath(); ctx.ellipse(0, 2, width * .28, height * .13, angle, 0, Math.PI * 2); ctx.fill();
  ctx.save(); ctx.translate(0, -settle); ctx.rotate(angle); ctx.scale(1, .88);
  iiPaint(ctx, item, -width / 2, -height / 2, width, height); ctx.restore();
  if (options.accent !== false && (item.rarity === 'named' || item.rarity === 'relic')) {
    const clock = Number.isFinite(time) ? time : 0;
    const glint = Math.max(0, Math.sin(clock * 2 + uid) - .92) / .08;
    if (glint > 0) {
      ctx.globalAlpha *= glint * .7; ctx.strokeStyle = rarityColor(item.rarity); ctx.lineWidth = .8;
      ctx.beginPath(); ctx.moveTo(3, -8 - settle); ctx.lineTo(3, -3 - settle); ctx.moveTo(.5, -5.5 - settle); ctx.lineTo(5.5, -5.5 - settle); ctx.stroke();
    }
  }
  ctx.restore(); return true;
}

/** The hand remains the grip anchor and combat supplies the physical length. */
function drawIllustratedHeldItem(ctx, item, x, y, angle, length = 25) {
  if (!ctx || !item || ![x, y, angle, length].every(Number.isFinite)) return false;
  const scene = iiScene(item), profile = iiProfiles[scene.base];
  if (!profile || !(item.slot === 'weapon' || iiWeaponBases.has(scene.base))) return false;
  const scale = Math.max(.035, Math.min(6, length / profile.span));
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle - profile.axis); ctx.scale(scale, scale);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'low';
  iiPaint(ctx, item, -profile.grip[0], -profile.grip[1], II_EDGE, II_EDGE, false);
  ctx.restore(); return true;
}

let iiSheetReady = false, iiSheetFailed = false, iiReadyPromise = null;
/** Load each compact sheet once, then retain independent 256px object crops. */
function preloadIllustratedLoot() {
  if (iiReadyPromise) return iiReadyPromise;
  if (typeof Image === 'undefined') return Promise.resolve(false);
  const sheets = [
    { src: ILLUSTRATED_LOOT_SHEET, columns: 3, rows: 2, cells: ILLUSTRATED_LOOT_CELLS },
    { src: ILLUSTRATED_BASE_SHEET, columns: 4, rows: 3, cells: ILLUSTRATED_BASE_CELLS },
  ];
  iiReadyPromise = Promise.all(sheets.map(sheet => new Promise(resolve => {
      const image = new Image(); image.decoding = 'async';
      image.onload = () => {
        try {
          const cellWidth = image.naturalWidth / sheet.columns, cellHeight = image.naturalHeight / sheet.rows;
          for (const [key, [col, row]] of Object.entries(sheet.cells)) {
            const canvas = iiCanvas(256, true), pen = canvas && canvas.getContext('2d');
            if (!pen) continue;
            pen.imageSmoothingEnabled = true; pen.imageSmoothingQuality = 'high';
            pen.drawImage(image, col * cellWidth, row * cellHeight, cellWidth, cellHeight, 0, 0, 256, 256);
            iiPainted.set(key, canvas);
            if (typeof canvas.toDataURL === 'function') {
              iiPaintedUrls.set(key, canvas.toDataURL('image/webp', .92));
              iiPaintedSources.set(key, { url: canvas.toDataURL('image/png'), pending: false, retryAfter: 0 });
            }
          }
          resolve(true);
        } catch { iiSheetFailed = true; resolve(false); }
      };
      image.onerror = () => { iiSheetFailed = true; resolve(false); };
      image.src = sheet.src;
    }))).then(results => {
    const expected = sheets.reduce((count, sheet) => count + Object.keys(sheet.cells).length, 0);
    iiSheetReady = results.every(Boolean) && iiPainted.size === expected;
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      // Both sheets have finished before UI refreshes, avoiding mixed art on the
      // first camp/reward visit. Partial failure still reveals successful crops.
      window.dispatchEvent(new Event('gloam:loot-art-ready'));
    }
    return iiSheetReady;
  });
  return iiReadyPromise;
}
function illustratedLootReady() { return iiSheetReady; }
function illustratedItemCacheStats() {
  return { urls: iiUrls.size, scenes: iiScenes.size, surfaces: iiSurfaces.size, painted: iiPainted.size, paintedUrls: iiPaintedUrls.size, ready: iiSheetReady, failed: iiSheetFailed };
}
if (typeof Image !== 'undefined') preloadIllustratedLoot();
