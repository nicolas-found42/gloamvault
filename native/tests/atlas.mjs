import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createAtlasActor} from '../../development/painted-chapel/actor-atlas.mjs';
import {sceneConfig} from '../../development/painted-chapel/projection.mjs';
for(const name of process.argv.slice(2)){
 const path='.scratch/package/'+name+'/';
 const manifest=JSON.parse(fs.readFileSync(path+'manifest.json'));
 const sheets=manifest.sheets.map(s=>{
  const buf=fs.readFileSync(path+s.file);
  assert.equal(createHash('sha256').update(buf).digest('hex'),s.sha256);
  return {width:buf.readUInt32BE(16),height:buf.readUInt32BE(20)};
 });
 const actor=createAtlasActor({manifest,sheets});
 let n=0;
 for(const clip of Object.values(manifest.clips))for(const frames of clip.frames)for(const frame of frames){
  assert(frame.bladeGrip.every(Number.isFinite)&&frame.bladeTip.every(Number.isFinite));
  if(name!=='enemy')assert(frame.lantern.every(Number.isFinite));
  n++;
 }
 assert.equal(n,328);
 for(let i=0;i<8;i++){
  const pose=actor.prepare({time:0},{x:0,z:0,phase:'strike',phaseTime:.31,health:3,yaw:manifest.directions[i].yaw},sceneConfig.hero,{x:1130,y:610});
  assert.equal(pose.phase,.31);assert.equal(pose.direction,i);
 }
 console.log(name,n,actor.metadata.decodedBytes);
}
