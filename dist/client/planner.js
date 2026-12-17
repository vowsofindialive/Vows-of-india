import {briefDetails} from './answers.js';
import {itinerary} from './design.js';
import {lookText} from "./design.js";
import {track} from "./metrics.js";
import {planLines} from './decisions.js';
import {places} from './places.js';
import {rituals} from './stories.js';

const $=id=>document.getElementById(id);
const formatDate=(d,zone)=>new Intl.DateTimeFormat('en-GB',{
  dateStyle:'medium',timeStyle:'short',timeZone:zone
}).format(d);
const dateParts=(d,zone)=>Object.fromEntries(
 new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hourCycle:'h23',hour:'2-digit',minute:'2-digit'})
 .formatToParts(d).map(o=>[o.type,o.value])
);
function localStamp(date,zone){
 const p=dateParts(date,zone);
 return p.year+'-'+p.month+'-'+p.day+'T'+p.hour+':'+p.minute;
}
// Resolve the visitor's wall clock time, including daylight saving gaps and overlaps.
export function resolveSlot(stamp,zone){
 const guess=Date.parse(stamp+'Z');
 if(!Number.isFinite(guess))return [];
 const offsets=new Set([-86400000,0,86400000].map(delta=>{
   const utc=guess+delta;
   return Date.parse(localStamp(utc,zone)+'Z')-utc;
 }));
 return [...offsets].map(n=>new Date(guess-n)).filter(d=>localStamp(d,zone)===stamp);
}
export function setupPlanner({regions,getStory,saved,onNames,onChange}){
 const form=$('brief-form'),key='vows-india.wedding-brief.v1';
 let old={};try{old=JSON.parse(localStorage.getItem(key)||'{}')||{};}catch{}
 form.addEventListener('invalid',e=>{const details=e.target.closest('details');if(details)details.open=true;},true);
 const tz=Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC';
 const zones=['Europe/London','America/New_York','America/Chicago','America/Denver','America/Los_Angeles','Asia/Kolkata','UTC'];
 const timeZones=new Set([tz,...zones,...(Intl.supportedValuesOf?.('timeZone')||[])]);
 $('timezone').replaceChildren(...Array.from(timeZones,z=>new Option(z.replaceAll('_',' '),z)));
 $('timezone').value=tz;
 function prepareSettings(region,setting){
  const el=$('brief-setting');
  if(el.dataset.region!==region){
   el.replaceChildren(...places.get(region).map(p=>new Option(p.setting,p.key)));
   el.dataset.region=region;
  }
  el.value=getStory(region,setting).key;
 }
 $('brief-region').value=regions.has(old.region)?old.region:'rajasthan';
 prepareSettings($('brief-region').value,old.setting);
 for(const id of ['month','guests'])if(typeof old[id]==='string')$(id).value=old[id];
 queueMicrotask(()=>{for(const c of form.querySelectorAll('[name="ritual"]'))c.checked=Array.isArray(old.rituals)&&old.rituals.includes(c.value);});
 const names=()=>[$('first').value.trim(),$('partner').value.trim()].filter(Boolean).join(' & ');
 function data(){
  const region=$('brief-region').value,setting=$('brief-setting').value;
  return {region,setting,month:$('month').value,guests:$('guests').value,
    rituals:[...form.querySelectorAll('[name="ritual"]:checked')].map(e=>e.value)};
 }
 let cardURL,cardKey;
 function updatePrint(){
  const d=data(),s=getStory(d.region,d.setting);
  const info=briefDetails(d);
  $('recap-place').textContent=s.setting;
  $('recap-info').textContent=info.summary||'Add dates, guests or traditions if you know them.';
  $('quiz-edits').hidden=!info.group;
  $('guests').placeholder=info.group||'Optional';
  const picks=planLines().filter(Boolean).join(' · ');
  const note=$('memory').value.trim();
  $('picked-box').hidden=!picks&&!note;$('picked-summary').textContent=[picks,note].filter(Boolean).join(' · ');
  $('print-note').textContent=note?'“'+note+'”':'';
  $('print-day').textContent=picks;

  $('print-names').textContent=names()||'Your wedding in India';
  $('print-place').textContent=[s.setting,regions.get(d.region).name].join(' · ');
  const src='/assets/photos/'+s.photo+'.webp';
  if($('print-photo').getAttribute('src')!==src)$('print-photo').src=src;
  const nextKey=JSON.stringify([names(),picks,note,src,d.month,$('print-place').textContent]);
  if(nextKey!==cardKey){
   if(cardURL)URL.revokeObjectURL(cardURL);
   cardURL=null;cardKey=nextKey;$('saved-card').replaceChildren();
  }
 }
 function meeting(){
  const day=$('meet-day'),time=$('meet-time'),zone=$('timezone').value;
  const today=localStamp(new Date(),zone).slice(0,10);
  day.min=today;$('month').min=today.slice(0,7);
  day.required=!!time.value;time.required=!!day.value;
  time.setCustomValidity('');
  $('call-summary').textContent=day.value&&time.value?'Call · '+day.value+' · '+time.value+' '+zone:'Choose a call time (optional)';
  if($('slots').value){$('time-preview').textContent='Reserved only after you send the enquiry. We’ll send the Meet link separately.';}
  if(!day.value||!time.value){$('time-preview').textContent='Optional. We’ll confirm the time and send your Meet link separately.';return 'Flexible. Please suggest a time.';}
  const slots=$('slots').value?[new Date($('slots').value)]:resolveSlot(day.value+'T'+time.value,zone);
  const problem=slots.length!==1?'Choose a time outside the daylight saving change.':slots[0]<=new Date()?'Choose a future time.':'';
  time.setCustomValidity(problem);if(problem){$('time-preview').textContent=problem;return problem;}
  const india=formatDate(slots[0],'Asia/Kolkata')+' IST';
  if(!$('slots').value)$('time-preview').textContent='In India · '+india;
  return ($('slots').value?'Reserve 30 min · ':'')+formatDate(slots[0],zone)+' ('+zone+') / '+india;
 }
 function update(){
  $('brief-status').textContent='';updatePrint();onNames(names());meeting();itinerary();
  try{localStorage.setItem(key,JSON.stringify(data()));}catch{}
 }
 function pick(slug,k){
  $('brief-region').value=slug;
  prepareSettings(slug,k);
  update();
 }
 function changed(e){
  if(e.target===$('brief-region'))prepareSettings(e.target.value,$('brief-setting').value);
  update();
  if(e.target===$('brief-region')||e.target===$('brief-setting'))onChange($('brief-region').value,$('brief-setting').value);
 }
 $('memory').addEventListener('input',update);
 form.addEventListener('input',changed);form.addEventListener('change',changed);
 function message(){
  const d={...data(),wish:$('wish').value.trim()},place=regions.get(d.region).name,setting=getStory(d.region,d.setting).setting;
  const {when,size,description}=briefDetails(d);
  const moments=rituals.filter(r=>d.rituals.includes(r.id)).map(r=>r.name);
  const origin=$('origin').value.trim();
  return ['Hello Vows of India!',names()?'This is '+names()+(origin?', travelling from '+origin:'')+'.':'We’re planning a wedding in India.','',
   'Our wedding idea · '+setting+', '+place,'Wedding timing · '+(when||'Flexible'),'Guests · '+(size||'To discuss'),description.length?'Preferences · '+description.join(' · '):null,
   planLines().some(Boolean)?'Our day · '+planLines().filter(Boolean).join(' · '):null,
   $('memory').value.trim()?'Please remember · '+$('memory').value.trim():null,
   lookText()?'Style · '+lookText():null,saved.message(),
   moments.length?'Celebrations · '+moments.join(', '):null,d.wish?'Personal details · '+d.wish:null,'',
   'Could we discuss our budget, venue and guest arrangements on Google Meet?','Preferred call · '+meeting()
  ].filter(line=>line!==null).join('\n');
 }
 form.addEventListener('submit',event=>{
  event.preventDefault();update();
  for(const field of [$('first'),$('origin')]){
   if(!field.value.trim()){field.value='';field.reportValidity();return;}
  }
  if(!form.reportValidity())return;
  const body=message();$('message').textContent=body;
  $('whatsapp').href='https://wa.me/918949280220?text='+encodeURIComponent(body);
  $('copy-message').textContent='Copy message';$('message-modal').showModal();
 });
 $('copy-message').addEventListener('click',async()=>{
  try{await navigator.clipboard.writeText($('message').textContent);$('copy-message').textContent='Copied';}
  catch{const s=window.getSelection();s.selectAllChildren($('message'));$('copy-message').textContent='Message selected';}
 });
 $('download').addEventListener('click',()=>{
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([message()],{type:'text/plain;charset=utf-8'}));
  a.download='Vows-of-India-'+data().region+'.txt';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
  $('brief-status').textContent='Your wedding brief is ready to share.';
 });
 $('save-card').addEventListener('click',async()=>{
  const trigger=$('save-card');
  trigger.disabled=true;const requested=cardKey;
  try{
   const {saveCard}=await import('./keepsake.js');
   if(!cardURL)cardURL=await saveCard({note:$('memory').value.trim(),choices:planLines().filter(Boolean).join(' · '),names:$('print-names').textContent,photo:$('print-photo').src.replace('/assets/photos/','/assets/hires/photos/'),place:$('print-place').textContent,month:$('month').value});
   if(requested!==cardKey){URL.revokeObjectURL(cardURL);cardURL=null;return;}
   const download=document.createElement('a'),open=document.createElement('a');
   download.href=open.href=cardURL;
   download.download='Vows-of-India-wedding-card.jpg';download.textContent='Download JPG';
   open.target='_blank';open.rel='noopener';open.textContent='View full card';
   $('saved-card').replaceChildren(open,' · ',download);
   download.click();track('wedding_card_created');track('wedding_card_downloaded');
  }catch{$('saved-card').textContent='Could not save the card. Check your connection and try again.';}
  finally{trigger.disabled=false;}
 });
 updatePrint();meeting();return {pick,names,update,details:()=>briefDetails(data())};
}
