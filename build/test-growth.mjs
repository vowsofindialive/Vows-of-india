import assert from 'node:assert/strict';
import fs from 'node:fs';
import {priority} from '../dist/client/owner/priority.js';
import {journeys} from './journeys.mjs';
const now=Date.now();
assert.equal(priority({status:'New',created:now-90000000},now),'Waiting over 24h');
assert.equal(priority({status:'Closed',followup:'2000-01-01'}),'');
assert.equal(priority({status:'Interested',followup:'2000-01-01'}),'Overdue');
assert.equal(priority({status:'Interested',followup:'2100-01-01'}),'');
for(const [lang,path] of journeys){
 const s=fs.readFileSync('dist/client/'+path+'/index.html','utf8');
 assert(s.includes('<html lang="'+lang+'">'));
 for(const [l,url] of journeys)assert(s.includes('hreflang="'+l+'" href="https://vowsofindia.live/'+url+'/"'));
}
for(const [stats,path] of [[false,'/'],[true,'/together/'],[true,'/']]){
 const nodes={},calls=[];
 globalThis.location={pathname:path,origin:'https://example.org',search:'?utm_source=pinterest',hash:''};
 globalThis.localStorage={getItem:()=>JSON.stringify({stats,set:true})};
 globalThis.sessionStorage={getItem:()=>null,setItem(){}};
 globalThis.fetch=async()=>({ok:false});
 globalThis.window=globalThis;
 delete globalThis.gtag;
 globalThis.document={body:{},head:{append(){}},createElement:()=>({}),querySelectorAll:()=>[],getElementById:id=>nodes[id]??={parentElement:{}}};
 const {marketing}=await import('../dist/client/settings.js');
 marketing.ga4='G-TESTONLY';
 const {cookies,track}=await import('../dist/client/metrics.js?case='+stats+path);
 await cookies();
 // Regression: the site must not send its own GA4 page_view (Google's automatic one is the single page view).
 if(stats&&path==='/')assert(!window.dataLayer.some(a=>a[0]==='event'&&a[1]==='page_view'),'manual GA4 page_view must not be sent');
 if(stats&&path==='/')assert.equal(window.dataLayer.filter(a=>a[0]==='config').length,1);
 if(window.gtag)window.gtag=(...args)=>calls.push(args);
 track('whatsapp_clicked');track('enquiry_reviewed');
 assert(!calls.some(a=>a[1]==='generate_lead'));
 track('enquiry_submitted');
 assert.equal(calls.filter(a=>a[1]==='generate_lead').length,Number(stats&&path==='/'));
 if(calls.length)assert.deepEqual(calls.at(-1)[2],{page_location:'https://example.org/',lead_source:'pinterest'});
}
console.log('Follow-up, alternate links, consent and mock GA4 conversion tests passed');
