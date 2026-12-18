import {commitQuiz} from './answers.js';
import {setupSlots} from './slots.js';
import {resolveSlot} from './planner.js';
import {brand,styles} from './settings.js';
import {$,el,read,save,link,api} from './ui.js';
import {cookies,track,attribution} from './metrics.js';
import {lookText,applyLook} from './design.js';
import {getStory} from './places.js';
export function launch(ctx){
 const {planner,select,openWedding}=ctx;
 const founder=$('founder');founder.append(el('p','Founded by '+brand.founder+', Vows of India is an India-based wedding atlas for couples planning across borders. Start by sending us the setting you both love. We’ll talk through guest travel, the ceremony and your budget on a Google Meet call.'),link('WhatsApp +91 89492 80220','https://wa.me/'+brand.whatsapp));
 if(brand.photo){const photo=new Image();photo.src=brand.photo;photo.alt=brand.founder;founder.prepend(photo)}
 if(brand.email)founder.append(el('br'),link(brand.email,'mailto:'+brand.email));
 for(const [label,url] of Object.entries(brand.socials))founder.append(el('br'),link(label,url));
 if(brand.shortlist||brand.complimentaryCall)$('brief-title').nextElementSibling.append(' Ask for '+[brand.shortlist&&'a three-destination shortlist',brand.complimentaryCall&&'a complimentary introduction'].filter(Boolean).join(' and ')+'.');
 cookies();window.addEventListener('vows:restyle',applyLook);
 const actions={quiz:async()=> (await import('./quiz.js')).quiz(ctx),style:async()=>(await import('./design.js')).customise(ctx),share:async()=>(await import('./share.js')).share(ctx)};
 document.querySelectorAll('[data-tool]').forEach(b=>b.onclick=()=>actions[b.dataset.tool]());
 $('change-quiz').onclick=async()=> (await import('./quiz.js')).quiz(ctx,true);
 $('forget-quiz').onclick=()=>{commitQuiz([]);planner.update()};
 const {slug,variant}=document.body.dataset;
 if(slug&&!/^#(places|journey)\//.test(location.hash))select(slug,variant);
 if(slug){
 const hero=$('home'),story=getStory(slug,variant);
 import('./images.js').then(({frameFocus})=>frameFocus(hero.querySelector('img'),story.photo));
 $('launch-cta').onclick=()=>openWedding(slug,variant);
 track('destination_view')
 }else if(location.pathname.startsWith('/together'))import('./share.js').then(m=>m.gift(ctx));
 else if(location.pathname==='/')track('homepage_view');
 $('look-summary').textContent=lookText();applyLook();
 const namesForm=$('names-form');
 for(const id of ['personal','set-names'])$(id).addEventListener('click',()=>{
 track('personalisation_started');
 for(const k of ['month','guests','origin'])$('first-'+k).value=$(k).value;
 $('first-style').value=read('look').Celebration||'';
 });
 namesForm.addEventListener('submit',()=>{
 for(const k of ['month','guests','origin'])$(k).value=$('first-'+k).value;
 const look={...read('look'),Celebration:$('first-style').value};save('look',look);$('look-summary').textContent=lookText(look);applyLook();planner.update()
 });
 $('save-place').addEventListener('click',()=>{if($('save-place').getAttribute('aria-pressed')==='true')track('destination_saved')});
 $('atlas').addEventListener('click',()=>track('atlas_interaction'),{once:true});
 $('brief-form').addEventListener('input',()=>track('enquiry_started'),{once:true});
 $('whatsapp').addEventListener('click',()=>track('whatsapp_clicked'));
 let active=false;
 new IntersectionObserver(([e])=>{if(e.isIntersecting&&!active){active=true;track('experience_started')}},{threshold:.25}).observe($('scene-stage'));
 new IntersectionObserver(([e])=>{if(active&&e.isIntersecting&&$('scene-stage').dataset.chapter==='2'){track('experience_completed');active=false}}).observe($('our-day'));
 let waiting=false;
 function float(){waiting=false;const vh=innerHeight;$('quick-plan').hidden=scrollY<$('home').offsetHeight||$('brief').getBoundingClientRect().top<vh||($('places').getBoundingClientRect().top<vh&&$('journey').getBoundingClientRect().bottom>0)}
 window.addEventListener('scroll',()=>{if(!waiting){waiting=true;requestAnimationFrame(float)}},{passive:true});
 let onsite=true;
 for(const anchor of document.querySelectorAll('a[href="#brief"]'))anchor.addEventListener('click',()=>{
  track('consultation_interest')
 });
 const book=$('calendar-book');
 if(brand.booking){book.hidden=false;book.href=brand.booking;book.onclick=()=>track('booking_page_opened')}
 const meeting=$('meet-day');
 for(const k of ['meet-day','meet-time'])$(k).addEventListener('invalid',()=>{$('meet-panel').open=true});

 function method(){
 const email=$('method').value==='Email',reply=$('reply');
 $('contact-box').hidden=$('contact-label').hidden=!onsite;reply.autocomplete=email?'email':'tel';$('route-toggle').hidden=email;
 $('route-toggle').textContent=onsite?'Open a WhatsApp draft instead':'Request a reply here instead';
 $('contact-label').firstElementChild.textContent=email?'Email address *':'WhatsApp number with country code *';
 reply.disabled=!onsite;reply.type=email?'email':'tel';reply.required=$('permission').required=onsite;
 reply.placeholder=email?'you@example.com':'+44 …';reply.removeAttribute('pattern');
 if(!email&&onsite)reply.pattern='[+0-9][0-9 ()-]{6,24}';
 reply.setCustomValidity('');
 $('brief-form').querySelector('.brief-title span').textContent=onsite?'Google Meet request':'WhatsApp draft';
 }
 $('method').onchange=()=>{onsite=true;$('reply').value='';method()};
 $('route-toggle').onclick=()=>{onsite=!onsite;method();if(onsite)$('reply').focus()};
 $('reply').oninput=()=>{const n=$('reply'),v=n.value.trim().replace(/[\s().-]+/g,'');n.setCustomValidity(n.type==='tel'&&!/^(?:\+[1-9]\d{6,14}|00[1-9]\d{6,14}|\d{7,15})$/.test(v)?'Enter a valid phone number with country code (e.g. +44 …).':'')};
 method();
 const refreshSlots=setupSlots(planner,()=>onsite);
 const send=$('submit-lead');
 $('brief-form').addEventListener('submit',()=>{
 if(!$('message-modal').open)return;track('enquiry_reviewed');$('delivery').textContent='';
 $('whatsapp').hidden=$('draft-note').hidden=onsite;send.hidden=!onsite;send.disabled=false;
 $('message-modal').querySelector('.to-number').textContent=onsite?'Reply by '+$('method').value+' · '+$('reply').value:'To Vows of India · +91 89492 80220';
 if(!onsite)return;
 const utc=$('slots').value||($('meet-day').value?resolveSlot($('meet-day').value+'T'+$('meet-time').value,$('timezone').value)[0]?.toISOString()||'':'');const data={utc,id:crypto.randomUUID(),name:$('first').value.trim(),origin:$('origin').value.trim(),country:$('origin').value.trim(),method:$('method').value,contact:$('reply').value.trim(),destination:$('print-place').textContent,guests:planner.details().size,hold:$('slots').value,slot:$('meet-day').value?$('meet-day').value+' '+$('meet-time').value+' '+$('timezone').value:'',message:$('message').textContent,consent:$('permission').checked,company:$('company').value,campaign:attribution()};
 send.textContent=data.hold?'Reserve time & send':'Send enquiry';
 send.onclick=async()=>{
 send.disabled=true;$('delivery').textContent='Sending…';
 try{
 const result=await api('enquiry',data);if(!result.received)throw Error();
 $('delivery').textContent=result.reserved?'Time reserved. We’ll send the Google Meet link separately. Your wedding date is still open.':'Enquiry received. We’ll use your preferred contact method. Your date and call are still to be confirmed.';send.hidden=true;
 if(data.hold)refreshSlots();track('enquiry_submitted');track('consultation_requested')
 }catch(err){if(err.message==='409'&&err.data?.duplicate){send.hidden=true;$('delivery').textContent=err.data.message||"We've already received an enquiry with these contact details. Our team will get in touch with you soon.";return}
 if(data.hold&&err.message==='409'){send.hidden=true;$('meet-panel').open=true;$('delivery').textContent='That time is unavailable. Choose Edit to pick another time or request a call.';refreshSlots();return}
 $('delivery').textContent='We couldn’t confirm receipt. Try again, copy your brief or use WhatsApp and press Send.';send.disabled=false;$('whatsapp').hidden=false}
 }
 });
}
