'use strict';
/* =====================================================================
   ASCII Christmas — every picture is drawn from tiny glowing characters.
   1. Engine  2. Shapes  3. Art (sleigh, scenes, gifts)  4. Scenes & UI
   ===================================================================== */
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const rnd=Math.random,TAU=Math.PI*2,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const ease=t=>t*t*(3-2*t),lin=t=>t;
const eob=t=>{const n=7.5625,d=2.75;if(t<1/d)return n*t*t;if(t<2/d)return n*(t-=1.5/d)*t+.75;if(t<2.5/d)return n*(t-=2.25/d)*t+.9375;return n*(t-=2.625/d)*t+.984375};
const W=100,H=177.8;                       // the stage is always 100 x 177.8 units
const RM=matchMedia('(prefers-reduced-motion: reduce)').matches;
const LOW=(navigator.deviceMemory&&navigator.deviceMemory<=3)||innerWidth<370;
let SP=LOW?1.55:1.3;                       // dot spacing (bigger = fewer characters)

/* ---------- canvas, layout, glyph sprites ---------- */
const cv=$('#cv'),cx=cv.getContext('2d'),cv2=$('#cv2'),cx2=cv2.getContext('2d'),bgc=$('#bgc'),bx=bgc.getContext('2d');
let K=4,DPR=1,SX=0,SY=0,SW=300,SH=533,DSZ=10,SPR=[];
const COL=['#ffffff','#cfe8ff','#ff4fa3','#ff2d4a','#d81b3b','#35e06f','#1fb85a','#ffd45a','#c9803f','#ff9a3c','#6ec6ff','#7f93ad','#ff8fb0','#0f7a3a','#a5ffc4'];
const C={white:0,ice:1,pink:2,red:3,dred:4,green:5,dgreen:6,gold:7,brown:8,orange:9,blue:10,dim:11,blush:12,fir:13,mint:14};
const CH=['.',':','*','+','·','o'],CHY={'.':-3.5,'*':2.5};
function makeSprites(){
  const g=Math.max(4.6,K*1.28),S=26,f=12;DSZ=g/f*S;
  SPR=COL.map(col=>CH.map(ch=>{const c=document.createElement('canvas');c.width=c.height=S;const x=c.getContext('2d');
    x.font=`700 ${f}px "DM Sans",monospace`;x.textAlign='center';x.textBaseline='middle';x.fillStyle=col;x.shadowColor=col;
    const y=S/2+(CHY[ch]||0);x.shadowBlur=7;x.fillText(ch,S/2,y);x.shadowBlur=3;x.fillText(ch,S/2,y);return c}));
}
function layout(){
  const vw=innerWidth,vh=innerHeight;SW=Math.min(vw,vh*W/H);SH=SW*H/W;SX=(vw-SW)/2;SY=(vh-SH)/2;K=SW/W;DPR=Math.min(devicePixelRatio||1,2);
  for(const c of [cv,cv2]){c.style.left=SX+'px';c.style.top=SY+'px';c.style.width=SW+'px';c.style.height=SH+'px';c.width=Math.round(SW*DPR);c.height=Math.round(SH*DPR)}
  $('#ui').style.cssText=`left:${SX}px;top:${SY}px;width:${SW}px;height:${SH}px;--u:${K}px`;
  bgc.width=Math.max(16,Math.round(vw/14));bgc.height=Math.max(16,Math.round(vh/14));
  makeSprites();
}

/* ---------- tweens ---------- */
const tw=[];
function anim(o,k,to,dur,opt={}){return new Promise(res=>{tw.push({o,k,to,dur,delay:opt.delay||0,e:opt.ease||ease,t0:performance.now(),res,from:undefined})})}
function tickTw(now){for(let i=tw.length-1;i>=0;i--){const a=tw[i],el=now-a.t0-a.delay;if(el<0)continue;if(a.from===undefined)a.from=a.o[a.k];const p=Math.min(1,el/a.dur);a.o[a.k]=a.from+(a.to-a.from)*a.e(p);if(p>=1){tw.splice(i,1);a.res()}}}
const ticks=[];

/* ---------- a group = a set of glowing characters that move as one ---------- */
class G{
  constructor(pts,o={}){
    const n=this.n=pts.length,F=()=>new Float32Array(n);
    this.px=F();this.py=F();this.pl=F();this.pz=F();this.ph=F();this.dl=F();this.sx=F();this.sy=F();this.pc=new Uint8Array(n);this.pch=new Uint8Array(n);
    const R=o.scatter??75;
    for(let i=0;i<n;i++){const p=pts[i],r=rnd();this.px[i]=p[0];this.py[i]=p[1];this.pc[i]=p[2];this.pl[i]=p[3]||0;this.pz[i]=p[4]||1;this.ph[i]=rnd()*TAU;this.dl[i]=rnd();
      this.sx[i]=(rnd()-.5)*2*R;this.sy[i]=(rnd()-.5)*2*R;this.pch[i]=r<.5?0:r<.65?1:r<.75?2:r<.85?3:r<.95?4:5}
    this.gx=o.x||0;this.gy=o.y||0;this.rot=0;this.scl=o.scl||1;this.form=o.form??0;this.alpha=o.alpha??1;this.depth=o.depth||0;
    this.vis=true;this.front=false;this.wave=o.wave||0;this.push=o.push||0;this.rip=o.rip||0;this.snow=undefined;this.gain=o.gain||1;
    if(this.push>0){this.ox=F();this.oy=F();this.vx=F();this.vy=F()}
  }
}
const par={x:0,y:0,tx:0,ty:0},ptr={x:-99,y:-99,vx:0,vy:0,on:false,down:false,t:0},ripples=[];
let T=0;
function drawG(g,c){
  if(!g.vis||g.alpha<.01||g.form<=0)return;
  const cs=Math.cos(g.rot),sn=Math.sin(g.rot),sc=g.scl,dpx=par.x*g.depth,dpy=par.y*g.depth,n=g.n,dsz=DSZ*g.gain,t=T,P=ptr,pu=g.push>0;
  for(let i=0;i<n;i++){
    let f=(g.form-g.dl[i]*.55)/.45;if(f<=0)continue;if(f>1)f=1;
    const e=ease(f);let x=g.px[i]*sc,y=g.py[i]*sc;
    if(g.rot){const rx=x*cs-y*sn;y=x*sn+y*cs;x=rx}
    x+=g.gx+dpx;y+=g.gy+dpy;const ph=g.ph[i];
    if(!RM){x+=Math.sin(t*.9+ph*3)*.12;y+=Math.cos(t*.8+ph*2)*.12}
    if(g.wave&&!RM){const w=g.wave;x+=Math.sin(y*.12+t*1.4)*w*.6;y+=Math.sin(x*.1+t*1.7)*w}
    if(pu){
      let ox=g.ox[i],oy=g.oy[i],vx=g.vx[i],vy=g.vy[i];
      if(P.on){const dx=x+ox-P.x,dy=y+oy-P.y,d2=dx*dx+dy*dy;if(d2<169){const d=Math.sqrt(d2)+.01,k=1-d/13,ff=k*k*g.push;vx+=dx/d*ff*.9+P.vx*ff*.4;vy+=dy/d*ff*.9+P.vy*ff*.4}}
      if(g.rip)for(let r=0;r<ripples.length;r++){const R=ripples[r],age=t-R.t;if(age>2.6)continue;const dx=x-R.x,dy=y-R.y,d=Math.sqrt(dx*dx+dy*dy)+.01,df=d-age*42,amp=2.4*Math.exp(-age*1.2)*Math.exp(-df*df/28);vx+=dx/d*amp*.22;vy+=dy/d*amp*.22}
      vx-=ox*.06;vy-=oy*.06;vx*=.88;vy*=.88;ox+=vx;oy+=vy;g.ox[i]=ox;g.oy[i]=oy;g.vx[i]=vx;g.vy[i]=vy;x+=ox;y+=oy;
    }
    if(e<1){x+=g.sx[i]*(1-e);y+=g.sy[i]*(1-e)}
    let ci=g.pc[i];if(g.snow!==undefined&&g.pl[i]<g.snow)ci=0;
    const twk=.62+.38*Math.sin(t*(1.4+ph%1.6)+ph*5),fl=RM?0:Math.max(0,Math.sin(t*1.1+ph*9)-.93)*14;
    c.globalAlpha=Math.min(1,g.alpha*Math.min(1,f*4)*(twk+fl*.3));
    const sz=dsz*g.pz[i]*(1+fl*.9);
    c.drawImage(SPR[ci][g.pch[i]],x*K-sz/2,y*K-sz/2,sz,sz);
  }
}

