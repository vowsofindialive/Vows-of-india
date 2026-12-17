import {updateStrip} from './details.js';
import {venueDetails} from './venues.js';
import {usePhoto,frameFocus,useScenePhoto} from './images.js';
import {savedPlaces} from './saved.js';
import {getStory,places} from './places.js';
import {decisions,planLines,moments} from './decisions.js';
import {rituals} from './stories.js';
import {createExperience} from './experience.js';
import {setupPlanner} from './planner.js';

const clamp=n=>Math.min(1,Math.max(0,n));
const $=id=>document.getElementById(id);
const map=$('map-shape').querySelector('svg');
const reduced=matchMedia('(prefers-reduced-motion:reduce)');
const mobile=matchMedia('(max-width:700px)');
const regions=new Map([...map.querySelectorAll('[data-slug]')].map(el=>[
  el.dataset.slug,{name:el.dataset.state,el,x:Number(el.dataset.x),y:Number(el.dataset.y)}
]));
const regionOptions=()=>[...regions].sort((a,b)=>a[1].name.localeCompare(b[1].name)).map(([slug,r])=>new Option(r.name,slug));
$('region-picker').replaceChildren(...regionOptions());
$('brief-region').replaceChildren(...regionOptions());
const picks=[
 ['Palace','rajasthan','jodhpur'],['Desert','rajasthan','desert'],['Beach','goa'],
 ['Backwaters','kerala'],['Mountains','himachal-pradesh'],['Temple','uttarakhand'],
 ['Lakeside','jammu-and-kashmir'],['Courtyard','maharashtra']
];
let shown='',selected='rajasthan',variant='jodhpur',pinned=false,hoverDelay;
let previousName='',returnToAtlas=true;
const saved=savedPlaces({getStory,places,regions,open:(slug,key)=>openWedding(slug,key),plan:(slug,key)=>{
 select(slug,key);
 history.pushState(null,'','#brief');moveTo($('brief'));
}});
const planner=setupPlanner({regions,getStory,saved,onNames:personalize,onChange:(slug,key)=>select(slug,key,false)});
const journey=createExperience($('scene-stage'),()=>planner.update());
function personalize(names){
  previousName=names;
  $('personal').textContent=$('set-names').textContent=names?'Edit your names':'Add your names';
  $('atlas-title').replaceChildren();
  const end=document.createElement('em');
  end.textContent=names?'where will it be?':'yourselves?';
  $('atlas-title').append(names?names+', ':'Where do you see ',end);
  updateKicker();
}
function updateKicker(){
 const story=getStory(selected,variant),label=story.setting;
 saved.sync(selected,variant);
 $('journey-kicker').textContent=[previousName,label].filter(Boolean).join(' · ');
 $('letter-names').textContent=previousName||'Your day together';

 $('memory').placeholder=decisions[2]===1?'Our first dance to the song we met over…':decisions[0]===1?'I’d like my sister to walk in with me…':'A song, a family tradition, a favourite memory…';
 updateStrip();venueDetails(story);
 $('day-line').textContent=story.chapters[1][1];
 $('letter-place').textContent=label;
 usePhoto($('letter-image'),story.photo,'(max-width: 700px) 90vw, 42vw');frameFocus($('letter-image'),story.photo);
 const lines=planLines();




 $('day-moments').replaceChildren(...moments.map((moment,i)=>{
  const el=document.createElement('button');el.type='button';
  const summary=document.createElement('span'),detail=document.createElement('span');
  summary.textContent=moment.title;
  detail.textContent=lines[i]||'Choose a moment';
  el.append(summary,detail);
  if(lines[i]){
   const note=document.createElement('small');note.textContent=moment.options[decisions[i]][1];el.append(note);
  }
  el.onclick=()=>journey.go(i);
  return el;
 }));
}
function showPlaces(){
 const region=regions.get(selected).name;
 $('place-region').textContent=region;
 const dest=$('destinations');
 if(dest.dataset.slug!==selected){
  dest.dataset.slug=selected;
  dest.replaceChildren(...places.get(selected).map(place=>{
   const el=document.createElement('button');
   el.dataset.place=place.key;el.type='button';

   const city=document.createElement('strong'),type=document.createElement('span');
   city.textContent=place.city;type.textContent=place.kind;
   el.append(city,type);
   el.onclick=()=>{
    select(selected,place.key);
    history.replaceState(null,'','#places/'+selected+'/'+place.key);
   };
   return el;
  }));
 }
 const spot=getStory(selected,variant);
 $('spot-name').textContent=spot.city;
 $('spot-description').textContent=spot.chapters[1][1];
 const cover=$('setting-landscape');
 if(cover.dataset.photo!==spot.photo){
  const photo=new Image();photo.alt='';photo.decoding='async';photo.loading='lazy';
  frameFocus(photo,spot.photo);useScenePhoto(photo,spot.photo);
  cover.dataset.photo=spot.photo;
  const previous=cover.lastElementChild;
  cover.replaceChildren(...(previous?[previous,photo]:[photo]));
  if(previous){
   photo.onload=()=>{if(photo===cover.lastElementChild){
    if(!reduced.matches)photo.animate([{opacity:0},{opacity:1}],{duration:470}).onfinish=()=>previous.remove();
    else previous.remove();
   }};
  }
 }
 for(const b of dest.children)b.setAttribute('aria-pressed',String(variant===b.dataset.place));
}
function moveTo(node){
  node.scrollIntoView({behavior:reduced.matches?'instant':'smooth',block:'start'});
}
function button(parent,label,handler){
  const b=document.createElement('button');b.type='button';b.textContent=label;
  b.addEventListener('click',handler);parent.append(b);return b;
}
function svg(tag,attrs={}){
 const el=document.createElementNS('http://www.w3.org/2000/svg',tag);
 for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);
 return el;
}
// Place callouts in the surrounding sea and margins, with a direct route to small states.
const callouts=[
 ['jammu-and-kashmir',133,141,'Kashmir'],['himachal-pradesh',518,187,'Himachal'],
 ['uttarakhand',550,278,'Uttarakhand'],['rajasthan',77,372,'Rajasthan'],
 ['maharashtra',126,668,'Maharashtra'],['goa',124,803,'Goa'],['kerala',215,981,'Kerala'],
 ['assam',788,361,'Assam'],['west-bengal',747,578,'West Bengal'],['tamil-nadu',480,956,'Tamil Nadu']
];
map.setAttribute('viewBox','-95 15 1175 1105');
const labels=new Map();
for(const [slug,x,y,title] of callouts){
 const r=regions.get(slug),side=x<r.x?-1:1;
 const group=svg('g',{'class':'callout','data-choice':slug,'aria-hidden':'true'});
 const path=svg('path',{d:'M'+r.x+' '+r.y+' L'+(x-side*18)+' '+y+' H'+x});
 const ring=svg('circle',{cx:r.x,cy:r.y,r:10});
 const center=svg('circle',{cx:r.x,cy:r.y,r:4});
 const text=svg('text',{x:x+side*9,y:y+8,'text-anchor':side<0?'end':'start'});
 text.textContent=title;group.append(path,ring,center,text);map.append(group);labels.set(slug,group);
}
const activePoint=svg('g',{'class':'active-point','aria-hidden':true});
activePoint.append(svg('circle',{r:20}),svg('circle',{r:10}),svg('circle',{r:4}));map.append(activePoint);
for(const [slug,r] of regions){
 const seed=[...slug].reduce((n,c)=>n+c.charCodeAt(0),0);
 const tones=['#bd8c60','#c89970','#c5a16d','#b38857','#ba875e','#c29466'];
 r.el.style.setProperty('--atlas-land',tones[seed%tones.length]);
}
const chips=picks.map(([name,slug,key])=>button($('featured'),name,()=>{
 select(slug,key||'classic');if(mobile.matches)moveTo($('card-art'));
}));
function preview(slug,key){
 key=getStory(slug,key||(selected===slug?variant:null)).key;
 const code=slug+'/'+key;if(shown===code)return;shown=code;
 const region=regions.get(slug),story=getStory(slug,key);
 for(const [s,r] of regions)r.el.setAttribute('aria-pressed',String(s===slug));
 for(const [s,g] of labels)g.classList.toggle('current',slug===s);
 activePoint.setAttribute('transform','translate('+region.x+' '+region.y+')');
 $('region-picker').value=slug;
 $('card-name').textContent=region.name;
 $('card-name').classList.toggle('long-name',region.name.length>19);
 $('card-zone').textContent=story.setting;
 $('card-blurb').textContent=story.frames&&slug==='rajasthan'?story.chapters[1][1]:story.blurb;
 const image=new Image();if(!$('card-art').firstChild)image.loading='lazy';image.alt=story.setting+' wedding concept';
 usePhoto(image,story.photo,'(max-width: 700px) 95vw, 47vw');frameFocus(image,story.photo);
 const card=$('card-art');
 if(!card.firstChild)card.replaceChildren(image);
 else image.decode().then(()=>{if(shown===code)card.replaceChildren(image);}).catch(()=>{if(shown===code)card.replaceChildren(image);});
 $('card-settings').replaceChildren(...places.get(slug).map(place=>{
  const el=document.createElement('button');
  el.type='button';el.textContent=place.city;
  el.setAttribute('aria-pressed',String(place.key===key));
  el.onclick=()=>select(slug,place.key);
  return el;
 }));
 $('enter').textContent='Experience this wedding';
 chips.forEach((chip,i)=>chip.setAttribute('aria-pressed',String(picks[i][1]===slug&&key===(picks[i][2]||'classic'))));
}
function select(slug,key,lock=true){
 clearTimeout(hoverDelay);
 if(!regions.has(slug))return;
 const story=getStory(slug,key||(selected===slug?variant:null));
 variant=story.key;selected=slug;pinned=lock;
 preview(slug,variant);showPlaces();
 journey.setStory(story,slug);
 if(lock)planner.pick(selected,variant);
 else updateKicker();
}
function openWedding(slug,key){
 select(slug,key);
 const hash='#journey/'+slug+'/'+variant;
 if(location.hash!==hash)history.pushState(null,'',hash);
 journey.go(0);
}
$('step-inside').onclick=()=>openWedding(selected,variant);
function enter(){openWedding(...shown.split('/'));}
$('compare').addEventListener('click',()=>{
 const [slug,key]=shown.split('/');select(slug,key);
 history.pushState(null,'','#places/'+slug+'/'+variant);moveTo($('places'));
});
$('enter').addEventListener('click',enter);
$('card-art').addEventListener('click',enter);
$('plan-scene').addEventListener('click',()=>planner.pick(selected,variant));
const targetSlug=e=>{
 const el=e.target.closest('[data-slug],[data-choice]');return el?.dataset.slug||el?.dataset.choice;
};
map.addEventListener('pointerover',e=>{
 const slug=targetSlug(e);if(!slug||e.pointerType==='touch'||mobile.matches)return;
 clearTimeout(hoverDelay);hoverDelay=setTimeout(()=>preview(slug),85);
});
map.addEventListener('pointerleave',()=>{clearTimeout(hoverDelay);if(pinned&&!map.parentElement.matches(':focus-within'))preview(selected,variant);});
map.addEventListener('focusin',e=>{const slug=targetSlug(e);if(slug)preview(slug);});
map.addEventListener('click',e=>{
 const slug=targetSlug(e);if(!slug)return;select(slug);
 if(mobile.matches)moveTo($('card-art'));
});
map.addEventListener('keydown',e=>{
 if(e.key!=='Enter'&&e.key!==' ')return;
 const slug=targetSlug(e);if(!slug)return;
 e.preventDefault();select(slug);$('enter').focus({preventScroll:true});
});
$('region-picker').addEventListener('change',e=>{
 select(e.target.value);if(mobile.matches)moveTo($('card-art'));
});
select($('brief-region').value,$('brief-setting').value,false);
personalize(planner.names());
function route(){
 const [section,slug,k]=location.hash.slice(1).split('/');
 if(['journey','places'].includes(section)&&regions.has(slug)){select(slug,k||places.get(slug)[0].key);requestAnimationFrame(()=>$(section).scrollIntoView({behavior:'instant'}));}
}
window.addEventListener('hashchange',route);route();

