// Jewelry uses isolated storage keys so older clients cannot strip newly equipped items.
// Legacy records are read only as migration inputs; their bytes are preserved until an explicit reset.
const LEGACY_SAVE_KEY = 'gloamvault.camp.v2';
const SAVE_KEY = 'gloamvault.camp.v3';
const SAVE_VERSION = 2;
// Kept for callers that import the old constant; camp storage has no item-count cap.
const STASH_MAX = Infinity;
const PACK_MAX = 8;
const SHOP_MAX = 6;
const BUYBACK_MAX = 12;
const GOLD_MAX = 1_000_000_000;
const LEGACY_EXPEDITION_KEY = 'gloamvault.expedition.v1';
const EXPEDITION_KEY = 'gloamvault.expedition.v2';
const EXPEDITION_VERSION = 1;
const EXPEDITION_MAX_CHARS = 2_000_000;

function emptySave() {
  return {
    v: SAVE_VERSION,
    char: { level: 1, xp: 0, picks: { flame: 0, dmg: 0, light: 0, move: 0 }, pending: 0 },
    equipped: { weapon: null, guard: null, charm: null },
    stash: [],
    tally: { descents: 0, clears: 0, deaths: 0, kills: 0, best: 0 },
  };
}

function xpForLevel(level) { return Math.round(40 * Math.pow(level, 1.45)); }

const num = (v, lo, hi, dflt) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : dflt);

function cleanItem(it) {
  if (!it || typeof it !== 'object') return null;
  if (typeof it.base !== 'string' || typeof it.slot !== 'string') return null;
  const mods = {};
  for (const [k, v] of Object.entries(it.mods || {})) {
    if (typeof v === 'number' && Number.isFinite(v)) mods[k] = boundSavedItemNumber(k,v);
    else if (v === true) mods[k] = true;
  }
  return {
    // Keep invalid identities visibly invalid until the matching camp/vault pair is repaired.
    uid: Number.isInteger(it.uid)&&it.uid>0&&it.uid<=ITEM_ID_MAX ? it.uid : 0,
    base: it.base, slot: it.slot,
    rarity: typeof it.rarity === 'string' ? it.rarity : 'worn',
    named: typeof it.named === 'string' ? it.named : undefined,
    name: typeof it.name === 'string' ? it.name.slice(0, 64) : it.base,
    flavour: typeof it.flavour === 'string' ? it.flavour.slice(0, 160) : undefined,
    level: num(it.level, 1, 99, 1),
    affixes: Array.isArray(it.affixes) ? it.affixes.slice(0, 6).map(affix=>{
      if(!affix||typeof affix!=='object'||!affix.v||typeof affix.v!=='object')return affix;
      return {...affix,v:Object.fromEntries(Object.entries(affix.v).map(([key,value])=>[key,typeof value==='number'?(boundSavedItemNumber(key,value)??0):value]))};
    }) : [],
    mods,
    lines: Array.isArray(it.lines) ? it.lines.filter((l) => typeof l === 'string').slice(0, 6) : [],
  };
}

/** Takes anything that came back from storage and returns a save that is safe to run. */
function normalise(raw) {
  const base = emptySave();
  if (!raw || typeof raw !== 'object' || raw.v !== SAVE_VERSION) return base;
  const c = raw.char || {};
  const p = c.picks || {};
  const out = emptySave();
  // Older saves keep their exact shape until the player explicitly selects a spell.
  if (Object.prototype.hasOwnProperty.call(raw, 'spell') && ['ember', 'binding', 'ward'].includes(raw.spell)) out.spell = raw.spell;
  out.char.level = num(c.level, 1, 99, 1);
  out.char.xp = num(c.xp, 0, 1e9, 0);
  out.char.pending = num(c.pending, 0, 99, 0);
  for (const k of Object.keys(out.char.picks)) out.char.picks[k] = num(p[k], 0, 99, 0);
  for (const slot of ['weapon', 'guard', 'charm', ...['ring', 'amulet'].filter(key => Object.hasOwn(raw.equipped || {}, key))]) {
    const it = cleanItem((raw.equipped || {})[slot]);
    out.equipped[slot] = it && it.slot === slot ? it : null;
  }
  out.stash = (Array.isArray(raw.stash) ? raw.stash : []).map(cleanItem).filter(Boolean);
  const t = raw.tally || {};
  for (const k of Object.keys(out.tally)) out.tally[k] = num(t[k], 0, 1e9, 0);
  if(Object.prototype.hasOwnProperty.call(raw,'campaign'))out.campaign=normaliseCampaign(raw.campaign);
  // Economy is additive. Merely loading an older character does not change its JSON shape.
  if (Object.prototype.hasOwnProperty.call(raw, 'gold')) out.gold = Math.floor(num(raw.gold, 0, GOLD_MAX, 0));
  if (Object.prototype.hasOwnProperty.call(raw, 'shop')) {
    const sh = raw.shop && typeof raw.shop === 'object' ? raw.shop : {};
    out.shop = {
      seed: Math.floor(num(sh.seed, 0, 4294967295, 0)),
      stamp: Math.floor(num(sh.stamp, -1, 1e9, -1)),
      level: Math.floor(num(sh.level, 1, 99, 1)),
      stock: (Array.isArray(sh.stock) ? sh.stock : []).map(cleanItem).filter(Boolean).slice(0, SHOP_MAX),
      buyback: (Array.isArray(sh.buyback) ? sh.buyback : []).map(entry => {
        const item = cleanItem(entry && entry.item);
        return item && Number.isFinite(entry.price) && entry.price >= 1 && entry.price <= GOLD_MAX
          ? { item, price: Math.floor(entry.price) } : null;
      }).filter(Boolean).slice(-BUYBACK_MAX),
    };
  }
  return out;
}