/* ---------- loose sparkles: trails, snow, confetti, the letter stream ---------- */
const fxs=[];
function spark(x,y,o={}){fxs.push(Object.assign({x,y,vx:(rnd()-.5)*8,vy:(rnd()-.5)*8,g:0,l:1,max:1,c:rnd()<.5?C.gold:C.white,ch:rnd()<.5?2:0,sz:1},o,{max:o.l||1}))}
function updFX(dt){
  for(let i=fxs.length-1;i>=0;i--){const f=fxs[i];
    if(f.path){f.t=(f.t||0)+dt;const u=(f.t-f.delay)/f.dur;if(u>=1){fxs.splice(i,1);continue}if(u<0){f.hid=1;continue}f.hid=0;const v=1-u,p=f.path;f.x=v*v*p[0]+2*v*u*p[2]+u*u*p[4];f.y=v*v*p[1]+2*v*u*p[3]+u*u*p[5];f.a=Math.min(1,(1-u)*3);continue}
    f.vy+=f.g*dt;f.x+=f.vx*dt;f.y+=f.vy*dt;
    if(f.snow){f.x+=Math.sin(T*1.5+f.ph)*.12;if(f.y>H+3){f.y=-3;f.x=rnd()*W}continue}
    f.l-=dt;if(f.l<=0)fxs.splice(i,1)}
}
function drawFX(c,front){
  for(const f of fxs){if(!!f.front!==front||f.hid)continue;
    c.globalAlpha=f.path?f.a:f.snow?.85:clamp(f.l/f.max,0,1)*(.6+.4*Math.sin(T*20+f.x));
    const sz=DSZ*f.sz;c.drawImage(SPR[f.c][f.ch],f.x*K-sz/2,f.y*K-sz/2,sz,sz)}
}

/* ---------- shapes: everything is built from these ---------- */
function hexgrid(x0,y0,x1,y1,fn,sp=SP){const out=[];let r=0;for(let y=y0;y<=y1;y+=sp*.87,r++)for(let x=x0+(r&1)*sp/2;x<=x1;x+=sp){const v=fn(x,y);if(v!==null&&v!==undefined&&v!==false)out.push([x+(rnd()-.5)*sp*.4,y+(rnd()-.5)*sp*.4,v,(y-y0)/(y1-y0||1)])}return out}
const mv=(a,dx,dy)=>a.map(p=>[p[0]+dx,p[1]+dy,p[2],p[3],p[4]]);
function ball(cx,cy,r,holes=[],tone=0){return hexgrid(cx-r,cy-r,cx+r,cy+r,(x,y)=>{const dx=x-cx,dy=y-cy,d=Math.hypot(dx,dy);if(d>r)return null;for(const h of holes)if(Math.hypot(x-h[0],y-h[1])<h[2])return null;const lit=(-dx-dy)/(d||1)/1.414;return d>r-1.6?(lit>.1?C.white:C.ice):lit>.35?C.white:lit<-.8?C.blue:C.ice},SP*.8)}
function disc(cx,cy,r,col,sp=SP*.8){return hexgrid(cx-r,cy-r,cx+r,cy+r,(x,y)=>Math.hypot(x-cx,y-cy)<=r?(typeof col==='function'?col(x,y):col):null,sp)}
function inPoly(x,y,p){let c=false;for(let i=0,j=p.length-1;i<p.length;j=i++)if((p[i][1]>y)!==(p[j][1]>y)&&x<(p[j][0]-p[i][0])*(y-p[i][1])/(p[j][1]-p[i][1])+p[i][0])c=!c;return c}
function poly(p,col,sp=SP){const xs=p.map(a=>a[0]),ys=p.map(a=>a[1]);return hexgrid(Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys),(x,y)=>inPoly(x,y,p)?(typeof col==='function'?col(x,y):col):null,sp)}
function line(x0,y0,x1,y1,col,th=1,sp=SP*.8){const out=[],n=Math.max(1,Math.ceil(Math.hypot(x1-x0,y1-y0)/sp));for(let i=0;i<=n;i++){const t=i/n,x=x0+(x1-x0)*t,y=y0+(y1-y0)*t;for(let j=0;j<Math.max(1,Math.round(th));j++){const a=rnd()*TAU,r=th*.35*rnd();out.push([x+Math.cos(a)*r,y+Math.sin(a)*r,typeof col==='function'?col(t):col,t])}}return out}
function outline(p,col,th=1){const o=[];for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length];o.push(...line(a[0],a[1],b[0],b[1],col,th,SP*.7))}return o}
function curve(fn,t0,t1,n,col,th){const out=[];for(let i=0;i<n;i++){const a=t0+(t1-t0)*i/n,b=t0+(t1-t0)*(i+1)/n,p=fn(a),q=fn(b);out.push(...line(p[0],p[1],q[0],q[1],typeof col==='function'?(()=>col(a)):col,th))}return out}
function ring(cx,cy,r,col){const out=[],n=Math.ceil(TAU*r/(SP*1.25));for(let i=0;i<n;i++){const a=i/n*TAU;out.push([cx+Math.cos(a)*r,cy+Math.sin(a)*r,col,0,1.1])}return out}
function ellipse(cx,cy,rx,ry,col,rot=0,hollow=0){const c=Math.cos(rot),s=Math.sin(rot),R=Math.max(rx,ry);return hexgrid(cx-R,cy-R,cx+R,cy+R,(x,y)=>{const dx=x-cx,dy=y-cy,u=(dx*c+dy*s)/rx,v=(-dx*s+dy*c)/ry,d=u*u+v*v;return d<=1&&d>=hollow?(typeof col==='function'?col(x,y):col):null},SP*.8)}
function textPts(txt,wU,col,font,fleck=.1,dens=1){
  const c=document.createElement('canvas'),x=c.getContext('2d');x.font=font;const m=x.measureText(txt),pw=Math.ceil(m.width)+24,ph=270;c.width=pw;c.height=ph;
  x.font=font;x.fillStyle='#fff';x.textBaseline='middle';x.textAlign='center';x.fillText(txt,pw/2,ph/2);
  const d=x.getImageData(0,0,pw,ph).data,u=wU/m.width,st=SP*dens/u,out=[];let r=0;
  for(let y=0;y<ph;y+=st*.87,r++)for(let xx=(r&1)*st/2;xx<pw;xx+=st)if(d[((y|0)*pw+(xx|0))*4+3]>120)out.push([(xx-pw/2)*u,(y-ph/2)*u,rnd()<fleck?C.white:col,0]);
  return out}
const FONT='700 160px Fredoka,"DM Sans",Arial,sans-serif';

/* ---------- art: sleigh ---------- */
function deer(cx,nose){
  const o=[],B=C.orange;
  o.push(...ellipse(cx,0,7.5,3.3,(x,y)=>rnd()<.5?B:C.gold));
  o.push(...line(cx-5.5,-1.5,cx-9,-6,B,1.7),...disc(cx-10,-7,2.1,C.gold),...line(cx-11.5,-6.2,cx-13.4,-5.2,B,1.2));
  if(nose)o.push(...disc(cx-13.8,-5,1.2,C.red));
  o.push(...line(cx-10,-9,cx-11.5,-14,C.white,.9),...line(cx-11,-12,cx-8.5,-14,C.white,.7),...line(cx-9.4,-9,cx-7,-13.5,C.white,.9),...line(cx-8.2,-12,cx-5.6,-12.8,C.white,.7));
  o.push(...line(cx-4.5,2.5,cx-10.5,5.5,B,1.1),...line(cx-3,3,cx-7.5,7.5,B,1.1),...line(cx+4.5,2.5,cx+11,4.5,B,1.1),...line(cx+3.2,3,cx+8.5,7.5,B,1.1));
  o.push(...disc(cx+8.2,-1.2,1,C.white));return o}
