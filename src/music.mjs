// Gloamvault's original adaptive score. Generated plucked strings, bowed textures
// and restrained ambience use Web Audio buffers; no borrowed music or samples.
//
// The top half is pure data and maths, taken from the audio track's score.mjs (b876ee9) and
// testable in Node. The bottom half, SCORE_createMusic(), is a small player that feeds the game's
// existing master gain, so the game's volume, mute and first-tap activation rules are unchanged
// and its sound effects are untouched. It keeps its own hard cap on sounding notes and never
// plays catch-up after the page was suspended.
//
// build.mjs strips import/export and concatenates modules into one scope, so every top-level
// name is prefixed SCORE_ and there are no default exports and no imports.

// ------------------------------------------------------------------ small maths
function SCORE_clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function SCORE_lerp(a, b, t) { return a + (b - a) * t; }
function SCORE_smooth(e0, e1, x) {
  const t = SCORE_clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}
function SCORE_midiHz(m) { return 440 * 2 ** ((m - 69) / 12); }
// A scale degree (may be negative or above the octave) to a frequency.
function SCORE_degreeHz(root, scale, degree, octave = 0) {
  const n = scale.length;
  const o = Math.floor(degree / n);
  const i = ((degree % n) + n) % n;
  return SCORE_midiHz(root + scale[i] + 12 * (o + octave));
}
// Seeded random (mulberry32), so sparse events and offline renders can be repeated.
function SCORE_rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// "0 . . 3 ." -> [0, null, null, 3, null]. Patterns are written as text so they read as music.
function SCORE_pat(text) {
  return text.trim().split(/\s+/).map((c) => (c === '.' ? null : Number(c)));
}

// ------------------------------------------------------------------ the score, as data
const SCORE_STEPS = 16;          // sixteenth notes in a bar
const SCORE_BEAT = 4;            // steps in a beat

// The camp motif: [scale degree, length in steps]. Two bars of call, two bars of answer.
// It is the one warm melody in the game; the boss music plays it back bent out of shape.
const SCORE_CAMP_MOTIF = [
  [0, 6], [4, 2], [2, 4], [3, 4], [7, 6], [5, 2], [4, 8],
  [5, 6], [4, 2], [2, 4], [1, 4], [2, 6], [1, 2], [0, 8],
];

const SCORE_CAMP = {
  root: 50,                              // D3
  scale: [0, 2, 3, 5, 7, 9, 10],         // Dorian: warmth and relief beside the vault's dread
  bpm: 68,
  chords: [[0, 2, 4], [5, 7, 9], [3, 5, 7], [4, 7, 8]],
  loopBars: 8,                           // motif (4 bars), two bars of rest, an echo, a rest
};

