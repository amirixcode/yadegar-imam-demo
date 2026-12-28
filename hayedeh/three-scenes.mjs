import * as THREE from './assets/three.module.min.js';
import {attachOrbit as orbitInput,resetOrbit} from './orbit-controls.mjs?v=5';

const $=(s,r=document)=>r.querySelector(s);
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp=THREE.MathUtils.clamp;
const lerp=THREE.MathUtils.lerp;
const TAU=Math.PI*2;
const textureLoader=new THREE.TextureLoader();
const GOLD=0xc39b5d;
const DARK_GOLD=0x8c6030;
const material=(color,metalness=0,roughness=.65,extra={})=>new THREE.MeshStandardMaterial({color,metalness,roughness,...extra});
const gold=material(GOLD,.65,.27), darkGold=material(DARK_GOLD,.45,.37), black=material(0x151110,.2,.65), warmBlack=material(0x2a1812,.12,.58);
const up=new THREE.Vector3(0,1,0);
const playing=()=>document.body.classList.contains('playing');
const activeScenes=[];
const stages=new Map();
let glAvailable=true;
function tex(url){const t=textureLoader.load(url);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t}
function mesh(g,m,p,x=0,y=0,z=0){const o=new THREE.Mesh(g,m);o.position.set(x,y,z);p.add(o);return o}
function box(p,w,h,d,m,x=0,y=0,z=0){return mesh(new THREE.BoxGeometry(w,h,d),m,p,x,y,z)}
function cylinder(p,r1,r2,h,m,x=0,y=0,z=0,n=48){return mesh(new THREE.CylinderGeometry(r1,r2,h,n),m,p,x,y,z)}
function between(parent,a,b,r,m,segments=12){const A=new THREE.Vector3(...a),B=new THREE.Vector3(...b),v=B.clone().sub(A);const o=cylinder(parent,r,r,v.length(),m,0,0,0,segments);o.position.copy(A).add(B).multiplyScalar(.5);o.quaternion.setFromUnitVectors(up,v.normalize());return o}
function tube(p,points,r,m,segments=80){return mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(v=>new THREE.Vector3(...v))),segments,r,10,false),m,p)}
function glowTex(hex='255,192,103'){const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d');const g=x.createRadialGradient(64,64,2,64,64,64);g.addColorStop(0,'rgba('+hex+',.86)');g.addColorStop(.24,'rgba('+hex+',.48)');g.addColorStop(.58,'rgba('+hex+',.15)');g.addColorStop(1,'rgba('+hex+',0)');x.fillStyle=g;x.fillRect(0,0,128,128);return new THREE.CanvasTexture(c)}
const lampGlow=glowTex();
function glow(p,x,y,z,scale,opacity=.55){const s=new THREE.Sprite(new THREE.SpriteMaterial({map:lampGlow,color:0xffdca4,transparent:true,opacity,depthWrite:false,blending:THREE.AdditiveBlending}));s.position.set(x,y,z);s.scale.set(scale,scale,1);p.add(s);return s}
function groundGlow(p,x,z,sx,sz,opacity=.5,y=.05){const m=new THREE.MeshBasicMaterial({map:lampGlow,transparent:true,opacity,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide});const a=mesh(new THREE.PlaneGeometry(sx,sz),m,p,x,y,z);a.rotation.x=-Math.PI/2;return a}
function shadow(p,x,z,sx,sz,y=.06){const c=document.createElement('canvas');c.width=c.height=128;const ctx=c.getContext('2d'),g=ctx.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,'rgba(0,0,0,.7)');g.addColorStop(.5,'rgba(0,0,0,.3)');g.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=g;ctx.fillRect(0,0,128,128);const a=mesh(new THREE.PlaneGeometry(sx,sz),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(c),transparent:true,depthWrite:false}),p,x,y,z);a.rotation.x=-Math.PI/2;return a}
function woodTexture(){const c=document.createElement('canvas');c.width=512;c.height=512;const ctx=c.getContext('2d');let seed=18;const rnd=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);for(let i=0;i<16;i++){const x=i*32;const v=15+Math.floor(rnd()*16);ctx.fillStyle='rgb('+(v+20)+','+(v+7)+','+(v-2)+')';ctx.fillRect(x,0,32,512);ctx.fillStyle='rgba(0,0,0,.48)';ctx.fillRect(x,0,2,512);for(let a=0;a<30;a++){const xx=x+rnd()*32,yy=rnd()*512;ctx.strokeStyle='rgba(190,123,73,'+(rnd()*.085)+')';ctx.beginPath();ctx.moveTo(xx,yy);ctx.bezierCurveTo(xx-2,yy+40,xx+3,yy+140,xx,yy+210);ctx.stroke()}}const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(2,2);return t}
function curtainGeometry(width,height,folds=18,depth=.12,swag=false){
 const cols=folds*12,rows=30,vertices=[],uv=[],indices=[];
 for(let j=0;j<=rows;j++){const v=j/rows;for(let i=0;i<=cols;i++){const u=i/cols;let x=(u-.5)*width,y=v*height;
   const wave=Math.sin(u*TAU*folds+v*.45);let z=wave*depth*(.8+.2*Math.sin(v*Math.PI));
   if(swag){y+=(Math.cos(u*Math.PI)-.2)*.24*Math.sin(v*Math.PI);z+=Math.sin(u*Math.PI)*.17}
   vertices.push(x,y,z);uv.push(u,v);
 }}
 for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){const a=j*(cols+1)+i,b=a+1,c=a+cols+1,d=c+1;indices.push(a,b,d,a,d,c)}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();return g
}
function arch(parent,w,h,z,mat,radius=.065){
 const x=w/2,y=h;const pts=[];
 pts.push([-x,.05,z],[-x,y*.55,z],[-x,y*.78,z]);
 for(let i=0;i<=28;i++){const a=Math.PI-i*Math.PI/28;pts.push([x*Math.cos(a),y*.78+y*.22*Math.sin(a),z])}
 pts.push([x,y*.55,z],[x,.05,z]);return tube(parent,pts,radius,mat,116)
}
function rendererFor(canvas,background=0x0b0807){
 const r=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
 r.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5));r.outputColorSpace=THREE.SRGBColorSpace;r.toneMapping=THREE.ACESFilmicToneMapping;r.toneMappingExposure=1.15;
 r.setClearColor(background,1);return r
}
function initScene(canvas,make,onReady){
 if(!canvas||!glAvailable)return null;
 try{
  const renderer=rendererFor(canvas),scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(42,1,.08,80);
  const surface=canvas.parentElement;
  const state={renderer,scene,camera,canvas,surface,visible:true,dirty:true,frame:null,render:()=>{}};
  const resize=()=>{const r=surface.getBoundingClientRect();const w=Math.max(2,r.width),h=Math.max(2,r.height);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();state.dirty=true;if(state.resize)state.resize(w,h)};
  const result=make(state)||{};Object.assign(state,result);resize();
  const ro=new ResizeObserver(resize);ro.observe(surface);
  const io=new IntersectionObserver(entries=>{state.visible=entries[0].isIntersecting;state.dirty=true},{rootMargin:'100px'});
  io.observe(surface);activeScenes.push(state);stages.set(canvas.id,state);
  // A render is required before replacing the functional 2D fallback.
  state.render(0,0);renderer.render(scene,camera);onReady?.(state);
  return state
 }catch(err){console.warn('3D preview unavailable:',err?.message);return null}
}
function makeBeam(group,source,target,radius=.9,color=0xffc68d,opacity=.10){
 const a=new THREE.Vector3(...source),b=new THREE.Vector3(...target),dir=a.clone().sub(b),h=dir.length();
 const mat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,uniforms:{color:{value:new THREE.Color(color)},opacity:{value:opacity}},vertexShader:'varying vec2 vUv; void main(){vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform vec3 color; uniform float opacity; varying vec2 vUv; void main(){float fade=pow(max(0.,1.-vUv.y),.6);float str=0.36+0.64*pow(abs(sin(vUv.x*6.283)),.6);gl_FragColor=vec4(color,opacity*fade*str);}'});
 const o=mesh(new THREE.ConeGeometry(radius,h,45,1,true),mat,group);o.position.copy(a).add(b).multiplyScalar(.5);o.quaternion.setFromUnitVectors(up,dir.normalize());return o
}
function makeStage(state){
 const {scene,camera,renderer}=state;
 scene.background=new THREE.Color(0x0b0706);scene.fog=new THREE.FogExp2(0x0b0706,.055);
 renderer.toneMappingExposure=1.28;
 const stage=new THREE.Group();scene.add(stage);
 const amb=new THREE.HemisphereLight(0xffdfb8,0x331019,1.55);scene.add(amb);
 const key=new THREE.DirectionalLight(0xffca8c,2.1);key.position.set(-4,7,5);scene.add(key);
 const rim=new THREE.DirectionalLight(0xff8a59,.7);rim.position.set(4,4,-3);scene.add(rim);
 const warm=new THREE.PointLight(0xffa653,34,10,1.8);warm.position.set(-2.5,2.5,2.1);scene.add(warm);
 const darkFloor=material(0x21120e,.09,.75,{map:woodTexture()});
 const floor=box(stage,10.5,.22,6.1,darkFloor,0,-.08,-.2);
 const podium=box(stage,8.05,.72,4.35,material(0x271510,.1,.6,{map:woodTexture()}),0,.28,-.45);
 box(stage,8.08,.06,4.38,darkGold,0,.66,-.45);
 box(stage,7.99,.04,4.29,darkFloor,0,.70,-.45);
 for(let i=0;i<3;i++){const w=4.8+i*.55,z=1.83+i*.3,y=.48-i*.15;box(stage,w,.18,.55,warmBlack,0,y,z);box(stage,w+.03,.025,.56,darkGold,0,y+.105,z)}
 // polished nose trim, fine parquet reveals and art-deco border lights.
 box(stage,8.1,.035,.04,gold,0,.58,1.76);
 for(let i=0;i<17;i++){const x=-3.8+i*.475;const led=cylinder(stage,.027,.027,.035,new THREE.MeshBasicMaterial({color:0xe6b46f}),x,.72,1.7,12);led.rotation.x=Math.PI/2}
 const curtainMat=material(0x541522,.02,.88,{side:THREE.DoubleSide});
 const sideMat=material(0x70222b,.02,.81,{side:THREE.DoubleSide});
 const back=mesh(curtainGeometry(10.4,6.15,27,.16),curtainMat,stage,0,.12,-2.62);
 for(const sign of [-1,1]){
  const side=mesh(curtainGeometry(2.4,6.1,9,.21,true),sideMat,stage,sign*4.38,.03,-.05);
  side.rotation.y=sign*-.09;
  const inner=mesh(curtainGeometry(1.05,6.05,5,.15),curtainMat,stage,sign*3.48,.05,-1.23);
  inner.rotation.y=sign*.31;
  // brass column and cap accentuate genuine perspective.
  box(stage,.2,5.75,.3,black,sign*4.02,2.93,1.05);
  box(stage,.055,5.6,.36,gold,sign*3.91,2.93,1.12);
  box(stage,.44,.17,.48,darkGold,sign*4.02,.16,1.08);
  box(stage,.42,.18,.48,darkGold,sign*4.02,5.69,1.08);
  // curtain ropes with tasseled spheres.
  tube(stage,[[sign*4.95,2.75,.17],[sign*4.51,2.55,.37],[sign*3.95,2.72,.24]],.035,gold,20);
  between(stage,[sign*4.5,2.55,.38],[sign*4.5,2.17,.40],.025,darkGold);
  mesh(new THREE.SphereGeometry(.055,16,12),gold,stage,sign*4.5,2.15,.42);
 }
 arch(stage,8.0,5.72,.88,darkGold,.115);
 arch(stage,7.68,5.55,.96,gold,.045);
 arch(stage,8.5,6.05,.53,black,.19);
 arch(stage,7.25,5.37,-1.65,darkGold,.032);
 // Backdrop circular medallion and subtle picture frames are physical meshes.
 const ring=mesh(new THREE.TorusGeometry(2.26,.025,10,96,Math.PI),darkGold,stage,0,2.3,-2.26);ring.rotation.z=0;
 const circular=mesh(new THREE.TorusGeometry(1.72,.018,8,90,Math.PI),gold,stage,0,2.1,-2.24);
 // Warm spotlights, volumetric cones and pools of light.
 const lights=[{a:[-3.1,5.55,1.0],b:[-.85,.73,.15],color:0xffc890},{a:[1.65,5.65,-.55],b:[-.75,.73,.15],color:0xffae6b},{a:[3.35,5.55,.95],b:[2.15,.73,-.6],color:0xc57959}];
 const beams=[],pools=[];
 for(const l of lights){
  const spot=new THREE.SpotLight(l.color,78,13,.44,.74,1.55);spot.position.set(...l.a);spot.target.position.set(...l.b);scene.add(spot,spot.target);
  const casing=cylinder(stage,.13,.19,.33,black,...l.a,20);const d=new THREE.Vector3(...l.b).sub(new THREE.Vector3(...l.a)).normalize();casing.quaternion.setFromUnitVectors(up,d);
  glow(stage,l.a[0],l.a[1]-.02,l.a[2],.54,.9);
  beams.push(makeBeam(stage,l.a,l.b,.92,l.color,.13));
  pools.push(groundGlow(stage,l.b[0],l.b[2],3.05,2.6,.32,.738))
 }
 // A cutout of the artist is intentionally a photo plane in the physical stage.
 // It is not a fabricated full 3D scan.
 const singer=new THREE.Group();singer.position.set(-.78,.74,.02);stage.add(singer);
 shadow(stage,-.78,.06,2.2,1.05,.742);
 const sheetMat=new THREE.MeshBasicMaterial({map:tex('./assets/hayedeh-stage-cutout.webp'),transparent:true,alphaTest:.02,depthWrite:true,side:THREE.DoubleSide,color:0xfff0db});
 const sheetHeight=3.75;const figure=mesh(new THREE.PlaneGeometry(sheetHeight*2/3,sheetHeight),sheetMat,singer,0,sheetHeight/2,0);
 // Vintage microphone made from actual cylinders, capsule and grille rings.
 const mic=new THREE.Group();mic.position.set(-.12,.745,.66);stage.add(mic);
 cylinder(mic,.31,.34,.075,black,0,.04,0,40);cylinder(mic,.035,.041,2.72,gold,0,1.42,0,20);
 const head=mesh(new THREE.CapsuleGeometry(.134,.26,6,16),material(0xb7a286,.68,.29),mic,0,2.95,0);
 for(let i=0;i<8;i++){const yy=2.78+i*.046;const grill=mesh(new THREE.TorusGeometry(.137,.011,7,36),black,mic,0,yy,0);grill.rotation.x=Math.PI/2}
 const stem=mesh(new THREE.SphereGeometry(.065,16,10),gold,mic,0,2.73,0);
 tube(mic,[[0,.11,0],[-.12,.012,.35],[-.6,.016,.65],[-1.2,.015,.71]],.018,black,30);
 // Small podium monitors and orchestra-like stage equipment.
 for(const side of [-1,1]){
  const m=box(stage,.64,.34,.44,black,side*2.7,.9,1.08);m.rotation.x=-.14;
  const grille=box(stage,.48,.025,.32,material(0x3e3027,.2,.8),side*2.7,1.08,1.08);
  cylinder(stage,.028,.028,.05,new THREE.MeshBasicMaterial({color:0xe0b476}),side*2.7,1.09,.92,12)
 }
 // The viewer is seated in a real auditorium, in front of rows of velvet seats.
 const hall=new THREE.Group();scene.add(hall);
 const carpet=material(0x241315,.03,.91),velvet=material(0x421821,.02,.94),velvetEdge=material(0x271018,.02,.86),seatMetal=material(0x201512,.35,.55);
 box(hall,15.4,.15,12.2,carpet,0,-.12,6.65);
 for(const sign of [-1,1]){
  box(hall,.18,6.3,13.2,material(0x1b1110,.04,.90),sign*7.0,3.05,6.0);
  for(let z=2.8;z<13;z+=2.25){
   box(hall,.10,5.75,.11,darkGold,sign*6.86,2.95,z);
   box(hall,.14,.55,.18,gold,sign*6.75,2.82,z);
   glow(hall,sign*6.62,2.88,z,.63,.24);
  }
  for(let z=3;z<10.5;z+=.85)box(hall,.03,.035,.15,new THREE.MeshBasicMaterial({color:0xb38749}),sign*.64,.02,z);
 }
 const chairXs=[-5.0,-3.96,-2.92,-1.88,-.84,.84,1.88,2.92,3.96,5.0];
 const chairRows=[3.35,5.02,6.69,8.35];
 const seatBack=new THREE.SphereGeometry(1,16,12),audienceSkin=material(0x18100f,.02,.84),audienceCloth=material(0x171113,.02,.94);
 for(let row=0;row<chairRows.length;row++)for(let j=0;j<chairXs.length;j++){
  const z=chairRows[row],x=chairXs[j]+(row%2?.13:-.13),risep=Math.max(0,row-1)*.055;
  const chair=new THREE.Group();chair.position.set(x,risep,z);hall.add(chair);
  const back=mesh(seatBack,velvetEdge,chair,0,.91,.31);back.scale.set(.46,.51,.115);
  const cushion=mesh(seatBack,velvet,chair,0,.96,.405);cushion.scale.set(.405,.41,.057);
  box(chair,.84,.13,.69,velvet,0,.48,-.10);
  for(const sign of [-1,1]){
   box(chair,.09,.52,.49,seatMetal,sign*.46,.31,-.02);
   box(chair,.13,.095,.64,velvetEdge,sign*.46,.67,-.03);
  }
  // anonymous spectators viewed only from behind; a few heads create depth.
  if((row===0&&[1,5,8].includes(j))||(row===1&&[2,7].includes(j))||(row===2&&[0,8].includes(j))){
   const shoulders=mesh(seatBack,audienceCloth,chair,0,1.18,.03);shoulders.scale.set(.40,.37,.22);
   const head=mesh(seatBack,audienceSkin,chair,0,1.65,.015);head.scale.set(.21,.26,.23);
  }
 }
 // Floating dust distributed in real depth.
 const pts=new Float32Array(200*3),orig=new Float32Array(pts.length);
 for(let i=0;i<200;i++){pts[i*3]=(Math.random()-.5)*9;pts[i*3+1]=Math.random()*5+.8;pts[i*3+2]=(Math.random()-.5)*5;orig.set(pts.slice(i*3,i*3+3),i*3)}
 const geom=new THREE.BufferGeometry();geom.setAttribute('position',new THREE.BufferAttribute(pts,3));
 const dust=new THREE.Points(geom,new THREE.PointsMaterial({color:0xe6b377,size:.019,transparent:true,opacity:.58,depthWrite:false,blending:THREE.AdditiveBlending}));scene.add(dust);
 const input={angle:0,pitch:0,zoom:1,pointerX:0};let currentAngle=0,currentPitch=0,currentZoom=1;
 const drag=$('#stage3dDrag'),hero=$('#home');
 orbitInput(drag,input,{min:-.62,max:.62,sensitivity:.0048,minPitch:-.24,maxPitch:.33,minZoom:.80,maxZoom:1.55});
 $('#stageReset').addEventListener('click',()=>resetOrbit(input));
 function render(t,dt){
  const small=state.surface.getBoundingClientRect().width<650,immersive=hero.classList.contains('theater-mode');
  currentAngle=lerp(currentAngle,input.angle,reduced?1:input.dragging?.28:.12);
  currentPitch=lerp(currentPitch,input.pitch,reduced?1:input.dragging?.28:.12);
  currentZoom=lerp(currentZoom,input.zoom,reduced?1:input.dragging?.28:.12);
  // Fixed seated eye position. Dragging turns the viewer's head, not the set.
  const eyeX=small||immersive?-.16:1.02,eyeY=1.76,eyeZ=10.05;
  const aimX=small||immersive?-.76:2.05,baseYaw=Math.atan2(aimX-eyeX,eyeZ);
  const yaw=baseYaw+currentAngle,pitch=.073+currentPitch;
  camera.fov=(small&&immersive?48:43)/currentZoom;camera.updateProjectionMatrix();
  camera.position.set(eyeX,eyeY,eyeZ);
  camera.lookAt(eyeX+Math.sin(yaw)*Math.cos(pitch)*10,eyeY+Math.sin(pitch)*10,eyeZ-Math.cos(yaw)*Math.cos(pitch)*10);
  singer.rotation.y=0;
  if(!reduced){for(let i=0;i<200;i++){pts[i*3]=orig[i*3]+Math.sin(t*.31+i*.63)*.11;pts[i*3+1]=orig[i*3+1]+Math.sin(t*.2+i*.46)*.16;pts[i*3+2]=orig[i*3+2]+Math.cos(t*.17+i)*.13}geom.attributes.position.needsUpdate=true}
  const music=playing()&&!reduced;
  beams.forEach((m,i)=>m.material.uniforms.opacity.value=.09+(music?.035:.018)*(.5+.5*Math.sin(t*(music?2.0:.5)+i*2.2)));
  pools.forEach((p,i)=>p.material.opacity=.29+(music?.14:.05)*(.5+.5*Math.sin(t*(music?1.7:.6)+i)));
 }
 render(0,0);
 return{render,input}
}
function createFrame(parent,url,width,height,x,y,z,yRot,caption){
 const frame=new THREE.Group();parent.add(frame);frame.position.set(x,y,z);frame.rotation.y=yRot;
 const backing=box(frame,width+.17,height+.17,.145,black,0,0,-.04);
 box(frame,width+.17,.07,.19,gold,0,height/2+.065,.005);box(frame,width+.17,.07,.19,gold,0,-height/2-.065,.005);
 box(frame,.07,height+.10,.19,gold,width/2+.065,0,.005);box(frame,.07,height+.10,.19,gold,-width/2-.065,0,.005);
 const picture=mesh(new THREE.PlaneGeometry(width,height),new THREE.MeshBasicMaterial({map:tex(url),color:0xf5dfcc}),frame,0,0,.073);
 picture.userData.caption=caption;
 // lower display platform with golden edge.
 box(frame,width+.38,.12,.55,warmBlack,0,-height/2-.19,-.12);
 box(frame,width+.38,.018,.57,darkGold,0,-height/2-.12,-.12);
 return {frame,picture}
}
function makeGallery(state){
 const {scene,camera,renderer}=state;scene.background=new THREE.Color(0x100b0b);scene.fog=new THREE.FogExp2(0x100b0b,.055);
 renderer.toneMappingExposure=1.15;
 scene.add(new THREE.HemisphereLight(0xffe6cb,0x321720,1.7));const d=new THREE.DirectionalLight(0xffc997,2);d.position.set(0,5,5);scene.add(d);
 const group=new THREE.Group();scene.add(group);
 box(group,18,.18,12,material(0x211613,.14,.8,{map:woodTexture()}),0,-.09,0);
 box(group,17,5.8,.18,material(0x210f13,.03,.87),0,2.9,-3.3);
 for(let i=-5;i<=5;i++){box(group,.04,5.7,.11,darkGold,i*1.65,2.85,-3.16)}
 arch(group,12.5,5.1,-2.8,darkGold,.035);
 const specs=[
  {url:'./assets/portrait.webp',w:2.48,h:3.26,x:-3.3,y:2.12,z:-.55,angle:.28,label:'پرترهٔ سیاه‌وسفید'},
  {url:'./assets/stage.webp',w:3.6,h:2.38,x:0,y:2.05,z:-.42,angle:0,label:'هایده روی صحنه'},
  {url:'./assets/portrait-alt.webp',w:2.48,h:3.26,x:3.3,y:2.12,z:-.55,angle:-.28,label:'پرترهٔ رنگی'}
 ];
 const frames=specs.map(s=>createFrame(group,s.url,s.w,s.h,s.x,s.y,s.z,s.angle,s.label));
 const glows=[];for(const s of specs){const spotlight=new THREE.SpotLight(0xffc991,45,8,.52,.7,1.8);spotlight.position.set(s.x,4.9,1.65);spotlight.target.position.set(s.x,1.5,-.2);scene.add(spotlight,spotlight.target);glows.push(groundGlow(group,s.x,.25,3,2,.26,.012))}
 state.angle=0;state.pointerX=0;
 let selected=1,view=0,pitch=0,zoom=1;
 const caption=$('#galleryCaption');
 function select(index){selected=(index+3)%3;state.angle=[-.52,0,.52][selected];caption.textContent=specs[selected].label}
 $('#galleryPrev').addEventListener('click',()=>select(selected-1));$('#galleryNext').addEventListener('click',()=>select(selected+1));
 const ray=new THREE.Raycaster(),ndc=new THREE.Vector2();
 orbitInput(state.canvas,state,{min:-1.04,max:1.04,sensitivity:.009,minPitch:-.19,maxPitch:.37,click:e=>{
  const b=state.canvas.getBoundingClientRect();ndc.set((e.clientX-b.left)/b.width*2-1,-((e.clientY-b.top)/b.height)*2+1);ray.setFromCamera(ndc,camera);
  const hit=ray.intersectObjects(frames.map(f=>f.picture));if(hit.length){const i=frames.findIndex(f=>f.picture===hit[0].object);if(i>=0)select(i)}
 }});
 function render(t){
  const small=state.surface.getBoundingClientRect().width<650;
  view=lerp(view,state.angle,reduced?1:.19);pitch=lerp(pitch,state.pitch,reduced?1:.19);zoom=lerp(zoom,state.zoom,reduced?1:.19);
  const centerX=Math.sin(view)*4.5,dist=(small?6.1:9.0)/zoom;
  camera.fov=small?48:42;camera.updateProjectionMatrix();camera.position.set(centerX+Math.sin(view)*2.1,2.04+Math.sin(.085+pitch)*dist,Math.cos(.085+pitch)*dist-Math.abs(view)*.85);
  camera.lookAt(centerX*.83,2.04,-.35);
  for(let i=0;i<frames.length;i++){const f=frames[i].frame;const emphasis=small?Math.exp(-Math.abs(i-selected)*.8):1;f.position.z=lerp(f.position.z,specs[i].z+(i===selected?.18:0),.055);glows[i].material.opacity=.23+(i===selected?.12:0)}
 }
 return{render}
}
function roundedBox(p,w,h,d,r,m,x,y,z){
 const s=new THREE.Shape(),a=w/2,b=d/2;
 s.moveTo(-a+r,-b);s.lineTo(a-r,-b);s.quadraticCurveTo(a,-b,a,-b+r);s.lineTo(a,b-r);s.quadraticCurveTo(a,b,a-r,b);s.lineTo(-a+r,b);s.quadraticCurveTo(-a,b,-a,b-r);s.lineTo(-a,-b+r);s.quadraticCurveTo(-a,-b,-a+r,-b);
 const g=new THREE.ExtrudeGeometry(s,{depth:h,bevelEnabled:true,bevelThickness:.045,bevelSize:.045,bevelSegments:3,steps:1,curveSegments:12});
 const o=mesh(g,m,p,x,y,z);o.rotation.x=-Math.PI/2;return o
}
function vinylTexture(){const c=document.createElement('canvas');c.width=c.height=1024;const ctx=c.getContext('2d');const C=512;
 ctx.fillStyle='#0a0909';ctx.fillRect(0,0,1024,1024);for(let r=174;r<510;r+=3){ctx.beginPath();ctx.arc(C,C,r,0,TAU);ctx.strokeStyle=r%7===0?'#45413d':'#242221';ctx.lineWidth=r%7===0?1.5:1;ctx.stroke()}const g=ctx.createLinearGradient(0,0,1024,1024);g.addColorStop(0,'rgba(255,218,162,.02)');g.addColorStop(.3,'rgba(236,193,128,.2)');g.addColorStop(.43,'rgba(0,0,0,0)');g.addColorStop(.7,'rgba(236,193,128,.13)');g.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=g;ctx.fillRect(0,0,1024,1024);return new THREE.CanvasTexture(c)
}
function makeTurntable(state){
 const {scene,camera,renderer}=state;scene.background=new THREE.Color(0x110b09);scene.fog=new THREE.FogExp2(0x110b09,.035);
 renderer.toneMappingExposure=1.25;
 scene.add(new THREE.HemisphereLight(0xffead9,0x3e1a1b,1.8));const light=new THREE.DirectionalLight(0xffcc9d,2.4);light.position.set(-4,6,4);scene.add(light);const edge=new THREE.DirectionalLight(0xd0a76e,1.2);edge.position.set(5,3,-4);scene.add(edge);
 const group=new THREE.Group();scene.add(group);
 const wood=material(0x3a2215,.15,.4,{map:woodTexture()});const top=material(0x282320,.24,.42),metal=material(0xaaa19a,.75,.30);
 roundedBox(group,5.1,.27,3.55,.18,wood,0,.18,0);roundedBox(group,4.98,.045,3.42,.16,top,0,.48,0);
 for(const x of [-1.97,1.97])for(const z of [-1.3,1.3])cylinder(group,.21,.23,.17,black,x,.08,z,20);
 shadow(group,0,0,6.3,4.9,.012);
 const vx=-.62,vz=-.05;
 cylinder(group,1.47,1.47,.11,metal,vx,.58,vz,90);
 cylinder(group,1.415,1.415,.065,black,vx,.67,vz,100);
 const disc=new THREE.Group();disc.position.set(vx,.715,vz);group.add(disc);
 cylinder(disc,1.39,1.39,.025,material(0x090909,.3,.38),0,0,0,120);
 const discTop=mesh(new THREE.CircleGeometry(1.385,112),new THREE.MeshStandardMaterial({map:vinylTexture(),color:0x9b9792,metalness:.25,roughness:.5}),disc,0,.017,0);discTop.rotation.x=-Math.PI/2;
 // A custom circular photograph label; continuous rotation reveals the physical platter.
 const c=document.createElement('canvas');c.width=c.height=512;const cx=c.getContext('2d');cx.fillStyle='#634126';cx.fillRect(0,0,512,512);
 const labTex=new THREE.CanvasTexture(c);labTex.colorSpace=THREE.SRGBColorSpace;
 const label=mesh(new THREE.CircleGeometry(.46,64),new THREE.MeshBasicMaterial({map:labTex}),disc,0,.024,0);label.rotation.x=-Math.PI/2;
 const img=new Image();img.onload=()=>{cx.fillStyle='#634126';cx.fillRect(0,0,512,512);const a=Math.min(img.width,img.height);cx.drawImage(img,(img.width-a)/2,(img.height-a)/2,a,a,20,20,472,472);cx.fillStyle='rgba(33,14,9,.37)';cx.fillRect(0,0,512,512);cx.strokeStyle='#d5b17b';cx.lineWidth=12;cx.beginPath();cx.arc(256,256,242,0,TAU);cx.stroke();cx.textAlign='center';cx.font='bold 54px Vazirmatn';cx.fillStyle='#f6d8a5';cx.fillText('هایده',256,420);labTex.needsUpdate=true};img.src='./assets/portrait-alt.webp';
 cylinder(group,.033,.036,.10,metal,vx,.78,vz,24);
 const pivot=new THREE.Group();pivot.position.set(1.64,.58,-1.17);group.add(pivot);
 cylinder(pivot,.25,.28,.13,black,0,.015,0,40);cylinder(pivot,.14,.14,.20,metal,0,.15,0,32);
 const arm=new THREE.Group();pivot.add(arm);arm.position.y=.23;
 tube(arm,[[0,0,0],[-.20,.04,.45],[-.34,.04,1.20],[-.52,0,1.78]],.039,metal,48);
 box(arm,.22,.11,.31,black,-.54,-.055,1.79);
 box(arm,.075,.05,.14,gold,-.54,-.125,1.84);
 // speed controls, switch and front brass badge.
 const button=cylinder(group,.14,.14,.055,gold,1.79,.58,1.21,32);
 for(let i=0;i<2;i++)cylinder(group,.075,.075,.03,metal,2.12-i*.2,.57,1.22,20);
 box(group,.62,.12,.016,darkGold,1.51,.35,1.782);
 // The printed sleeve is a real upright framed plane, positioned behind the player.
 const sleeve=createFrame(group,'./assets/portrait.webp',1.64,1.64,-1.96,1.14,-1.75,.18,'هایده');sleeve.frame.rotation.x=-.14;
 state.angle=0;state.pointerX=0;let current=0,pitch=0,zoom=1;let rotation=0;
 orbitInput(state.canvas,state,{min:-2.70,max:2.70,sensitivity:.010,minPitch:-.36,maxPitch:.66,click:e=>$('#recordPlay').click()});
 function render(t,dt){
  current=lerp(current,state.angle,reduced?1:.19);pitch=lerp(pitch,state.pitch,reduced?1:.19);zoom=lerp(zoom,state.zoom,reduced?1:.19);
  const small=state.surface.getBoundingClientRect().width<540;
  camera.fov=small?42:40;camera.updateProjectionMatrix();
  const radius=8.6/zoom,elevation=.50+pitch,a=current+.19;camera.position.set(Math.sin(a)*Math.cos(elevation)*radius,.62+Math.sin(elevation)*radius,Math.cos(a)*Math.cos(elevation)*radius);camera.lookAt(-.15,.62,0);
  const play=playing();if(play&&!reduced){rotation+=dt*1.22;disc.rotation.y=rotation}
  arm.rotation.y=lerp(arm.rotation.y,play?-.56:.12,.05);
 }
 return{render}
}
// Initialize the hero immediately; lower scenes are lazily allocated and only draw while visible.
const heroState=initScene($('#stage3dCanvas'),makeStage,()=>$('#home').classList.add('webgl-active'));
if(!heroState){glAvailable=false;import('./software-scenes.mjs?v=5').then(mod=>{mod.initSoftwareStage();mod.startSoftwareAnimation();const queue=[{target:$('#galleryViewport'),init:mod.initSoftwareGallery},{target:$('#recordScene'),init:mod.initSoftwareRecord}];const observer=new IntersectionObserver(entries=>{for(const entry of entries){if(entry.isIntersecting){const item=queue.find(x=>x.target===entry.target);if(item){observer.unobserve(item.target);item.init()}}}},{rootMargin:'250px'});queue.forEach(item=>observer.observe(item.target))}).catch(e=>console.warn('CPU 3D unavailable',e?.message))}
const lazy=[{target:$('#galleryViewport'),canvas:$('#galleryCanvas'),make:makeGallery,ready:()=>$('#galleryViewport').classList.add('ready')},{target:$('#recordScene'),canvas:$('#turntableCanvas'),make:makeTurntable,ready:()=>$('#recordScene').classList.add('webgl-ready')}];
if(glAvailable){
 const observer=new IntersectionObserver(entries=>{for(const entry of entries){if(entry.isIntersecting){const item=lazy.find(x=>x.target===entry.target);if(item){observer.unobserve(item.target);if(!initScene(item.canvas,item.make,item.ready)){import('./software-scenes.mjs?v=5').then(mod=>{if(item.target.id==='galleryViewport')mod.initSoftwareGallery();else mod.initSoftwareRecord();mod.startSoftwareAnimation()}).catch(e=>console.warn('CPU 3D unavailable',e?.message))}}}}},{rootMargin:'250px'});
 lazy.forEach(x=>{if(x.target)observer.observe(x.target)});
}
let last=performance.now();
function frame(now){
 const dt=clamp((now-last)/1000,0,.05),time=now/1000;last=now;
 if(!document.hidden){for(const x of activeScenes){if(x.visible||x.dirty){try{x.render(time,dt);x.renderer.render(x.scene,x.camera);x.dirty=false}catch(e){console.warn('3D render stopped:',e?.message);x.visible=false;x.dirty=false}}}}
 if(activeScenes.length)requestAnimationFrame(frame);
}
if(activeScenes.length)requestAnimationFrame(frame);
