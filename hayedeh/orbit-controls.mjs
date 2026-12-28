/* One pointer gesture controller for both the GPU and CPU versions.
 * Pointer capture keeps a swipe attached to the scene when the finger leaves it. */
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
export function resetOrbit(state){state.angle=0;state.pitch=0;state.zoom=1;state.pointer=0;state.pointerX=0;state.dirty=true}
export function attachOrbit(target,state,{min=-.85,max=.85,sensitivity=.008,minPitch=-.28,maxPitch=.40,minZoom=.69,maxZoom=1.38,click=null}={}){
 if(!target)return;
 state.angle=state.angle??0;state.pitch=state.pitch??0;state.zoom=state.zoom??1;
 const pointers=new Map();let moved=false,startX=0,startY=0,lastDistance=0;
 const distance=()=>{const [a,b]=[...pointers.values()];return b?Math.hypot(a.x-b.x,a.y-b.y):0};
 function move(dx,dy){state.angle=clamp(state.angle-dx*sensitivity,min,max);state.pitch=clamp(state.pitch+dy*sensitivity*.60,minPitch,maxPitch);state.dirty=true}
 function zoom(factor){state.zoom=clamp(state.zoom*factor,minZoom,maxZoom);state.dirty=true}
 target.addEventListener('pointerdown',e=>{
  if(e.pointerType==='mouse'&&e.button!==0)return;
  if(!pointers.size){moved=false;startX=e.clientX;startY=e.clientY}
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(pointers.size>1)moved=true;
  lastDistance=distance();state.pointer=state.pointerX=0;state.dragging=true;
  try{target.setPointerCapture?.(e.pointerId)}catch{}
  target.classList.add('dragging');
  e.preventDefault();
 });
 target.addEventListener('pointermove',e=>{
  const prev=pointers.get(e.pointerId);
  if(!prev)return;
  const dx=e.clientX-prev.x,dy=e.clientY-prev.y;
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(Math.hypot(e.clientX-startX,e.clientY-startY)>4)moved=true;
  if(pointers.size>=2){const next=distance();if(lastDistance>8&&next>8)zoom(next/lastDistance);lastDistance=next}
  else move(dx,dy);
  e.preventDefault();
 });
 function end(e){
  if(!pointers.has(e.pointerId))return;
  pointers.delete(e.pointerId);lastDistance=distance();
  if(!pointers.size){state.dragging=false;target.classList.remove('dragging');if(!moved&&e.type==='pointerup')click?.(e)}
  try{if(target.hasPointerCapture?.(e.pointerId))target.releasePointerCapture(e.pointerId)}catch{}
 }
 target.addEventListener('pointerup',end);target.addEventListener('pointercancel',end);target.addEventListener('lostpointercapture',end);
 target.addEventListener('keydown',e=>{
  if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','+','=','-'].includes(e.key)){
   e.preventDefault();
   if(e.key==='Home')resetOrbit(state);
   if(e.key==='ArrowLeft')move(20,0);if(e.key==='ArrowRight')move(-20,0);
   if(e.key==='ArrowUp')move(0,-20);if(e.key==='ArrowDown')move(0,20);
   if(['+','='].includes(e.key))zoom(1.09);if(e.key==='-')zoom(.92);
  }
 });
 if(!target.hasAttribute('tabindex'))target.tabIndex=0;
}