// A floor theme. Add a floor by adding an entry; nothing else needs to change.
const SCORE_THEMES = {
  upper_vault: {
    name: 'Upper Vault',
    root: 38, scale: [0, 1, 3, 5, 7, 8, 10], bpm: 66, bossBpm: [92, 112],
    drone: { voices: [[0, 'sine', -4, 1], [0, 'triangle', 5, 0.35], [7, 'sine', 3, 0.45]], lp: 420, lfo: 0.07 },
    air: { f: 520, q: 0.6, g: 1, lfo: 0.11 },
    pulse: { a: SCORE_pat('9 . . . . . 5 . 9 . . . . . . .'), b: SCORE_pat('9 . . 4 . . 6 . 9 . 4 . . . 6 .') },
    dread: [8, 11],
    boss: {
      bass: SCORE_pat('0 . . 0 . . 1 . 0 . . 0 . 5 . 1'),
      bass2: SCORE_pat('0 . 0 1 . 0 . 5 0 . 0 1 . 6 5 1'),
      drum: 'k..t..k.k..t.s..', drum2: 'k.tk.tk.k.tks.sk',
      high: SCORE_pat('7 . 8 . 7 . 10 . 7 . 8 . 12 . 11 .'),
    },
    sparse: { rate: 0.34, set: ['knock', 'moan', 'scrape', 'breath', 'creak'] },
    wetSteps: false,
  },
  flooded_crypt: {
    name: 'Flooded Crypt',
    root: 35, scale: [0, 2, 3, 6, 7, 8, 11], bpm: 54, bossBpm: [84, 104],
    drone: { voices: [[0, 'sine', -6, 1], [12, 'sine', 7, 0.3], [6, 'triangle', -3, 0.22]], lp: 300, lfo: 0.05 },
    air: { f: 900, q: 1.4, g: 0.8, lfo: 0.23 },
    pulse: { a: SCORE_pat('9 . . . . . . . 6 . . 3 . . . .'), b: SCORE_pat('9 . . . 5 . . . 7 . . 4 . . 5 .') },
    dread: [10, 13],
    boss: {
      bass: SCORE_pat('0 . . . 3 . . 0 . . 2 . 0 . . .'),
      bass2: SCORE_pat('0 . 0 . 3 . 2 0 . 0 2 . 3 . 6 .'),
      drum: 'k.....t.k...s...', drum2: 'k..t.kt.k.t.s.tk',
      high: SCORE_pat('9 . . 10 . . 9 . 13 . . 10 . . 9 .'),
    },
    sparse: { rate: 0.42, set: ['drip', 'drip', 'moan', 'breath', 'chain', 'knock'] },
    wetSteps: true,
  },
  tallow_works: {
    name: 'Tallow Works',
    root: 41, scale: [0, 1, 3, 4, 6, 7, 9, 10], bpm: 76, bossBpm: [100, 120],
    drone: { voices: [[0, 'sawtooth', 0, 0.4], [0, 'sine', -7, 1], [6, 'sine', 4, 0.3]], lp: 240, lfo: 0.13 },
    air: { f: 1500, q: 2.2, g: 0.6, lfo: 0.4 },
    pulse: { a: SCORE_pat('9 . . . 4 . . . 9 . . . 4 . . .'), b: SCORE_pat('9 . 3 . 6 . 3 . 9 . 3 . 6 . 5 .') },
    dread: [9, 12],
    boss: {
      bass: SCORE_pat('0 . 0 . . 2 . . 0 . 0 . . 4 . .'),
      bass2: SCORE_pat('0 . 0 2 . 0 . 4 0 . 0 2 . 6 . 4'),
      drum: 'k.t.s.t.k.t.s.tt', drum2: 'k.tks.tkk.tksktt',
      high: SCORE_pat('8 . 9 . 11 . 9 . 8 . 9 . 14 . 12 .'),
    },
    sparse: { rate: 0.38, set: ['clank', 'hiss', 'scrape', 'creak', 'knock', 'chain'] },
    wetSteps: false,
  },
};
const SCORE_DEFAULT_THEME = 'upper_vault';

// Each layer: when a change may land ('bar' or 'beat'), and the flame level below which it is
// taken away. Layers are removed as the flame drops, so low flame is quieter, not louder.
const SCORE_LAYERS = {
  drone: { quant: 'bar', flameFloor: 0, level: 0.075 },
  air: { quant: 'bar', flameFloor: 0.5, level: 0.018 },
  exploreMotif: { quant: 'bar', flameFloor: 0.35, level: 0.32 },
  pulse: { quant: 'beat', flameFloor: 0.22, level: 0.42 },
  dread: { quant: 'bar', flameFloor: 0.55, level: 0.12 },
  bossLow: { quant: 'bar', flameFloor: 0, level: 0.52 },
  bossDrum: { quant: 'bar', flameFloor: 0.28, level: 0.42 },
  bossMotif: { quant: 'bar', flameFloor: 0.4, level: 0.14 },
  bossHigh: { quant: 'bar', flameFloor: 0.6, level: 0.07 },
  campPad: { quant: 'bar', flameFloor: 0, level: 0.09 },
  campBass: { quant: 'bar', flameFloor: 0, level: 0.14 },
  campMelody: { quant: 'bar', flameFloor: 0, level: 0.34 },
};

