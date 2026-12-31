// Legacy item identities are repaired without deleting, merging or rerolling possessions.
// The merchant and persisted item format use positive integer identities up to one billion.
const ITEM_ID_MAX = 1_000_000_000;
const ID_BOUNDARY_HEADROOM = 10_000;

// These bounds deliberately exceed six maximum-strength level99 affixes plus base stats.
// They reject corrupt magnitudes; they are not the current generation/balance bands.
const SAVED_MOD_BOUNDS = {
  dmg:1000,dmgMul:32,swingMul:16,reach:2000,arc:16,knock:12000,
  light:3000,flame:5000,move:16,drink:512,burn:1500,crit:16,
  darkMul:64,dodgeCd:32,pickup:4096,
};

function boundSavedItemNumber(key,value) {
  if(typeof value!=='number'||!Number.isFinite(value))return undefined;
  const bound=SAVED_MOD_BOUNDS[key]||1_000_000;
  return Math.max(-bound,Math.min(bound,value));
}

const ID_valid = uid => Number.isInteger(uid)&&uid>0&&uid<=ITEM_ID_MAX;
const ID_item = value => value&&typeof value==='object'&&typeof value.base==='string'&&typeof value.slot==='string';
function ID_copy(value) {
  if(Array.isArray(value))return value.map(ID_copy);
  if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([key,child])=>[key,ID_copy(child)]));
  return value;
}
function ID_boundNumbers(item) {
  let out=item;
  for(const [key,value] of Object.entries(item.mods||{})) {
    if(typeof value!=='number')continue;
    const bounded=boundSavedItemNumber(key,value);
    if(bounded===value)continue;
    if(out===item)out={...item,mods:{...item.mods}};
    if(bounded===undefined)delete out.mods[key];else out.mods[key]=bounded;
  }
  if(Array.isArray(item.affixes)) {
    let changed=false;
    const affixes=item.affixes.map(affix=>{
      if(!affix||typeof affix!=='object'||!affix.v||typeof affix.v!=='object')return affix;
      let clean=affix;
      for(const [key,value] of Object.entries(affix.v)) {
        if(typeof value!=='number')continue;
        const bounded=boundSavedItemNumber(key,value)??0;
        if(bounded===value)continue;
        if(clean===affix)clean={...affix,v:{...affix.v}};
        clean.v[key]=bounded;changed=true;
      }
      return clean;
    });
    if(changed)out={...out,affixes};
  }
  return out;
}
function ID_records(save,vault) {
  const out=[];
  const take=(parent,key)=>{if(parent&&ID_item(parent[key]))out.push({parent,key,item:parent[key]});};
  // Equipment owns its existing identity before any formerly colliding stash item.
  for(const slot of ['weapon','guard','charm','ring','amulet'])take(save?.equipped,slot);
  for(let i=0;i<(save?.stash?.length||0);i++)take(save.stash,i);
  for(let i=0;i<(save?.shop?.stock?.length||0);i++)take(save.shop.stock,i);
  for(const entry of save?.shop?.buyback||[])take(entry,'item');
  for(let i=0;i<(vault?.pack?.length||0);i++)take(vault.pack,i);
  for(const drop of vault?.drops||[])take(drop,'item');
  return out;
}

/**
 * Return the same input references when identities and numeric integrity already agree.
 * On repair, clone both halves of the matching checkpoint and change only identities or
 * corrupt modifier magnitudes. Equal records remain separate possessions: none are
 * deduplicated. Root commits the returned pair together.
 */
function repairItemIdentities(save,vault=null) {
  const records=ID_records(save,vault),headroom=Math.max(ID_BOUNDARY_HEADROOM,records.length*2+1);
  const largest=records.reduce((max,{item})=>ID_valid(item.uid)?Math.max(max,item.uid):max,0);
  // A billion prior discoveries cannot fit the local checkpoint. Near-ceiling forged IDs
  // are rebased into ordinary space so generation and later normalization cannot collide.
  const rebase=largest>ITEM_ID_MAX-headroom;
  const eligible=uid=>ID_valid(uid)&&(!rebase||uid<100_000_000);
  let maxId=records.reduce((max,{item})=>eligible(item.uid)?Math.max(max,item.uid):max,0);
  const used=new Set(),uids=[];
  let changed=false;
  for(const {item} of records){
    let uid=item.uid;
    if(!eligible(uid)||used.has(uid)){uid=++maxId;changed=true;}
    if(ID_boundNumbers(item)!==item)changed=true;
    used.add(uid);uids.push(uid);
  }
  if(!changed)return {save,vault,changed:false,maxId};
  const outSave=ID_copy(save),outVault=ID_copy(vault),copies=ID_records(outSave,outVault);
  copies.forEach(({parent,key,item},index)=>{
    const bounded=ID_boundNumbers(item);
    if(item.uid!==uids[index])parent[key]={...bounded,uid:uids[index]};
    else if(bounded!==item)parent[key]=bounded;
  });
  return {save:outSave,vault:outVault,changed:true,maxId};
}
