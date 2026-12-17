import {previewMoment} from './details.js';
import {useScenePhoto,frameFocus} from './images.js';
import {makeAtmosphere} from './atmosphere.js';
const $=id=>document.getElementById(id);
const clamp=n=>Math.min(1,Math.max(0,n));
const ease=n=>clamp(n)**2*(3-2*clamp(n));
const reduce=matchMedia('(prefers-reduced-motion:reduce)');
const directions={
 royal:[.57,.43,1.10],dunes:[.52,.46,1.065],beach:[.5,.5,1.04],boat:[.58,.51,1.075],
 wada:[.58,.50,1.12],valley:[.59,.43,1.055],'valley-temple':[.50,.48,1.035],lake:[.54,.46,1.075],
 'jaipur-courtyard':[.54,.33,1.069]
};
function sparkle(ctx,x,y,r,color,opacity){
 ctx.globalAlpha=opacity;ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(x,y,r,r*.26,0,0,Math.PI*2);ctx.fill();
}
// Coordinates are in the original photograph. Restrict the wave crests to the open water.
function beach(ctx,t){
 ctx.save();ctx.beginPath();ctx.moveTo(0,334);ctx.lineTo(528,334);ctx.lineTo(505,416);ctx.lineTo(0,498);ctx.closePath();ctx.clip();
 for(let wave=0;wave<6;wave++){
  const f=(wave/6+t*.085)%1;
  for(let x=0;x<535;x+=2){
   const depth=151-.139*x,angle=.023*x-t*.91+wave;
   const y=334+depth*f+Math.sin(angle)*2.2+Math.sin(x*.124+t*.64)*1.2;
   const opacity=Math.sin(f*Math.PI)**1.6*(.17+.14*Math.sin(angle+.6));
   sparkle(ctx,x,y,2.9+Math.sin(x*.23+t), '#fff9e6',opacity);
   sparkle(ctx,x,y+2+3*Math.sin(x*.37+t),1.7,'#ffe4c1',opacity*.67);
   if(f>.5)sparkle(ctx,x,y-2.4,2.6,'#483644',opacity*.62);
  }
 }
 for(let i=0;i<90;i++){
  const a=Math.sin(i*237.9),b=Math.sin(i*597.3);
  sparkle(ctx,258+a*63+Math.sin(t*.83+i)*6,345+Math.abs(b)*106,2+Math.abs(a)*4,'#fff3b1',Math.max(0,Math.sin(t*1.83+i*5))*.58);
 }
 for(let front=0;front<3;front++){
  const age=(t*.109+front/3)%1;
  const faded=Math.sin(age*Math.PI);
  ctx.globalAlpha=.28*faded;
  ctx.lineWidth=.8+age*1.9;ctx.strokeStyle='#fff1db';
  ctx.beginPath();
  for(let x=0;x<530;x+=2){
   const y=380+age*99-x*(.074+age*.06)+Math.sin(x*.031+t*1.15)*3.4+Math.sin(x*.084+t*1.96)*1.9+Math.cos(x*.19+t)*.83;
   if(x===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
  }
  ctx.stroke();
 }
 ctx.restore();
}
function environment(ctx,n,t,p){
 ctx.save();ctx.scale(ctx.canvas.width/1254,ctx.canvas.height/624);
 if(n==='beach')beach(ctx,t);
 if(n==='boat'||n==='lake'){
  const house=n==='boat';
  for(let i=0;i<85;i++){
   const x=(i*193.2+t*(house?8:3.5))%(house?1254:525);
   const y=house?545+(i*69.6)%76:405+(i*23.6)%83;
   sparkle(ctx,x,y+Math.sin(i+t)*1.4,2+5*(1+Math.sin(t*.61+i)),'#f8dfb2',.23*(1+Math.cos(t*1.56+i*3)));
  }
 }
 if(n==='royal'||n==='jaipur-courtyard'||n==='wada'){
  const rose=n==='royal',yellow=n==='wada';
  for(let i=0;i<(rose?24:13);i++){
   const depth=.32+(i*19%30)/30;
   const f=(i*.117+t*(yellow?.057:.044)*depth+p*.3)%1;
   const x=(i*287.6+92)%1254+Math.sin(f*8+i)*36;
   ctx.save();ctx.translate(x,f*680-38);ctx.rotate(i+f*6);
   ctx.globalAlpha=Math.min(.85,Math.sin(f*Math.PI)*1.8)*depth*.86;
   ctx.fillStyle=yellow?'#f7b332':rose?(i%3?'#a9233c':'#f39390'):'#ffbea2';
   ctx.beginPath();ctx.ellipse(0,0,4*depth,(1.35+Math.sin(t*1.4+i))*depth,.28,0,Math.PI*2);ctx.fill();ctx.restore();
  }
 }
 if(n==='dunes'){
  for(let i=0;i<115;i++){
   const x=(i*123.33+t*(16+i%20))%1254;
   sparkle(ctx,x,515+(i*13.65)%102+Math.sin(t*.9+i)*3,1.84,'#ffde9d',.16+.14*Math.sin(i*2+t*.7));
  }
 }
 if(n==='valley'||n==='valley-temple'){
  for(let i=0;i<4;i++){
   const x=200+Math.sin(t*.05+i)*210+i*90;ctx.save();ctx.translate(x,195+i*30);ctx.scale(1,.16);
   const glow=ctx.createRadialGradient(0,0,6,0,0,280);
   glow.addColorStop(0,'rgba(237,242,247,.16)');glow.addColorStop(1,'rgba(237,242,247,0)');ctx.fillStyle=glow;ctx.fillRect(-280,-280,560,560);ctx.restore();
  }
 }
 ctx.restore();
}
import {createScore} from './score.js';
import {moments,choose,decisions} from './decisions.js';
export function createExperience(stage,changed){
 const section=$('journey'),world=$('scene-world'),caption=stage.querySelector('.stage-caption');
 const score=createScore($('sound'));
 let preloaded,story,scene,atmosphere,art,ctx,progress=0,visible=false,chapter=-1,frame=0,photo,sequenceId=0;
 let start=0,clock=0,prev=0,mx=0,my=0,lookX=0,lookY=0;
 const targets=[0,.5,.99];
 function go(i){
  const top=scrollY+section.getBoundingClientRect().top;
  if(reduce.matches||section.offsetHeight<=stage.offsetHeight+1)update(targets[i]);
  window.scrollTo({top:top+targets[i]*Math.max(0,section.offsetHeight-stage.offsetHeight),behavior:reduce.matches?'instant':'smooth'});
 }
 const buttons=moments.map(({title},i)=>{
  const b=document.createElement('button');b.textContent=title;b.type='button';
  b.addEventListener('click',()=>go(i));$('chapter-nav').append(b);return b;
 });
 function markChoices(){
  previewMoment(chapter);
  for(const [i,b] of buttons.entries())b.classList.toggle('complete',decisions[i]!==-1);
  [...$('choice-row').children].forEach((el,i)=>el.setAttribute('aria-pressed',String(decisions[chapter]===i)));
 }
 function question(){
  const moment=moments[chapter];
  $('personal-question').textContent=moment.question;
  $('choice-row').replaceChildren(...moment.options.map(([label],i)=>{
   const el=document.createElement('button');el.textContent=label;el.type='button';
   el.onclick=()=>{
    choose(chapter,i);markChoices();changed();
    const detail=moment.options[decisions[chapter]]?.[1];
    $('chapter-text').textContent=detail||story.chapters[chapter][1];
    if(!reduce.matches){
     $('chapter-text').animate([{opacity:.15,transform:'translateY(6px)'},{opacity:1,transform:'none'}],{duration:400});
     if(detail)world.animate([{filter:'brightness(1)'},{filter:'brightness(1.1)'},{filter:'brightness(1)'}],{duration:900});
    }
   };
   return el;
  }));
  markChoices();
  $('next-part').textContent=['See the ceremony','See the celebration','View our day'][chapter];
 }
 $('next-part').addEventListener('click',()=>chapter===2?$('our-day').scrollIntoView({behavior:reduce.matches?'instant':'smooth'}):go(chapter+1));
 function showFrame(name){
  if(name===photo)return;
  photo=name;
  const ticket=++sequenceId;
  atmosphere?.destroy();atmosphere=null;ctx=null;
  const incoming=document.createElement('div');incoming.className='environment';incoming.dataset.scene=name;

  const still=new Image();if(!visible&&!scene)still.loading='lazy';still.decoding='async';still.fetchPriority=visible?'high':'auto';useScenePhoto(still,name);still.className='landscape-frame';still.alt='';

  const [x,y]=directions[name]||[.5,.5];
  frameFocus(still,name,x,y);
  const camera=document.createElement('div');camera.className='camera';camera.append(still);
  const mount=document.createElement('div');mount.className='mount';mount.append(camera);incoming.append(mount);
  const commit=()=>{
   if(ticket!==sequenceId)return;
   const old=scene;scene=incoming;art=camera;
   for(const item of [...world.children])if(item!==old)item.remove();
   world.append(scene);
   if(name.startsWith('regions/')&&!reduce.matches)atmosphere=makeAtmosphere(art,story);
   if(directions[name]){
    const canvas=document.createElement('canvas');canvas.width=1254;canvas.height=624;
    canvas.style.cssText=still.style.cssText;
    ctx=canvas.getContext('2d');art.append(canvas);
   }
   if(old&&visible&&!reduce.matches){
    const anim=incoming.animate([{opacity:0},{opacity:1}],{duration:680,easing:'ease-in-out'});
    anim.onfinish=()=>old.remove();
   }else old?.remove();
  };
  if(scene)still.decode().then(commit,()=>{if(ticket===sequenceId&&name!==story.photo)showFrame(story.photo);});
  else commit();
 }
 function update(value){
  if(!story)return;
  progress=clamp(value);
  const k=progress<.31?0:progress<.69?1:2;
  $('scene-progress').style.transform='scaleX('+progress+')';
  if(k!==chapter){
   chapter=k;const [title,text]=story.chapters[k];
   showFrame(story.frames?.[k]||story.photo);
   stage.dataset.chapter=String(k);
   $('chapter-title').textContent=title;$('chapter-text').textContent=moments[k].options[decisions[k]]?.[1]||text;
   buttons.forEach((b,i)=>{if(i===k)b.setAttribute('aria-current','step');else b.removeAttribute('aria-current');});
   question();score.cue(story.photo,k);
   warm();
   if(!reduce.matches&&visible)caption.animate([{opacity:.2,transform:'translateY(14px)'},{opacity:1,transform:'none'}],{duration:500,easing:'ease-out'});
  }
 }
 function warm(){
  const next=story?.frames?.[chapter+1];
  if(!visible||!next||navigator.connection?.saveData||preloaded?.dataset.name===next)return;
  preloaded=new Image();preloaded.dataset.name=next;preloaded.fetchPriority='low';useScenePhoto(preloaded,next);
 }
 function onScroll(){
  if(reduce.matches)return;
  const rect=section.getBoundingClientRect();
  if(rect.bottom<0||rect.top>innerHeight)return;
  const span=rect.height-stage.offsetHeight;
  if(span>1)update(-rect.top/span);
 }
 function draw(now){
  frame=0;if(!visible||document.hidden||!story||reduce.matches)return;
  frame=requestAnimationFrame(draw);
  if(now-prev<30)return;prev=now;
  if(start)clock+=Math.min(.07,(now-start)*.001);start=now;
  lookX+=(mx-lookX)*.12;lookY+=(my-lookY)*.12;
  const p=ease(progress);
  if(atmosphere)atmosphere.draw(p,clock,lookX,lookY);
  if(!art)return;
  const name=scene.dataset.scene;
  const [x,y,z]=directions[name]||[.5,.5,1.065];
  const bob=name==='boat'?Math.sin(clock*.7)*.15:0;
  const drift=name==='dunes'?Math.sin(clock*.15)*.32:Math.sin(clock*.21)*.24;
  const pos=name.startsWith('places/')?p*1.55:story.frames?ease((progress-[0,.31,.69][chapter])/[.31,.38,.31][chapter]):p;
  const zoom=1.014+Math.min(.038,(z-1)*pos*.6)+.005*Math.sin(clock*.37);
  art.style.transformOrigin=(100*x)+'% '+(100*y)+'%';
  art.style.transform='scale('+zoom+') translate3d('+(lookX*.55+drift)+'%,'+(lookY*.43+bob)+'%,0)';
  if(ctx){ctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height);environment(ctx,name,clock,p);}
 }
 function sync(){
  cancelAnimationFrame(frame);start=0;frame=0;onScroll();
  score.show(visible&&!document.hidden);warm();
  if(visible&&!document.hidden&&!reduce.matches)frame=requestAnimationFrame(draw);
 }
 function setStory(next){
  if(next===story)return;
  chapter=-1;story=next;clock=0;
  stage.classList.remove('clean');$('clean-view').textContent='Hide text';$('clean-view').setAttribute('aria-pressed','false');
  update(0);sync();
 }
 stage.addEventListener('pointermove',e=>{if(e.pointerType!=='mouse')return;mx=(e.clientX/innerWidth-.5)*2;my=(e.clientY/innerHeight-.5)*2;});
 stage.addEventListener('pointerleave',()=>{mx=0;my=0;});
 $('clean-view').addEventListener('click',()=>{
  const clean=stage.classList.toggle('clean');$('clean-view').textContent=clean?'Show text':'Hide text';
  $('clean-view').setAttribute('aria-pressed',String(clean));
 });
 new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync();}).observe(stage);
 window.addEventListener('scroll',onScroll,{passive:true});window.addEventListener('resize',sync);
 document.addEventListener('visibilitychange',sync);reduce.addEventListener('change',sync);
 return {setStory,go};
}
