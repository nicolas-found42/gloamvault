// A small, persistent adventure layered onto the existing character save.
// Pure data/rules only: the caller owns item creation, storage and atomic floor transitions.
// Keep optional campaign state absent on old saves until a new journey is deliberately begun.

const CAMPAIGN_VERSION = 1;
const CAMPAIGN_ACTS = [
  {
    depth: 1, id: 'last-wick', region: 'The Ash Reliquary', title: 'The Last Wick',
    objective: 'Find the Lantern Court and break the Tallow Warden\'s vigil.',
    purpose: 'A light still burns below the Last Hearth. Find who has kept it alive.',
    bossId: 'tallow-warden', bossName: 'The Tallow Warden', bossVariant: 'tallow',
    rewardTitle: 'An offering from the last keepers',
    rewardChoices: ['ember-glaive', 'vesper-bell', 'lampwrights-coat'],
    revelation: 'The Warden was guarding a road, not a tomb. A bell answers somewhere below the water.',
    descent: 'Follow the bell into the Drowned Ossuary.',
    wickkeeper: [
      'The lamps were never meant to burn forever. Their keepers simply refused to leave.',
      'Look for the warm stone around a doorway. Even here, someone wanted travelers to find their way.',
      'The Warden carries the last wick. Bring its light home, or learn where it was meant to lead.',
    ],
    mara: [
      'A weapon is a promise about how close you intend to stand. Choose one you can keep.',
      'If you find a bell without a clapper, do not throw it away. Some things remember their own sound.',
      'I will keep a place for anything worth carrying back.',
    ],
  },
  {
    depth: 2, id: 'names-beneath-water', region: 'The Drowned Ossuary', title: 'The Names Beneath the Water',
    objective: 'Reach the Bell of Names and silence the Drowned Bellkeeper.',
    purpose: 'The flooded halls remember the people the keepers tried to save.',
    bossId: 'drowned-bellkeeper', bossName: 'The Drowned Bellkeeper', bossVariant: 'drowned',
    rewardTitle: 'A remembrance from the drowned',
    rewardChoices: ['vesper-bell', 'lampwrights-coat', 'long-night'],
    revelation: 'The names end at a furnace ledger. The city fed its brightest engine with the very light that kept it alive.',
    descent: 'Take the old service stair into the Cinder Works.',
    wickkeeper: [
      'We wrote their names above the waterline. Then the water rose.',
      'The Bellkeeper does not ring for the dead. It rings so the living will not forget.',
      'Follow the service stair. Whatever the city was feeding is still hungry.',
    ],
    mara: [
      'The flooded road brought me here once. I remember the bell more clearly than the cold.',
      'A little space to move is worth more than another inch of iron when the floor begins to answer back.',
      'There is a coat below that wastes no light. The woman who made it would have liked you.',
    ],
  },
  {
    depth: 3, id: 'unquenched-heart', region: 'The Cinder Works', title: 'The Unquenched Heart',
    objective: 'Enter the Furnace Court and extinguish the Cinder Regent.',
    purpose: 'End the engine\'s vigil before the last lamps of the Last Hearth go dark.',
    bossId: 'cinder-regent', bossName: 'The Cinder Regent', bossVariant: 'cinder',
    rewardTitle: 'A light that belongs to you',
    // One alternative weapon and two items that can support the weapon already
    // worn. These use existing equipment slots; there is no extra relic slot.
    rewardChoices: ['long-night', 'lampwrights-coat', 'vesper-bell'],
    revelation: 'The furnace was not the source of the light. It was the thing consuming it.',
    descent: 'Carry the quiet back to the Last Hearth.',
    wickkeeper: [
      'They called it progress when the furnace first took a name. After that, they stopped keeping count.',
      'You need not feed it. You need not take its place.',
      'Come back when it is quiet. A hearth should be a place to rest, not a thing that asks for more.',
    ],
    mara: [
      'The Regent will offer you every light it has stolen. Keep your own.',
      'I have set aside the best of my shelf. Whatever happens below, you should go there prepared.',
      'There will be a fire here when you return. An ordinary one.',
    ],
  },
];

const CAMPAIGN_ENDING = {
  title: 'A Light Brought Home',
  subtitle: 'The Last Hearth',
  paragraphs: [
    'The furnace falls silent. For the first time in a generation, the lamps above it no longer lean toward the dark.',
    'At the Last Hearth, Mara lowers her lantern. The Wickkeeper closes the ledger. No new name is needed tonight.',
    'You place your light beside the fire. It is small. It is enough.',
  ],
  replay: 'The Long Vigil remains: walk the three roads again, carrying the same flame between them.',
};

const CAMPAIGN_OATHS = [
  { id: 'none', name: 'The Keeper\'s Road', unlockVictories: 0,
    description: 'Follow the three roads, rest at camp and bring their light home.' },
  { id: 'long-vigil', name: 'The Long Vigil', unlockVictories: 1,
    description: 'A voluntary return journey. Portals still bank treasure, but returning from camp does not refill flame. Ordinary healing, spells and relics remain available.' },
];

