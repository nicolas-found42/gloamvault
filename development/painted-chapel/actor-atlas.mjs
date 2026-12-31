// Fixed-camera renders of a genuinely skinned source, not independently
// painted poses. Crops retain one source scale and the projected ground root.
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const finitePair=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite);
export function validateActorAtlas(manifest,sheets){
 if(manifest?.format!=='gloam-actor-atlas/1'||!(manifest.bodyPixels>0)||!Number.isFinite(manifest.bodyPixels))throw Error('Invalid actor scale');
 if(manifest.contactPhase!==undefined&&(!Number.isFinite(manifest.contactPhase)||manifest.contactPhase<=0||manifest.contactPhase>=1))throw Error('Invalid source contact phase');
 if(!Array.isArray(manifest.directions)||manifest.directions.length!==8||!manifest.directions.every(d=>Number.isFinite(d.yaw)&&Number.isFinite(d.stridePixels)&&d.stridePixels>0))throw Error('Invalid actor directions');
 if(!Array.isArray(manifest.sheets)||!manifest.sheets.length||sheets.length!==manifest.sheets.length)throw Error('Missing actor sheets');
 let decodedBytes=0;
 for(let i=0;i<sheets.length;i++){
  const spec=manifest.sheets[i],image=sheets[i];
  if(!Number.isInteger(spec.width)||!Number.isInteger(spec.height)||spec.width<=0||spec.height<=0||image.width!==spec.width||image.height!==spec.height)throw Error('Actor sheet dimensions disagree');
  decodedBytes+=spec.width*spec.height*4;
 }
 for(const name of['idle','walk','strike','dodge','hurt','fall']){
  const clip=manifest.clips?.[name];
  if(!clip||!(clip.duration>0)||!Number.isFinite(clip.duration)||!Array.isArray(clip.phases)||!clip.phases.length||clip.phases.some((p,i)=>!Number.isFinite(p)||p<0||p>1||(i&&p<=clip.phases[i-1])))throw Error('Invalid actor clip: '+name);
  if(clip.frames?.length!==8)throw Error('Missing actor facing: '+name);
  for(const frames of clip.frames){
   if(frames.length!==clip.phases.length)throw Error('Actor frame count disagrees: '+name);
   for(const frame of frames){
    const sheet=manifest.sheets[frame.sheet],r=frame.rect;
    if(!sheet||!Array.isArray(r)||r.length!==4||!r.every(Number.isInteger)||r[0]<0||r[1]<0||r[2]<=0||r[3]<=0||r[0]+r[2]>sheet.width||r[1]+r[3]>sheet.height||!finitePair(frame.pivot)||(frame.lantern&&!finitePair(frame.lantern)))throw Error('Actor frame lies outside its sheet');
   }
  }
 }
 return{decodedBytes,sheets:sheets.length,bodyPixels:manifest.bodyPixels,directions:8};
}
const angleDistance=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
export function nearestFacing(directions,yaw){
 let index=0;
 for(let i=1;i<directions.length;i++)if(angleDistance(yaw,directions[i].yaw)<angleDistance(yaw,directions[index].yaw))index=i;
 return index;
}
export function strikePhase(time,duration,hitTime,contact=.28){
 return time<=hitTime?contact*clamp(time/hitTime):contact+(1-contact)*clamp((time-hitTime)/(duration-hitTime));
}
export function actorClip(actor,config,time,walkPhase=0,role='hero',contact=.28){
 const t=actor.phaseTime||0;
 if(actor.health<=0||actor.phase==='dead')return{name:'fall',phase:actor.phase==='dead'?1:clamp(t/config.fallDuration)};
 if(actor.phase==='walk')return{name:'walk',phase:((walkPhase%1)+1)%1};
 if(actor.phase==='dodge')return{name:'dodge',phase:clamp(t/config.dodgeDuration)};
 if(actor.phase==='hurt')return{name:'hurt',phase:clamp(t/config.hurtDuration)};
 if(role==='enemy'){
  const anticipation=config.windupDuration+config.attackHitTime;
  const swingEnd=Math.max(contact,.5);
  if(actor.phase==='windup')return{name:'strike',phase:contact*clamp(t/anticipation)};
  if(actor.phase==='strike')return{name:'strike',phase:t<=config.attackHitTime?contact*clamp((config.windupDuration+t)/anticipation):contact+(swingEnd-contact)*clamp((t-config.attackHitTime)/(config.attackDuration-config.attackHitTime))};
  if(actor.phase==='recover')return{name:'strike',phase:swingEnd+(1-swingEnd)*clamp(t/config.recoveryDuration)};
 }else if(actor.phase==='strike')return{name:'strike',phase:strikePhase(t,config.attackDuration,config.attackHitTime,contact)};
 return{name:'idle',phase:time};
}
export function createAtlasActor({manifest,sheets}){
 const memory=validateActorAtlas(manifest,sheets),motion=new WeakMap();
 return{metadata:{kind:'original dressed CC0 skinned motion rendered at one authored camera',...memory,sourceCamera:manifest.camera},
  prepare(model,actor,config,point,{height=120,role='hero'}={}){
   const prior=motion.get(actor);let walkPhase=prior?.phase||0,facing=actor.yaw||0;
   if(actor.phase==='dodge'&&Math.hypot(actor.dodgeX||0,actor.dodgeZ||0)>.001)facing=Math.atan2(actor.dodgeX,actor.dodgeZ);
   else if(actor.phase==='walk'&&prior){
    const dx=actor.x-prior.worldX,dz=actor.z-prior.worldZ;
    facing=Math.hypot(dx,dz)>.000001?Math.atan2(dx,dz):prior.facing;
   }
   const direction=nearestFacing(manifest.directions,facing),scale=height/manifest.bodyPixels;
   if(prior&&model.time>=prior.time&&actor.phase==='walk'){
    const distance=Math.hypot(point.x-prior.x,point.y-prior.y);
    walkPhase+=distance/(manifest.directions[direction].stridePixels*scale);
   }else if(prior&&model.time<prior.time)walkPhase=0;
   motion.set(actor,{phase:walkPhase,x:point.x,y:point.y,worldX:actor.x,worldZ:actor.z,facing,time:model.time});
   const selected=actorClip(actor,config,model.time,walkPhase,role,manifest.contactPhase??.28),clip=manifest.clips[selected.name];
   const phase=selected.name==='idle'?((model.time/clip.duration)%1+1)%1:selected.phase;
   let frameIndex=0;
   for(let i=1;i<clip.phases.length;i++)if(Math.abs(clip.phases[i]-phase)<Math.abs(clip.phases[frameIndex]-phase))frameIndex=i;
   const frame=clip.frames[direction][frameIndex],r=frame.rect;
   const x=point.x-frame.pivot[0]*scale,y=point.y-frame.pivot[1]*scale;
   const lantern=frame.lantern?{x:x+frame.lantern[0]*scale,y:y+frame.lantern[1]*scale}:null;
   return{kind:'motion-atlas',clip:selected.name,phase,direction,frame:frameIndex,ground:{...point},lantern,walkPhase,
    bounds:{x,y,width:r[2]*scale,height:r[3]*scale},
    draw(ctx,opacity=1){ctx.save();ctx.globalAlpha*=opacity;ctx.drawImage(sheets[frame.sheet],...r,x,y,r[2]*scale,r[3]*scale);ctx.restore();},
    drawOccluded(ctx,surface){
     // Reuse a small pose surface rather than decoding a second tinted atlas.
     // The caller clips this cue to actual foreground pixels covering us.
     if(surface.width<r[2])surface.width=r[2];if(surface.height<r[3])surface.height=r[3];
     const c=surface.getContext('2d');c.setTransform(1,0,0,1,0,0);c.globalAlpha=1;c.globalCompositeOperation='source-over';c.clearRect(0,0,surface.width,surface.height);
     c.drawImage(sheets[frame.sheet],...r,0,0,r[2],r[3]);c.globalCompositeOperation='source-atop';c.fillStyle='rgba(180,187,180,.78)';c.fillRect(0,0,r[2],r[3]);c.globalCompositeOperation='source-over';
     ctx.save();ctx.globalAlpha*=.62;ctx.drawImage(surface,0,0,r[2],r[3],x,y,r[2]*scale,r[3]*scale);ctx.restore();
    },
   };
  },
 };
}
