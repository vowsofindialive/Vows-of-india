import {referral} from './referral.js';
import {marketing as m,brand} from './settings.js';
const key='vows.permissions.2',campaign='vows.attribution.1';
let allow={},tags={},ready=false,queue=[],configured=false;
try{allow=JSON.parse(localStorage.getItem(key))||{}}catch{}
const privatePage=location.pathname.startsWith('/together');
const safePath=location.origin+location.pathname;
const script=src=>{const el=document.createElement('script');el.async=true;el.src=src;document.head.append(el)};
function setup(){
 if(privatePage)return;
 if(allow.stats||allow.ads){
  const search=new URLSearchParams(location.search);
  try{tags=JSON.parse(sessionStorage.getItem(campaign))||{}}catch{}
  const source=allow.stats?referral(document.referrer,location.origin):'';
  if(source)tags={source};
  if(search.has('utm_source'))tags={};
  for(const k of ['source','medium','campaign','content','term']){
   const v=search.get('utm_'+k);if(v&&/^[a-zA-Z][\w.-]{0,59}$/.test(v))tags[k]=v;
  }
  if(allow.stats && location.hash==='#brief' && ['en','it','ru'].includes(search.get('worksheet'))){
   if(!tags.source)tags.source='calculator';
   if(!tags.campaign)tags.campaign='budget_'+search.get('worksheet');
  }
  try{sessionStorage.setItem(campaign,JSON.stringify(tags))}catch{}
 }
 if(allow.stats&&m.ga4){
  window.dataLayer=[];window.gtag=function(){window.dataLayer.push(arguments)};
  gtag('js',new Date());gtag('config',m.ga4,{send_page_view:false,page_location:safePath,page_referrer:'',allow_google_signals:false,allow_ad_personalization_signals:false,...Object.fromEntries(Object.entries(tags).map(([k,v])=>['campaign_'+(k==='campaign'?'name':k),v]))});script('https://www.googletagmanager.com/gtag/js?id='+encodeURIComponent(m.ga4));
 }
 if(allow.stats&&m.clarity){window.clarity=function(){(clarity.q=clarity.q||[]).push(arguments)};script('https://www.clarity.ms/tag/'+encodeURIComponent(m.clarity))}
 if(allow.ads&&m.meta){
  const q=window.fbq=function(){q.callMethod?q.callMethod.apply(q,arguments):q.queue.push(arguments)};q.queue=[];q.version='2.0';q.loaded=true;window._fbq=q;q('set','autoConfig',false,m.meta);q('init',m.meta);script('https://connect.facebook.net/en_US/fbevents.js')
 }
 if(allow.ads&&m.pinterest){const p=window.pintrk=function(){p.queue.push([...arguments])};p.queue=[];p.version='3.0';p('load',m.pinterest);script('https://s.pinimg.com/ct/core.js')}
}
function page(){return document.body?.dataset?.slug||location.pathname.split('/').filter(Boolean).pop()||'home'}
// GA4 page views are sent once by Google's own tag (stream-level automatic page_view). A second manual page_view doubled every load, so GA4 gets no manual page_view here; first-party activity, Clarity and ad pixels still receive it.
export function track(name){
 if(!ready){queue.push(name);return}
 if(allow.stats){
  fetch('/api/activity',{method:'POST',headers:{'content-type':'application/json'},keepalive:true,body:JSON.stringify({action:name,source:tags.source||'',campaign:tags.campaign||'',page:page(),allow:true})}).catch(()=>{});
  if(!privatePage){if(name!=='page_view')window.gtag?.('event',name==='enquiry_submitted'?'generate_lead':name,{page_location:safePath,...(name==='enquiry_submitted'?{lead_source:tags.source||'unknown'}:{})});window.clarity?.('event',name)}
 }
 if(allow.ads&&!privatePage){
  if(name==='page_view'){window.fbq?.('track','PageView');window.pintrk?.('page')}
  else if(name==='enquiry_submitted'){window.fbq?.('track','Lead');window.pintrk?.('track','lead')}
  else {window.fbq?.('trackCustom',name);window.pintrk?.('track','custom',{event_name:name})}
 }
}
export const attribution=()=>({...tags});
export async function cookies(){
 const $=id=>document.getElementById(id);
 const pop=$('privacy'),notice=$('consent-note');
 $('analytics').checked=!!allow.stats;$('ads').checked=!!allow.ads;
 $('privacy-link').onclick=()=>pop.showModal();
 $('customise').onclick=()=>pop.showModal();
 function save(stats,ads){
  const before=allow;
  allow={stats,ads:ads&&configured,set:true};
  try{localStorage.setItem(key,JSON.stringify(allow));sessionStorage.removeItem(campaign)}
  catch{$('privacy-status').textContent='Browser storage unavailable. Optional tracking stays off.';notice.hidden=true;allow={};return}
  pop.close();notice.hidden=true;
  if(before.set&&(before.stats||before.ads)){location.reload();return}
  setup();track('page_view')
 }
 document.querySelectorAll('[data-consent]').forEach(el=>el.onclick=()=>save(...(el.dataset.consent==='custom'?[$('analytics').checked,$('ads').checked]:Array(2).fill(el.dataset.consent==='all'))));
 $('clear-local').onclick=()=>{for(const k of ['vows.india.day.v1','vows.india.favourites.v1','vows-india.wedding-brief.v1','vows.look','vows.cost','vows.quiz'])localStorage.removeItem(k);location.href='/'};
 try{
 const r=await fetch('/api/settings',{signal:AbortSignal.timeout(4000)});
 if(r.ok&&r.headers.get('content-type')?.includes('json')){
 const live=await r.json();
 for(const k of ['ga4','meta','clarity','pinterest'])if(live[k])m[k]=live[k];
 if(live.email){const a=document.createElement('a');a.href='mailto:'+live.email;a.textContent=live.email;$('founder').append(document.createElement('br'),a)}
 if(live.instagram){const a=document.querySelector('[data-instagram]');if(a)a.href=live.instagram}
 if(live.booking){const a=$('calendar-book');a.hidden=false;a.href=live.booking;a.onclick=()=>track('booking_page_opened')}
 }
 }catch{}
 configured=!!(m.meta||m.pinterest);
 $('ads').parentElement.hidden=!configured;
 if(configured)$('consent-copy').textContent='May we use optional analytics and advertising cookies?';
 if(!allow.set&&!privatePage){
 const reveal=()=>{if(!allow.set)notice.hidden=false};
 reveal();
 }
 setup();ready=true;track('page_view');queue.splice(0).forEach(track)
}

