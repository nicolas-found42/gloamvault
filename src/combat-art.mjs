// Ground-space danger language: perimeter first, inward timing marks, then the hit.
// The caller owns collision and timing. These drawings never decide whether damage lands.
const CA_TAU = Math.PI * 2;
const CA_CLAMP = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const CA_THEMES = {
  tallow: { edge: '#f2bc77', hot: '#ff7d4a', dark: '#662d24' },
  drowned: { edge: '#b9e7d4', hot: '#6ab9b2', dark: '#17494d' },
  cinder: { edge: '#ffcf86', hot: '#ff7740', dark: '#7d3021' },
  cantor: { edge: '#e1ceff', hot: '#b597e6', dark: '#4d2f69' },
  melee: { edge: '#eab096', hot: '#e2694c', dark: '#3d1918' },
};

function CA_arc(ctx, radius, start, end) {
  ctx.beginPath(); ctx.arc(0, 0, radius, start, end); ctx.stroke();
}
function CA_diamond(ctx, x, y, r) {
  ctx.beginPath();ctx.moveTo(x,y-r);ctx.lineTo(x+r,y);ctx.lineTo(x,y+r);ctx.lineTo(x-r,y);ctx.closePath();ctx.fill();
}

/**
 * A directional sentinel strike, a locked cantor ground rite, or a boss ritual.
 * Coordinates/radii are world units, progress is 0..1 of the actual windup.
 * kind: melee | sentinel | cantor | boss-ring | boss-ray; active marks the brief damage beat.
 * innerRadius describes the safe hole of a ring; arc is the exact attack angle.
 * Directional drawings default east. Draw beneath actors, using the caller's world transform.
 * Returns false for unknown kinds, invalid positions, or invisible output.
 */