const CP_KINDS = ['votive-reliquary', 'ember-inscription'];
const CP_depth = value => Number.isInteger(value) && value >= 1 && value <= 3 ? value : 0;
const CP_count = (value, fallback = 0) => Number.isFinite(value) ? Math.max(0, Math.min(1_000_000, Math.floor(value))) : fallback;
const CP_copy = value => JSON.parse(JSON.stringify(value));

/** Bounded plain state. This does not create a campaign field on a character by itself. */
function normaliseCampaign(raw) {
  const value = raw && typeof raw === 'object' && !Array.isArray(raw) && raw.v === CAMPAIGN_VERSION ? raw : {};
  const supplied = new Set(Array.isArray(value.seals) ? value.seals : []), seals = [];
  for (let depth = 1; depth <= 3 && supplied.has(depth); depth++) seals.push(depth);
  const completed = seals.length === 3;
  const victories = Math.max(completed ? 1 : 0, CP_count(value.victories));
  const act = completed ? 3 : Math.min(CP_depth(value.act) || 1, seals.length + 1);
  const claimed = [1, 2, 3].filter(depth => Array.isArray(value.claimed) && value.claimed.includes(depth));
  const discoveryKeys = CAMPAIGN_ACTS.flatMap(a => CP_KINDS.map(kind => a.depth + ':' + kind));
  return {
    v: CAMPAIGN_VERSION, act, seals, claimed,
    discoveries: discoveryKeys.filter(key => Array.isArray(value.discoveries) && value.discoveries.includes(key)),
    journey: Math.max(1, CP_count(value.journey, 1)), victories,
    oath: value.oath === 'long-vigil' && victories > 0 ? 'long-vigil' : 'none',
    completed, endingSeen: completed && value.endingSeen === true,
  };
}

/** Existing active progress is never reset by an ordinary camp visit or new floor. */
function startCampaign(raw, options = {}) {
  const state = normaliseCampaign(raw);
  if (!state.completed || options.restart !== true) return state;
  const next = normaliseCampaign({
    ...state, act: 1, seals: [], journey: Math.min(1_000_000, state.journey + 1), endingSeen: false,
    oath: options.oath === 'long-vigil' ? 'long-vigil' : 'none',
  });
  return next;
}

/**
 * Choose a NEW expedition from camp. Returning through a waiting portal must use
 * its existing floor/run instead; merely visiting camp or dying never calls this.
 * A defeated current boss opens the next story act without requiring the player
 * to have taken the continuous stair. Explicit older regions remain side trips.
 */
function campaignEntry(raw, options = {}) {
  const state = startCampaign(raw);
  const implicit = options.depth === undefined || options.depth === null;
  const requested = CP_depth(options.depth);
  if (!implicit && !requested) return { state, depth: state.act, story: false };
  if (state.completed) return { state, depth: requested || state.act, story: false };
  if (implicit) {
    if (state.seals.includes(state.act) && state.act < 3) state.act += 1;
    return { state, depth: state.act, story: !state.seals.includes(state.act) };
  }
  if (requested === state.act + 1 && state.seals.includes(state.act)) {
    state.act = requested;
    return { state, depth: requested, story: !state.seals.includes(requested) };
  }
  return { state, depth: requested, story: requested === state.act && !state.seals.includes(requested) };
}

function campaignAct(depth = 1) {
  return CP_copy(CAMPAIGN_ACTS[(CP_depth(depth) || 1) - 1]);
}

/** Record entitlement at a real current-act boss death, before any return or floor change. */
function recordCampaignBoss(raw, event = {}) {
  const state = normaliseCampaign(raw), depth = CP_depth(event.depth);
  if (event.bossDown !== true) return { state, changed: false, rewardReady: false, reason: 'boss-alive' };
  if (!depth || depth !== state.act) return { state, changed: false, rewardReady: false, reason: 'wrong-act' };
  if (state.seals.includes(depth)) return { state, changed: false, rewardReady: !state.claimed.includes(depth), reason: 'already-recorded' };
  if (depth > 1 && !state.seals.includes(depth - 1)) return { state, changed: false, rewardReady: false, reason: 'earlier-act' };
  state.seals.push(depth);
  if (depth === 3) { state.completed = true; state.victories = Math.min(1_000_000, state.victories + 1); }
  return { state, changed: true, rewardReady: !state.claimed.includes(depth), reason: null };
}

function campaignReward(raw, depth) {
  const state = normaliseCampaign(raw), valid = CP_depth(depth), act = campaignAct(valid || 1);
  return {
    depth: valid, eligible: !!valid && state.seals.includes(valid) && !state.claimed.includes(valid),
    claimed: !!valid && state.claimed.includes(valid), title: act.rewardTitle,
    choices: valid ? act.rewardChoices.slice() : [],
  };
}

