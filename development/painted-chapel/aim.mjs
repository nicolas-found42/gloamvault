import{rigState,PARTS}from'./rig.mjs';
export const KNIFE_TIP=[298,428],CONTACT_TIME=.47;
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
export function projectedAim(yaw){const x=Math.sin(yaw),z=Math.cos(yaw);return{x:80*x+70*z,y:-40*x+35*z};}
export function attackAimOffset(yaw,flip){
 const d=projectedAim(yaw),pivot=PARTS.knifeArm.pivot,v=[KNIFE_TIP[0]-pivot[0],KNIFE_TIP[1]-pivot[1]],contact=rigState(CONTACT_TIME,{attack:true,motion:'committed'});
 return wrap(Math.atan2(d.y,d.x*flip)-Math.atan2(v[1],v[0])-contact.armAngle-contact.torsoAngle);
}
export function contactBladeVector(yaw,flip){const offset=attackAimOffset(yaw,flip),s=rigState(CONTACT_TIME,{attack:true,motion:'committed',attackAimOffset:offset}),p=PARTS.knifeArm.pivot,v=[KNIFE_TIP[0]-p[0],KNIFE_TIP[1]-p[1]],a=s.armAngle+s.torsoAngle;return{x:flip*(v[0]*Math.cos(a)-v[1]*Math.sin(a)),y:v[0]*Math.sin(a)+v[1]*Math.cos(a)};}
