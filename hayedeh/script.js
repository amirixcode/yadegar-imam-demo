'use strict';
document.documentElement.classList.add('js');
const q=(s,r=document)=>r.querySelector(s), qa=(s,r=document)=>[...r.querySelectorAll(s)];
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
const audio=q('#audio'), dialog=q('#audioDialog'), root=document.documentElement;
const tracks={
  tribute:{title:'موسیقی یادبود',detail:'موسیقی بی‌کلام اختصاصی',src:'assets/tribute.mp3'},
  azadeh:{title:'آزاده',detail:'بانو هایده',src:null},
  soghati:{title:'سوغاتی',detail:'بانو هایده',src:null},
  shab:{title:'شب عشق',detail:'بانو هایده',src:null},
  bahar:{title:'بهار بهار',detail:'بانو هایده',src:null},
  eykhoda:{title:'ای خدا',detail:'بانو هایده',src:null}
};
const sceneTracks={home:'shab',story:'azadeh',exile:'bahar',voice:'shab',works:'soghati',farewell:'eykhoda'};
// Two independent decks are mixed with an equal-power crossfade.
// AudioContext gains work on iOS, where element.volume may not be adjustable.
const decks=[audio,q('#audioNext')].map(el=>({el,id:null,gain:null,level:0}));
let activeDeck=0,currentTrack='tribute',activeScene='home',enabled=false,manualSelection=null,
 audioCtx=null,analyser=null,frequencyData=null,masterGain=null,toastTimer,transitionSerial=0,
 fadeFrame=0,masterVolume=.65,localFiles={},pendingTrack=null,isFading=false,queuedChange=null,primed=false,
 autoplayAttempted=false,autoplayWaiting=false;