function SCORE_hunt(h) {
  if (h === true) return 0.6;
  if (typeof h !== 'number' || !(h > 0)) return 0;
  return SCORE_clamp(h, 0, 1);
}
function SCORE_normState(s = {}) {
  const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  return {
    mode: typeof s.mode === 'string' ? s.mode : 'title',
    flameFrac: SCORE_clamp(num(s.flameFrac, 1), 0, 1),
    hunted: SCORE_hunt(s.hunted),
    bossPhase: Math.max(0, Math.floor(num(s.bossPhase, 0))),
    inCamp: !!s.inCamp,
    dark: SCORE_clamp(num(s.dark, 0.5), 0, 1),
    theme: SCORE_THEMES[s.theme] ? s.theme : SCORE_DEFAULT_THEME,
  };
}
// Which piece of music the state calls for.
function SCORE_section(state) {
  const s = SCORE_normState(state);
  if (s.mode === 'silent') return 'silent';
  if (s.mode === 'dead') return 'dead';
  if (s.mode === 'cleared') return 'cleared';
  if (s.inCamp || s.mode === 'camp') return 'camp';
  if (s.mode === 'title') return 'title';
  if (s.bossPhase >= 2) return 'boss2';
  if (s.bossPhase === 1) return 'boss1';
  return s.hunted > 0 ? 'hunted' : 'explore';
}
function SCORE_sectionBpm(section, themeId) {
  const th = SCORE_THEMES[themeId] || SCORE_THEMES[SCORE_DEFAULT_THEME];
  if (section === 'camp' || section === 'cleared') return SCORE_CAMP.bpm;
  if (section === 'boss1') return th.bossBpm[0];
  if (section === 'boss2') return th.bossBpm[1];
  return th.bpm;
}
// The heart of the vertical score: state in, a gain per layer out (0 = layer absent).
function SCORE_layerTargets(state) {
  const s = SCORE_normState(state);
  const section = SCORE_section(s);
  const h = s.hunted;
  const L = {};
  let thins = false;
  switch (section) {
    case 'title': L.drone = 0.5; L.air = 0.5; break;
    case 'camp': L.campPad = 1; L.campBass = 1; L.campMelody = 1; break;
    case 'cleared': L.campPad = 0.7; L.campBass = 0.5; break;
    case 'dead': L.drone = 0.3; break;
    case 'explore': thins = true; L.drone = 0.55; L.air = 0.35 + 0.65 * s.dark; L.exploreMotif = 0.7; break;
    case 'hunted':
      thins = true;
      L.drone = 0.8; L.air = 0.6; L.exploreMotif = 0.55; L.pulse = 0.55 + 0.45 * h;
      if (h > 0.5) L.dread = (h - 0.5) * 2;
      break;
    case 'boss1': thins = true; L.drone = 0.95; L.bossLow = 1; L.bossDrum = 0.8; L.bossMotif = 0.7; break;
    case 'boss2': thins = true; L.drone = 1; L.dread = 0.6; L.bossLow = 1; L.bossDrum = 1; L.bossMotif = 1; L.bossHigh = 1; break;
    default: break;
  }
  let musicGain = 1;
  if (thins) {
    for (const k of Object.keys(L)) if (s.flameFrac < SCORE_LAYERS[k].flameFloor) L[k] = 0;
    musicGain = 0.28 + 0.72 * SCORE_smooth(0.08, 0.6, s.flameFrac);
  }
  return { section, layers: L, musicGain, bpm: SCORE_sectionBpm(section, s.theme), theme: s.theme };
}

// The first boundary of `unit` seconds, counted from `origin`, that is not before `now`.
function SCORE_nextBoundary(now, origin, unit) {
  if (!(unit > 0)) return now;
  const n = Math.ceil((now - origin) / unit - 1e-9);
  return origin + Math.max(0, n) * unit;
}
function SCORE_barSeconds(bpm) { return (60 / bpm) * (SCORE_STEPS / SCORE_BEAT); }

