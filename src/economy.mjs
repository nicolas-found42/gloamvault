// In-game gold and a persistent camp merchant. No real currency or external service.
// Adapted from the released economy source at 12985d3, preserving the current save/checkpoint rules.

const SELL_RATE = 0.3;
const BUY_RATE = 1.35;
const SHOP_SIZE = SHOP_MAX;
const BARTER_MAX = 0.5;
// Relics and Named pieces always require an individual sale.
const BULK_SALE_RARITIES = Object.freeze(['worn', 'fine', 'rare']);
const ecoBound = (value, lo, hi) => Math.min(hi, Math.max(lo, value));
const ecoNumber = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
const ecoUid = value => Number.isInteger(value) && value > 0 && value <= 1e9;
const ecoStamp = state => Math.floor(ecoBound(ecoNumber(state && state.tally && state.tally.clears), 0, 1e9));

function goldOf(state) {
  return Math.floor(ecoBound(ecoNumber(state && state.gold), 0, GOLD_MAX));
}

/** Only supported equipped modifiers can affect a price; current catalogue rolls none yet. */
function barterOf(state) {
  let total = 0;
  for (const slot of SLOTS) total += ecoNumber(state && state.equipped && state.equipped[slot] && state.equipped[slot].mods && state.equipped[slot].mods.barter);
  return ecoBound(total, 0, BARTER_MAX);
}

function sellPrice(item, barter = 0) {
  const value = itemValue(item);
  return value ? Math.max(1, Math.floor(value * SELL_RATE * (1 + ecoBound(ecoNumber(barter), 0, BARTER_MAX)))) : 0;
}

function buyPrice(item, barter = 0) {
  const value = itemValue(item);
  return value ? Math.max(2, Math.ceil(value * BUY_RATE * (1 - ecoBound(ecoNumber(barter), 0, BARTER_MAX) * 0.6))) : 0;
}

const GOLD_TABLE = Object.freeze({
  skitter: [0.35, 1, 4], husk: [0.55, 2, 6], wisp: [0.7, 4, 9],
  sentinel: [0.75, 6, 12], cantor: [0.8, 7, 14],
  warden: [1, 60, 90], chest: [1, 12, 30], vault: [1, 30, 50],
});

/** A run purse is banked by the game at portal/ascent; death never calls addGold for that purse. */
function rollGold(rng, kind, depth = 1, goldMul = 0) {
  const row = GOLD_TABLE[kind];
  if (!row || !rng.chance(row[0])) return 0;
  const scale = 1 + 0.35 * (ecoBound(ecoNumber(depth, 1), 1, 3) - 1);
  const bonus = 1 + ecoBound(ecoNumber(goldMul), -0.9, 3);
  return Math.max(1, Math.round(rng.range(row[1], row[2]) * scale * bonus));
}

function addGold(state, amount) {
  const out = normalise(state);
  const gain = Math.max(0, Math.floor(ecoNumber(amount)));
  if (gain || Object.hasOwn(out, 'gold')) out.gold = Math.min(GOLD_MAX, goldOf(out) + gain);
  return out;
}

function ecoMixSeed(seed, stamp) {
  let hash = (Math.imul((seed >>> 0) ^ 0x9e3779b9, 0x85ebca6b) + Math.imul((stamp >>> 0) + 0x7f4a7c15, 0xc2b2ae35)) >>> 0;
  hash ^= hash >>> 15; hash = Math.imul(hash, 0x2c1b3c6d) >>> 0; hash ^= hash >>> 13;
  return (hash >>> 0) || 1;
}

function ecoItems(state) {
  return [
    ...(state.stash || []), ...Object.values(state.equipped || {}).filter(Boolean),
    ...((state.shop && state.shop.stock) || []),
    ...((state.shop && state.shop.buyback) || []).map(entry => entry.item),
  ];
}

