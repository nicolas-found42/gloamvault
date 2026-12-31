// Runtime UV masks and transforms only. The original painted atlas is never changed.
export const SOURCE={rect:[0,0,630,623],pivot:[325,550],heightBasis:550};
export const PARTS={
  leftLeg:{pivot:[252,442],foot:[252,568],polygon:[[222,442],[246,435],[278,441],[289,457],[278,489],[277,522],[280,550],[270,566],[252,574],[231,570],[223,554],[227,526],[225,488],[219,466]]},
  rightLeg:{pivot:[365,431],foot:[397,539],polygon:[[331,425],[351,414],[378,417],[395,435],[401,475],[404,499],[414,513],[431,522],[436,534],[423,542],[398,542],[371,536],[352,527],[348,505],[345,477],[334,455]]},
  knifeArm:{pivot:[238,259],polygon:[[224,242],[242,245],[255,264],[258,287],[253,309],[257,329],[257,349],[265,369],[282,400],[301,428],[290,432],[272,412],[249,380],[231,358],[215,354],[205,333],[208,308],[205,285],[211,261]]},
};
export const STRIDE=18,LIFT=16;
const smooth=t=>t*t*(3-2*t);
export function legState(t,side){
  const q=((t+(side==='rightLeg'?.5:0))%1+1)%1;
  const stance=q<.5,u=stance?q*2:(q-.5)*2;
  const forward=stance?STRIDE*(1-2*u):-STRIDE+2*STRIDE*smooth(u);
  const lift=stance?0:LIFT*Math.sin(Math.PI*u);
  return {q,phase:q*Math.PI*2,stance,forward,lift};
}
export function rigState(t,{attack=false,motion='original',walkVector=[0,1],attackAimOffset=0}={}){
  const bob=attack?0:1.5*Math.sin(t*Math.PI*4);
  const legs={};
  for(const name of ['leftLeg','rightLeg']){
    const part=PARTS[name],gait=attack?{q:0,phase:0,stance:true,forward:0,lift:0}:legState(t,name);
    const target=[part.foot[0]+gait.forward*walkVector[0],part.foot[1]+gait.forward*walkVector[1]-gait.lift-bob];
    const rest=[part.foot[0]-part.pivot[0],part.foot[1]-part.pivot[1]],wanted=[target[0]-part.pivot[0],target[1]-part.pivot[1]];
    const angle=Math.atan2(wanted[1],wanted[0])-Math.atan2(rest[1],rest[0]);
    const scale=Math.hypot(...wanted)/Math.hypot(...rest);
    legs[name]={...gait,target,angle,scale,worldFoot:[target[0],(attack?0:STRIDE*4*t)+bob+target[1]]};
  }
  let armAngle=0,torsoAngle=0;
  if(attack){const q=((t%1.6)+1.6)%1.6;if(q<.28)armAngle=-.4*smooth(q/.28);else if(q<.47)armAngle=-.4+1.5*smooth((q-.28)/.19);else if(q<1)armAngle=1.1*(1-smooth((q-.47)/.53));}
  if(attack&&motion==='committed'){
    const q=((t%1.6)+1.6)%1.6;
    if(q<.32){const u=smooth(q/.32);armAngle=-.45*u;torsoAngle=.02*u;}
    else if(q<.47){const u=(q-.32)/.15;armAngle=-.45+2.2*u*u;torsoAngle=.02-.065*smooth(u);}
    else if(q<.55){const u=smooth((q-.47)/.08);armAngle=1.75+.11*u;torsoAngle=-.045-.01*u;}
    else if(q<1){const u=smooth((q-.55)/.45);armAngle=1.86*(1-u);torsoAngle=-.055*(1-u);}
  }
  if(attack&&motion==='committed'){const q=((t%1.6)+1.6)%1.6,weight=q<.47?smooth(q/.47):q<.55?1:q<1?1-smooth((q-.55)/.45):0;armAngle+=attackAimOffset*weight;}
  return {bob,legs,armAngle,torsoAngle,rootTravel:attack?0:STRIDE*4*t,attack,motion};
}
function polygon(ctx,points){ctx.moveTo(...points[0]);for(const p of points.slice(1))ctx.lineTo(...p);ctx.closePath();}
export function createPaintedRig(atlas,createCanvas,{cleanBodySheet=null,cleanBodyTransform=[[1,0,0],[0,1,0]],cleanBodyPatch=PARTS.knifeArm.polygon}={}){
  const layers={};
  for(const[name,part]of Object.entries(PARTS)){
    const c=createCanvas(630,623),x=c.getContext('2d');x.save();x.beginPath();polygon(x,part.polygon);x.clip();x.drawImage(atlas,0,0,630,623,0,0,630,623);x.restore();layers[name]=c;
  }
  const body=createCanvas(630,623),b=body.getContext('2d');b.save();b.beginPath();b.rect(0,0,630,623);for(const part of Object.values(PARTS))polygon(b,part.polygon);b.clip('evenodd');b.drawImage(atlas,0,0,630,623,0,0,630,623);b.restore();
  if(cleanBodySheet){
    const f=cleanBodyTransform;b.save();b.beginPath();polygon(b,cleanBodyPatch);b.clip();b.transform(f[0][0],f[1][0],f[0][1],f[1][1],f[0][2],f[1][2]);b.drawImage(cleanBodySheet,0,0,630,623,0,0,630,623);b.restore();
  }
  return {layers,body,draw(ctx,x,y,{height=192,time=0,attack=false,travel=false,motion='original',walkVector=[0,1],attackAimOffset=0}={}){
    const state=rigState(time,{attack,motion,walkVector,attackAimOffset}),s=height/SOURCE.heightBasis;
    ctx.save();ctx.translate(x,y+(travel?state.rootTravel*s:0));ctx.scale(s,s);ctx.translate(-SOURCE.pivot[0],-SOURCE.pivot[1]+state.bob);
    for(const name of ['rightLeg','leftLeg']){
      const part=PARTS[name],pose=state.legs[name];ctx.save();ctx.translate(...part.pivot);ctx.rotate(pose.angle);ctx.scale(pose.scale,pose.scale);ctx.translate(-part.pivot[0],-part.pivot[1]);ctx.drawImage(layers[name],0,0);ctx.restore();
    }
    ctx.save();ctx.translate(325,415);ctx.rotate(state.torsoAngle);ctx.translate(-325,-415);ctx.drawImage(body,0,0);
    ctx.save();ctx.translate(...PARTS.knifeArm.pivot);ctx.rotate(state.armAngle);ctx.translate(-PARTS.knifeArm.pivot[0],-PARTS.knifeArm.pivot[1]);ctx.drawImage(layers.knifeArm,0,0);ctx.restore();
    ctx.restore(); // upper-body transform
    ctx.restore(); // actor root transform
    return state;
  }};
}
