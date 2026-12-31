// Original generated production art; immutable room raster pass, no simulation state.
let GM_version=0;
const GM_images={};
function GM_load(key,src){
  if(typeof Image==='undefined')return;
  const image=new Image();
  image.onload=()=>{GM_images[key]=image;GM_version++;};
  image.src=src;
}
function gothicTilesVersion(){return GM_images.floor?1:0;}
function gothicMaterialsVersion(){return GM_version;}
function paintGothicTile(c,tile,col,row,theme){
  const image=GM_images.floor;
  if(!image||theme==='camp'||theme==='foundry'||![1,2].includes(tile))return;
  const half=image.width/2,step=half/4,x=((col%4)+4)%4,y=((row%4)+4)%4;
  c.save();c.globalAlpha*=tile===1?.60:.46;
  c.drawImage(image,x*step,(tile===2?half:0)+y*step,step,step,0,0,32,32);
  c.restore();
}
function paintGothicFloor(c,floor,cell){
  const image=GM_images.floor;if(!image||floor.camp)return;
  const b=cell.bounds,half=image.width/2,step=half/8;
  c.save();c.globalAlpha*=.78;
  // SC_floor has already clipped to walkable FLOOR, excluding cracks and pillars.
  for(let y=0;y<9;y++)for(let x=0;x<15;x++){
    const gx=b.x/32+x,gy=b.y/32+y;
    if(floor.tiles[gy*floor.w+gx]!==1)continue;
    c.drawImage(image,(gx%8)*step,(gy%8)*step,step,step,b.x+x*32,b.y+y*32,32,32);
  }
  c.restore();
}
function paintGothicWall(c,floor,cell){
  const image=GM_images.wall;if(!image||floor.camp)return false;
  const b=cell.bounds,row=Math.floor(b.y/32)-1;
  // Sealed wall art only on verified contiguous north WALL cells. Base never
  // enters walkable space; 192px height fits existing scenery cache/cull margin.
  for(const [i,col] of [2,7,12].entries()){
    const gx=b.x/32+col;
    if(![-1,0,1].every(dx=>floor.tiles[row*floor.w+gx+dx]===2))continue;
    c.save();c.globalAlpha*=.78;
    c.drawImage(image,i*image.width/3,0,image.width/3,image.height,b.x+(col-1)*32,b.y-192,96,192);c.restore();
  }
  return true;
}
GM_load('floor',"assets/gothic-1.png");
GM_load('wall',"assets/gothic-2.png");