/** Seeded contents; identities use the shared running allocator so they cannot clash with active drops. */
function rollShop(seed, level = 1) {
  const shopSeed = (seed >>> 0) || 1;
  const lv = Math.floor(ecoBound(ecoNumber(level, 1), 1, 99));
  const rng = makeRng(shopSeed);
  const stock = [
    makeNamed(NAMED[rng.int(0, NAMED.length - 1)].id),
    generateItem(rng, { rarity: 'rare', slot: 'weapon', level: lv + 1 }),
    generateItem(rng, { rarity: 'rare', slot: rng.pick(['guard', 'charm']), level: lv }),
    generateItem(rng, { rarity: 'fine', slot: 'guard', level: lv }),
    generateItem(rng, { rarity: 'fine', slot: 'charm', level: lv }),
    generateItem(rng, { rarity: rng.chance(0.35) ? 'rare' : 'fine', slot: 'weapon', level: lv }),
  ];
  return { seed: shopSeed, level: lv, stock };
}

function shopIsStale(state) {
  return !state || !state.shop || !state.shop.seed || state.shop.stamp !== ecoStamp(state);
}

/** Opening, returning through a portal, or reloading never refreshes sold stock. Only a clear does. */
function stockShop(state, entropy = 1) {
  const out = normalise(state);
  if (!shopIsStale(out)) return out;
  let largest = 0;
  for (const item of ecoItems(out)) if (ecoUid(item.uid)) largest = Math.max(largest, item.uid);
  reserveItemIdsAbove(largest);
  const stamp = ecoStamp(out);
  const seed = ecoMixSeed(out.shop && out.shop.seed || (entropy >>> 0) || 1, stamp);
  const rolled = rollShop(seed, out.char.level);
  out.gold = goldOf(out);
  out.shop = { ...rolled, stamp, buyback: out.shop && out.shop.buyback || [] };
  return normalise(out);
}

function shopListing(state) {
  const barter = barterOf(state), gold = goldOf(state);
  return ((state && state.shop && state.shop.stock) || []).map(item => {
    const price = buyPrice(item, barter);
    return { item, price, affordable: !!price && gold >= price };
  });
}

function saleListing(state) {
  const barter = barterOf(state);
  return ((state && state.stash) || []).map(item => ({ item, price: sellPrice(item, barter) }));
}

function buybackListing(state) {
  const gold = goldOf(state);
  return ((state && state.shop && state.shop.buyback) || []).slice().reverse()
    .map(entry => ({ item: entry.item, price: entry.price, affordable: gold >= entry.price }));
}

const TRADE_REASON = Object.freeze({
  'no-such-item': 'That item is no longer on the shelf.',
  broke: 'Not enough gold.',
  'not-yours': 'That item is no longer in your stash.',
  equipped: 'Unequip that item before selling it.',
  'ambiguous-item': 'That item cannot be traded safely. Your gear has been kept.',
  'gold-limit': 'Your purse is full. Spend some gold before selling more gear.',
  'protected-rarity': 'Relics and Named pieces must be sold individually.',
  'nothing-to-sell': 'There are no pieces of that rarity to sell in your stash.',
  'stale-quote': 'Your stash or prices changed. Review the new total before selling.',
});

function ecoFailure(state, reason, price) {
  return { ok: false, state, reason, ...(price === undefined ? {} : { price }) };
}
function ecoUnique(state, uid) { return ecoItems(state).filter(item => item && item.uid === uid).length === 1; }

/** Pure transaction. Root commits the matching economy+expedition checkpoint, or rolls back the whole state. */
function buy(state, uid) {
  const out = normalise(state);
  const index = ecoUid(uid) && out.shop ? out.shop.stock.findIndex(item => item.uid === uid) : -1;
  if (index < 0) return ecoFailure(out, 'no-such-item');
  const item = out.shop.stock[index], price = buyPrice(item, barterOf(out));
  if (!price || !ecoUnique(out, uid)) return ecoFailure(out, 'ambiguous-item');
  if (goldOf(out) < price) return ecoFailure(out, 'broke', price);
  out.gold = goldOf(out) - price;
  out.shop.stock.splice(index, 1); out.stash.push(item);
  return { ok: true, state: out, item, price };
}

