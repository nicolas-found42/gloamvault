import {project,CALIBRATION} from './projection.mjs';

// A followed crop of one authored painting. It does not invent a new camera
// angle or stretch the image to fill a device. State belongs to each model.
const views=new WeakMap();
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const CAMERA_MODES=['follow','overview','close'];
export function frameView(width,height,model){
 const portrait=width/height<1.1,shortViewport=!portrait&&height<500&&width>=560&&width<1000;
 const mode=CAMERA_MODES.includes(model.cameraView)?model.cameraView:'follow';
 const [imageWidth,imageHeight]=CALIBRATION.imageSize;
 const fit=Math.min(width/imageWidth,height/imageHeight);
 const scale=mode==='overview'?Math.min(.72,fit):Math.max(mode==='close'?1.22:shortViewport?.72:1.05,Math.min(width/imageWidth,height/imageHeight));
 const p=project(model.hero),yaw=model.hero.yaw||0;
 const direction=project(model.hero.x+Math.sin(yaw),model.hero.z+Math.cos(yaw));
 const n=Math.hypot(direction.x-p.x,direction.y-p.y)||1;
 const lead=model.hero.phase==='walk'?Math.min(36,width*.06)/scale:0;
 let targetX=mode==='overview'?imageWidth/2:p.x+(direction.x-p.x)/n*lead;
 let targetY=mode==='overview'?imageHeight/2:p.y-height*.08/scale+(direction.y-p.y)/n*lead;
 const constrain=(v,size,view)=>view>=size?size/2:clamp(v,view/2,size-view/2);
 targetX=constrain(targetX,imageWidth,width/scale);targetY=constrain(targetY,imageHeight,height/scale);
 const previous=views.get(model),time=Number.isFinite(model.time)?model.time:0;
 const reset=!previous||previous.width!==width||previous.height!==height||previous.mode!==mode||time<previous.time;
 const weight=reset?1:1-Math.exp(-Math.max(0,time-previous.time)/.14);
 const centerX=reset?targetX:previous.x+(targetX-previous.x)*weight;
 const centerY=reset?targetY:previous.y+(targetY-previous.y)*weight;
 views.set(model,{x:centerX,y:centerY,time,width,height,mode});
 return {width,height,scale,offsetX:width/2-centerX*scale,offsetY:height/2-centerY*scale,portrait,shortViewport,cameraMode:mode};
}
