// A stone passage climbing toward the sanctuary. Art only: the interaction point remains the
// original exit centre. Static surfaces are rendered once; the portcullis rises within the arch.
const AS_STONE = ['#514957', '#615665', '#574e5b', '#685b65', '#4d4654'];
const AS_INNER_LEFT = [[-31,-43],[-27,-55],[-18,-65],[-8,-72],[0,-77]];
const AS_OUTER_LEFT = [[-48,-47],[-42,-65],[-29,-78],[-13,-89],[0,-96]];
let AS_BACK = null, AS_FRONT = null;
function AS_surface() {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(112,128);
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas'); canvas.width=112; canvas.height=128; return canvas;
}
function AS_path(c, points) {
  c.beginPath(); c.moveTo(points[0][0],points[0][1]);
  for(let i=1;i<points.length;i++)c.lineTo(points[i][0],points[i][1]);
  c.closePath();
}
function AS_inner(c) {
  c.beginPath(); c.moveTo(-31,20); c.lineTo(-31,-43); c.lineTo(-27,-55); c.lineTo(-18,-65);
  c.lineTo(-8,-72);c.lineTo(0,-77);c.lineTo(8,-72);c.lineTo(18,-65);c.lineTo(27,-55);c.lineTo(31,-43);c.lineTo(31,20);c.closePath();
}
function AS_block(c,x,y,w,h,tone,index=0) {
  c.fillStyle='#1c1924';c.fillRect(x-1,y-1,w+2,h+2);
  c.fillStyle=tone;c.fillRect(x,y,w,h);
  c.fillStyle='#82717a';c.fillRect(x+1,y+1,w-3,2);
  c.fillStyle='#39313f';c.fillRect(x+w-4,y+3,4,h-3);c.fillRect(x+2,y+h-3,w-2,3);
  c.fillStyle='rgba(199,177,156,0.17)';c.fillRect(x+3+index%4,y+5,2,2);c.fillRect(x+w-8,y+h-7,3,1);
}
function AS_background(c) {
  c.save();AS_inner(c);c.clip();
  c.fillStyle='#111420';c.fillRect(-33,-80,66,105);
  // The upper landing is a distinct little space beyond the arch, with cool night behind it.
  c.fillStyle='#1d2635';c.fillRect(-29,-76,58,25);
  c.fillStyle='#293342';c.fillRect(-28,-66,12,17);c.fillRect(18,-69,12,20);
  c.fillStyle='#76604d';c.fillRect(-22,-50,44,13);
  c.fillStyle='#98764e';c.fillRect(-19,-48,38,5);
  c.fillStyle='#433d3e';c.fillRect(-21,-38,42,3);
  // A distant copper-red shelter and its ivory candle communicate warmth without a white void.
  AS_path(c,[[-30,-57],[-20,-70],[-5,-60],[-4,-56],[-28,-54]]);c.fillStyle='#62404a';c.fill();
  c.fillStyle='#986353';c.fillRect(-22,-64,4,3);c.fillRect(-24,-61,3,4);
  c.fillStyle='#ac8c61';c.fillRect(-25,-57,2,14);c.fillRect(-7,-56,2,10);
  c.fillStyle='#352d37';c.fillRect(-26,-53,20,10);
  c.fillStyle='#a79b7e';c.fillRect(10,-62,3,14);c.fillStyle='#e4c78a';c.fillRect(10,-64,3,3);
  c.fillStyle='#b58245';c.fillRect(9,-49,6,2);
  // Unequal-depth trapezoids, darker vertical risers and side faces read as receding stairs.
  for(let i=7;i>=0;i--) {
    const near=i/8,far=(i+1)/8;
    const yn=16-54*Math.pow(near,0.78),yf=16-54*Math.pow(far,0.78);
    const wn=32-18*near,wf=32-18*far;
    AS_path(c,[[-wn,yn],[wn,yn],[wf,yf],[-wf,yf]]);
    c.fillStyle=['#65534d','#6a584e','#725d4e','#78624f','#7d6852','#846d53','#8b7255','#947b5a'][i];c.fill();
    c.fillStyle='#39303b';c.fillRect(Math.ceil(-wn),Math.round(yn),Math.floor(wn*2),i<3?3:2);
    c.fillStyle='#aa8b60';c.globalAlpha=0.38;c.fillRect(Math.ceil(-wn+2),Math.round(yn-1),Math.floor(wn*2-4),1);c.globalAlpha=1;
    c.strokeStyle='rgba(38,30,37,0.37)';c.lineWidth=1;
    c.beginPath();c.moveTo(i%2?-wn*0.2:wn*0.35,yn-1);c.lineTo(i%2?-wf*0.2:wf*0.35,yf+1);c.stroke();
  }
  AS_path(c,[[-40,19],[-34,19],[-14,-39],[-18,-40]]);c.fillStyle='#544751';c.fill();
  AS_path(c,[[34,19],[40,19],[18,-40],[14,-39]]);c.fillStyle='#3e3745';c.fill();
  c.strokeStyle='#8b7468';c.lineWidth=2;c.beginPath();c.moveTo(-35,17);c.lineTo(-15,-39);c.stroke();
  c.strokeStyle='#705c59';c.beginPath();c.moveTo(35,17);c.lineTo(15,-39);c.stroke();
  c.restore();
}
function AS_architecture(c) {
  // Projected footings and approach stones tie the doorway to the dungeon floor.
  c.fillStyle='rgba(0,0,0,0.43)';c.beginPath();c.ellipse(3,22,53,10,0,0,Math.PI*2);c.fill();
  AS_path(c,[[-42,18],[42,18],[49,25],[-49,25]]);c.fillStyle='#49404b';c.fill();
  c.fillStyle='#827063';c.fillRect(-32,19,64,1);
  for(let row=0;row<5;row++) {
    const yy=-48+row*14;
    AS_block(c,-48,yy,17,14,AS_STONE[row%5],row);
    AS_block(c,31,yy,17,14,AS_STONE[(row+2)%5],row+3);
  }
  AS_block(c,-53,13,25,12,'#514854',2);AS_block(c,28,13,25,12,'#49424f',3);
  // Paired shaped voussoirs follow a pointed arch instead of a rectangle of glowing rungs.
  for(let i=0;i<4;i++)for(const side of [-1,1]) {
    const a=AS_OUTER_LEFT[i],b=AS_OUTER_LEFT[i+1],d=AS_INNER_LEFT[i],e=AS_INNER_LEFT[i+1];
    AS_path(c,[[a[0]*side,a[1]],[b[0]*side,b[1]],[e[0]*side,e[1]],[d[0]*side,d[1]]]);
    c.fillStyle=AS_STONE[(i+(side===1?1:3))%5];c.fill();c.strokeStyle='#28232f';c.lineWidth=2;c.stroke();
    c.beginPath();c.moveTo(a[0]*side,a[1]+2);c.lineTo(b[0]*side,b[1]+2);c.strokeStyle='#8f7980';c.lineWidth=1;c.stroke();
  }
  AS_path(c,[[-8,-93],[0,-98],[8,-93],[6,-75],[0,-71],[-6,-75]]);c.fillStyle='#8b7377';c.fill();c.strokeStyle='#312632';c.lineWidth=2;c.stroke();
  // The keeper's wick carved into the keystone.
  c.fillStyle='#493641';c.fillRect(-1,-89,2,11);c.fillRect(-3,-84,6,6);
  c.fillStyle='#c7a782';c.fillRect(0,-88,1,5);c.fillRect(-1,-83,2,3);
  // Nicks, wax drips and narrow inner reveals establish separate stone/metal/wax materials.
  c.strokeStyle='#b19b82';c.lineWidth=1;c.beginPath();c.moveTo(-31,12);c.lineTo(-31,-43);c.stroke();
  c.strokeStyle='#76605e';c.beginPath();c.moveTo(31,12);c.lineTo(31,-43);c.stroke();
  c.fillStyle='#b1a382';c.fillRect(-43,-35,4,15);c.fillRect(-40,-25,3,12);c.fillRect(39,-8,3,13);
  c.fillStyle='#d0bd96';c.fillRect(-43,-35,2,9);c.fillRect(39,-8,1,8);
  c.fillStyle='#28242e';c.fillRect(-48,-7,6,2);c.fillRect(41,-41,7,2);c.fillRect(-17,-79,3,7);
}
function AS_cache() {
  if(AS_BACK&&AS_FRONT)return true;
  const back=AS_surface(),front=AS_surface();if(!back||!front)return false;
  const b=back.getContext('2d'),f=front.getContext('2d');b.imageSmoothingEnabled=f.imageSmoothingEnabled=false;
  b.translate(56,102);f.translate(56,102);AS_background(b);AS_architecture(f);AS_BACK=back;AS_FRONT=front;return true;
}
/** World-space art, centred on the original exit target. open is clamped to 0..1. */
function drawAscentGate(ctx, exit, open, time=0) {
  if(!exit||!Number.isFinite(exit.x)||!Number.isFinite(exit.y))return;
  const opened=Math.min(1,Math.max(0,Number.isFinite(open)?open:0));
  const cached=AS_cache();
  ctx.save();ctx.translate(Math.round(exit.x),Math.round(exit.y));
  if(cached)ctx.drawImage(AS_BACK,-56,-102);else AS_background(ctx);
  ctx.save();AS_inner(ctx);ctx.clip();
  // The iron gate physically lifts out of the passage as the Warden's seal breaks.
  if(opened<1) {
    const rise=Math.round(opened*opened*(3-2*opened)*83);
    ctx.translate(0,-rise);ctx.globalAlpha=1-opened*0.65;
    for(let x=-25;x<=25;x+=10) {
      ctx.fillStyle='#161923';ctx.fillRect(x-2,-61,5,78);
      ctx.fillStyle='#66707a';ctx.fillRect(x-1,-60,1,75);
      ctx.fillStyle='#3d4552';ctx.fillRect(x,-59,2,75);
      ctx.beginPath();ctx.moveTo(x-3,16);ctx.lineTo(x+3,16);ctx.lineTo(x,21);ctx.closePath();ctx.fillStyle='#252a37';ctx.fill();
    }
    AS_block(ctx,-31,-45,62,6,'#30333d',1);AS_block(ctx,-31,-9,62,6,'#30333d',2);
    AS_block(ctx,-6,-23,12,17,'#74614c',3);ctx.fillStyle='#1d202a';ctx.fillRect(-1,-18,3,7);
  }
  ctx.restore();
  if(cached)ctx.drawImage(AS_FRONT,-56,-102);else AS_architecture(ctx);
  // A few pixels of wick movement draw the eye into the upper landing, without a particle cloud.
  if(opened>0.08) {
    ctx.globalAlpha=opened*0.8;
    ctx.fillStyle='#e3b86e';ctx.fillRect(10,-67-Math.round(Math.sin(time*8)*0.5),3,5);
    ctx.fillStyle='#f0d598';ctx.fillRect(11,-65,1,3);
  }
  ctx.restore();
}