for(const opener of [$('personal'),$('set-names')])opener.addEventListener('click',()=>{
 returnToAtlas=opener===$('personal');
 $('person-one').value=$('first').value;$('person-two').value=$('partner').value;$('personal-modal').showModal();
});
$('names-form').addEventListener('submit',e=>{
 e.preventDefault();$('first').value=$('person-one').value.trim();$('partner').value=$('person-two').value.trim();
 planner.update();$('personal-modal').close();moveTo($(returnToAtlas?'atlas':'places'));
});
$('notes-button').addEventListener('click',()=>$('notes-dialog').showModal());
for(const dialog of document.querySelectorAll('dialog')){
 dialog.querySelector('[data-close]').addEventListener('click',()=>dialog.close());
 dialog.addEventListener('click',e=>{if(e.target===dialog){const b=dialog.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dialog.close();}});
}
const make=(tag,cls,content)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(content)node.textContent=content;return node;};
const goTo=moveTo,motion=reduced;
const cards=[],imageCache=new Map();let currentRitual=-1;
for(const [i,r] of rituals.entries()){
 const article=make('article','ritual-entry');article.id='ritual-'+r.id;
 const thumb=make('img','mobile-ritual');thumb.loading='lazy';thumb.alt=r.alt;usePhoto(thumb,r.id,'100vw');
 const heading=make('h3');const button=make('button',null,r.name);button.type='button';button.addEventListener('click',()=>{activateRitual(i);goTo(article);});heading.append(button);
 const trans=make('p','translation',r.translation),body=make('p',null,r.copy);article.append(thumb,heading,trans,body);$('ritual-chapters').append(article);cards.push(article);
 const choice=make('label');const check=make('input');check.type='checkbox';check.name='ritual';check.value=r.id;choice.append(check,document.createTextNode(r.name));$('ritual-choices').append(choice);
}
function activateRitual(i){
 if(i===currentRitual)return;
 if(currentRitual>=0){cards[currentRitual].classList.remove('on');imageCache.get(currentRitual)?.classList.remove('on');}
 currentRitual=i;cards[i].classList.add('on');const r=rituals[i];$('ritual-plate').dataset.ritual=r.id;
 if(!imageCache.has(i)){const img=make('img','ritual-img');img.decoding='async';img.loading='lazy';usePhoto(img,r.id,'48vw');img.alt=r.alt;document.querySelector('.ritual-photo').append(img);imageCache.set(i,img);}
 imageCache.get(i).classList.add('on');$('ritual-phase').textContent=r.phase;$('ritual-photo-name').textContent=r.name;
}
activateRitual(0);
let scrollFrame=0;
const hero=$("home"),heroArt=hero.querySelector('.hero-landscape'),reader=$('ritual-chapters');
function updateScroll(){
 scrollFrame=0;const y=window.scrollY;
 if(!motion.matches&&y<hero.offsetHeight+40)heroArt.style.transform='translate3d(0,'+(y*.13)+'px,0) scale('+(1+Math.min(.045,y*.000075))+')';

 const span=reader.getBoundingClientRect(),line=window.innerHeight*.43;if(span.top<innerHeight&&span.bottom>0){
  let i=0;for(let n=1;n<cards.length;n++){if(cards[n].getBoundingClientRect().top>line)break;i=n;}activateRitual(i);
  if(!motion.matches){const entry=cards[i].getBoundingClientRect();$('ritual-plate').style.setProperty('--read',clamp((line-entry.top)/entry.height));}
 }
}
function requestUpdate(){if(!scrollFrame)scrollFrame=requestAnimationFrame(updateScroll);}
window.addEventListener('scroll',requestUpdate,{passive:true});window.addEventListener('resize',requestUpdate);motion.addEventListener('change',()=>{heroArt.style.transform='';requestUpdate();});

import {launch} from './launch.js';
launch({planner,openWedding,select,moveTo,regions});