// Keep scene changes responsive while preserving a short, audible blend.
const FADE_MS=420;
decks[0].el.src=tracks.tribute.src;decks[0].el.loop=true;decks[0].id='tribute';decks[0].level=1;
decks[1].el.src=tracks.tribute.src;decks[1].el.loop=true;
decks.forEach(d=>d.el.volume=Math.min(1,d.level*masterVolume));
const isPlaying=()=>decks.some(d=>!d.el.paused&&!d.el.ended);
const currentAudio=()=>decks[activeDeck].el;
function toast(message){const el=q('#toast');el.textContent=message;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),3700)}
const preloadedSources=new Map();let sitePrepared=false;
function sourceFor(id){return localFiles[id]?.url||preloadedSources.get(id)||tracks[id]?.src||null}
function setBootProgress(value,status){
 const bar=q('#bootBar'),percent=q('#bootPercent'),label=q('#bootStatus');
 if(bar)bar.style.width=Math.max(0,Math.min(100,value))+'%';
 if(percent)percent.textContent=Math.round(value).toLocaleString('fa-IR')+'٪';
 if(label&&status)label.textContent=status;
}
async function prepareSite(){
 if(sitePrepared)return;sitePrepared=true;
 const preloader=q('#sitePreloader');if(!preloader)return;
 document.body.setAttribute('aria-busy','true');
 const audioItems=Object.entries(tracks).filter(([,track])=>typeof track.src==='string').map(([id,track])=>({type:'audio',id,url:track.src,label:'آماده‌سازی موسیقی '+track.title}));
 const imageUrls=['assets/stage.webp',...qa('img').map(img=>img.currentSrc||img.src)].filter(Boolean).filter((url,i,all)=>all.indexOf(url)===i);
 const imageItems=imageUrls.map(url=>({type:'image',url,label:'آماده‌سازی تصویر صحنه'}));
 const items=[...audioItems,...imageItems];let done=0;const total=Math.max(1,items.length);
 setBootProgress(4,'در حال آماده‌سازی سالن');
 const jobs=items.map(async item=>{
  try{
   const response=await fetch(item.url,{cache:'force-cache'});if(!response.ok)throw new Error('preload failed');
   if(item.type==='audio'){const blob=await response.blob();if(blob.size)preloadedSources.set(item.id,URL.createObjectURL(blob));}
  }catch(_){ }
  done++;setBootProgress(6+(done/total)*88,item.label);
 });
 await Promise.race([Promise.allSettled(jobs),new Promise(resolve=>setTimeout(resolve,12000))]);
 setBootProgress(100,'همه‌چیز آماده است');
 const enterButton=q('#enterConcert');
 if(enterButton){
  enterButton.disabled=false;enterButton.classList.add('is-ready');
  await new Promise(resolve=>enterButton.addEventListener('click',()=>{
   // The entrance button is the first trusted user gesture. Start the audio
   // directly here so Safari/iOS and stricter autoplay policies do not drop it.
   enterButton.disabled=true;enterButton.classList.remove('is-ready');setBootProgress(100,'در حال ورود به کنسرت');
   autoplayAttempted=true;autoplayWaiting=false;enabled=true;
   toggleSound();
   resolve();
  },{once:true}));
 }else await new Promise(resolve=>setTimeout(resolve,260));
 preloader.classList.add('is-leaving');document.body.removeAttribute('aria-busy');
 setTimeout(()=>preloader.remove(),800);
}
const warmers=new Map();
function warmAvailableTracks(){
 for(const id of Object.keys(tracks)){
  const src=sourceFor(id);if(!src||warmers.has(id))continue;
  const el=new Audio();el.preload='auto';el.muted=true;el.src=src;warmers.set(id,el);el.load();
 }
}
function startFor(id,duration){
 // An explicitly authored cue takes precedence; otherwise leap into the song.
 const authored=localFiles[id]?null:tracks[id].startAt;
 if(id==='tribute')return 0;
 if(Number.isFinite(authored)){
  if(!Number.isFinite(duration))return Math.max(0,authored);
  return Math.min(Math.max(0,authored),Math.max(0,duration-12));
 }
 if(!Number.isFinite(duration)||duration<25)return 0;
 const cue=Number.isFinite(authored)?authored:duration*.30;
 return Math.min(Math.max(0,cue),Math.max(0,duration-12));
}
function setLevel(d,level){
 d.level=Math.max(0,Math.min(1,level));
 if(d.gain&&audioCtx){d.gain.gain.setValueAtTime(d.level,audioCtx.currentTime);d.el.volume=1}
 else d.el.volume=Math.min(1,d.level*masterVolume);
}
function primeSpare(){
 if(primed)return;primed=true;
 const spare=decks[1-activeDeck];setLevel(spare,0);
 spare.el.play().then(()=>{if(!pendingTrack&&spare!==decks[activeDeck])spare.el.pause()}).catch(()=>{});
}
function setMasterVolume(v){
 masterVolume=Math.max(0,Math.min(1,v));
 if(masterGain&&audioCtx)masterGain.gain.setValueAtTime(masterVolume,audioCtx.currentTime);
 else decks.forEach(d=>d.el.volume=d.level*masterVolume);
}
async function connectAnalyser(){
 try{
  if(!audioCtx){
    const Ctx=window.AudioContext||window.webkitAudioContext;if(!Ctx)return;
    audioCtx=new Ctx();masterGain=audioCtx.createGain();masterGain.gain.value=masterVolume;
    analyser=audioCtx.createAnalyser();analyser.fftSize=256;analyser.smoothingTimeConstant=.86;
    decks.forEach(d=>{const source=audioCtx.createMediaElementSource(d.el);d.gain=audioCtx.createGain();d.gain.gain.value=d.level;source.connect(d.gain);d.gain.connect(masterGain);d.el.volume=1});
    masterGain.connect(analyser);analyser.connect(audioCtx.destination);frequencyData=new Uint8Array(analyser.frequencyBinCount);
  }
  if(audioCtx.state==='suspended')await audioCtx.resume();
 }catch(e){}
}
function updateUploadRows(){
  const target=q('#uploadRows');target.replaceChildren();
  for(const [id,track] of Object.entries(tracks)){
    if(id==='tribute')continue;
    const row=document.createElement('div');row.className='uploadRow';
    const meta=document.createElement('div'), label=document.createElement('strong'), sub=document.createElement('small'), input=document.createElement('input'), button=document.createElement('label');
    label.textContent=track.title;sub.textContent=localFiles[id]?.name||(track.src?'آمادهٔ پخش':'هنوز فایلی انتخاب نشده');meta.append(label,sub);
    input.type='file';input.accept='audio/*,.mp3,.wav,.m4a,.aac,.ogg,.flac';input.id='file-'+id;
    button.htmlFor=input.id;button.textContent=sourceFor(id)?'تغییر فایل':'انتخاب فایل';
    input.addEventListener('change',()=>{
      const file=input.files?.[0];if(!file)return;
      if(!file.type.startsWith('audio/')&&!/\.(mp3|wav|m4a|aac|ogg|flac|aiff)$/i.test(file.name)){toast('لطفاً یک فایل صوتی انتخاب کنید.');return}
      if(localFiles[id])URL.revokeObjectURL(localFiles[id].url);
      localFiles[id]={url:URL.createObjectURL(file),name:file.name};sub.textContent=file.name;button.textContent='تغییر فایل';
      updateTrackAvailability();toast('فایل '+track.title+' آمادهٔ پخش است.');
      if(manualSelection===id){manualSelection=null;dialog.close();selectTrack(id,true,true)}
      else if(sceneTracks[activeScene]===id&&enabled&&q('#autoMusic').checked)selectTrack(id,true,true);
    });
    row.append(meta,input,button);target.append(row);
  }
}
function updateTrackAvailability(){qa('[data-track]').forEach(el=>{const id=el.dataset.track;el.classList.toggle('available',!!sourceFor(id));el.setAttribute('aria-label',tracks[id].title+(sourceFor(id)?'، پخش':'، افزودن فایل صوتی'))})}
fetch('tracks.json',{cache:'no-store'}).then(r=>r.ok?r.json():{}).then(async files=>{
 for(const [id,item] of Object.entries(files)){
  if(!tracks[id])continue;
  const path=typeof item==='string'?item:item?.src;
  if(typeof path==='string'&&path.startsWith('assets/')){
   tracks[id].src=path;
   if(typeof item==='object'&&Number.isFinite(item.startAt))tracks[id].startAt=item.startAt;
  }
 }
 updateUploadRows();updateTrackAvailability();
 if(enabled&&q('#autoMusic').checked&&desiredTrack()!==currentTrack)selectTrack(desiredTrack(),true);
 await prepareSite();startMusicOnEntry();
}).catch(async()=>{await prepareSite();startMusicOnEntry()});
updateUploadRows();updateTrackAvailability();
function updateUI(){
 const playing=isPlaying();
 document.body.classList.toggle('playing',playing);
 qa('[data-sound-toggle]').forEach(b=>b.setAttribute('aria-label',playing?'توقف موسیقی':'فعال کردن موسیقی'));
 const text=q('.soundText');if(text)text.textContent=playing?'توقف موسیقی':'فعال کردن صدا';
 q('#dockTitle').textContent=tracks[currentTrack].title;
 q('#dockSub').textContent=tracks[currentTrack].detail;
 q('#recordTitle').textContent=tracks[currentTrack].title;
 q('#recordSubtitle').textContent=tracks[currentTrack].detail;
 qa('[data-track]').forEach(b=>b.classList.toggle('active',b.dataset.track===currentTrack));
 q('#recordPlay').setAttribute('aria-label',playing?'توقف موسیقی':'پخش موسیقی');
}
function desiredTrack(scene=activeScene){const id=sceneTracks[scene];return sourceFor(id)?id:'tribute'}
function entryTrack(){return sourceFor('shab')?'shab':sourceFor('azadeh')?'azadeh':'tribute'}
async function startMusicOnEntry(){
 if(autoplayAttempted||isPlaying()||pendingTrack)return;
 autoplayAttempted=true;enabled=true;
 const ok=await selectTrack(entryTrack(),true,true);
 if(!ok||!isPlaying()){
  enabled=false;autoplayWaiting=true;
  toast('برای فعال شدن موسیقی، یک‌بار صفحه را لمس یا اسکرول کنید.');
 }
}
async function resumeBlockedEntryMusic(){
 if(!autoplayWaiting||isPlaying())return;
 autoplayWaiting=false;enabled=true;
 warmAvailableTracks();
 const ok=await selectTrack(entryTrack(),true,true);
 if(!ok||!isPlaying()){autoplayWaiting=true;enabled=false}
 else q('#toast').classList.remove('show');
}
function resumeFromUserGesture(event){
 if(event.type!=='scroll'&&event.target?.closest?.('button,a,input,label,dialog'))return;
 resumeBlockedEntryMusic();
}
['pointerdown','touchstart','keydown','scroll'].forEach(type=>window.addEventListener(type,resumeFromUserGesture,{passive:true}));
function cancelFade(){
 transitionSerial++;cancelAnimationFrame(fadeFrame);pendingTrack=null;queuedChange=null;isFading=false;return transitionSerial;
}
function stopMusic(){
 enabled=false;cancelFade();
 decks.forEach((d,i)=>{d.el.pause();setLevel(d,i===activeDeck?1:0)});
 updateUI();
}
function loadDeck(d,id,src,serial){
 return new Promise((resolve,reject)=>{
  const el=d.el;let done=false,timer;
  const finish=(error)=>{if(done)return;done=true;clearTimeout(timer);el.removeEventListener('loadedmetadata',ready);el.removeEventListener('error',failed);error?reject(error):resolve()};
  const ready=()=>{if(serial===transitionSerial){try{el.currentTime=startFor(id,el.duration)}catch(_){}}finish()};
  const failed=()=>finish(new Error('media error'));
  el.pause();d.id=id;el.loop=id==='tribute';el.preload='auto';el.src=src;el.addEventListener('loadedmetadata',ready);el.addEventListener('error',failed);
  timer=setTimeout(()=>finish(new Error('media timeout')),9000);el.load();
  // Queue the authored cue before metadata arrives so streaming can begin there.
  try{const cue=startFor(id,NaN);if(cue>0)el.currentTime=cue}catch(_){ }
  if(el.readyState>=1)ready();
 });
}
function crossfade(from,to,serial){
 isFading=true;const start=performance.now(),fromLevel=from.level,toLevel=to.level;
 // Equal-power curves ensure the center of the blend doesn't sound abruptly quiet.
 function frame(now){
  if(serial!==transitionSerial)return;
  const t=Math.min(1,(now-start)/FADE_MS),eased=t*t*(3-2*t);
  setLevel(from,fromLevel*Math.cos(eased*Math.PI/2));
  setLevel(to,toLevel+(1-toLevel)*Math.sin(eased*Math.PI/2));
  if(t<1)fadeFrame=requestAnimationFrame(frame);
  else{from.el.pause();setLevel(from,0);setLevel(to,1);pendingTrack=null;isFading=false;updateUI();const next=queuedChange;queuedChange=null;if(next&&enabled&&next.id!==currentTrack)selectTrack(next.id,next.play,next.force)}
 }
 fadeFrame=requestAnimationFrame(frame);
}
async function selectTrack(id,play=false,force=false){
 const src=sourceFor(id);if(!src){manualSelection=id;openDialog();toast('فایل «'+tracks[id].title+'» هنوز اضافه نشده است.');return false}
 if(isFading){queuedChange=id===currentTrack?null:{id,play,force};return true}
 if(id===pendingTrack&&!force)return true;
 if(id===currentTrack&&!force){
  if(play){
   enabled=true;
   // Cancel an obsolete preload if the user scrolls back to the currently audible song.
   if(pendingTrack&&pendingTrack!==id){cancelFade();decks.forEach((d,i)=>{if(i!==activeDeck){d.el.pause();setLevel(d,0)}else setLevel(d,1)})}
   if(currentAudio().paused){try{const p=currentAudio().play();const graph=connectAnalyser();primeSpare();await graph;await p}catch(err){enabled=false;toast('برای شروع پخش، دوباره دکمهٔ پخش را بزنید.')}}
  }updateUI();return true;
 }
 if(play)enabled=true;
 const serial=cancelFade();pendingTrack=id;
 const from=decks[activeDeck],targetIndex=1-activeDeck,to=decks[targetIndex],wasPlaying=!from.el.paused;
 // If a third track is requested mid-blend, retain the current deck at its current level.
 to.el.pause();setLevel(to,0);
 try{
  const graph=play?connectAnalyser():Promise.resolve();
  const loaded=loadDeck(to,id,src,serial);loaded.catch(()=>{});
  // Start the muted incoming deck immediately inside the user gesture, then wait for its cue.
  const playing=play?to.el.play():Promise.resolve();
  // Do not hold the visible transition hostage to the full metadata round-trip.
  // The queued cue above is applied again when metadata arrives.
  await Promise.all([playing,graph]);
  if(serial!==transitionSerial||(!enabled&&play)){if(to.id===id&&activeDeck!==targetIndex)to.el.pause();return false}
  activeDeck=targetIndex;currentTrack=id;updateUI();
  if(play&&wasPlaying)crossfade(from,to,serial);
  else{from.el.pause();setLevel(from,0);setLevel(to,1);pendingTrack=null}
  return true;
 }catch(err){
  if(serial===transitionSerial){pendingTrack=null;to.el.pause();setLevel(to,0);setLevel(from,1);if(!isPlaying())enabled=false;toast('پخش فایل ممکن نشد؛ دوباره تلاش کنید.');updateUI()}
  return false;
 }
}
async function toggleSound(){
 if(isPlaying()||pendingTrack){stopMusic();return}
 enabled=true;
 warmAvailableTracks();
 if(q('#autoMusic').checked&&desiredTrack()!==currentTrack){await selectTrack(desiredTrack(),true);return}
 try{setLevel(decks[activeDeck],1);const p=currentAudio().play();const graph=connectAnalyser();primeSpare();await graph;await p}catch(err){enabled=false;toast('پخش فعال نشد؛ دوباره تلاش کنید.')}
 updateUI();
}
function playScene(scene){enabled=true;warmAvailableTracks();selectTrack(desiredTrack(scene),true)}
qa('[data-sound-toggle]').forEach(btn=>btn.addEventListener('click',toggleSound));
q('#recordPlay').addEventListener('click',toggleSound);
qa('[data-play-scene]').forEach(btn=>btn.addEventListener('click',()=>playScene(btn.dataset.playScene)));
qa('[data-track]').forEach(btn=>btn.addEventListener('click',()=>{manualSelection=btn.dataset.track;if(sourceFor(manualSelection)){const id=manualSelection;manualSelection=null;if(currentTrack===id&&isPlaying())stopMusic();else selectTrack(id,true)}else selectTrack(manualSelection)}));
function leaveTheater(){document.body.classList.remove('in-theater');q('#home').classList.remove('theater-mode');q('#startExperience').focus({preventScroll:true})}
q('#startExperience').addEventListener('click',()=>{enabled=true;selectTrack(desiredTrack('home'),true);const view=q('#home');if(view.classList.contains('webgl-active')){view.classList.add('theater-mode');document.body.classList.add('in-theater');q('#stageReset').click();q('#leaveTheater').focus({preventScroll:true})}else q('#story').scrollIntoView({behavior:reduceMotion?'instant':'smooth'})});
q('#leaveTheater').addEventListener('click',leaveTheater);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&document.body.classList.contains('in-theater'))leaveTheater()});
const openDialog=()=>{updateUploadRows();if(!dialog.open){if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','')}};
q('#openAudio').addEventListener('click',()=>{manualSelection=null;openDialog()});q('#dockSettings').addEventListener('click',()=>{manualSelection=null;openDialog()});
q('#closeDialog').addEventListener('click',()=>dialog.close());
dialog.addEventListener('click',e=>{if(e.target===dialog){const b=dialog.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dialog.close()}});
q('#autoMusic').addEventListener('change',()=>{if(q('#autoMusic').checked&&enabled)selectTrack(desiredTrack(),true)});
q('#volume').addEventListener('input',e=>setMasterVolume(+e.target.value));
q('#seek').addEventListener('input',e=>{const el=currentAudio();if(Number.isFinite(el.duration))el.currentTime=el.duration*(+e.target.value/1000)});
decks.forEach(d=>{
 d.el.addEventListener('timeupdate',()=>{if(d.el===currentAudio()&&Number.isFinite(d.el.duration)&&d.el.duration>0)q('#seek').value=Math.round(d.el.currentTime/d.el.duration*1000)});
 d.el.addEventListener('play',updateUI);d.el.addEventListener('pause',updateUI);
 d.el.addEventListener('ended',()=>{if(d.el===currentAudio()){if(enabled&&d.id!=='tribute'){selectTrack('tribute',true)}else{enabled=false;updateUI()}}});
});

const nav=q('#nav'), navToggle=q('#navToggle');
navToggle.addEventListener('click',()=>{const open=nav.classList.toggle('open');navToggle.setAttribute('aria-expanded',String(open))});
qa('#nav a').forEach(x=>x.addEventListener('click',()=>{nav.classList.remove('open');navToggle.setAttribute('aria-expanded','false')}));
// Stage and gallery use independent 3D perspective layers.
const stage=q('#stageScene'), hero=q('#home'), portrait=q('#portraitFrame'), record=q('#recordStage');
if(!reduceMotion){
 hero.addEventListener('pointermove',e=>{const r=hero.getBoundingClientRect();root.style.setProperty('--mx',((e.clientX-r.left)/r.width-.5)*36+'px');root.style.setProperty('--my',((e.clientY-r.top)/r.height-.5)*24+'px')});
 hero.addEventListener('pointerleave',()=>{root.style.setProperty('--mx','0px');root.style.setProperty('--my','0px')});
 const tilt=(el,max,propX,propY)=>{el.addEventListener('pointermove',e=>{const b=el.getBoundingClientRect(),x=(e.clientX-b.left)/b.width,y=(e.clientY-b.top)/b.height;el.style.setProperty(propX,(.5-y)*max+'deg');el.style.setProperty(propY,(x-.5)*max+'deg');el.style.setProperty('--lightX',x*100+'%');el.style.setProperty('--lightY',y*100+'%')});el.addEventListener('pointerleave',()=>{el.style.removeProperty(propX);el.style.removeProperty(propY)})};
 tilt(portrait,18,'--rx','--ry');tilt(record,20,'--recordRX','--recordRY');
}
function flipPortrait(){const state=portrait.classList.toggle('flipped');portrait.setAttribute('aria-pressed',String(state))}
portrait.addEventListener('click',flipPortrait);portrait.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();flipPortrait()}});
const heroFace=q('#heroFace');let heroLocked=false,heroHover=false;
function refreshHeroFace(){hero.classList.toggle('alt-view',heroLocked||heroHover);heroFace.setAttribute('aria-pressed',String(heroLocked))}
heroFace.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'){heroHover=true;refreshHeroFace()}});
heroFace.addEventListener('pointerleave',()=>{heroHover=false;refreshHeroFace()});
heroFace.addEventListener('click',()=>{heroLocked=!heroLocked;refreshHeroFace()});
const sleeve=q('.recordSleeve');
function flipSleeve(){const state=sleeve.classList.toggle('flipped');sleeve.setAttribute('aria-pressed',String(state))}
sleeve.addEventListener('click',flipSleeve);sleeve.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();flipSleeve()}});