// A motif as timed events: [{ step, len, degree }], plus the total length in steps.
function SCORE_motifEvents(motif) {
  const events = [];
  let step = 0;
  for (const [degree, len] of motif) {
    if (degree !== null) events.push({ step, len, degree });
    step += len;
  }
  return { events, steps: step };
}
// The camp loop: the motif, a rest, then its opening an octave up like something half remembered.
function SCORE_campLoop() {
  const m = SCORE_motifEvents(SCORE_CAMP_MOTIF);
  const echo = SCORE_CAMP_MOTIF.slice(0, 4).map(([d, len]) => [d + 7, len]);
  const tail = SCORE_motifEvents([[null, m.steps + 2 * SCORE_STEPS], ...echo]);
  return { events: [...m.events, ...tail.events.map((e) => ({ ...e, soft: true }))], steps: SCORE_CAMP.loopBars * SCORE_STEPS };
}
// The camp motif as the boss plays it: the same degrees (so the ear knows it), read against the
// floor's dark scale, dropped low, shadowed a tritone away. Phase 1 is a slowed fragment;
// phase 2 is the whole thing.
function SCORE_distortMotif(motif, phase) {
  if (phase >= 2) {
    const m = SCORE_motifEvents(motif);
    return { events: m.events, steps: m.steps, octave: 1, shadow: 6, detune: 14 };
  }
  const slow = motif.slice(0, 4).map(([d, len]) => [d, len * 2]);
  const m = SCORE_motifEvents(slow);
  return { events: m.events, steps: Math.max(m.steps * 2, 4 * SCORE_STEPS), octave: 0, shadow: 6, detune: 9 };
}

// ------------------------------------------------------------------ the player
const SCORE_MUSIC_VOICES = 16;   // notes allowed to sound at once; further notes are skipped
const SCORE_MUSIC_LEVEL = 0.55;  // music sits under the sound effects on the shared master
const SCORE_REGION_THEME = { reliquary: 'upper_vault', ossuary: 'flooded_crypt', foundry: 'tallow_works' };
const SCORE_LOOKAHEAD = 0.3;            // seconds of notes kept scheduled ahead of the clock
function SCORE_normVolume(value) { return Number.isFinite(value) ? SCORE_clamp(value, 0, 1) : 1; }

const SCORE_SAMPLE_RATE = 16000;
const SCORE_SAMPLE_CACHE_BYTES = 4 * 1024 * 1024;

/** Original instrument samples, shared by playback and the offline score demo. */
function SCORE_instrumentSamples(kind, frequency, duration, sampleRate = SCORE_SAMPLE_RATE, seed = 19, target) {
  const rate = Number.isFinite(sampleRate) ? SCORE_clamp(Math.round(sampleRate), 8000, 24000) : SCORE_SAMPLE_RATE;
  const seconds = Number.isFinite(duration) ? SCORE_clamp(duration, .08, 9.5) : 1;
  const f = Number.isFinite(frequency) ? SCORE_clamp(frequency, 25, rate * .35) : 220;
  const length = Math.ceil(seconds * rate);
  const samples = target?.length === length ? target : new Float32Array(length);
  const random = SCORE_rng(seed);
  if (kind === 'pluck') {
    // A fractional-delay Karplus–Strong string. The half-sample correction
    // compensates the damping filter rather than quantizing notes to a delay.
    const delay = rate / f - .5, size = Math.ceil(delay) + 2;
    const string = new Float32Array(size);
    let stringMean = 0;
    for (let i = 0; i < size; i++) { string[i] = random() * 2 - 1; stringMean += string[i]; }
    for (let i = 0; i < size; i++) string[i] -= stringMean / size;
    const loss = Math.exp(-4.6 / (f * Math.min(3.6, seconds + .8)));
    let previous = 0, body = 0;
    for (let i = 0; i < length; i++) {
      const write = i % size, position = (write - delay + size) % size;
      const a = Math.floor(position), mix = position - a;
      const current = string[a] * (1 - mix) + string[(a + 1) % size] * mix;
      string[write] = (current + previous) * .5 * loss;
      previous = current;
      body += .22 * (current - body);
      samples[i] = (.65 * body + .35 * current) * Math.min(1, i / (rate * .004));
    }
  } else {
    // Quiet detuned partials with colored bow pressure, rather than an exposed
    // square/triangle lead. Recurrences avoid per-sample oscillator allocation.
    const partials = [[.9991,.46],[1.0013,.4],[2.002,.22],[2.997,.13],[4.013,.065]];
    const modes = partials.map(([ratio, gain]) => {
      const omega = 2 * Math.PI * f * ratio / rate, phase = random() * Math.PI * 2;
      return { a: Math.sin(phase - omega), b: Math.sin(phase), c: 2 * Math.cos(omega), gain };
    });
    let pressure = 0;
    const attack = Math.min(.65, seconds * .28), release = Math.min(1.6, seconds * .38);
    for (let i = 0; i < length; i++) {
      let value = 0;
      for (const mode of modes) { const next = mode.c * mode.b - mode.a; mode.a = mode.b; mode.b = next; value += next * mode.gain; }
      pressure += .018 * ((random() * 2 - 1) - pressure);
      const t = i / rate;
      const envelope = Math.min(1, t / attack) * Math.min(1, (seconds - t) / release);
      samples[i] = (value * (.77 + pressure * .3) + pressure * .11) * envelope;
    }
  }
  // Restrained early room reflections. Descending iteration reads the dry
  // sample, so repeated generation cannot grow into a feedback echo or hum.
  const reflections = [[Math.round(rate * .071),.13],[Math.round(rate * .131),.075],[Math.round(rate * .223),.04]];
  for (let i = length - 1; i >= 0; i--) {
    let value = samples[i];
    for (const [delay, gain] of reflections) if (i >= delay) value += samples[i - delay] * gain;
    samples[i] = value;
  }
  let peak = 0, previousInput = 0, previousOutput = 0;
  const dcPole = Math.exp(-2 * Math.PI * 10 / rate);
  for (let i = 0; i < length; i++) {
    const filtered = samples[i] - previousInput + dcPole * previousOutput;
    previousInput = samples[i]; previousOutput = filtered;
    samples[i] = filtered * Math.min(1, i / 64, (length - 1 - i) / 128);
    peak = Math.max(peak, Math.abs(samples[i]));
  }
  const normalization = peak > 0 ? .82 / peak : 1;
  for (let i = 0; i < length; i++) samples[i] *= normalization;
  samples[0] = samples[length - 1] = 0;
  return samples;
}