// Standalone guides and calculators share the atlas opt-in without loading ad pixels.
export function guideStats(){
 const labels={
  en:['Allow optional Google Analytics cookies to measure visits?','Allow','Decline','Cookie settings'],
  it:['Consentite i cookie facoltativi di Google Analytics per misurare le visite?','Accetta','Rifiuta','Gestisci cookie'],
  ru:['Разрешить необязательные файлы cookie Google Analytics для подсчёта посещений?','Разрешить','Отклонить','Настройки cookie']
 }[document.documentElement.lang]||[];
 const footer=document.querySelector('footer');
 if(!footer||!labels.length)return;
 const bar=document.createElement('aside');
 bar.style.cssText='padding:1rem 0;font:1rem/1.5 system-ui;color:inherit';
 bar.textContent=labels[0];
 function button(text,fn){
  const b=document.createElement('button');
  b.type='button';b.textContent=text;b.onclick=fn;
  b.style.cssText='font:inherit;padding:.5rem .7rem;margin:.25rem;background:transparent;color:inherit;border:1px solid currentColor;border-radius:1.5rem;cursor:pointer';
  return b;
 }
 function choose(stats){
  try{
   localStorage.setItem(key,JSON.stringify({set:true,stats,ads:!!allow.ads}));
   sessionStorage.removeItem(campaign);
  }catch{bar.hidden=true;return}
  location.reload();
 }
 bar.append(button(labels[1],()=>choose(true)),button(labels[2],()=>choose(false)));
 footer.before(bar);
 bar.hidden=!!allow.set;
 footer.append(button(labels[3],()=>{bar.hidden=false;bar.querySelector('button').focus()}));
 if(!allow.stats)return;
 allow.ads=false;
 setup();ready=true;track('page_view');
}