function drawCombatTelegraph(ctx, options = {}) {
  const {kind,x,y}=options;
  if(!ctx || !['melee','sentinel','cantor','boss-ring','boss-ray'].includes(kind) || !Number.isFinite(x) || !Number.isFinite(y))return false;
  const radius=CA_CLAMP(Number.isFinite(options.radius)?options.radius:64,4,512);
  const inner=CA_CLAMP(Number.isFinite(options.innerRadius)?options.innerRadius:0,0,radius-2);
  const angle=Number.isFinite(options.angle)?options.angle:0;
  const progress=CA_CLAMP(Number.isFinite(options.progress)?options.progress:0,0,1);
  const opacity=CA_CLAMP(Number.isFinite(options.opacity)?options.opacity:1,0,1);
  const active=!!options.active, theme=CA_THEMES[kind==='melee'?'melee':kind==='cantor'?'cantor':options.variant]||CA_THEMES.tallow;
  const arc=CA_CLAMP(Number.isFinite(options.arc)?options.arc:(kind==='sentinel'?1.15:.28),.05,CA_TAU);
  if(opacity===0)return false;
  const alpha=ctx.globalAlpha*opacity;
  ctx.save();ctx.translate(x,y);ctx.globalAlpha=alpha;
  if(kind==='melee') {
    const start=angle-arc/2,end=angle+arc/2;
    // A quiet interior leaves the enemy's pose visible. The complete locked
    // footprint is present from the start; only its perimeter timing fills in.
    ctx.globalAlpha=alpha*(active?.25:.12+progress*.1);
    ctx.fillStyle=theme.dark;
    ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,radius,start,end);ctx.closePath();ctx.fill();
    ctx.globalAlpha=alpha*(active?.95:.58+progress*.27);
    ctx.strokeStyle=theme.edge;ctx.lineWidth=active?2.2:1.25;
    ctx.beginPath();ctx.moveTo(Math.cos(start)*10,Math.sin(start)*10);
    ctx.lineTo(Math.cos(start)*radius,Math.sin(start)*radius);
    ctx.arc(0,0,radius,start,end);
    ctx.lineTo(Math.cos(end)*10,Math.sin(end)*10);ctx.stroke();
    ctx.globalAlpha=alpha*(active?.95:.4+progress*.4);
    ctx.strokeStyle=theme.hot;ctx.lineWidth=active?3.2:2;
    if(progress>0)CA_arc(ctx,Math.max(3,radius-3),start,start+arc*progress);
  } else if(kind==='sentinel' || kind==='boss-ray') {
    const start=angle-arc/2,end=angle+arc/2;
    // The outer edge is visible for the whole windup; the fill communicates time.
    ctx.globalAlpha*=active?.55:.18+progress*.14;
    ctx.fillStyle=theme.dark;ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,radius,start,end);ctx.closePath();ctx.fill();
    ctx.globalAlpha=alpha*(active?.85:.4+progress*.35);ctx.strokeStyle=theme.edge;ctx.lineWidth=active?2.5:1.3;
    ctx.beginPath();ctx.moveTo(Math.cos(start)*8,Math.sin(start)*8);ctx.lineTo(Math.cos(start)*radius,Math.sin(start)*radius);ctx.arc(0,0,radius,start,end);ctx.lineTo(Math.cos(end)*8,Math.sin(end)*8);ctx.stroke();
    ctx.globalAlpha=alpha*(active?.75:.18+progress*.45);ctx.strokeStyle=theme.hot;ctx.lineWidth=active?5:2;
    CA_arc(ctx,Math.max(3,radius*(.08+.92*progress)),start,end);
    // Three unmistakable forward-pointing chevrons separate this from a shield aura.
    ctx.strokeStyle=theme.edge;ctx.lineWidth=1.2;
    for(let i=0;i<3;i++) {
      const d=radius*(.38+i*.2),u=Math.cos(angle),v=Math.sin(angle),w=3+i;
      ctx.beginPath();ctx.moveTo(u*(d-w)-v*w,v*(d-w)+u*w);ctx.lineTo(u*d,v*d);ctx.lineTo(u*(d-w)+v*w,v*(d-w)-u*w);ctx.stroke();
    }
  } else {
    ctx.globalAlpha=alpha*(active?.32:.1+progress*.08);ctx.fillStyle=theme.dark;
    ctx.beginPath();ctx.arc(0,0,radius,0,CA_TAU);
    if(inner>0){ctx.moveTo(inner,0);ctx.arc(0,0,inner,0,CA_TAU,true);}ctx.fill();
    ctx.globalAlpha=alpha*(active?.95:.52+progress*.3);ctx.strokeStyle=theme.edge;ctx.lineWidth=active?2.5:1.25;
    CA_arc(ctx,radius,0,CA_TAU);
    if(inner>0)CA_arc(ctx,inner,0,CA_TAU);
    // Timing marks close around the fixed collision boundary; it never grows silently.
    ctx.globalAlpha=alpha*(.2+progress*.55);ctx.strokeStyle=theme.hot;ctx.lineWidth=active?4:2;
    CA_arc(ctx,Math.max(inner+1,radius-4),-Math.PI/2,-Math.PI/2+CA_TAU*progress);
    for(let i=0;i<8;i++) {
      const a=i*CA_TAU/8, r=radius+3;
      ctx.globalAlpha=alpha*(i/8<=progress?.8:.25);ctx.fillStyle=theme.edge;
      CA_diamond(ctx,Math.cos(a)*r,Math.sin(a)*r,2);
    }
    if(kind==='cantor') {
      // A bell/rune at the locked target reads even when the circle crosses dark stone.
      ctx.globalAlpha=alpha*(active?.9:.65);ctx.strokeStyle=theme.edge;ctx.lineWidth=1.2;
      ctx.beginPath();ctx.moveTo(-5,3);ctx.lineTo(-3,-4);ctx.quadraticCurveTo(0,-8,3,-4);ctx.lineTo(5,3);ctx.closePath();ctx.stroke();
      ctx.beginPath();ctx.moveTo(-6,4);ctx.lineTo(6,4);ctx.moveTo(0,4);ctx.lineTo(0,7);ctx.stroke();
    } else {
      ctx.globalAlpha=alpha*.5;ctx.strokeStyle=theme.edge;ctx.lineWidth=1;
      for(let i=0;i<4;i++){
        const a=angle+i*Math.PI/2, r=(inner+radius)*.5, d=3;
        ctx.beginPath();ctx.moveTo(Math.cos(a)*(r-d),Math.sin(a)*(r-d));ctx.lineTo(Math.cos(a)*(r+d),Math.sin(a)*(r+d));ctx.stroke();
      }
    }
  }
  ctx.restore();return true;
}

/** A compact frontal armor cue, visible only while the sentinel is guarding. */
function drawSentinelGuard(ctx, foe, opacity=1) {
  if(!foe || !Number.isFinite(foe.x) || !Number.isFinite(foe.y) || !Number.isFinite(foe.face) || !Number.isFinite(opacity) || opacity<=0)return false;
  ctx.save();ctx.globalAlpha*=CA_CLAMP(opacity,0,1)*.62;ctx.translate(foe.x,foe.y);ctx.strokeStyle='#d4c49a';ctx.lineWidth=1.6;
  CA_arc(ctx,19,foe.face-.82,foe.face+.82);
  ctx.restore();return true;
}