function sell(state, uid) {
  const out = normalise(state);
  if (ecoUid(uid) && Object.values(out.equipped).some(item => item && item.uid === uid)) return ecoFailure(out, 'equipped');
  const index = ecoUid(uid) ? out.stash.findIndex(item => item.uid === uid) : -1;
  if (index < 0) return ecoFailure(out, 'not-yours');
  const item = out.stash[index], price = sellPrice(item, barterOf(out));
  if (!price || !ecoUnique(out, uid)) return ecoFailure(out, 'ambiguous-item');
  if (goldOf(out) + price > GOLD_MAX) return ecoFailure(out, 'gold-limit', price);
  out.gold = goldOf(out) + price;
  if (!out.shop) out.shop = { seed: 0, stamp: -1, level: out.char.level, stock: [], buyback: [] };
  out.stash.splice(index, 1);
  out.shop.buyback.push({ item, price });
  out.shop.buyback = out.shop.buyback.slice(-BUYBACK_MAX);
  return { ok: true, state: out, item, price };
}

/** Read-only quote for an entire rarity in the stash, independent of shelf search/page. */
function bulkSaleQuote(state, rarity) {
  const out = normalise(state);
  if (!BULK_SALE_RARITIES.includes(rarity)) return { ok: false, reason: 'protected-rarity', rarity, count: 0, price: 0 };
  const rows = out.stash.filter(item => item.rarity === rarity && !item.named)
    .map(item => ({ uid: item.uid, price: sellPrice(item, barterOf(out)) }));
  const price = rows.reduce((total, row) => total + row.price, 0);
  const counts = new Map();
  for (const item of ecoItems(out)) counts.set(item.uid, (counts.get(item.uid) || 0) + 1);
  const reason = !rows.length ? 'nothing-to-sell'
    : rows.some(row => !ecoUid(row.uid) || !row.price || counts.get(row.uid) !== 1) ? 'ambiguous-item'
    : goldOf(out) + price > GOLD_MAX ? 'gold-limit' : null;
  // A quote binds item identities and their exact prices; a later stash change cannot sell unseen gear.
  const key = rarity + ':' + rows.map(row => row.uid + '/' + row.price).sort().join(',');
  return { ok: !reason, ...(reason ? { reason } : {}), rarity, count: rows.length, price, key,
    recoverable: Math.min(rows.length, BUYBACK_MAX), unrecoverable: Math.max(0, rows.length - BUYBACK_MAX) };
}

/** One pure all-or-nothing transaction; the caller checkpoints this complete state once. */
function sellRarity(state, rarity, reviewedQuote) {
  const out = normalise(state), quote = bulkSaleQuote(out, rarity);
  if (!quote.ok) return ecoFailure(out, quote.reason, quote.price);
  if (!reviewedQuote?.ok || reviewedQuote.key !== quote.key || reviewedQuote.price !== quote.price || reviewedQuote.count !== quote.count) {
    return ecoFailure(out, 'stale-quote');
  }
  const sold = out.stash.filter(item => item.rarity === rarity && !item.named);
  out.stash = out.stash.filter(item => item.rarity !== rarity || item.named);
  out.gold = goldOf(out) + quote.price;
  if (!out.shop) out.shop = { seed: 0, stamp: -1, level: out.char.level, stock: [], buyback: [] };
  const barter = barterOf(out);
  out.shop.buyback = [...out.shop.buyback, ...sold.map(item => ({ item, price: sellPrice(item, barter) }))].slice(-BUYBACK_MAX);
  return { ok: true, state: out, rarity, count: quote.count, price: quote.price, recoverable: quote.recoverable };
}

/** Buyback is an exact-price undo for the last12 sales, independent of later equipment discounts. */
function buyBack(state, uid) {
  const out = normalise(state);
  const index = ecoUid(uid) && out.shop ? out.shop.buyback.findIndex(entry => entry.item.uid === uid) : -1;
  if (index < 0) return ecoFailure(out, 'no-such-item');
  const { item, price } = out.shop.buyback[index];
  if (!ecoUnique(out, uid)) return ecoFailure(out, 'ambiguous-item');
  if (goldOf(out) < price) return ecoFailure(out, 'broke', price);
  out.gold = goldOf(out) - price;
  out.shop.buyback.splice(index, 1); out.stash.push(item);
  return { ok: true, state: out, item, price };
}