function sleighPts(){
  const o=[];[-52,-30,-8].forEach((x,i)=>o.push(...deer(x,i===0)));
  o.push(...line(-38,-1.5,-4,1,C.gold,.6),...line(-17,-1,16,1.5,C.gold,.6));
  const sx=30;
  o.push(...poly([[sx-10,-2],[sx+12,-2],[sx+10,7],[sx-8,7]],(x,y)=>y<-.5?C.gold:rnd()<.5?C.red:C.dred));
  o.push(...curve(t=>[sx-13+t*30,9+Math.sin(t*3)*0-t*t*0],0,1,14,C.gold,1.2),...curve(t=>[sx-13-Math.sin(t*1.57)*3.5,9-t*5],0,1,5,C.gold,1.2),...line(sx-8,7,sx-8,9.5,C.gold,1),...line(sx+8,7,sx+8,9.5,C.gold,1));
  o.push(...disc(sx+13,-5,4.6,C.green),...disc(sx+13,-5,2,C.mint));
  o.push(...disc(sx+1,-5.5,4,C.red),...disc(sx+1,-10.5,2.4,C.ice),...poly([[sx-1.6,-11.5],[sx+3.6,-11.5],[sx+1.8,-17]],C.red),...disc(sx+2.8,-17.6,1.2,C.white),...ellipse(sx+1,-9,1.8,1.2,C.white));
  return o}
function sleighGroup(){const g=new G(sleighPts(),{form:1,scatter:0,gain:1.1});g.scl=.72;return g}
function bez(t,P){const u=1-t;return[u*u*u*P[0][0]+3*u*u*t*P[1][0]+3*u*t*t*P[2][0]+t*t*t*P[3][0],u*u*u*P[0][1]+3*u*u*t*P[1][1]+3*u*t*t*P[2][1]+t*t*t*P[3][1]]}

/* ---------- art: forest ---------- */
function pine(x,y,s){
  const sp=SP/s*1.12,o=[];
  [[-34,-18,8],[-26,-9,11.5],[-17,0,15]].forEach(([a,b,w],k)=>o.push(...poly([[0,a],[-w,b],[w,b]],(px,py)=>{const edge=Math.abs(px)>(py-a)/(b-a)*w-1.4;return edge?C.mint:rnd()<.55?C.green:C.dgreen},sp)));
  o.push(...poly([[-1.6,0],[1.6,0],[1.6,5],[-1.6,5]],C.brown,sp*.8));
  return o.map(p=>[x+p[0]*s,y+p[1]*s,p[2],clamp((p[1]+34)/39,0,1)])}
function forestGroups(){
  const gs=[];
  const moon=new G(ball(0,0,10),{depth:-.5,gain:1.1});moon.gx=74;moon.gy=30;gs.push(moon);
  gs.push(new G(hexgrid(0,78,W,115,(x,y)=>y>=86+5*Math.sin(x/15)?(rnd()<.75?C.dgreen:C.fir):null,SP*1.5),{depth:-.3,alpha:.5}));
  gs.push(new G(hexgrid(0,92,W,125,(x,y)=>y>=99+4*Math.sin(x/11+2)?(rnd()<.7?C.fir:C.dgreen):null,SP*1.45),{depth:.2,alpha:.55}));
  gs.push(new G(hexgrid(0,105,W,H,(x,y)=>y>=108+2.5*Math.sin(x/12+1)?(rnd()<.6?C.ice:C.white):null,SP*1.5),{depth:.6,alpha:.7}));
  gs.push(new G(hexgrid(10,108,90,H,(x,y)=>{const xc=50+9*Math.sin((y-108)/17),h=1.4+(y-108)*.26;return Math.abs(x-xc)<h?(rnd()<.55?C.orange:C.gold):null},SP*1.15),{depth:.7,alpha:.85}));
  const trees=[];[[36,98,.6],[64,98,.6],[22,102,.55],[78,103,.55],[26,120,1],[74,122,1.05],[9,110,.8],[91,112,.85],[10,152,1.9],[92,158,2]].forEach(([x,y,s])=>trees.push(...pine(x,y,s)));
  const tg=new G(trees,{depth:.9});tg.snow=0;gs.push(tg);gs.tg=tg;return gs}

/* ---------- art: snowman parts (anchors in stage units) ---------- */
const HC=[50,83],BC=[50,114],HR=13.5,BR=20;
const red=()=>rnd()<.5?C.red:C.dred;
const ITEMS={
 body:{label:'Body',tab:'build',anchor:BC,zone:[26,92,74,138],pts:()=>ball(0,0,BR)},
 head:{label:'Head',tab:'build',anchor:HC,zone:[34,66,66,100],need:['body'],pts:()=>ball(0,0,HR,[[-4.8,-1.8,2.1],[4.8,-1.8,2.1]])},
 hat1:{label:'Santa hat',tab:'hats',slot:'hat',anchor:HC,zone:[30,52,72,92],need:['head'],pts:()=>[...ellipse(0,-10,15,2.4,C.white),...poly([[-12.5,-10],[12.5,-10],[12,-27]],(x,y)=>rnd()<.3?C.red:C.dred),...disc(13,-28,3.6,C.white)]},
 hat2:{label:'Beanie',tab:'hats',slot:'hat',anchor:HC,zone:[30,52,72,92],need:['head'],pts:()=>[...hexgrid(-12.5,-22,12.5,-9,(x,y)=>y<-9&&Math.hypot(x,(y+9)*1.05)<12.5?(Math.sin(x*1.4)>0?C.green:C.dgreen):null,SP*.9),...ellipse(0,-9,13.5,2.6,C.white),...disc(0,-23.5,3.6,C.white)]},
 hat3:{label:'Top hat',tab:'hats',slot:'hat',anchor:HC,zone:[30,52,72,92],need:['head'],pts:()=>[...ellipse(0,-11.2,16,2.2,C.dgreen),...poly([[-9,-12],[9,-12],[9,-29],[-9,-29]],(x,y)=>y>-16?C.red:rnd()<.5?C.green:C.dgreen),...ellipse(0,-29,9,1.8,C.green),...disc(0,-14,1.5,C.gold)]},
 scarf1:{label:'Red scarf',tab:'neck',slot:'neck',anchor:[50,96],zone:[32,88,68,112],need:['head'],pts:()=>scarfPts(C.red,C.white)},
 scarf2:{label:'Green scarf',tab:'neck',slot:'neck',anchor:[50,96],zone:[32,88,68,112],need:['head'],pts:()=>scarfPts(C.green,C.white)},
 bow:{label:'Bow tie',tab:'neck',slot:'neck',anchor:[50,98],zone:[32,88,68,112],need:['head'],pts:()=>[...poly([[-1.5,0],[-9,-4.6],[-9,4.6]],red),...poly([[1.5,0],[9,-4.6],[9,4.6]],red),...disc(0,0,2,C.red),...disc(0,0,.8,C.gold)]},
 blushL:{label:'Blush L',tab:'face',anchor:[43,87],zone:[34,80,50,96],need:['head'],pts:()=>hexgrid(-3.6,-3.6,3.6,3.6,(x,y)=>Math.hypot(x,y)<3.4&&rnd()>Math.hypot(x,y)/4.6?C.blush:null,SP*.7)},
 blushR:{label:'Blush R',tab:'face',anchor:[57,87],zone:[50,80,66,96],need:['head'],pts:()=>hexgrid(-3.6,-3.6,3.6,3.6,(x,y)=>Math.hypot(x,y)<3.4&&rnd()>Math.hypot(x,y)/4.6?C.blush:null,SP*.7)},
 sticks:{label:'Stick arms',tab:'body',anchor:BC,zone:[22,96,78,134],need:['body'],pts:()=>[...armPts(1),...armPts(-1)]},
 buttons:{label:'Buttons',tab:'body',anchor:BC,zone:[34,98,66,134],need:['body'],pts:()=>[-8,-1,6].flatMap(y=>[...disc(0,y,1.9,C.red,SP*.6),...disc(-.5,y-.5,.6,C.white,SP*.5)])}
};
function scarfPts(a,b){return[...hexgrid(-15,-3,15,3.2,(x,y)=>{const yc=1.4*(1-(x/16)**2)-.2;return Math.abs(y-yc)<2.8?(Math.floor((x+20)/3.4)%2?a:b):null},SP*.85),
  ...hexgrid(3,2,10,16,(x,y)=>Math.floor((y+9)/3)%2?a:b,SP*.85),...[3.5,5.5,7.5,9.5].flatMap(x=>line(x,16,x+.3,18.2,b,.8,SP*.6))]}