const SAVE_record = value => !!value && typeof value === 'object' && !Array.isArray(value);

function SAVE_campRecord(raw) {
  if (raw === null) return { status: 'missing', state: null };
  let value;
  try { value = JSON.parse(raw); }
  catch { return { status: 'invalid', state: null }; }
  if (!SAVE_record(value)) return { status: 'invalid', state: null };
  if (value.v !== SAVE_VERSION) return { status: value.v === undefined ? 'invalid' : 'unsupported', state: null };
  // Normalisation may bound individual values, but a missing character/inventory
  // container is not evidence of an empty character that is safe to overwrite.
  if (!SAVE_record(value.char) || !SAVE_record(value.equipped) || !Array.isArray(value.stash) || !SAVE_record(value.tally)) return { status: 'invalid', state: null };
  return { status: 'valid', state: normalise(value) };
}

function SAVE_expeditionRecord(raw) {
  if (raw === null) return { status: 'missing', state: null };
  if (raw.length > EXPEDITION_MAX_CHARS) return { status: 'invalid', state: null };
  let value;
  try { value = JSON.parse(raw); }
  catch { return { status: 'invalid', state: null }; }
  if (!SAVE_record(value)) return { status: 'invalid', state: null };
  if (value.v !== EXPEDITION_VERSION) return { status: value.v === undefined ? 'invalid' : 'unsupported', state: null };
  const json = expeditionJson(value);
  return json === null ? { status: 'invalid', state: null } : { status: 'valid', state: JSON.parse(json) };
}

function SAVE_activeRecords(storage) {
  const currentCamp = storage.getItem(SAVE_KEY);
  const currentExpedition = storage.getItem(EXPEDITION_KEY);
  return {
    camp: SAVE_campRecord(currentCamp ?? storage.getItem(LEGACY_SAVE_KEY)),
    // Current camp storage makes an old-client vault ineligible for recovery.
    expedition: SAVE_expeditionRecord(currentExpedition ?? (currentCamp === null ? storage.getItem(LEGACY_EXPEDITION_KEY) : null)),
  };
}

/** Every writer rechecks active records: a failed load or a newer tab must never
 * turn an unknown record into an empty saved character. No storage is mutated.
 * A valid matching checkpoint can still be read while writes are quarantined.
 */
function inspectSaveStorage(storage) {
  try {
    if (!storage) return { writable: false, available: false, protected: false, reason: 'unavailable' };
    const records = SAVE_activeRecords(storage);
    const bad = Object.entries(records).find(([, record]) => !['missing', 'valid'].includes(record.status));
    return { writable: !bad, available: true, protected: !!bad,
      reason: bad ? bad[0] + '-' + bad[1].status : null };
  } catch {
    return { writable: false, available: false, protected: false, reason: 'unavailable' };
  }
}

/** Storage can be missing, full, blocked or unreadable. Preserve its bytes. */
function loadSave(storage) {
  try {
    if (!storage) return { state: emptySave(), fresh: false, available: false };
    const record = SAVE_campRecord(storage.getItem(SAVE_KEY) ?? storage.getItem(LEGACY_SAVE_KEY));
    const invalid = !['missing', 'valid'].includes(record.status);
    return { state: record.state || emptySave(), fresh: record.status === 'missing', available: true,
      ...(invalid ? { invalid: true, protected: true, reason: 'camp-' + record.status } : {}) };
  } catch (err) {
    return { state: emptySave(), fresh: false, available: false, error: String(err && err.message || err) };
  }
}