const reveals=qa('.reveal');if('IntersectionObserver' in window&&!reduceMotion){
 const observer=new IntersectionObserver(entries=>{entries.forEach(e=>{if(e.isIntersecting){e.target.classList.add('visible');observer.unobserve(e.target)}})},{threshold:.08,rootMargin:'0px 0px -15px 0px'});
 reveals.forEach(x=>observer.observe(x));
}else reveals.forEach(x=>x.classList.add('visible'));
const scenes=qa('.scene');let queued=false, sceneTimeout;
function updateScroll(){
 queued=false;const y=window.scrollY,view=window.innerHeight,docHeight=document.documentElement.scrollHeight-view;
 q('#progress').style.width=(docHeight>0?Math.min(100,y/docHeight*100):0)+'%';
 q('#header').classList.toggle('scrolled',y>45);
 root.style.setProperty('--sy',Math.min(y,view)+'px');
 for(const [sel,key] of [['#voice','--voiceY'],['#farewell','--farewellY']]){const r=q(sel).getBoundingClientRect();root.style.setProperty(key,Math.max(-90,Math.min(90,(r.top-view*.2)*-.12))+'px')}
 const center=view*.42;let best=scenes[0],bestDistance=Infinity;
 for(const s of scenes){const b=s.getBoundingClientRect();if(b.top<=center&&b.bottom>=center){const distance=Math.abs((b.top+b.bottom)/2-center);if(distance<bestDistance){best=s;bestDistance=distance}}}
 const next=best.dataset.scene;
 if(next!==activeScene){
   activeScene=next;const navId=next==='exile'?'story':best.id;
   qa('#nav a').forEach(a=>a.classList.toggle('active',a.hash==='#'+navId));
   clearTimeout(sceneTimeout);
  if(enabled&&q('#autoMusic').checked){sceneTimeout=setTimeout(()=>{if(enabled){const id=desiredTrack();if(id!==currentTrack||pendingTrack&&pendingTrack!==id||queuedChange&&queuedChange.id!==id)selectTrack(id,true)}},45)}
 }
}
window.addEventListener('scroll',()=>{if(!queued){queued=true;requestAnimationFrame(updateScroll)}},{passive:true});window.addEventListener('resize',updateScroll);updateScroll();updateUI();
// Projected depth particles, with nearer particles moving and growing faster.
function particleField(canvas,count){
 const ctx=canvas.getContext('2d');if(!ctx||reduceMotion)return;
 let w,h,ratio,particles=[];
 const create=()=>({x:(Math.random()-.5)*1.5,y:(Math.random()-.5)*1.2,z:Math.random()*.85+.15,v:Math.random()*.0007+.00015,phase:Math.random()*6.28});
 function resize(){const b=canvas.getBoundingClientRect();ratio=Math.min(devicePixelRatio||1,2);w=b.width;h=b.height;canvas.width=Math.max(1,w*ratio);canvas.height=Math.max(1,h*ratio);ctx.setTransform(ratio,0,0,ratio,0,0)}
 resize();window.addEventListener('resize',resize);
 particles=Array.from({length:count},create);
 let frame=0;function draw(){
  if(!document.hidden){ctx.clearRect(0,0,w,h);for(const p of particles){p.z-=p.v;p.y-=.00005;if(p.z<.12||p.y<-.65){Object.assign(p,create(),{z:1})}const px=w*.5+p.x*w*.34/p.z,py=h*.47+p.y*h*.42/p.z,r=Math.min(2.1,.38/p.z),alpha=Math.min(.65,.13/p.z)*(.7+.3*Math.sin(frame*.018+p.phase));ctx.beginPath();ctx.fillStyle='rgba(232,181,114,'+alpha+')';ctx.arc(px,py,r,0,Math.PI*2);ctx.fill()}frame++}
  requestAnimationFrame(draw)
 }draw()
}
particleField(q('#dust'),95);
const voiceCanvas=q('#voiceCanvas'),vctx=voiceCanvas.getContext('2d');let vw=0,vh=0,vt=0;
function resizeVoice(){const b=voiceCanvas.getBoundingClientRect(),d=Math.min(devicePixelRatio||1,2);vw=b.width;vh=b.height;voiceCanvas.width=Math.max(1,vw*d);voiceCanvas.height=Math.max(1,vh*d);vctx.setTransform(d,0,0,d,0,0)}
if(vctx&&!reduceMotion){resizeVoice();window.addEventListener('resize',resizeVoice);function drawVoice(){if(!document.hidden){vctx.clearRect(0,0,vw,vh);if(analyser&&frequencyData)analyser.getByteFrequencyData(frequencyData);const bars=68,span=vw*.44,base=vh*.82,start=vw*.055;for(let i=0;i<bars;i++){let amount=analyser&&frequencyData&&isPlaying()?frequencyData[Math.floor(i*frequencyData.length/bars)]/255:.09+.05*Math.sin(i*.62+vt*.022);const height=7+amount*vh*.2*(.68+.32*Math.sin(i*Math.PI/bars));vctx.strokeStyle='rgba(208,169,108,'+(.15+amount*.5)+')';vctx.lineWidth=1.5;vctx.beginPath();vctx.moveTo(start+i*span/bars,base-height/2);vctx.lineTo(start+i*span/bars,base+height/2);vctx.stroke()}vt++}requestAnimationFrame(drawVoice)}drawVoice()}
