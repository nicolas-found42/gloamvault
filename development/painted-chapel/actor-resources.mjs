import{validateActorAtlas}from'./actor-atlas.mjs';

// Art failure leaves the existing painted actor available; it must never turn
// an otherwise playable room into a loading screen that cannot be dismissed.
export async function loadMotionResources(config,{loadJSON,loadImage}){
 const resources={keeper:null,enemy:null,failures:[]};
 await Promise.all([['keeper',config.keeperMotion],['enemy',config.enemyMotion]].map(async([role,url])=>{
  if(!url)return;
  try{
   const manifest=await loadJSON(url),base=url.slice(0,url.lastIndexOf('/')+1);
   if(!Array.isArray(manifest.sheets)||!manifest.sheets.length)throw Error('Missing actor sheet list');
   const sheets=await Promise.all(manifest.sheets.map(s=>{
    if(typeof s.file!=='string'||!s.file||s.file.includes('..')||s.file.startsWith('/')||s.file.includes(':'))throw Error('Invalid actor asset path');
    return loadImage(base+s.file);
   }));
   validateActorAtlas(manifest,sheets);resources[role]={manifest,sheets};
  }catch(error){resources.failures.push({role,reason:String(error.message||error)});}
 }));
 return resources;
}