function writeSave(storage, state) {
  try {
    if (!inspectSaveStorage(storage).writable) return false;
    const record = SAVE_campRecord(JSON.stringify(state));
    if (record.status !== 'valid') return false;
    storage.setItem(SAVE_KEY, JSON.stringify(record.state));
    return true;
  } catch (err) { return false; }
}

function eraseSave(storage) {
  try { if (storage) { storage.removeItem(SAVE_KEY); storage.removeItem(LEGACY_SAVE_KEY); } return true; } catch (err) { return false; }
}

/** Death keeps what you wore and what is at camp; it takes what you were carrying. */
function applyDeath(state) {
  const out = normalise(state);
  out.tally.deaths += 1;
  return out;
}

/** Getting out alive banks every valid item without deleting earlier discoveries. */
function bankPack(state, pack) {
  const out = normalise(state);
  for (const it of pack || []) {
    const clean = cleanItem(it);
    if (!clean) continue;
    out.stash.push(clean);
  }
  return out;
}

function grantXp(state, amount) {
  const out = normalise(state);
  out.char.xp += Math.max(0, Math.round(amount));
  let guard = 0;
  while (out.char.xp >= xpForLevel(out.char.level) && out.char.level < 99 && guard++ < 99) {
    out.char.xp -= xpForLevel(out.char.level);
    out.char.level += 1;
    out.char.pending += 1;
  }
  return out;
}


// Reject malformed or unexpectedly large snapshots before they can replace the last valid one.
// Undefined optional object fields are omitted by JSON, just as in camp item records.
function expeditionJson(value) {
  let nodes = 0;
  const path = new Set();
  function valid(v, depth = 0, inArray = false) {
    if (++nodes > 200_000 || depth > 40) return false;
    if (v === null || typeof v === 'boolean') return true;
    if (typeof v === 'number') return Number.isFinite(v);
    if (typeof v === 'string') return v.length <= 100_000;
    if (v === undefined) return !inArray;
    if (typeof v !== 'object' || path.has(v)) return false;
    const arr = Array.isArray(v);
    if (!arr && Object.getPrototypeOf(v) !== Object.prototype && Object.getPrototypeOf(v) !== null) return false;
    path.add(v);
    const entries = arr ? v.entries() : Object.entries(v);
    for (const [k, child] of entries) {
      if (!arr && (k === '__proto__' || k === 'constructor' || k === 'prototype')) { path.delete(v); return false; }
      if (!valid(child, depth + 1, arr)) { path.delete(v); return false; }
    }
    path.delete(v);
    return true;
  }
  if (!value || typeof value !== 'object' || Array.isArray(value) || value.v !== EXPEDITION_VERSION) return null;
  const e = value.expedition;
  if (!e || typeof e !== 'object' || Array.isArray(e) || !Object.keys(e).length) return null;
  if (value.save !== undefined && SAVE_campRecord(JSON.stringify(value.save)).status !== 'valid') return null;
  if (!valid(value)) return null;
  const out = { v: EXPEDITION_VERSION, expedition: e };
  if (value.save !== undefined) out.save = normalise(value.save);
  const json = JSON.stringify(out);
  return json.length <= EXPEDITION_MAX_CHARS ? json : null;
}

/** A single record can recover both camp state and its matching expedition atomically. */
function writeExpedition(storage, checkpoint) {
  try {
    if (!inspectSaveStorage(storage).writable) return false;
    const json = expeditionJson(checkpoint);
    if (json === null) return false;
    // Web Storage setItem either succeeds completely or throws; the older record remains on failure.
    storage.setItem(EXPEDITION_KEY, json);
    return true;
  } catch (err) { return false; }
}

/** Missing, invalid or blocked checkpoints never replace the independently stored camp save. */
function loadExpedition(storage) {
  try {
    if (!storage) return { state: null, available: false };
    const records = SAVE_activeRecords(storage);
    // A future camp belongs to a newer client; an older checkpoint is not an
    // authorization to downgrade it. A corrupt camp may still be read through
    // an independently valid checkpoint, without replacing either record.
    if (records.camp.status === 'unsupported') return { state: null, available: true, invalid: true, protected: true, reason: 'camp-unsupported' };
    const record = records.expedition;
    const invalid = !['missing', 'valid'].includes(record.status);
    const protectedCamp = records.camp.status === 'invalid';
    return { state: record.state, available: true,
      ...(invalid || protectedCamp ? { invalid, protected: true, reason: invalid ? 'expedition-' + record.status : 'camp-invalid' } : {}) };
  } catch (err) {
    return { state: null, available: false, error: String(err && err.message || err) };
  }
}

function eraseExpedition(storage) {
  try { if (storage) { storage.removeItem(EXPEDITION_KEY); storage.removeItem(LEGACY_EXPEDITION_KEY); } return true; } catch (err) { return false; }
}