/** Caller must create/bank this item and save this flag in the SAME successful checkpoint. */
function claimCampaignReward(raw, event = {}) {
  const state = normaliseCampaign(raw), reward = campaignReward(state, event.depth);
  if (!reward.depth) return { ok: false, state, named: null, reason: 'invalid-act' };
  if (reward.claimed) return { ok: false, state, named: null, reason: 'already-claimed' };
  if (!reward.eligible) return { ok: false, state, named: null, reason: 'boss-alive' };
  if (!reward.choices.includes(event.named)) return { ok: false, state, named: null, reason: 'invalid-relic' };
  state.claimed.push(reward.depth); state.claimed.sort((a, b) => a - b);
  return { ok: true, state, named: event.named, reason: null };
}

/** A preview/guard only. Opening this view cannot move floors or discard treasure. */
function campaignDescent(raw, event = {}) {
  const state = normaliseCampaign(raw), depth = CP_depth(event.depth);
  const base = { nextDepth: null, unclaimedReward: !!depth && campaignReward(state, depth).eligible };
  if (!depth || depth !== state.act) return { ...base, ok: false, kind: 'blocked', reason: 'wrong-act' };
  if (event.bossDown !== true || !state.seals.includes(depth)) return { ...base, ok: false, kind: 'blocked', reason: 'boss-alive' };
  if (event.confirmed !== true) return { ...base, ok: false, kind: 'blocked', reason: CP_count(event.lootRemaining) > 0 ? 'uncollected-loot' : 'confirmation-required' };
  return { ...base, ok: true, kind: depth === 3 ? 'ending' : 'descend', nextDepth: depth < 3 ? depth + 1 : null, reason: null };
}

/** Root owns banking/clear tally/floor generation and rolls all of them back if storage fails. */
function advanceCampaign(raw, event = {}) {
  const state = normaliseCampaign(raw), decision = campaignDescent(state, event);
  if (!decision.ok) return { ...decision, state, ending: null };
  if (decision.kind === 'descend') state.act = decision.nextDepth;
  return { ...decision, state, ending: decision.kind === 'ending' ? CP_copy(CAMPAIGN_ENDING) : null };
}

function recordCampaignDiscovery(raw, event = {}) {
  const state = normaliseCampaign(raw), depth = CP_depth(event.depth);
  if (!depth || !CP_KINDS.includes(event.kind) || event.claimed !== true) return state;
  const key = depth + ':' + event.kind;
  if (!state.discoveries.includes(key)) state.discoveries.push(key);
  return normaliseCampaign(state);
}

/** Portal, death and reload preserve act/seals/reward flags. Only final-view acknowledgement changes. */
function campaignEvent(raw, event = 'visit') {
  const state = normaliseCampaign(raw);
  if (event === 'ending-seen' && state.completed) state.endingSeen = true;
  return state;
}

function campaignRules(raw) {
  const state = normaliseCampaign(raw);
  return { oath: state.oath, portalRestoresFlame: state.oath !== 'long-vigil', bankTreasure: true };
}

function campaignDialogue(raw, npc = 'wickkeeper') {
  const state = normaliseCampaign(raw);
  if (state.completed) return npc === 'mara'
    ? ['An ordinary fire. I had almost forgotten the smell of one.', 'My shelf is still here. Some roads are worth walking twice.', 'Tonight, you can simply sit.']
    : ['No new name tonight.', 'The dead can keep their rest. We will keep the hearth.', 'What comes next can wait until morning.'];
  const act = campaignAct(state.act);
  return (npc === 'mara' ? act.mara : act.wickkeeper).slice();
}

function campaignJournal(raw) {
  const state = normaliseCampaign(raw), act = campaignAct(state.act);
  return {
    title: state.completed ? CAMPAIGN_ENDING.title : act.title,
    objective: state.completed ? 'Return to the Last Hearth. Your light is your own again.' : state.seals.includes(state.act) ? act.descent : act.objective,
    act: state.act, journey: state.journey, completed: state.completed,
    oath: CAMPAIGN_OATHS.find(o => o.id === state.oath).name,
    chapters: CAMPAIGN_ACTS.map(chapter => ({
      depth: chapter.depth, title: chapter.title, region: chapter.region,
      status: state.seals.includes(chapter.depth) ? 'complete' : chapter.depth === state.act ? 'current' : 'locked',
      objective: chapter.objective, revelation: state.seals.includes(chapter.depth) ? chapter.revelation : null,
      discoveries: CP_KINDS.filter(kind => state.discoveries.includes(chapter.depth + ':' + kind)).length,
      discoveriesTotal: CP_KINDS.length,
      reward: campaignReward(state, chapter.depth),
    })),
    replayAvailable: state.completed, victories: state.victories,
  };
}