function armPts(s){return[...line(s*17,-4,s*34,-17,C.brown,2),...line(s*26,-11,s*29,-19,C.brown,1.3),...line(s*31,-14.6,s*37,-14,C.brown,1.2),...line(s*22,-7.6,s*21,-13,C.brown,1.1)]}

/* ---------- art: tree ---------- */
function treePts(){const o=[];
  [[34,64,14],[52,84,20],[70,106,26],[88,128,32],[106,150,38]].forEach(([a,b,w])=>o.push(...poly([[50,a],[50-w,b],[50+w,b]],(x,y)=>{const edge=Math.abs(x-50)>(y-a)/(b-a)*w-2.4||y>b-2+Math.sin(x*1.2);return edge?C.mint:rnd()<.78?C.green:C.dgreen},SP*.9)));
  o.push(...poly([[46,148],[54,148],[54,162],[46,162]],C.brown));return o}
function starPts(){const p=[];for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,r=i%2?2.7:6.4;p.push([Math.cos(a)*r,Math.sin(a)*r])}return poly(p,(x,y)=>rnd()<.6?C.gold:C.white,SP*.65).map(q=>[q[0],q[1],q[2],q[3],1.35])}
function lightPts(){const o=[],cols=[C.red,C.gold,C.green,C.blue,C.white];let k=0;
  [58,80,102,124].forEach(y=>{const w=(y-34)/116*40*.85,sag=4.2;const f=u=>[50-w+2*w*u,y+sag*(1-(2*u-1)**2)];
    o.push(...curve(f,0,1,10,C.dgreen,.5));const nb=Math.floor(w*2/6.4);
    for(let i=0;i<=nb;i++){const [bx,by]=f(i/nb),c=cols[k++%5];[[0,0],[.9,0],[-.9,0],[0,.9],[0,-.9]].forEach(([dx,dy])=>o.push([bx+dx,by+dy+1,c,0,1.6]))}});
  return o}
const DECOS={
 red:{label:'Ruby ball',pts:()=>[...disc(0,0,4.2,(x,y)=>(x+y)<-2.2?C.blush:rnd()<.5?C.red:C.dred),...poly([[-1.4,-4.2],[1.4,-4.2],[1.4,-5.6],[-1.4,-5.6]],C.gold,SP*.5)]},
 gold:{label:'Gold ball',pts:()=>[...disc(0,0,4.2,(x,y)=>(x+y)<-2.2?C.white:rnd()<.6?C.gold:C.orange),...poly([[-1.4,-4.2],[1.4,-4.2],[1.4,-5.6],[-1.4,-5.6]],C.white,SP*.5)]},
 flake:{label:'Snowflake',pts:()=>{const o=[];for(let i=0;i<6;i++){const a=i*Math.PI/3,c=Math.cos(a),s=Math.sin(a);o.push(...line(0,0,c*5.4,s*5.4,C.ice,.8,SP*.6),...line(c*3,s*3,c*3+Math.cos(a+.9)*2,s*3+Math.sin(a+.9)*2,C.white,.7,SP*.5),...line(c*3,s*3,c*3+Math.cos(a-.9)*2,s*3+Math.sin(a-.9)*2,C.white,.7,SP*.5))}return o}},
 cane:{label:'Candy cane',pts:()=>{const f=t=>t<.55?[0,6-t/.55*10.5]:[-Math.sin((t-.55)/.45*Math.PI)*2.8*1,-4.5-Math.cos((t-.55)/.45*Math.PI*.5)*0-((t-.55)/.45)*0];const p=t=>{if(t<.6)return[0,6-(t/.6)*10];const a=(t-.6)/.4*Math.PI;return[-2.8+Math.cos(a)*2.8,-4-Math.sin(a)*2.8]};return curve(p,0,1,26,t=>Math.floor(t*9)%2?C.red:C.white,1.5)}},
 bowd:{label:'Bow',pts:()=>[...ellipse(-3.8,0,3.8,2.4,C.red,-.35),...ellipse(3.8,0,3.8,2.4,C.red,.35),...disc(0,0,1.6,C.dred),...line(-.5,1.2,-3.5,6,C.red,1.2),...line(.5,1.2,3.5,6,C.red,1.2)]},
 bell:{label:'Bell',pts:()=>[...hexgrid(-4,-5,4,3,(x,y)=>y<2&&Math.hypot(x,(y+1)*1.1)<4.2?(x<-1?C.white:C.gold):null,SP*.7),...ellipse(0,2.6,5.2,1.2,C.gold),...disc(0,4.2,1,C.red),...disc(0,-5,.8,C.gold)]}
};
/* ---------- art: mailbox + gifts ---------- */
function mailboxPts(){return[...poly([[-1.6,22],[1.6,22],[1.6,42],[-1.6,42]],C.brown),
  ...hexgrid(-14,-14,14,22,(x,y)=>{const inB=(y>=0&&Math.abs(x)<=14&&y<=22)||(y<0&&Math.hypot(x,y)<=14);if(!inB)return null;const edge=Math.abs(Math.abs(x)-14)<1.5||y>20.5||(y<0&&Math.hypot(x,y)>12.5);return edge?C.gold:rnd()<.5?C.red:C.dred},SP*.95),
  ...textPts('SANTA',16,C.gold,'700 90px Fredoka,Arial,sans-serif',0).map(p=>[p[0],p[1]+10,p[2],0])]}
const GIFTS=[
 {k:'shoes',name:'Shoes',scl:1,pts:()=>{const up=[[-33,12],[-33,-8],[-22,-11],[-12,-19],[4,-15],[18,-3],[32,6],[35,12]],so=[[-34,12],[34,12],[36,18],[30,21],[-32,21],[-35,17]];
   return[...poly(so,()=>rnd()<.7?C.white:C.ice),...outline(so,C.white,1),...poly(up,(x,y)=>x>25?C.white:rnd()<.55?C.red:C.dred),...outline(up,C.blush,1),
   ...curve(t=>[-26+t*38,3-Math.sin(t*3)*3.6],0,1,12,C.white,2),...[0,1,2,3,4].flatMap(i=>line(-8+i*3.9,-14+i*2.3,-3+i*3.9,-9+i*2.3,C.gold,1.1,SP*.6)),...line(-33,-8,-33,8,C.white,2.2),...line(-26,12,32,12,C.gold,1)]}},
 {k:'heels',name:'Heels',scl:1.05,pts:()=>[...poly([[-30,-20],[-20,-16],[-9,-9],[5,5],[22,15],[33,21],[14,22],[-4,14],[-27,8],[-31,-6]],(x,y)=>Math.sin((x+y*.6)*.33)>.72?C.blush:rnd()<.5?C.red:C.dred),
   ...poly([[-31,7],[-26,8],[-26,38],[-29,38]],C.red,SP*.7),...outline([[-30,-20],[-20,-16],[-9,-9],[5,5],[22,15],[33,21],[14,22],[-4,14],[-27,8],[-31,-6]],C.blush,1),...line(-27,8,-4,14,C.gold,1),...line(-4,14,33,21,C.gold,1)]},
 {k:'scarf',name:'Scarf',scl:1.1,pts:()=>[...hexgrid(-36,-14,36,16,(x,y)=>Math.abs(y-8*Math.sin(x/10))<7?(Math.floor((x+40)/5)%2?C.red:C.white):null,SP*.9),
   ...hexgrid(8,6,24,42,(x,y)=>Math.abs(x-(16+(y-6)*.22))<6.4?(Math.floor((y+10)/5)%2?C.red:C.white):null,SP*.9),
   ...[-36,36].flatMap(x=>[...Array(8)].flatMap((_,i)=>line(x+(x<0?-.3:.3),-8+Math.sin(x/10)*8+i*2.4,x+(x<0?-5:5),-8+Math.sin(x/10)*8+i*2.4+rnd(),C.white,.7,SP*.6)))]},
 {k:'lipbalm',name:'Lip Balm',scl:1.25,pts:()=>[...poly([[-9,-4],[9,-4],[9,34],[-9,34]],(x,y)=>x<-5?C.white:rnd()<.55?C.ice:C.white),...poly([[-9,6],[9,6],[9,9],[-9,9]],C.gold,SP*.7),
   ...poly([[-7,-4],[7,-4],[7,-20],[-7,-14]],(x,y)=>rnd()<.5?C.blush:C.red),...line(-8,-2,8,-2,C.white,.8)]},
 {k:'lipglaze',name:'Lip Glaze',scl:1.2,pts:()=>[...poly([[-6,-42],[6,-42],[6,-20],[-6,-20]],(x,y)=>x<-3?C.white:rnd()<.5?C.ice:C.dim),...poly([[-7,-19],[7,-19],[7,-16],[-7,-16]],C.gold,SP*.7),
   ...poly([[-7,-15],[7,-15],[7,24],[-7,24]],(x,y)=>rnd()<.12?C.white:rnd()<.5?C.blush:C.red),...ellipse(0,24,7,3,C.red),...line(-4.6,-12,-4.6,18,C.white,.8)].map(p=>p[2]===C.white&&rnd()<.3?[p[0],p[1],p[2],p[3],1.5]:p)}
];
function boxParts(){
  const body=[...poly([[-17,0],[17,0],[17,24],[-17,24]],(x,y)=>rnd()<.55?C.red:C.dred),...poly([[-3,0],[3,0],[3,24],[-3,24]],C.gold,SP*.8)];
  const lid=[...poly([[-19.5,-7],[19.5,-7],[19.5,0],[-19.5,0]],(x,y)=>rnd()<.6?C.red:C.dred),...poly([[-3,-7],[3,-7],[3,0],[-3,0]],C.gold,SP*.8)];
  const bow=[...ellipse(-6.5,-11.5,5.6,3.6,C.gold,-.45,.35),...ellipse(6.5,-11.5,5.6,3.6,C.gold,.45,.35),...disc(0,-9,2.2,C.gold)];
  const tL=curve(t=>[-t*9,-9+t*7+Math.sin(t*5)*1.2],0,1,10,C.gold,1.7),tR=curve(t=>[t*9,-9+t*7+Math.sin(t*5)*1.2],0,1,10,C.gold,1.7);
  return{body,lid,bow,tL,tR}}