// A far-off bell phrase answers the lantern, then leaves room for footsteps and silence.
// Each region has a call and answer over eight bars. Leave breathing room, while
// keeping a recognizable phrase audible on a small speaker during exploration.
const SCORE_EXPLORE_MOTIFS = {
  upper_vault: [[0,0,6],[6,4,4],[14,2,5],[24,-1,7],[32,0,5],[38,2,4],[48,3,5],[58,1,7],[64,4,6],[70,2,4],[76,-2,8],[88,-1,5],[96,1,5],[104,0,7],[116,2,4],[122,0,5]],
  flooded_crypt: [[0,0,9],[12,3,7],[20,2,5],[28,1,8],[38,0,5],[46,-2,9],[56,-1,6],[64,4,7],[72,3,4],[76,2,8],[88,0,5],[96,-1,9],[106,1,6],[116,0,10]],
  tallow_works: [[0,0,5],[7,2,5],[18,4,6],[26,2,5],[32,1,7],[42,0,5],[48,2,5],[56,-1,5],[64,0,5],[72,3,6],[80,4,5],[86,3,4],[92,1,8],[104,-1,5],[112,0,9],[124,0,3]],
};

/** How many of `ends` (note end times) are still sounding at `now`; prunes the rest in place. */
function SCORE_sounding(ends, now) {
  let kept = 0;
  for (let i = 0; i < ends.length; i++) if (ends[i] > now) ends[kept++] = ends[i];
  ends.length = kept;
  return kept;
}

