// Mara's trading ledger. All actions identify objects by UID; this module never changes a save.

const MK_PAGE_SIZE = 18;
const MARKET_SALE_FILTERS = Object.freeze(['all', ...BULK_SALE_RARITIES, 'relic', 'named']);
const mkEscape = (value) => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const mkGold = (value) => Math.max(0, Math.trunc(Number.isFinite(value) ? value : 0)).toLocaleString('en-US');
let mkPortrait = null;

/** Original illustrated portrait, sharing the camp figure's teal coat, ivory collar and brass. */
function merchantPortraitDataUrl() {
  if (mkPortrait) return mkPortrait;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="136" viewBox="0 0 120 136">
  <defs><linearGradient id="coat" x2="1" y2="1"><stop stop-color="#43605c"/><stop offset=".55" stop-color="#263e40"/><stop offset="1" stop-color="#14282d"/></linearGradient><linearGradient id="hood" x2=".7" y2="1"><stop stop-color="#52706a"/><stop offset=".5" stop-color="#294444"/><stop offset="1" stop-color="#152c32"/></linearGradient><linearGradient id="skin" x2="1" y2=".2"><stop stop-color="#785c4b"/><stop offset=".55" stop-color="#b18b68"/><stop offset="1" stop-color="#d2ae7d"/></linearGradient><radialGradient id="light"><stop stop-color="#f5c575" stop-opacity=".32"/><stop offset="1" stop-color="#d48944" stop-opacity="0"/></radialGradient></defs>
  <path fill="#11151c" stroke="#836d4e" d="M5 17 20 5h80l15 12v105l-15 9H20l-15-9z"/><path fill="none" stroke="#635444" stroke-width=".7" d="m10 20 14-10h72l14 10v99l-14 7H24l-14-7z"/>
  <path stroke="#3e4b4b" fill="none" d="M17 36h86M17 100h86M31 14v108M90 14v108" opacity=".45"/><path fill="url(#light)" d="M28 38h87v91H28z"/>
  <path fill="#131e24" d="m16 124 9-31 20-12h30l22 13 8 30z"/><path fill="url(#coat)" stroke="#65736a" stroke-width="1" d="m20 124 10-29 16-12 29-1 19 14 7 28z"/>
  <path fill="#b5aa8b" d="m44 79 16 9 17-10-3 15-14 7-15-8z"/><path fill="#e0cfaa" d="m46 81 14 7-3 7-10-5z"/><path fill="#877a63" d="m62 89 13-7-3 10-10 6z"/>
  <path fill="url(#hood)" stroke="#798879" stroke-width="1.2" d="m31 76 5-32 15-21 17-3 16 12 8 28-5 21-13 9-26-1z"/>
  <path fill="#1a282d" d="m40 70 4-24 12-15 14 2 12 16 3 24-12 12-22-1z"/><path fill="url(#skin)" d="m46 49 9-11 15 1 10 14-2 18-8 11-15-2-9-12z"/>
  <path fill="#645246" d="m47 50 9-10 15 1-11 4-7 12-2 15-5-5z"/><path fill="#293136" d="m45 51 7-12 17-5 8 10-12-2-12 9z"/>
  <path fill="#e2c495" d="m56 52 7-2 1 2-7 2zm14-1 7 1-1 2-6-1z"/><path fill="#252a2b" d="M59 52h3v2h-3zm13 1h3v2h-3z"/>
  <path fill="none" stroke="#6f5547" stroke-width="1.2" d="m66 54-2 10 4 1m-9 7 10 1 4-3"/><path fill="#d9b88a" d="m68 58 3 8-3-1z"/>
  <path fill="none" stroke="#8e9b87" stroke-width=".8" d="m39 60 2-13 13-19m25 9 6 12 2 19M31 102l8-11m43 1 10 12"/>
  <path fill="#79654d" stroke="#c3a268" stroke-width=".8" d="m44 94 12 2-1 9-12-2z"/><path fill="#d5b577" d="m47 97 5 1-1 4-5-1z"/>
  <path stroke="#79604b" stroke-width="5" d="m78 88-16 36"/><path stroke="#a88960" stroke-width="1" d="m79 88-16 36"/>
  <path fill="#6e513b" stroke="#a88960" d="m65 111 20 1 4 14-25-1z"/><path fill="#98734b" d="m69 114 13 1 1 3-14-1z"/><path fill="#c0a56c" d="M75 113h3v7h-3z"/>
  <path fill="#222932" stroke="#a98a53" stroke-width="1.3" d="m89 84 2-16 8-5 8 6 1 18-10 5z"/><path fill="#b98243" d="m93 70 5-3 5 4 1 12-6 4-6-4z"/><path fill="#edbc6e" d="M96 71h5v12h-5z"/><path fill="#ffe1a1" d="m98 72 2 4-1 6-2-1z"/><path stroke="#d1ac68" fill="none" d="m93 69 1-7 7-2 4 8m-15 17 17-1m-10-18v22"/>
  <path stroke="#b19768" stroke-width=".8" d="M15 22h8m-8 4h4m78-4h8m-4 4h4M16 115h7m74 0h8"/><path fill="#c6ab77" d="m57 8 3-3 3 3-3 3z"/>
  </svg>`;
  mkPortrait = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  return mkPortrait;
}

function mkItemCard(item, equipped, picks, actions) {
  const guide = quickItemGuidance(item, equipped, {picks});
  const rows = compareItemStats(item, equipped, picks).map(row => `<div class="gv-stat-row" data-stat="${mkEscape(row.key)}"><dt>${mkEscape(row.label)}</dt><dd><span>${mkEscape(row.beforeText)} → ${mkEscape(row.afterText)}</span><span class="gv-stat-change ${row.verdict}">${row.verdict === 'up' ? '▲ Better' : row.verdict === 'down' ? '▼ Worse' : row.verdict === 'different' ? 'Different' : '= Same'}${row.deltaText ? ' (' + mkEscape(row.deltaText) + ')' : ''}</span></dd></div>`).join('');
  return `<div class="gv-item" data-item-uid="${mkEscape(item.uid)}" data-rarity="${mkEscape(item.rarity)}" style="--rc:${guide.rarityColor}"><div class="gv-item-heading"><img class="gv-item-icon" src="${iconDataUrl(item,48)}" alt="${mkEscape(item.name)} icon" width="48" height="48"><div class="gv-item-title"><b>${mkEscape(item.name)}</b>${renderItemGuidance(item,equipped,{picks})}<span class="gv-core">${itemCoreStats(item).map(stat => `<span>${mkEscape(stat)}</span>`).join('')}</span></div></div><details class="gv-item-details"><summary>Details</summary><p class="gv-compare-label">Compared with ${mkEscape(equipped[item.slot]?.name || 'your empty ' + item.slot + ' slot')}</p><dl class="gv-stat-compare">${rows}</dl><ul>${(item.lines || []).map(line => `<li>${mkEscape(line)}</li>`).join('')}</ul>${item.mods?.drink > 0 ? `<p class="gv-compare-label">${LEECH_HELP}</p>` : ''}${item.flavour ? `<em>${mkEscape(item.flavour)}</em>` : ''}</details><div class="gv-row">${actions}</div></div>`;
}

/**
 * renderMarket(save, {tab,query,page,note,warning,itemCard}) returns the complete ledger markup.
 * Optional itemCard(item,{delta,actions,showSellValue}) keeps root-authored relic descriptions in every view.
 * Root owns transactions and restores both scroll containers/open Details after a refresh.
 */
function renderMarket(state, options = {}) {
  const tab = ['buy','sell','buyback'].includes(options.tab) ? options.tab : 'buy';
  const equipped = options.equipped || state.equipped || {};
  const picks = options.picks || state.char?.picks || {};
  const gold = goldOf(state);
  const query = typeof options.query === 'string' ? options.query : '';
  const needle = query.toLowerCase().trim();
  const saleRarity = MARKET_SALE_FILTERS.includes(options.saleRarity) ? options.saleRarity : 'all';
  const all = tab === 'sell' ? saleListing(state) : tab === 'buyback' ? buybackListing(state) : shopListing(state);
  const filtered = all.filter(({item}) =>
    (tab !== 'sell' || saleRarity === 'all' || (item.named ? 'named' : item.rarity) === saleRarity) &&
    (!needle || [item.name,item.slot,...(item.lines || [])].join(' ').toLowerCase().includes(needle)));
  const pages = Math.max(1, Math.ceil(filtered.length / MK_PAGE_SIZE));
  const requestedPage = Number(options.page);
  const page = Math.max(0, Math.min(pages - 1, Number.isFinite(requestedPage) ? Math.trunc(requestedPage) : 0));
  const shown = filtered.slice(page * MK_PAGE_SIZE, (page + 1) * MK_PAGE_SIZE);
  const headings = {buy:'Mara’s shelf',sell:'From your stash',buyback:'The buyback shelf'};
  const descriptions = {buy:'A small collection chosen for the next descent. Compare each piece with what you wear.',sell:'Only stashed gear is offered here. What you wear and carry into the vault stays with you.',buyback:'Your last 12 sales. Buy a piece back for the gold Mara paid you.'};
  const actions = {buy:'Buy',sell:'Sell',buyback:'Buy back'};
  const attributes = {buy:'data-buy-uid',sell:'data-sell-uid',buyback:'data-buyback-uid'};
  const quote = tab === 'sell' && BULK_SALE_RARITIES.includes(saleRarity) ? bulkSaleQuote(state, saleRarity) : null;
  const bulkSales = tab === 'sell' ? `<section class="gv-market-bulk" aria-label="Sell stash by rarity"><div class="gv-market-bulk-row"><label for="gv-market-bulk-rarity">Rarity<select id="gv-market-bulk-rarity">${MARKET_SALE_FILTERS.map(id => `<option value="${id}" ${id === saleRarity ? 'selected' : ''}>${id === 'all' ? 'All rarities' : RARITY[id].name + (id === 'worn' ? ' (common)' : '')}</option>`).join('')}</select></label>${quote ? `<button type="button" class="gv-mini gv-market-bulk-button" data-bulk-sell="${saleRarity}" ${quote.ok ? '' : 'disabled'}>Sell all ${quote.count} ${RARITY[saleRarity].name} · <span class="gv-market-coin">${mkGold(quote.price)} gold</span></button>` : ''}</div><p class="gv-market-bulk-scope">${quote ? `All ${RARITY[saleRarity].name} gear in your stash, including search-hidden pieces. Equipped gear, your pack, Relics and Named pieces stay with you.` : 'Choose an item below to sell it individually. Bulk sales are available for Worn, Fine and Rare gear.'}</p><p class="gv-market-bulk-buyback${quote?.unrecoverable ? ' is-warning' : ''}">${quote?.unrecoverable ? `Only the last ${quote.recoverable} of these ${quote.count} pieces will remain on the buyback shelf.` : 'Buyback keeps only the last 12 sales.'}</p>${quote && !quote.ok && quote.reason !== 'nothing-to-sell' ? `<p class="gv-market-bulk-error" role="status">${mkEscape(TRADE_REASON[quote.reason])}</p>` : ''}</section>` : '';
  const cards = shown.map(({item,price}) => {
    const affordable = tab === 'sell' || price <= gold;
    const action = `<button type="button" class="gv-mini gv-market-trade" ${attributes[tab]}="${mkEscape(item.uid)}" ${affordable ? '' : 'disabled'}>${actions[tab]} · <span class="gv-market-coin">${mkGold(price)} gold</span></button>${!affordable ? `<span class="gv-market-shortfall">${mkGold(price-gold)} more gold needed</span>` : ''}`;
    const delta = Math.sign(quickItemGuidance(item,equipped,{picks}).delta);
    return `<article class="gv-market-offer">${typeof options.itemCard === 'function' ? options.itemCard(item,{delta,actions:action,showSellValue:false}) : mkItemCard(item,equipped,picks,action)}</article>`;
  }).join('');
  const empty = needle ? 'No matching gear on this shelf.' : tab === 'sell' ? saleRarity === 'all' ? 'Your stash has nothing to sell. Bring something back from the vault.' : `No ${RARITY[saleRarity].name} gear in your stash.` : tab === 'buyback' ? 'No recent sales. Anything you sell will appear here.' : 'This shelf is empty. Mara finds new stock after a cleared expedition.';
  return `<header class="gv-market-masthead"><img class="gv-market-portrait" src="${merchantPortraitDataUrl()}" alt="Mara in a teal hood, carrying her brass lantern" width="120" height="136"><div class="gv-market-intro"><p class="gv-eyebrow">The Last Hearth · trade & discoveries</p><h1>Mara, the Lamplighter</h1><p class="gv-market-quote">“Bring me what the dark gave up.”</p></div><div class="gv-market-wallet" aria-label="${mkGold(gold)} earned gold"><span>Gold</span><strong>${mkGold(gold)}</strong><small>Carried safely at camp</small></div></header>
    <div class="gv-market-topline"><nav class="gv-market-tabs" aria-label="Merchant shelves">${[['buy','Buy'],['sell','Sell'],['buyback','Buyback']].map(([id,label]) => `<button type="button" class="gv-mini ${tab===id?'is-selected':''}" data-market-tab="${id}" aria-pressed="${tab===id}">${label}</button>`).join('')}</nav><button type="button" class="gv-mini" id="gv-camp-menu">Back to camp</button></div>
    <div class="gv-market-feedback"><p class="gv-checkpoint-note ${options.warning?'is-warning':''}" role="status">${mkEscape(options.note || 'New wares after a clear. Recent sales can be bought back.')}</p></div>
    <section class="gv-market-shelf" aria-labelledby="gv-market-heading"><div class="gv-market-shelf-heading"><div><h2 id="gv-market-heading" tabindex="-1">${headings[tab]}</h2><p class="gv-market-guidance">${descriptions[tab]}</p></div><label class="gv-market-search-label">Find gear<input type="search" id="gv-market-search" class="gv-stash-search" value="${mkEscape(query)}" placeholder="Name, slot or effect" autocomplete="off"></label></div>${bulkSales}<div class="gv-grid gv-market-grid">${cards || `<p class="gv-empty">${empty}</p>`}</div>
    ${pages>1 ? `<div class="gv-stash-pages gv-market-pages"><button type="button" class="gv-mini" data-market-page="${page-1}" ${page===0?'disabled':''}>Previous</button><span>Page ${page+1} of ${pages} · ${filtered.length} pieces</span><button type="button" class="gv-mini" data-market-page="${page+1}" ${page===pages-1?'disabled':''}>Next</button></div>` : `<p class="gv-market-count">${filtered.length} ${filtered.length===1?'piece':'pieces'} · compared with your equipped slot</p>`}</section>`;
}