/* =====================================================================
   SCENES
   ===================================================================== */
const stars=new G(Array.from({length:LOW?170:260},()=>[rnd()*W,rnd()*H,rnd()<.15?C.white:rnd()<.5?C.ice:C.blue,0,rnd()<.1?1.4:.7]),{form:1,depth:-.7,alpha:.55,scatter:0});
const SC={};let cur=null,curName='',busy=true,extra=[],glowList=[],revealGlow=null;
const NAV=['forest','snowman','tree','letter','gift'],TITLES={forest:'Forest',snowman:'Snowman',tree:'Tree',letter:'Letter',gift:'Gift'};
function toast(t){const e=$('#toast');e.textContent=t;e.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>e.classList.remove('on'),2200)}
async function go(name){
  if(busy)return;busy=true;
  if(cur){$$('.pn').forEach(p=>p.classList.remove('on'));cur.leave&&cur.leave();await Promise.all(cur.groups.map(g=>anim(g,'form',0,800)))}
  cur=SC[name];curName=name;if(!cur.built){cur.build();cur.built=true}
  glowList=cur.glows||[];cur.groups.forEach(g=>g.form=0);cur.enter&&cur.enter();
  $('#nav').hidden=!NAV.includes(name);
  if(NAV.includes(name)){$('#navName').textContent=TITLES[name];$('#dots').innerHTML=NAV.map(n=>`<s class="${n===name?'on':''}"></s>`).join('')}
  await sleep(250);$('#p'+name[0].toUpperCase()+name.slice(1)).classList.add('on');
  await Promise.all(cur.groups.map(g=>anim(g,'form',1,1200)));busy=false}
const nav=d=>go(NAV[(NAV.indexOf(curName)+d+NAV.length)%NAV.length]);

/* --- forest --- */
let snowOn=false;
SC.forest={groups:[],glows:[{x:74,y:30,r:40,c:'rgba(150,190,255,.32)'},{x:50,y:130,r:60,c:'rgba(53,224,111,.12)'}],
  build(){const gs=forestGroups();this.tg=gs.tg;this.groups=[...gs]}};
function setSnow(on){snowOn=on;$('#snowBtn b').textContent=on?'ON':'OFF';
  for(let i=fxs.length-1;i>=0;i--)if(fxs[i].snow)fxs.splice(i,1);
  if(on)for(let i=0;i<(LOW?90:140);i++)fxs.push({x:rnd()*W,y:rnd()*H,vx:0,vy:7+rnd()*9,g:0,snow:1,ph:rnd()*6,c:rnd()<.5?C.white:C.ice,ch:rnd()<.5?2:0,sz:.9+rnd()*.7,l:1,max:1});
  anim(SC.forest.tg,"snow",on?.62:0,on?7000:1200,{ease:lin})}
$('#snowBtn').onclick=()=>setSnow(!snowOn);

/* --- snowman --- */
const SM={g:{},slot:{},stack:[],tab:'build',name:null,ring:null};
const has=k=>!!SM.g[k];
SC.snowman={groups:[],glows:[{x:50,y:100,r:70,c:'rgba(110,198,255,.14)'}],
  build(){const gs=this.groups;
    gs.push(new G(hexgrid(0,138,W,H,(x,y)=>y>=141+3*Math.sin(x/13)?(rnd()<.65?C.ice:C.white):null,SP*1.5),{depth:.5,alpha:.6}));
    [[16,128,.7],[84,130,.75],[30,134,.5]].forEach(([x,y,s])=>gs.push(new G(pine(x,y,s),{depth:.6,alpha:.55})));
    SM.ringG=new G([],{form:1});gs.push(SM.ringG);buildRing();
    const nm=new G([],{form:1});SM.nameG=nm;gs.push(nm);renderTray();updHint()},
  enter(){this.groups.forEach(g=>{if(g!==SM.ringG)g.form=0})}};
function buildRing(){const need=!has('body')?'body':!has('head')?'head':null,old=SM.ringG;
  const i=SC.snowman.groups.indexOf(old);if(i<0)return;
  const pts=need?ring(ITEMS[need].anchor[0],ITEMS[need].anchor[1],need==='body'?BR:HR,C.white):[];
  const g=new G(pts,{form:1,scatter:0});g.pulse=true;SC.snowman.groups[i]=g;SM.ringG=g}
ticks.push(()=>{if(SM.ringG&&SM.ringG.pulse)SM.ringG.alpha=.35+.5*Math.abs(Math.sin(T*2.4))});
function updHint(){$('#smHint').textContent=!has('body')?'Drag the Body onto the glowing ring':!has('head')?'Now drag the Head on top':'Dress up your snowman, then press Finish'}
function renderTray(){
  const tabs=$('#smTabs'),chips=$('#smChips');tabs.innerHTML='';chips.innerHTML='';
  const built=has('body')&&has('head');
  if(!built){SM.tab='build'}else if(SM.tab==='build')SM.tab='hats';
  const list=built?[['hats','Hats'],['neck','Neck'],['face','Face'],['body','Body']]:[];
  list.forEach(([k,l])=>{const b=document.createElement('button');b.textContent=l;b.className=SM.tab===k?'on':'';b.onclick=()=>{SM.tab=k;renderTray()};tabs.appendChild(b)});
  Object.entries(ITEMS).filter(([k,it])=>it.tab===SM.tab).forEach(([k,it])=>{
    const placed=has(k)&&(SM.tab==='build'||it.slot==null&&k!=='sticks'&&k!=='buttons'&&false);
    if(SM.tab==='build'&&has(k))return;
    chips.appendChild(makeChip(k,it,it.pts,'snow'))})}
function makeChip(k,it,ptsFn,mode){
  const b=document.createElement('div');b.className='chip';b.innerHTML=`<canvas width="72" height="72"></canvas><span>${it.label}</span>`;
  const used=mode==='snow'&&(has(k));if(used)b.classList.add('used');
  preview(b.firstChild,ptsFn());b.addEventListener('pointerdown',e=>{e.preventDefault();startDrag(k,it,ptsFn,mode,e)});return b}