/** The notes one sixteenth-step asks for. Pure: the player turns these into bounded audio voices. */
function SCORE_stepNotes(section, themeId, layers, step, bar, stepSeconds) {
  const th = SCORE_THEMES[themeId] || SCORE_THEMES[SCORE_DEFAULT_THEME];
  const on = (name) => (layers[name] || 0) > 0.001;
  const out = [];
  const hz = (degree, octave) => SCORE_degreeHz(th.root, th.scale, degree, octave);
  if(on('exploreMotif')){
    const phrase=SCORE_EXPLORE_MOTIFS[themeId]||SCORE_EXPLORE_MOTIFS[SCORE_DEFAULT_THEME];
    const at=(bar*SCORE_STEPS+step)%(8*SCORE_STEPS);
    for(const [position,degree,length] of phrase)if(position===at)out.push({layer:'exploreMotif',kind:'pluck',f:hz(degree,2),dur:length*stepSeconds*.95,gain:.48,attack:.006,lp:2600});
  }
  if (on('pulse')) {
    const v = (bar % 2 ? th.pulse.b : th.pulse.a)[step];
    if (v !== null && v !== undefined) {
      out.push({ layer: 'pulse', kind: 'thump', f: hz(0, 0), dur: 0.22, gain: 0.5 * (v / 9) });
      // A restrained upper partial gives the pulse definition on phone speakers.
      out.push({ layer: 'pulse', kind: 'tone', wave: 'triangle', f: hz(0, 2), dur: 0.16, gain: 0.12 * (v / 9), lp: 1100 });
    }
  }
  if (on('dread') && step === 0 && bar % 2 === 0) {
    for (const degree of th.dread) out.push({ layer: 'dread', kind: 'bow', f: hz(degree, 0), dur: stepSeconds * SCORE_STEPS * 2, gain: 0.16, lp: 900, attack: 1.2 });
  }
  if (on('bossLow')) {
    const d = (section === 'boss2' ? th.boss.bass2 : th.boss.bass)[step];
    if (d !== null && d !== undefined) out.push({ layer: 'bossLow', kind: 'bow', f: hz(d, -1), dur: stepSeconds * 1.7, gain: 0.5, lp: 520 });
  }
  if (on('bossDrum')) {
    const c = (section === 'boss2' ? th.boss.drum2 : th.boss.drum)[step];
    if (c === 'k') out.push({ layer: 'bossDrum', kind: 'kick', f: 118, dur: 0.24, gain: 0.9 });
    else if (c === 's') out.push({ layer: 'bossDrum', kind: 'noise', f: 1700, q: 0.8, dur: 0.16, gain: 0.5 });
    else if (c === 't') out.push({ layer: 'bossDrum', kind: 'noise', f: 6200, q: 2.4, dur: 0.05, gain: 0.26 });
  }
  if (on('bossMotif')) {
    const m = SCORE_distortMotif(SCORE_CAMP_MOTIF, section === 'boss2' ? 2 : 1);
    const at = (bar * SCORE_STEPS + step) % m.steps;
    for (const e of m.events) if (e.step === at) {
      const f = hz(e.degree, m.octave), dur = Math.min(e.len, 8) * stepSeconds * 0.95;
      out.push({ layer: 'bossMotif', kind: 'bow', f, dur, gain: 0.3, lp: 1500, detune: -m.detune });
      out.push({ layer: 'bossMotif', kind: 'bow', f: f * 2 ** (m.shadow / 12), dur, gain: 0.14, lp: 1200, detune: m.detune });
    }
  }
  if (on('bossHigh')) {
    const d = th.boss.high[step];
    if (d !== null && d !== undefined) out.push({ layer: 'bossHigh', kind: 'pluck', f: hz(d, 2), dur: stepSeconds * 1.2, gain: 0.3 });
  }
  const camp = (degree, octave) => SCORE_degreeHz(SCORE_CAMP.root, SCORE_CAMP.scale, degree, octave);
  if (step === 0 && bar % 2 === 0 && (on('campPad') || on('campBass'))) {
    const chord = SCORE_CAMP.chords[Math.floor(bar / 2) % SCORE_CAMP.chords.length];
    const dur = stepSeconds * SCORE_STEPS * 2;
    if (on('campPad')) for (let string = 0; string < chord.length; string++) out.push({ layer: 'campPad', kind: 'pluck', f: camp(chord[string], 0), dur: dur * 1.04, gain: 0.4, lp: 2200, attack: .006, offset: string * .034 });
    if (on('campBass')) out.push({ layer: 'campBass', kind: 'bow', f: camp(chord[0], -1), dur, gain: 0.5, attack: 0.25 });
  }
  if (on('campMelody')) {
    const loop = SCORE_campLoop();
    const at = (bar * SCORE_STEPS + step) % loop.steps;
    for (const e of loop.events) if (e.step === at) out.push({ layer: 'campMelody', kind: 'pluck', f: camp(e.degree, 1), dur: e.len * stepSeconds * 1.1, gain: e.soft ? 0.26 : 0.5, attack: 0.006 });
  }
  return out;
}

/**
 * The player. `ctx` is an AudioContext or OfflineAudioContext; `destination` is the node to feed
 * (the game's master gain). Call setState() when the game state changes and update() every frame.
 */
