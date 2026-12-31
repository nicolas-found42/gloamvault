// Combat identities and bounded threat geometry shared by the engine and its checks.
// Pressure pass: faster commitment and costlier mistakes, unchanged HP/tells.
// Recovery remains long enough for a knife counter; no adaptive stat scaling.
const ENCOUNTER_ENEMIES = {
  husk: { hp:44,speed:92,r:9,dmg:16,xp:12,aggro:200,startRange:34,windup:.52,strike:.14,lunge:195,reach:34,arc:1.9,recover:.60,drop:.3 },
  skitter: { hp:22,speed:164,r:7,dmg:10,xp:7,aggro:300,startRange:27,windup:.36,strike:.13,lunge:175,reach:28,arc:1.7,recover:.52,drop:.14 },
  wisp: { hp:34,speed:66,r:8,dmg:15,xp:16,aggro:340,keep:150,windup:.75,recover:1.0,drop:.4 },
  sentinel: { hp:72,speed:94,r:12,dmg:23,xp:24,aggro:260,startRange:64,windup:.78,strike:.24,lunge:155,reach:55,arc:1.8,recover:.90,drop:.5 },
  cantor: { hp:42,speed:64,r:9,dmg:19,xp:25,aggro:300,keep:170,windup:1.15,recover:1.4,strike:.2,drop:.5 },
  warden: { hp:360,speed:88,r:17,dmg:28,xp:140,aggro:999,drop:1 },
};

const BOSS_IDENTITIES = {
  tallow:{name:'The Tallow Warden',title:'Keeper of the Last Flame',phase:'The candle breaks',color:'#edb76a',pattern:['sweep','snuff','sweep','rite','call']},
  drowned:{name:'The Drowned Bellkeeper',title:'Every name beneath the water',phase:'The drowned choir rises',color:'#85c9d1',pattern:['sweep','rite','fan','sweep','call']},
  cinder:{name:'The Cinder Regent',title:'A crown that will not go cold',phase:'The furnace opens',color:'#ed8d65',pattern:['sweep','furrow','sweep','rite','fan']},
};

function bossIdentity(variant) { return BOSS_IDENTITIES[variant] || BOSS_IDENTITIES.tallow; }

/** Front armor protects an alert sentinel. A committed blow exposes it. */
function sentinelGuardMultiplier(foe,attacker,{magic=false,proc=false}={}) {
  if(foe?.kind!=='sentinel'||magic||proc||!['idle','chase'].includes(foe.state))return 1;
  const angle=Math.atan2(attacker.y-foe.y,attacker.x-foe.x)-(foe.face||0);
  return Math.abs(Math.atan2(Math.sin(angle),Math.cos(angle)))<1.05 ? .32 : 1;
}

/** A cycle creates learnable attack grammar. Extra bodies cap the summon branch. */
function nextBossAttack(variant,index=0,{liveAdds=0,phase=1}={}) {
  const pattern=bossIdentity(variant).pattern;
  let attack=pattern[Math.abs(Math.floor(Number(index)||0))%pattern.length];
  if(attack==='call'&&liveAdds>=3)attack='rite';
  return {attack,windup:attack==='sweep'?(phase===2?.58:.76):1.15};
}

/** World-space circles use exactly the same radius for the visual tell and damage. */
function hostileRiteContains(rite,point) {
  if(!rite||!point||![rite.x,rite.y,rite.r,point.x,point.y].every(Number.isFinite))return false;
  const d=Math.hypot(point.x-rite.x,point.y-rite.y);
  return d<=Math.max(0,rite.r)&&d>=Math.max(0,rite.inner||0);
}

function bossRites(variant,{origin,target,phase=1,owner=0}={}) {
  if(!origin||!target)return [];
  const common={owner,kind:'boss',variant,damage:phase===2?19:15,t:0,hit:false};
  if(variant==='drowned')return [-1,0,1].map((side,i)=>({...common,x:target.x+side*62,y:target.y+(side?24:0),r:35,inner:0,delay:1.05+i*.15,life:1.6+i*.15}));
  if(variant==='cinder'){
    const a=Math.atan2(target.y-origin.y,target.x-origin.x);
    return Array.from({length:6},(_,i)=>({...common,x:origin.x+Math.cos(a)*(48+i*35),y:origin.y+Math.sin(a)*(48+i*35),r:26,inner:0,delay:1.05+i*.075,life:1.6+i*.075}));
  }
  return [{...common,x:origin.x,y:origin.y,r:118,inner:52,delay:1.15,life:1.75}];
}

/** Nearby companions react to visible combat, not through walls or across a floor.
 * Snapshot selection prevents iteration-order wake chains. The player must also
 * remain nearby, so a distant chasing enemy cannot relay an endless alarm.
 */
function alertedPackmates(foes, player, canSee, playing = true) {
  if (!playing || !player) return [];
  const engaged = foes.filter(f => f.alive && f.kind !== 'warden' &&
    ['chase', 'windup', 'strike', 'recover', 'stagger'].includes(f.state) &&
    Math.hypot(f.x-player.x, f.y-player.y) <= 300 &&
    canSee(f.x,f.y,player.x,player.y));
  return foes.filter(f => f.alive && f.kind !== 'warden' && f.state === 'idle' &&
    Math.hypot(f.x-player.x, f.y-player.y) <= 340 &&
    engaged.some(other => Math.hypot(f.x-other.x, f.y-other.y) <= 150 &&
      canSee(f.x, f.y, other.x, other.y)));
}

/** Regional area denial, frozen at cast time. Full original warning time;
 * extra circles extend space rather than stacking unavoidable target damage.
 */
function cantorRites({depth = 1, origin, target, owner, damage = 19, delay = 1.15} = {}) {
  const tier = Math.max(1, Math.min(3, Math.floor(Number(depth) || 1)));
  const a = Math.atan2(target.y-origin.y, target.x-origin.x);
  const common = {kind:'cantor', inner:0, t:0, owner, damage, hit:false};
  const offsets = tier === 1 ? [[0,0]] : tier === 2 ? [[0,0],[(Number(owner) || 0) % 2 ? -88 : 88,0]] : [[0,0],[0,88],[0,176]];
  return offsets.map(([side, forward],i) => ({...common,
    x:target.x-Math.sin(a)*side+Math.cos(a)*forward,
    y:target.y+Math.cos(a)*side+Math.sin(a)*forward,
    r:42, delay:delay+(tier===3?i*.18:0),
    life:delay+(tier===3?i*.18:0)+.55}));
}

/** Extra marks are optional: retain the original attack when local geometry
 * offers no sampled collision-free escape from the combined formation. This
 * is a conservative placement gate, not a guarantee against other combatants.
 */
function fitCantorRites(rites, {origin, target, canSee, isFree, existing = []}) {
  if (rites.length < 2) return rites;
  const filtered = rites.filter((r,i) => i === 0 ||
    (isFree(r.x,r.y,6) && canSee(origin.x,origin.y,r.x,r.y)));
  const danger = [...filtered, ...existing.filter(r => !r.dead)];
  const escape = Array.from({length:16},(_,i)=>i*Math.PI/8).some(a => {
    for(let step=1;step<=12;step++) {
      const x=target.x+Math.cos(a)*step*5, y=target.y+Math.sin(a)*step*5;
      if(!isFree(x,y,10))return false;
    }
    const end={x:target.x+Math.cos(a)*60,y:target.y+Math.sin(a)*60};
    return danger.every(r=>!hostileRiteContains(r,end));
  });
  return escape ? filtered : rites.slice(0,1);
}
