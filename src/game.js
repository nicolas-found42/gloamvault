/* Gloamvault. Original dungeon crawler: your flame is your health and your light.
   Plain canvas and WebAudio, no engine. Art is drawn in code; sound is synthesised. */
(() => {
  'use strict';

  const TILE = 32;
  const PACK_LIMIT = PACK_MAX;

  const ENEMY = ENCOUNTER_ENEMIES;
  const OIL_RESTORE = 34;

  // ---------------------------------------------------------------- dom
  const $ = (id) => document.getElementById(id);
  const root = $('gv');
  const canvas = $('gv-canvas');
  const ctx = canvas.getContext('2d');
  const el = {
    hud: $('gv-hud'), flame: $('gv-flame'), flameText: $('gv-flame-text'), weapon: $('gv-weapon'),
    xp: $('gv-xp'), level: $('gv-level'), foes: $('gv-foes'), depth: $('gv-depth'),
    sound: $('gv-sound'), pause: $('gv-pause'), packBtn: $('gv-packbtn'), exitBtn: $('gv-exit'),
    banner: $('gv-banner'), attack: $('gv-attack'), dodge: $('gv-dodge'), stickHint: $('gv-stickhint'),
    screen: $('gv-screen'), screenBody: $('gv-screen-body'), spell: $('gv-spell'), portal: $('gv-portal'), mapBtn: $('gv-mapbtn'), guide: $('gv-guide'), gold: $('gv-gold'), journal: $('gv-journal'), bossHud: $('gv-boss-hud'), bossName: $('gv-boss-name'), bossPhase: $('gv-boss-phase'), bossFill: $('gv-boss-fill'), arrival: $('gv-arrival'),
  };
  const reducedMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  let touchUI = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);

  const store = (() => {
    try { const s = window.localStorage; s.setItem('gv.probe', '1'); s.removeItem('gv.probe'); return s; } catch (err) { return null; }
  })();

  // ---------------------------------------------------------------- audio
  const audioPrefs=(()=>{try{return JSON.parse(store?.getItem('gloamvault.audio.v1')||'{}')||{};}catch{return {};}})();
  const Snd = {
    ctx: null, master: null, noise: null, muted: audioPrefs.muted===true, musicLevel:SCORE_normVolume(audioPrefs.musicLevel??1), started: false,
    configureSession() {
      // iPad/iPhone standalone WebKit may otherwise use an ambient session:
      // its context can say "running" while the device routes no game audio.
      // Request media playback only from the existing gesture activation path.
      try {
        const session = window.navigator?.audioSession;
        if (session && session.type !== 'playback') session.type = 'playback';
      } catch {} // Optional API; unsupported routing must not block play.
    },
    primeOutput() {
      // WebKit's output route can need another source started in the gesture
      // after returning to an installed app, even when resume() is accepted.
      const ctx = this.ctx;
      if (!ctx || ctx.state === 'closed') return;
      try {
        const unlock = ctx.createBufferSource();
        unlock.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
        unlock.connect(ctx.destination);
        unlock.onended = () => { try { unlock.disconnect(); } catch {} };
        unlock.start();
      } catch (err) { this.audioError = String(err?.message || err); }
    },
    init() {
      this.configureSession();
      if (this.ctx && this.ctx.state !== 'closed') { this.ensureMusic(); this.resume(); return; }
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.probe = null; this.music = null; this.scoreAt = undefined; this.resumeAttempted = null; this.audioError = null;
        const created = this.ctx;
        this.ctx.addEventListener?.('statechange', () => {
          if (this.ctx !== created) return;
          if (created.state === 'running') {
            this.resumeAttempted = null; this.audioError = null;
            this.scoreAt = undefined; this.score(); this.confirmSound();
          }
          this.syncButton();
        });
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.8;
        this.master.connect(this.ctx.destination);
        const len = this.ctx.sampleRate;
        this.noise = this.ctx.createBuffer(1, len, len);
        const d = this.noise.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        this.ensureMusic();
        // WebKit can create a suspended context even inside the first tap. Resume
        // in that same gesture, rather than waiting for a second interaction.
        if (this.ctx.state === 'running') this.primeOutput();
        this.resume();
      } catch (err) { this.audioError = String(err?.message || err); this.releaseContext(); }
      this.syncButton();
    },
    ensureMusic() {
      if (this.music) { this.musicBlocked = false; return; }
      if (!this.ctx) return;
      try {
        this.music = SCORE_createMusic(this.ctx, this.master);
        this.music.setVolume(this.musicLevel); this.music.setEnabled(!this.muted);
        this.musicError = null; this.musicBlocked = false;
      } catch (err) {
        this.music = null; this.musicError = String(err?.message || err);
      }
      // A failed score remains retryable; do not disguise it with the old hum.
    },
    releaseContext() {
      const old = this.ctx;
      // Explicit retries must not leave a stale graph sounding or a late resume
      // callback operating on the replacement context.
      try { this.probe?.disconnect(); } catch {}
      this.probe = null;
      try { this.master?.disconnect(); } catch {}
      try { old?.close?.()?.catch?.(() => {}); } catch {}
      this.ctx = null; this.master = null; this.noise = null; this.music = null;
      this.resumeAttempted = null; this.scoreAt = undefined; this.resumeSerial = (this.resumeSerial || 0) + 1;
    },
    resume() {
      const ctx = this.ctx;
      if (!ctx) return;
      this.configureSession();
      if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
        this.resumeAttempted = ctx;
        const attempt = this.resumeSerial = (this.resumeSerial || 0) + 1;
        this.primeOutput();
        try { Promise.resolve(ctx.resume()).then(() => {
          if (this.ctx !== ctx || this.resumeSerial !== attempt) return;
          this.audioError = ctx.state === 'running' ? null : 'Audio did not resume';
          if (ctx.state === 'running') this.resumeAttempted = null;
          this.scoreAt=undefined;this.score();this.confirmSound();this.syncButton();
        }).catch(err => { if (this.ctx === ctx && this.resumeSerial === attempt && ctx.state !== 'running') { this.audioError=String(err?.message||err);this.syncButton(); } }); }
        catch (err) { this.audioError=String(err?.message||err);this.syncButton(); }
      } else if (ctx.state === 'running') { this.audioError=null;this.score();this.confirmSound();this.syncButton(); }
      else this.syncButton();
    },
    suspend() { if (this.ctx && (this.ctx.state === 'running' || this.ctx.state === 'interrupted')) this.ctx.suspend().catch(() => {}); },
    ready() { return this.ctx?.state === 'running' && !!this.music && !this.musicError && !this.audioError; },
    buttonLabel() { return this.muted ? 'Sound off' : this.ready() ? 'Sound on' : this.ctx ? 'Tap for sound' : 'Enable sound'; },
    syncButton() {
      const ready = this.ready();
      for (const button of [el.sound,el.screenBody?.querySelector?.('[data-menu-action="sound"]')]) {
        if (!button) continue;
        button.textContent = this.buttonLabel();
        button.setAttribute('aria-pressed', String(!this.muted && ready));
        button.title = this.muted ? 'Turn sound on' : ready ? 'Mute music and effects' : 'Tap to start or restore music and effects';
      }
    },
    toggle() {
      // A second explicit sound tap may recover a context which WebKit left
      // interrupted (including a resume promise that never settles). Ordinary
      // movement/touch gestures only resume; they never recreate audio.
      if (this.ctx && this.ctx.state !== 'running' && this.resumeAttempted === this.ctx) this.releaseContext();
      if (this.muted) { this.confirmPending=true; this.setMuted(false); this.init(); }
      else if (!this.ready()) { this.confirmPending=true; this.init(); }
      else this.setMuted(true);
      this.syncButton();
    },
    confirmSound() {
      if (!this.confirmPending || this.muted || !this.ready()) return;
      this.confirmPending=false;
      this.tone('sine',660,660,.12,.08);this.tone('sine',990,990,.18,.06,.08);
    },
    setMuted(m) { this.muted=m;if(m)this.confirmPending=false;if(this.master)this.master.gain.value=m?0:.8;if(this.music)this.music.setEnabled(!m);this.syncButton();this.savePreferences(); },
    setMusicLevel(value) { this.musicLevel=SCORE_normVolume(value);if(this.music)this.music.setVolume(this.musicLevel);this.savePreferences(); },
    savePreferences() { try{store?.setItem('gloamvault.audio.v1',JSON.stringify({muted:this.muted,musicLevel:this.musicLevel}));}catch{} },
    score() {
      if(!this.music||!this.ctx||this.ctx.state!=='running'||this.musicBlocked)return;
      try {
        const now=this.ctx.currentTime;
        if(now-(this.scoreAt===undefined?-1:this.scoreAt)>.2){this.scoreAt=now;this.music.setState(scoreState());}
        if(!this.muted)this.music.update();
        this.musicError=null;
      } catch (err) {
        this.musicError=String(err?.message||err);this.musicBlocked=true;this.syncButton();
      }
    },
    coin(amount) {const big=amount>=25;this.tone('triangle',2100,2100,.07,.1);this.tone('triangle',2800,2800,.12,.09,.05);if(big)this.tone('triangle',3500,3500,.2,.08,.11);},
    buy() {this.tone('triangle',2300,2300,.06,.09);this.tone('sine',660,660,.16,.13,.07);this.tone('sine',880,880,.24,.12,.16);},
    sell() {this.tone('sine',587,587,.14,.12);this.tone('sine',440,440,.22,.12,.09);this.tone('triangle',2500,2500,.1,.08,.2);},
    deny() {this.tone('square',160,150,.1,.07);this.tone('square',120,112,.16,.07,.1);},
    env(gain, peak, dur, t0) {
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(peak, t0 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    },
    tone(type, f0, f1, dur, peak, delay = 0) {
      if (!this.ctx) return;
      const t0 = this.ctx.currentTime + delay;
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f0, t0);
      o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
      this.env(g, peak, dur, t0);
      o.connect(g).connect(this.master);
      o.start(t0); o.stop(t0 + dur + 0.05);
    },
    hiss(f0, f1, dur, peak, q = 1.2, delay = 0) {
      if (!this.ctx) return;
      const t0 = this.ctx.currentTime + delay;
      const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
      s.buffer = this.noise;
      f.type = 'bandpass'; f.Q.value = q;
      f.frequency.setValueAtTime(f0, t0);
      f.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
      this.env(g, peak, dur, t0);
      s.connect(f).connect(g).connect(this.master);
      s.start(t0); s.stop(t0 + dur + 0.05);
    },
    // Each weapon has its own voice: a flick, a long rising sweep, a slow heave, a chain.
    swing(base) {
      if (base === 'knife') this.hiss(3000, 1100, 0.08, 0.3, 2.4);
      else if (base === 'glaive') { this.hiss(420, 2100, 0.24, 0.36, 1.5); this.tone('sine', 240, 460, 0.2, 0.05); }
      else if (base === 'maul') { this.hiss(320, 110, 0.3, 0.42, 0.8); this.tone('sine', 70, 110, 0.2, 0.12); }
      else for (let i = 0; i < 5; i++) this.tone('square', 1500 + (i % 2) * 520, 1200, 0.03, 0.07, i * 0.03);
    },
    hit(base) {
      if (base === 'knife') { this.tone('triangle', 460, 190, 0.07, 0.42); this.hiss(3200, 1300, 0.05, 0.3, 1.6); }
      else if (base === 'glaive') { this.tone('triangle', 230, 62, 0.16, 0.5); this.hiss(1500, 320, 0.13, 0.42, 0.8); }
      else if (base === 'maul') { this.tone('sine', 96, 30, 0.34, 0.8); this.hiss(340, 60, 0.26, 0.6, 0.5); this.tone('triangle', 180, 52, 0.12, 0.4); }
      else { this.tone('sine', 620, 240, 0.12, 0.3); this.hiss(1900, 500, 0.1, 0.3, 1); }
    },
    thud() { this.tone('sine', 84, 30, 0.26, 0.55); this.hiss(260, 60, 0.2, 0.4, 0.5); },
    crit() { this.tone('square', 320, 90, 0.2, 0.4); this.hiss(1800, 300, 0.12, 0.45, 0.9); },
    hurt() { this.tone('sawtooth', 190, 70, 0.24, 0.35); this.hiss(300, 90, 0.2, 0.4, 0.6); },
    growl() { this.tone('sawtooth', 82, 58, 0.42, 0.16); },
    chitter() { this.hiss(2400, 1400, 0.07, 0.18, 3); },
    // Each enemy dies in its own voice.
    kill(kind) {
      if (kind === 'husk') { this.hiss(700, 90, 0.42, 0.4, 0.5); this.tone('triangle', 150, 44, 0.32, 0.34); this.hiss(2400, 700, 0.06, 0.3, 2, 0.1); this.hiss(1900, 500, 0.06, 0.24, 2, 0.19); }
      else if (kind === 'skitter') { this.tone('square', 1900, 380, 0.2, 0.13); this.hiss(4200, 1500, 0.16, 0.26, 3); this.tone('square', 900, 240, 0.1, 0.07, 0.16); }
      else if (kind === 'wisp') { this.tone('sine', 420, 1500, 0.3, 0.22); this.tone('sine', 1800, 300, 0.36, 0.16, 0.26); this.hiss(5200, 1600, 0.3, 0.16, 1.4, 0.26); }
      else { this.tone('sawtooth', 96, 26, 1.7, 0.4); this.tone('sine', 62, 24, 2, 0.5); this.hiss(600, 50, 1.6, 0.4, 0.4); for (let i = 0; i < 6; i++) this.hiss(900, 200, 0.12, 0.2, 0.8, 0.5 + i * 0.2); }
    },
    // A drop announces what it is before you can read it.
    drop(rarity, delay = 0) {
      if (rarity === 'fine') { this.tone('sine', 660, 660, 0.4, 0.11, delay); }
      else if (rarity === 'rare') { this.tone('sine', 784, 784, 0.5, 0.13, delay); this.tone('sine', 1175, 1175, 0.6, 0.12, delay + 0.1); }
      else if (rarity === 'relic') { [523, 784, 1047, 1568].forEach((f, i) => this.tone('triangle', f, f, 0.9, 0.11, delay + i * 0.07)); this.hiss(6200, 3200, 0.7, 0.1, 2.4, delay + 0.1); }
      else if (rarity === 'named') { this.tone('sine', 98, 98, 2.2, 0.34, delay); this.tone('sine', 196, 194, 1.8, 0.14, delay); [392, 587, 784, 1175, 1568].forEach((f, i) => this.tone('sine', f, f, 1.3, 0.1, delay + 0.12 + i * 0.11)); this.hiss(7000, 2600, 1.2, 0.12, 2.4, delay + 0.2); }
      else { this.tone('triangle', 190, 140, 0.07, 0.1, delay); }
    },
    stair() { this.hiss(180, 90, 1.1, 0.4, 0.7, 0.5); this.tone('sawtooth', 48, 40, 1.1, 0.12, 0.5); this.tone('sine', 330, 660, 1.4, 0.07, 1.3); },
    chest() { this.tone('square', 90, 60, 0.12, 0.2); this.tone('sine', 660, 990, 0.5, 0.12, 0.08); },
    pickup(rarity) {
      const base = { worn: 330, fine: 392, rare: 440, relic: 523, named: 587 }[rarity] || 330;
      [1, 1.25, 1.5].forEach((m, i) => this.tone('sine', base * m, base * m, 0.45, 0.16, i * 0.07));
    },
    oil() { this.tone('sine', 300, 620, 0.3, 0.2); },
    torch() { this.hiss(600, 1700, 0.35, 0.3, 0.8); },
    level() { [262, 330, 392, 523].forEach((f, i) => this.tone('triangle', f, f, 0.8, 0.14, i * 0.1)); },
    snuff() { this.tone('sine', 150, 28, 0.9, 0.4); this.hiss(900, 60, 0.7, 0.35, 0.4); },
    cast() { this.tone('sine', 520, 180, 0.3, 0.22); },
    crack() { this.hiss(1200, 160, 0.3, 0.5, 0.5); this.tone('triangle', 120, 50, 0.2, 0.3); },
    death() { this.tone('sine', 220, 30, 1.4, 0.4); this.hiss(400, 60, 1.2, 0.3, 0.5); },
    win() { [220, 277, 330, 440, 554].forEach((f, i) => this.tone('sine', f, f, 1.8, 0.13, i * 0.13)); },
  };


  function scoreState() {
    const p=G.player,playing=G.mode==='play'&&p&&G.stats;
    let awake=0,boss=null;
    if(playing)for(const foe of G.foes){
      if(!foe.alive||foe.state==='idle'||Math.hypot(foe.x-p.x,foe.y-p.y)>450)continue;
      if(foe.kind==='warden')boss=foe;else awake+=1;
    }
    return {mode:G.mode,inCamp:G.mode==='camp',flameFrac:playing?clamp(p.flame/G.stats.maxFlame,0,1):1,hunted:Math.min(1,awake/4),bossPhase:boss?(boss.phase===2?2:1):0,dark:playing&&p.snuffed>0?1:.5,theme:SCORE_REGION_THEME[G.floor?.region?.id]||SCORE_DEFAULT_THEME};
  }

  // ---------------------------------------------------------------- state
  const G = {
    mode: 'title',          // title | camp | play | dead | cleared
    screen: 'title',        // which DOM screen is up, or null while playing
    paused: false,
    save: emptySave(),
    saveAvailable: !!store,
    stats: null,
    floor: null, edges: null, lightGrid: null,
    player: null, foes: [], shots: [], drops: [], props: [], parts: [], texts: [], corpses: [], rings: [],
    pack: [], run: null, vault: null, zones: [], hazards: [], arrivalTime:0, visitedRooms:new Set(), portalCast: 0, checkpointClock: 0, mapTile: -1, stashPage: 0, stashQuery: '', stashSort: 'upgrade', market:{tab:'buy',query:'',page:0}, relicState:emptyRelicState(), deathCommitted: false,
    inspectedSlot: 'weapon', viewDistance: loadViewDistance(store),
    time: 0, hitstop: 0, shake: 0, hurtFlash: 0, endTimer: 0,
    cam: { x: 0, y: 0 }, view: { w: 0, h: 0, scale: 1, dpr: 1 },
  };
  window.__gloam = G;

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const rand = (a, b) => a + Math.random() * (b - a);
  const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

  // ---------------------------------------------------------------- map helpers
  const tileAt = (c, r) => {
    const f = G.floor;
    if (!f || c < 0 || r < 0 || c >= f.w || r >= f.h) return T.WALL;
    return f.tiles[r * f.w + c];
  };
  const solidAt = (c, r) => { const t = tileAt(c, r); return t === T.WALL || t === T.ROCK || t === T.PILLAR || t === T.CRACK; };
  function hitsWall(x, y, rad) {
    const c0 = Math.floor((x - rad) / TILE), c1 = Math.floor((x + rad) / TILE);
    const r0 = Math.floor((y - rad) / TILE), r1 = Math.floor((y + rad) / TILE);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        if (!solidAt(c, r)) continue;
        const nx = Math.max(c * TILE, Math.min(x, (c + 1) * TILE));
        const ny = Math.max(r * TILE, Math.min(y, (r + 1) * TILE));
        if ((x - nx) ** 2 + (y - ny) ** 2 < rad * rad) return true;
      }
    }
    return false;
  }
  function moveCircle(e, dx, dy, rad) {
    let moved = 0;
    if (dx) { e.x += dx; if (hitsWall(e.x, e.y, rad)) e.x -= dx; else moved += Math.abs(dx); }
    if (dy) { e.y += dy; if (hitsWall(e.x, e.y, rad)) e.y -= dy; else moved += Math.abs(dy); }
    return moved;
  }
  function clearLine(x0, y0, x1, y1, grain = 10) {
    const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / grain);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (solidAt(Math.floor((x0 + (x1 - x0) * t) / TILE), Math.floor((y0 + (y1 - y0) * t) / TILE))) return false;
    }
    return true;
  }
  function freeSpotNear(x, y, rad = 10) {
    if (!hitsWall(x, y, rad)) return { x, y };
    for (let ring = 1; ring < 8; ring++) {
      for (let a = 0; a < 12; a++) {
        const ang = (a / 12) * Math.PI * 2;
        const nx = x + Math.cos(ang) * ring * TILE * 0.6, ny = y + Math.sin(ang) * ring * TILE * 0.6;
        if (!hitsWall(nx, ny, rad)) return { x: nx, y: ny };
      }
    }
    return { x, y };
  }

  // ---------------------------------------------------------------- finding the way
  // One flood out from the player's tile, redone only when the player changes tile or a wall falls.
  // Every hunter reads the same field, so twenty of them cost no more than one.
  const FLOW_LIMIT = 56;
  const walkable = (c, r) => !solidAt(c, r);
  const flow = { field: null, tx: -1, ty: -1, age: 9, dirty: true };
  function refreshFlow(dt) {
    const p = G.player, f = G.floor;
    if (!p || !f) return;
    flow.age += dt;
    const tx = Math.floor(p.x / TILE), ty = Math.floor(p.y / TILE);
    if (!flow.dirty && ((tx === flow.tx && ty === flow.ty) || flow.age < 0.12)) return;
    flow.field = flowField(walkable, f.w, f.h, tx, ty, FLOW_LIMIT, flow.field);
    flow.tx = tx; flow.ty = ty; flow.age = 0; flow.dirty = false;
  }
  // A sight line with a body's width, so nothing tries to squeeze its shoulder through a corner.
  function fatClear(x0, y0, x1, y1, rad) {
    const dx = x1 - x0, dy = y1 - y0, d = Math.hypot(dx, dy) || 1, ox = (-dy / d) * rad, oy = (dx / d) * rad;
    // Sampled finely: a coarse ray can step clean over the corner it was sent to find.
    return clearLine(x0, y0, x1, y1, 4) && clearLine(x0 + ox, y0 + oy, x1 + ox, y1 + oy, 4) && clearLine(x0 - ox, y0 - oy, x1 - ox, y1 - oy, 4);
  }
  // Which way a hunter walks: straight at you when the way is open, otherwise down the field,
  // aiming a few tiles ahead when it can see that far so it rounds a corner instead of stair-stepping.
  function chaseDir(f) {
    const p = G.player, fl = G.floor;
    const dx = p.x - f.x, dy = p.y - f.y, d = Math.hypot(dx, dy) || 0.001;
    if (!flow.field || fatClear(f.x, f.y, p.x, p.y, f.wr + 1)) return { x: dx / d, y: dy / d, direct: true, lost: false };
    let cx = Math.floor(f.x / TILE), cy = Math.floor(f.y / TILE), tx = 0, ty = 0, got = false;
    if (flow.field[cy * fl.w + cx] === FAR) return { x: dx / d, y: dy / d, direct: false, lost: true };
    for (let i = 0; i < 4; i++) {
      const n = stepToward(flow.field, walkable, fl.w, fl.h, cx, cy);
      if (!n) break;
      const wx = (n.x + 0.5) * TILE, wy = (n.y + 0.5) * TILE;
      if (i > 0 && !fatClear(f.x, f.y, wx, wy, f.wr + 1)) break;
      tx = wx; ty = wy; got = true; cx = n.x; cy = n.y;
    }
    if (!got) return { x: dx / d, y: dy / d, direct: false, lost: false };
    const ex = tx - f.x, ey = ty - f.y, e = Math.hypot(ex, ey) || 0.001;
    return { x: ex / e, y: ey / e, direct: false, lost: false };
  }
  // The same idea pointed the other way, for anything that needs a route to a spot (the test bot).
  const routes = new Map();
  function wayTo(x, y) {
    const p = G.player, fl = G.floor;
    const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE), k = ty * fl.w + tx;
    if (fatClear(p.x, p.y, x, y, 9)) return { x, y, direct: true };
    let field = routes.get(k);
    if (!field) { if (routes.size > 6) routes.clear(); field = flowField(walkable, fl.w, fl.h, tx, ty, 400); routes.set(k, field); }
    let cx = Math.floor(p.x / TILE), cy = Math.floor(p.y / TILE), out = null;
    for (let i = 0; i < 4; i++) {
      const n = stepToward(field, walkable, fl.w, fl.h, cx, cy);
      if (!n) break;
      const wx = (n.x + 0.5) * TILE, wy = (n.y + 0.5) * TILE;
      if (i > 0 && !fatClear(p.x, p.y, wx, wy, 9)) break;
      out = { x: wx, y: wy, direct: false }; cx = n.x; cy = n.y;
    }
    return out;
  }

  // ---------------------------------------------------------------- the map
  // You draw it yourself: a tile is on the map only while a lit torch can see it. Light a room and
  // it appears; let the Warden snuff it and it goes again. Two pixels a tile, redrawn a few times a second.
  const mapC = $('gv-map'), mapX = mapC.getContext('2d');
  const MAP_REACH = 6;
  let mapDirty = true, mapTick = 0;
  function revealMap() {
    const f = G.floor, seen = G.seen;
    if (f.camp) { seen.fill(1); return; }
    const radius = Math.ceil(playerLight() / TILE) + 1;
    const px = Math.floor(G.player.x / TILE), py = Math.floor(G.player.y / TILE);
    for (let y = py - radius; y <= py + radius; y++) for (let x = px - radius; x <= px + radius; x++) {
      if (x < 0 || y < 0 || x >= f.w || y >= f.h || solidAt(x,y)) continue;
      if (Math.hypot((x + 0.5) * TILE - G.player.x, (y + 0.5) * TILE - G.player.y) <= playerLight() + 12
          && clearLine(G.player.x, G.player.y, (x + 0.5) * TILE, (y + 0.5) * TILE, 5)) seen[y * f.w + x] = 1;
    }
    for (const t of f.torches) {
      if (!t.lit) continue;
      if(t.mapOnVisit&&!t.discovered){const cell=f.cells.find(c=>c.cell===t.cell);const here=cell&&cell.cx===Math.floor(G.player.x/(CELL_W*TILE))&&cell.cy===Math.floor(G.player.y/(CELL_H*TILE));if(!here&&Math.hypot(t.x-G.player.x,t.y-G.player.y)>playerLight()+24)continue;t.discovered=true;}
      const ox = t.x, oy = t.y + 12, tx = Math.floor(ox / TILE), ty = Math.floor(oy / TILE);
      for (let y = ty - MAP_REACH; y <= ty + MAP_REACH; y++) {
        for (let x = tx - MAP_REACH; x <= tx + MAP_REACH; x++) {
          if (x < 0 || y < 0 || x >= f.w || y >= f.h || solidAt(x, y)) continue;
          if ((x - tx) ** 2 + (y - ty) ** 2 > MAP_REACH * MAP_REACH + 1) continue;
          if (clearLine(ox, oy, (x + 0.5) * TILE, (y + 0.5) * TILE, 6)) seen[y * f.w + x] = 1;
        }
      }
    }
  }
  function drawMap() {
    const f = G.floor, seen = G.seen, p = G.player;
    // Checkpoints retain their own dimensions, including the earlier compact floors.
    if (mapC.width !== f.w * 2 || mapC.height !== f.h * 2) {
      mapC.width = f.w * 2; mapC.height = f.h * 2;
    }
    mapC.style.aspectRatio = f.w + ' / ' + f.h;
    mapX.clearRect(0, 0, mapC.width, mapC.height);
    const lit = (x, y) => x >= 0 && y >= 0 && x < f.w && y < f.h && seen[y * f.w + x] === 1;
    for (let y = 0; y < f.h; y++) {
      for (let x = 0; x < f.w; x++) {
        const t = f.tiles[y * f.w + x];
        if (seen[y * f.w + x] && t===T.FLOOR) { mapX.fillStyle = '#7a6753'; mapX.fillRect(x * 2, y * 2, 2, 2); continue; }
        if (t === T.FLOOR) continue;
        if (!(lit(x + 1, y) || lit(x - 1, y) || lit(x, y + 1) || lit(x, y - 1))) continue;
        mapX.fillStyle = t === T.CRACK ? '#ff9a3d' : '#2f2b38';
        mapX.fillRect(x * 2, y * 2, 2, 2);
      }
    }
    mapX.fillStyle = '#ffcf7a';
    for (const t of f.torches) if (t.lit&&(!t.mapOnVisit||t.discovered)) mapX.fillRect(Math.floor(t.x / TILE) * 2, Math.floor(t.y / TILE) * 2, 2, 2);
    if (f.exit && lit(Math.floor(f.exit.x / TILE), Math.floor(f.exit.y / TILE))) {
      mapX.fillStyle = G.run.bossDown ? '#fff3d6' : '#8f8aa0';
      mapX.fillRect(Math.floor(f.exit.x / TILE) * 2 - 1, Math.floor(f.exit.y / TILE) * 2 - 1, 4, 4);
    }
    const boss=G.foes.find(f=>f.kind==='warden'&&f.alive);
    if(boss&&lit(Math.floor(boss.x/TILE),Math.floor(boss.y/TILE))){mapX.fillStyle='#b59ae4';mapX.fillRect(Math.floor(boss.x/TILE)*2-1,Math.floor(boss.y/TILE)*2-1,4,4);}
    // You are always on it, even standing in the dark.
    const px = Math.floor(p.x / TILE) * 2, py = Math.floor(p.y / TILE) * 2;
    mapX.fillStyle = '#07060b'; mapX.fillRect(px - 2, py - 2, 6, 6);
    mapX.fillStyle = '#ffffff'; mapX.fillRect(px - 1, py - 1, 4, 4);
  }
  function updateMap(dt) {
    if (!G.floor || !G.seen) return;
    mapTick -= dt;
    const tile = Math.floor(G.player.y / TILE) * G.floor.w + Math.floor(G.player.x / TILE);
    if (tile !== G.mapTile) { G.mapTile = tile; mapDirty = true; }
    if (mapTick <= 0) mapDirty = true;
    if (!mapDirty && mapTick > 0) return;
    if (mapDirty) revealMap();
    drawMap();
    mapDirty = false; mapTick = 0.2;
  }

  // ---------------------------------------------------------------- light
  // How bright a world point is, used by enemies that care about light.
  function torchLightOrigin(torch) {
    // Wall sconces sit nine pixels inside their mounting tile. Trace light from
    // its walkable foot, so the sconce does not shadow its own room.
    const col=Math.floor(torch.x/TILE),row=Math.floor(torch.y/TILE),foot=Math.floor((torch.y+10)/TILE);
    return solidAt(col,row)&&!solidAt(col,foot)?{x:torch.x,y:torch.y+10}:{x:torch.x,y:torch.y};
  }
  function lightAt(x, y) {
    let v = 0;
    const p = G.player;
    if (p) {
      const r = playerLight();
      const d = Math.hypot(x - p.x, y - p.y);
      if (d < r && clearLine(p.x, p.y, x, y)) v = Math.max(v, 1 - d / r);
    }
    v = Math.max(v,gloamLightAt(x,y,gloamSanctuaryLights(G.floor,torchLightOrigin),clearLine));
    return v;
  }
  function playerLight() {
    const p = G.player;
    if (!p) return 100;
    const frac = clamp(p.flame / G.stats.maxFlame, 0, 1);
    const radius = G.stats.light * (0.42 + 0.58 * frac) * (p.snuffed > 0 ? 0.45 : 1);
    if (!Number.isFinite(radius)) return 0;
    // Living bearers retain their navigation light. Death extinguishes that
    // personal source over the existing 1.4-second fall, rather than keeping
    // the zero-flame visibility floor alive forever.
    if (G.mode === 'dead') return radius * clamp((Number.isFinite(G.endTimer) ? G.endTimer : 0) / 1.4, 0, 1);
    return p.flame > 0 ? radius : 0;
  }

  // ---------------------------------------------------------------- run setup
  function startDescent(depth = null, options = {}) {
    depth = Math.max(1, Math.min(3, +(depth ?? G.save.campaign?.act ?? 1) || 1));
    if (G.vault) { showScreen('replace', `<h1>An expedition is waiting</h1><p class="gv-line">Return to your existing portal to keep exploring. Finish that expedition before opening another.</p><div class="gv-actions"><button class="gv-go" id="gv-return">Return to the vault</button><button class="gv-mini" id="gv-camp-menu">Stay in camp</button></div>`); return; }
    if (!options.transition) { const entry=campaignEntry(G.save.campaign,{depth:arguments[0]??null});G.save.campaign=entry.state;depth=entry.depth;options.story=entry.story; }
    const seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0;
    const f = buildFloor(seed, { depth });
    clearSanctuaryCache(); clearSceneryCache();
    G.floor = f;
    G.hazards=[]; G.visitedRooms=new Set(); G.arrivalTime=0;
    G.view.scale=gameViewScale(G.view.w,G.view.h,{distance:G.viewDistance});
    G.edges = wallEdges(f, TILE);
    G.stats = deriveStats(G.save.equipped, G.save.char.picks);
    G.foes = []; G.shots = []; G.drops = []; G.parts = []; G.texts = []; G.pack = []; G.corpses = []; G.rings = []; G.zones = []; G.portalCast = 0; G.deathCommitted = false; G.clearCommitted=false;
    flow.dirty = true; routes.clear();
    G.seen = new Uint8Array(f.w * f.h); mapDirty = true;
    G.props = f.props.map((p) => ({ ...p, open: false, taken: false, t: 0 }));
    G.run = {
      seed, depth, story:options.story!==false,kills: 0, xp: 0, gold:0, bossDown: false, started: performance.now(), opened: 0, foundVault: false, exitOpen: 0,
      // The first room's lesson, as the player actually did it. Nothing reads this but the tests.
      lesson: { torch: false, husk: false, crack: false, cache: false },
    };
    G.hitstop = 0; G.shake = 0; G.hurtFlash = 0; G.endTimer = 0; G.relicState=emptyRelicState(); G.leechState=restoreLeech(null,G.time);
    const spot = freeSpotNear(f.entry.x, f.entry.y);
    G.player = {
      x: spot.x, y: spot.y, flame: options.flame === undefined ? G.stats.maxFlame : clamp(options.flame,1,G.stats.maxFlame), face: 0, step: 0,
      swingT: -1, swingAim: 0, swingHit: false, swingSide: 1, queued: false, queuedAim: 0,
      spellCd: 0, ward: null, inv: 0, kx: 0, ky: 0, dodgeT: -1, dodgeCd: 0, dodgeAim: 0, snuffed: 0, hitFlash: 0,
    };
    for (const spawn of f.spawns) { const foe = spawnFoe(spawn.kind, spawn.x, spawn.y); if(foe){foe.cell=spawn.cell;if(spawn.lesson)foe.lesson=true;if(spawn.variant)foe.variant=spawn.variant;if(spawn.name)foe.name=spawn.name;} }
    configureEliteEncounter(f,seed);
    // What glows behind the first room's cracked wall. Quiet: you have not earned its sound yet.
    if (f.lesson.cache) {
      const item = generateItem(makeRng(seed ^ 0x51ed), { slot: 'guard', rarity: 'fine', level: expeditionItemLevel({source:'discovery',depth:G.run.depth||1}) });
      G.drops.push({ item, x: f.lesson.cache.x, y: f.lesson.cache.y, t: 1, vy: 0, lesson: true });
    }
    G.save.tally.descents += 1;
    G.mode = 'play';
    if(!options.transition) persist();
    G.screen = null;
    G.paused = false;
    input.reset();
    hideScreen();
    syncHud();
    snapCamera();
    announceRoom(f.cells.find(c=>c.entry),true);
    focusPlay();
  }

  function spawnFoe(kind, x, y) {
    const d = ENEMY[kind];
    if (!d) return null;
    const spot = freeSpotNear(x, y, d.r);
    const depth = G.run?.depth || 1, hp = Math.round(d.hp * (1 + (depth - 1) * 0.55));
    const f = {
      kind, x: spot.x, y: spot.y, hx: spot.x, hy: spot.y, wx: spot.x, wy: spot.y,
      hp, maxHp: hp, damageMul: 1 + (depth - 1) * 0.22, r: d.r, face: rand(0, 6.28), state: 'idle', t: rand(0.4, 2.2),
      cd: 0, lock: 0, did: false, flash: 0, kx: 0, ky: 0, side: 0, sideT: 0, alive: true,
      wr: Math.min(d.r, 13),   // its width against walls: nothing is too broad for a doorway
      recoil: 0, hitAng: 0, lost: 0,
      hesitate: 0, seed: Math.random() * 10, burn: 0, burnT: 0, phase: 1, combo: 0, attackCount:0, variant:kind==='warden'?(['tallow','drowned','cinder'][depth-1]):null,
    };
    G.foes.push(f);
    return f;
  }

  // One later-room fight varies per seed; never interrupt the first lesson.
  // Configuration runs only on a new descent, not when restoring a checkpoint.
  function configureEliteEncounter(floor, seed) {
    if (!G.run || G.run.elitePack) return G.run?.elitePack || null;
    const rooms=(floor.cells||[]).filter(cell=>!cell.entry&&!cell.boss&&!cell.optional&&['flank','trial'].includes(cell.role)).map(cell=>({cell,bodies:G.foes.filter(foe=>foe.alive&&foe.cell===cell.cell)})).filter(room=>eliteEligible({roomId:room.cell.roomId,role:room.cell.role,kinds:room.bodies.map(foe=>foe.kind)}));
    if(!rooms.length)return null;
    const rng=makeRng((seed^0xe117e)>>>0),room=rng.pick(rooms);
    const pack=rollElitePack(rng,{depth:floor.depth||1,roomId:room.cell.roomId,role:room.cell.role,kinds:room.bodies.map(foe=>foe.kind)});
    if(!pack)return null;
    const leader=room.bodies[pack.leaderIndex],multipliers=eliteMultipliers(pack.modifier,{light:1});
    leader.elite=pack.modifier;leader.eliteSeen=false;
    leader.maxHp=Math.max(1,Math.round(leader.maxHp*multipliers.hp));leader.hp=leader.maxHp;
    leader.name=eliteVisual(leader.elite,{baseName:leader.kind[0].toUpperCase()+leader.kind.slice(1)}).nameplate;
    G.run.elitePack={...pack,cell:room.cell.cell};
    return G.run.elitePack;
  }

  // Recompute only bounded combat values from the light at the enemy's feet.
  // The stored depth damage multiplier and HP are never compounded per tick.
  function foeCombatStats(foe) {
    const base=ENEMY[foe.kind];
    return foe.elite ? eliteStats(base,foe.elite,{light:lightAt(foe.x,foe.y)}) : base;
  }


  function syncBossHud() {
    const boss=G.foes.find(f=>f.kind==='warden'&&f.alive);
    const active=G.mode==='play'&&!G.screen&&boss&&(boss.state!=='idle'||Math.hypot(boss.x-G.player.x,boss.y-G.player.y)<250);
    el.bossHud.hidden=!active;
    if(!active)return;
    const identity=bossIdentity(boss.variant);
    el.bossName.textContent=identity.name;
    el.bossPhase.textContent=boss.phase===2?identity.phase:identity.title;
    el.bossFill.style.width=clamp(boss.hp/boss.maxHp*100,0,100)+'%';
    el.bossHud.style.setProperty('--boss-color',identity.color);
  }
  function announceRoom(room,force=false) {
    if(!room)return;
    if(!force&&G.visitedRooms.has(room.cell))return;
    G.visitedRooms.add(room.cell);
    if(G.run)G.run.visitedRooms=Array.from(G.visitedRooms);
    el.arrival.querySelector('.gv-arrival-kicker').textContent=room.boss?'The keeper awaits':room.optional?'A light off the road':'Act '+(G.run?.depth||1)+' · '+(G.floor.name||'');
    el.arrival.querySelector('.gv-arrival-name').textContent=room.name;
    el.arrival.querySelector('.gv-arrival-desc').textContent=room.description||'Carry your light. Read the shadows.';
    G.arrivalTime=ARRIVAL_PRESENTATION_SECONDS;
    syncArrivalPresentation(0);
  }
  function updateRoomArrival() {
    if(!G.player||!G.floor||G.floor.camp)return;
    const p=G.player,room=G.floor.cells.find(c=>c.bounds&&p.x>c.bounds.x+18&&p.x<c.bounds.x+c.bounds.w-18&&p.y>c.bounds.y+18&&p.y<c.bounds.y+c.bounds.h-18);
    if(room)announceRoom(room);
  }
  // Presentation relevance shares the threat pass's existing range/LOS guards.
  // This never wakes an enemy, changes its attack, or reveals a hidden body.
  function arrivalCombatActive() {
    const p=G.player;
    if(G.mode!=='play'||!p||!G.floor||G.floor.camp)return false;
    if(p.swingT>=0||p.dodgeT>=0||G.hitstop>0||G.hurtFlash>0||G.portalCast>0)return true;
    if(G.foes.some(f=>f.alive&&f.state!=='idle'&&Math.hypot(f.x-p.x,f.y-p.y)<330&&clearLine(p.x,p.y,f.x,f.y,6)))return true;
    if(G.shots.some(s=>!s.dead&&s.from!=='player'&&Math.hypot(s.x-p.x,s.y-p.y)<200&&clearLine(p.x,p.y,s.x,s.y,6)))return true;
    return G.hazards.some(h=>!h.dead&&Math.hypot(h.x-p.x,h.y-p.y)<(h.r||0)+100&&clearLine(p.x,p.y,h.x,h.y,6));
  }
  function syncArrivalPresentation(dt=0) {
    const combat=G.arrivalTime>0&&arrivalCombatActive();
    if(combat)arrivalQuietUntil=G.time+.6;
    const state=stepArrivalPresentation(G.arrivalTime,dt,{
      combat:combat||G.time<arrivalQuietUntil,menu:!!G.screen,
      banner:bannerTimer>0,boss:!el.bossHud.hidden,paused:G.paused,
      playing:G.mode==='play'&&!!G.player&&!G.floor?.camp,
    });
    G.arrivalTime=state.remaining;
    if(el.arrival.hidden!==state.expired)el.arrival.hidden=state.expired;
    if(el.arrival.classList.contains('is-suppressed')!==state.suppressed)el.arrival.classList.toggle('is-suppressed',state.suppressed);
    const ariaHidden=String(state.ariaHidden);
    if(el.arrival.getAttribute('aria-hidden')!==ariaHidden)el.arrival.setAttribute('aria-hidden',ariaHidden);
    if(el.arrival.style.animationDelay!==state.animationDelay)el.arrival.style.animationDelay=state.animationDelay;
  }
  function openJournal(note='') {
    if(!['camp','play'].includes(G.mode))return;
    if(G.mode==='play')G.paused=true;
    input.reset();
    const journal=campaignJournal(G.save.campaign);
    showScreen('journal',`<div class="gv-journal"><p class="gv-eyebrow">The book of carried light · ${esc(journal.oath)}</p><h1>${esc(journal.title)}</h1><p class="gv-line">${esc(journal.objective)}</p>${note?`<p class="gv-note">${esc(note)}</p>`:''}
      <div class="gv-journal-chapters">${journal.chapters.map(ch=>`<article class="gv-journal-act is-${ch.status}"><img src="${regionArtworkDataUrl(ch.depth)}" alt="" width="120" height="96"><div><p class="gv-eyebrow">Act ${ch.depth} · ${esc(ch.status)}</p><h2>${esc(ch.region)}</h2><p class="gv-line">${esc(ch.status==='locked'?'Another keeper waits beyond this chapter.':ch.objective)}</p>${ch.revelation?`<p class="gv-line">${esc(ch.revelation)}</p>`:''}<p class="gv-line gv-dim">${ch.discoveries} / ${ch.discoveriesTotal} remembered discoveries</p>${ch.reward.eligible?`<button class="gv-mini" data-reward-depth="${ch.depth}">Choose the keeper’s relic</button>`:ch.reward.claimed?'<p class="gv-note">Relic safely claimed.</p>':''}</div></article>`).join('')}</div>
      <p class="gv-line gv-dim">${esc(campaignDialogue(G.save.campaign,'wickkeeper')[0])}</p>
      <div class="gv-actions"><button class="gv-go" id="gv-close">Back to ${G.mode==='camp'?'camp':'the vault'}</button>${G.save.char.pending&&G.mode==='camp'?`<button class="gv-mini" id="gv-levelup">Choose your level · ${G.save.char.pending}</button>`:''}${journal.completed?'<button class="gv-mini" id="gv-ending">Read the last page</button>':''}</div></div>`);
    el.screenBody.querySelector('#gv-close').focus({preventScroll:true});syncBossHud();
  }
  function relicPreviews(reward,depth) {
    return reward.choices.map(id=>{const spec=NAMED.find(n=>n.id===id);return {uid:'choice-'+depth+'-'+id,base:spec.base,slot:BASES[spec.base].slot,rarity:'named',named:id,name:spec.name,flavour:spec.flavour,mods:{...spec.mods},lines:spec.lines,level:1};});
  }
  function renderBossRelic(note='',preserve=false) {
    const reward=campaignReward(G.save.campaign,G.rewardDepth);
    if(!reward.eligible)return;
    const scroll=el.screen.scrollTop,bodyScroll=el.screenBody.scrollTop;
    showScreen('relic-choice',renderRelicOffering({choices:relicPreviews(reward,G.rewardDepth),selected:G.rewardSelected,equipped:G.save.equipped,picks:G.save.char.picks,note,depth:G.rewardDepth,title:reward.title}));
    if(preserve){el.screen.scrollTop=scroll;el.screenBody.scrollTop=bodyScroll;el.screenBody.querySelector(`[data-select-relic="${G.rewardSelected}"]`)?.focus({preventScroll:true});}
    else el.screenBody.querySelector('[data-select-relic]')?.focus({preventScroll:true});
  }
  function showBossRelic(depth=G.run?.depth||G.save.campaign?.act||1) {
    const reward=campaignReward(G.save.campaign,depth);
    if(!reward.eligible){openJournal(reward.claimed?'This keeper’s relic is already safe at camp.':'Break this keeper’s vigil to reveal its relic.');return;}
    G.rewardDepth=depth;G.rewardSelected=null;G.paused=G.mode==='play';input.reset();renderBossRelic();
  }
  function claimBossRelic(named,depth=G.rewardDepth) {
    if(!['camp','play'].includes(G.mode))return false;
    const result=claimCampaignReward(G.save.campaign,{depth,named});
    if(!result.ok)return false;
    const previous=G.save;
    const item=makeNamed(result.named);
    G.save={...G.save,campaign:result.state,stash:[...G.save.stash,item]};
    if(!checkpoint()){G.save=previous;G.rewardDepth=depth;G.rewardSelected=named;renderBossRelic('Storage is unavailable. Your relic is still unclaimed. Try again once this device can save.',true);return false;}
    Snd.pickup('named');
    showScreen('relic-claimed',`<div class="gv-relic-offering"><p class="gv-eyebrow">A light remembered</p><img data-item-art="${itemArtData(item)}" src="${illustratedItemDataUrl(item,256)}" width="144" height="144" alt=""><h1>${esc(item.name)}</h1><p class="gv-line">Safe in your camp stash. Equip it on your next visit.</p><p class="gv-note">${esc(relicPowerDescription(item)||'Carry its strengths into your next descent.')}</p><div class="gv-actions"><button class="gv-go" id="gv-close">${G.mode==='camp'?'Return to camp':'Keep exploring'}</button>${G.mode==='play'&&nearOpenExit()?'<button class="gv-mini" id="gv-next-path">Review the stair</button>':''}</div></div>`);
    el.screenBody.querySelector('#gv-close').focus({preventScroll:true});return true;
  }
  function continueJourney() {
    if(G.mode!=='play'||G.screen!=='exit'||!nearOpenExit())return false;
    const oldVault=captureVault(),oldSave=G.save;
    const decision=advanceCampaign(G.save.campaign,{depth:G.run.depth,bossDown:G.run.bossDown,confirmed:true,lootRemaining:G.drops.length});
    if(!decision.ok)return false;
    if(decision.kind==='ending'){showEnding();return true;}
    const flame=G.player.flame;
    G.save=addGold(bankPack(grantXp(G.save,G.run.xp),G.pack),G.run.gold||0);
    G.save.campaign=decision.state;
    G.save.tally.clears+=1;G.save.tally.best=Math.max(G.save.tally.best,G.run.depth);
    G.vault=null;
    startDescent(decision.nextDepth,{transition:true,flame});
    if(!checkpoint()){
      G.save=oldSave;restoreVault(oldVault);G.saveAvailable=false;
      G.paused=true;showScreen('transition-failed',`<h1>The stair holds</h1><p class="gv-line">Storage is unavailable. Your current floor, carried gear and gold have been kept here. Nothing was banked or advanced.</p><div class="gv-actions"><button class="gv-go" id="gv-close">Keep exploring</button></div>`);
      return false;
    }
    banner('Your treasures are banked. Carry the same flame into '+G.floor.name+'.',5);return true;
  }
  function showEnding() {
    if(!G.save.campaign?.completed)return;
    G.save.campaign=campaignEvent(G.save.campaign,'ending-seen');checkpoint();
    G.paused=G.mode==='play';input.reset();
    const ending=CAMPAIGN_ENDING;
    showScreen('ending',`<div class="gv-journal"><img src="${bossSealDataUrl(3)}" alt="" width="160" height="160"><p class="gv-eyebrow">The last keeper is silent</p><h1>${esc(ending.title)}</h1>${ending.paragraphs.map(paragraph=>`<p class="gv-line">${esc(paragraph)}</p>`).join('')}<p class="gv-line gv-dim">${esc(ending.replay)}</p><div class="gv-actions"><button class="gv-go" id="gv-close">Return to the light</button>${G.mode==='camp'?'<button class="gv-mini" id="gv-oath">Begin the Long Vigil</button>':''}</div></div>`);
    el.screenBody.querySelector('#gv-close').focus({preventScroll:true});
  }

  // ---------------------------------------------------------------- hud and banners
  let bannerTimer = 0, arrivalQuietUntil = 0;
  function banner(msg, secs) {
    el.banner.textContent = msg;
    el.banner.hidden = false;
    bannerTimer = secs;
  }
  function syncHud() {
    const p = G.player, s = G.stats;
    if (!p || !s) return;
    root.dataset.world=G.mode;
    el.flame.style.width = clamp((p.flame / s.maxFlame) * 100, 0, 100) + '%';
    el.flameText.textContent = Math.ceil(p.flame) + ' / ' + s.maxFlame;
    el.weapon.textContent = s.weaponName;
    el.weapon.style.color = rarityColor(s.rarity);
    el.level.textContent = 'Lv ' + G.save.char.level;
    el.gold.textContent='Gold '+goldOf(G.save)+(G.mode==='play'&&G.run?.gold?' · +'+G.run.gold+' carried':'');
    const need = xpForLevel(G.save.char.level);
    const xp = G.save.char.xp + (G.run ? G.run.xp : 0);
    el.xp.style.width = clamp((xp / need) * 100, 0, 100) + '%';
    const live = G.foes.filter((f) => f.alive);
    el.foes.textContent = G.mode==='camp' ? 'Safe haven' : live.length + ' left' + (live.some((f) => f.state !== 'idle') ? ' · hunting' : '');
    el.packBtn.textContent = G.mode === 'camp' ? 'Gear & stash' : 'Pack ' + G.pack.length + '/' + PACK_LIMIT;
    el.packBtn.setAttribute('aria-label', G.mode === 'camp' ? 'Open equipped gear and camp stash. I' : 'Open expedition pack and equipped gear. I');
    el.packBtn.classList.toggle('is-full', G.mode !== 'camp' && G.pack.length >= PACK_LIMIT);
    syncExitButton();
    syncBossHud();
    const spell = SPELLS[normaliseSpell(G.save.spell)];
    el.spell.textContent = p.spellCd > 0 ? Math.ceil(p.spellCd) + 's' : spell.short;
    el.spell.title=spell.name+' · Q';
    el.spell.setAttribute('aria-label', spell.name + (p.spellCd > 0 ? ', recovering' : ', ready. Q'));
    el.spell.style.setProperty('--spell-color', spell.color);
    el.spell.style.setProperty('--spell-progress', Math.min(1, (p.spellCd || 0) / spell.cooldown));
    el.spell.disabled = p.spellCd > 0;
    el.spell.classList.toggle('is-empowered',!!deriveRelicPowers(G.save.equipped).spellEcho && G.relicState.echoUntil>G.time);
    el.portal.textContent = G.mode === 'camp' ? (G.vault ? 'Return' : 'Camp') : G.portalCast > 0 ? 'Opening…' : touchUI ? 'Portal' : 'Portal · R';
    if (G.mode === 'camp') el.guide.textContent = nearestStation()?.name || 'The Last Hearth · sanctuary';
    else {
      const boss = G.foes.find(f => f.kind === 'warden' && f.alive);
      const room = G.floor.cells.find(c => c.cx === Math.floor(p.x / (CELL_W * TILE)) && c.cy === Math.floor(p.y / (CELL_H * TILE)));
      if (boss) {
        const target = wayTo(boss.x, boss.y), angle = Math.atan2(target.y - p.y, target.x - p.x);
        const bearings = ['east','southeast','south','southwest','west','northwest','north','northeast'];
        el.guide.textContent = (room?.name || G.floor.name || 'The vault') + ' · Keeper to the ' + bearings[(Math.round(angle / (Math.PI / 4)) + 8) % 8];
      } else el.guide.textContent = (G.floor.name || 'The vault') + ' · stair open';
    }
  }
  function captureVault() {
    if (!G.floor || G.floor.camp || !G.player || !G.run) return null;
    return JSON.parse(JSON.stringify({
      floor: { ...G.floor, tiles: Array.from(G.floor.tiles) }, seen: Array.from(G.seen),
      player: G.player, foes: G.foes, props: G.props, drops: G.drops, pack: G.pack,
      relic:clearRelicCharge(G.relicState), leech:restoreLeech(G.leechState,G.time), run: { ...G.run, elapsed: Math.max(0, performance.now() - G.run.started) }, time: G.time,
    }));
  }
  function checkpoint() {
    if (G.mode === 'title') return true;
    G.saveProtected = inspectSaveStorage(store).protected;
    const vault = G.mode === 'play' ? captureVault() : G.vault;
    // Entering camp from the title does not bank or rest a recovered vault.
    const expedition = vault ? { location: G.mode === 'play' || G.recoveryLocation === 'vault' ? 'vault' : 'camp', vault } : { ended: true };
    const ok = writeExpedition(store, { v: 1, save: G.save, expedition });
    if (ok) { writeSave(store, G.save); G.saveAvailable = true; G.storageWarned=false; }
    else {
      G.saveAvailable = false;
      if (!G.storageWarned) { G.storageWarned = true; banner(G.saveProtected ? 'An existing save could not be read safely. Its original data is preserved; new progress is not saved. Keep this page open.' : 'Storage is unavailable or full. Keep this page open; new progress is not saved.', 12); }
    }
    return ok;
  }
  function persist() { return checkpoint(); }

  function restoreVault(snapshot) {
    if (!snapshot || !snapshot.floor || !Array.isArray(snapshot.floor.tiles) || !snapshot.player || !snapshot.run) return false;
    const f = snapshot.floor;
    if (!Number.isInteger(f.w) || !Number.isInteger(f.h) || f.w < 1 || f.h < 1 || f.w * f.h !== f.tiles.length || f.tiles.length > 20000) return false;
    clearSanctuaryCache(); clearSceneryCache();
    G.floor = { ...f, tiles: Uint8Array.from(f.tiles) };
    G.hazards=[];G.visitedRooms=new Set(snapshot.run?.visitedRooms||[]);G.arrivalTime=0;
    G.view.scale=gameViewScale(G.view.w,G.view.h,{distance:G.viewDistance});
    G.seen = Uint8Array.from(snapshot.seen || new Array(f.tiles.length).fill(0));
    G.player = { ...snapshot.player, spellCd: snapshot.player.spellCd || 0, ward: null, swingT: -1, dodgeT: -1, inv: 0.8, queued: false };
    G.foes = snapshot.foes || []; G.props = snapshot.props || []; G.drops = snapshot.drops || []; G.pack = snapshot.pack || [];
    G.relicState=clearRelicCharge(snapshot.relic||emptyRelicState());
    G.run = { ...snapshot.run, gold:snapshot.run.gold||0, started: performance.now() - (snapshot.run.elapsed || 0) };
    G.time = snapshot.time || 0; G.leechState=restoreLeech(snapshot.leech,G.time); G.stats = deriveStats(G.save.equipped, G.save.char.picks);
    G.clearCommitted=false;
    G.edges = wallEdges(G.floor, TILE); G.parts = []; G.texts = []; G.shots = []; G.corpses = []; G.rings = []; G.zones = [];
    G.hitstop = G.shake = G.hurtFlash = G.endTimer = G.portalCast = 0;
    G.mode = 'play'; G.paused = false; G.screen = null; G.vault = null; G.deathCommitted = false; G.clearCommitted=false;
    flow.dirty = true; routes.clear(); mapDirty = true; G.mapTile = -1;
    input.reset(); hideScreen(); snapCamera(); syncHud(); focusPlay();
    return true;
  }
  function returnToVault() {
    const vault = G.vault;
    if (!vault) { walkCamp(); return; }
    const rested = G.mode === 'camp' && G.recoveryLocation !== 'vault';
    if (restoreVault(vault)) { if(rested && campaignRules(G.save.campaign).portalRestoresFlame !== false)G.player.flame = G.stats.maxFlame; G.recoveryLocation=null; checkpoint(); banner(rested?'Your expedition awaits. An undefeated Warden recovers when you retreat.':'Your expedition has been restored.', 5); }
  }
  function startPortal() {
    if (G.mode === 'camp') { if (G.vault) returnToVault(); else openCamp(); return; }
    if (G.mode !== 'play' || G.paused || G.screen || G.portalCast > 0) return;
    G.portalCast = 2.4; input.reset();
    banner('Hold your ground. Damage interrupts the portal. An undefeated Warden recovers when you leave.', 4);
    Snd.tone('triangle', 180, 540, 0.8, 0.12);
  }
  function completePortal() {
    if (G.mode !== 'play') return;
    const boss = G.foes.find(f => f.alive && f.kind === 'warden');
    if (boss) { boss.hp = boss.maxHp; boss.x = boss.hx; boss.y = boss.hy; boss.state = 'idle'; boss.phase = 1; boss.combo = 0; boss.cd = 1; boss.burn = 0; boss.burnT = 0; }
    G.save = addGold(bankPack(grantXp(G.save, G.run.xp), G.pack),G.run.gold||0); G.pack = []; G.run.xp = 0;G.run.gold=0;G.relicState=clearRelicCharge(G.relicState);
    G.player.ward = null; G.portalCast = 0;
    G.vault = captureVault();
    G.mode='camp'; G.recoveryLocation='camp';
    const saved=checkpoint();
    walkCamp();
    banner(saved?'Your pack is safely banked. The return portal keeps this expedition open.':'Your pack is banked in this open page, but storage is full or unavailable. Keep this page open; this visit has not been saved.', saved?6:12);
  }
  function nearestStation() {
    if (!G.floor?.camp || !G.player) return null;
    return G.floor.stations.filter(s => Math.hypot(s.x - G.player.x, s.y - G.player.y) < s.radius).sort((a,b) => Math.hypot(a.x-G.player.x,a.y-G.player.y)-Math.hypot(b.x-G.player.x,b.y-G.player.y))[0] || null;
  }
  function useCampStation(id) {
    const station = id || nearestStation()?.id;
    if (station === 'merchant') { openMarket(); return; }
    if (station === 'trainer') { showScreen('level', levelScreen()); return; }
    if (station === 'return' && G.vault) { returnToVault(); return; }
    if (station === 'stash') { openPack(); return; }
    if (station === 'descent') { if (G.vault) returnToVault(); else startDescent(); return; }
    if (station === 'return') { banner('No expedition is waiting. Use the descent stair to begin.', 5); return; }
  }
  function setupSanctuary() {
    G.relicState=emptyRelicState();
    G.hazards=[];G.arrivalTime=0;
    clearSceneryCache();
    G.floor = buildSanctuary(); G.edges = wallEdges(G.floor, TILE); G.run = null;
    G.stats = deriveStats(G.save.equipped, G.save.char.picks);
    G.player = { x:G.floor.entry.x, y:G.floor.entry.y, flame:G.stats.maxFlame, face:-Math.PI/2, step:0, swingT:-1, swingAim:0, swingSide:1, queued:false, inv:0, hitFlash:0, kx:0, ky:0, dodgeT:-1, dodgeCd:0, dodgeAim:0, snuffed:0, spellCd:0, ward:null };
    G.foes=[]; G.props=[]; G.drops=[]; G.pack=[]; G.parts=[]; G.texts=[]; G.shots=[]; G.corpses=[]; G.rings=[]; G.zones=[];
    G.portalCast=0; G.seen=new Uint8Array(G.floor.w*G.floor.h).fill(1); mapDirty=true; G.mapTile=-1; flow.dirty=true; routes.clear(); snapCamera();
  }
  function walkCamp() {
    if (!G.floor?.camp) setupSanctuary();
    G.view.scale=gameViewScale(G.view.w,G.view.h,{camp:true,distance:G.viewDistance});snapCamera();
    G.mode='camp'; G.paused=false; input.reset(); hideScreen(); syncHud(); focusPlay();
    if (Snd.ctx) Snd.resume(); else Snd.init();
  }
  function showMarket(note='', warning=false) {
    G.market.saleRarity=MARKET_SALE_FILTERS.includes(G.market.saleRarity)?G.market.saleRarity:'all';
    G.market.bulkQuote=bulkSaleQuote(G.save,G.market.saleRarity);
    showScreen('market',renderMarket(G.save,{...G.market,note,warning,itemCard}));
  }
  function openMarket() {
    if(G.mode!=='camp')return;
    const previous=G.save, stocked=stockShop(G.save,(G.vault?.run?.seed||Date.now())>>>0);
    G.save=stocked;
    if(!checkpoint()){G.save=previous;showMarket('Mara cannot save this ledger. Trading is paused until storage is available.',true);return;}
    showMarket();
  }
  function trade(action,uid,button=null) {
    if(G.mode!=='camp'||G.screen!=='market')return false;
    const screenTop=el.screen.scrollTop,bodyTop=el.screenBody.scrollTop;
    const openIds=new Set(Array.from(el.screenBody.querySelectorAll('[data-item-uid]')).filter(c=>c.querySelector('details[open]')).map(c=>c.dataset.itemUid));
    const bulk=action==='sell-rarity';
    const attribute=bulk?'data-bulk-sell':action==='buy'?'data-buy-uid':action==='sell'?'data-sell-uid':'data-buyback-uid';
    const buttons=Array.from(el.screenBody.querySelectorAll('['+attribute+']')),index=Math.max(0,buttons.indexOf(button));
    const old=G.save,result=bulk?sellRarity(old,uid,G.market.bulkQuote):action==='buy'?buy(old,uid):action==='sell'?sell(old,uid):action==='buyback'?buyBack(old,uid):null;
    let saved=false, note=TRADE_REASON[result?.reason]||'That trade is no longer available.';
    if(result?.ok){
      G.save=result.state;
      saved=checkpoint();
      if(!saved)G.save=old;
      note=saved?bulk?'Sold '+result.count+' '+RARITY[result.rarity].name+' '+(result.count===1?'piece':'pieces')+' · '+result.price+' gold.':(action==='sell'?'Sold ':action==='buyback'?'Bought back ':'Bought ')+result.item.name+' · '+result.price+' gold.':'Trade cancelled: storage is unavailable. Your gold and gear are unchanged.';
    }
    if(saved){if(action==='sell'||bulk)Snd.sell();else Snd.buy();}else Snd.deny();
    showMarket(note,!saved);
    for(const card of el.screenBody.querySelectorAll('[data-item-uid]'))if(openIds.has(card.dataset.itemUid))card.querySelector('details').open=true;
    const remaining=Array.from(el.screenBody.querySelectorAll('['+attribute+']'));
    (bulk?$('gv-market-bulk-rarity'):(remaining[Math.min(index,remaining.length-1)]||$('gv-market-heading'))).focus({preventScroll:true});
    el.screen.scrollTop=screenTop;el.screenBody.scrollTop=bodyTop;
    return saved;
  }
  function dropGold(x,y,amount) {
    amount=Math.max(0,Math.min(GOLD_MAX,Math.floor(Number.isFinite(amount)?amount:0)));
    if(!amount)return null;
    const spot=freeSpotNear(x,y,5),prop={kind:'gold',x:spot.x,y:spot.y,amount,t:0,taken:false};
    G.props.push(prop);return prop;
  }
  function nearestDiscovery() {
    if(G.mode!=='play'||!G.player)return null;
    return (G.floor.discoveries||[]).filter(d=>!d.claimed&&Math.hypot(d.x-G.player.x,d.y-G.player.y)<d.radius&&clearLine(G.player.x,G.player.y,d.x,d.y,4)).sort((a,b)=>Math.hypot(a.x-G.player.x,a.y-G.player.y)-Math.hypot(b.x-G.player.x,b.y-G.player.y))[0]||null;
  }
  function updateDiscoveries() {
    for(const d of G.floor.discoveries||[])if(!d.claimed&&!d.awakened&&discoveryReady(G.floor,d)){d.awakened=true;banner(d.readyText,5);burst(d.x,d.y,12,'#d8c28a',70,true);checkpoint();}
  }
  function awakenDiscoveryAt(x,y,origin=G.player) {
    for(const d of G.floor.discoveries||[])if(!d.claimed&&!d.awakened&&d.requirements?.spell==='ember'&&Math.hypot(d.x-x,d.y-y)<27&&clearLine(origin.x,origin.y,d.x,d.y,4)){d.awakened=true;banner(d.readyText,5);burst(d.x,d.y,14,'#e7ad65',85,true);checkpoint();}
  }
  function openDiscovery(id) {
    const d=nearestDiscovery();
    if(!d||id&&d.id!==id)return false;
    const ready=discoveryReady(G.floor,d);G.paused=true;input.reset();
    showScreen('discovery',`<img class="gv-discovery-seal" alt="" src="${spellSealDataUrl(d.requirements?.spell?'ember':'light')}"><p class="gv-eyebrow">A remembered light</p><h1>${esc(d.name)}</h1><p class="gv-line">${esc(ready?d.story:'The old seal is cold. Its story waits for a remembered light.')}</p><p class="gv-note">${esc(ready?d.readyText:d.hint)}</p><div class="gv-actions"><button class="gv-go" id="gv-close">Keep exploring</button><button class="gv-mini gv-discovery-claim" data-discovery-claim="${esc(d.id)}" ${ready?'':'disabled'}>${ready?'Claim the cache':'Sealed'}</button></div>`);
    el.screenBody.querySelector('#gv-close').focus({preventScroll:true});return true;
  }
  function claimDiscovery(id) {
    const d=nearestDiscovery();
    if(!d||d.id!==id||!discoveryReady(G.floor,d))return false;
    d.claimed=true;dropGold(d.x+12,d.y+12,d.reward.gold);
    dropItem(d.x-12,d.y+16,{rarity:d.reward.rarity,slot:d.reward.slot,level:expeditionItemLevel({source:'discovery',depth:G.run.depth||1})});
    if(G.save.campaign)G.save.campaign=recordCampaignDiscovery(G.save.campaign,{depth:G.run.depth,kind:d.kind,claimed:true});
    const saved=checkpoint();resumePlay();banner(saved?d.story:'Cache claimed for this visit. Storage is unavailable; keep this page open to preserve your progress.',6);return true;
  }

  function openMap() {
    if (!G.floor || G.screen) return;
    G.paused=true; input.reset(); revealMap(); drawMap();
    showScreen('map', `<p class="gv-eyebrow">Your remembered expedition</p><h1>${esc(G.floor.name || 'The Last Hearth')}</h1><div class="gv-map-screen"><img alt="Explored routes. White is your position; amber is lit torches; blue marks the Warden's chamber once discovered." src="${mapC.toDataURL()}"></div><p class="gv-line">White: you · amber: torches · pale gate: stair. Explored paths remain on your map when lights go out.</p><p class="gv-note">${esc(el.guide.textContent)}</p>${G.mode==='play'?`<p class="gv-line gv-dim">${G.foes.filter(foe=>foe.alive).length} foes remain in this vault.</p>`:''}<button class="gv-go" id="gv-close">Back to exploring</button>`);
  }

  function nearOpenExit() {
    return !!(G.run && G.run.bossDown && G.player && G.floor && G.floor.exit
      && Math.hypot(G.floor.exit.x - G.player.x, G.floor.exit.y - G.player.y) < 38);
  }
  function syncExitButton() {
    const active = (G.mode === 'play' || G.mode === 'camp') && !G.paused && !G.screen;
    const station = G.mode === 'camp' ? nearestStation() : null;
    const discovery = G.mode==='play'?nearestDiscovery():null;
    el.exitBtn.hidden = !active || (G.mode === 'camp' ? !station : !nearOpenExit()&&!discovery);
    el.exitBtn.textContent = G.mode === 'camp' ? (station?.name || 'Camp') + (touchUI ? '' : ' · E') : touchUI ? 'Climb out' : 'Climb out · E';
    if(discovery&&!nearOpenExit())el.exitBtn.textContent=(discoveryReady(G.floor,discovery)?'Open ':'Read ')+discovery.name+(touchUI?'':' · E');
    el.portal.hidden = !active || (G.mode==='camp'&&!G.vault);
    el.spell.hidden = !active || G.mode === 'camp';
    el.attack.textContent = G.mode === 'camp' ? 'Use' : 'Strike';
  }

  function askToLeave() {
    if (G.mode === 'camp') { useCampStation(); return; }
    if(G.mode==='play'&&!G.paused&&!G.screen&&nearestDiscovery()&&!nearOpenExit()){openDiscovery();return;}
    if (G.mode !== 'play' || G.paused || G.screen || !nearOpenExit()) return;
    G.paused = true;
    input.reset();
    const left = G.drops.filter((d) => !d.gone).length;
    const reward=campaignReward(G.save.campaign,G.run.depth),next=campaignDescent(G.save.campaign,{depth:G.run.depth,bossDown:true,confirmed:true});
    showScreen('exit', `<h1>Climb out?</h1>
      <p class="gv-line">Carry your ${G.pack.length} ${G.pack.length === 1 ? 'item' : 'items'} and ${G.run.gold||0} gold back to camp.</p>
      ${left ? `<p class="gv-note">${left} ${left === 1 ? 'item is' : 'items are'} still on the floor. Anything left behind will be lost.</p>` : ''}
      ${G.pack.length >= PACK_LIMIT ? '<p class="gv-line">Your pack is full. You can review it and make room before leaving.</p>' : ''}
      <div class="gv-actions"><button type="button" class="gv-go" id="gv-close">Keep exploring</button>
        <button type="button" class="gv-mini" id="gv-exit-pack">Review pack</button>
        <button type="button" class="gv-mini" id="gv-leave">Climb out</button>${reward.eligible?'<button type="button" class="gv-mini" id="gv-claim-boss-relic">Choose keeper’s relic</button>':''}${next.ok&&next.nextDepth?`<button type="button" class="gv-mini" id="gv-descend-deeper">Descend to ${esc(campaignAct(next.nextDepth).region)}</button>`:next.kind==='ending'?'<button class="gv-mini" id="gv-ending">The last page</button>':''}</div>`);
    el.screenBody.querySelector('#gv-close').focus({preventScroll:true});
  }

  // ---------------------------------------------------------------- screens (DOM)
  function hideScreen() {
    el.screen.hidden = true;
    G.screen = null;
    el.hud.hidden = G.mode !== 'play' && G.mode !== 'camp';
    el.attack.hidden = !(touchUI && (G.mode === 'play' || G.mode === 'camp'));
    el.dodge.hidden = !(touchUI && (G.mode === 'play' || G.mode === 'camp'));
    el.stickHint.hidden = !(touchUI && (G.mode === 'play' || G.mode === 'camp'));
    syncExitButton();
  }
  function showScreen(kind, html) {
    input.releaseAttack();
    G.screen = kind;
    el.screen.dataset.kind = kind;
    el.screenBody.innerHTML = html;
    el.screen.hidden = false;
    el.screen.scrollTop = 0; el.screenBody.scrollTop=0;
    el.hud.hidden = true;
    el.attack.hidden = true;
    el.dodge.hidden = true;
    el.stickHint.hidden = true;
    el.banner.hidden = true;
    el.bossHud.hidden=true;el.arrival.hidden=true;
    el.exitBtn.hidden = true; el.spell.hidden = true; el.portal.hidden = true;
  }
  const itemArtData = item => esc(JSON.stringify({base:item.base,named:item.named,slot:item.slot,rarity:item.rarity}));
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function itemCard(it, opts = {}) {
    if (!it) return `<div class="gv-item is-empty"><b>${esc(opts.emptyLabel || 'Empty')}</b></div>`;
    const lines = (it.lines || []).map((l) => `<li>${esc(l)}</li>`).join('') + (it.mods?.drink > 0 ? '<li>'+LEECH_HELP+'</li>' : '');
    const w = WEAPONS[it.base];
    const base = w ? `${w.dmg} damage, ${w.reach} reach, ${w.swing.toFixed(2)}s swing` : GUARDS[it.base] ? `${GUARDS[it.base].flame > 0 ? '+' : ''}${GUARDS[it.base].flame} flame` : it.slot === 'ring' ? 'Ring · utility jewelry' : it.slot === 'amulet' ? 'Amulet · utility jewelry' : 'charm';
    const guide = quickItemGuidance(it, G.save.equipped, {picks:G.save.char.picks});
    const delta = guide.kind === 'equipped' ? undefined : guide.delta;
    const power=Object.values(RELIC_POWERS).find(power=>power.itemId===it.named&&power.slot===it.slot);
    const saleValue=sellPrice(it,barterOf(G.save));
    const valueLine=opts.showSellValue===false?'':`<span class="gv-item-value" data-sell-value="${saleValue}" title="Gold Mara pays at camp. Discarding earns no gold.">Sell value: <strong>${saleValue.toLocaleString('en-US')} gold</strong></span>`;
    const comparison = delta === undefined ? '' : `<p class="gv-compare-label">If equipped, compared with ${esc(G.save.equipped[it.slot]?.name || 'an empty ' + it.slot + ' slot')}:</p>
      <dl class="gv-stat-compare">${compareItemStats(it, G.save.equipped, G.save.char.picks).map((row) => `<div class="gv-stat-row" data-stat="${esc(row.key)}">
        <dt>${esc(row.label)}</dt><dd><span class="gv-stat-values">${esc(row.beforeText)} → ${esc(row.afterText)}</span>
          <span class="gv-stat-change ${row.verdict}">${row.verdict === 'up' ? '▲ Better' : row.verdict === 'down' ? '▼ Worse' : row.verdict === 'different' ? 'Different' : '= Same'}${row.deltaText ? ' (' + esc(row.deltaText) + ')' : ''}</span></dd>
      </div>`).join('')}</dl>`;
    return `<div class="gv-item" data-item-uid="${esc(it.uid)}" data-rarity="${esc(it.rarity)}" style="--rc:${guide.rarityColor}">
      <div class="gv-item-heading"><img class="gv-item-icon" data-item-art="${itemArtData(it)}" src="${illustratedItemDataUrl(it, 128)}" width="48" height="48" alt="${esc(it.name)} icon">
        <div class="gv-item-title"><b>${esc(it.name)}</b>${renderItemGuidance(it,G.save.equipped,{picks:G.save.char.picks})}<span class="gv-core">${itemCoreStats(it).map((stat) => `<span>${esc(stat)}</span>`).join('')}</span>${valueLine}</div></div>
      ${opts.inspection ? '' : `<button type="button" class="gv-mini" data-inspect-item="${esc(it.uid)}" aria-label="Inspect ${esc(it.name)}">Inspect</button>`}${power?`<span class="gv-relic-power">✦ ${esc(power.name)}</span>`:''}
      <details class="gv-item-details"><summary>Details</summary>
        ${comparison}${power?`<p class="gv-relic-description">${esc(relicPowerDescription(it))}</p>`:''}
        <span class="gv-base">${esc(base)}</span>
        <ul>${lines}</ul>
        ${it.flavour ? `<em>${esc(it.flavour)}</em>` : ''}
      </details>
      ${opts.actions ? `<div class="gv-row">${opts.actions}</div>` : ''}
    </div>`;
  }

  function equipmentInspection() {
    const equipped = G.save.equipped;
    const slot = SLOTS.includes(G.inspectedSlot) && equipped[G.inspectedSlot] ? G.inspectedSlot : SLOTS.find(key => equipped[key]);
    G.inspectedSlot = slot || 'weapon';
    const item = slot && equipped[slot];
    return `<div id="gv-equipped-inspection" class="gv-equipped-inspection" data-review-slot="${esc(G.inspectedSlot)}" aria-live="polite">${item ? itemCard(item, { actions: G.mode === 'camp' ? `<button type="button" class="gv-mini" data-unequip="${slot}">Unequip</button>` : '' }) : '<p class="gv-empty">No gear equipped. Choose an item below to equip it.</p>'}</div>`;
  }

  function campScreen(note) {
    const c=G.save.char, stats=deriveStats(G.save.equipped,c.picks);
    let ranked=rankItemUpgrades(G.save.stash,G.save.equipped,c.picks);
    if (G.stashSort==='name') ranked.sort((a,b)=>a.item.name.localeCompare(b.item.name));
    if (G.stashSort==='rarity') ranked.sort((a,b)=>RARITY_ORDER.indexOf(b.item.rarity)-RARITY_ORDER.indexOf(a.item.rarity));
    const query=G.stashQuery.toLowerCase(); ranked=ranked.filter(r=>!query||(r.item.name+' '+r.item.slot+' '+r.item.lines.join(' ')).toLowerCase().includes(query));
    const pages=Math.max(1,Math.ceil(ranked.length/18)); G.stashPage=Math.min(Math.max(0,G.stashPage),pages-1);
    const stash=ranked.slice(G.stashPage*18,(G.stashPage+1)*18).map(({item:it,index:i,delta})=>itemCard(it,{delta:Math.sign(delta),actions:`<button class="gv-mini" data-equip="${i}">Equip</button><button class="gv-mini gv-danger" data-discard="${i}">Discard</button>`})).join('');
    const depth=Math.min(3,Math.max(1+G.save.tally.clears,...(G.save.campaign?.seals||[]).map(d=>d+1)));
    const nextDepth=campaignEntry(G.save.campaign).depth;
    const nextRegion=campaignAct(nextDepth).region;
    return `<div class="gv-camp-heading"><p class="gv-eyebrow">Sanctuary · The Last Hearth</p><h1>Camp</h1><p class="gv-line">The fire remembers every light you bring home.</p></div>
      ${note?`<p class="gv-note">${esc(note)}</p>`:''}<p class="gv-camp-summary">Level ${c.level} · ${stats.maxFlame} flame · ${goldOf(G.save)} gold · ${SPELLS[normaliseSpell(G.save.spell)].name}</p>
      <div class="gv-actions gv-camp-primary">${G.vault?'<button class="gv-go" id="gv-return">Return to vault</button>':`<button class="gv-go" id="gv-descend">Descend to ${esc(nextRegion)}</button>`}<button class="gv-mini" id="gv-walkcamp">Back to camp</button></div>
      <div class="gv-camp-utilities"><button class="gv-mini" id="gv-merchant">Mara’s wares</button><button class="gv-mini" id="gv-open-journal">Journey journal</button><button class="gv-mini" id="gv-levelup">${c.pending?'Choose your level · '+c.pending:'Skills & magic'}</button><a class="gv-mini" href="/development/painted-chapel/" target="_blank" rel="noopener" aria-label="Open The Broken Vigil chapel preview in a new tab">Explore the chapel · Preview</a><a class="gv-mini gv-dev-link" href="/development/workshop/" target="_blank" rel="noopener" aria-label="Open Gloamvault art and development in a new tab">Art &amp; making <span aria-hidden="true">↗</span></a></div>
      <details class="gv-expedition-choice"><summary>Choose another expedition</summary>${renderRegionCards({unlocked:depth,currentDepth:G.vault?.run?.depth||nextDepth,hasWaitingExpedition:!!G.vault})}</details>
      <div id="gv-gear" tabindex="-1">${renderEquipmentFigure(G.save.equipped)}</div>
      <p class="gv-line gv-dim">${esc(campaignDialogue(G.save.campaign,'mara')[0])}</p>${G.save.campaign?.completed?'<div class="gv-actions"><button class="gv-mini" id="gv-ending">The last page</button>'+(!G.vault?'<button class="gv-mini" id="gv-oath">Long Vigil · a harder journey</button>':'')+'</div>':''}\n
      <h2 id="gv-stash-heading" tabindex="-1">Stash <span class="gv-dim">${G.save.stash.length} items · no item limit</span></h2>
      <p class="gv-order">Best upgrades first · compared with your equipped slot</p>
      <details class="gv-comparison-help"><summary>How we compare</summary><p>General combat guidance: attack rate, survival, mobility and reach. Pickup has little weight. Powers and darkness bonuses are shown separately.</p></details>
      <div class="gv-stash-tools"><label>Find gear <input id="gv-stash-search" class="gv-stash-search" type="search" value="${esc(G.stashQuery)}" placeholder="Name, slot or effect" autocomplete="off"></label><label>Order <select id="gv-stash-sort"><option value="upgrade" ${G.stashSort==='upgrade'?'selected':''}>Best upgrades</option><option value="rarity" ${G.stashSort==='rarity'?'selected':''}>Rarity</option><option value="name" ${G.stashSort==='name'?'selected':''}>Name</option></select></label></div>
      <div class="gv-grid">${stash||'<p class="gv-empty">No matching gear. Every item you bank stays here.</p>'}</div>
      ${pages>1?`<div class="gv-stash-pages"><button class="gv-mini" data-page="${G.stashPage-1}" ${G.stashPage===0?'disabled':''}>Previous</button><span>${G.stashPage+1} / ${pages}</span><button class="gv-mini" data-page="${G.stashPage+1}" ${G.stashPage===pages-1?'disabled':''}>Next</button></div>`:''}
      <p class="gv-save">${G.saveProtected?'<b>Existing save preserved.</b> A saved record could not be read safely. New progress is not being saved; keep this page open. Erasing the save permanently removes the preserved data.':G.saveAvailable?'<b>Saved on this device.</b> Your character and expedition recover here.':'<b>Progress cannot be saved.</b> Keep this page open until storage is available.'}</p>
      <div class="gv-camp-links"><span>${G.save.tally.descents} descents · ${G.save.tally.clears} cleared · ${G.save.tally.deaths} deaths</span><a class="gv-mini" href="/development/" target="_blank" rel="noopener">Development record</a><button class="gv-mini gv-danger" id="gv-erase">Erase save</button></div>`;
  }
  function openCamp(note) {
    if (!G.floor?.camp) setupSanctuary();
    G.view.scale=gameViewScale(G.view.w,G.view.h,{camp:true,distance:G.viewDistance});snapCamera();
    G.mode='camp'; G.paused=false; input.reset(); showScreen('camp',campScreen(note));
  }

  function unequipItem(slot, button) {
    if (G.mode !== 'camp' || !SLOTS.includes(slot)) return false;
    refreshCampInventory(button, () => {
      const item = G.save.equipped[slot];
      if (item && G.save.stash.length < STASH_MAX) { G.save.stash.push(item); G.save.equipped[slot] = null; persist(); }
    });
    return true;
  }

  function refreshCampInventory(button, change) {
    const screenTop = el.screen.scrollTop, bodyTop = el.screenBody.scrollTop;
    const expeditionOpen = !!el.screenBody.querySelector?.('.gv-expedition-choice')?.open;
    const cards = Array.from(el.screenBody.querySelectorAll('[data-item-uid]'));
    const openItems = new Set(cards.filter(card => card.querySelector('details[open]')).map(card => card.dataset.itemUid));
    const action = ['discard', 'equip', 'unequip'].find(key => button.hasAttribute('data-' + key));
    const selector = 'button[data-' + action + ']';
    const buttons = Array.from(el.screenBody.querySelectorAll(selector));
    const index = buttons.indexOf(button);
    const neighbours = [...buttons.slice(index + 1), ...buttons.slice(0, index).reverse()]
      .map(next => next.closest('[data-item-uid]')?.dataset.itemUid);

    change();
    openCamp();

    // Restore expanded heights before scroll positions can be clamped by layout.
    const expeditionChoice = el.screenBody.querySelector?.('.gv-expedition-choice');
    if (expeditionChoice) expeditionChoice.open = expeditionOpen;
    for (const card of el.screenBody.querySelectorAll('[data-item-uid]')) {
      if (openItems.has(card.dataset.itemUid)) card.querySelector('details').open = true;
    }
    const remaining = Array.from(el.screenBody.querySelectorAll(selector));
    const next = neighbours.map(uid => remaining.find(candidate => candidate.closest('[data-item-uid]')?.dataset.itemUid === uid)).find(Boolean)
      || remaining[Math.min(Math.max(0, index), remaining.length - 1)]
      || $('gv-stash-heading');
    next.focus({ preventScroll: true });
    el.screen.scrollTop = screenTop;
    el.screenBody.scrollTop = bodyTop;
  }

  function refreshPackInventory(button, change) {
    const screenTop = el.screen.scrollTop, bodyTop = el.screenBody.scrollTop;
    const helpOpen = !!el.screenBody.querySelector('.gv-pack-help')?.open;
    const cards = Array.from(el.screenBody.querySelectorAll('[data-item-uid]'));
    const openItems = new Set(cards.filter(card => card.querySelector('details[open]')).map(card => card.dataset.itemUid));
    const action = button.hasAttribute('data-drop') ? 'drop' : 'wear';
    const selector = 'button[data-' + action + ']';
    const buttons = Array.from(el.screenBody.querySelectorAll(selector));
    const index = buttons.indexOf(button);
    const neighbours = [...buttons.slice(index + 1), ...buttons.slice(0, index).reverse()]
      .map(next => next.closest('[data-item-uid]')?.dataset.itemUid);
    const gridBefore=Array.from(el.screenBody.querySelectorAll('[data-review-pack]'));
    const actedUid=button.dataset?.inspectionUid;
    const gridIndex=gridBefore.findIndex(node=>node.dataset.reviewPack===actedUid);
    const gridNeighbours=[...gridBefore.slice(gridIndex+1),...gridBefore.slice(0,Math.max(0,gridIndex)).reverse()].map(node=>node.dataset.reviewPack);
    change();
    showScreen('pack', packScreen());
    const help = el.screenBody.querySelector('.gv-pack-help');
    if (help) help.open = helpOpen;
    for (const card of el.screenBody.querySelectorAll('[data-item-uid]')) {
      if (openItems.has(card.dataset.itemUid)) card.querySelector('details').open = true;
    }
    const remaining = Array.from(el.screenBody.querySelectorAll(selector));
    const gridAfter=Array.from(el.screenBody.querySelectorAll('[data-review-pack]'));
    const gridNext=gridNeighbours.map(uid=>gridAfter.find(node=>node.dataset.reviewPack===uid)).find(Boolean)||gridAfter[Math.min(Math.max(0,gridIndex),gridAfter.length-1)];
    const next = gridNext || neighbours.map(uid => remaining.find(candidate => candidate.closest('[data-item-uid]')?.dataset.itemUid === uid)).find(Boolean)
      || remaining[Math.min(Math.max(0, index), remaining.length - 1)]
      || $('gv-close');
    next.focus({ preventScroll: true });
    el.screen.scrollTop = screenTop;
    el.screenBody.scrollTop = bodyTop;
    checkpoint();
  }

  function levelScreen() {
    const picks=[{id:'flame',name:'Deeper wick',text:'+18 maximum flame'},{id:'dmg',name:'Hard hands',text:'+3 weapon damage'},{id:'light',name:'Clear eye',text:'+16 light radius'},{id:'move',name:'Light step',text:'+5% movement'}];
    return `<p class="gv-eyebrow">The Wickkeeper’s illuminated rites</p><h1>Skills & magic</h1><p class="gv-line">Carry one spell beside any weapon. Change your rite freely at camp.</p><div class="gv-skill-grid">${Object.values(SPELLS).map(spell=>`<article style="--spell-accent:${spell.id==='ward'?'#a4d1cd':spell.color}" class="gv-skill-card ${normaliseSpell(G.save.spell)===spell.id?'is-selected':''}">${renderSpellArtwork(spell.id)}<p class="gv-eyebrow">${spell.role}</p><h2>${spell.name}</h2><p class="gv-spell-description">${spell.description}</p><p class="gv-spell-meta">${spell.cooldown}s recovery · no flame cost</p><details class="gv-spell-tip"><summary>How to use</summary><p>${spell.lesson}</p></details><button class="gv-mini" data-spell="${spell.id}">${normaliseSpell(G.save.spell)===spell.id?'Equipped':'Equip spell'}</button></article>`).join('')}</div><h2>Level ${G.save.char.level} · ${G.save.char.pending} permanent choices waiting</h2><div class="gv-grid">${picks.map(p=>`<div class="gv-item gv-pick"><img class="gv-spell-art" alt="" src="${spellSealDataUrl(p.id,80)}"><b>${p.name}</b><span class="gv-base">${p.text}</span><button class="gv-mini" data-pick="${p.id}" ${G.save.char.pending?'':'disabled'}>Take</button></div>`).join('')}</div><button class="gv-go" id="gv-camp-menu">Back to camp</button>`;
  }

  function inspectInventoryItem(item) {
    if (!item) return false;
    const panel = el.screenBody.querySelector?.('#gv-equipped-inspection');
    if (panel) {
      const slot = SLOTS.find(key => G.save.equipped[key] && String(G.save.equipped[key].uid) === String(item.uid));
      if (slot && panel.dataset.reviewSlot !== slot) {
        G.inspectedSlot = slot;
        panel.outerHTML = equipmentInspection();
      }
    }
    const card=Array.from(el.screenBody.querySelectorAll('[data-item-uid]')).find(node=>node.dataset.itemUid===String(item.uid));
    if (!card) return false;
    const details=card.querySelector('details');
    if (details) details.open=true;
    card.querySelector('summary')?.focus({preventScroll:true});
    card.scrollIntoView?.({block:'nearest',behavior:reducedMotion?'auto':'smooth'});
    return true;
  }
  function packScreen() {
    return `<div class="gv-inventory-topbar"><div><h1>Pack <span class="gv-dim">${G.pack.length}/${PACK_LIMIT}</span></h1></div><button type="button" class="gv-go" id="gv-close">Back to the vault</button></div>
      <details class="gv-pack-help"><summary>Keeping your carried gear safe</summary><p class="gv-line gv-dim">Die and you lose your carried pack and unbanked gold. Town portal banks it safely and lets you return. Climb out at the stair finishes the expedition.</p></details>
      <div id="gv-gear" tabindex="-1">${renderEquipmentFigure(G.save.equipped)}</div>
      ${renderPackGrid(G.pack,{capacity:PACK_LIMIT,equipped:G.save.equipped,picks:G.save.char.picks})}`;
  }

  function endScreen(kind) {
    const mins = Math.floor((performance.now() - G.run.started) / 60000);
    const secs = Math.floor(((performance.now() - G.run.started) % 60000) / 1000);
    const time = `${mins}:${String(secs).padStart(2, '0')}`;
    if (kind === 'dead') {
      return `<h1>Your flame went out</h1>
        <p class="gv-line">${G.run.kills} killed in ${time}. The vault keeps the ${G.run.lostPack ?? G.pack.length} things and ${G.run.lostGold||0} unbanked gold you were carrying.</p>
        <p class="gv-line gv-dim">You keep your level, your level picks, what you were wearing and everything already in the stash.</p>
        <div class="gv-actions"><button type="button" class="gv-go" id="gv-tocamp">Back to camp</button></div>`;
    }
    return `<h1>You climbed out</h1>
      <p class="gv-line">${esc(bossIdentity(['tallow','drowned','cinder'][(G.run.depth||1)-1]).name)} is down. ${G.run.kills} killed in ${time}, ${G.run.bankedCount ?? G.pack.length} carried out.</p>
      <p class="gv-line gv-dim">Your carried treasures and ${G.run.bankedGold||0} gold have been banked at camp.${G.saveAvailable?'':' Storage is unavailable: keep this page open; this arrival is not saved.'}</p>
      <div class="gv-actions"><button type="button" class="gv-go" id="gv-tocamp">Back to camp</button></div>`;
  }

  function titleScreen() {
    const controls = touchUI
      ? 'Drag the left half of the screen to move. Strike and Dodge sit under your right thumb. Best held sideways.'
      : 'WASD or arrows to move. Space or click to strike. Shift or right-click to dodge. I for the pack, Q to cast, R for town portal, V for map, L for the journal, P to pause, M to mute.';
    return renderGloamTitle({resumeAvailable:!!G.vault,touch:touchUI,controls}) + (G.saveProtected ? '<p class="gv-note" role="status">An existing save could not be read safely. Its original data is preserved. New progress will not be saved; keep this page open.</p>' : '');
  }

  // Screen buttons are delegated, so re-rendering a screen never loses its handlers.
  el.screen.addEventListener('click', (ev) => {
    const t = ev.target.closest('button');
    if (!t) return;
    if (!['paused','view-preview'].includes(G.screen) || t.id === 'gv-close' && G.screen !== 'view-preview') wakeInputAudio();
    const d = t.dataset;
    if (G.screen === 'view-preview' && t.id === 'gv-close') { closeViewPreview(false); return; }
    if (G.screen === 'view-preview' && t.id === 'gv-use-view') { closeViewPreview(true); return; }
    if (d.menuAction) { menuAction(d.menuAction); return; }
    if (d.viewDistance) { setViewDistance(d.viewDistance); return; }
    if (d.reviewEquipped!==undefined) { gearInspection.show(t,true); return; }
    if (d.reviewPack!==undefined) { gearInspection.show(t,true); return; }
    if (t.id === 'gv-begin') { walkCamp(); return; }
    if (t.id === 'gv-descend') { startDescent(); return; }
    if(t.id==='gv-journal'){openJournal();return;}
    if(t.id==='gv-descend-deeper'){continueJourney();return;}
    if(t.id==='gv-claim-boss-relic'){showBossRelic();return;}
    if(d.rewardDepth){showBossRelic(+d.rewardDepth);return;}
    if(d.selectRelic){const reward=campaignReward(G.save.campaign,G.rewardDepth);if(reward.eligible&&reward.choices.includes(d.selectRelic)){G.rewardSelected=d.selectRelic;renderBossRelic('',true);}return;}
    if(t.id==='gv-claim-selected'){if(d.selectedRelic&&d.selectedRelic===G.rewardSelected)claimBossRelic(d.selectedRelic);return;}
    if(t.id==='gv-next-path'){if(G.mode==='play'&&nearOpenExit()){resumePlay();askToLeave();}return;}
    if(t.id==='gv-ending'){showEnding();return;}
    if(t.id==='gv-oath'&&G.mode==='camp'&&!G.vault&&G.save.campaign?.completed){const old=G.save;G.save={...G.save,campaign:startCampaign(G.save.campaign,{restart:true,oath:'long-vigil'})};if(!checkpoint()){G.save=old;openJournal('Storage is unavailable; the new vigil has not begun.');}else openCamp('Long Vigil: portals still bank treasure, but resting no longer restores flame.');return;}
    if (t.id === 'gv-walkcamp') { walkCamp(); return; }
    if (t.id === 'gv-camp-menu') { if(G.mode==='play')resumePlay();else walkCamp();return; }
    if (t.id === 'gv-return') { returnToVault(); return; }
    if (t.id === 'gv-resume') { const cp=loadExpedition(store).state; if(cp?.expedition.vault) { const fixed=repairItemIdentities(cp.save||G.save,cp.expedition.vault);G.save=fixed.save;reserveItemIdsAbove(fixed.maxId);if(cp.expedition.location==='camp'){G.vault=fixed.vault;walkCamp();}else restoreVault(fixed.vault); } return; }
    if (d.depth) { startDescent(+d.depth); return; }
    if (d.spell) { if(G.mode!=='camp')return;G.save.spell=normaliseSpell(d.spell); persist(); showScreen('level',levelScreen()); return; }
    if (d.page !== undefined) { G.stashPage=+d.page; openCamp(); return; }
    if(t.id==='gv-merchant'){openMarket();return;}
    if(t.id==='gv-open-journal'){openJournal();return;}
    if(d.marketTab){G.market.tab=d.marketTab;G.market.query='';G.market.page=0;showMarket();return;}
    if(d.marketPage!==undefined){G.market.page=+d.marketPage;showMarket();return;}
    if(d.bulkSell!==undefined){trade('sell-rarity',d.bulkSell,t);return;}
    if(d.buyUid!==undefined||d.sellUid!==undefined||d.buybackUid!==undefined){trade(d.buyUid!==undefined?'buy':d.sellUid!==undefined?'sell':'buyback',+(d.buyUid??d.sellUid??d.buybackUid),t);return;}
    if(d.discoveryClaim){claimDiscovery(d.discoveryClaim);return;}
    if (t.id === 'gv-levelup') { if(G.mode!=='camp')return;showScreen('level', levelScreen()); return; }
    if (t.id === 'gv-close') { if(G.mode==='camp')walkCamp();else resumePlay(); return; }
    if (t.id === 'gv-exit-pack') { resumePlay(); openPack(); return; }
    if (t.id === 'gv-leave') {
      if (G.screen !== 'exit' || !nearOpenExit()) return;
      G.mode = 'cleared'; commitClear(); G.endTimer = 0;
      finishRun(); return;
    }
    if (t.id === 'gv-tocamp') { finishRun(); return; }
    if (t.id === 'gv-erase') { showScreen('erase', `<h1>Erase save</h1>
        <p class="gv-line">This removes your level, your stash and everything you are carrying, from this browser. It cannot be undone.</p>
        <div class="gv-actions"><button type="button" class="gv-go gv-danger" id="gv-erase-yes">Erase it</button><button type="button" class="gv-mini" id="gv-erase-no">Keep my save</button></div>`); return; }
    if (t.id === 'gv-erase-yes') {
      if (!store) { G.saveAvailable=false;openCamp('The save could not be erased because storage is unavailable. Your current character remains open.');return; }
      const campErased = eraseSave(store), expeditionErased = eraseExpedition(store);
      if (!campErased || !expeditionErased) { G.saveAvailable=false;G.saveProtected=inspectSaveStorage(store).protected;openCamp('The save could not be fully erased. Your current character remains open; storage may be blocked.');return; }
      G.vault=null;G.recoveryLocation=null;G.save=emptySave();G.saveProtected=false;G.storageWarned=false;
      openCamp('Save erased. A new character starts here.');return;
    }
    if (t.id === 'gv-erase-no') { openCamp(); return; }
    if (d.pick) {
      if (G.save.char.pending <= 0 || !['flame','dmg','light','move'].includes(d.pick)) return;
      G.save.char.picks[d.pick] = (G.save.char.picks[d.pick] || 0) + 1;
      G.save.char.pending = Math.max(0, G.save.char.pending - 1);
      persist();
      Snd.level();
      if (G.save.char.pending > 0) showScreen('level', levelScreen());
      else if (G.mode === 'play') resumePlay();
      else openCamp('Taken.');
      return;
    }
    if (d.equip !== undefined) { refreshCampInventory(t, () => equip(G.save.stash.splice(+d.equip, 1)[0], 'stash')); return; }
    if (d.discard !== undefined) { refreshCampInventory(t, () => { G.save.stash.splice(+d.discard, 1); persist(); }); return; }
    if (d.unequip) { unequipItem(d.unequip,t); return; }
    if (d.wear !== undefined) { refreshPackInventory(t, () => equip(G.pack.splice(+d.wear, 1)[0], 'pack')); return; }
    if (d.drop !== undefined) {
      refreshPackInventory(t, () => {
        const it = G.pack.splice(+d.drop, 1)[0];
        if (it && G.player) G.drops.push({ item: it, x: G.player.x, y: G.player.y, t: 0, vy: -20,
          leaveBeforePickup: true, dropOrigin: { x: G.player.x, y: G.player.y } });
      }); return;
    }
  });

  function equip(it, from) {
    if (!it) return;
    const old = G.save.equipped[it.slot];
    G.save.equipped[it.slot] = it;
    if (old) {
      if (from === 'pack' && G.pack.length < PACK_LIMIT) G.pack.push(old);
      else if (G.save.stash.length < STASH_MAX) G.save.stash.push(old);
    }
    const before = G.stats;
    G.relicState=clearRelicCharge(G.relicState);
    G.stats = deriveStats(G.save.equipped, G.save.char.picks);
    if (G.player && before) {
      // Equipment changes capacity, not how healthy the bearer is. Preserve the
      // fraction so repeatedly swapping a larger coat cannot refill the flame.
      const nextMax = Number.isFinite(G.stats.maxFlame) && G.stats.maxFlame > 0 ? G.stats.maxFlame : 1;
      const previousMax = Number.isFinite(before.maxFlame) && before.maxFlame > 0 ? before.maxFlame : nextMax;
      const flame = Number.isFinite(G.player.flame) ? G.player.flame : 0;
      const fraction = Math.max(0, Math.min(1, flame / previousMax));
      G.player.flame = fraction * nextMax;
    }
    persist();
    syncHud();
  }

  // ---------------------------------------------------------------- pause and flow
  function pauseScreen() {
    const camp = G.mode === 'camp';
    const remaining = G.foes.filter(foe => foe.alive).length;
    const portalReady = camp ? !!G.vault : !(G.portalCast > 0);
    return `<div class="gv-inventory-topbar"><div><h1>Menu</h1></div><button type="button" class="gv-go" id="gv-close">${camp?'Back to camp':'Back to the vault'}</button></div>
      <p class="gv-line">The vault holds its breath. Nothing moves until you go back.</p>
      <p class="gv-line gv-dim">${G.saveProtected?'An existing save could not be read safely. Its original data is preserved; new progress is not saved. Keep this page open.':G.saveAvailable?'Your progress is saved on this device.':'Storage is unavailable or full. Keep this page open; your latest progress has not been saved.'}</p>
      <div class="gv-menu-status"><p>${esc(G.floor?.name || 'The Last Hearth')} · Level ${G.save.char.level}</p><p>Experience ${G.save.char.xp + (G.run?.xp || 0)} / ${xpForLevel(G.save.char.level)}${!camp && G.run?.xp?' · includes '+G.run.xp+' carried':''}</p><p>${esc(G.stats?.weaponName || 'No weapon')} · Gold ${goldOf(G.save)}${!camp && G.run?.gold?' · '+G.run.gold+' carried':''}</p><p>${camp?'Safe haven':remaining+' foes remain in this vault.'}</p>${!camp?`<p>${esc(el.guide.textContent)}</p>`:''}</div>
      <div class="gv-menu-actions"><button type="button" class="gv-mini" data-menu-action="map">Map</button><button type="button" class="gv-mini" data-menu-action="journal">Journey journal</button><button type="button" class="gv-mini" data-menu-action="pack">${camp?'Gear &amp; stash':'Pack · '+G.pack.length+'/'+PACK_LIMIT}</button><button type="button" class="gv-mini" data-menu-action="portal" ${portalReady?'':'disabled'}>${camp?'Return to vault':G.portalCast>0?'Portal opening…':'Town portal'}</button><button type="button" class="gv-mini" data-menu-action="sound" aria-pressed="${!Snd.muted && Snd.ready()}">${Snd.buttonLabel()}</button></div>
      <p class="gv-line gv-dim">No sound? <button type="button" class="gv-mini" data-menu-action="audio-reset">Reset audio</button> Then return to play to restart sound. Your mute and volume choices stay unchanged.</p>
      <fieldset class="gv-view-choice"><legend>Camera view</legend><div class="gv-view-options"><button type="button" class="gv-mini" data-menu-action="view" ${camp?'disabled':''}>Adjust view in the world</button><span class="gv-view-current">${viewDistanceLabel(G.viewDistance)}</span></div><p>${camp?'Adjust the camera while you are in the vault. Camp keeps its own view.':'See the camera change as you adjust it. The vault stays paused.'}</p></fieldset>
      <label class="gv-audio-mix" for="gv-music-volume">Music<input id="gv-music-volume" type="range" min="0" max="100" step="5" value="${Math.round(Snd.musicLevel*100)}"><output id="gv-music-value">${Math.round(Snd.musicLevel*100)}%</output></label>
      <details class="gv-controls"><summary>Controls &amp; shortcuts</summary><dl><dt>Move</dt><dd>WASD or arrow keys. On touch screens, drag the left half of the view.</dd><dt>Strike / use</dt><dd>Space or click to strike; E to use a nearby stair or camp station. Touch: Strike, or Use at camp.</dd><dt>Dodge / cast</dt><dd>Shift or right-click to dodge. Q to cast your equipped spell. Touch: Dodge and the spell button.</dd><dt>Gear / portal</dt><dd>I opens your expedition pack or camp gear. R opens a town portal or returns to your waiting vault.</dd><dt>Map / journal / menu</dt><dd>V opens the map, L the journal, P the menu and M toggles sound during play. Escape closes the pack, map, journal or menu panel.</dd></dl></details>`;
  }
  function refreshPauseMenu(selector = '#gv-close', position = null) {
    const screenTop = position ? position.screenTop : el.screen.scrollTop, bodyTop = position ? position.bodyTop : el.screenBody.scrollTop;
    showScreen('paused', pauseScreen());
    el.screen.scrollTop = screenTop; el.screenBody.scrollTop = bodyTop;
    el.screenBody.querySelector(selector)?.focus({preventScroll:true});
  }
  function pause() {
    if ((G.mode !== 'play' && G.mode !== 'camp') || G.paused || G.screen) return;
    checkpoint();
    G.paused = true;
    input.reset();
    Snd.suspend();
    showScreen('paused', pauseScreen());
    $('gv-close')?.focus({preventScroll:true});
  }
  function setViewDistance(distance) {
    if (!['paused','view-preview'].includes(G.screen) || !VIEW_DISTANCES.includes(distance) || distance === G.viewDistance) return false;
    G.viewDistance = distance;
    G.view.scale = gameViewScale(G.view.w, G.view.h, {camp:!!G.floor?.camp,distance});
    snapCamera();
    if (G.screen === 'view-preview') {
      positionViewPreview();
      $('gv-view-range').value = String(VIEW_DISTANCES.indexOf(distance));
      $('gv-view-live-label').textContent = viewDistanceLabel(distance);
      $('gv-view-range').setAttribute('aria-valuetext', viewDistanceLabel(distance));
    } else {
      saveViewDistance(store, distance);
      refreshPauseMenu('[data-menu-action="view"]');
    }
    return true;
  }
  function openViewPreview() {
    if (G.screen !== 'paused' || !G.paused || G.mode !== 'play' || G.floor?.camp) return false;
    G.viewPreviewStart = G.viewDistance;
    G.viewPreviewMenuScroll = {screenTop:el.screen.scrollTop,bodyTop:el.screenBody.scrollTop};
    input.reset();
    showScreen('view-preview', `<section class="gv-live-view" aria-label="Live camera adjustment"><div class="gv-live-view-heading"><div><h1>View distance</h1><p class="gv-live-view-hint">Drag to compare. The vault is paused.</p></div><output id="gv-view-live-label" for="gv-view-range">${viewDistanceLabel(G.viewDistance)}</output></div><div class="gv-live-view-range"><input id="gv-view-range" type="range" min="0" max="2" step="1" value="${Math.max(0,VIEW_DISTANCES.indexOf(G.viewDistance))}" aria-label="Camera view distance" aria-valuetext="${viewDistanceLabel(G.viewDistance)}"><div class="gv-live-view-labels" aria-hidden="true"><span>Wider</span><span>Original</span><span>Closer</span></div></div><div class="gv-live-view-actions"><button type="button" class="gv-mini" id="gv-close">Back to Menu</button><button type="button" class="gv-go" id="gv-use-view">Use this view</button></div></section>`);
    positionViewPreview();
    $('gv-view-range')?.focus({preventScroll:true});
    return true;
  }
  function positionViewPreview() {
    if (G.screen !== 'view-preview') return;
    const x = Number.isFinite(G.cam?.x) ? (G.player.x-G.cam.x)*G.view.scale : G.view.w/2;
    el.screen.dataset.viewDock = x > G.view.w/2 ? 'left' : 'right';
  }
  function closeViewPreview(apply) {
    if (G.screen !== 'view-preview' || !G.paused) return false;
    const original = G.viewPreviewStart;
    const menuPosition = G.viewPreviewMenuScroll;
    delete G.viewPreviewStart;
    delete G.viewPreviewMenuScroll;
    delete el.screen.dataset.viewDock;
    input.reset();
    if (apply) {
      saveViewDistance(store, G.viewDistance);
      resumePlay();
    } else {
      G.viewDistance = VIEW_DISTANCES.includes(original) ? original : 'near';
      G.view.scale = gameViewScale(G.view.w, G.view.h, {camp:!!G.floor?.camp,distance:G.viewDistance});
      snapCamera();
      refreshPauseMenu('[data-menu-action="view"]', menuPosition);
    }
    return true;
  }
  function menuAction(action) {
    if (G.screen !== 'paused' || !G.paused) return false;
    if (action === 'view') return openViewPreview();
    if (action === 'sound') {
      Snd.toggle();
      refreshPauseMenu('[data-menu-action="sound"]');
      return true;
    }
    if (action === 'audio-reset') {
      Snd.releaseContext();
      refreshPauseMenu('[data-menu-action="audio-reset"]');
      return true;
    }
    if (action === 'map') { G.screen = null; openMap(); }
    else if (action === 'journal') openJournal();
    else if (action === 'pack') { G.screen = null; openPack(); }
    else if (action === 'portal') {
      if (G.mode === 'camp' && !G.vault || G.mode === 'play' && G.portalCast > 0) return false;
      wakeInputAudio(); resumePlay(); startPortal();
    } else return false;
    return true;
  }
  function resumePlay() {
    if (G.mode !== 'play' && G.mode !== 'camp') return;
    G.paused = false;
    input.reset();
    if (Snd.ctx) Snd.resume(); else Snd.init();
    hideScreen();
    syncHud();
    last = performance.now();
    focusPlay();
  }
  function focusPlay() {
    if ((G.mode !== 'play' && G.mode !== 'camp') || G.paused || G.screen) return;
    canvas.focus({ preventScroll: true });
  }
  function openPack() {
    if (G.mode === 'camp') {
      openCamp();
      const gear = $('gv-gear');
      gear?.focus({preventScroll:true});
      return;
    }
    if (G.mode !== 'play' || G.screen) return;
    checkpoint();G.paused = true;
    input.reset();
    showScreen('pack', packScreen());
    $('gv-close')?.focus({preventScroll:true});
  }
  function commitClear() {
    if(G.clearCommitted)return;
    G.run.bankedCount=G.pack.length;G.run.bankedGold=G.run.gold||0;
    G.save=addGold(bankPack(grantXp(G.save,G.run.xp),G.pack),G.run.gold||0);G.run.xp=0;G.run.gold=0;G.pack=[];
    G.save.tally.clears+=1;G.save.tally.best=Math.max(G.save.tally.best,G.run.depth||1);
    G.vault=null;G.clearCommitted=true;checkpoint();
  }
  function finishRun() {
    if (G.mode === 'cleared') commitClear();
    else if (!G.deathCommitted) G.save=applyDeath(grantXp(G.save,G.run?G.run.xp:0));
    G.pack=[]; G.vault=null; G.mode='camp'; G.run=null; const saved=persist(); walkCamp();
    if (!saved) banner('Storage is unavailable or full. Keep this page open; your latest progress has not been saved.',12);
    else if (G.save.char.pending>0) banner('The trainer has '+G.save.char.pending+' level choices waiting for you.',6);
  }
  function trySpell() {
    const p=G.player, spell=SPELLS[normaliseSpell(G.save.spell)];
    if(G.mode!=='play'||G.paused||G.screen||p.spellCd>0||G.portalCast>0) return false;
    p.spellCd=spell.cooldown;
    const echo=relicOnCast(deriveRelicPowers(G.save.equipped),G.relicState,{now:G.time,spellId:spell.id});G.relicState=echo.state;
    if(echo.effect){burst(p.x,p.y,15,'#c3a0f0',100,true);banner('Vesper Echo empowers '+spell.name+'.',2);}
    let aim=p.face, nearest=null, distance=spell.range||180;
    for(const f of G.foes) if(f.alive && clearLine(p.x,p.y,f.x,f.y)) {const d=Math.hypot(f.x-p.x,f.y-p.y);if(d<distance){nearest=f;distance=d;aim=Math.atan2(f.y-p.y,f.x-p.x);}}
    if(spell.id==='ember') {
      G.shots.push({x:p.x+Math.cos(aim)*12,y:p.y+Math.sin(aim)*12,vx:Math.cos(aim)*spell.speed,vy:Math.sin(aim)*spell.speed,t:0,life:spell.range/spell.speed,from:'player',spell:'ember',hits:[],pierce:spell.pierce,dmg:Math.round(spellDamage('ember',G.stats.dmg)*(echo.effect?.damageMultiplier||1))});
    } else if(spell.id==='binding') {
      let tx=p.x,ty=p.y;
      const length=nearest?Math.hypot(nearest.x-p.x,nearest.y-p.y):90;
      for(let step=4;step<=length;step+=4){const x=p.x+Math.cos(aim)*step,y=p.y+Math.sin(aim)*step;if(hitsWall(x,y,8))break;tx=x;ty=y;}
      G.zones.push({x:tx,y:ty,r:spell.radius*(echo.effect?.radiusMultiplier||1),until:G.time+spell.duration+(echo.effect?.durationBonus||0),slow:spell.slow});
    } else p.ward={amount:spell.absorb+(echo.effect?.absorbBonus||0),until:G.time+spell.duration+(echo.effect?.durationBonus||0)};
    G.rings.push({x:p.x,y:p.y,t:0,life:.6,r:58,col:spell.color}); burst(p.x,p.y,12,spell.color,80,true);Snd.cast();syncHud();checkpoint();return true;
  }


  // ---------------------------------------------------------------- combat
  function tryAttack(aim) {
    const p = G.player, s = G.stats;
    if (G.mode === 'camp' && !G.screen) { useCampStation(); return; }
    if (G.mode !== 'play' || G.paused || G.screen || G.portalCast > 0) return;
    if (p.dodgeT >= 0) return;
    if (p.swingT >= 0) { if (p.swingT > s.swing * 0.45) { p.queued = true; p.queuedAim = aim; } return; }
    let a = aim;
    if (a === undefined) {
      a = p.face;
      let best = Infinity;
      for (const f of G.foes) {
        if (!f.alive) continue;
        const d = Math.hypot(f.x - p.x, f.y - p.y);
        if (d < best && d < s.reach * 2.4) { best = d; a = Math.atan2(f.y - p.y, f.x - p.x); }
      }
    }
    p.swingT = 0; p.swingAim = a; p.swingHit = false; p.face = a; p.queued = false;
    p.swingSide = -p.swingSide;
    Snd.swing(s.base);
  }
  function resolveSwing() {
    const p = G.player, s = G.stats;
    if (s.kind === 'ranged') {
      G.shots.push({ x: p.x + Math.cos(p.swingAim) * 12, y: p.y + Math.sin(p.swingAim) * 12, vx: Math.cos(p.swingAim) * 400, vy: Math.sin(p.swingAim) * 400, t: 0, life: 1.1, from: 'player' });
      Snd.cast();
      return;
    }
    let any = false;
    for (const f of G.foes) {
      if (!f.alive) continue;
      const dx = f.x - p.x, dy = f.y - p.y, d = Math.hypot(dx, dy);
      if (d > s.reach + f.r || !clearLine(p.x,p.y,f.x,f.y,4)) continue;
      if (d > 14 && Math.abs(angDiff(Math.atan2(dy, dx), p.swingAim)) > s.arc / 2) continue;
      any = true;
      damageFoe(f, Math.atan2(dy, dx));
    }
    if(s.burn>0)awakenDiscoveryAt(p.x+Math.cos(p.swingAim)*s.reach,p.y+Math.sin(p.swingAim)*s.reach);
    if (breakCrackNear(p.x + Math.cos(p.swingAim) * s.reach, p.y + Math.sin(p.swingAim) * s.reach)) any = true;
    if (s.base === 'maul') {
      // A maul lands whether or not anything is under it.
      const ix = p.x + Math.cos(p.swingAim) * s.reach * 0.85, iy = p.y + Math.sin(p.swingAim) * s.reach * 0.85;
      burst(ix, iy, 10, '#7a7168', 90);
      G.shake = Math.max(G.shake, 3.5);
      if (!any) Snd.thud();
    }
    if (any) {
      G.hitstop = s.base === 'maul' ? 0.12 : s.base === 'glaive' ? 0.08 : 0.045;
      G.shake = Math.max(G.shake, s.base === 'maul' ? 7 : s.base === 'glaive' ? 4.5 : 2.2);
      Snd.hit(s.base);
    }
  }
  // A cracked wall opens to anything struck or shot at it.
  function breakCrackNear(x, y) {
    const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
    let broke = false;
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        if (tileAt(tx + ox, ty + oy) !== T.CRACK) continue;
        G.floor.tiles[(ty + oy) * G.floor.w + (tx + ox)] = T.FLOOR;
        broke = true;
        burst((tx + ox + 0.5) * TILE, (ty + oy + 0.5) * TILE, 16, '#6b6257', 120);
      }
    }
    if (!broke) return false;
    G.edges = wallEdges(G.floor, TILE);
    flow.dirty = true; routes.clear(); mapDirty = true;
    G.shake = Math.max(G.shake, 5);
    Snd.crack();
    // The first room's wall is the lesson and says nothing. The real vault gets its line.
    const lc = G.floor.lesson && G.floor.lesson.crack;
    if (lc && Math.abs(lc.x - tx) <= 1 && Math.abs(lc.y - ty) <= 1 && tileAt(lc.x, lc.y) === T.FLOOR && !G.run.lesson.crack) G.run.lesson.crack = true;
    else if (!G.run.foundVault) { G.run.foundVault = true; banner('The cracked wall gives. Something was sealed in here.', 4); }
    return true;
  }

  function damageFoe(f, ang, mult = 1, magicDamage = null, fromProc = false) {
    if(!f.alive)return;
    const s = G.stats;
    const dark = 1 - lightAt(f.x, f.y);
    let dmg = fromProc ? magicDamage : (magicDamage === null ? s.dmg * mult : magicDamage) * (1 + s.darkMul * dark);
    const guard=sentinelGuardMultiplier(f,G.player,{magic:magicDamage!==null,proc:fromProc});dmg*=guard;
    if(guard<1){burst(f.x,f.y,6,'#c6cdd4',55,true);G.texts=emitCombatFeedback(G.texts,{kind:'shield',target:f,x:f.x,y:f.y,text:'Guarded',color:'#b9cfdb'});}
    const crit = !fromProc && Math.random() < s.crit;
    if (crit) { dmg *= 2; Snd.crit(); }
    dmg = Math.round(dmg);
    const healthBefore = f.hp;
    f.hp -= dmg;
    f.flash = 0.14;
    f.recoil = 1; f.hitAng = ang;
    const knock = s.knock * (f.kind === 'warden' ? 0.18 : 1);
    f.kx = Math.cos(ang) * knock; f.ky = Math.sin(ang) * knock;
    G.texts=emitCombatFeedback(G.texts,{kind:'damage',target:f,source:fromProc?'proc':'direct',x:f.x,y:f.y,amount:dmg,critical:crit,color:crit?'#ffd58a':rarityColor(s.rarity)});
    burst(f.x, f.y, crit ? 12 : 7, '#8d8377', 70);
    if (!fromProc && s.burn > 0) { f.burn = Math.max(f.burn, s.burn); f.burnT = 3; }
    const leech = weaponLeech(G.leechState, {now:G.time, drink:s.drink, damage:dmg, healthBefore, directWeapon:!fromProc && magicDamage===null, active:G.mode==='play'});
    G.leechState = leech.state;
    if (leech.amount > 0) healFlame(leech.amount,'weapon');
    if (s.stagger) burst(f.x, f.y, 6, '#ff9a3d', 110, true);
    if (f.hp <= 0) { killFoe(f, ang, fromProc); return; }
    if(fromProc)return;
    const committed = f.state === 'windup' || f.state === 'strike' || f.state === 'recover';
    // The Warden does not flinch. Everything else does, but a flinch is only a flinch: it does not
    // put off the enemy's next attack, so a fast weapon cannot hold anything helpless by itself.
    if (f.kind === 'warden') { if (f.state === 'idle') f.state = 'chase'; return; }
    const breakWindup=!!G.save.equipped.weapon?.mods?.alwaysStagger&&f.state==='windup'&&G.time>=(f.interruptAt||0);
    if(breakWindup){f.interruptAt=G.time+1.1;G.hazards=G.hazards.filter(h=>h.owner!==f.seed);}
    if (s.stagger && (!committed||breakWindup) && guard===1 && (breakWindup||G.time>=(f.staggerAt||0))) { f.state = 'stagger'; f.t = 0.34; f.heavy = true;f.staggerAt=G.time+.7; }
    else if (!committed && f.state !== 'stagger') { f.state = 'stagger'; f.t = 0.14; f.heavy = false; }
    if (f.state === 'idle') f.state = 'chase';
  }
  const CORPSE_TIME = { husk: 0.75, skitter: 0.65, wisp: 0.6, sentinel:1.1,cantor:.9, warden: 2.1 };
  function killFoe(f, ang, fromProc=false) {
    if(!f.alive)return;
    const d = ENEMY[f.kind];
    f.alive = false;
    G.hazards=G.hazards.filter(h=>h.owner!==f.seed);
    const moth=relicOnKill(deriveRelicPowers(G.save.equipped),G.relicState,{now:G.time,burning:f.burnT>0,fromProc,origin:f,foes:G.foes,canSee:clearLine,weaponDamage:G.stats.dmg});G.relicState=moth.state;
    if(moth.effect){const e=moth.effect,a=Math.atan2(e.target.y-e.origin.y,e.target.x-e.origin.x);G.shots.push({x:e.origin.x,y:e.origin.y,vx:Math.cos(a)*e.speed,vy:Math.sin(a)*e.speed,t:0,life:1,from:'player',proc:'ember-moth',canProc:false,dmg:e.damage,targetSeed:e.target.seed});burst(f.x,f.y,7,e.color,70,true);}
    const rng=makeRng((Math.random()*4294967295)>>>0);dropGold(f.x+12,f.y+8,rollGold(rng,f.kind,G.run?.depth||1));
    // What is left plays out where it fell, in the direction it was hit.
    G.corpses.push({ kind: f.kind, variant:f.variant, x: f.x, y: f.y, face: f.face, ang: ang === undefined ? f.face + Math.PI : ang, t: 0, dur: CORPSE_TIME[f.kind], seed: f.seed });
    if (G.corpses.length > 36) G.corpses.splice(0, G.corpses.length - 36);
    if (f.kind === 'husk'||f.kind==='sentinel') { burst(f.x, f.y, 14, '#6d655c', 110); burst(f.x, f.y, 6, '#ff7a2a', 60, true); }
    else if (f.kind === 'skitter') { burst(f.x, f.y, 10, '#3d424d', 150); burst(f.x, f.y, 4, '#9effc8', 90, true); }
    else if (f.kind === 'wisp'||f.kind==='cantor') { burst(f.x, f.y, 18, '#c9a6ff', 130, true); }
    else { burst(f.x, f.y, 50, '#8f8163', 120); burst(f.x, f.y, 26, '#ff7a2a', 90, true); }
    if (f.lesson) G.run.lesson.husk = true;
    G.run.kills += 1;
    G.run.xp += d.xp;
    G.run.levelHint = G.run.levelHint || false;
    G.save.tally.kills += 1;
    Snd.kill(f.kind==='sentinel'?'husk':f.kind==='cantor'?'wisp':f.kind);
    if (f.kind === 'warden') {
      G.run.bossDown = true;
      if(G.save.campaign&&G.run.story!==false){const progress=recordCampaignBoss(G.save.campaign,{depth:G.run.depth,bossDown:true});G.save.campaign=progress.state;}
      // One guaranteed rare-or-better trophy; campaign's named choice is separate.
      dropItem(f.x + rand(-26, 26), f.y + rand(-20, 20), { source: 'boss' });
      G.shake = Math.max(G.shake, 10);
      Snd.stair();
      banner(bossIdentity(f.variant).name+(campaignReward(G.save.campaign,G.run.depth).eligible?' falls. A relic awaits at the stair; the road continues.':' falls. The stair out is open.'), 6);
      checkpoint();
      Snd.win();
    } else if (f.elite && eliteReward(f.elite,{depth:G.run.depth})) {
      dropItem(f.x,f.y,{source:'elite'});
    } else if (Math.random() < d.drop) {
      dropItem(f.x, f.y, { source: 'enemy' });
    } else if (Math.random() < 0.3) {
      G.props.push({ kind: 'oil', x: f.x, y: f.y, t: 0, taken: false, small: true });
    }
    syncHud();
  }
  function dropItem(x, y, opts, delay = 0) {
    const rng = makeRng((Math.random() * 4294967295) >>> 0);
    const item = opts?.source ? generateExpeditionLoot(rng, { ...opts, depth: G.run.depth || 1 }) : generateItem(rng, opts);
    const spot = freeSpotNear(x, y, 6);
    G.drops.push({ item, x: spot.x, y: spot.y, t: 0, vy: -30 });
    // The better it is, the more of an event it makes of landing.
    const tier = RARITY_ORDER.indexOf(item.rarity);
    Snd.drop(item.rarity, delay);
    if (tier >= 1) G.rings.push({ x: spot.x, y: spot.y, t: -delay, life: 0.5 + tier * 0.12, r: 16 + tier * 14, col: rarityColor(item.rarity) });
    if (tier >= 2) burst(spot.x, spot.y, 6 + tier * 5, rarityColor(item.rarity), 70 + tier * 20, true);
    if (tier >= 3) G.shake = Math.max(G.shake, 3);
    return item;
  }
  function healFlame(v, source='weapon') {
    const p = G.player;
    const before = p.flame;
    p.flame = Math.min(G.stats.maxFlame, p.flame + v);
    const gained=p.flame-before;
    const ward=relicOnHeal(deriveRelicPowers(G.save.equipped),G.relicState,{now:G.time,excess:Math.max(0,v-gained),source,active:G.mode==='play',fromProc:false,ward:p.ward});G.relicState=ward.state;G.healingUsedSource=!!ward.effect;
    if(ward.effect){p.ward={amount:ward.effect.amount,until:ward.effect.until};burst(p.x,p.y,7,ward.effect.color,60,true);syncHud();}
    return gained;
  }
  function hurtPlayer(amount, fromX, fromY) {
    const p = G.player;
    if(!p||G.mode!=='play')return;
    if(p.dodgeT>=0){const echo=relicOnDodge(deriveRelicPowers(G.save.equipped),G.relicState,{now:G.time,dodgeTime:p.dodgeT,incomingDamage:amount});G.relicState=echo.state;if(echo.effect){burst(p.x,p.y,11,echo.effect.color,90,true);banner('Vesper Echo · your next spell is empowered.',2.5);syncHud();}return;}
    if(p.inv>0)return;
    if (G.portalCast > 0) { G.portalCast=0; banner('The portal was interrupted. Find a safe moment to try again.',3); }
    if (p.ward && p.ward.until>G.time && p.ward.amount>0) {
      const hit=resolveWardHit(p.ward,amount);p.ward.amount=hit.remaining;amount=hit.damage;
      burst(p.x,p.y,7,'#f1daa0',80,true);
      if(!amount){p.inv=.16;G.texts=emitCombatFeedback(G.texts,{kind:'shield',target:p,x:p.x,y:p.y,text:'Ward',color:'#f1daa0'});syncHud();return;}
    }
    p.flame -= amount;
    p.inv = 0.6;
    p.hitFlash = 0.2;
    const a = Math.atan2(p.y - fromY, p.x - fromX);
    p.kx = Math.cos(a) * 160; p.ky = Math.sin(a) * 160;
    G.shake = Math.max(G.shake, 7);
    G.hurtFlash = 0.35;
    G.hitstop = 0.06;
    G.texts=emitCombatFeedback(G.texts,{kind:'hurt',target:p,x:p.x,y:p.y,amount:Math.round(amount),color:'#ff7666'});
    burst(p.x, p.y, 8, '#b3261e', 80);
    Snd.hurt();
    if (p.flame <= 0) {
      p.flame = 0;
      G.run.lostGold=G.run.gold||0;G.run.gold=0;
      G.run.lostPack=G.pack.length; G.save=applyDeath(grantXp(G.save,G.run.xp)); G.run.xp=0; G.pack=[]; G.vault=null; G.deathCommitted=true;
      G.mode = 'dead'; checkpoint();
      G.endTimer = 1.4;
      input.reset();
      Snd.death();
    }
    syncHud();
  }
  function burst(x, y, n, color, speed, glow) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, 6.28), s = rand(0.3, 1) * speed;
      G.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, life: rand(0.3, 0.7), color, size: rand(1, 2.6), glow: !!glow });
    }
  }

  // ---------------------------------------------------------------- update
  function update(dt) {
    G.time += dt;
    if (bannerTimer > 0) { bannerTimer -= dt; if (bannerTimer <= 0) el.banner.hidden = true; }
    if (G.mode==='camp') { updateCamp(dt); return; }
    G.zones=G.zones.filter(z=>z.until>G.time);
    G.hudClock=(G.hudClock||0)+dt;if(G.hudClock>=.12){G.hudClock=0;syncHud();}
    if(G.player) { G.player.spellCd=Math.max(0,(G.player.spellCd||0)-dt);if(G.player.ward?.until<=G.time)G.player.ward=null; }
    if(G.portalCast>0){G.portalCast-=dt;if(G.portalCast<=0){completePortal();return;}syncHud();}
    G.checkpointClock+=dt;if(G.checkpointClock>3&&G.mode==='play'){G.checkpointClock=0;checkpoint();}
    G.shake = Math.max(0, G.shake - dt * 22);
    G.hurtFlash = Math.max(0, G.hurtFlash - dt);
    if (G.mode === 'dead' || G.mode === 'cleared') {
      if (G.endTimer > 0) { G.endTimer -= dt; if (G.endTimer <= 0) showScreen(G.mode, endScreen(G.mode)); }
    }
    if (G.hitstop > 0) { G.hitstop -= dt; return; }
    if (G.mode === 'play') { updatePlayer(dt); updateRoomArrival(); }
    updateFoes(dt);
    updateHazards(dt);
    updateShots(dt);
    updateThings(dt);
    updateMap(dt);
    updateCamera(dt);
    syncArrivalPresentation(dt);
  }

  function updateCamp(dt) {
    const p=G.player,mv=input.move(),mag=Math.hypot(mv.x,mv.y);
    p.inv=Math.max(0,p.inv-dt);p.dodgeCd=Math.max(0,p.dodgeCd-dt);
    if(p.dodgeT>=0){p.dodgeT+=dt;const speed=430*Math.max(0,1-p.dodgeT/.26);moveCircle(p,Math.cos(p.dodgeAim)*speed*dt,Math.sin(p.dodgeAim)*speed*dt,8);if(p.dodgeT>=.26)p.dodgeT=-1;}
    else if(mag>.05){moveCircle(p,mv.x*G.stats.move*dt,mv.y*G.stats.move*dt,8);p.face=Math.atan2(mv.y,mv.x);p.step+=dt*mag;}
    updateMap(dt);updateCamera(dt);syncHud();
  }
  function updatePlayer(dt) {
    const p = G.player, s = G.stats;
    const mv = G.portalCast > 0 ? {x:0,y:0} : input.move();
    const mag = Math.hypot(mv.x, mv.y);
    p.inv = Math.max(0, p.inv - dt);
    p.hitFlash = Math.max(0, p.hitFlash - dt);
    p.snuffed = Math.max(0, p.snuffed - dt);
    p.dodgeCd = Math.max(0, p.dodgeCd - dt);
    if (p.dodgeT >= 0) {
      p.dodgeT += dt;
      const k = clamp(1 - p.dodgeT / 0.26, 0, 1);
      moveCircle(p, Math.cos(p.dodgeAim) * 430 * k * dt, Math.sin(p.dodgeAim) * 430 * k * dt, 8);
      if (p.dodgeT >= 0.26) p.dodgeT = -1;
    } else if (mag > 0.05) {
      const slow = p.swingT >= 0 ? 0.45 : 1;
      moveCircle(p, mv.x * s.move * slow * dt, mv.y * s.move * slow * dt, 8);
      if (p.swingT < 0) p.face = Math.atan2(mv.y, mv.x);
      p.step += dt * mag;
    }
    if (p.kx || p.ky) {
      moveCircle(p, p.kx * dt, p.ky * dt, 8);
      const k = Math.exp(-dt * 9); p.kx *= k; p.ky *= k;
      if (Math.abs(p.kx) + Math.abs(p.ky) < 4) p.kx = p.ky = 0;
    }
    if (p.swingT >= 0) {
      p.swingT += dt;
      if (!p.swingHit && p.swingT >= s.swing * 0.3) { p.swingHit = true; resolveSwing(); }
      if (p.swingT >= s.swing) { p.swingT = -1; if (p.queued) { p.queued = false; tryAttack(p.queuedAim); } }
    }
    updateHeldAttack();

    // torches light as you pass, and stay lit
    for (const t of G.floor.torches) {
      if (t.lit) continue;
      if (Math.hypot(t.x - p.x, t.y - p.y) < 46) {
        t.lit = true; Snd.torch(); burst(t.x, t.y, 10, '#ffcf7a', 60, true);
        G.rings.push({ x: t.x, y: t.y - 6, t: 0, life: 0.45, r: 40, col: '#ffcf7a' });
        if (t.lesson) G.run.lesson.torch = true;
        mapDirty = true;
      }
    }
    // props: chests and oil
    for (const pr of G.props) {
      if (pr.taken) continue;
      const d = Math.hypot(pr.x - p.x, pr.y - p.y);
      if(pr.kind==='gold'){
        if(d<s.pickup){pr.taken=true;G.run.gold=Math.min(GOLD_MAX,(G.run.gold||0)+pr.amount);G.texts=emitCombatFeedback(G.texts,{kind:'gold',target:p,x:p.x,y:p.y,amount:pr.amount,color:'#e8bd6d'});Snd.coin(pr.amount);syncHud();checkpoint();}
        continue;
      }
      if (pr.kind === 'chest') {
        if (d < 22) { const a = Math.atan2(p.y - pr.y, p.x - pr.x); moveCircle(p, Math.cos(a) * (22 - d), Math.sin(a) * (22 - d), 8); }
        if (!pr.open && d < 34) {
          pr.open = true; pr.t = 0;
          G.run.opened += 1;
          dropGold(pr.x+15,pr.y+24,rollGold(makeRng((Math.random()*4294967295)>>>0),pr.vault?'vault':'chest',G.run.depth||1));
          const n = expeditionLootCount(pr.vault ? 'vault' : 'chest', G.run.depth || 1);
          for (let i = 0; i < n; i++) dropItem(pr.x + rand(-20, 20), pr.y + rand(10, 26), { source: pr.vault ? 'vault' : 'chest' });
          Snd.chest();
          banner(pr.vault ? 'The sealed chest was worth the wall.' : 'The chest gives something up.', 3);
        }
      } else if (d < s.pickup) {
        const got = healFlame(pr.small ? OIL_RESTORE * 0.5 : OIL_RESTORE,'oil');
        if (got > 0 || p.flame < G.stats.maxFlame || G.healingUsedSource) {
          pr.taken = true;
          G.texts=emitCombatFeedback(G.texts,{kind:'heal',target:p,x:p.x,y:p.y,amount:Math.round(got),color:'#ffd58a'});
          Snd.oil();
          syncHud();
        }
      }
    }
    G.props = G.props.filter((pr) => !pr.taken);
    // drops
    for (const d of G.drops) {
      if (!canCollectDrop(d, p, s.pickup)) continue;
      if (G.pack.length >= PACK_LIMIT) { if (!d.warned) { d.warned = true; banner('Your pack is full. Drop something from the pack to take this.', 3); } continue; }
      d.gone = true;
      if (d.lesson) G.run.lesson.cache = true;
      G.pack.push(d.item);
      Snd.pickup(d.item.rarity);
      G.texts=emitCombatFeedback(G.texts,{kind:'pickup',target:d.item,x:p.x,y:p.y,text:d.item.name,color:rarityColor(d.item.rarity)});
      if (d.item.rarity === 'named' || d.item.rarity === 'relic') { banner(d.item.name + ' — ' + (d.item.lines[0] || ''), 4); G.shake = Math.max(G.shake, 3); }
      syncHud();
    }
    G.drops = G.drops.filter((d) => !d.gone);
    updateDiscoveries();
    // Standing on the stair never ends a run. Leave only through a fresh, explicit action.
    syncExitButton();
    if (G.save.char.xp + G.run.xp >= xpForLevel(G.save.char.level)) {
      // Levels land at camp, so a fight is never interrupted by a menu.
      if (!G.run.levelHint) { G.run.levelHint = true; banner('You have a level waiting at camp.', 3); }
    }
  }

  function tryDodge() {
    const p = G.player;
    if ((G.mode !== 'play' && G.mode !== 'camp') || G.paused || G.screen || G.portalCast>0) return;
    if (p.dodgeT >= 0 || p.dodgeCd > 0) return;
    const mv = input.move();
    p.dodgeAim = Math.hypot(mv.x, mv.y) > 0.1 ? Math.atan2(mv.y, mv.x) : p.face;
    p.dodgeT = 0;
    p.dodgeCd = G.stats.dodgeCd;
    p.swingT = -1;
    p.inv = Math.max(p.inv, 0.3);
    Snd.hiss(900, 300, 0.18, 0.25, 1.4);
    burst(p.x, p.y, 8, '#9fb4bd', 60);
  }

  function updateFoes(dt) {
    const p = G.player, playing = G.mode === 'play';
    refreshFlow(dt);
    for (const ally of alertedPackmates(G.foes, p, clearLine, playing)) {
      ally.state = 'chase'; ally.lost = 0; ally.cd = Math.max(ally.cd || 0, .45);
    }
    for (const f of G.foes) {
      if (!f.alive) continue;
      f.flash = Math.max(0, f.flash - dt);
      f.recoil = Math.max(0, f.recoil - dt * 5.5);
      f.cd = Math.max(0, f.cd - dt);
      if (f.burnT > 0) {
        f.burnT -= dt;
        f.hp -= f.burn * dt;
        if (Math.random() < dt * 14) burst(f.x, f.y, 1, '#ff9a3d', 24, true);
        if (f.hp <= 0) { killFoe(f); continue; }
      }
      if (f.kx || f.ky) {
        moveCircle(f, f.kx * dt, f.ky * dt, f.wr);
        const k = Math.exp(-dt * 8); f.kx *= k; f.ky *= k;
        if (Math.abs(f.kx) + Math.abs(f.ky) < 4) f.kx = f.ky = 0;
      }
      const dx = p.x - f.x, dy = p.y - f.y, d = Math.hypot(dx, dy) || 0.001;
      let d0 = foeCombatStats(f);
      if(f.elite&&!f.eliteSeen&&playing&&d<d0.aggro&&clearLine(f.x,f.y,p.x,p.y)){
        f.eliteSeen=true;const mark=eliteVisual(f.elite,{light:lightAt(f.x,f.y)});if(mark)banner(mark.name+': '+mark.description,6);
      }
      const zone=G.zones.find(z=>Math.hypot(f.x-z.x,f.y-z.y)<z.r && clearLine(z.x,z.y,f.x,f.y));
      f.bound=!!zone; f.boundSlow=zone ? (f.kind==='warden'?.7:zone.slow) : 1;
      if(zone) d0={...d0,speed:d0.speed*zone.slow,lunge:d0.lunge*zone.slow};
      if (f.state === 'stagger') { f.t -= dt; if (f.t <= 0) { f.state = 'chase'; if (f.heavy) f.cd = Math.max(f.cd, 0.25); } continue; }

      if (f.kind === 'wisp') updateWisp(f, dt, d, dx, dy, playing);
      else if (f.kind === 'warden') updateWarden(f, dt, d, dx, dy, playing);
      else if (f.kind === 'cantor') updateCantor(f, dt, d, dx, dy, playing);
      else updateStalker(f, d0, dt, d, dx, dy, playing);
    }
    // keep bodies from stacking
    for (let i = 0; i < G.foes.length; i++) {
      const a = G.foes[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < G.foes.length; j++) {
        const b = G.foes[j];
        if (!b.alive) continue;
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.01;
        const want = a.r + b.r + 2;
        if (d < want) { const push = (want - d) / 2; moveCircle(a, (-dx / d) * push, (-dy / d) * push, a.wr); moveCircle(b, (dx / d) * push, (dy / d) * push, b.wr); }
      }
    }
  }

  // Husk and skitter share a shape: wander, chase, telegraph, lunge, recover.
  // The skitter adds one rule: it will not stand in bright light.
  function updateStalker(f, d0, dt, d, dx, dy, playing) {
    const shy = f.kind === 'skitter';
    switch (f.state) {
      case 'idle': {
        f.t -= dt;
        if (f.t <= 0) { f.t = rand(1.4, 3.4); f.wx = f.hx + rand(-40, 40); f.wy = f.hy + rand(-40, 40); }
        const wx = f.wx - f.x, wy = f.wy - f.y, wd = Math.hypot(wx, wy);
        if (wd > 4) { moveCircle(f, (wx / wd) * 18 * dt, (wy / wd) * 18 * dt, f.wr); f.face = Math.atan2(wy, wx); }
        if (playing && d < d0.aggro && clearLine(f.x, f.y, G.player.x, G.player.y)) { f.state = 'chase'; shy ? Snd.chitter() : Snd.growl(); }
        break;
      }
      case 'chase': {
        if (!playing) { f.state = 'idle'; break; }
        f.face = Math.atan2(dy, dx);
        const bright = shy ? lightAt(f.x, f.y) : 0;
        // Light delays a skitter, but it commits to a readable lunge after a bounded hesitation.
        if (shy && bright > 0.55 && f.cd <= 0 && !f.committed) {
          f.hesitate=(f.hesitate||0)+dt;
          if(f.hesitate<0.7){
            const side=Math.atan2(dy,dx)+Math.PI/2;
            moveCircle(f,Math.cos(side)*d0.speed*.22*dt,Math.sin(side)*d0.speed*.22*dt,f.wr);
            break;
          }
          f.committed=true;
        }


        // It only starts a strike it could land: in range and with nothing solid in between.
        if (d < d0.startRange && f.cd <= 0 && clearLine(f.x, f.y, G.player.x, G.player.y)) { f.state = 'windup'; f.t = d0.windup; f.lock = f.face; if (!shy) Snd.growl(); break; }
        const way = chaseDir(f);
        // Too far behind to follow: it gives up and haunts wherever it has got to.
        if (way.lost) { f.state = 'idle'; f.hx = f.x; f.hy = f.y; f.t = 0; break; }
        let ux = way.x, uy = way.y;
        if (!way.direct) f.face = Math.atan2(uy, ux);
        // The sidestep is only for other bodies now; walls are the field's job.
        if (f.sideT > 0) { f.sideT -= dt; const sx = -uy * f.side, sy = ux * f.side; ux = ux * 0.3 + sx; uy = uy * 0.3 + sy; }
        const want = d0.speed * dt;
        const moved = d > 16 ? moveCircle(f, ux * want, uy * want, f.wr) : want;
        if (moved < want * 0.35 && f.sideT <= 0) { f.side = Math.random() < 0.5 ? -1 : 1; f.sideT = 0.35; }
        break;
      }
      case 'windup':
        f.t -= dt;
        if (f.t <= 0) { f.state = 'strike'; f.t = d0.strike; f.did = false; }
        break;
      case 'strike': {
        f.t -= dt;
        moveCircle(f, Math.cos(f.lock) * d0.lunge * dt, Math.sin(f.lock) * d0.lunge * dt, f.wr);
        if (!f.did && playing && clearLine(f.x,f.y,G.player.x,G.player.y,4) && d < d0.reach && (d < 12 || Math.abs(angDiff(Math.atan2(dy, dx), f.lock)) < d0.arc / 2)) { f.did = true; hurtPlayer(d0.dmg * (f.damageMul || 1), f.x, f.y); }
        if (f.t <= 0) { f.state = 'recover'; f.t = d0.recover; }
        break;
      }
      case 'recover':
        f.t -= dt;
        if (f.t <= 0) { f.state = 'chase'; f.cd = shy ? 0.5 : 0.2; f.committed=false; f.hesitate=0; }
        break;
    }
  }

  // The wisp keeps its distance and sips your flame from across the room.
  function updateWisp(f, dt, d, dx, dy, playing) {
    const base=foeCombatStats(f),d0 = {...base,speed:base.speed*(f.boundSlow||1)};
    f.face = Math.atan2(dy, dx);
    const sees = playing && d < d0.aggro && clearLine(f.x, f.y, G.player.x, G.player.y);
    f.bob = (f.bob || 0) + dt;
    switch (f.state) {
      case 'idle':
        f.t -= dt;
        if (f.t <= 0) { f.t = rand(1.5, 3); f.wx = f.hx + rand(-30, 30); f.wy = f.hy + rand(-30, 30); }
        moveCircle(f, (f.wx - f.x) * 0.5 * dt, (f.wy - f.y) * 0.5 * dt, f.wr);
        if (sees) { f.state = 'chase'; f.lost = 0; Snd.growl(); }
        break;
      case 'chase': {
        if (!playing) { f.state = 'idle'; break; }
        if (!sees) {
          // Lost sight of you: it drifts round the wall to find its line again, and gives up after a while.
          f.lost += dt;
          const way = chaseDir(f);
          if (f.lost > 7 || way.lost) { f.state = 'idle'; f.hx = f.x; f.hy = f.y; f.t = 0; break; }
          moveCircle(f, way.x * d0.speed * dt, way.y * d0.speed * dt, f.wr);
          break;
        }
        f.lost = 0;
        const want = d < d0.keep - 30 ? -1 : d > d0.keep + 30 ? 1 : 0;
        if (want) moveCircle(f, (dx / d) * d0.speed * want * dt, (dy / d) * d0.speed * want * dt, f.wr);
        else moveCircle(f, Math.cos(G.time * 1.1 + f.seed) * 30 * dt, Math.sin(G.time * 1.1 + f.seed) * 30 * dt, f.wr);
        if (f.cd <= 0) { f.state = 'windup'; f.t = d0.windup; f.lock = f.face; }
        break;
      }
      case 'windup':
        f.t -= dt;
        f.lock = f.lock + angDiff(Math.atan2(dy, dx), f.lock) * Math.min(1, dt * 2.2);
        if (f.t <= 0) {
          f.state = 'recover'; f.t = d0.recover; f.cd = d0.recover + 0.4;
          G.shots.push({ x: f.x, y: f.y, vx: Math.cos(f.lock) * 180, vy: Math.sin(f.lock) * 180, t: 0, life: 3, from: 'wisp', dmg: d0.dmg*(f.damageMul||1) });
          Snd.cast();
        }
        break;
      case 'recover':
        f.t -= dt;
        if (f.t <= 0) f.state = 'chase';
        break;
    }
  }


  function updateCantor(f,dt,d,dx,dy,playing) {
    if(!playing)return;
    const base=foeCombatStats(f),def={...base,speed:base.speed*(f.boundSlow||1)},sees=d<def.aggro&&clearLine(f.x,f.y,G.player.x,G.player.y);
    f.face=Math.atan2(dy,dx);
    if(f.state==='idle'){if(sees){f.state='chase';f.cd=.45;}return;}
    if(f.state==='chase'){
      if(!sees){const way=chaseDir(f);if(!way.lost)moveCircle(f,way.x*def.speed*dt,way.y*def.speed*dt,f.wr);return;}
      if(d<95)moveCircle(f,-dx/d*def.speed*dt,-dy/d*def.speed*dt,f.wr);
      else if(d>220)moveCircle(f,dx/d*def.speed*dt,dy/d*def.speed*dt,f.wr);
      if(f.cd<=0){
        f.state='windup';f.t=def.windup;f.lock=f.face;
        const marks=cantorRites({depth:G.run.depth,origin:f,target:G.player,delay:def.windup,damage:def.dmg*(f.damageMul||1),owner:f.seed});
        G.hazards.push(...fitCantorRites(marks,{origin:f,target:G.player,canSee:clearLine,isFree:(x,y,r)=>!hitsWall(x,y,r),existing:G.hazards}));
        Snd.cast();
      }
    }else if(f.state==='windup'){
      f.t-=dt;if(f.t<=0){f.state='recover';f.t=def.recover;f.cd=def.recover+.35;}
    }else if(f.state==='recover'){f.t-=dt;if(f.t<=0)f.state='chase';}
  }
  function updateHazards(dt) {
    if(G.mode!=='play'){G.hazards=[];return;}
    for(const h of G.hazards){
      const owner=G.foes.find(f=>f.seed===h.owner&&f.alive);
      if(!owner){h.dead=true;continue;}
      h.t+=dt;
      if(!h.hit&&h.t>=h.delay){
        h.hit=true;
        if(hostileRiteContains(h,G.player)&&clearLine(h.x,h.y,G.player.x,G.player.y,4))hurtPlayer(h.damage,owner.x,owner.y);
        burst(h.x,h.y,h.kind==='cantor'?12:8,h.variant==='drowned'?'#8acdd1':h.kind==='cantor'?'#c5a8ef':'#eeb275',70,true);
      }
      if(h.t>=h.life)h.dead=true;
    }
    G.hazards=G.hazards.filter(h=>!h.dead);
  }
  function beginBossRitual(f,attack) {
    f.state='ritual';f.ritualKind=attack;f.t=f.tMax=1.15;
    f.lock=Math.atan2(G.player.y-f.y,G.player.x-f.x);
    if(attack!=='fan'){
      const variant=attack==='furrow'?'cinder':f.variant||'tallow';
      const rites=bossRites(variant,{origin:f,target:G.player,phase:f.phase,owner:f.seed});
      for(const rite of rites)if(!hitsWall(rite.x,rite.y,6))G.hazards.push(rite);
    }
    Snd.cast();
  }

  // Three keepers share readable sweeps; their ritual grammar and pressure differ.
  function updateWarden(f,dt,d,dx,dy,playing) {
    if(!playing)return;
    const def=ENEMY.warden,identity=bossIdentity(f.variant);
    if(f.hp<f.maxHp*.5&&f.phase!==2){
      f.phase=2;banner(identity.phase+'. Watch the floor.',4);
      burst(f.x,f.y,22,identity.color,85,true);G.shake=Math.max(G.shake,4);
    }
    switch(f.state){
      case 'idle':
        if(d<300&&clearLine(f.x,f.y,G.player.x,G.player.y)){f.state='chase';f.cd=.75;banner(identity.name+' · '+identity.title,4);Snd.growl();}
        break;
      case 'chase':{
        f.face=Math.atan2(dy,dx);
        if(d>48){const way=chaseDir(f),speed=def.speed*(f.phase===2?1.18:1)*(f.boundSlow||1)*dt;moveCircle(f,way.x*speed,way.y*speed,f.wr);}
        if(f.cd<=0){
          const next=nextBossAttack(f.variant,f.attackCount||0,{liveAdds:G.foes.filter(x=>x.alive&&x!==f).length,phase:f.phase});f.attackCount=(f.attackCount||0)+1;
          if(next.attack==='call'){f.state='call';f.t=1;}
          else if(next.attack==='snuff'){f.state='snuffWind';f.t=1.1;}
          else if(next.attack==='sweep'){f.state='windup';f.t=f.tMax=next.windup;f.lock=f.face;}
          else beginBossRitual(f,next.attack);
        }
        break;
      }
      case 'windup':
        f.t-=dt;
        if(f.t>.18)f.lock+=angDiff(Math.atan2(dy,dx),f.lock)*Math.min(1,dt*1.5);
        if(f.t<=0){f.state='sweep';f.t=.3;f.did=false;}
        break;
      case 'sweep':
        f.t-=dt;moveCircle(f,Math.cos(f.lock)*120*(f.boundSlow||1)*dt,Math.sin(f.lock)*120*(f.boundSlow||1)*dt,f.wr);
        if(!f.did&&clearLine(f.x,f.y,G.player.x,G.player.y,4)&&d<78&&Math.abs(angDiff(Math.atan2(dy,dx),f.lock))<1.5){f.did=true;hurtPlayer(def.dmg*(f.damageMul||1),f.x,f.y);}
        if(f.t<=0){
          f.combo+=1;
          if(f.phase===2&&f.combo<2){f.state='windup';f.t=f.tMax=.42;}
          else{f.combo=0;f.state='chase';f.cd=f.phase===2?1.15:1.45;}
        }
        break;
      case 'snuffWind':
        f.t-=dt;
        if(f.t<=0){
          f.state='chase';f.cd=1.9;
          for(const torch of G.floor.torches)if(torch.lit&&Math.hypot(torch.x-f.x,torch.y-f.y)<220){torch.lit=false;burst(torch.x,torch.y,6,'#3a3340',40);}
          if(d<230&&clearLine(f.x,f.y,G.player.x,G.player.y)){hurtPlayer(10,f.x,f.y);G.player.snuffed=3;}
          mapDirty=true;Snd.snuff();banner('The Warden snuffs the court. The lamps can be relit.',3);
        }
        break;
      case 'ritual':
        f.t-=dt;
        if(f.t<=0){
          if(f.ritualKind==='fan'){
            const count=f.phase===2?5:3;
            for(let i=0;i<count;i++){const a=f.lock+(i-(count-1)/2)*.2;G.shots.push({x:f.x,y:f.y,vx:Math.cos(a)*160,vy:Math.sin(a)*160,t:0,life:2.7,from:'keeper',dmg:12*(f.damageMul||1)});}
          }
          f.state='chase';f.cd=1.5;
        }
        break;
      case 'call':
        f.t-=dt;
        if(f.t<=0){
          f.state='chase';f.cd=2.6;
          const live=G.foes.filter(x=>x.alive&&x!==f).length;
          const count=Math.min(2,Math.max(0,3-live));
          for(let i=0;i<count;i++){
            const a=f.face+Math.PI+(i?1:-1)*.6,kind=f.variant==='drowned'?(i?'husk':'cantor'):f.variant==='cinder'?(i?'skitter':'sentinel'):'husk';
            const add=spawnFoe(kind,f.x+Math.cos(a)*70,f.y+Math.sin(a)*70);
            if(add){add.state='chase';add.cd=.8;burst(add.x,add.y,10,identity.color,65,true);}
          }
          Snd.growl();syncHud();
        }
        break;
    }
  }

  function updateShots(dt) {
    const p = G.player;
    for (const s of G.shots) {
      if (s.dead) continue;
      s.t += dt;
      if(s.proc==='ember-moth'){const target=G.foes.find(f=>f.alive&&f.seed===s.targetSeed);if(target){const a=Math.atan2(target.y-s.y,target.x-s.x);s.vx=Math.cos(a)*280;s.vy=Math.sin(a)*280;}}
      const nx = s.x + s.vx * dt, ny = s.y + s.vy * dt;
      if (hitsWall(nx, ny, 3)) {
        s.dead = true;
        burst(s.x, s.y, 6, s.from === 'player' ? '#ffcf7a' : '#9a7bd0', 50, true);
        if (s.from === 'player') breakCrackNear(nx, ny);
        continue;
      }
      s.x = nx; s.y = ny;
      if(s.from==='player'&&!s.proc)awakenDiscoveryAt(s.x,s.y,s);
      if (s.from === 'player' && Math.random() < dt * 34) G.parts.push({ x: s.x, y: s.y, vx: rand(-12, 12), vy: rand(-22, -4), t: 0, life: rand(0.25, 0.5), color: Math.random() < 0.5 ? '#ffcf7a' : '#8a8076', size: rand(1.2, 2.4), glow: true });
      if (s.t > s.life) { s.dead = true; continue; }
      if (s.from === 'player') {
        for (const f of G.foes) {
          if (!f.alive) continue;
          if (Math.hypot(f.x - s.x, f.y - s.y) > f.r + 5) continue;
          if(s.spell==='ember' && s.hits.includes(f.seed)) continue;
          if(s.proc){s.dead=true;damageFoe(f,Math.atan2(s.vy,s.vx),1,s.dmg,true);}
          else if(s.spell==='ember') {
            s.hits.push(f.seed);s.pierce-=1;s.dead=s.pierce<=0;
            damageFoe(f,Math.atan2(s.vy,s.vx),1,s.dmg);
            if(f.alive){f.burn=Math.max(f.burn,SPELLS.ember.burn);f.burnT=SPELLS.ember.burnDuration;}
          } else {s.dead=true;damageFoe(f, Math.atan2(s.vy, s.vx));}
          G.hitstop = 0.04;
          break;
        }
      } else if (G.mode === 'play' && Math.hypot(p.x - s.x, p.y - s.y) < 11) {
        s.dead = true;
        hurtPlayer(s.dmg, s.x, s.y);
        G.player.snuffed = Math.max(G.player.snuffed, 2.5);
      }
    }
    G.shots = G.shots.filter((s) => !s.dead);
  }

  function updateThings(dt) {
    for (const d of G.drops) { d.t += dt; d.y += d.vy * dt; d.vy += 150 * dt; if (d.vy > 0 && d.t > 0.3) d.vy = 0; }
    for (const pr of G.props) if (pr.open) pr.t += dt;
    for (const q of G.parts) { q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.92; q.vy *= 0.92; }
    G.parts = G.parts.filter((q) => q.t < q.life);
    G.texts=advanceCombatFeedback(G.texts,dt,{height:G.view.h,showPickups:bannerTimer<=0&&el.bossHud.hidden});
    for (const c of G.corpses) c.t += dt;
    G.corpses = G.corpses.filter((c) => c.kind !== 'wisp' || c.t < c.dur);
    for (const r of G.rings) r.t += dt;
    G.rings = G.rings.filter((r) => r.t < r.life);
    if (G.run && G.run.bossDown && G.run.exitOpen < 1) G.run.exitOpen = Math.min(1, G.run.exitOpen + dt / 1.4);
    // Relics and named things shed sparks, so they read as alive from across a dark room.
    for (const d of G.drops) {
      const tier = RARITY_ORDER.indexOf(d.item.rarity);
      if (tier >= 3 && Math.random() < dt * (tier === 4 ? 9 : 5)) G.parts.push({ x: d.x + rand(-6, 6), y: d.y - rand(0, 30), vx: rand(-6, 6), vy: rand(-46, -18), t: 0, life: rand(0.5, 1.1), color: rarityColor(d.item.rarity), size: rand(1, 2.2), glow: true });
    }
  }

  // ---------------------------------------------------------------- camera and view
  const lightC = document.createElement('canvas');
  const lctx = lightC.getContext('2d');
  const maskC = document.createElement('canvas');
  const mctx = maskC.getContext('2d');

  function reconcileViewport() {
    const w=root.clientWidth||window.innerWidth,h=root.clientHeight||window.innerHeight;
    if(!G.view||G.view.w!==w||G.view.h!==h||G.viewportDpr!==(window.devicePixelRatio||1))resize();
  }
  function resize() {
    const w = root.clientWidth || window.innerWidth, h = root.clientHeight || window.innerHeight;
    G.viewportDpr=window.devicePixelRatio||1;
    // A big tablet at full device resolution is several million pixels a frame, which the
    // light pass cannot afford. Cap the backing store and let it scale.
    const MAX_PIXELS = 2.1e6;
    let dpr = Math.min(2, window.devicePixelRatio || 1);
    if (w * h * dpr * dpr > MAX_PIXELS) dpr = Math.max(1, Math.sqrt(MAX_PIXELS / (w * h)));
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    G.view = { w, h, dpr, scale: gameViewScale(w, h, {camp:!!G.floor?.camp,distance:G.viewDistance}) };
    const lw = Math.max(1, Math.ceil(w / 2)), lh = Math.max(1, Math.ceil(h / 2));
    lightC.width = lw; lightC.height = lh;
    maskC.width = lw; maskC.height = lh;
    if (G.player) snapCamera();
    positionViewPreview();
  }
  function camTarget() {
    const v = G.view, vw = v.w / v.scale, vh = v.h / v.scale, p = G.player;
    const mw = G.floor ? G.floor.w * TILE : vw, mh = G.floor ? G.floor.h * TILE : vh;
    const bossCourt=G.floor&&!G.floor.camp&&G.floor.cells.some(cell=>cell.boss&&cell.bounds&&p.x>=cell.bounds.x&&p.x<=cell.bounds.x+cell.bounds.w&&p.y>=cell.bounds.y&&p.y<=cell.bounds.y+cell.bounds.h);
    return {
      x: vw >= mw ? (mw - vw) / 2 : clamp(p.x + Math.cos(p.face) * 14 - vw / 2, 0, mw - vw),
      y: vh >= mh ? (mh - vh) / 2 : clamp(p.y + Math.sin(p.face) * 10 - vh / 2 - (bossCourt?courtViewBias(v.h,v.scale,G.viewDistance):0), G.floor?.camp?0:-80, mh - vh),
    };
  }
  function snapCamera() { if (!G.player) return; const t = camTarget(); G.cam.x = t.x; G.cam.y = t.y; }
  function updateCamera(dt) { if (!G.player) return; const t = camTarget(), k = Math.min(1, dt * 6); G.cam.x += (t.x - G.cam.x) * k; G.cam.y += (t.y - G.cam.y) * k; }

  // Stable material variation shares the original authored cell coordinates.
  function hash(c, r, n) { const s = Math.sin(c * 127.1 + r * 311.7 + n * 74.7) * 43758.5453; return s - Math.floor(s); }

  // ---------------------------------------------------------------- drawing
  function drawShadowEllipse(x, y, rx) { ctx.fillStyle = 'rgba(0,0,0,0.42)'; ctx.beginPath(); ctx.ellipse(x, y + 5, rx, rx * 0.55, 0, 0, 6.28); ctx.fill(); }

  // Illustrated anatomy keeps the original world anchors and collision geometry.
  function spriteFrameByProgress(name, progress) {
    return Math.min(SPR_info(name).frames - 1, Math.floor(clamp(progress, 0, 0.999) * SPR_info(name).frames));
  }
  function playerSprite() {
    const p = G.player;
    if (G.mode === 'dead') return { name: 'lamp.dead', frame: spriteFrameByProgress('lamp.dead', (1.4 - G.endTimer) / 0.8), progress:(1.4-G.endTimer)/.8 };
    if (p.dodgeT >= 0) return { name: 'lamp.dodge', frame: spriteFrameByProgress('lamp.dodge', p.dodgeT / 0.26), progress:p.dodgeT/.26 };
    if (p.swingT >= 0) return { name: 'lamp.strike', frame: spriteFrameByProgress('lamp.strike', p.swingT / G.stats.swing), progress:p.swingT/G.stats.swing };
    if (p.hitFlash > 0) return { name: 'lamp.hurt', frame: spriteFrameByProgress('lamp.hurt', 1 - p.hitFlash / 0.2), progress:1-p.hitFlash/.2 };
    const mv = input.move(), walking = Math.hypot(mv.x, mv.y) > 0.05;
    const name = walking ? 'lamp.walk' : 'lamp.idle';
    return { name, frame: SPR_frameAt(name, reducedMotion ? 0 : walking ? p.step : G.time), time:reducedMotion?0:walking?p.step:G.time };
  }
  function foeSprite(f) {
    let action = 'idle', progress = null;
    const d = ENEMY[f.kind];
    if (f.kind === 'warden') {
      if (f.state === 'windup') { action = 'sweepwind'; progress = 1 - f.t / (f.tMax || 0.68); }
      else if (f.state === 'sweep') { action = 'sweep'; progress = 1 - f.t / 0.3; }
      else if (f.state === 'snuffWind') { action = 'snuff'; progress = 1 - f.t / 1.1; }
      else if (f.state === 'call') { action = 'call'; progress = 1 - f.t; }
      else if (f.state === 'ritual') { action='snuff';progress=1-f.t/(f.tMax||1.15); }
      else if (f.state === 'chase') action = 'move';
    } else {
      if (f.state === 'windup') { action = 'windup'; progress = 1 - f.t / d.windup; }
      else if (f.state === 'strike') { action = 'strike'; progress = 1 - f.t / d.strike; }
      else if (f.kind === 'wisp' && f.state === 'recover' && f.t > d.recover - 0.2) { action = 'strike'; progress = (d.recover - f.t) / 0.2; }
      else if (f.state === 'stagger') { action = 'hurt'; progress = 1 - f.t / (f.heavy ? 0.34 : 0.14); }
      else if (f.state === 'chase') action = 'move';
    }
    const prefix = f.kind === 'warden' ? SPR_wardenPrefix(f.variant,f.phase) : f.kind;
    const name = prefix + '.' + action;
    return { name, frame: progress === null ? SPR_frameAt(name, reducedMotion ? 0 : G.time + f.seed) : spriteFrameByProgress(name, progress), progress:progress===null?undefined:progress,time:reducedMotion?0:G.time+f.seed };
  }
  function drawPlayer() {
    const p = G.player, s = G.stats, sprite = playerSprite();
    if(!G.floor.camp)drawGloamCastShadow(ctx,p.x,p.y,gloamSanctuaryLights(G.floor,torchLightOrigin));
    drawShadowEllipse(p.x, p.y, 9);
    if (p.dodgeT >= 0) ctx.globalAlpha = 0.6;
    else if (p.inv > 0 && Math.floor(p.inv * 20) % 2 === 0) ctx.globalAlpha = 0.45;
    if (G.mode !== 'dead') drawWeapon(p, s, Math.sin(p.step * 14) * 0.8);
    drawIllustratedActor(ctx, sprite.name, sprite.frame, p.x, p.y, { unit: 1, angle: p.face, time:sprite.time, progress:sprite.progress, flash: p.hitFlash > 0, equipment: G.save.equipped });
    ctx.globalAlpha = 1;
  }

  // Four weapons, four motions. `k` runs 0..1 over the swing and the blow lands at 0.3.
  function drawWeapon(p, s, bob) {
    const wcol = rarityColor(s.rarity);
    const swinging = p.swingT >= 0;
    const k = swinging ? clamp(p.swingT / s.swing, 0, 1) : 0;
    const aim = swinging ? p.swingAim : p.face;
    const cy = p.y + bob;
    const pt = (a, r) => [p.x + Math.cos(a) * r, cy + Math.sin(a) * r];
    const line = (a0, r0, a1, r1, col, w) => { const A = pt(a0, r0), B = pt(a1, r1); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke(); };
    ctx.lineCap = 'round';
    if (s.base === 'knife') {
      // A jab that flicks across the aim, alternating sides: out fast, back fast.
      const side = p.swingSide || 1;
      const out = swinging ? (k < 0.3 ? k / 0.3 : 1 - (k - 0.3) / 0.7) : 0;
      const e = 1 - (1 - out) * (1 - out);
      const a = swinging ? aim + side * 0.6 * (1 - 2 * clamp(k / 0.45, 0, 1)) : p.face + 0.9;
      const r0 = 6 + e * (s.reach - 20);
      if (swinging && k < 0.65) {
        const fade = 1 - k / 0.65, from = aim + side * 0.6;
        ctx.strokeStyle = `rgba(236,242,246,${0.8 * fade})`; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.arc(p.x, cy, s.reach - 2, Math.min(from, a), Math.max(from, a)); ctx.stroke();
        line(aim, 9, aim, s.reach + 5, `rgba(236,242,246,${0.3 * fade})`, 1);
      }
      const hand=pt(a,r0-3);drawIllustratedHeldItem(ctx,G.save.equipped.weapon||{base:s.base,slot:'weapon',rarity:s.rarity},hand[0],hand[1],a,s.blade+5);
      return;
    }
    if (s.base === 'glaive') {
      // One long sweep through the whole arc, with the blade's wake hanging behind it.
      const kk = clamp(k / 0.5, 0, 1), e = 1 - (1 - kk) ** 3;
      const a0 = aim - s.arc / 2, a = swinging ? a0 + s.arc * e : p.face + 0.75;
      if (swinging) {
        const fade = 1 - clamp((k - 0.4) / 0.6, 0, 1), rgb = s.burn > 0 ? '255,154,61' : '196,214,228', N = 8;
        for (let i = 0; i < N; i++) {
          const b0 = a0 + (a - a0) * (i / N), b1 = a0 + (a - a0) * ((i + 1) / N) + 0.02, u = (i + 1) / N;
          ctx.fillStyle = `rgba(${rgb},${0.55 * fade * u * u})`;
          ctx.beginPath(); ctx.arc(p.x, cy, s.reach, b0, b1); ctx.arc(p.x, cy, s.reach * (0.92 - 0.42 * u), b1, b0, true); ctx.closePath(); ctx.fill();
        }
        ctx.strokeStyle = `rgba(255,255,255,${0.75 * fade})`; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(p.x, cy, s.reach, Math.max(a0, a - 0.8), a); ctx.stroke();
      }
      const tip = swinging ? s.reach : 9 + s.blade;
      const hand=pt(a+Math.PI,7);drawIllustratedHeldItem(ctx,G.save.equipped.weapon||{base:s.base,slot:'weapon',rarity:s.rarity},hand[0],hand[1],a,(tip+7)*.76);
      return;
    }
    if (s.base === 'maul') {
      // Hauled up behind the shoulder, then brought down. The ground answers.
      const L = 7 + s.blade;
      let a = p.face + 2.3, len = L * 0.8;
      if (swinging) {
        if (k < 0.18) { const u = k / 0.18; a = aim + 2.3 + 0.4 * u; len = L * (1 - 0.35 * u); }
        else if (k < 0.3) { const u = ((k - 0.18) / 0.12) ** 2; a = aim + 2.7 * (1 - u); len = L * 0.65 + (s.reach - L * 0.65) * u; }
        else { a = aim; len = s.reach - (s.reach - L) * clamp((k - 0.65) / 0.35, 0, 1); }
        if (k >= 0.16 && k < 0.5) {
          const fade = 1 - (k - 0.16) / 0.34;
          ctx.fillStyle = `rgba(255,154,61,${0.34 * fade})`;
          ctx.beginPath(); ctx.arc(p.x, cy, s.reach, aim, Math.max(a, aim) + 0.001); ctx.arc(p.x, cy, s.reach * 0.5, Math.max(a, aim) + 0.001, aim, true); ctx.closePath(); ctx.fill();
        }
        if (k >= 0.3) {
          const u = (k - 0.3) / 0.7, fade = 1 - u, grow = Math.min(1, u * 2.4);
          ctx.strokeStyle = `rgba(255,170,90,${0.7 * fade})`; ctx.lineWidth = 6 * fade + 1;
          ctx.beginPath(); ctx.arc(p.x, cy, s.reach * (0.5 + 0.62 * grow), aim - s.arc / 2, aim + s.arc / 2); ctx.stroke();
          const I = pt(aim, s.reach * 0.88);
          ctx.strokeStyle = `rgba(12,9,7,${0.7 * fade})`; ctx.lineWidth = 1.3; ctx.beginPath();
          for (let i = 0; i < 6; i++) { const ca = aim + (i - 2.5) * 0.62; ctx.moveTo(I[0], I[1]); ctx.lineTo(I[0] + Math.cos(ca) * 15 * grow, I[1] + Math.sin(ca) * 15 * grow); }
          ctx.stroke();
        }
      }
      const hand=pt(a,2);drawIllustratedHeldItem(ctx,G.save.equipped.weapon||{base:s.base,slot:'weapon',rarity:s.rarity},hand[0],hand[1],a,len);
      return;
    }
    // Censer: whirled most of a turn on its chain, then let go.
    const L = 17;
    let a = p.face + 1.1 + (reducedMotion ? 0 : Math.sin(G.time * 2.4) * 0.25), r = L - 4;
    if (swinging) {
      r = L + 4;
      a = k < 0.3 ? aim - 5.2 * (1 - k / 0.3) : aim + 1.5 * (1 - Math.exp(-(k - 0.3) * 6));
      if (k < 0.36) {
        ctx.strokeStyle = 'rgba(255,207,122,0.4)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(p.x, cy, r, a - 1.5, a); ctx.stroke();
      }
    }
    const H = pt(a, 6), C = pt(a, r);
    drawIllustratedHeldItem(ctx,G.save.equipped.weapon||{base:s.base,slot:'weapon',rarity:s.rarity},H[0],H[1],a,r-2);

  }

  // A hit shoves the body back along the blow and squashes it for a moment.
  function drawFoe(f) {
    // Match the warning/eye visibility rule: a wall-blocked living figure and
    // its cast shadow cannot leak through the residual darkness composite.
    if(!clearLine(G.player.x,G.player.y,f.x,f.y,6))return;
    const rc = reducedMotion ? 0 : f.recoil;
    if (rc <= 0.01) { drawFoeBody(f); return; }
    ctx.save();
    ctx.translate(f.x + Math.cos(f.hitAng) * 5 * rc, f.y + Math.sin(f.hitAng) * 5 * rc);
    ctx.rotate(f.hitAng); ctx.scale(1 - 0.26 * rc, 1 + 0.2 * rc); ctx.rotate(-f.hitAng);
    ctx.translate(-f.x, -f.y);
    drawFoeBody(f);
    ctx.restore();
  }

  // What each enemy leaves behind, played out over its last moment and then left on the floor.
  function drawEliteNameplate(foe) {
    const mark=eliteVisual(foe.elite,{baseName:foe.kind[0].toUpperCase()+foe.kind.slice(1),light:lightAt(foe.x,foe.y)});
    if(!mark)return;
    ctx.save();ctx.strokeStyle=mark.color;ctx.globalAlpha=.66+mark.pressure*.18;ctx.lineWidth=1.2;
    ctx.beginPath();ctx.ellipse(foe.x,foe.y+5,foe.r+5,(foe.r+5)*.5,0,0,Math.PI*2);ctx.stroke();
    ctx.globalAlpha=1;ctx.font='8px Georgia, serif';ctx.textAlign='center';ctx.lineWidth=2.6;ctx.strokeStyle='#08070b';
    ctx.strokeText(foe.name||mark.nameplate,foe.x,foe.y-30);ctx.fillStyle=mark.color;ctx.fillText(foe.name||mark.nameplate,foe.x,foe.y-30);ctx.restore();
  }

  function eliteMarkerVisible(foe) {
    const player=G.player;
    return !!(player&&foe.alive&&foe.elite&&Math.hypot(foe.x-player.x,foe.y-player.y)<330&&clearLine(player.x,player.y,foe.x,foe.y)&&(foe.eliteSeen||lightAt(foe.x,foe.y)>.06));
  }

  function drawCorpse(c) {
    const name = (c.kind==='warden'?SPR_wardenPrefix(c.variant):c.kind) + '.death';
    const k = clamp(c.t / c.dur, 0, 1);
    const drift = c.kind === 'skitter' ? 12 : c.kind === 'husk' ? 7 : 0;
    drawIllustratedActor(ctx, name, spriteFrameByProgress(name, k), c.x + Math.cos(c.ang) * drift * k, c.y + Math.sin(c.ang) * drift * k, { unit: 1, angle: c.face,progress:k });
  }

  function drawFoeTelegraph(f) {
    const d0 = foeCombatStats(f);
    // Danger shapes retain their original geometry and timing underneath the authored figures.
    if(f.kind==='warden'&&f.state==='ritual'&&f.ritualKind==='fan')drawCombatTelegraph(ctx,{kind:'boss-ray',x:f.x,y:f.y,angle:f.lock,progress:1-f.t/(f.tMax||1.15),radius:432,arc:f.phase===2?1:.6,variant:f.variant});
    if (f.kind === 'sentinel' && f.state === 'windup') drawCombatTelegraph(ctx,{kind:'sentinel',x:f.x,y:f.y,angle:f.lock,progress:1-f.t/d0.windup,radius:92,arc:d0.arc});
    if (f.kind === 'wisp' && f.state === 'windup') {
      const k = clamp(1 - f.t / d0.windup, 0, 1), fy = Math.sin((f.bob || 0) * 2.4) * 3;
      // A narrow dark under-stroke separates the locked line from warm floors,
      // with exactly the existing range, timing and reveal gates.
      ctx.strokeStyle = 'rgba(5,3,10,.8)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(f.x, f.y + fy); ctx.lineTo(f.x + Math.cos(f.lock) * 240 * k, f.y + fy + Math.sin(f.lock) * 240 * k); ctx.stroke();
      ctx.strokeStyle = `rgba(190,140,255,${0.25 + 0.5 * k})`; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(f.x, f.y + fy); ctx.lineTo(f.x + Math.cos(f.lock) * 240 * k, f.y + fy + Math.sin(f.lock) * 240 * k); ctx.stroke();
    }
    if (f.kind === 'warden') {
      if (f.state === 'windup') {
        const k = clamp(1 - f.t / (f.tMax || 0.68), 0, 1);
        drawCombatTelegraph(ctx,{kind:'melee',x:f.x,y:f.y,angle:f.lock,progress:k,radius:110,arc:3});
      }
      if (f.state === 'snuffWind') {
        const k = clamp(1 - f.t / 1.1, 0, 1);
        ctx.strokeStyle = `rgba(120,90,180,${0.3 + 0.5 * k})`; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(f.x, f.y, 220 * k, 0, 6.28); ctx.stroke();
      }
      if (f.state === 'call') {
        const k = clamp(1 - f.t, 0, 1);
        ctx.strokeStyle = `rgba(255,154,61,${0.4 * k})`; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(f.x, f.y, 70, 0, 6.28 * k); ctx.stroke();
      }
    } else if (!['wisp','cantor','sentinel'].includes(f.kind) && f.state === 'windup') {
      const k = clamp(1 - f.t / d0.windup, 0, 1), reach = d0.reach + d0.lunge * d0.strike;
      drawCombatTelegraph(ctx,{kind:'melee',x:f.x,y:f.y,angle:f.lock,progress:k,radius:reach,arc:d0.arc});
    }
  }

  function drawFoeBody(f) {
    if(f.kind==='sentinel'&&['idle','chase'].includes(f.state))drawSentinelGuard(ctx,f);
    drawGloamCastShadow(ctx,f.x,f.y,[{x:G.player.x+8,y:G.player.y-8,r:playerLight()},...gloamSanctuaryLights(G.floor,torchLightOrigin)],{width:f.kind==='warden'?17:8,height:f.kind==='warden'?40:23});
    drawShadowEllipse(f.x, f.y + (f.kind === 'wisp' ? 6 : 0), f.kind === 'warden' ? 20 : f.kind === 'skitter' || f.kind === 'wisp' ? 7 : 10);
    const sprite = foeSprite(f);
    const face = ['windup', 'strike', 'sweep'].includes(f.state) ? f.lock : f.face;
    drawIllustratedActor(ctx, sprite.name, sprite.frame, f.x, f.y, { unit: 1, angle: face, time:sprite.time, progress:sprite.progress, flash: f.flash > 0 });
    if (f.kind === 'warden') {
      const bar = clamp(f.hp / f.maxHp, 0, 1);
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(f.x - 26, f.y - 34, 52, 5);
      ctx.fillStyle = f.phase === 2 ? '#ff6a3a' : '#c2451c'; ctx.fillRect(f.x - 25, f.y - 33, 50 * bar, 3);
    }
  }

  function foeEyes(f) {
    const hot = f.state === 'windup' || f.state === 'strike' || f.state === 'sweep';
    const fx = Math.cos(f.face), fy = Math.sin(f.face);
    const sep = f.kind === 'warden' ? 5 : f.kind === 'skitter' ? 2 : 2.6;
    const fwd = f.kind === 'warden' ? 12 : 5;
    const col = f.kind === 'wisp' ? '#c9a6ff' : f.kind === 'skitter' ? '#9effc8' : '#ff5a2a';
    return [-1, 1].map((s) => ({
      x: f.x + fx * fwd + Math.cos(f.face + 1.57) * sep * s,
      y: f.y + fy * fwd + Math.sin(f.face + 1.57) * sep * s,
      hot, col, size: f.kind === 'warden' ? 2.4 : 1.15,
    }));
  }

  function drawTorch(t) { drawIllustratedTorch(ctx,t,reducedMotion?0:G.time); }
  function drawProp(pr) { drawIllustratedProp(ctx,pr,reducedMotion?0:G.time); }

  function drawDrop(d) {
    drawIllustratedWorldItem(ctx,d.item,d.x,d.y,G.time,{age:d.t});
  }

  // The stair out: a stone-framed well with steps climbing away into daylight. It is barred until
  // the Warden is down, so you can see where you are going before you are allowed to.
  function drawExit() {
    if(G.floor.exit)drawIllustratedAscent(ctx,G.floor.exit,G.run?.exitOpen||0,G.time);
  }

  function squaredDistanceToSegment(x, y, ax, ay, bx, by) {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(ax) || !Number.isFinite(ay) || !Number.isFinite(bx) || !Number.isFinite(by)) return Infinity;
    const dx = bx - ax, dy = by - ay, lengthSquared = dx * dx + dy * dy;
    if (!Number.isFinite(lengthSquared)) return Infinity;
    const t = lengthSquared > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / lengthSquared)) : 0;
    const ex = x - (ax + t * dx), ey = y - (ay + t * dy);
    return ex * ex + ey * ey;
  }

  function castLight(x, y, radius, alpha, warm, col) {
    const v = G.view;
    const sx = (x - camX) * v.scale, sy = (y - camY) * v.scale, r = radius * v.scale;
    if (sx + r < 0 || sy + r < 0 || sx - r > v.w || sy - r > v.h) return null;
    const hw = lightC.width / v.w;
    const bx = Math.max(0, Math.floor((sx - r) * hw)), by = Math.max(0, Math.floor((sy - r) * hw));
    const bw = Math.min(lightC.width, Math.ceil((sx + r) * hw)) - bx;
    const bh = Math.min(lightC.height, Math.ceil((sy + r) * hw)) - by;
    if (bw <= 0 || bh <= 0) return null;
    mctx.setTransform(1, 0, 0, 1, 0, 0);
    mctx.clearRect(bx, by, bw, bh);
    mctx.setTransform(hw, 0, 0, hw, 0, 0);
    const g = mctx.createRadialGradient(sx, sy, r * 0.1, sx, sy, r);
    g.addColorStop(0, `rgba(0,0,0,${alpha})`);
    g.addColorStop(0.50, `rgba(0,0,0,${alpha * 0.94})`);
    g.addColorStop(0.78, `rgba(0,0,0,${alpha * 0.28})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    mctx.fillStyle = g;
    mctx.fillRect(sx - r, sy - r, r * 2, r * 2);
    mctx.globalCompositeOperation = 'destination-out';
    mctx.fillStyle = '#000';
    const D = radius * 2.2;
    const r2 = (radius + 48) * (radius + 48);
    for (const e of G.edges) {
      // Merged walls can reach the lamp even when their midpoint is far away.
      if (squaredDistanceToSegment(x, y, e[0], e[1], e[2], e[3]) > r2) continue;
      const ax = e[0] - x, ay = e[1] - y, bx2 = e[2] - x, by2 = e[3] - y;
      const la = Math.hypot(ax, ay) || 0.001, lb = Math.hypot(bx2, by2) || 0.001;
      mctx.beginPath();
      mctx.moveTo((x + ax + (ax / la) * 15 - camX) * v.scale, (y + ay + (ay / la) * 15 - camY) * v.scale);
      mctx.lineTo((x + bx2 + (bx2 / lb) * 15 - camX) * v.scale, (y + by2 + (by2 / lb) * 15 - camY) * v.scale);
      mctx.lineTo((x + bx2 + (bx2 / lb) * D - camX) * v.scale, (y + by2 + (by2 / lb) * D - camY) * v.scale);
      mctx.lineTo((x + ax + (ax / la) * D - camX) * v.scale, (y + ay + (ay / la) * D - camY) * v.scale);
      mctx.closePath();
      mctx.fill();
    }
    mctx.globalCompositeOperation = 'source-over';
    lctx.setTransform(1, 0, 0, 1, 0, 0);
    lctx.globalCompositeOperation = 'destination-out';
    lctx.drawImage(maskC, bx, by, bw, bh, bx, by, bw, bh);
    return { sx, sy, r, warm, col };
  }

  // Height, width and strength of the pillar of light over a drop, by rarity. Worn gets none.
  const BEAM = { fine: [28, 5, 0.26], rare: [66, 7, 0.4], relic: [106, 9, 0.5], named: [152, 12, 0.6] };

  // At most this many lights are cast in a frame; the nearest ones win.
  const LIGHT_BUDGET = 9;

  let camX = 0, camY = 0;
  function render() {
    const v = G.view, p = G.player, s = v.scale * v.dpr;
    if (!p || !G.floor) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#07060b'; ctx.fillRect(0, 0, canvas.width, canvas.height); return; }
    let shx = 0, shy = 0;
    if (G.shake > 0 && !reducedMotion) { shx = rand(-1, 1) * G.shake; shy = rand(-1, 1) * G.shake; }
    camX = G.cam.x + shx / v.scale; camY = G.cam.y + shy / v.scale;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#07060b'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'low';
    ctx.setTransform(s, 0, 0, s, -camX * s, -camY * s);

    // visible tiles only
    const f = G.floor;
    const sceneBounds={x:camX,y:camY,w:v.w/v.scale,h:v.h/v.scale};
    const protectedPoints=[...G.hazards,...G.zones,...G.drops,...G.foes.filter(foe=>foe.alive)];
    const architecture=f.camp?[]:cathedralArchitectureEntries(f,{bounds:sceneBounds,player:p,time:G.time,protectedPoints});
    const foregroundCathedral=!f.camp&&(f.depth||1)===1;
    const foregroundArchIds=architecture.map(entry=>entry.id);
    const pierTiles=new Set(architecture.filter(entry=>entry.kind==='pier').map(entry=>`${Math.floor(entry.x/TILE)},${Math.floor((entry.y+5)/TILE)-1}`));
    const cracks = [];
    const c0 = Math.max(0, Math.floor(camX / TILE) - 1), c1 = Math.min(f.w - 1, Math.ceil((camX + v.w / v.scale) / TILE));
    const r0 = Math.max(0, Math.floor(camY / TILE) - 1), r1 = Math.min(f.h - 1, Math.ceil((camY + v.h / v.scale) / TILE) + 1);
    for(let r=r0;r<=r1;r++)for(let c=c0;c<=c1;c++){
      const tile=f.tiles[r*f.w+c];
      const paintedTile=tile===T.PILLAR&&pierTiles.has(`${c},${r}`)?T.FLOOR:tile;
      drawIllustratedTile(ctx,paintedTile,c,r,{theme:f.camp?'camp':f.theme,neighbours:{south:f.tiles[(r+1)*f.w+c]}});
      if(tile===T.CRACK)cracks.push(c,r);
    }

    if(G.floor.camp) drawSanctuary(ctx,reducedMotion?0:G.time,{portalActive:!!G.vault,layered:true,bounds:sceneBounds,player:p});
    else {
      drawRegionScenery(ctx,G.floor,G.time,{bounds:sceneBounds,foregroundCathedral,foregroundArchIds});
      drawCathedralUnderlays(ctx,G.floor,{bounds:sceneBounds});
    }
    const flick = (seed) => (reducedMotion ? 1 : 1 + 0.045 * Math.sin(G.time * 11 + seed) + 0.03 * Math.sin(G.time * 23.7 + seed * 2));
    for (const t of f.torches) drawTorch(t, flick(t.x * 0.05));
    drawExit();
    for (const c of G.corpses) drawCorpse(c);
    for (const r of G.rings) {
      if (r.t < 0) continue;
      const u = r.t / r.life;
      ctx.strokeStyle = hexA(r.col, 0.8 * (1 - u)); ctx.lineWidth = 2.4 * (1 - u) + 0.4;
      ctx.beginPath(); ctx.ellipse(r.x, r.y + 2, r.r * u, r.r * u * 0.6, 0, 0, 6.28); ctx.stroke();
    }
    for(const z of G.zones){ctx.save();ctx.strokeStyle='#c3a0f0';ctx.fillStyle='rgba(130,80,180,.12)';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(z.x,z.y,z.r,z.r*.7,0,0,Math.PI*2);ctx.fill();ctx.stroke();for(let i=0;i<6;i++){const a=i*Math.PI/3;ctx.beginPath();ctx.moveTo(z.x+Math.cos(a)*z.r,z.y+Math.sin(a)*z.r*.7);ctx.lineTo(z.x+Math.cos(a+2.1)*z.r,z.y+Math.sin(a+2.1)*z.r*.7);ctx.stroke();}ctx.restore();}
    for (const d of G.drops) drawDrop(d);
    const ents = G.foes.filter((x) => x.alive).map((x) => ({ y: x.y, f: x }));
    ents.push({ y: p.y, me: true });
    for(const prop of G.props)ents.push({y:prop.y,prop});
    for(const arch of architecture)ents.push({y:arch.sortY,arch});
    if(f.camp)for(const structure of sanctuaryStructureEntries(f,{bounds:sceneBounds,player:p}))ents.push({y:structure.sortY,structure});
    ents.sort((a, b) => a.y - b.y);
    for (const e of ents) { if (e.me) drawPlayer(); else if(e.structure)drawSanctuaryStructure(ctx,e.structure,{player:p,time:reducedMotion?0:G.time});else if(e.arch)drawCathedralArchitecture(ctx,e.arch,{player:p,time:G.time,reducedMotion,protectedPoints});else if(e.prop)drawProp(e.prop);else drawFoe(e.f); }
    // Threat tells remain legible across foreground architecture and bodies.
    for(const hazard of G.hazards){drawCombatTelegraph(ctx,{kind:hazard.kind==='cantor'?'cantor':'boss-ring',x:hazard.x,y:hazard.y,radius:hazard.r,innerRadius:hazard.inner||0,progress:clamp(hazard.t/hazard.delay,0,1),variant:hazard.variant||'tallow',active:hazard.t>=hazard.delay});}
    for (const sh of G.shots) {
      if(sh.proc==='ember-moth'){const flap=Math.sin(G.time*26)*3;ctx.fillStyle='#e8b359';ctx.beginPath();ctx.moveTo(sh.x,sh.y);ctx.lineTo(sh.x-6,sh.y-4-flap);ctx.lineTo(sh.x-4,sh.y+4);ctx.moveTo(sh.x,sh.y);ctx.lineTo(sh.x+6,sh.y-4-flap);ctx.lineTo(sh.x+4,sh.y+4);ctx.fill();}
      ctx.fillStyle = sh.from === 'player' ? '#ffcf7a' : '#b58cf0';
      ctx.beginPath(); ctx.arc(sh.x, sh.y, sh.from === 'player' ? 3.6 : 5, 0, 6.28); ctx.fill();
      if (sh.from === 'player') { ctx.fillStyle = '#fff3d6'; ctx.beginPath(); ctx.arc(sh.x, sh.y, 1.6, 0, 6.28); ctx.fill(); }
    }
    for (const q of G.parts) {
      if (q.glow) continue;
      ctx.globalAlpha = 1 - q.t / q.life; ctx.fillStyle = q.color; ctx.beginPath();ctx.arc(q.x,q.y,q.size*.5,0,Math.PI*2);ctx.fill();
    }
    ctx.globalAlpha = 1;

    // ---- darkness, with shadows
    lctx.setTransform(1, 0, 0, 1, 0, 0);
    lctx.globalCompositeOperation = 'source-over';
    lctx.fillStyle = GLOAM_EXPOSURE.shadow;
    lctx.fillRect(0, 0, lightC.width, lightC.height);
    const glows = [];
    const pl = castLight(p.x, p.y, playerLight(), 1, 1);
    if (pl) glows.push(pl);
    const others = gloamSanctuaryLights(f,torchLightOrigin);
    const keeperCourt=(f.cells||[]).find(cell=>cell.boss&&Math.hypot(cell.centre.x*TILE-p.x,cell.centre.y*TILE-p.y)<340);
    if(keeperCourt&&clearLine(p.x,p.y,keeperCourt.centre.x*TILE,keeperCourt.centre.y*TILE))others.push({x:keeperCourt.centre.x*TILE,y:keeperCourt.centre.y*TILE,r:170,a:.22,warm:0,col:f.region?.palette?.glow||'#dfbc86'});
    for(const z of G.zones) others.push({x:z.x,y:z.y,r:z.r+20,a:.7,warm:0,col:'#b68ce2'});
    if(G.mode!=='dead'&&p.ward?.until>G.time)others.push({x:p.x,y:p.y,r:75,a:.8,warm:1});
    for (const d of G.drops) {
      const gr = rarityGlow(d.item.rarity);
      if (gr) others.push({ x: d.x, y: d.y, r: gr + Math.sin(G.time * 3 + d.x) * 3, a: 0.8, warm: 0, col: rarityColor(d.item.rarity) });
    }
    for (const pr of G.props) if (pr.kind === 'oil'||pr.kind==='gold') others.push({ x: pr.x, y: pr.y, r: 34, a: 0.7, warm: 1 });
    for (const sh of G.shots) others.push({ x: sh.x, y: sh.y, r: 34, a: 0.7, warm: sh.from === 'player' ? 1 : 0, col: sh.from === 'player' ? '#ffcf7a' : '#9a7bd0' });
    for (const c of G.corpses) {
      if (c.t >= c.dur) continue;
      const k = c.t / c.dur;
      if (c.kind === 'wisp') others.push({ x: c.x, y: c.y, r: 20 + 70 * Math.sin(Math.PI * k), a: 0.85, warm: 0, col: '#9a7bd0' });
      else if (c.kind === 'warden') others.push({ x: c.x, y: c.y, r: 40 + 120 * (1 - k), a: 0.9, warm: 1 });
      else if (c.kind === 'husk') others.push({ x: c.x, y: c.y, r: 30 * (1 - k) + 6, a: 0.6, warm: 1 });
    }
    if (f.exit && G.run.exitOpen > 0) others.push({ x: f.exit.x, y: f.exit.y, r: 120 * G.run.exitOpen, a: 0.95, warm: 1, col: '#ffe9c0', priority:-1 });
    const mid = { x: camX + v.w / v.scale / 2, y: camY + v.h / v.scale / 2 };
    for (const o of selectGloamLights(others,mid,LIGHT_BUDGET,sceneBounds)) {
      const g = castLight(o.x, o.y, o.r, o.a, o.warm, o.col);
      if (g) glows.push(g);
    }
    lctx.globalCompositeOperation = 'source-over';

    ctx.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
    // warm bloom over the lit areas
    ctx.globalCompositeOperation = 'lighter';
    for (const g of glows) {
      const grd = ctx.createRadialGradient(g.sx, g.sy, 0, g.sx, g.sy, g.r);
      const col = g.col || '#dc9b58';
      grd.addColorStop(0, hexA(col, g.warm ? GLOAM_EXPOSURE.warmBloom : GLOAM_EXPOSURE.coolBloom));
      grd.addColorStop(1, hexA(col, 0));
      ctx.fillStyle = grd; ctx.fillRect(g.sx - g.r, g.sy - g.r, g.r * 2, g.r * 2);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = G.floor.camp ? 0.12 : GLOAM_EXPOSURE.darkness;
    ctx.drawImage(lightC, 0, 0, v.w, v.h);
    ctx.globalAlpha = 1;

    // Architecture remains faintly legible; this pass contains no creatures or treasure.
    if(!f.camp){
      ctx.setTransform(s,0,0,s,-camX*s,-camY*s);ctx.globalAlpha=GLOAM_EXPOSURE.rememberedStone;
      for(let r=r0;r<=r1;r++)for(let c=c0;c<=c1;c++){
        const i=r*f.w+c;
        if(!G.seen[i]&&!(c>0&&G.seen[i-1])&&!(c+1<f.w&&G.seen[i+1])&&!(r>0&&G.seen[i-f.w])&&!(r+1<f.h&&G.seen[i+f.w]))continue;
        const tile=f.tiles[i];
        const paintedTile=tile===T.PILLAR&&pierTiles.has(`${c},${r}`)?T.FLOOR:tile;
        if(tile!==T.ROCK)drawIllustratedTile(ctx,paintedTile,c,r,{theme:f.theme,neighbours:{south:f.tiles[i+f.w]}});
      }
      ctx.globalAlpha=GLOAM_EXPOSURE.rememberedScenery;drawRegionScenery(ctx,f,G.time,{bounds:sceneBounds,remembered:true,seen:G.seen,foregroundCathedral,foregroundArchIds});
      ctx.globalAlpha=1;ctx.setTransform(v.dpr,0,0,v.dpr,0,0);
    }
    ctx.setTransform(s,0,0,s,-camX*s,-camY*s);
    for(const h of G.hazards)if(Math.hypot(h.x-p.x,h.y-p.y)<330&&clearLine(p.x,p.y,h.x,h.y,6))drawCombatTelegraph(ctx,{kind:h.kind==='cantor'?'cantor':'boss-ring',x:h.x,y:h.y,radius:h.r,innerRadius:h.inner||0,progress:clamp(h.t/h.delay,0,1),variant:h.variant||'tallow',active:h.t>=h.delay,opacity:.8});
    if(f.camp)drawSanctuaryLabels(ctx,{bounds:sceneBounds,portalActive:!!G.vault,player:p});
    for(const foe of G.foes) {
      if(foe.alive&&Math.hypot(foe.x-p.x,foe.y-p.y)<330&&clearLine(p.x,p.y,foe.x,foe.y,6))drawFoeTelegraph(foe);
      if(eliteMarkerVisible(foe))drawEliteNameplate(foe);
    }
    ctx.setTransform(v.dpr,0,0,v.dpr,0,0);
    // ---- what shows through the dark
    const toS = (wx, wy) => [(wx - camX) * v.scale, (wy - camY) * v.scale];
    const u = v.scale;
    ctx.globalCompositeOperation = 'lighter';
    // A pillar of light over anything better than worn: taller, wider and brighter by rarity.
    for (const d of G.drops) {
      const b = BEAM[d.item.rarity];
      if (!b) continue;
      const [x, y] = toS(d.x, d.y);
      if (x < -40 || x > v.w + 40 || y < -10 || y - b[0] * u > v.h) continue;
      const col = rarityColor(d.item.rarity);
      const pulse = reducedMotion ? 1 : 0.84 + 0.16 * Math.sin(G.time * 4 + d.x);
      const hgt = b[0] * u * clamp(d.t / 0.4, 0, 1), wid = b[1] * u;
      let g = ctx.createLinearGradient(0, y, 0, y - hgt);
      g.addColorStop(0, hexA(col, b[2] * pulse)); g.addColorStop(1, hexA(col, 0));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(x - wid * 0.5, y); ctx.lineTo(x + wid * 0.5, y); ctx.lineTo(x + wid * 0.2, y - hgt); ctx.lineTo(x - wid * 0.2, y - hgt); ctx.closePath(); ctx.fill();
      g = ctx.createLinearGradient(0, y, 0, y - hgt * 0.8);
      g.addColorStop(0, `rgba(255,255,255,${b[2] * 0.9 * pulse})`); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.fillRect(x - 0.7 * u, y - hgt * 0.8, 1.4 * u, hgt * 0.8);
      ctx.strokeStyle = hexA(col, 0.55 * pulse); ctx.lineWidth = 1.2 * u;
      ctx.beginPath(); ctx.ellipse(x, y + 3 * u, wid * 1.1, wid * 0.45, 0, 0, 6.28); ctx.stroke();
      if (d.item.rarity === 'named' && !reducedMotion) {
        // A named thing turns slowly in its own light.
        ctx.strokeStyle = hexA(col, 0.3); ctx.lineWidth = 1.4 * u; ctx.beginPath();
        for (let i = 0; i < 3; i++) { const a = G.time * 0.7 + i * 2.094, ox = Math.cos(a) * wid * 1.5; ctx.moveTo(x + ox, y); ctx.lineTo(x + ox * 0.3, y - hgt * 0.7); }
        ctx.stroke();
      }
    }
    // Light leaking through a cracked wall: the sign that something is sealed behind it.
    for (let i = 0; i < cracks.length; i += 2) {
      const c = cracks[i], r = cracks[i + 1];
      const far = Math.hypot((c + 0.5) * TILE - p.x, (r + 0.5) * TILE - p.y);
      const a = clamp(1 - (far - 220) / 300, 0, 1) * (reducedMotion ? 0.75 : 0.65 + 0.25 * Math.sin(G.time * 2.2 + c * 1.7));
      if (a <= 0.02) continue;
      const [x, y] = toS(c * TILE, r * TILE);
      // The leak belongs to fractured stone, rather than a free-floating golden mark. Reveal only
      // this tile and follow the clue's existing falloff; the surrounding darkness stays intact.
      ctx.save();
      ctx.globalAlpha = 0.23 * a;
      ctx.translate(x,y);ctx.scale(u,u);drawIllustratedTile(ctx,T.CRACK,0,0,{theme:f.theme,variant:Math.floor(hash(c,r,2)*16)});
      ctx.restore();
      const g = ctx.createRadialGradient(x + 16 * u, y + 16 * u, 0, x + 16 * u, y + 16 * u, 26 * u);
      g.addColorStop(0, `rgba(255,170,80,${0.3 * a})`); g.addColorStop(1, 'rgba(255,170,80,0)');
      ctx.fillStyle = g; ctx.fillRect(x - 10 * u, y - 10 * u, 52 * u, 52 * u);
      ctx.strokeStyle = `rgba(255,206,130,${a})`; ctx.lineWidth = 1.4 * u; ctx.lineJoin = 'round'; ctx.beginPath();
      ctx.moveTo(x + 6 * u, y); ctx.lineTo(x + 13 * u, y + 11 * u); ctx.lineTo(x + 8 * u, y + 19 * u); ctx.lineTo(x + 17 * u, y + 32 * u);
      ctx.moveTo(x + 13 * u, y + 11 * u); ctx.lineTo(x + 26 * u, y + 7 * u);
      ctx.moveTo(x + 8 * u, y + 19 * u); ctx.lineTo(x + 1 * u, y + 24 * u);
      ctx.stroke();
    }
    // Daylight falling down the open stair.
    if (f.exit && G.run.exitOpen > 0) {
      const [x, y] = toS(f.exit.x, f.exit.y), o = G.run.exitOpen;
      const g = ctx.createLinearGradient(0, y + 18 * u, 0, y - 130 * u);
      g.addColorStop(0, `rgba(255,236,196,${0.02 * o})`);g.addColorStop(.75, `rgba(255,236,196,${0.13 * o})`); g.addColorStop(1, 'rgba(255,236,196,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(x - 22 * u, y + 20 * u); ctx.lineTo(x + 22 * u, y + 20 * u); ctx.lineTo(x + 40 * u, y - 130 * u); ctx.lineTo(x - 40 * u, y - 130 * u); ctx.closePath(); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    // Emissive ink shares animation, anchors and hit recoil with the lit figures.
    // The silhouettes remain hidden by the existing wall-shadow/light budget.
    for (const fo of G.foes) {
      if (!fo.alive) continue;
      const far = Math.hypot(fo.x - p.x, fo.y - p.y);
      if(far>330||!clearLine(p.x,p.y,fo.x,fo.y))continue;
      if (fo.state === 'idle' && far > playerLight() * 1.9) continue;
      const sprite = foeSprite(fo), [x, y] = toS(fo.x, fo.y);
      const face = ['windup', 'strike', 'sweep'].includes(fo.state) ? fo.lock : fo.face;
      const rc=reducedMotion?0:fo.recoil;
      ctx.save();
      if(rc>.01){ctx.translate(x+Math.cos(fo.hitAng)*5*rc*v.scale,y+Math.sin(fo.hitAng)*5*rc*v.scale);ctx.rotate(fo.hitAng);ctx.scale(1-.26*rc,1+.2*rc);ctx.rotate(-fo.hitAng);ctx.translate(-x,-y);}
      drawIllustratedActor(ctx, sprite.name, sprite.frame, x, y, { unit: v.scale, angle: face, time:sprite.time, progress:sprite.progress, layer: 'glow' });
      ctx.restore();
    }
    if (G.mode !== 'dead') {
      const sprite = playerSprite(), [x, y] = toS(p.x, p.y);
      drawIllustratedActor(ctx, sprite.name, sprite.frame, x, y, { unit: v.scale, angle: p.face, time:sprite.time, progress:sprite.progress, layer: 'glow', equipment: G.save.equipped });
    }
    for (const q of G.parts) {
      if (!q.glow) continue;
      const [x, y] = toS(q.x, q.y);
      ctx.globalAlpha = 1 - q.t / q.life; ctx.fillStyle = q.color;
      ctx.beginPath();ctx.arc(x,y,q.size*v.scale*.5,0,Math.PI*2);ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    drawCombatFeedback(ctx,G.texts,{toScreen:toS,width:v.w,height:v.h,scale:v.scale,reducedMotion,showPickups:bannerTimer<=0&&el.bossHud.hidden,
      isWorldVisible:(x,y,kind)=>!['damage','shield'].includes(kind)||(Math.hypot(x-p.x,y-p.y)<330&&clearLine(p.x,p.y,x,y,6))});
    ctx.globalAlpha = 1;
    if (G.hurtFlash > 0) {
      const grd = ctx.createRadialGradient(v.w / 2, v.h / 2, Math.min(v.w, v.h) * 0.3, v.w / 2, v.h / 2, Math.max(v.w, v.h) * 0.7);
      grd.addColorStop(0, 'rgba(179,38,30,0)'); grd.addColorStop(1, `rgba(179,38,30,${G.hurtFlash * 1.6})`);
      ctx.fillStyle = grd; ctx.fillRect(0, 0, v.w, v.h);
    }
    if(G.mode!=='dead'&&(p.ward?.until>G.time || G.portalCast>0)){
      const [sx,sy]=toS(p.x,p.y);ctx.strokeStyle=G.portalCast>0?'#ad9de8':'#f1daa0';ctx.lineWidth=2.2;ctx.beginPath();ctx.ellipse(sx,sy,22*u,30*u,0,0,Math.PI*2);ctx.stroke();
      if(G.portalCast>0){ctx.fillStyle='#eee3ff';ctx.font='14px Georgia';ctx.fillText('Opening portal…',sx,sy-40*u);}
    }
    const st = input.stick;
    if (st.id !== null) {
      const dx = st.x - st.ox, dy = st.y - st.oy, m = Math.hypot(dx, dy) || 1, k = Math.min(46, m) / m;
      ctx.strokeStyle = 'rgba(233,225,210,0.5)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(st.ox, st.oy, 46, 0, 6.28); ctx.stroke();
      ctx.fillStyle = 'rgba(255,154,61,0.55)';
      ctx.beginPath(); ctx.arc(st.ox + dx * k, st.oy + dy * k, 22, 0, 6.28); ctx.fill();
    }
  }
  function hexA(hex, a) {
    const h = hex.replace('#', '');
    const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }

  // ---------------------------------------------------------------- input
  const input = {
    keys: new Set(),
    stick: { id: null, ox: 0, oy: 0, x: 0, y: 0 },
    attackPointer: null,
    attackTarget: null,
    releaseAttack(pointerId) {
      if (this.attackPointer !== null && pointerId !== undefined && pointerId !== this.attackPointer) return;
      const pointer = this.attackPointer, target = this.attackTarget;
      // Release ownership first: releasePointerCapture can dispatch lost capture immediately.
      this.attackPointer = null; this.attackTarget = null;
      el.attack.classList.remove('is-down');
      if (pointer !== null) { try { target?.releasePointerCapture?.(pointer); } catch (err) { /* capture may already be lost */ } }
    },
    reset() { this.keys.clear(); this.stick.id = null; this.releaseAttack(); el.stickHint.classList.remove('is-active'); el.dodge.classList.remove('is-down'); },
    move() {
      let x = 0, y = 0;
      const k = this.keys;
      if (k.has('KeyA') || k.has('ArrowLeft')) x -= 1;
      if (k.has('KeyD') || k.has('ArrowRight')) x += 1;
      if (k.has('KeyW') || k.has('ArrowUp')) y -= 1;
      if (k.has('KeyS') || k.has('ArrowDown')) y += 1;
      if (x || y) { const m = Math.hypot(x, y); return { x: x / m, y: y / m }; }
      const s = this.stick;
      if (s.id !== null) {
        const dx = s.x - s.ox, dy = s.y - s.oy, m = Math.hypot(dx, dy);
        if (m > 9) { const f = Math.min(1, m / 46) / m; return { x: dx * f, y: dy * f }; }
      }
      return { x: 0, y: 0 };
    },
  };

  function updateHeldAttack() {
    if (input.attackPointer === null) return;
    if (G.mode !== 'play' || G.paused || G.screen || G.portalCast > 0) { input.releaseAttack(); return; }
    // Repeating a hold must never fill the late-swing manual input buffer.
    // Finish the current swing/dodge, then use the normal timing and aim assist.
    if (G.player.swingT < 0 && G.player.dodgeT < 0) tryAttack();
  }

  function useTouchUI() {
    if (touchUI) return;
    touchUI = true;
    if ((G.mode === 'play' || G.mode === 'camp') && !G.paused && !G.screen) { el.attack.hidden = false; el.dodge.hidden = false; el.stickHint.hidden = false; }
  }
  const local = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const wakeAudioFromGesture = (e) => {
    if (G.paused || e.target.closest?.('#gv-sound')) return;
    Snd.init();
  };
  root.addEventListener('pointerdown', wakeAudioFromGesture, { capture: true, passive: true });
  root.addEventListener('touchend', wakeAudioFromGesture, { capture: true, passive: true });
  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if ((G.mode !== 'play' && G.mode !== 'camp') || G.paused || G.screen) return;
    focusPlay();
    const q = local(e);
    if (e.pointerType === 'mouse') {
      const v = G.view, p = G.player;
      const aim = Math.atan2(camY + q.y / v.scale - p.y, camX + q.x / v.scale - p.x);
      if (e.button === 2) { tryDodge(); return; }
      tryAttack(aim);
      return;
    }
    useTouchUI();
    if (q.x < G.view.w * 0.5 && input.stick.id === null) {
      input.stick.id = e.pointerId; input.stick.ox = input.stick.x = q.x; input.stick.oy = input.stick.y = q.y;
      el.stickHint.classList.add('is-active');
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* older browsers */ }
    } else if (q.x >= G.view.w * 0.5) {
      tryAttack();
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId !== input.stick.id) return;
    const q = local(e); input.stick.x = q.x; input.stick.y = q.y;
  });
  const endStick = (e) => { if (e.pointerId === input.stick.id) { input.stick.id = null; el.stickHint.classList.remove('is-active'); } };
  canvas.addEventListener('pointerup', endStick);
  canvas.addEventListener('pointercancel', endStick);
  canvas.addEventListener('lostpointercapture', endStick);
  root.addEventListener('contextmenu', (e) => e.preventDefault());
  root.addEventListener('touchmove', (e) => { if (el.screen.hidden) e.preventDefault(); }, { passive: false });
  root.addEventListener('dblclick', (e) => e.preventDefault());

  el.attack.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if ((G.mode !== 'play' && G.mode !== 'camp') || G.paused || G.screen || G.portalCast > 0 || input.attackPointer !== null) return;
    el.attack.classList.add('is-down');
    // Camp Use is one deliberate action; only dungeon Strike owns a repeat hold.
    if (G.mode === 'play') {
      input.attackPointer = e.pointerId; input.attackTarget = el.attack;
      try { el.attack.setPointerCapture(e.pointerId); } catch (err) { /* window release listeners are the fallback */ }
    }
    tryAttack();
  });
  const endAttack = (e) => input.releaseAttack(e.pointerId);
  el.attack.addEventListener('lostpointercapture', endAttack);
  for (const ev of ['pointerup', 'pointercancel']) {
    el.attack.addEventListener(ev, endAttack);
    window.addEventListener(ev, endAttack, { capture: true });
  }
  el.dodge.addEventListener('pointerdown', (e) => { e.preventDefault(); el.dodge.classList.add('is-down'); tryDodge(); });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) {
    el.dodge.addEventListener(ev, () => el.dodge.classList.remove('is-down'));
  }
  el.pause.addEventListener('click', () => { el.pause.blur(); if (G.paused || G.screen) { if (G.screen === 'paused') resumePlay(); } else pause(); });
  el.packBtn.addEventListener('click', () => { el.packBtn.blur(); openPack(); });
  el.exitBtn.addEventListener('click', () => { el.exitBtn.blur(); askToLeave(); });
  el.spell.addEventListener('pointerdown', e=>{e.preventDefault();trySpell();});
  el.portal.addEventListener('click',()=>{el.portal.blur();startPortal();});
  el.mapBtn.addEventListener('click',()=>{el.mapBtn.blur();openMap();});
  el.journal.addEventListener('click',()=>{Snd.init();openJournal();});
  el.screen.addEventListener('input',event=>{if(event.target.id==='gv-music-volume'){Snd.setMusicLevel(+event.target.value/100);$('gv-music-value').textContent=Math.round(Snd.musicLevel*100)+'%';}});
  el.screen.addEventListener('input',event=>{if(event.target.id==='gv-view-range'&&G.screen==='view-preview'){const index=Number(event.target.value);if(Number.isInteger(index)&&index>=0&&index<VIEW_DISTANCES.length)setViewDistance(VIEW_DISTANCES[index]);}});
  el.screen.addEventListener('input',e=>{if(e.target.id==='gv-stash-search'){const pos=e.target.selectionStart;G.stashQuery=e.target.value;G.stashPage=0;showScreen('camp',campScreen());const field=$('gv-stash-search');field.focus();field.setSelectionRange?.(pos,pos);}});
  el.screen.addEventListener('input',e=>{if(e.target.id==='gv-market-search'){const position=e.target.selectionStart;G.market.query=e.target.value;G.market.page=0;showMarket();const field=$('gv-market-search');field.focus();field.setSelectionRange?.(position,position);}});
  el.screen.addEventListener('change',e=>{if(e.target.id==='gv-stash-sort'){G.stashSort=e.target.value;G.stashPage=0;showScreen('camp',campScreen());}});
  el.screen.addEventListener('change',e=>{if(e.target.id==='gv-market-bulk-rarity'){const top=el.screen.scrollTop,body=el.screenBody.scrollTop;G.market.saleRarity=e.target.value;G.market.page=0;showMarket();$('gv-market-bulk-rarity').focus({preventScroll:true});el.screen.scrollTop=top;el.screenBody.scrollTop=body;}});
  el.sound.addEventListener('click', () => {
    el.sound.blur();
    Snd.toggle();
  });

  const ATTACK_KEYS = new Set(['Space', 'KeyJ']);
  const DODGE_KEYS = new Set(['ShiftLeft', 'ShiftRight', 'KeyK']);
  const MOVE_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
  function gameKey(e) {
    // Some iPad keyboard events supply a useful key but no physical code.
    if (/^(Key[A-Z]|Arrow(?:Up|Down|Left|Right)|Space|ShiftLeft|ShiftRight|Enter|Escape|Tab)$/.test(e.code || '')) return e.code;
    // Some WebKit hardware keyboards report UIKeyInput*Arrow with keyCode0;
    // older keyboard bridges expose only keyIdentifier. Accept the first event
    // in either form instead of requiring a later standard Arrow* event.
    const key = e.key && e.key !== 'Unidentified' ? e.key : e.keyIdentifier;
    const webkitArrow = /^UIKeyInput(Up|Down|Left|Right)Arrow$/.exec(key || '');
    if (webkitArrow) return 'Arrow' + webkitArrow[1];
    const aliases = { Up: 'ArrowUp', Down: 'ArrowDown', Left: 'ArrowLeft', Right: 'ArrowRight', ' ': 'Space', Spacebar: 'Space', Shift: 'ShiftLeft', Esc: 'Escape' };
    if (Object.prototype.hasOwnProperty.call(aliases, key)) return aliases[key];
    if (/^(Arrow(?:Up|Down|Left|Right)|Enter|Escape|Tab)$/.test(key || '')) return key;
    if (/^[a-z]$/i.test(key || '')) return 'Key' + key.toUpperCase();
    return ({ 37: 'ArrowLeft', 38: 'ArrowUp', 39: 'ArrowRight', 40: 'ArrowDown' })[e.keyCode] || e.code || '';
  }
  function wakeInputAudio() {
    try { Snd.init(); }
    catch (err) { G.audioInputError = String(err?.message || err); }
  }
  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const code = gameKey(e);
    const menuOpen = !el.screen.hidden;
    if (!menuOpen && (code === 'Space' || code === 'Enter') && e.target?.closest?.('#gv-hud button')) return;
    if (!menuOpen && MOVE_KEYS.has(code)) {
      e.preventDefault();
      // A held arrow can resume after a focus/input reset. Optional sound must
      // never prevent movement from being recorded.
      input.keys.add(code);
      focusPlay();
      if (!G.paused && !e.repeat) wakeInputAudio();
      return;
    }
    if (!menuOpen && (ATTACK_KEYS.has(code) || code === 'Tab')) e.preventDefault();
    if (e.repeat) { if (menuOpen && (code === 'Space' || code === 'Enter')) e.preventDefault(); return; }
    if (!el.screen.hidden) {
      // Menus keep native focus navigation, including the optional item Details controls.
      if (code === 'Tab') return;
      if (G.screen === 'exit' && (code === 'Space' || code === 'Enter') && document.activeElement.matches('button') && el.screenBody.contains(document.activeElement)) {
        e.preventDefault(); document.activeElement.click(); return;
      }
      if (code === 'Escape' || code === 'KeyP' || code === 'KeyI') {
        const back = el.screenBody.querySelector('#gv-close');
        if (back) back.click();
        else if (G.mode === 'camp') { e.preventDefault(); walkCamp(); }
      } else if ((code === 'Space' || code === 'Enter') && (document.activeElement === document.body || document.activeElement === canvas)) {
        const go = el.screenBody.querySelector('.gv-go');
        if (go) { e.preventDefault(); go.click(); }
      }
      return;
    }
    if (code === 'Escape' || code === 'KeyP') { pause(); return; }
    if (code === 'KeyI' || code === 'Tab') { openPack(); return; }
    if (code === 'KeyE') { askToLeave(); return; }
    if (code === 'KeyM') { el.sound.click(); return; }
    if (code === 'KeyQ') { e.preventDefault();trySpell();return; }
    if (code === 'KeyR') { startPortal();return; }
    if (code === 'KeyV') { openMap();return; }
    if (code === 'KeyL') { openJournal();return; }
    if (ATTACK_KEYS.has(code)) { wakeInputAudio(); tryAttack(); return; }
    if (DODGE_KEYS.has(code)) { wakeInputAudio(); tryDodge(); return; }
  });
  window.addEventListener('keyup', (e) => input.keys.delete(gameKey(e)));

  document.addEventListener('visibilitychange', () => { if (document.hidden) {input.reset();checkpoint();pause();Snd.suspend();} });
  window.addEventListener('pagehide',()=>{input.reset();checkpoint();pause();Snd.suspend();});
  window.addEventListener('pageshow',()=>Snd.syncButton());
  window.addEventListener('blur', () => { input.reset();checkpoint();pause();Snd.suspend(); });
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 120));
  window.visualViewport?.addEventListener('resize',reconcileViewport);
  if(typeof ResizeObserver==='function')new ResizeObserver(reconcileViewport).observe(root);

  // ---------------------------------------------------------------- loop
  let last = performance.now();
  function frame(now) {
    const elapsed = Number.isFinite(now) ? Math.min(.1, Math.max(0, (now - last) / 1000)) : 0;
    if (Number.isFinite(now)) last = now;
    requestAnimationFrame(frame);
    try {
      Snd.score();
      // Slow rendering must not slow every attack, cooldown and movement timer.
      // Catch up at most 100ms, using small physics steps rather than one leap.
      let remaining = elapsed;
      for (let step = 0; step < 6 && remaining > 1e-8; step++) {
        const dt = Math.min(1 / 60, remaining);
        remaining -= dt;
        if(G.mode==='camp' && G.screen && !document.hidden)G.time+=dt;
        if (!G.paused && !document.hidden && !G.screen && G.mode !== 'title') update(dt);
        else if (!G.paused && !document.hidden && (G.mode==='dead'||G.mode==='cleared')) update(dt);
      }
      reconcileViewport();
      // Paused/menu RAFs still reconcile card visibility without aging it.
      syncArrivalPresentation(0);
      render();
    } catch (err) {
      // Keep the loop alive, restore the canvas state, and report it once so it is not silent.
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      G.frameErrors = (G.frameErrors || 0) + 1;
      if (G.frameErrors === 1) console.error('Gloamvault frame error:', err);
    }
  }

  // Painted sheets may decode after a fast first click. Update image sources in
  // place so completed art never resets a stash, open Details, selection or focus.
  window.addEventListener('gloam:loot-art-ready',()=>{
    for(const image of el.screenBody.querySelectorAll('img[data-item-art]')){
      try{image.src=illustratedItemDataUrl(JSON.parse(image.dataset.itemArt),192);}catch{}
    }
  });

  // ---------------------------------------------------------------- boot
  Snd.syncButton();
  const loaded = loadSave(store);
  G.save = loaded.state;
  const recovered=loadExpedition(store);
  if(recovered.state?.save)G.save=recovered.state.save;
  if(recovered.state?.expedition?.vault)G.vault=recovered.state.expedition.vault;
  G.recoveryLocation=recovered.state?.expedition?.location || null;
  // Item identities must remain unique when another descent starts after a reload.
  const identities=repairItemIdentities(G.save,G.vault);
  G.save=identities.save;G.vault=identities.vault;
  resetItemIds(identities.maxId+1);
  const storageState = inspectSaveStorage(store);
  G.saveProtected = storageState.protected;
  G.saveAvailable = storageState.writable;
  G.stats = deriveStats(G.save.equipped, G.save.char.picks);
  // A new character starts with something to swing and a reason to want better.
  if (!G.save.equipped.weapon && !G.save.stash.length && (loaded.fresh || !store)) {
    const rng = makeRng(7);
    G.save.equipped.weapon = generateItem(rng, { base: 'knife', rarity: 'worn' });
    G.stats = deriveStats(G.save.equipped, G.save.char.picks);
    writeSave(store, G.save);
  }
  const gearInspection = installGearInspection({
    root, screen: el.screen,
    resolve(target) {
      if (target.dataset.reviewEquipped !== undefined) return G.save.equipped[target.dataset.reviewEquipped];
      const uid = target.dataset.inspectItem ?? target.dataset.reviewPack ?? target.dataset.itemUid;
      return [...Object.values(G.save.equipped), ...G.pack, ...G.save.stash, ...(G.save.shop?.stock || []), ...(G.save.shop?.buyback || []).map(entry => entry.item)].find(item => item && String(item.uid) === uid);
    },
    render: item => {
      const index = G.pack.findIndex(value => value.uid === item.uid);
      const actions = G.mode === 'camp' && G.save.equipped[item.slot]?.uid === item.uid
        ? `<button type="button" class="gv-mini" data-unequip="${item.slot}">Unequip to stash</button>`
        : G.mode === 'play' && G.screen === 'pack' && index >= 0
          ? `<button type="button" class="gv-mini" data-wear="${index}" data-inspection-uid="${item.uid}">Equip</button><button type="button" class="gv-mini gv-danger" data-drop="${index}" data-inspection-uid="${item.uid}">Drop</button>` : '';
      return itemCard(item,{inspection:true,actions});
    },
    onAction: button => {
      if (button.dataset.unequip) { gearInspection.close(true); unequipItem(button.dataset.unequip, button); return; }
      const d=button.dataset, index=+(d.wear??d.drop);
      if(G.mode!=='play'||G.screen!=='pack'||String(G.pack[index]?.uid)!==d.inspectionUid)return;
      gearInspection.close(true);
      refreshPackInventory(button,()=>{
        const item=G.pack.splice(index,1)[0];
        if(d.wear!==undefined)equip(item,'pack');
        else if(item&&G.player)G.drops.push({item,x:G.player.x,y:G.player.y,t:0,vy:-20,leaveBeforePickup:true,dropOrigin:{x:G.player.x,y:G.player.y}});
      });
    },
  });

  preloadIllustratedLoot();
  preloadCathedralArchitecture();
  preloadGloamWorldArt();
  preloadGloamAscentArt();
  preloadCampPaintedArt();
  preloadCampGroundArt();
  preloadIllustratedMonuments();
  resize();
  setupSanctuary();
  resize();
  showScreen('title', titleScreen());
  requestAnimationFrame(frame);

  // for the test driver
  G.debug = {
    sound:()=>({
      ctx:!!Snd.ctx,state:Snd.ctx?Snd.ctx.state:null,master:Snd.master?Snd.master.gain.value:null,muted:Snd.muted,musicLevel:Snd.musicLevel,musicError:Snd.musicError||null,audioError:Snd.audioError||null,
      music:Snd.music?Snd.music.stats():null,
      setMusicLevel:value=>Snd.setMusicLevel(value),
      level(){if(!Snd.ctx||!Snd.master)return 0;if(!Snd.probe){Snd.probe=Snd.ctx.createAnalyser();Snd.probe.fftSize=2048;Snd.master.connect(Snd.probe);}const buffer=new Float32Array(Snd.probe.fftSize);Snd.probe.getFloatTimeDomainData(buffer);return Math.sqrt(buffer.reduce((sum,value)=>sum+value*value,0)/buffer.length);},
      fire(names){for(const name of names)if(typeof Snd[name]==='function')Snd[name]();},
    }),
    openMarket, trade, dropGold, healFlame, continueJourney, openJournal, claimBossRelic, updateHazards, updateCantor, claimDiscovery, openDiscovery, awakenDiscoveryAt, updateDiscoveries, spawnFoe, dropItem, damageFoe, hurtPlayer, startDescent, openCamp, openPack, pause, resumePlay,
    update, updateFoes, updateMap, tryAttack, tryDodge, trySpell, startPortal, completePortal, returnToVault, checkpoint, walkCamp, useCampStation, openMap, generateItem, makeRng, deriveStats,
    give: (opts) => { const it = generateItem(makeRng((Math.random() * 4294967295) >>> 0), opts); G.pack.push(it); syncHud(); return it; },
    freeSpotNear, lightAt, playerLight, syncHud, clearLine, wayTo, chaseDir, flow, killFoe, snapCamera,
    wear: (it) => equip(it, 'stash'),
  };
})();

