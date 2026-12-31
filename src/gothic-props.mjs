let GP_image=null;
function GPROP_load(src){if(typeof Image==='undefined')return;const image=new Image();image.onload=()=>GP_image=image;image.src=src;}
function paintGothicProp(c,prop){
 if(!GP_image||!['chest','oil','gold'].includes(prop.kind))return false;
 const w=GP_image.width/2,h=GP_image.height/2;
 const quadrant=prop.kind==='chest'?(prop.open?1:0):prop.kind==='oil'?2:3;
 const size=prop.kind==='chest'?40:prop.kind==='oil'?(prop.small?18:25):25;
 c.save();c.imageSmoothingEnabled=true;
 c.beginPath();c.ellipse(0,8,size*.34,size*.075,0,0,Math.PI*2);c.fillStyle='rgba(0,0,0,.28)';c.fill();
 c.drawImage(GP_image,(quadrant%2)*w,Math.floor(quadrant/2)*h,w,h,-size/2,10-size,size,size);
 if(prop.kind==='chest'&&prop.vault&&!prop.open){
  c.beginPath();c.ellipse(0,2,2,2.7,0,0,Math.PI*2);c.fillStyle='#b59860';c.fill();c.strokeStyle='#e3d2a1';c.lineWidth=.45;c.stroke();
 }
 c.restore();return true;
}
GPROP_load("assets/gothic-props.png");
