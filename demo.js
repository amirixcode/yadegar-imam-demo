(() => {
 'use strict';
 const COUNT=24, BLOCKS=16, booked=new Set();
 const encode=(b,r,s)=>(b-1)*COUNT*COUNT+(r-1)*COUNT+s;
 const decode=id=>id>0&&id<=BLOCKS*COUNT*COUNT?[
  Math.floor((id-1)/(COUNT*COUNT))+1,Math.floor(((id-1)%(COUNT*COUNT))/COUNT)+1,(id-1)%COUNT+1
 ]:null;
 const valid=(b,r,s)=>Number.isInteger(b)&&b>=1&&b<=BLOCKS&&Number.isInteger(r)&&r>=1&&r<=COUNT&&Number.isInteger(s)&&s>=1&&s<=COUNT;
 try{for(const id of JSON.parse(sessionStorage.getItem('yadegar-demo-reservations')||'[]'))if(decode(id))booked.add(id)}catch{}
 const unavailable=(b,r,s)=>!valid(b,r,s)||(b*51+r*31+s*17)%19<5||booked.has(encode(b,r,s));
 function reserve(b,r,s){if(unavailable(b,r,s))return false;booked.add(encode(b,r,s));try{sessionStorage.setItem('yadegar-demo-reservations',JSON.stringify([...booked]))}catch{}return true}
 function availableCount(){let count=0;for(let b=1;b<=BLOCKS;b++)for(let r=1;r<=COUNT;r++)for(let s=1;s<=COUNT;s++)if(!unavailable(b,r,s))count++;return count}
 window.seatAvailability={availableCount,encode,decode,unavailable,reserve,valid,colors:{free:'#35c997',reserved:'#ba4c61',selected:'#ffc25b'}};
})();
;
(() => {
'use strict';
const canvas=document.getElementById('scene'), stage=document.getElementById('stage'), labelLayer=document.getElementById('labels');
const TAU=Math.PI*2,N=16, COUNT=24;
const {encode,decode,unavailable,colors}=window.seatAvailability;
let angle=.65,elev=.79,dist=340,mode='orb',lastBlock=-1,selectedSeat=null,dirty=true,animating=true,blockZoom=1,blockPanX=0,blockPanY=0;
const eye=[0,0,0],target=[0,0,0],goalEye=[0,0,0],goalTarget=[0,0,0];
const lerp=(a,b,t)=>a+(b-a)*t, clamp=(n,a,b)=>Math.max(a,Math.min(b,n)), add=(a,b)=>a.map((v,i)=>v+b[i]), sub=(a,b)=>a.map((v,i)=>v-b[i]), mul=(a,n)=>a.map(v=>v*n), dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0), len=a=>Math.hypot(...a), unit=a=>mul(a,1/(len(a)||1)), cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const polar=(a,b,t,h)=>[Math.cos(t)*a,h,Math.sin(t)*b], ringPoint=(r,t,h)=>polar(101+r,69+r*.76,t,h);
const points=[];
let mesh=[], labelEls=[], software=false, faces=[], faceLayer=0,faceSeat=0,selectedId=0,pickPolys=[],detailFaces=[],detailMode=false,detailBlock=-1,detailBuffer=null,detailVertexCount=0,detailKey="";
const color=h=>[parseInt(h.slice(1,3),16)/255,parseInt(h.slice(3,5),16)/255,parseInt(h.slice(5,7),16)/255];
const shade=(c,k)=>c.map(x=>Math.min(1,x*k));
function tri(a,b,c,co,g=-1){
 const n=unit(cross(sub(b,a),sub(c,a))), light=.70+.30*Math.abs(dot(n,unit([-.45,1,.65]))),col=shade(co,light);
 for(const p of [a,b,c])mesh.push(...p,...col,g,faceSeat);
}
function polygon(v,co,g=-1){
 if(v.length<3)return;
 if(software){
  const n=unit(cross(sub(v[1],v[0]),sub(v[2],v[0]))),light=.73+.27*Math.abs(dot(n,[ -.36,.81,.45 ])),col=shade(co,light),rgb=cc=>'rgb('+cc.map(v=>Math.round(clamp(v,0,1)*255)).join(',')+')';
  (detailMode?detailFaces:faces).push({v,c:rgb(col),sel:rgb(col.map((k,i)=>lerp(k,[1,.65,.14][i],.20))),chosen:rgb(shade([1,.76,.36],clamp(Math.max(...col)*1.12,.47,1))),g,layer:faceLayer,sid:faceSeat,detailed:detailMode});
 }else for(let i=1;i<v.length-1;i++)tri(v[0],v[i],v[i+1],co,g)
}
function quad(a,b,c,d,co,g=-1){polygon([a,b,c,d],co,g)}
function rect(x1,z1,x2,z2,y,c,g=-1){quad([x1,y,z1],[x1,y,z2],[x2,y,z2],[x2,y,z1],c,g)}
function ellipseBand(ax,az,bx,bz,y1,y2,c,segments=160,start=0,end=TAU,g=-1) {
 for(let i=0;i<segments;i++){let t=start+(end-start)*i/segments,u=start+(end-start)*(i+1)/segments;
 quad(polar(ax,az,t,y1),polar(ax,az,u,y1),polar(bx,bz,u,y2),polar(bx,bz,t,y2),c,g);
 }
}
function ring(r1,r2,h1,h2,c,segments=160,start=0,end=TAU,g=-1){ellipseBand(101+r1,69+r1*.76,101+r2,69+r2*.76,h1,h2,c,segments,start,end,g)}
function box(center,width,height,depth,co,theta=0,g=-1){
 const X=[Math.cos(theta),0,Math.sin(theta)],Z=[-Math.sin(theta),0,Math.cos(theta)];
 const v=(x,y,z)=>add(center,add(mul(X,x*width/2),add([0,y*height/2,0],mul(Z,z*depth/2))));
 const a=v(-1,-1,-1),b=v(1,-1,-1),c=v(1,-1,1),d=v(-1,-1,1),A=v(-1,1,-1),B=v(1,1,-1),C=v(1,1,1),D=v(-1,1,1);
 quad(A,D,C,B,co,g);quad(a,A,B,b,shade(co,.78),g);quad(b,B,C,c,shade(co,.65),g);quad(c,C,D,d,shade(co,.78),g);quad(d,D,A,a,shade(co,.88),g)
}
function line(a,b,width,y,col){const dx=b[0]-a[0],dz=b[1]-a[1],d=Math.hypot(dx,dz)||1,ox=-dz/d*width/2,oz=dx/d*width/2;quad([a[0]+ox,y,a[1]+oz],[b[0]+ox,y,b[1]+oz],[b[0]-ox,y,b[1]-oz],[a[0]-ox,y,a[1]-oz],col)}
function arc(cx,cz,r,start,end,w,y,c){for(let i=0;i<90;i++){const a=start+(end-start)*i/90,b=start+(end-start)*(i+1)/90;line([cx+Math.cos(a)*r,cz+Math.sin(a)*r],[cx+Math.cos(b)*r,cz+Math.sin(b)*r],w,y,c)}}
const concrete=color('#a5a9aa'),darkcon=color('#626b70'),track=color('#994b43'),white=color('#e4ede3'),dark=color('#454d56'),red=color('#aa263b'), offwhite=color('#d4d7d4');
function chair(block,row,seat,detailed=false){
 const b=block-1,r=1.5+(row-1)*1.10,h=2.3+(row-1)*.73,
   a=b*TAU/N+.025+(TAU/N-.050)*(seat-.5)/COUNT,
   p=ringPoint(r+.60,a,h+.34),
   X=101+r,Z=69+r*.76,
   tangent=unit([-X*Math.sin(a),0,Z*Math.cos(a)]),
   radial=unit([tangent[2],0,-tangent[0]]),
   spacing=Math.hypot(X*Math.sin(a),Z*Math.cos(a))*(TAU/N-.050)/COUNT,
   w=Math.min(1.18,spacing*.81),
   co=shade(color(unavailable(block,row,seat)?colors.reserved:colors.free),.91+.09*((seat*17+row*31+b*11)%13)/12),
   at=(x,d,y)=>[p[0]+tangent[0]*x+radial[0]*d,p[1]+y,p[2]+tangent[2]*x+radial[2]*d];
 faceSeat=encode(block,row,seat);
 if(!detailed){
  const bp=[at(-.44*w,.25,-.035),at(.44*w,.25,-.035),at(.48*w,.35,.39),at(.40*w,.39,.61),at(.28*w,.40,.66),at(-.28*w,.40,.66),at(-.40*w,.39,.61),at(-.48*w,.35,.39)];
  polygon(bp,shade(co,.94),b);
  const pan=[at(-.36*w,-.37,.015),at(.36*w,-.37,.015),at(.47*w,-.28,.045),at(.47*w,.21,.03),at(-.47*w,.21,.03),at(-.47*w,-.28,.045)];
  polygon(pan,shade(co,1.04),b);
  polygon([pan[0],pan[1],at(.36*w,-.34,-.065),at(-.36*w,-.34,-.065)],shade(co,.67),b);
  faceSeat=0;return
 }
 const xs=detailed===2?[-1,-.96,-.82,-.62,-.34,0,.34,.62,.82,.96,1]:[-1,-.82,-.52,0,.52,.82,1],frontLow=[],frontTop=[],backLow=[],backTop=[];
 for(const x of xs){
  const k=Math.abs(x),u=k*k,wide=w*.495;
  frontLow.push(at(x*wide*.90,.205-.06*u,-.015+.025*u));
  frontTop.push(at(x*wide,.39-.09*u,.65-.13*Math.pow(k,5)));
  backLow.push(at(x*wide*.90,.264-.06*u,-.025+.025*u));
  backTop.push(at(x*wide,.433-.09*u,.64-.13*Math.pow(k,5)));
 }
 for(let i=0;i<xs.length-1;i++){
  const k=Math.abs((xs[i]+xs[i+1])/2),br=.98+.065*(1-k);
  const fm=j=>{const x=xs[j],q=Math.abs(x);return at(x*w*.50,.29-.09*q*q,.29)};
  const bm=j=>{const x=xs[j],q=Math.abs(x);return at(x*w*.50,.355-.09*q*q,.29)};
  quad(frontLow[i],frontLow[i+1],fm(i+1),fm(i),shade(co,br*.96),b);
  quad(fm(i),fm(i+1),frontTop[i+1],frontTop[i],shade(co,br),b);
  quad(backLow[i+1],backLow[i],bm(i),bm(i+1),shade(co,.84+.065*(1-k)),b);
  quad(bm(i+1),bm(i),backTop[i],backTop[i+1],shade(co,.87+.06*(1-k)),b);
  quad(frontTop[i],frontTop[i+1],backTop[i+1],backTop[i],shade(co,1.08),b)
 }
 for(const i of [0,xs.length-1])quad(frontLow[i],frontTop[i],backTop[i],backLow[i],shade(co,.78),b);
 const f=[],m=[],rear=[],under=[];
 for(const x of xs){const k=Math.abs(x),u=k*k,F=x*w*.45,M=x*w*.49;
   f.push(at(F,-.37+.115*Math.pow(k,5),.025+.045*u));
   m.push(at(M,-.11,.005+.075*u));
   rear.push(at(x*w*.46,.235,.025+.018*u));
   under.push(at(F,-.353+.115*Math.pow(k,5),-.038+.045*u));
 }
 for(let i=0;i<xs.length-1;i++){
  const k=Math.abs((xs[i]+xs[i+1])/2);
  quad(f[i],f[i+1],m[i+1],m[i],shade(co,1.04+.04*k),b);
  quad(m[i],m[i+1],rear[i+1],rear[i],shade(co,1.0+.04*k),b);
  quad(under[i],under[i+1],f[i+1],f[i],shade(co,.86+.05*k),b);
 }
 for(const i of [0,xs.length-1])quad(f[i],rear[i],at(xs[i]*w*.46,.235,-.05),under[i],shade(co,.72),b);
 polygon(under.concat([at(w*.46,.24,-.05),at(-w*.46,.24,-.05)]),shade(co,.72),b);
 const steel=color('#454f55');
 for(const k of [-.25,.25]){
  const x=k*w,sw=.035;
  quad(at(x-sw,-.04,-.34),at(x+sw,-.04,-.34),at(x+sw,.055,-.065),at(x-sw,.055,-.065),steel,b);
  quad(at(x+sw,-.04,-.34),at(x+sw,.11,-.34),at(x+sw,.20,-.065),at(x+sw,.055,-.065),shade(steel,.76),b);
 }
 faceSeat=0;
}
function build(){
 mesh=[];faces=[];detailFaces=[];detailMode=false;points.length=0;faceLayer=0;faceSeat=0;
 ellipseBand(0,0,168,122,-2,-2,color('#46515a'));
 ellipseBand(168,122,168,122,-7,-2,color('#29333b'));
 ellipseBand(0,0,167,121,-1.8,-1.8,color('#606b70'));
 ring(-1,0,0,0,color('#dedfdb'));ellipseBand(0,0,100,68,0,0,color('#4a7647'));
 ellipseBand(79,48,100,68,.08,.08,track);
 for(let lane=0;lane<=7;lane++){let q=lane/7;ellipseBand(79+21*q,48+20*q,79+21*q+.23,48+20*q+.23,.12,.12,color('#d6b1a7'),160)}
 rect(-53,-34,53,34,.16,color('#487b48'));
 for(let s=0;s<14;s++)rect(-53+s*106/14,-34,-53+(s+1)*106/14,34,.17,color(s%2?'#488a45':'#3e7d3e'));
 let y=.2;
 const l=(a,b)=>line(a,b,.30,y,white);
 l([-52.5,-33.5],[52.5,-33.5]);l([52.5,-33.5],[52.5,33.5]);l([52.5,33.5],[-52.5,33.5]);l([-52.5,33.5],[-52.5,-33.5]);l([0,-33.5],[0,33.5]);arc(0,0,9.15,0,TAU,.3,y,white);
 for(const sign of [-1,1]){
 const e=52.5*sign,i=36*sign,j=47*sign;
 for(const [x,z] of [[i,20.15],[j,9.16]]){l([e,-z],[x,-z]);l([x,-z],[x,z]);l([x,z],[e,z]);}
 arc(41*sign,0,9.15,sign>0?Math.PI*.67:-Math.PI*.33,sign>0?Math.PI*1.33:Math.PI*.33,.27,y,white);
 const x=e+sign*.25, back=e+sign*2.7;
 for(const z of [-3.66,3.66]){box([x,1.22,z],.18,2.44,.18,white);box([back,1.22,z],.10,2.44,.1,white);box([(x+back)/2,2.44,z],2.65,.12,.12,white)}
 box([x,2.44,0],.18,.18,7.5,white);
 for(let n=0;n<=12;n++)box([back,1.22,-3.66+n*7.32/12],.04,2.44,.04,color('#aab7a8'));
 for(let n=0;n<=5;n++)box([back,n*.48,0],.04,.04,7.45,color('#aab7a8'));
 }
 box([0,.20,0],.4,.04,.4,white);
 faceLayer=1;
 ring(0,0,.2,2.3,darkcon);ring(0,.3,2.3,2.3,concrete);
 ring(.3,1.5,2.3,2.3,color('#a7b2ac'));
 for(let t=0;t<2;t++){
  const base=t===0?1.5:31.2,h0=t===0?2.3:20.9,rows=t===0?24:20,step=t===0?1.10:1.04,rise=t===0?.73:.79;
  for(let row=0;row<rows;row++){
   const r=base+row*step,h=h0+row*rise;
   for(let b=0;b<N;b++){
    let begin=b*TAU/N,end=(b+1)*TAU/N,gap=.012;
    ring(r,r+step,h,h,shade(concrete,row%2?.86:.94),software?(t===0?24:6):7,begin+gap,end-gap,b);
    ring(r+step,r+step,h,h+rise,shade(darkcon,.93),software?(t===0?24:6):7,begin+gap,end-gap,b);
    ring(r,r+step,h,h,color('#b5b8b8'),2,begin-gap,begin+gap);
    const n=t===0?COUNT:software?12:24;
    for(let s=0;s<n;s++){
     let a=begin+.025+(end-begin-.050)*(s+.5)/n;
     let pp=ringPoint(r+step*.60,a,h+.33);
     let seatColor=(b%4===0||b%4===1)?red:offwhite;
     if(((row+Math.floor(s/3)+b*2)%12<2)&&t===1)seatColor=red;
     if(t===0&&b%4===1&&s%8<3)seatColor=offwhite;
     let variation=.88+.12*((s*17+row*31+b*11)%13)/12;
     faceSeat=t===0?encode(b+1,row+1,s+1):0;
     let co=shade(t===0?color(unavailable(b+1,row+1,s+1)?colors.reserved:colors.free):seatColor,variation);
     const tangent=unit([-Math.sin(a),0,Math.cos(a)]);
     const radial=unit([Math.cos(a),0,Math.sin(a)]);
     if(t===0){
      chair(b+1,row+1,s+1,false);
     }else{
      const w=software?2.05:1.05,depth=.46;
      const at=(dr,up,side)=>add(pp,add(mul(radial,dr),add([0,up,0],mul(tangent,side))));
      if(!software)quad(at(-depth/2,-.12,-w/2),at(-depth/2,-.12,w/2),at(depth/2,-.12,w/2),at(depth/2,-.12,-w/2),co,b);
      quad(at(depth/2,-.12,-w/2),at(depth/2,-.12,w/2),at(depth/2,.34,w/2),at(depth/2,.34,-w/2),shade(co,.90),b);
     }
     faceSeat=0;
    }
   }
  }
  const rEnd=base+rows*step,hEnd=h0+rows*rise;
  ring(rEnd,rEnd+1.4,hEnd,hEnd,color('#cdced0'));ring(rEnd+1.4,rEnd+1.4,hEnd,hEnd+1.25,color('#858c94'));
  if(!t){ring(rEnd+1.4,31.2,hEnd,hEnd,color('#626b70'));ring(30.9,31.2,hEnd,20.9,darkcon)}
  else{ring(rEnd+1.4,rEnd+3.4,hEnd+1.25,hEnd+1.25,color('#d5d9d9'));ring(rEnd+3.4,rEnd+3.4,hEnd+1.25,-1.8,color('#8e989e'))}
 }
 const outer=55.4;
 for(let b=0;b<64;b++){
 const a=b*TAU/64,position=ringPoint(outer,a,13);
 box(position,2.1,29,3.2,color('#c0c6c7'),-a);
 }
 for(let b=0;b<N;b++){
 const a=(b+.5)*TAU/N, p=ringPoint(55.8,a,2.5);
 box(p,4.0,6.6,6.1,color('#303943'),-a);
 points.push(ringPoint(14,a,14.4))
 }
 for(let b=0;b<8;b++){
 const a=(b+.5)*TAU/8, p=ringPoint(57.5,a,0);
 const h=57, co=color('#666f77');
 box([p[0],h/2,p[2]],.8,h,.8,co);
 const lamp=[p[0]-Math.cos(a)*2,h,p[2]-Math.sin(a)*2];
 box(lamp,6.8,4,1.8,color('#89929a'),-a+Math.PI/2);
 for(let j=0;j<4;j++)for(let k=0;k<2;k++){
 const rad=[Math.cos(a),0,Math.sin(a)],tan=[-Math.sin(a),0,Math.cos(a)];
 box(add(add(add(lamp,mul(rad,-1.05)),mul(tan,(j-1.5)*1.5)),[0,(k-.5)*1.4,0]),1.2,1.1,.18,color('#e8e8d1'),-a+Math.PI/2)
 }
 }
 faceLayer=0;ring(59,64,-1.6,-1.6,color('#535e64'));faceLayer=1;
}
const gl=canvas.getContext('webgl',{antialias:true,alpha:true,preserveDrawingBuffer:false,powerPreference:'high-performance'});
let program,buffer,vertexCount=0,U={},A={},fallbackCanvas=null; 
if(gl){
 const vs=`attribute vec3 p; attribute vec3 c; attribute float g; attribute float sid;
 uniform vec3 eye,right,up,forward; uniform float aspect,scale,selected,selectedSeatId,detailBlock,isDetail;
 varying vec3 v; varying float depth; varying vec2 pickColor; varying mediump float hiddenSeat;
 void main(){vec3 d=p-eye;float z=dot(d,forward);gl_Position=vec4(dot(d,right)*scale/aspect,dot(d,up)*scale,1.001*z-.501,z);hiddenSeat=0.;if(isDetail<.5&&sid>0.&&abs(floor((sid-1.)/576.)-detailBlock)<.1)hiddenSeat=1.;v=c;if(sid>0.0&&abs(sid-selectedSeatId)<.1){v=vec3(1.,.76,.36)*clamp(max(max(c.r,c.g),c.b)*1.12,.47,1.);}else if(sid==0.0&&abs(g-selected)<.1&&g>=0.0){v=mix(c,vec3(1.,.65,.18),.20);}pickColor=vec2(mod(sid,256.0),floor(sid/256.0))/255.0;depth=z;}`;
 const fs=`precision mediump float;varying vec3 v;varying float depth;varying vec2 pickColor;varying mediump float hiddenSeat;uniform float picking;void main(){if(hiddenSeat>.5)discard;if(picking>0.5){gl_FragColor=vec4(pickColor,0.,1.);return;}float fog=clamp((depth-155.)/530.,0.,.36);gl_FragColor=vec4(mix(v,vec3(.16,.20,.24),fog),1.);}`;
 const shader=(type,s)=>{let sh=gl.createShader(type);gl.shaderSource(sh,s);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));return sh};
 try{program=gl.createProgram();gl.attachShader(program,shader(gl.VERTEX_SHADER,vs));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,fs));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.useProgram(program);
 for(let n of ['p','c','g','sid'])A[n]=gl.getAttribLocation(program,n);for(let n of ['eye','right','up','forward','aspect','scale','selected','selectedSeatId','picking','detailBlock','isDetail'])U[n]=gl.getUniformLocation(program,n);
 build();vertexCount=mesh.length/8;buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(mesh),gl.STATIC_DRAW);mesh=[];gl.enableVertexAttribArray(A.p);gl.vertexAttribPointer(A.p,3,gl.FLOAT,false,32,0);gl.enableVertexAttribArray(A.c);gl.vertexAttribPointer(A.c,3,gl.FLOAT,false,32,12);gl.enableVertexAttribArray(A.g);gl.vertexAttribPointer(A.g,1,gl.FLOAT,false,32,24);gl.enableVertexAttribArray(A.sid);gl.vertexAttribPointer(A.sid,1,gl.FLOAT,false,32,28);gl.enable(gl.DEPTH_TEST);gl.clearColor(0,0,0,0);
 }catch(e){console.error(e);program=null;}
}
if(!program){fallbackCanvas=document.createElement('canvas');canvas.replaceWith(fallbackCanvas);fallbackCanvas.id='scene';fallbackCanvas.setAttribute('aria-label','مدل سه‌بعدی تعاملی ورزشگاه');software=true;points.length=0;build();}
let drawCanvas=fallbackCanvas||canvas;
for(let i=0;i<N;i++){const b=document.createElement('button');b.className='block-tag';b.textContent=(i+1).toLocaleString('fa-IR');b.setAttribute('aria-label','انتخاب بلوک '+(i+1).toLocaleString('fa-IR'));b.dataset.block=i+1;b.addEventListener('click',()=>window.chooseBlock(i+1));labelLayer.appendChild(b);labelEls.push(b)}
function dims(){return [stage.clientWidth,stage.clientHeight]}
function orbitGoal(){let [w,h]=dims(),d=dist*Math.max(1,1.18/(w/h));goalTarget.splice(0,3,0,12,0);goalEye.splice(0,3,Math.sin(angle)*d*Math.cos(elev),Math.sin(elev)*d+12,Math.cos(angle)*d*Math.cos(elev));dirty=true;animating=true}
function seatPoint(block,row,seat){let b=block-1,a=b*TAU/N+.025+(TAU/N-.050)*(seat-.5)/COUNT,r=1.5+(row-1)*1.1+.60;return ringPoint(r,a,2.3+(row-1)*.73)}
let povYaw=0,povPitch=0,povFov=1.20,lookSide=false;
function focusDetails(block,force=false){
 const key=block<0?"-1":mode==="pov"&&selectedSeat?block+":"+selectedSeat.slice(1).join(":"):block+":overview";
 if(!force&&detailKey===key)return;
 detailKey=key;detailBlock=block;detailFaces=[];detailVertexCount=0;
 if(block<0)return;
 detailMode=true;faceLayer=1;mesh=[];
 for(let r=1;r<=COUNT;r++)for(let s=1;s<=COUNT;s++)chair(block+1,r,s,mode==="pov"&&selectedSeat&&Math.abs(r-selectedSeat[1])<=5&&Math.abs(s-selectedSeat[2])<=6?2:1);
 faceSeat=0;detailMode=false;
 if(!software){
  detailVertexCount=mesh.length/8;if(!detailBuffer)detailBuffer=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,detailBuffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(mesh),gl.STATIC_DRAW);mesh=[];
 }
}
function lookAround(){
 if(mode!=='pov'||!selectedSeat)return;lookSide=!lookSide;
 const narrow=stage.clientWidth/stage.clientHeight<1;
 povYaw=lookSide?(narrow?1.44:1.13):0;povPitch=lookSide?(narrow?-.27:-.17):0;
 const el=document.getElementById('povSide');if(el)el.textContent=lookSide?'دید زمین':'دید صندلی‌های کنار';
 povGoal()
}
function povGoal(){if(!selectedSeat)return;let p=seatPoint(...selectedSeat);let a=Math.atan2(-p[2],-p[0])+povYaw,distance=Math.hypot(p[0],p[2]),ey=p[1]+1.48,pitch=clamp(Math.atan2(.8-ey,distance)+povPitch,-1.34,1.25);let aim=[p[0]+Math.cos(a)*distance,ey+Math.tan(pitch)*distance,p[2]+Math.sin(a)*distance];goalEye.splice(0,3,p[0],ey,p[2]);goalTarget.splice(0,3,...aim);dirty=true;animating=true}
function blockGoal(){if(lastBlock<0){orbitGoal();return}const a=(lastBlock+.5)*TAU/N,p=ringPoint(14,a,11.8),radial=unit([p[0],0,p[2]]),[w,h]=dims(),z=blockZoom*Math.max(1,1.05/(w/h));const tangent=[-radial[2],0,radial[0]],pan=add(mul(tangent,blockPanX),[0,blockPanY,0]),q=add(p,pan);goalTarget.splice(0,3,...q);goalEye.splice(0,3,q[0]-radial[0]*73*z,q[1]+72*z,q[2]-radial[2]*73*z);dirty=true;animating=true}
function setMode(m){if(m==='pov'&&!selectedSeat)return;mode=m; stage.classList.toggle('seat-view',m==='pov');stage.classList.toggle('block-view',m==='block'); if(m==='pov'){povYaw=0;povPitch=0;povFov=1.20;lookSide=false;focusDetails(lastBlock);povGoal()}else if(m==='block'){blockZoom=.51;blockPanX=blockPanY=0;focusDetails(lastBlock);blockGoal()}else{focusDetails(-1);elev=m==='top'?1.565:.79;dist=m==='top'?355:340;orbitGoal()}
 const side=document.getElementById('povSide');if(side){side.hidden=m!=='pov';side.textContent='دید صندلی‌های کنار'}
 document.getElementById('sceneHint').textContent=m==='pov'?'صندلی سبز را بزنید یا تصویر را بچرخانید':m==='top'?'انتخاب بلوک از نمای بالا':m==='block'?'صندلی سبز را لمس کنید؛ برای دیدن ردیف‌های دیگر بکشید':'برای چرخاندن ورزشگاه بکشید';
 ['orb','top','pov'].forEach(id=>document.getElementById(id).classList.toggle('active',id===m||(m==='block'&&id==='orb')));
 window.onStadiumModeChange?.();
}
function selectBlock(b){lastBlock=b-1;selectedSeat=null;selectedId=0;labelEls.forEach((el,i)=>el.classList.toggle('active',i===lastBlock));setMode('block');dirty=true}
function selectSeat(block,row,seat){if(unavailable(block,row,seat))return;lastBlock=block-1;selectedSeat=[block,row,seat];selectedId=encode(block,row,seat);labelEls.forEach((el,i)=>el.classList.toggle('active',i===lastBlock));setMode('pov');dirty=true}
function clearSeat(){selectedSeat=null;selectedId=0;if(mode==='pov')setMode(lastBlock>=0?'block':'orb');dirty=true}
function zoom(x){if(mode==='pov'){povFov=clamp(povFov*x,.55,1.6);dirty=true}else if(mode==='block'){blockZoom=clamp(blockZoom*x,.36,2.4);blockGoal()}else{dist=clamp(dist*x,220,590);orbitGoal()}}
function reset(){angle=.65;elev=.79;dist=340;setMode('orb')}
function project(p,basis,w,h,scale){const d=sub(p,eye),z=dot(d,basis[2]);if(z<.25)return null;return[(dot(d,basis[0])*scale/(w/h)/z+1)*w/2,(1-dot(d,basis[1])*scale/z)*h/2,z]}
function drawSoftware(w,h,basis,scale){
 const ctx=fallbackCanvas.getContext('2d'),dpr=fallbackCanvas.width/w;
 ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
 const [right,up,forward]=basis, ex=eye[0],ey=eye[1],ez=eye[2],f=scale*h/2;
 const CAM=p=>{const x=p[0]-ex,y=p[1]-ey,z=p[2]-ez;return [x*right[0]+y*right[1]+z*right[2],x*up[0]+y*up[1]+z*up[2],x*forward[0]+y*forward[1]+z*forward[2]]};
 let ground=[],polys=[],focused=[];
 for(const face of (detailBlock>=0?faces.concat(detailFaces):faces)){
  if(detailBlock>=0&&face.sid>0&&Math.floor((face.sid-1)/576)===detailBlock&&!face.detailed)continue;
  let q=face.v.map(CAM),front=q.filter(v=>v[2]>=.25).length;
  if(!front)continue;
  if(front!==q.length){let clipped=[];for(let i=0;i<q.length;i++){let a=q[i],b=q[(i+1)%q.length],av=a[2]>=.25,bv=b[2]>=.25;if(av)clipped.push(a);if(av!==bv){let t=(.25-a[2])/(b[2]-a[2]);clipped.push([lerp(a[0],b[0],t),lerp(a[1],b[1],t),.25])}}q=clipped}
  let projected=[],depth=0,minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
  for(const p of q){let x=w/2+p[0]*f/p[2],y=h/2-p[1]*f/p[2];projected.push([x,y]);depth+=p[2];minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y)}
  if(maxX<0||minX>w||maxY<0||minY>h||maxX-minX<.35||maxY-minY<.25)continue;
  (mode==="pov"&&face.detailed?focused:face.layer?polys:ground).push([depth/q.length-(face.sid>0?.33:0),projected,face.sid===selectedId&&face.sid>0?face.chosen:face.sid===0&&face.g===lastBlock&&face.g>=0&&mode!=="block"&&mode!=="pov"?face.sel:face.c,face.sid,minX,maxX,minY,maxY])
 }
 polys.sort((a,b)=>b[0]-a[0]);
 focused.sort((a,b)=>b[0]-a[0]);
 pickPolys=ground.concat(polys,focused);
 for(const [,q,c] of pickPolys){ctx.fillStyle=c;ctx.strokeStyle=c;ctx.lineWidth=.25;ctx.beginPath();ctx.moveTo(q[0][0],q[0][1]);for(let i=1;i<q.length;i++)ctx.lineTo(q[i][0],q[i][1]);ctx.closePath();ctx.fill();ctx.stroke()}
}
let oldW=0,oldH=0,lastBasis=null,lastScale=2.32,frameStamp=0;
function renderGL(w,h,basis,scale,picking=false){
 const [right,up,forward]=basis;gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 gl.uniform3fv(U.eye,eye);gl.uniform3fv(U.right,right);gl.uniform3fv(U.up,up);gl.uniform3fv(U.forward,forward);
 gl.uniform1f(U.aspect,w/h);gl.uniform1f(U.scale,scale);gl.uniform1f(U.selected,mode==="block"||mode==="pov"?-1:lastBlock);gl.uniform1f(U.selectedSeatId,selectedId);gl.uniform1f(U.picking,picking?1:0);gl.uniform1f(U.detailBlock,detailBlock);
 const bind=buf=>{gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.vertexAttribPointer(A.p,3,gl.FLOAT,false,32,0);gl.vertexAttribPointer(A.c,3,gl.FLOAT,false,32,12);gl.vertexAttribPointer(A.g,1,gl.FLOAT,false,32,24);gl.vertexAttribPointer(A.sid,1,gl.FLOAT,false,32,28)};
 bind(buffer);gl.uniform1f(U.isDetail,0);gl.drawArrays(gl.TRIANGLES,0,vertexCount);
 if(detailBlock>=0&&detailVertexCount){bind(detailBuffer);gl.uniform1f(U.isDetail,1);gl.drawArrays(gl.TRIANGLES,0,detailVertexCount)}
}
function refreshAvailability(){
 build();
 if(!software){vertexCount=mesh.length/8;gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(mesh),gl.STATIC_DRAW);mesh=[]}
 focusDetails(detailBlock,true);dirty=true
}
let picker=null;
function preparePicker(w,h){
 if(picker&&picker.w===w&&picker.h===h)return picker;
 if(picker){gl.deleteFramebuffer(picker.fbo);gl.deleteTexture(picker.tex);gl.deleteRenderbuffer(picker.depth)}
 const fbo=gl.createFramebuffer(),tex=gl.createTexture(),depth=gl.createRenderbuffer();
 gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.bindTexture(gl.TEXTURE_2D,tex);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);
 gl.bindRenderbuffer(gl.RENDERBUFFER,depth);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,w,h);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
 const ok=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 picker={w,h,fbo,tex,depth,ok};return picker
}
function inside(x,y,q){let hit=false;for(let i=0,j=q.length-1;i<q.length;j=i++){const [xi,yi]=q[i],[xj,yj]=q[j];if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)hit=!hit}return hit}
function softwareId(x,y){
 for(let i=pickPolys.length-1;i>=0;i--){const [,q,,sid,l,r,t,b]=pickPolys[i];if(x>=l&&x<=r&&y>=t&&y<=b&&inside(x,y,q))return sid}
 return 0
}
function pickId(x,y){
 if(!lastBasis)return 0;
 if(software){let id=softwareId(x,y);if(id)return id;for(const [dx,dy] of [[0,-3],[3,0],[0,3],[-3,0],[0,-6],[6,0],[0,6],[-6,0]]){id=softwareId(x+dx,y+dy);if(id)return id}return 0}
 const w=canvas.width,h=canvas.height,p=preparePicker(w,h);if(!p.ok)return 0;
 gl.bindFramebuffer(gl.FRAMEBUFFER,p.fbo);gl.disable(gl.DITHER);renderGL(w,h,lastBasis,lastScale,true);
 const [cw,ch]=dims(),px=clamp(Math.floor(x*w/cw),0,w-1),py=clamp(Math.floor((ch-y)*h/ch),0,h-1),radius=Math.ceil(4*w/cw),l=Math.max(0,px-radius),b=Math.max(0,py-radius),rw=Math.min(w-1,px+radius)-l+1,rh=Math.min(h-1,py+radius)-b+1,data=new Uint8Array(rw*rh*4);
 gl.readPixels(l,b,rw,rh,gl.RGBA,gl.UNSIGNED_BYTE,data);gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.enable(gl.DITHER);gl.uniform1f(U.picking,0);
 let best=0,bestDist=Infinity;for(let j=0;j<rh;j++)for(let i=0;i<rw;i++){let off=(j*rw+i)*4,id=data[off]+256*data[off+1],d=(l+i-px)**2+(b+j-py)**2;if(decode(id)&&d<bestDist){best=id;bestDist=d}}
 return best
}
function tapSeat(e){
 if(!['block','pov'].includes(mode))return;
 const rect=drawCanvas.getBoundingClientRect(),id=pickId(e.clientX-rect.left,e.clientY-rect.top),s=decode(id);
 if(s)window.chooseSeat?.(...s)
}
function frame(now=performance.now()){requestAnimationFrame(frame);const dt=clamp(now-(frameStamp||now-16),16,250);frameStamp=now;const [w,h]=dims();if(w<1||h<1)return;if(w!==oldW||h!==oldH){oldW=w;oldH=h;const dpr=Math.min(devicePixelRatio||1,1.75);drawCanvas.width=Math.round(w*dpr);drawCanvas.height=Math.round(h*dpr);if(mode==='block')blockGoal();else if(mode!=='pov')orbitGoal();dirty=true}
 if(!dirty&&!animating)return;let delta=0;for(let i=0;i<3;i++){delta+=Math.abs(eye[i]-goalEye[i])+Math.abs(target[i]-goalTarget[i]);const t=1-Math.pow(.895,dt/16);eye[i]=lerp(eye[i],goalEye[i],t);target[i]=lerp(target[i],goalTarget[i],t)}
 if(delta<.10){eye.splice(0,3,...goalEye);target.splice(0,3,...goalTarget);animating=false}dirty=false;
 const forward=unit(sub(target,eye)),right=unit(cross(forward,[0,1,0])),up=unit(cross(right,forward)),basis=[right,up,forward],scale=mode==='pov'?1/Math.tan(povFov/2):2.32;
 lastBasis=basis;lastScale=scale;if(software){drawSoftware(w,h,basis,scale)}else{renderGL(canvas.width,canvas.height,basis,scale)}
 labelEls.forEach((el,i)=>{const pp=project(points[i],basis,w,h,scale);const show=mode!=='pov'&&mode!=='block'&&pp&&pp[0]>13&&pp[0]<w-13&&pp[1]>18&&pp[1]<h-18;el.hidden=!show;if(show){el.style.left=pp[0]+'px';el.style.top=pp[1]+'px'}});
}
let pointer=null;
drawCanvas.addEventListener('pointerdown',e=>{if(!e.isPrimary||e.button!==0)return;pointer={id:e.pointerId,x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,moved:false};drawCanvas.setPointerCapture(e.pointerId)});
drawCanvas.addEventListener('pointermove',e=>{
 if(!pointer||e.pointerId!==pointer.id)return;
 if(!pointer.moved&&Math.hypot(e.clientX-pointer.startX,e.clientY-pointer.startY)<6)return;
 pointer.moved=true;let dx=e.clientX-pointer.x,dy=e.clientY-pointer.y;pointer.x=e.clientX;pointer.y=e.clientY;
 if(mode==='pov'){povYaw=(povYaw-dx*.006)%TAU;povPitch=clamp(povPitch+dy*.006,-1.04,1.0);lookSide=true;const el=document.getElementById('povSide');if(el)el.textContent='دید زمین';povGoal()}
 else if(mode==='block'){blockPanX=clamp(blockPanX-dx*.12*blockZoom,-25,25);blockPanY=clamp(blockPanY+dy*.12*blockZoom,-16,16);blockGoal()}
 else{angle-=dx*.008;elev=clamp(elev+dy*.006,.25,1.565);orbitGoal()}
});
drawCanvas.addEventListener('pointerup',e=>{if(pointer&&e.pointerId===pointer.id&&!pointer.moved)tapSeat(e);pointer=null});
for(let ev of ['pointercancel','lostpointercapture'])drawCanvas.addEventListener(ev,()=>pointer=null);
drawCanvas.addEventListener('wheel',e=>{e.preventDefault();zoom(e.deltaY>0?1.10:.91)},{passive:false});
document.getElementById('zoomIn').onclick=()=>zoom(.87);document.getElementById('zoomOut').onclick=()=>zoom(1.15);document.getElementById('reset').onclick=reset;
document.getElementById('povSide').onclick=lookAround;
document.getElementById('orb').onclick=()=>setMode('orb');document.getElementById('top').onclick=()=>setMode('top');document.getElementById('pov').onclick=()=>setMode('pov');
orbitGoal();eye.splice(0,3,goalEye[0]*1.18,goalEye[1]*1.2,goalEye[2]*1.18);target.splice(0,3,...goalTarget);frame();
window.stadium={selectBlock,selectSeat,clearSeat,setMode,refreshAvailability,has3D:true,get mode(){return mode}};
})();
;
(()=>{
'use strict';
const $=id=>document.getElementById(id),fa=n=>n.toLocaleString('fa-IR');
let block=0,row=1,seat=0;const rows=24,seats=24,blocks=16;
const {unavailable,reserve,valid,availableCount}=window.seatAvailability;
const makeBtn=(name,clazz)=>{const el=document.createElement('button');el.className=clazz;el.textContent=name;return el}
const price=()=>[220000,270000,320000][block%4===0||block%4===1?2:block%4===2?1:0];
const revealView=()=>{if(innerWidth<710){const stage=$('stage'),r=stage.getBoundingClientRect();if(r.top<0||r.top>innerHeight*.6)stage.scrollIntoView({behavior:'smooth',block:'center'});}};
let toastTimer;
function notify(msg){$('stageMessage').textContent=msg;$('stageMessage').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('stageMessage').hidden=true,2400)}
const update=()=>{
 $('remainingSeats').textContent=fa(availableCount());
 $('stageAction').hidden=!block; $('stageAction').textContent=seat?'ادامه رزرو':'انتخاب از لیست';
 $('blockState').textContent=block?'بلوک '+fa(block):'انتخاب کنید';
 $('rowState').textContent=block?'ردیف '+fa(row):'ابتدا بلوک را انتخاب کنید';
 $('row').disabled=!block;
 $('selection').textContent=seat?'بلوک '+fa(block)+' • ردیف '+fa(row)+' • صندلی '+fa(seat):block?'بلوک '+fa(block)+' • انتخاب صندلی':'هنوز انتخاب نشده';
 $('price').textContent=block?fa(price()):'—';
 $('reserve').disabled=!seat;$('peek').disabled=!seat||!stadium.has3D;$('pov').disabled=!seat||!stadium.has3D;
 $('step1').className='step '+(block?'complete':'current');$('step2').className='step '+(seat?'complete':block?'current':'');$('step3').className='step '+(seat?'current':'');
 [...$('blocks').children].forEach((el,i)=>{el.classList.toggle('active',i+1===block);el.setAttribute('aria-pressed',String(i+1===block))});
};
function seatBtn(b,r,s,near=false){
 const active=block===b&&row===r&&seat===s,booked=unavailable(b,r,s);
 const el=makeBtn(fa(s),'seat'+(active?' active':'')+(near?' nearby-seat':''));
 el.disabled=booked;el.setAttribute('aria-label','بلوک '+fa(b)+'، ردیف '+fa(r)+'، صندلی '+fa(s)+(booked?'، رزروشده':active?'، منتخب':'، آزاد'));
 el.setAttribute('aria-pressed',String(active));el.title=booked?'رزروشده':active?'صندلی شما':'انتخاب و مشاهده دید';
 if(near){const glyph=document.createElement('span');glyph.className='chair-glyph';glyph.setAttribute('aria-hidden','true');el.prepend(glyph);const small=document.createElement('small');small.textContent=active?'منتخب':booked?'رزروشده':'آزاد';el.appendChild(small)}
 el.onclick=()=>chooseSeat(b,r,s);return el
}
const seatGrid=()=>{
 $('seats').innerHTML='';for(let s=1;s<=seats;s++)$('seats').appendChild(seatBtn(block,row,s));
};
function nearby(){
 const show=!!seat&&stadium.mode==='pov';$('nearbyPanel').hidden=!show;
 if(!show)return;
 $('nearbyInfo').textContent='بلوک '+fa(block)+' • ردیف '+fa(row)+' — با انتخاب صندلی، دید عوض می‌شود';
 $('nearbySeats').replaceChildren();const start=Math.max(1,Math.min(seats-4,seat-2));
 for(let s=start;s<start+5;s++)$('nearbySeats').appendChild(seatBtn(block,row,s,true));
}
function chooseSeat(b,r,s){
 if(!valid(b,r,s))return false;
 if(unavailable(b,r,s)){notify('این صندلی قبلاً رزرو شده است. صندلی سبز را انتخاب کنید.');return false}
 block=b;row=r;seat=s;$('row').value=String(row);
 stadium.selectSeat(block,row,seat);update();seatGrid();nearby();revealView();return true
}
window.chooseSeat=chooseSeat;
window.onStadiumModeChange=nearby;
window.chooseBlock=b=>{block=b;row=1;seat=0;$('row').value='1';stadium.selectBlock(b);seatGrid();update();nearby();revealView()};
for(let b=1;b<=blocks;b++){const el=makeBtn(fa(b),'block');el.setAttribute('aria-label','بلوک '+fa(b));el.onclick=()=>window.chooseBlock(b);$('blocks').appendChild(el)}
$('row').innerHTML='';for(let r=1;r<=rows;r++){const o=document.createElement('option');o.value=r;o.textContent='ردیف '+fa(r);$('row').appendChild(o)}
$('row').onchange=()=>{row=Number($('row').value);seat=0;stadium.clearSeat();seatGrid();update();nearby()};
$('peek').onclick=()=>{stadium.setMode('pov');revealView()};
$('backToBlock').onclick=()=>{stadium.setMode('block');nearby();revealView()};
$('reserve').onclick=()=>{
 if(!seat)return; const info='بلوک '+fa(block)+' | ردیف '+fa(row)+' | صندلی '+fa(seat)+' — '+fa(price())+' تومان (نمایشی)';
 if(!reserve(block,row,seat)){notify('این صندلی دیگر آزاد نیست.');return}
 $('ticket').textContent=info;seat=0;stadium.clearSeat();stadium.refreshAvailability();update();seatGrid();nearby();$('confirmation').showModal()
};
$('stageAction').onclick=()=>{(seat?$('reserve'):document.querySelector('.seat-section')).scrollIntoView({behavior:'smooth',block:'center'});};
$('closeDialog').onclick=()=>$('confirmation').close();$('confirmation').addEventListener('click',e=>{if(e.target===$('confirmation'))$('confirmation').close()});
update();
})();