function preview(c,pts){
  const x=c.getContext('2d');x.clearRect(0,0,c.width,c.height);if(!pts.length)return;
  let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;pts.forEach(p=>{x0=Math.min(x0,p[0]);x1=Math.max(x1,p[0]);y0=Math.min(y0,p[1]);y1=Math.max(y1,p[1])});
  const s=Math.min(c.width*.86/((x1-x0)||1),c.height*.86/((y1-y0)||1)),ox=c.width/2-(x0+x1)/2*s,oy=c.height/2-(y0+y1)/2*s;
  x.globalCompositeOperation='lighter';pts.forEach(p=>{x.fillStyle=COL[p[2]];x.shadowColor=COL[p[2]];x.shadowBlur=3;x.beginPath();x.arc(p[0]*s+ox,p[1]*s+oy,Math.max(.9,s*.5),0,TAU);x.fill()})}

/* --- dragging chips onto the scene --- */
let drag=null;
function startDrag(k,it,ptsFn,mode,e){
  if(busy||drag)return;const [x,y]=toU(e);
  const g=new G(ptsFn(),{form:1,scatter:0,gain:mode==='tree'?1.5:1.1});g.gx=x;g.gy=y;extra=[g];
  drag={g,k,it,mode,move(x,y){g.gx=x;g.gy=y-5},end(x,y){extra=[];drag=null;mode==='snow'?dropSnow(k,it,g,x,y):dropTree(k,g,x,y)}};
  drag.move(x,y)}
function dropSnow(k,it,g,x,y){
  const z=it.zone,ok=x>z[0]-6&&x<z[2]+6&&y>z[1]-8&&y<z[3]+8;
  if(!ok){toast(k==='body'||k==='head'?'Drop it on the glowing ring':`Drop the ${it.label.toLowerCase()} on the snowman`);return}
  if(it.need&&it.need.some(n=>!has(n))){toast(it.need[0]==='body'?'Place the body first':'Place the head first');return}
  if(k==='head'&&false)return;
  if(it.slot){const old=Object.entries(SM.g).find(([kk])=>ITEMS[kk].slot===it.slot);if(old)removeSM(old[0])}
  if(has(k))removeSM(k);
  const ng=new G(it.pts(),{form:1,scatter:0});ng.gx=x;ng.gy=y;SM.g[k]=ng;SM.stack.push(k);
  const gs=SC.snowman.groups;const order=['body','head','buttons','sticks','blushL','blushR','scarf1','scarf2','bow','hat1','hat2','hat3'];
  gs.push(ng);gs.sort((a,b)=>(a.k===undefined?-1:order.indexOf(a.k))-(b.k===undefined?-1:order.indexOf(b.k)));ng.k=k;
  gs.sort((a,b)=>(a.k===undefined?-1:order.indexOf(a.k))-(b.k===undefined?-1:order.indexOf(b.k)));
  anim(ng,'gx',it.anchor[0],220);anim(ng,'gy',it.anchor[1],220);
  if(k==='body'||k==='head'){buildRing();renderTray();updHint()}else renderTray()}
function removeSM(k){const g=SM.g[k];if(!g)return;delete SM.g[k];const gs=SC.snowman.groups,i=gs.indexOf(g);anim(g,'form',0,350).then(()=>{const j=gs.indexOf(g);if(j>=0)gs.splice(j,1)});SM.stack=SM.stack.filter(x=>x!==k);
  if((k==='body'||k==='head')){['head','body'].forEach(q=>{if(q!==k&&k==='body'&&has(q))removeSM(q)});buildRing();renderTray();updHint()}}
$('#smUndo').onclick=()=>{const k=SM.stack[SM.stack.length-1];if(!k){toast('Nothing to undo');return}if(k==='body'&&has('head')){toast('Remove the head first');return}removeSM(k);renderTray();updHint()};
$('#smRestart').onclick=()=>{Object.keys(SM.g).forEach(removeSM);SM.stack=[];setName('');$('#nameIn').value='';buildRing();renderTray();updHint()};
function setName(n){SM.name=n||null;const g=SM.nameG,gs=SC.snowman.groups,i=gs.indexOf(g);
  const ng=n?new G(textPts(n,Math.min(50,n.length*7.5+6),C.gold,'italic 700 150px Fredoka,Arial,sans-serif',.15),{form:1,scatter:0}):new G([],{form:1});ng.gx=50;ng.gy=40;gs[i]=ng;SM.nameG=ng}
$('#nameBtn').onclick=()=>{const v=$('#nameIn').value.trim();if(!v){toast('Type a name first');return}setName(v);$('#nameIn').blur()};
$('#nameIn').addEventListener('keydown',e=>{if(e.key==='Enter')$('#nameBtn').click()});

/* --- tree --- */
const TR={decos:[],lightsOn:true};
SC.tree={groups:[],glows:[{x:50,y:90,r:75,c:'rgba(53,224,111,.12)'}],
  build(){const gs=this.groups;
    gs.push(new G(hexgrid(0,152,W,H,(x,y)=>y>=156+3*Math.sin(x/12+1)?(rnd()<.65?C.ice:C.white):null,SP*1.5),{depth:.5,alpha:.6}));
    gs.push(new G(treePts(),{depth:.3,gain:1.2}));
    TR.star=new G(starPts(),{depth:.3,gain:1.2});TR.star.gx=50;TR.star.gy=30;gs.push(TR.star);
    TR.lights=new G(lightPts(),{depth:.35});gs.push(TR.lights);
    const chips=$('#trChips');chips.innerHTML='';Object.entries(DECOS).forEach(([k,d])=>chips.appendChild(makeChip(k,d,d.pts,'tree')))},
  enter(){TR.decos.forEach(g=>g.form=0);TR.lights.alpha=TR.lightsOn?1:.22}};
function inTree(x,y){return y>34&&y<154&&Math.abs(x-50)<=(y-34)/116*40+5}
function dropTree(k,g,x,y){if(!inTree(x,y+5)){toast('Drop it on the tree');return}placeDeco(k,x,y)}
function placeDeco(k,x,y){const ng=new G(DECOS[k].pts(),{form:1,scatter:0,gain:1.5});ng.gx=x;ng.gy=y;ng.k=k;TR.decos.push(ng);SC.tree.groups.push(ng)}
$('#lightBtn').onclick=()=>{TR.lightsOn=!TR.lightsOn;$('#lightBtn b').textContent=TR.lightsOn?'ON':'OFF';anim(TR.lights,'alpha',TR.lightsOn?1:.22,500);TR.lights.gain=TR.lightsOn?1:.8};
$('#trClear').onclick=()=>{TR.decos.splice(0).forEach(g=>{anim(g,'form',0,350).then(()=>{const i=SC.tree.groups.indexOf(g);if(i>=0)SC.tree.groups.splice(i,1)})})};

/* --- letter --- */
SC.letter={groups:[],glows:[{x:50,y:128,r:46,c:'rgba(255,45,74,.2)'}],
  build(){const gs=this.groups;const mb=new G(mailboxPts(),{depth:.5});mb.gx=50;mb.gy=128;gs.push(mb);
    const fl=new G([...poly([[-.9,0],[.9,0],[.9,-17],[-.9,-17]],C.gold,SP*.7),...poly([[.9,-17],[10,-17],[10,-11],[.9,-11]],(x,y)=>rnd()<.5?C.green:C.white,SP*.7)],{depth:.5});
    fl.gx=64;fl.gy=134;fl.rot=1.9;SC.letter.flag=fl;gs.push(fl)}};
