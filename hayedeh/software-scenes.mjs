import {attachOrbit,resetOrbit} from './orbit-controls.mjs?v=5';
/* A dependency-free, CPU-rendered perspective 3D fallback.
   Every face and textured plane is projected from actual XYZ coordinates.
   Works even in browsers that disable WebGL. */
const $=s=>document.querySelector(s);
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const lerp=(a,b,t)=>a+(b-a)*t;
const sub=(a,b)=>a.map((v,i)=>v-b[i]), add=(a,b)=>a.map((v,i)=>v+b[i]), mul=(a,s)=>a.map(v=>v*s);
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0), cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=a=>mul(a,1/(Math.hypot(...a)||1));
const dist=(a,b)=>Math.hypot(...sub(a,b));
const TAU=Math.PI*2;
const isPlaying=()=>document.body.classList.contains('playing');
const images={};
function image(name){if(!images[name]){const i=new Image();i.src='./assets/'+name;images[name]=i}return images[name]}
const artist=image('hayedeh-stage-cutout.webp'),portrait=image('portrait.webp'),alternate=image('portrait-alt.webp'),stagePhoto=image('stage.webp');
function path(ctx,vertices){ctx.beginPath();ctx.moveTo(vertices[0].x,vertices[0].y);for(let i=1;i<vertices.length;i++)ctx.lineTo(vertices[i].x,vertices[i].y);ctx.closePath()}
function triangle(ctx,img,s,d){
 const [a,b,c]=s,[p,q,r]=d;
 const det=a.x*(b.y-c.y)+b.x*(c.y-a.y)+c.x*(a.y-b.y);
 if(Math.abs(det)<.01)return;
 const mat=(f,g,h)=>[(f*(b.y-c.y)+g*(c.y-a.y)+h*(a.y-b.y))/det,(f*(c.x-b.x)+g*(a.x-c.x)+h*(b.x-a.x))/det,(f*(b.x*c.y-c.x*b.y)+g*(c.x*a.y-a.x*c.y)+h*(a.x*b.y-b.x*a.y))/det];
 const X=mat(p.x,q.x,r.x),Y=mat(p.y,q.y,r.y);
 ctx.save();path(ctx,[p,q,r]);ctx.clip();ctx.transform(X[0],Y[0],X[1],Y[1],X[2],Y[2]);ctx.drawImage(img,0,0);ctx.restore()
}
class Projector{
 constructor(canvas){this.canvas=canvas;this.ctx=canvas.getContext('2d',{alpha:false});this.commands=[];this.w=1;this.h=1;this.dpr=1;this.resize()}
 resize(){const b=this.canvas.parentElement.getBoundingClientRect();this.w=Math.max(2,b.width);this.h=Math.max(2,b.height);this.dpr=Math.min(devicePixelRatio||1,1.5);this.canvas.width=Math.round(this.w*this.dpr);this.canvas.height=Math.round(this.h*this.dpr);this.ctx.setTransform(this.dpr,0,0,this.dpr,0,0)}
 begin(pos,target,fov,colors=['#21100e','#090605']){
  this.pos=pos;this.forward=norm(sub(target,pos));this.right=norm(cross(this.forward,[0,1,0]));this.up=norm(cross(this.right,this.forward));this.f=this.h/(2*Math.tan(fov*Math.PI/360));this.commands=[];
  const ctx=this.ctx;ctx.setTransform(this.dpr,0,0,this.dpr,0,0);ctx.clearRect(0,0,this.w,this.h);
  const bg=ctx.createRadialGradient(this.w*.46,this.h*.28,0,this.w*.48,this.h*.52,this.w*.75);bg.addColorStop(0,colors[0]);bg.addColorStop(1,colors[1]);ctx.fillStyle=bg;ctx.fillRect(0,0,this.w,this.h)
 }
 project(p){const v=sub(p,this.pos),z=dot(v,this.forward);if(z<.13)return null;return{x:this.w*.5+dot(v,this.right)*this.f/z,y:this.h*.5-dot(v,this.up)*this.f/z,z}}
 order(points){return points.reduce((s,p)=>s+p.z,0)/points.length}
 add(points,draw,bias=0){const pp=points.map(p=>this.project(p));if(pp.some(p=>!p))return;this.commands.push({z:this.order(pp)+bias,draw:()=>draw(pp)})}
 poly(points,fill,stroke=null,width=1,bias=0){this.add(points,pp=>{const c=this.ctx;path(c,pp);if(fill){c.fillStyle=fill;c.fill()}if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke()}},bias)}
 line(points,color,worldWidth=.018,bias=0){this.add(points,pp=>{const c=this.ctx;c.beginPath();c.moveTo(pp[0].x,pp[0].y);for(const p of pp.slice(1))c.lineTo(p.x,p.y);c.strokeStyle=color;c.lineWidth=Math.max(.6,this.f*worldWidth/this.order(pp));c.lineCap='round';c.lineJoin='round';c.stroke()},bias)}
 dot(p,r,color,glow=0,bias=0){this.add([p],pp=>{const q=pp[0],c=this.ctx,rr=this.f*r/q.z;if(glow){const g=c.createRadialGradient(q.x,q.y,0,q.x,q.y,rr*glow);g.addColorStop(0,color);g.addColorStop(.24,'rgba(239,177,96,.23)');g.addColorStop(1,'rgba(239,177,96,0)');c.fillStyle=g;c.fillRect(q.x-rr*glow,q.y-rr*glow,2*rr*glow,2*rr*glow)}c.beginPath();c.arc(q.x,q.y,Math.max(.4,rr),0,TAU);c.fillStyle=color;c.fill()},bias)}
 image(img,points,bias=0,subdivision=3,opacity=1){
  const w=img.naturalWidth||img.width,h=img.naturalHeight||img.height;if(!w||!h||img instanceof HTMLImageElement&&!img.complete)return;
  this.add(points,()=>{const c=this.ctx;c.save();c.globalAlpha=opacity;const [tl,tr,br,bl]=points;
    function point(u,v){return add(add(mul(tl,(1-u)*(1-v)),mul(tr,u*(1-v))),add(mul(br,u*v),mul(bl,(1-u)*v)))}
    for(let i=0;i<subdivision;i++)for(let j=0;j<subdivision;j++){
      const u=i/subdivision,v=j/subdivision,U=(i+1)/subdivision,V=(j+1)/subdivision;
      const p=[point(u,v),point(U,v),point(U,V),point(u,V)].map(p=>this.project(p));
      if(p.some(x=>!x))continue;
      const s=[{x:u*w,y:v*h},{x:U*w,y:v*h},{x:U*w,y:V*h},{x:u*w,y:V*h}];
      triangle(c,img,[s[0],s[1],s[2]],[p[0],p[1],p[2]]);triangle(c,img,[s[0],s[2],s[3]],[p[0],p[2],p[3]])
    }c.restore()
  },bias)
 }
 glow(p,r,color='255,184,100',opacity=.5,bias=0){this.add([p],pp=>{const q=pp[0],c=this.ctx,rr=this.f*r/q.z;const g=c.createRadialGradient(q.x,q.y,0,q.x,q.y,rr);g.addColorStop(0,'rgba('+color+','+opacity+')');g.addColorStop(.32,'rgba('+color+','+(opacity*.36)+')');g.addColorStop(1,'rgba('+color+',0)');c.fillStyle=g;c.fillRect(q.x-rr,q.y-rr,rr*2,rr*2)},bias)}
 finish(vignette=.35){this.commands.sort((a,b)=>b.z-a.z);for(const c of this.commands)c.draw();const ctx=this.ctx;if(vignette){const v=ctx.createRadialGradient(this.w*.48,this.h*.46,this.h*.17,this.w*.48,this.h*.46,Math.max(this.w,this.h)*.7);v.addColorStop(0,'rgba(0,0,0,0)');v.addColorStop(1,'rgba(0,0,0,'+vignette+')');ctx.fillStyle=v;ctx.fillRect(0,0,this.w,this.h)}}
}
const palettes={
 wood:['#2d1c15','#2a1710','#472d1d','#241109','#6a4328','#200e08'],
 black:['#191311','#1b1310','#26201d','#100c0b','#30231b','#110b09'],
 gold:['#8e5c27','#9b6b34','#d4aa6e','#794c20','#e4c28d','#6d4926'],
 dark:['#23130f','#281713','#432b20','#160d0a','#4e3020','#1b0e0a'],
 silver:['#77706e','#716c66','#ac9d80','#605851','#e3cda9','#493e34'],
 velvet:['#3b171f','#3d1923','#50242b','#291016','#602f39','#1e0e14'],
 seat:['#261217','#271217','#351820','#170a0c','#43232b','#15090b']
};
function box(r,x,y,z,w,h,d,pal='wood',rot=0,bias=0){
 const X=w/2,Y=h/2,Z=d/2,cs=Math.cos(rot),sn=Math.sin(rot);
 const p=[[-X,-Y,-Z],[X,-Y,-Z],[X,Y,-Z],[-X,Y,-Z],[-X,-Y,Z],[X,-Y,Z],[X,Y,Z],[-X,Y,Z]].map(([a,b,c])=>[x+a*cs+c*sn,y+b,z-a*sn+c*cs]);
 const color=palettes[pal]||palettes.wood;
 [[0,1,2,3],[4,7,6,5],[0,3,7,4],[1,5,6,2],[3,2,6,7],[0,4,5,1]].forEach((face,i)=>r.poly(face.map(j=>p[j]),color[i],null,1,bias));
}
function cylinder(r,x,y,z,radius,h,pal='black',n=40,bias=0){
 const c=palettes[pal]||palettes.black,top=[],bottom=[];
 for(let i=0;i<n;i++){const a=i*TAU/n;top.push([x+radius*Math.cos(a),y+h/2,z+radius*Math.sin(a)]);bottom.push([x+radius*Math.cos(a),y-h/2,z+radius*Math.sin(a)])}
 for(let i=0;i<n;i++){let j=(i+1)%n;r.poly([bottom[i],bottom[j],top[j],top[i]],c[i%3===0?2:1],null,1,bias)}
 r.poly(top,c[4],null,1,bias-.01)
}
function ring(r,x,y,z,rad,color,width=.02,bias=0,rotation=0){const p=[];for(let i=0;i<=64;i++){const a=i*TAU/64+rotation;p.push([x+rad*Math.cos(a),y,z+rad*Math.sin(a)])}r.line(p,color,width,bias)}
function framePoints(x,y,z,w,h,ang=0){const c=Math.cos(ang),s=Math.sin(ang);return [[-w/2,h/2],[w/2,h/2],[w/2,-h/2],[-w/2,-h/2]].map(([a,b])=>[x+a*c,y+b,z-a*s])}
function arch(r,w,h,z,color,width){const p=[[-w/2,.12,z],[-w/2,h*.75,z]];for(let i=0;i<=38;i++){const a=Math.PI-i*Math.PI/38;p.push([w/2*Math.cos(a),h*.75+h*.25*Math.sin(a),z])}p.push([w/2,.12,z]);r.line(p,color,width)}
function flatFrame(r,img,x,y,z,w,h,ang=0){
 box(r,x,y,z-.06,w+.18,h+.18,.15,'black',ang);
 const outer=framePoints(x,y,z+.03,w+.10,h+.10,ang),inner=framePoints(x,y,z+.075,w,h,ang);
 r.line([...outer,outer[0]],'#c5a06b',.065,-.02);
 r.line([...inner,inner[0]],'#6c4929',.026,-.03);
 r.image(img,framePoints(x,y,z+.11,w,h,ang),-.06,3);
 box(r,x,y-h/2-.16,z-.04,w+.38,.12,.58,'dark',ang);
}
const software=[];
function setup(canvas,render,ready){
 const r=new Projector(canvas),state={r,angle:0,pitch:0,zoom:1,pointer:0,current:0,visible:true,dirty:true,t:0,render};
 if(!r.ctx)return null;
 const ro=new ResizeObserver(()=>{r.resize();state.dirty=true});ro.observe(canvas.parentElement);
 const io=new IntersectionObserver(x=>{state.visible=x[0].isIntersecting;state.dirty=true},{rootMargin:'100px'});io.observe(canvas.parentElement);
 software.push(state);ready?.();r.resize();state.render(state,0,0);return state;
}
let stageScene=null;
function stageRender(state,t){
 const r=state.r,small=r.w<650,hero=$('#home'),immersive=hero.classList.contains('theater-mode');
 const k=reduced?1:state.dragging?.28:.14;state.current=lerp(state.current,state.angle,k);state.currentPitch=lerp(state.currentPitch||0,state.pitch,k);state.currentZoom=lerp(state.currentZoom||1,state.zoom,k);
 const a=state.current,eyeX=small||immersive?-.16:1.02,eyeY=1.76,eyeZ=10.05,aimX=small||immersive?-.76:2.05,yaw=Math.atan2(aimX-eyeX,eyeZ)+a,pitch=.073+state.currentPitch;
 r.begin([eyeX,eyeY,eyeZ],[eyeX+Math.sin(yaw)*Math.cos(pitch)*10,eyeY+Math.sin(pitch)*10,eyeZ-Math.cos(yaw)*Math.cos(pitch)*10],(small&&immersive?48:43)/state.currentZoom,['#27120d','#080605']);
 // Auditorium floor, side walls, and warm aisle lights.
 for(let z=2.5;z<10;z+=.85){const Z=Math.min(z+.85,9.98);r.poly([[-7,.0,z],[7,.0,z],[7,.0,Z],[-7,.0,Z]],'#241316');for(const sign of [-1,1])r.line([[sign*.65,.014,z],[sign*.65,.014,Math.min(z+.20,Z)]],'#b2874e',.02,-.05)}
 for(const sign of [-1,1]){
  const x=sign*7;
  for(let z=2.6;z<10;z+=1.8){const Z=Math.min(z+1.8,9.96);r.poly([[x,0,z],[x,0,Z],[x,6.25,Z],[x,6.25,z]],'#201313');r.line([[x,0,z],[x,6.25,z]],'#745031',.04)}
  for(let z=3;z<10;z+=2.25){const l=[sign*6.82,2.8,z];r.glow(l,.52,'232,174,94',.32,-.06);r.dot(l,.055,'#b98c51',2,-.08)}
 }
 // Back wall, true corrugated velvet curtain, plus side wings.
 r.poly([[-7,.05,-2.8],[7,.05,-2.8],[7,6.6,-2.8],[-7,6.6,-2.8]],'#2b0d12');
 const n=96;
 for(let i=0;i<n;i++){const u=i/n,U=(i+1)/n,x=-5.4+u*10.8,X=-5.4+U*10.8,z=-2.6+Math.sin(u*TAU*25)*.14,Z=-2.6+Math.sin(U*TAU*25)*.14;const k=(Math.sin(u*TAU*25+1.1)+1)/2;const red=Math.floor(38+k*36),g=Math.floor(10+k*8),b=Math.floor(14+k*11);r.poly([[x,0,z],[X,0,Z],[X,6.25,Z],[x,6.25,z]],'rgb('+red+','+g+','+b+')')}
 // Dark side walls and ornate structural columns.
 for(const sign of [-1,1]){
  const x=sign*5.35;r.poly([[x,0,-2.55],[x,0,3.0],[x,6.3,3.0],[x,6.3,-2.55]],'#1b0b09');
  for(let i=0;i<36;i++){const u=i/36,U=(i+1)/36,X=sign*(3.25+u*2.35),XX=sign*(3.25+U*2.35),z=-.05+Math.sin(u*TAU*10)*.20,Z=-.05+Math.sin(U*TAU*10)*.20;const k=(Math.sin(u*TAU*10+1.1)+1)/2;const y=.15+.12*Math.sin(u*Math.PI);r.poly([[X,y,z],[XX,y,Z],[XX,6.05,Z],[X,6.05,z]],'rgb('+Math.floor(56+k*40)+','+Math.floor(12+k*12)+','+Math.floor(19+k*15)+')')}
  box(r,sign*4.19,2.87,.91,.26,5.72,.45,'black');box(r,sign*4.025,2.87,1.14,.045,5.54,.035,'gold');box(r,sign*4.19,.13,1.02,.52,.25,.59,'gold');box(r,sign*4.19,5.6,1.02,.52,.23,.59,'gold');
  r.line([[sign*4.98,2.71,.19],[sign*4.55,2.49,.33],[sign*4.03,2.70,.20]],'#bb8d50',.046);r.line([[sign*4.55,2.49,.33],[sign*4.55,2.08,.35]],'#ad783e',.034);r.dot([sign*4.55,2.06,.35],.045,'#d7ad71')
 }
 arch(r,8.35,5.84,.85,'#2e1b14',.29);arch(r,8.07,5.70,.95,'#9b682f',.115);arch(r,7.77,5.56,1.0,'#e1b575',.036);arch(r,7.18,5.44,-1.62,'#845623',.042);
 // Stepped stage, floorboards in 3D, and brass trim.
 box(r,0,-.12,-.15,10.6,.24,6.1,'dark');box(r,0,.29,-.46,8.05,.72,4.35,'wood');box(r,0,.669,-.46,8.08,.04,4.38,'gold');box(r,0,.701,-.46,7.96,.028,4.25,'dark');
 for(let i=0;i<28;i++){const x=-3.85+i*.285;r.line([[x,.718,-2.52],[x,.718,1.67]],'rgba(8,4,3,.44)',.008,-.13)}
 for(let j=0;j<10;j++){const z=-2.3+j*.4;r.line([[-3.88,.719,z],[3.88,.719,z]],'rgba(132,81,39,.12)',.008,-.13)}
 for(let i=0;i<3;i++){box(r,0,.48-i*.15,1.84+i*.3,4.8+i*.55,.18,.55,'wood');box(r,0,.58-i*.15,1.84+i*.3,4.85+i*.55,.018,.56,'gold')}
 for(let i=0;i<17;i++)r.dot([-3.8+i*.475,.73,1.72],.024,'#f5cb92',3,-.08);
 // Stage light pools and moving cones; the beams follow 3D projected lamp coordinates.
 const lamps=[[-3.2,5.72,1.05],[1.55,5.9,-.6],[3.35,5.62,.92]],targets=[[-.78,.74,.1],[-.65,.74,.08],[2.0,.74,-.45]];
 lamps.forEach((l,i)=>{const b=targets[i];const phase=reduced?0:Math.sin(t*(isPlaying()?1.7:.6)+i*2);
  r.poly([l,[b[0]-1.15,b[1],b[2]],[b[0]+1.15,b[1],b[2]]],'rgba(229,161,78,'+(.055+.018*phase)+')',null,1,.04);
  r.glow(l,.52,'255,199,127',.65,-.04);r.dot(l,.075,'#fff0c4',2.4,-.08);r.glow(b,1.12,'227,144,72',.16+.04*phase,.10)
 });
 // Performer is an alpha textured plane, rest of the set is spatial geometry.
 const singer=-.76,bottom=.72,height=3.78,angle=0;
 const foot=[singer,bottom+.01,.06];
 r.glow([singer,bottom,.10],.78,'42,20,10',.65,.03);
 r.image(artist,framePoints(singer,bottom+height/2,.10,height*2/3,height,angle),-.18,3);
 // Physical microphone, stand, rounded grille and cable; it moves relative to the performer.
 const mx=-.08,mz=.78; cylinder(r,mx,.765,mz,.30,.075,'black',32,-.09);
 r.line([[mx,.79,mz],[mx,3.25,mz]],'#c9a477',.044,-.1);
 r.line([[mx,.79,mz],[mx,3.25,mz]],'#ead3a5',.014,-.13);
 cylinder(r,mx,3.31,mz,.088,.12,'gold',22,-.12);
 cylinder(r,mx,3.48,mz,.137,.29,'silver',24,-.15);
 r.dot([mx,3.63,mz],.137,'#c7af91',0,-.17);
 for(let i=0;i<8;i++){const yy=3.35+i*.035;ring(r,mx,yy,mz,.138,'#493a2e',.009,-.18)}
 r.line([[mx,.78,mz],[-.19,.735,mz+.3],[-.68,.735,mz+.58],[-1.42,.735,mz+.66]],'#17100d',.022,-.16)
 for(const x of [-2.7,2.7]){box(r,x,.88,1.14,.65,.31,.47,'black');box(r,x,1.045,1.14,.49,.028,.33,'dark')}
 // Individual velvet theatre chairs modelled as 3D objects, not a foreground image.
 const xs=[-5,-3.96,-2.92,-1.88,-.84,.84,1.88,2.92,3.96,5],rows=[3.35,5.02,6.69,8.35];
 for(let row=0;row<rows.length;row++)for(let j=0;j<xs.length;j++){
  const x=xs[j]+(row%2?.13:-.13),z=rows[row],rise=Math.max(0,row-1)*.055;
  // padded rounded back, visible seat and arms in perspective.
  box(r,x,.46+rise,z-.12,.82,.16,.68,'velvet');
  box(r,x,.84+rise,z+.29,.87,.94,.18,'seat');
  const top=.91+rise;
  const profile=[[x-.42,top-.43,z+.40],[x+.42,top-.43,z+.40],[x+.42,top+.25,z+.40],[x+.32,top+.42,z+.40],[x-.32,top+.42,z+.40],[x-.42,top+.25,z+.40]];
  r.poly(profile,'#54242d','#241017',1,-.04);
  const inset=profile.map(([X,Y,Z])=>[x+(X-x)*.87,top+(Y-top)*.88,Z+.003]);r.poly(inset,'#391721','#74404a',.6,-.06);
  for(const sign of [-1,1]){box(r,x+sign*.46,.31+rise,z-.04,.09,.52,.49,'black');box(r,x+sign*.46,.67+rise,z-.03,.13,.10,.62,'seat')}
  if((row===0&&[1,5,8].includes(j))||(row===1&&[2,7].includes(j))||(row===2&&[0,8].includes(j))){
   r.poly([[x-.35,1.12+rise,z+.05],[x+.35,1.12+rise,z+.05],[x+.27,1.40+rise,z+.05],[x+.12,1.46+rise,z+.05],[x-.12,1.46+rise,z+.05],[x-.27,1.40+rise,z+.05]],'#1b1113',null,1,-.09);
   r.dot([x,1.65+rise,z+.04],.225,'#1b1111',0,-.09);
  }
 }
 // Fine suspended particles have independent depths and visible parallax.
 if(!state.particles){state.particles=Array.from({length:75},(_,i)=>[(Math.random()-.5)*8,Math.random()*5+.8,(Math.random()-.5)*4.6,i])}
 for(const [x,y,z,i] of state.particles){const px=reduced?x:x+Math.sin(t*.33+i)*.12,py=reduced?y:y+Math.sin(t*.25+i*.61)*.10;r.dot([px,py,z],.007,'rgba(225,178,112,.48)')}
 r.finish(.32)
}
export function initSoftwareStage(){
 if(stageScene)return stageScene;
 // WebGL context creation can reserve its canvas, so replace that canvas with a fresh CPU surface.
 const old=$('#stage3dCanvas');const newCanvas=old.cloneNode(false);old.replaceWith(newCanvas);
 const hero=$('#home');stageScene=setup(newCanvas,stageRender,()=>hero.classList.add('webgl-active','software-3d'));
 const state=stageScene;if(!state)return null;
 attachOrbit($('#stage3dDrag'),state,{min:-.62,max:.62,sensitivity:.0048,minPitch:-.24,maxPitch:.33,minZoom:.80,maxZoom:1.55});
 $('#stageReset').addEventListener('click',()=>resetOrbit(state));
 return state
}
function galleryRender(state,t){
 const r=state.r,small=r.w<650;state.current=lerp(state.current,state.angle,reduced?1:.19);state.currentPitch=lerp(state.currentPitch||0,state.pitch,reduced?1:.19);state.currentZoom=lerp(state.currentZoom||1,state.zoom,reduced?1:.19);const a=state.current,cx=Math.sin(a)*5.5;
 const d=(small?6.6:8.6)/state.currentZoom,elev=.085+state.currentPitch;
 r.begin([cx+Math.sin(a)*1.5,2.04+Math.sin(elev)*d,Math.cos(elev)*d-Math.abs(a)*.5],[cx*.88,2.04,-.35],small?45:43,['#2d1714','#0a0707']);
 box(r,0,-.13,0,17,.22,12,'dark');r.poly([[-9,0,-3.3],[9,0,-3.3],[9,5.5,-3.3],[-9,5.5,-3.3]],'#27141a');
 for(let i=-5;i<=5;i++){r.line([[i*1.65,0,-3.15],[i*1.65,5.45,-3.15]],'#684526',.03);r.line([[i*1.65,.01,-3.1],[i*1.65,.01,5.8]],'rgba(125,81,51,.18)',.014)}
 for(let j=0;j<12;j++)r.line([[-8,.015,-3+j*.75],[8,.015,-3+j*.75]],'rgba(125,81,51,.18)',.01);
 arch(r,12.5,5.08,-2.82,'#a27948',.045);
 const specs=[{img:portrait,x:-3.35,y:2.08,w:2.42,h:3.18,a:.29},{img:stagePhoto,x:0,y:2.08,w:3.5,h:2.38,a:0},{img:alternate,x:3.35,y:2.08,w:2.42,h:3.18,a:-.29}];
 specs.forEach((s,i)=>{const z=-.6+(state.selected===i?.18:0);flatFrame(r,s.img,s.x,s.y,z,s.w,s.h,s.a);r.glow([s.x,3.98,z+.6],.52,'245,190,115',.34,-.6);r.dot([s.x,4.04,z+.56],.044,'#f2cd96',3,-.6)});
 r.finish(.38)
}
export function initSoftwareGallery(){
 const old=$('#galleryCanvas');const c=old.cloneNode(false);old.replaceWith(c);
 const state=setup(c,galleryRender,()=>$('#galleryViewport').classList.add('ready','software-3d'));if(!state)return;
 state.selected=1;const labels=['پرترهٔ سیاه‌وسفید','هایده روی صحنه','پرترهٔ رنگی'];function select(n){state.selected=(n+3)%3;state.angle=[-.56,0,.56][state.selected];$('#galleryCaption').textContent=labels[state.selected]}
 $('#galleryPrev').addEventListener('click',()=>select(state.selected-1));
 $('#galleryNext').addEventListener('click',()=>select(state.selected+1));
 attachOrbit(c,state,{min:-1.04,max:1.04,sensitivity:.009,minPitch:-.19,maxPitch:.37,click:e=>{const b=c.getBoundingClientRect(),x=(e.clientX-b.left)/b.width;select(x<.33?0:x>.66?2:1)}});
 return state
}
function vinylSheet(){
 const c=document.createElement('canvas');c.width=c.height=600;const ctx=c.getContext('2d'),C=300;function update(){
 ctx.clearRect(0,0,600,600);ctx.save();ctx.beginPath();ctx.arc(C,C,296,0,TAU);ctx.clip();ctx.fillStyle='#0c0b0b';ctx.fillRect(0,0,600,600);
 for(let r=99;r<295;r+=2.3){ctx.beginPath();ctx.arc(C,C,r,0,TAU);ctx.strokeStyle=Math.floor(r)%9===0?'#423936':'#242120';ctx.lineWidth=.85;ctx.stroke()}
 const g=ctx.createConicGradient(.35,C,C);g.addColorStop(0,'rgba(240,184,119,.3)');g.addColorStop(.16,'transparent');g.addColorStop(.4,'rgba(255,230,173,.20)');g.addColorStop(.52,'transparent');g.addColorStop(.82,'rgba(204,157,98,.12)');g.addColorStop(1,'rgba(240,184,119,.3)');ctx.fillStyle=g;ctx.fillRect(0,0,600,600);
 ctx.save();ctx.beginPath();ctx.arc(C,C,99,0,TAU);ctx.clip();ctx.fillStyle='#694022';ctx.fillRect(0,0,600,600);if(alternate.complete&&alternate.naturalWidth){const a=Math.min(alternate.naturalWidth,alternate.naturalHeight);ctx.drawImage(alternate,(alternate.naturalWidth-a)/2,(alternate.naturalHeight-a)/2,a,a,200,200,200,200)}ctx.fillStyle='rgba(12,7,6,.35)';ctx.fillRect(200,200,200,200);ctx.textAlign='center';ctx.font='bold 27px Vazirmatn';ctx.fillStyle='#f0ce99';ctx.fillText('هایده',300,365);ctx.restore();
 ctx.strokeStyle='#c29b64';ctx.lineWidth=4;ctx.beginPath();ctx.arc(C,C,99,0,TAU);ctx.stroke();ctx.restore()
 }update();if(!alternate.complete)alternate.addEventListener('load',update,{once:true});return c
}
let vinylCanvas=null;
function recordRender(state,t,dt){
 const r=state.r,small=r.w<460;
 state.current=lerp(state.current,state.angle,reduced?1:.19);state.currentPitch=lerp(state.currentPitch||0,state.pitch,reduced?1:.19);state.currentZoom=lerp(state.currentZoom||1,state.zoom,reduced?1:.19);
 const a=state.current+.19,d=8.6/state.currentZoom,elev=.50+state.currentPitch;
 r.begin([Math.sin(a)*Math.cos(elev)*d,.64+Math.sin(elev)*d,Math.cos(a)*Math.cos(elev)*d],[-.1,.64,0],small?42:40,['#291710','#0f0a08']);
 // A three-dimensional plinth, layered metal platter, controls and four feet.
 for(const x of [-1.97,1.97])for(const z of [-1.29,1.29])cylinder(r,x,.11,z,.20,.18,'black',18);
 box(r,0,.29,0,5.05,.36,3.48,'wood');box(r,0,.485,0,5.02,.04,3.44,'gold');box(r,0,.525,0,4.99,.05,3.41,'black');
 for(let i=0;i<22;i++){let x=-2.4+i*.22;r.line([[x,.15,1.745],[x,.46,1.745]],'rgba(108,62,32,.16)',.01)}
 const vx=-.61,vz=-.06;
 cylinder(r,vx,.612,vz,1.47,.10,'silver',64);cylinder(r,vx,.688,vz,1.42,.06,'black',64);
 // Texture is projected onto a horizontal quad in 3D; its grooves rotate around the spindle.
 if(!vinylCanvas)vinylCanvas=vinylSheet();
 if(isPlaying()&&!reduced)state.rotation=(state.rotation||0)+dt*1.22;
 const theta=state.rotation||0,cs=Math.cos(theta),sn=Math.sin(theta),radius=1.4;
 const q=[[-radius,-radius],[radius,-radius],[radius,radius],[-radius,radius]].map(([x,z])=>[vx+x*cs-z*sn,.729,vz+x*sn+z*cs]);
 r.image(vinylCanvas,q,-.20,4);
 cylinder(r,vx,.776,vz,.032,.10,'silver',20,-.26);
 // Tone arm moves in a real horizontal plane.
 const armX=1.64,armZ=-1.17;cylinder(r,armX,.61,armZ,.26,.13,'black',28);cylinder(r,armX,.75,armZ,.14,.20,'silver',24);
 state.arm=lerp(state.arm||.12,isPlaying()?-.56:.12,.065);const A=state.arm,arm=(x,z,y)=>[armX+x*Math.cos(A)+z*Math.sin(A),y,armZ-x*Math.sin(A)+z*Math.cos(A)];
 const pts=[arm(0,0,.87),arm(-.18,.44,.91),arm(-.34,1.20,.91),arm(-.52,1.78,.87)];
 r.line(pts,'#b3a995',.075,-.12);r.line(pts,'#f0d4a9',.024,-.14);const end=arm(-.54,1.79,.81);box(r,end[0],end[1],end[2],.22,.11,.31,'black',A,-.2);const stylus=arm(-.54,1.84,.74);box(r,stylus[0],stylus[1],stylus[2],.07,.05,.14,'gold',A,-.22);
 cylinder(r,1.79,.60,1.21,.14,.055,'gold',24);for(let i=0;i<2;i++)cylinder(r,2.12-i*.2,.58,1.22,.072,.026,'silver',20);box(r,1.51,.35,1.755,.61,.12,.018,'gold');
 flatFrame(r,portrait,-1.96,1.16,-1.77,1.62,1.62,.17);
 r.finish(.28)
}
export function initSoftwareRecord(){
 const old=$('#turntableCanvas'),c=old.cloneNode(false);old.replaceWith(c);
 const state=setup(c,recordRender,()=>$('#recordScene').classList.add('webgl-ready','software-3d'));if(!state)return;
 attachOrbit(c,state,{min:-2.70,max:2.70,sensitivity:.010,minPitch:-.36,maxPitch:.66,click:()=>$('#recordPlay').click()});return state
}
let last=performance.now(),running=false;
function animate(now){if(now-last<25){requestAnimationFrame(animate);return}const dt=clamp((now-last)/1000,0,.08),t=now/1000;last=now;if(!document.hidden){for(const s of software){if(s.visible||s.dirty){try{s.render(s,t,dt);s.dirty=false}catch(e){console.warn('CPU 3D scene:',e?.message)}}}}requestAnimationFrame(animate)}
export function startSoftwareAnimation(){if(!running){running=true;requestAnimationFrame(animate)}}