function SCORE_createMusic(ctx, destination) {
  const out = ctx.createGain();
  out.gain.value = 0;
  out.connect(destination);
  const bus = {};
  for (const name of Object.keys(SCORE_LAYERS)) { bus[name] = ctx.createGain(); bus[name].gain.value = 0; bus[name].connect(out); }
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = noise.getChannelData(0), rnd = SCORE_rng(20261114);
  for (let i = 0; i < data.length; i++) data[i] = rnd() * 2 - 1;

  const M = {
    state: SCORE_normState({ mode: 'silent' }), targets: SCORE_layerTargets({ mode: 'silent' }),
    theme: null, drone: null, air: null, ends: [], refused: 0, played: 0,
    nextStep: -1, step: 0, bar: 0, enabled: true, volume: 1,
  };
  const samples = new Map();
  let sampleBytes = 0;
  function instrumentBuffer(n) {
    const seconds = Math.min(9.5, Math.max(.08, Math.round(n.dur * 100) / 100));
    const frequency = n.f * 2 ** ((n.detune || 0) / 1200);
    const key = `${n.kind}:${frequency.toFixed(2)}:${seconds}`;
    if (samples.has(key)) {
      const entry = samples.get(key); samples.delete(key); samples.set(key, entry); return entry.buffer;
    }
    const length = Math.ceil(seconds * SCORE_SAMPLE_RATE), bytes = length * 4;
    while (sampleBytes + bytes > SCORE_SAMPLE_CACHE_BYTES && samples.size) {
      const oldest = samples.keys().next().value, entry = samples.get(oldest);
      sampleBytes -= entry.bytes; samples.delete(oldest);
    }
    const buffer = ctx.createBuffer(1, length, SCORE_SAMPLE_RATE);
    SCORE_instrumentSamples(n.kind, frequency, seconds, SCORE_SAMPLE_RATE, Math.round(frequency * 101), buffer.getChannelData(0));
    samples.set(key, {buffer, bytes}); sampleBytes += bytes;
    return buffer;
  }

  function buildBed(themeId, t) {
    const th = SCORE_THEMES[themeId] || SCORE_THEMES[SCORE_DEFAULT_THEME];
    for (const old of [M.drone, M.air]) if (old) { old.gain.gain.setTargetAtTime(0, t, 0.4); for (const src of old.sources) src.stop(t + 3); }
    const dGain = ctx.createGain(), lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = th.drone.lp;
    dGain.gain.value = 0; dGain.gain.setTargetAtTime(1, t, 1.2);
    lp.connect(dGain).connect(bus.drone);
    const sources = [];
    for (const [semi, wave, cents, level] of th.drone.voices) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = wave; o.frequency.value = SCORE_midiHz(th.root + semi); o.detune.value = cents; g.gain.value = level * 0.5;
      o.connect(g).connect(lp); o.start(t); sources.push(o);
    }
    M.drone = { gain: dGain, sources };
    const src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), aGain = ctx.createGain();
    src.buffer = noise; src.loop = true;
    bp.type = 'bandpass'; bp.frequency.value = th.air.f; bp.Q.value = th.air.q;
    aGain.gain.value = 0; aGain.gain.setTargetAtTime(th.air.g, t, 1.5);
    src.connect(bp).connect(aGain).connect(bus.air); src.start(t);
    M.air = { gain: aGain, sources: [src] };
    M.theme = themeId;
  }

  function play(n, t) {
    if (SCORE_sounding(M.ends, t) >= SCORE_MUSIC_VOICES) { M.refused += 1; return; }
    const g = ctx.createGain(), end = t + n.dur;
    const attack = Math.min(n.attack || 0.012, n.dur * 0.5);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, n.gain), t + attack);
    if (n.kind === 'pad' || n.kind === 'bow') { g.gain.setValueAtTime(Math.max(0.0002, n.gain), Math.max(t + attack, end - n.dur * 0.35)); g.gain.exponentialRampToValueAtTime(0.0001, end); }
    else g.gain.exponentialRampToValueAtTime(0.0001, end);
    let head;
    if (n.kind === 'pluck' || n.kind === 'bow') {
      const source = ctx.createBufferSource();
      source.buffer = instrumentBuffer(n); head = source;
      source.start(t); source.stop(end + .05);
      if (n.lp) { const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = n.lp; source.connect(filter); head = filter; }
    } else if (n.kind === 'noise') {
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter();
      s.buffer = noise; f.type = 'bandpass'; f.frequency.value = n.f; f.Q.value = n.q || 1;
      s.connect(f); head = f; s.start(t, (M.played * 0.137) % 1.5); s.stop(end + 0.05);
    } else {
      const o = ctx.createOscillator();
      o.type = n.kind === 'thump' || n.kind === 'kick' ? 'sine' : (n.wave || 'sine');
      o.frequency.setValueAtTime(n.kind === 'kick' ? n.f : n.f, t);
      if (n.kind === 'kick') o.frequency.exponentialRampToValueAtTime(38, t + n.dur * 0.8);
      if (n.kind === 'thump') o.frequency.exponentialRampToValueAtTime(Math.max(28, n.f * 0.6), end);
      if (n.detune) o.detune.value = n.detune;
      head = o; o.start(t); o.stop(end + 0.05);
      if (n.bell) {
        const o2 = ctx.createOscillator(), g2 = ctx.createGain();
        o2.type = 'sine'; o2.frequency.value = n.f * 2; g2.gain.value = 0.18;
        o2.connect(g2).connect(g); o2.start(t); o2.stop(end + 0.05);
      }
      if (n.lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = n.lp; o.connect(f); head = f; }
    }
    head.connect(g).connect(bus[n.layer]);
    M.ends.push(end); M.played += 1;
  }

  const api = {
    /** Merge a state patch: { mode, flameFrac, hunted, bossPhase, inCamp, dark, theme }. */
    setState(patch) {
      const previous = M.targets;
      M.state = SCORE_normState({ ...M.state, ...patch });
      M.targets = SCORE_layerTargets(M.state);
      const t = ctx.currentTime;
      if (previous.section !== M.targets.section || previous.theme !== M.targets.theme) {
        M.step = 0; M.bar = 0; M.nextStep = t + 0.06;
      }
      const audible = M.enabled && M.volume > 0 && M.targets.section !== 'silent';
      out.gain.setTargetAtTime(audible ? SCORE_MUSIC_LEVEL * M.volume * M.targets.musicGain : 0, t, 0.5);
      for (const name of Object.keys(SCORE_LAYERS)) {
        const quick = SCORE_LAYERS[name].quant === 'beat';
        bus[name].gain.setTargetAtTime((M.targets.layers[name] || 0) * SCORE_LAYERS[name].level, t, quick ? 0.18 : 0.7);
      }
      if (audible && M.theme !== M.targets.theme) buildBed(M.targets.theme, t);
    },
    /** Keep notes scheduled up to `horizon` seconds on the context clock (default: a short lookahead). */
    update(horizon) {
      if (!M.enabled || M.volume <= 0 || M.targets.section === 'silent') { M.nextStep = -1; return; }
      const now = ctx.currentTime, until = horizon === undefined ? now + SCORE_LOOKAHEAD : horizon;
      // After a suspend or a long frame, start again from now: never replay the missed steps.
      if (M.nextStep < now - 0.05) M.nextStep = now + 0.06;
      let guard = 0;
      while (M.nextStep < until && guard++ < 4096) {
        const stepSeconds = 60 / M.targets.bpm / SCORE_BEAT;
        for (const n of SCORE_stepNotes(M.targets.section, M.targets.theme, M.targets.layers, M.step, M.bar, stepSeconds)) play(n, M.nextStep + (n.offset || 0));
        M.nextStep += stepSeconds;
        M.step += 1;
        if (M.step >= SCORE_STEPS) { M.step = 0; M.bar += 1; }
      }
    },
    /** Music on or off without touching the game's own mute. Off stops scheduling new notes. */
    setEnabled(on) { M.enabled = !!on; api.setState({}); },
    /** Independent music level. Zero also stops scheduling; effects keep their own master. */
    setVolume(value) { M.volume = SCORE_normVolume(value); api.setState({}); },
    section() { return M.targets.section; },
    stats() { return { section: M.targets.section, theme: M.theme, sounding: SCORE_sounding(M.ends, ctx.currentTime), refused: M.refused, played: M.played, bpm: M.targets.bpm, volume: M.volume, sampleBytes, sampleEntries: samples.size }; },
    output: out,
  };
  return api;
}