$('#sendSanta').onclick=async()=>{
  const v=$('#wish').value.trim();if(!v){toast('Write your wish first');return}
   const GOOGLE_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbz6FtEx1QWg9p29XR_Zd8GW6tfvf6-k9JXx6SfYFz_qhRMLTr4EeDjLlNGTqbvA3A5y/exec";

fetch(GOOGLE_SCRIPT_URL, {
  method: "POST",
  mode: "no-cors",
  body: new URLSearchParams({
    wish: v
  })
}).catch(error => console.error("Wish submission failed:", error));
  $('#wish').blur();$('#wish').readOnly=true;$('#sendSanta').disabled=true;
  const r=$('.paper').getBoundingClientRect(),n=LOW?160:260;
  for(let i=0;i<n;i++){const x=(r.left+rnd()*r.width-SX)/K,y=(r.top+rnd()*r.height-SY)/K;
    fxs.push({path:[x,y,50+(x-50)*.2,70+rnd()*20,50,118],t:0,delay:rnd()*1.1,dur:1.5+rnd()*.5,c:rnd()<.5?C.green:rnd()<.5?C.white:C.gold,ch:rnd()<.5?2:0,sz:1.1,a:1,hid:1})}
  $('.paper').style.transition='opacity 1s,transform 1s';$('.paper').style.transform='scale(.35,.2) translateY(180%)';$('.paper').style.opacity=0;
  await sleep(2800);anim(SC.letter.flag,'rot',0,900,{ease:eob});await sleep(1000);$('#sent').hidden=false};
$('#again').onclick=()=>{const p=$('.paper');p.style.transition='none';p.style.transform='';p.style.opacity=1;$('#wish').value='';$('#wish').readOnly=false;$('#sendSanta').disabled=false;$('#sent').hidden=true;SC.letter.flag.rot=1.9};

/* --- gifts: browse and choose --- */
let gi=0,gG=null;
SC.gift={groups:[],glows:[{x:50,y:84,r:60,c:'rgba(255,79,163,.2)'}],build(){showGift(0,true)}};
function showGift(i,first){
  const old=gG;gi=(i+GIFTS.length)%GIFTS.length;const it=GIFTS[gi];
  const g=new G(it.pts(),{form:first?0:0,scatter:55,wave:.2});g.scl=it.scl;g.gx=50;g.gy=76;gG=g;
  SC.gift.groups.push(g);if(!first)anim(g,'form',1,900);
  if(old)anim(old,'form',0,600).then(()=>{const j=SC.gift.groups.indexOf(old);if(j>=0)SC.gift.groups.splice(j,1)});
  $('#gName').textContent=it.name;$('#gCount').textContent=`${gi+1} / ${GIFTS.length}`;$('#linkBox').hidden=true;$('#gChoose').hidden=false}
$('#gPrev').onclick=()=>{if(!busy)showGift(gi-1)};$('#gNext').onclick=()=>{if(!busy)showGift(gi+1)};
$('#gChoose').onclick=()=>{
  const url=location.href.split('#')[0].split('?')[0]+'?gift='+GIFTS[gi].k;$('#linkOut').value=url;$('#linkBox').hidden=false;$('#gChoose').hidden=true;
  $('#wa').href='https://wa.me/?text='+encodeURIComponent('I have a Christmas gift for you! '+url);$('#copied').textContent=`Gift: ${GIFTS[gi].name}`;$('#share').hidden=!navigator.share};
$('#copy').onclick=async()=>{const i=$('#linkOut');i.select();i.setSelectionRange(0,999);try{await navigator.clipboard.writeText(i.value)}catch(e){document.execCommand('copy')}$('#copied').textContent='Link copied. Paste it in your chat.'};
$('#share').onclick=()=>navigator.share({title:'A Christmas gift for you',text:'I have a Christmas gift for you!',url:$('#linkOut').value}).catch(()=>{});

/* --- the reveal (receiver) --- */
SC.receive={groups:[],glows:[],build(){
  const P=boxParts(),mk=(pts,x,y)=>{const g=new G(pts,{scatter:0,wave:0});g.gx=x;g.gy=y;g.scl=1.5;return g};
  const R=this.R={body:mk(P.body,50,98),lid:mk(P.lid,50,98),bow:mk(P.bow,50,98),tL:mk(P.tL,50,98),tR:mk(P.tR,50,98)};
  this.groups.push(R.body,R.lid,R.tL,R.tR,R.bow)}};
let opened=false,rGift='';
async function reveal(){
  if(opened||busy)return;opened=true;const R=SC.receive.R;$('#rHint').hidden=true;
  await Promise.all([anim(R.bow,'scl',1.65,180),anim(R.bow,'rot',-.1,180)]);
  anim(R.bow,'gx',77,900,{ease:eob});anim(R.bow,'gy',151,900,{ease:eob});anim(R.bow,'rot',.5,900,{ease:eob});anim(R.bow,'scl',1.3,900);
  anim(R.tL,'gx',24,850,{ease:eob});anim(R.tL,'gy',148,850,{ease:eob});anim(R.tL,'rot',-1.3,850,{ease:eob});
  anim(R.tR,'gx',66,800,{ease:eob,delay:100});anim(R.tR,'gy',148,800,{ease:eob,delay:100});anim(R.tR,'rot',1.25,800,{ease:eob,delay:100});
  await sleep(950);
  anim(R.lid,'gy',86,650);revealGlow={x:50,y:97,r:2,a:0,sx:2.6};anim(revealGlow,'a',1,600);anim(revealGlow,'r',20,700);
  for(let i=0;i<70;i++){const a=rnd()*TAU,sp=14+rnd()*26;fxs.push({x:50+Math.cos(a)*12,y:96,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp*.7-8,g:8,l:1.2+rnd(),c:rnd()<.5?C.gold:C.white,ch:rnd()<.5?2:3,sz:1.2,front:true,max:1,l:1.4})}
  await sleep(800);anim(revealGlow,'r',150,1000);cv.style.filter='blur(10px) brightness(.5)';await sleep(900);
  const it=GIFTS.find(g=>g.k===rGift),g=new G(it.pts(),{scatter:14,wave:.15});g.scl=it.scl*1.05;g.gx=50;g.gy=88;g.front=true;extra=[g];
  anim(g,'form',1,1500);anim(revealGlow,'r',58,1300);anim(revealGlow,'a',.55,1300);
  await sleep(1500);$('#rTitle').textContent='Merry Christmas!';$('#rSub').textContent=`You received: ${it.name}`;$('#rEnd').hidden=false;
  for(let i=0;i<(LOW?50:90);i++)confettiPiece(rnd()<.5?4:96,H-6,true)}
$('#rEnter').onclick=()=>{extra=[];revealGlow=null;cv.style.filter='';$('#rEnd').hidden=true;busy=false;cur=null;$('#pReceive').classList.remove('on');go('forest')};
cv.addEventListener('pointerdown',()=>{if(curName==='receive')reveal()});
$('#pReceive').addEventListener('pointerdown',e=>{if(e.target.closest('button'))return;reveal()});

/* --- finish: celebration + save picture --- */
function confettiPiece(x,y,front){const left=x<W/2,a=-(Math.PI/2)+(left?1:-1)*(.2+rnd()*.5),sp=60+rnd()*70;
  fxs.push({x,y,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,g:75,l:2.4+rnd()*1.4,max:3,c:[C.red,C.green,C.white,C.gold,C.pink][(rnd()*5)|0],ch:2+((rnd()*3)|0),sz:1.5,front:!!front})}
function snapshot(title){
  const o=document.createElement('canvas');o.width=cv.width;o.height=cv.height;const x=o.getContext('2d');
  x.fillStyle='#02060a';x.fillRect(0,0,o.width,o.height);x.drawImage(cv,0,0);
  x.fillStyle='#fff';x.font=`600 ${o.width*.055}px Fredoka,Arial,sans-serif`;x.textAlign='center';x.shadowColor='#ff4fa3';x.shadowBlur=o.width*.04;x.fillText(title,o.width/2,o.height-o.width*.18);
  return o.toDataURL('image/png')}
function finish(kind){
  for(let i=0;i<(LOW?90:150);i++)confettiPiece(i%2?3:97,H-4,true);
  let title,file,cap='Merry Christmas 2026';
  if(kind==='snowman'){title=SM.name?`Meet ${SM.name}!`:'Your snowman is ready!';file='my-snowman.png'}else{title='Your tree is ready!';file='my-christmas-tree.png'}
  try{const d=snapshot(cap);$('#dImg').src=d;$('#dSave').href=d;$('#dSave').download=file;$('#dImg').hidden=false;$('#dSave').hidden=false;$('#dNote').textContent='Press and hold the picture to save it, or tap Save picture.'}
  catch(e){$('#dImg').hidden=true;$('#dSave').hidden=true;$('#dNote').textContent='Take a screenshot to keep it.'}
  $('#dTitle').textContent=title;setTimeout(()=>{$('#dlg').hidden=false},650)}
