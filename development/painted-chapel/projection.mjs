// A declared affine calibration of ONE painted landing, not recovered 3D geometry.
export const CALIBRATION=Object.freeze({origin:[1130,610],basisX:[80,-40],basisZ:[70,35],imageSize:[1672,941],kind:'authored affine floor calibration'});
export function project(x,z){
  if(typeof x==='object'){z=x.z;x=x.x;}
  return{x:1130+80*x+70*z,y:610-40*x+35*z};
}
export function unproject(x,y){
  if(typeof x==='object'){y=x.y;x=x.x;}
  const dx=x-1130,dy=y-610;
  return{x:(35*dx-70*dy)/5600,z:(40*dx+80*dy)/5600};
}
export const FLOOR_LANDMARKS=[
  {world:[0,0],image:[1130,610]},
  {world:[1,0],image:[1210,570]},
  {world:[0,1],image:[1200,645]},
  {world:[1,1],image:[1280,605]},
];
export const WALK_IMAGE_POLYGON=[[365,395],[510,265],[650,245],[1205,245],[1265,285],[1550,330],[1660,400],[1660,460],[1490,545],[1350,625],[1200,710],[1110,790],[1045,940],[630,940],[530,825],[445,700],[405,560],[365,480]];
export const SOLID_IMAGE_POLYGONS=[{"id":"right-pier-foot","points":[[1290,446],[1408,425],[1478,467],[1358,510]]},{"id":"left-pier-foot","points":[[420,380],[495,355],[592,402],[506,450]]},{"id":"gate-plinth-foot","points":[[500,655],[790,540],[1114,757],[786,830],[620,775],[510,705]]},{"id":"cropped-east-pier-foot","points":[[1590,350],[1645,325],[1672,340],[1672,405],[1620,425]]}];
export const WALK_POLYGON=WALK_IMAGE_POLYGON.map(([x,y])=>unproject(x,y));
export const SOLID_POLYGONS=SOLID_IMAGE_POLYGONS.map(s=>({id:s.id,points:s.points.map(([x,y])=>unproject(x,y))}));
// Tall painted foregrounds affect visibility, never ground collision. The
// renderer keeps an occluded keeper readable without inventing a solid wall.
export const VISIBILITY_IMAGE_POLYGONS=[];
export const VISIBILITY_EXCLUSIONS=[];
export const ROUTES_IMAGE={"east":[[1130,610],[1210,540],[1240,435],[1210,365],[1180,315]],"west_apron":[[1130,610],[1210,540],[1240,435],[1180,315],[1020,285],[860,275],[690,290],[610,335],[630,430],[550,495],[500,550],[465,650],[535,765],[665,865],[885,885],[1020,835]],"right_column_loop":[[1130,610],[1210,540],[1460,525],[1540,475],[1535,415],[1490,365],[1380,325],[1250,300],[1180,315],[1210,365],[1240,435],[1210,540],[1130,610]]};
export const NAVIGATION_WAYPOINTS=[...new Map(Object.values(ROUTES_IMAGE).flat().map(p=>[p.join(','),p])).values()].map(p=>unproject(...p));
export const ALTAR_IMAGE=[1180,315];
export function pointInPolygon(x,z,polygon){
  let inside=false;
  for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
    const a=polygon[i],b=polygon[j];
    if((a.z>z)!==(b.z>z)&&x<(b.x-a.x)*(z-a.z)/(b.z-a.z)+a.x)inside=!inside;
  }
  return inside;
}
export function edgeDistanceSquared(x,z,a,b){
  const dx=b.x-a.x,dz=b.z-a.z,n=dx*dx+dz*dz;
  const t=n?Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/n)):0;
  return(x-a.x-t*dx)**2+(z-a.z-t*dz)**2;
}
export function circleInsidePolygon(x,z,r,polygon){
  return pointInPolygon(x,z,polygon)&&polygon.every((a,i)=>edgeDistanceSquared(x,z,a,polygon[(i+1)%polygon.length])>=r*r-1e-10);
}
export function circleHitsPolygon(x,z,r,polygon){
  return pointInPolygon(x,z,polygon)||polygon.some((a,i)=>edgeDistanceSquared(x,z,a,polygon[(i+1)%polygon.length])<r*r-1e-10);
}
const xs=WALK_POLYGON.map(p=>p.x),zs=WALK_POLYGON.map(p=>p.z);
export const sceneConfig={
  schema:'painted-chapel/0.2',
  floorDescription:'One authored upper-floor court with east and west approaches and a loop around the right pier. Stairs, water, locked gate and lower levels remain scenery.',
  bounds:{minX:Math.min(...xs),maxX:Math.max(...xs),minZ:Math.min(...zs),maxZ:Math.max(...zs)},
  walkPolygon:WALK_POLYGON,
  solidPolygons:SOLID_POLYGONS,
  visibilityExclusions:VISIBILITY_EXCLUSIONS,
  navigationWaypoints:NAVIGATION_WAYPOINTS,
  encounter:{wakeRadius:2.2,altar:unproject(...ALTAR_IMAGE),altarRadius:.55},
  solids:[],
  // The new full-body scale has matching small ground circles. The keeper's
  // short blade commits through contact, then permits a late recovery dodge.
  hero:{spawn:[0,0],radius:.16,speed:1,health:3,attackRange:.5,attackDuration:.72,attackHitTime:.31,dodgeRecoveryTime:.5,hurtDuration:.28,fallDuration:1.25,dodgeDuration:.42,dodgeSpeed:2.2},
  enemy:{kind:'lampless-shade',spawn:[2.875,-1.7142857142857142],radius:.21,speed:.62,health:3,attackRange:.5,windupDuration:.62,attackDuration:.22,attackHitTime:.1,recoveryDuration:.72,hurtDuration:.24,fallDuration:1.35},
};
export const createSceneConfig=()=>structuredClone(sceneConfig);