$('#smFinish').onclick=()=>{if(!has('body')||!has('head')){toast('Build your snowman first');return}finish('snowman')};
$('#trFinish').onclick=()=>{if(!TR.decos.length){toast('Add a few decorations first');return}finish('tree')};
$('#dKeep').onclick=()=>{$('#dlg').hidden=true};

/* --- intro: sleigh, then neon pink characters become "Merry Christmas" --- */
SC.intro={groups:[],built:true};
async function intro(){
  busy=true;cur=SC.intro;curName='intro';$('#pIntro').classList.add('on');
  const sl=sleighGroup();cur.groups=[sl];let skipped=false;
  const P=[[W+30,-18],[W*.98,H*.34],[W*.28,H*.1],[-50,H+14]],pr={t:0};
  const run=anim(pr,'t',1,5200,{ease:lin});
  const tk=(dt)=>{if(skipped||pr.t>=1){return true}
    const [x,y]=bez(pr.t,P),[x2,y2]=bez(Math.min(1,pr.t+.01),P);sl.gx=x;sl.gy=y;sl.rot=Math.atan2(y2-y,x2-x)-Math.PI;
    for(let i=0;i<4;i++){const ox=(.1+rnd()*.9)*40*sl.scl,oy=(rnd()-.5)*8;spark(x+(ox*Math.cos(sl.rot)-oy*Math.sin(sl.rot)),y+(ox*Math.sin(sl.rot)+oy*Math.cos(sl.rot)),{vx:(rnd()-.5)*4,vy:2+rnd()*6,l:.9+rnd()*.9,sz:.8+rnd()*.7,c:rnd()<.55?C.gold:C.white})}
    return false};
  ticks.push(tk);$('#skip').onclick=()=>{skipped=true;pr.t=1};
  await Promise.race([run,new Promise(r=>{const w=setInterval(()=>{if(skipped){clearInterval(w);r()}},60)})]);
  $('#skip').hidden=true;sl.vis=false;await sleep(skipped?200:1300);
  anim(stars,'alpha',0,1600);
  await Promise.race([document.fonts.load('700 100px Fredoka'),sleep(1500)]);
  const a=textPts('Merry',70,C.pink,FONT,.12,.72),b=textPts('Christmas',90,C.pink,FONT,.12,.72);
  const mc=new G([...mv(a,0,-19),...mv(b,0,12)],{push:1.25,rip:1,scatter:80,gain:1.25});mc.gx=50;mc.gy=H/2-8;cur.groups=[mc];
  const R={x:50,y:80,t:T};
  await anim(mc,'form',1,6500,{ease:lin});
  anim(mc,'wave',RM?0:.9,1500);$('#enter').hidden=false;
  if(/Instagram|FBAN|FBAV|Snapchat|Messenger|Line\//i.test(navigator.userAgent))$('#inapp').hidden=false;
  await new Promise(r=>{$('#enter').onclick=r});
  $('#enter').hidden=true;$('#inapp').hidden=true;$('#pIntro').classList.remove('on');
  await anim(mc,'form',0,1100);busy=false;anim(stars,'alpha',.55,1200);cur=null;go('forest')}

/* ---------- input ---------- */
const toU=e=>[(e.clientX-SX)/K,(e.clientY-SY)/K];
addEventListener('pointermove',e=>{const [x,y]=toU(e);ptr.vx=clamp((x-ptr.x)*.7+ptr.vx*.3,-7,7);ptr.vy=clamp((y-ptr.y)*.7+ptr.vy*.3,-7,7);if(ptr.x<-50){ptr.vx=0;ptr.vy=0}
  ptr.x=x;ptr.y=y;ptr.on=true;ptr.t=performance.now();par.tx=clamp((x-50)/50,-1,1)*1.8;par.ty=clamp((y-89)/89,-1,1)*1.8;if(drag)drag.move(x,y)});
addEventListener('pointerdown',e=>{const [x,y]=toU(e);ptr.down=true;ptr.x=x;ptr.y=y;ptr.on=true;ptr.t=performance.now();ripples.push({x,y,t:T});if(ripples.length>4)ripples.shift();
  if(curName==='tree'&&!drag&&!busy&&!e.target.closest('button,.chip,input,textarea')){
    for(let i=TR.decos.length-1;i>=0;i--){const g=TR.decos[i];if(Math.hypot(g.gx-x,g.gy-y)<7){
      TR.decos.splice(i,1);const gs=SC.tree.groups;gs.splice(gs.indexOf(g),1);extra=[g];
      drag={g,k:g.k,mode:'move',move(px,py){g.gx=px;g.gy=py},end(px,py){extra=[];drag=null;if(inTree(px,py+2)){g.form=1;TR.decos.push(g);gs.push(g)}else toast('Removed')}};drag.move(x,y);break}}}});
const up=e=>{ptr.down=false;ptr.t=performance.now();if(drag){const [x,y]=toU(e);const d=drag;d.end(x,y)}};
addEventListener('pointerup',up);addEventListener('pointercancel',up);
addEventListener('deviceorientation',e=>{if(e.gamma!=null){par.tx=clamp(e.gamma/25,-1,1)*1.8;par.ty=clamp((e.beta-50)/25,-1,1)*1.8}});
addEventListener('keydown',e=>{if(!NAV.includes(curName)||e.target.closest('input,textarea'))return;if(e.key==='ArrowRight')nav(1);if(e.key==='ArrowLeft')nav(-1)});
$('#next').onclick=()=>{if(!busy)nav(1)};$('#prev').onclick=()=>{if(!busy)nav(-1)};
addEventListener('resize',layout);

/* ---------- main loop ---------- */
let last=performance.now(),frameN=0;
function frame(now){
  const dt=Math.min(.05,(now-last)/1000);last=now;T+=dt;tickTw(now);
  for(let i=ticks.length-1;i>=0;i--)if(ticks[i](dt)===true)ticks.splice(i,1);
  ptr.vx*=.85;ptr.vy*=.85;if(!ptr.down&&now-ptr.t>160)ptr.on=false;
  par.x+=(par.tx-par.x)*.06;par.y+=(par.ty-par.y)*.06;
  updFX(dt);
  cx.setTransform(DPR,0,0,DPR,0,0);cx.clearRect(0,0,SW,SH);cx.globalCompositeOperation='lighter';
  for(const g of glowList){const gr=cx.createRadialGradient(g.x*K,g.y*K,0,g.x*K,g.y*K,g.r*K);gr.addColorStop(0,g.c);gr.addColorStop(1,'rgba(0,0,0,0)');cx.globalAlpha=1;cx.fillStyle=gr;cx.fillRect(0,0,SW,SH)}
  drawG(stars,cx);if(cur)for(const g of cur.groups)drawG(g,cx);
  for(const g of extra)if(!g.front)drawG(g,cx);
  drawFX(cx,false);
  cx2.setTransform(DPR,0,0,DPR,0,0);cx2.clearRect(0,0,SW,SH);cx2.globalCompositeOperation='lighter';
  if(revealGlow){const g=revealGlow,gr=cx2.createRadialGradient(g.x*K,g.y*K,0,g.x*K,g.y*K,g.r*K);gr.addColorStop(0,`rgba(255,244,200,${g.a})`);gr.addColorStop(.45,`rgba(255,212,90,${g.a*.5})`);gr.addColorStop(1,'rgba(255,212,90,0)');cx2.save();cx2.translate(g.x*K,g.y*K);cx2.scale(g.sx||1,1);cx2.translate(-g.x*K,-g.y*K);cx2.fillStyle=gr;cx2.fillRect(-SW*3,0,SW*8,SH);cx2.restore()}
  for(const g of extra)if(g.front)drawG(g,cx2);
  drawFX(cx2,true);
  if((SX>6||SY>6)&&(++frameN&1)){bx.globalAlpha=1;bx.drawImage(cv,0,0,bgc.width,bgc.height)}
  requestAnimationFrame(frame)}

/* ---------- start ---------- */
layout();requestAnimationFrame(frame);
const wanted=new URLSearchParams(location.search).get('gift');
if(wanted&&GIFTS.some(g=>g.k===wanted)){rGift=wanted;busy=false;cur=null;
  $('#skip').hidden=true;go('receive').then(()=>{});}
else intro();
