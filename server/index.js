const day=86400000;
const json=(obj,status=200)=>Response.json(obj,{status,headers:{'Cache-Control':'no-store','X-Robots-Tag':'noindex','X-Content-Type-Options':'nosniff'}});
const bad=(s=400)=>json({ok:false},s);
const uuid=()=>crypto.randomUUID().replaceAll('-','');
const hash=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),b=>b.toString(16).padStart(2,'0')).join('');
const str=(v,n)=>typeof v==='string'&&v.length<=n;
const clean=(s,n=100)=>str(s,n)?s.trim():'';
const tag=s=>/^[a-zA-Z][\w.-]{0,59}$/.test(clean(s))?s:'';
const codes=['New','Contacted','Interested','Consultation Scheduled','Proposal Sent','Confirmed','Closed'];
async function handle(req,env,ctx){
 const url=new URL(req.url),p=url.pathname,method=req.method;
 if(!p.startsWith('/api/')){
  if(env.ASSETS)return env.ASSETS.fetch(req);
  return new Response('<title>Vows of India</title><h1>We could not find this page.</h1><a href="/">Explore India</a>',{status:404,headers:{'Content-Type':'text/html;charset=utf-8'}})
 }
 const admin=['/api/owner','/api/owner/settings','/api/owner/report','/api/owner/times','/api/owner/notifications','/api/owner/push'].includes(p);
 if(admin&&(!env.VOWS_OWNER_EMAIL||!req.headers.get('oai-authenticated-user-id')||req.headers.get('oai-authenticated-user-email')?.toLowerCase()!==env.VOWS_OWNER_EMAIL.toLowerCase()))return bad(403);
 let body={};
 if(method!=='GET'){
  if(req.headers.get('origin')!==url.origin||!req.headers.get('content-type')?.startsWith('application/json'))return bad(403);
  if(Number(req.headers.get('content-length'))>16000)return bad(413);
  try{const text=await req.text();if(text.length>13000)return bad(413);body=JSON.parse(text);if(!body||typeof body!=='object')return bad()}catch{return bad()}
 }
 const db=env.DB,now=Date.now(),stmt=(s,...args)=>db.prepare(s).bind(...args);
 const halfHour=1800000;
 // Owner alert: the notification row is created in the SAME D1 batch as the lead, only if this request really inserted the lead.
 const enqueue=leadId=>stmt("INSERT OR IGNORE INTO vows_notifications (id,lead_id,status,attempts,next_attempt,lease_until,last_attempt,error,provider_ref,created,updated) SELECT 'enq-'||id,id,'queued',0,?,0,0,'','',?,? FROM vows_leads WHERE id=? AND created=? AND created>=COALESCE((SELECT value FROM vows_notify_meta WHERE key='enabled_from'),9007199254740991) AND "+NOTIFY_ON,now,now,now,leadId,now);
 // If the combined batch fails, the enquiry is still saved exactly as before; the enqueue is retried once and a failure is logged,
 // counted (enqueue_failures) and recovered by the cron sweep, which adopts recent un-queued leads.
 const addLead=async(leadId,insert)=>{
  try{const r=await db.batch([insert,enqueue(leadId)]);return {inserted:r[0].meta.changes>0,queued:r[1].meta.changes>0}}
  catch{
   const inserted=(await insert.run()).meta.changes>0;let queued=false;
   if(inserted){try{queued=(await enqueue(leadId).run()).meta.changes>0}catch{notifyLog('enqueue_failed',{ref:notifyRef(leadId)});await metaSet(db,'enqueue_failures',1,true)}}
   return {inserted,queued}
  }
 };
 const notifyLater=leadId=>{const job=deliver(env,leadId).catch(e=>notifyLog('deliver_error',{code:errCode(e)}));if(ctx&&typeof ctx.waitUntil==='function')ctx.waitUntil(job)};
 const canOffer=ms=>Number.isSafeInteger(ms)&&ms%halfHour===0&&ms>=now+halfHour&&ms<now+180*day;
 if(p==='/api/times'&&method==='GET'){
  const rows=await stmt("SELECT starts FROM vows_times WHERE starts>=? AND NOT EXISTS(SELECT 1 FROM vows_leads WHERE json_extract(payload,'$.hold')=starts) ORDER BY starts LIMIT 200",now+halfHour).all();
  return json({times:rows.results.map(r=>new Date(r.starts).toISOString())})
 }
 if(p==='/api/owner/times'){
  const ms=Date.parse(body.utc);
  if(!canOffer(ms))return bad();
  if(method==='DELETE'){await stmt('DELETE FROM vows_times WHERE starts=?',ms).run();return json({removed:true})}
  if(method!=='POST')return bad(405);
  await stmt('DELETE FROM vows_times WHERE starts<?',now).run();
  const inserted=await stmt("INSERT OR IGNORE INTO vows_times SELECT ? WHERE NOT EXISTS(SELECT 1 FROM vows_leads WHERE json_extract(payload,'$.hold')=?) AND (SELECT count(*) FROM vows_times)<200",ms,ms).run();
  return inserted.meta.changes?json({added:true}):bad(409)
 }
 if(p==='/api/settings'&&method==='GET'){
  const row=await stmt('SELECT preferences FROM vows_settings WHERE id=?',1).first();
  return json(row?JSON.parse(row.preferences):{})
 }
 if(p==='/api/owner/settings'){
  if(method!=='POST')return bad(405);
  const validators={searchConsole:/^[A-Za-z0-9_-]{12,150}$/,email:/^[^\s@]+@[^\s@]+\.[^\s@]+$/,booking:/^https:\/\/(?:calendar\.app\.google\/[\w-]+|calendar\.google\.com\/calendar\/(?:u\/\d+\/)?appointments\/schedules\/[\w-]+)(?:\?[^\s]*)?$/,instagram:/^https:\/\/(?:www\.)?instagram\.com\/[a-z0-9._]+\/?$/i,ga4:/^G-[A-Z0-9]{5,25}$/,meta:/^\d{5,25}$/,clarity:/^[a-z0-9]{5,30}$/i,pinterest:/^\d{5,25}$/};
  const out={};for(const [k,rule] of Object.entries(validators)){
    if(typeof body[k]!=='string'||body[k].length>350)return bad();
    const value=body[k].trim();if(value&&!rule.test(value))return json({field:k},422);out[k]=value
  }
  await stmt('INSERT INTO vows_settings VALUES(1,?) ON CONFLICT(id) DO UPDATE SET preferences=excluded.preferences',JSON.stringify(out)).run();
  return json({saved:true})
 }
 if(p==='/api/owner/notifications')return notifyAdmin(db,method,body,now);
 if(p==='/api/owner/push')return pushAdmin(req,env,method,body,now);
 if(p==='/api/owner/report'){
  if(method!=='GET')return bad(405);
  const from=new Date(now-29*day).toISOString().slice(0,10);
  const rows=await stmt('SELECT action,source,campaign,page,SUM(count) AS total FROM vows_activity WHERE date>=? GROUP BY action,source,campaign,page ORDER BY total DESC LIMIT 500',from).all();
  return json({rows:rows.results})
 }
 if(p==='/api/activity'){
  if(method!=='POST'||body.allow!==true)return bad();
  const events='homepage_view page_view destination_view atlas_interaction experience_started experience_completed personalisation_started style_saved destination_saved quiz_started quiz_completed wedding_card_created wedding_card_downloaded partner_experience_opened wedding_shared partner_link_created share_whatsapp enquiry_started enquiry_reviewed whatsapp_clicked enquiry_submitted consultation_interest consultation_requested booking_page_opened'.split(' ');
  if(!events.includes(body.action))return bad();
  const stamp=new Date(now).toISOString().slice(0,10),page=tag(body.page)||'atlas';
  await stmt('INSERT INTO vows_activity(date,action,campaign,source,page) VALUES(?,?,?,?,?) ON CONFLICT(date,action,campaign,source,page) DO UPDATE SET count=count+1',stamp,body.action,tag(body.campaign),tag(body.source),page).run();
  return json({saved:true})
 }
 const link=p.match(/^\/api\/share\/([0-9a-f]{32})$/);
 if(link&&method==='GET'){
  const row=await stmt('SELECT payload FROM vows_links WHERE id=? AND expires>?',link[1],now).first();
  if(!row){await stmt('DELETE FROM vows_links WHERE expires<=?',now).run();return bad(404)}
  return json(JSON.parse(row.payload))
 }
 if(link&&method==='DELETE'&&str(body.token,64)){
  const result=await stmt('DELETE FROM vows_links WHERE id=? AND token=?',link[1],await hash(body.token)).run();return result.meta.changes?json({ok:true}):bad(404)
 }
 if(admin||method==='POST'){
 await db.batch([stmt('DELETE FROM vows_activity WHERE date<?',new Date(now-90*day).toISOString().slice(0,10)),stmt('DELETE FROM vows_links WHERE expires<=?',now),stmt('DELETE FROM vows_leads WHERE created<=?',now-day*180),stmt('DELETE FROM vows_limits WHERE expires<=?',now)])
 }
 const contactMatchSql="((? IS NOT NULL AND (normalized_email=? OR (normalized_email IS NULL AND json_extract(payload,'$.method')='Email' AND lower(trim(json_extract(payload,'$.contact')))=?))) OR (? IS NOT NULL AND (normalized_phone=? OR (normalized_phone IS NULL AND json_extract(payload,'$.method')='WhatsApp' AND replace(replace(replace(replace(trim(json_extract(payload,'$.contact')),' ',''),'-',''),'(',''),')','')=?))))";
 const contactArgs=(e,p)=>[e,e,e,p,p,p];
 if(admin){
 if(method==='GET'){
 const rows=await stmt('SELECT id,created,payload,status,notes,followup FROM vows_leads WHERE created>? ORDER BY created DESC LIMIT 100 OFFSET ?',now-180*day,Math.max(0,parseInt(url.searchParams.get('offset'))||0)).all();
 return json({leads:rows.results.map(({payload,...r})=>({...JSON.parse(payload),...r}))})
 }
 if(!str(body.id,40))return bad();
 if(method==='DELETE'){await db.batch([stmt("DELETE FROM vows_times WHERE starts=(SELECT json_extract(payload,'$.hold') FROM vows_leads WHERE id=?)",body.id),stmt('DELETE FROM vows_leads WHERE id=?',body.id)]);return json({ok:true})}
 if(method!=='PATCH'||!codes.includes(body.status)||!str(body.notes,2000)||!str(body.followup,10))return bad();
 if(body.status!=='Closed'){
  let cur=null,hasNormCols=true;
  try{cur=await stmt('SELECT payload,normalized_email,normalized_phone FROM vows_leads WHERE id=?',body.id).first()}
  catch{hasNormCols=false;cur=await stmt('SELECT payload FROM vows_leads WHERE id=?',body.id).first()}
  if(!cur)return bad(404);
  if(hasNormCols){
   let curPayload={};try{curPayload=JSON.parse(cur.payload||'{}')}catch{}
   const curEmail=cur.normalized_email||(curPayload.method==='Email'?normalizeEmail(curPayload.contact):normalizeEmail(curPayload.email));
   const curPhone=cur.normalized_phone||(curPayload.method==='WhatsApp'?normalizePhone(curPayload.contact,curPayload.country||curPayload.origin):normalizePhone(curPayload.phone,curPayload.country||curPayload.origin));
   if(curEmail||curPhone){
    const activeDup=await stmt("SELECT 1 FROM vows_leads WHERE id<>? AND status<>'Closed' AND "+contactMatchSql+" LIMIT 1",body.id,...contactArgs(curEmail,curPhone)).first();
    if(activeDup)return json({ok:false,duplicate:true,message:'Another active enquiry already exists for this contact.'},409);
   }
  }
 }
 try{
  const result=await stmt('UPDATE vows_leads SET status=?,notes=?,followup=? WHERE id=?',body.status,body.notes,body.followup,body.id).run();
  return result.meta.changes?json({ok:true}):bad(404)
 }catch(e){
  if(String(e?.message||'').includes('UNIQUE'))return json({ok:false,duplicate:true,message:'Another active enquiry already exists for this contact.'},409);
  throw e
 }
 }
 if(method!=='POST'||!['/api/share','/api/enquiry'].includes(p))return bad(404);
 const bucket=await hash((req.headers.get('cf-connecting-ip')||'unknown')+p+Math.floor(now/600000));
 const rate=await stmt('INSERT INTO vows_limits VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 RETURNING hits',bucket,now+600000).first();
 if(rate.hits>(p==='/api/share'?30:12))return bad(429);
 if(p==='/api/share'){
 const {slug,key,names,note,month,days,choices,look}=body;
 if(!/^[a-z-]{2,65}$/.test(clean(slug))||!/^[a-z-]{2,65}$/.test(clean(key))||!str(names,94)||!str(note,90)||!str(month,7)||month&&!/^\d{4}-(0[1-9]|1[012])$/.test(month)||![1,7,30].includes(days)||!Array.isArray(choices)||![0,3].includes(choices.length)||choices.some(i=>![-1,0,1,2].includes(i)))return bad();
 const details={};for(const k of ['Celebration','Flowers','Palette','Music','Light','Ceremony','Extra moments'])if(str(look?.[k],40))details[k]=look[k];
 const id=uuid(),token=uuid(),until=now+days*day;
 await stmt('INSERT INTO vows_links VALUES(?,?,?,?)',id,await hash(token),until,JSON.stringify({slug,key,names,note,month,choices,look:details})).run();
 return json({id,token,until},201)
 }
 const {id,method:channel,contact,message,consent,company}=body;
 if(company||consent!==true||!str(id,36)||!/^[a-f0-9-]{36}$/.test(id)||!clean(body.name,45)||!clean(body.origin,80)||!clean(message,7000)||!clean(contact,150))return bad();
 const countryHint=clean(body.country,160)||clean(body.origin,80);
 let normalizedEmail=null,normalizedPhone=null;
 if(channel==='Email'){
  normalizedEmail=normalizeEmail(contact);
  if(!normalizedEmail)return bad();
 }else if(channel==='WhatsApp'){
  normalizedPhone=normalizePhone(contact,countryHint);
  if(!normalizedPhone)return bad();
 }else return bad();
 if(body.email!==undefined&&clean(body.email,150)){
  const extraEmail=normalizeEmail(body.email);
  if(!extraEmail)return bad();
  if(!normalizedEmail)normalizedEmail=extraEmail;
 }
 if(body.phone!==undefined&&clean(body.phone,150)){
  const extraPhone=normalizePhone(body.phone,countryHint);
  if(!extraPhone)return bad();
  if(!normalizedPhone)normalizedPhone=extraPhone;
 }
 const lead={method:channel,contact:channel==='WhatsApp'?normalizedPhone:normalizedEmail,message,consent,campaign:{}};
 if(normalizedEmail)lead.email=normalizedEmail;
 if(normalizedPhone)lead.phone=normalizedPhone;
 for(const k of ['name','origin','country','destination','guests','slot','utc'])lead[k]=clean(body[k],160);
 for(const k of ['source','medium','campaign','content','term'])lead.campaign[k]=tag(body.campaign?.[k]);
 const DUP_MSG="We've already received an enquiry with these contact details. Our team will get in touch with you soon.";
 const dupGuard="NOT EXISTS (SELECT 1 FROM vows_leads WHERE status<>'Closed' AND "+contactMatchSql+") AND (SELECT count(*) FROM vows_leads WHERE created>? AND "+contactMatchSql+")<3";
 const cArgs=contactArgs(normalizedEmail,normalizedPhone);
 const dupArgs=[...cArgs,now-day,...cArgs];
 if(body.hold){
  const ms=Date.parse(body.hold);
  if(!canOffer(ms)||new Date(ms).toISOString()!==body.hold||body.hold!==lead.utc)return bad(409);
  lead.hold=ms;
  const fingerprint=await hash((normalizedEmail||'')+'|'+(normalizedPhone||'')+'|'+message+'|'+body.hold);
  const sameRetry=await stmt('SELECT 1 FROM vows_leads WHERE id=? AND fingerprint=?',id,fingerprint).first();
  if(sameRetry)return json({received:true,reserved:true});
  const made=await addLead(id,stmt('INSERT OR IGNORE INTO vows_leads (id,created,payload,fingerprint,status,normalized_email,normalized_phone) SELECT ?,?,?,?,?,?,? FROM vows_times WHERE starts=? AND '+dupGuard,id,now,JSON.stringify(lead),fingerprint,'Consultation Scheduled',normalizedEmail,normalizedPhone,ms,...dupArgs));
  if(made.inserted){if(made.queued)notifyLater(id);return json({received:true,reserved:true})}
  const dup=await stmt("SELECT 1 FROM vows_leads WHERE (status<>'Closed' OR created>?) AND "+contactMatchSql+" LIMIT 1",now-day,...cArgs).first();
  return dup?json({ok:false,duplicate:true,message:DUP_MSG},409):bad(409)
 }
 const fingerprint=await hash((normalizedEmail||'')+'|'+(normalizedPhone||'')+'|'+message);
 const sameRetry=await stmt('SELECT 1 FROM vows_leads WHERE id=? AND fingerprint=?',id,fingerprint).first();
 if(sameRetry)return json({received:true});
 const made=await addLead(id,stmt('INSERT OR IGNORE INTO vows_leads (id,created,payload,fingerprint,normalized_email,normalized_phone) SELECT ?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM vows_leads WHERE fingerprint=? AND created>?) AND '+dupGuard,id,now,JSON.stringify(lead),fingerprint,normalizedEmail,normalizedPhone,fingerprint,now-600000,...dupArgs));
 if(made.inserted){if(made.queued)notifyLater(id);return json({received:true})}
 const dup=await stmt("SELECT 1 FROM vows_leads WHERE (status<>'Closed' OR created>?) AND "+contactMatchSql+" LIMIT 1",now-day,...cArgs).first();
 return dup?json({ok:false,duplicate:true,message:DUP_MSG},409):bad(409)
}
// ---- Contact normalization (email + country-aware E.164 phone) ----
export function normalizeEmail(value){
 if(typeof value!=='string')return null;
 const s=value.trim().toLowerCase();
 return s&&s.length<=150&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)?s:null;
}
const PHONE_META=[
 {cc:'44',t0:true,min:9,max:10,k:['united kingdom','uk','u.k.','great britain','gb','england','scotland','wales','london','manchester','edinburgh','birmingham']},
 {cc:'1',t0:false,min:10,max:10,k:['united states','usa','u.s.a.','us','u.s.','america','canada','ca','new york','los angeles','chicago','san francisco','boston','seattle','toronto','vancouver','montreal']},
 {cc:'91',t0:true,min:10,max:10,k:['india','in','bharat','mumbai','delhi','new delhi','bengaluru','bangalore','jaipur','udaipur','goa','kerala','chennai','hyderabad','kolkata','pune','ahmedabad']},
 {cc:'61',t0:true,min:9,max:9,k:['australia','au','sydney','melbourne','brisbane','perth']},
 {cc:'971',t0:true,min:8,max:9,k:['united arab emirates','uae','ae','dubai','abu dhabi','sharjah']},
 {cc:'65',t0:false,min:8,max:8,k:['singapore','sg']},
 {cc:'49',t0:true,min:7,max:12,k:['germany','de','deutschland','berlin','munich','frankfurt','hamburg']},
 {cc:'33',t0:true,min:9,max:9,k:['france','fr','paris','lyon','marseille','nice']},
 {cc:'39',t0:false,min:8,max:11,k:['italy','it','italia','rome','roma','milan','milano','venice','florence']},
 {cc:'34',t0:false,min:9,max:9,k:['spain','es','espana','madrid','barcelona']},
 {cc:'31',t0:true,min:9,max:9,k:['netherlands','nl','holland','amsterdam','rotterdam']},
 {cc:'41',t0:true,min:9,max:9,k:['switzerland','ch','zurich','geneva','basel']},
 {cc:'353',t0:true,min:7,max:9,k:['ireland','ie','dublin','cork']},
 {cc:'64',t0:true,min:8,max:10,k:['new zealand','nz','auckland','wellington']},
 {cc:'27',t0:true,min:9,max:9,k:['south africa','za','johannesburg','cape town','durban']},
 {cc:'966',t0:true,min:9,max:9,k:['saudi arabia','sa','riyadh','jeddah']},
 {cc:'974',t0:false,min:8,max:8,k:['qatar','qa','doha']},
 {cc:'965',t0:false,min:8,max:8,k:['kuwait','kw']},
 {cc:'968',t0:false,min:8,max:8,k:['oman','om','muscat']},
 {cc:'973',t0:false,min:8,max:8,k:['bahrain','bh','manama']},
 {cc:'60',t0:true,min:9,max:10,k:['malaysia','my','kuala lumpur']},
 {cc:'66',t0:true,min:9,max:9,k:['thailand','th','bangkok','phuket']},
 {cc:'62',t0:true,min:9,max:12,k:['indonesia','id','jakarta','bali']},
 {cc:'81',t0:true,min:9,max:10,k:['japan','jp','tokyo','osaka','kyoto']},
 {cc:'82',t0:true,min:9,max:10,k:['south korea','korea','kr','seoul']},
 {cc:'7',t0:false,t8:true,min:10,max:10,k:['russia','ru','moscow','saint petersburg']},
 {cc:'55',t0:true,min:10,max:11,k:['brazil','br','sao paulo','rio de janeiro']},
 {cc:'52',t0:false,min:10,max:10,k:['mexico','mx','mexico city']},
 {cc:'230',t0:false,min:7,max:8,k:['mauritius','mu']},
 {cc:'254',t0:true,min:9,max:9,k:['kenya','ke','nairobi']},
 {cc:'234',t0:true,min:10,max:10,k:['nigeria','ng','lagos','abuja']},
 {cc:'852',t0:false,min:8,max:8,k:['hong kong','hk']},
 {cc:'43',t0:true,min:7,max:12,k:['austria','at','vienna']},
 {cc:'32',t0:true,min:8,max:9,k:['belgium','be','brussels']},
 {cc:'46',t0:true,min:7,max:10,k:['sweden','se','stockholm']},
 {cc:'47',t0:false,min:8,max:8,k:['norway','no','oslo']},
 {cc:'45',t0:false,min:8,max:8,k:['denmark','dk','copenhagen']},
 {cc:'351',t0:false,min:9,max:9,k:['portugal','pt','lisbon','porto']}
];
function countryRule(hint){
 if(typeof hint!=='string')return null;
 const norm=hint.trim().toLowerCase().replace(/[^a-z0-9.\s]/g,' ').replace(/\s+/g,' ').trim();
 if(!norm)return null;
 for(const m of PHONE_META)if(m.k.includes(norm))return m;
 for(const m of PHONE_META)for(const k of m.k)if(k.length>2&&norm.includes(k))return m;
 return null;
}
export function normalizePhone(value,countryHint=''){
 if(typeof value!=='string')return null;
 const compact=value.trim().replace(/[\s().-]+/g,'');
 if(!compact||!/^\+?\d+$/.test(compact))return null;
 const rule=countryRule(countryHint);
 const stripExplicitTrunk0=digits=>{
  for(const m of PHONE_META){
   if(m.t0&&digits.startsWith(m.cc+'0')){
    const rest=digits.slice(m.cc.length+1);
    if(rest.length>=m.min&&rest.length<=m.max)return m.cc+rest;
   }
  }
  return digits;
 };
 if(compact.startsWith('+')){
  const digits=stripExplicitTrunk0(compact.slice(1));
  return /^[1-9]\d{6,14}$/.test(digits)?'+'+digits:null;
 }
 if(compact.startsWith('00')){
  const digits=stripExplicitTrunk0(compact.slice(2));
  return /^[1-9]\d{6,14}$/.test(digits)?'+'+digits:null;
 }
 if(rule&&rule.cc==='1'&&compact.startsWith('011')){
  const digits=compact.slice(3);
  return /^[1-9]\d{6,14}$/.test(digits)?'+'+digits:null;
 }
 if(!rule)return null;
 let nat=compact;
 if(nat.startsWith(rule.cc)){
  const after=nat.slice(rule.cc.length);
  const cleanAfter=rule.t0&&after.startsWith('0')?after.slice(1):after;
  if(cleanAfter.length>=rule.min&&cleanAfter.length<=rule.max){
   const full=rule.cc+cleanAfter;
   return /^[1-9]\d{6,14}$/.test(full)?'+'+full:null;
  }
 }
 if(rule.t0&&nat.startsWith('0'))nat=nat.slice(1);
 else if(rule.t8&&nat.startsWith('8')&&nat.length===11)nat=nat.slice(1);
 if(nat.length<rule.min||nat.length>rule.max)return null;
 const full=rule.cc+nat;
 return /^[1-9]\d{6,14}$/.test(full)?'+'+full:null;
}
// ---- Owner Android Web Push alerts for new enquiries ----
// Delivery is AT-LEAST-ONCE, bounded and tracked in vows_notifications.
// Data-free Web Push: the service worker displays a generic notification. No customer PII is transmitted.
const NOTIFY_MAX_TRIES=8,NOTIFY_LEASE=120000,NOTIFY_HOURLY_CAP=20,NOTIFY_MAX_AGE=7*day,NOTIFY_THROTTLE_WAIT=600000;
const NOTIFY_BACKOFF=[60000,300000,900000,3600000,10800000,21600000,43200000];
// Errors that retrying cannot fix. Everything else is retried within the bound above.
const NOTIFY_PERMANENT=new Set(['E_SUBSCRIPTION_GONE','E_PUSH_REJECTED']);
const NOTIFY_ON="NOT EXISTS(SELECT 1 FROM vows_notify_meta WHERE key='disabled' AND value<>0)";
const NOTIFY_STATES=['queued','sending','retry','accepted','failed','skipped'];
const notifyRef=id=>'VOI-'+(typeof id==='string'&&/^[a-f0-9-]{8,36}$/.test(id)?id.replaceAll('-','').slice(0,8).toUpperCase():'UNKNOWN');
// Operational log line: fixed event names, error codes, counts and the public reference only. Never payloads, addresses or secrets.
function notifyLog(event,fields={}){
 const safe={vows_notify:event};
 for(const [k,v] of Object.entries(fields))if(typeof v==='number'||typeof v==='boolean'||(typeof v==='string'&&/^[A-Za-z0-9_:.-]{0,64}$/.test(v)))safe[k]=v;
 try{(event.endsWith('_failed')||event==='adopted'||event==='sweep_error'?console.warn:console.log)(JSON.stringify(safe))}catch{}
}
const errCode=e=>typeof e?.code==='string'&&/^E_[A-Z_]{3,40}$/.test(e.code)?e.code:(e instanceof TypeError?'E_TYPE':'E_UNKNOWN');
async function metaSet(db,key,value,add=false){
 try{await db.prepare(add?'INSERT INTO vows_notify_meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=value+excluded.value':'INSERT INTO vows_notify_meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').bind(key,value).run();return true}
 catch{notifyLog('meta_write_failed',{key});return false}
}
// VAPID JWT for empty-payload Web Push (RFC 8292). Private key is a Cloudflare secret, never committed.
const b64u=bytes=>{let s='';for(const b of bytes)s+=String.fromCharCode(b);return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')};
const utf=s=>new TextEncoder().encode(s);
async function vapidAuthorization(endpoint,env){
 const origin=new URL(endpoint).origin;
 const pem=String(env.VAPID_PRIVATE_KEY||'').replace(/\\n/g,'\n');
 const pub=String(env.VAPID_PUBLIC_KEY||'').trim();
 if(!pem||!validVapidPub(pub))throw Object.assign(new Error('Missing VAPID configuration'),{code:'E_CONFIG'});
 let key;
 try{
  const raw=Uint8Array.from(atob(pem.replace(/-----[^-]+-----/g,'').replace(/\s/g,'')),c=>c.charCodeAt(0));
  key=await crypto.subtle.importKey('pkcs8',raw,{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
 }catch{throw Object.assign(new Error('Invalid VAPID private key'),{code:'E_CONFIG'})}
 const header=b64u(utf(JSON.stringify({typ:'JWT',alg:'ES256'})));
 const payload=b64u(utf(JSON.stringify({aud:origin,exp:Math.floor(Date.now()/1000)+3600,sub:'mailto:hello@vowsofindia.live'})));
 const signed=header+'.'+payload;
 const sig=b64u(new Uint8Array(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,utf(signed))));
 return 'vapid t='+signed+'.'+sig+', k='+pub;
}
const validVapidPub=k=>{try{if(!str(k,120)||!/^[-_A-Za-z0-9]+$/.test(k))return false;const b=Uint8Array.from(atob(k.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-k.length%4)%4)),c=>c.charCodeAt(0));return b.length===65&&b[0]===4}catch{return false}};
const allowedPushEndpoint=value=>{try{const u=new URL(value);return u.protocol==='https:'&&u.port===''&&u.username===''&&u.password===''&&u.search.length<2048&&u.href.length<=2048&&['fcm.googleapis.com','updates.push.services.mozilla.com','push.services.mozilla.com','web.push.apple.com'].includes(u.hostname)}catch{return false}};
async function pushAdmin(req,env,method,body,now){
 const db=env.DB,q=(s,...a)=>db.prepare(s).bind(...a);
 const pub=String(env.VAPID_PUBLIC_KEY||'').trim();
 const configured=!!(env.VAPID_PRIVATE_KEY&&validVapidPub(pub));
 if(method==='GET'){
  try{
   const row=await q('SELECT endpoint FROM vows_push_subscriptions ORDER BY updated DESC LIMIT 1').first();
   const n=await q('SELECT count(*) AS n FROM vows_push_subscriptions').first();
   return json({installed:true,configured,publicKey:configured?pub:'',subscribed:n?.n>0,deviceCount:n?.n||0,activeEndpointHash:row?.endpoint?await hash(row.endpoint):null});
  }catch{
   return json({installed:false,configured:false,publicKey:'',subscribed:false,deviceCount:0,activeEndpointHash:null});
  }
 }
 if(method==='DELETE'){
  if(!str(body.endpoint,2048)||!allowedPushEndpoint(body.endpoint))return bad();
  await q('DELETE FROM vows_push_subscriptions WHERE endpoint=?',body.endpoint).run();return json({saved:true});
 }
 if(method!=='POST')return bad(405);
 if(!body.subscription||typeof body.subscription!=='object')return bad();
 const sub=body.subscription;
 if(!str(sub.endpoint,2048)||!allowedPushEndpoint(sub.endpoint)||!str(sub.keys?.p256dh,200)||!str(sub.keys?.auth,100)||!/^[-_A-Za-z0-9]+$/.test(sub.keys.p256dh)||!/^[-_A-Za-z0-9]+$/.test(sub.keys.auth))return bad();
 // One registered owner device: avoids multi-device partial delivery and repeated alerts.
 await db.batch([
  q('DELETE FROM vows_push_subscriptions'),
  q('INSERT INTO vows_push_subscriptions(endpoint,p256dh,auth,created,updated) VALUES(?,?,?,?,?)',sub.endpoint,sub.keys.p256dh,sub.keys.auth,now,now),
  q("UPDATE vows_notifications SET next_attempt=?,updated=? WHERE status IN('queued','retry') AND error='not_configured' AND "+NOTIFY_ON,now,now)
 ]);
 return json({saved:true});
}
// Writes the outcome of an attempt. Retried once; if D1 still refuses, the row stays 'sending' and is reclaimed after the
// lease, which can repeat a push accepted by the provider (at-least-once delivery).
async function notifyRecord(db,sql,args,ref){
 for(let i=0;i<2;i++){try{await db.prepare(sql).bind(...args).run();return true}catch{}}
 notifyLog('record_failed',{ref});await metaSet(db,'record_failures',1,true);return false
}
// One delivery attempt. The claim is a single atomic UPDATE that also enforces the kill switch, the attempt bound and the
// hourly cap (D1 executes each statement serially), so concurrent requests and sweeps cannot double-send or exceed the cap.
async function deliver(env,leadId){
 const db=env.DB,id='enq-'+leadId,ref=notifyRef(leadId),at=Date.now(),q=(s,...a)=>db.prepare(s).bind(...a);
 const subscription=await q('SELECT endpoint FROM vows_push_subscriptions ORDER BY updated DESC LIMIT 1').first();
 if(!subscription||!env.VAPID_PRIVATE_KEY||!validVapidPub(String(env.VAPID_PUBLIC_KEY||'').trim())){
  const u=await q("UPDATE vows_notifications SET error='not_configured',next_attempt=?,updated=? WHERE id=? AND status IN('queued','retry') AND next_attempt<=? AND "+NOTIFY_ON,at+300000,at,id,at).run();
  if(u.meta.changes)notifyLog('not_configured',{ref});
  return 'not_configured'
 }
 const claim=await q("UPDATE vows_notifications SET status='sending',attempts=attempts+1,lease_until=?,last_attempt=?,updated=? WHERE id=? AND next_attempt<=? AND attempts<? AND (status IN('queued','retry') OR (status='sending' AND lease_until<=?)) AND "+NOTIFY_ON+" AND (last_attempt>? OR (SELECT count(*) FROM vows_notifications WHERE last_attempt>?)<?)",
  at+NOTIFY_LEASE,at,at,id,at,NOTIFY_MAX_TRIES,at,at-3600000,at-3600000,NOTIFY_HOURLY_CAP).run();
 if(!claim.meta.changes){
  const t=await q("UPDATE vows_notifications SET error='throttled',next_attempt=?,updated=? WHERE id=? AND status IN('queued','retry') AND next_attempt<=? AND attempts<? AND "+NOTIFY_ON+" AND (SELECT count(*) FROM vows_notifications WHERE last_attempt>?)>=?",
   at+NOTIFY_THROTTLE_WAIT,at,id,at,NOTIFY_MAX_TRIES,at-3600000,NOTIFY_HOURLY_CAP).run();
  if(t.meta.changes){notifyLog('throttled',{ref});return 'throttled'}
  return 'skipped'
 }
 const row=await q('SELECT n.attempts AS tries,l.id AS lead,l.created AS created,l.status AS status FROM vows_notifications n LEFT JOIN vows_leads l ON l.id=n.lead_id WHERE n.id=?',id).first();
 if(!row||!row.lead||!(row.created>at-NOTIFY_MAX_AGE)){
  const why=row&&row.lead?'expired':'lead_removed';
  await notifyRecord(db,"UPDATE vows_notifications SET status='skipped',error=?,lease_until=0,updated=? WHERE id=? AND status='sending'",[why,Date.now(),id],ref);
  notifyLog('skipped',{ref,code:why});return 'skipped'
 }
 let sent=null,code=null;
 try{
  const auth=await vapidAuthorization(subscription.endpoint,env);
  const response=await fetch(subscription.endpoint,{method:'POST',headers:{Authorization:auth,TTL:'86400',Urgency:'high'},redirect:'manual'});
  try{await response.body?.cancel?.()}catch{}
  if(response.status===404||response.status===410){
   await q('DELETE FROM vows_push_subscriptions WHERE endpoint=?',subscription.endpoint).run();
   code='E_SUBSCRIPTION_GONE';
  }else if(!response.ok){code=response.status===429||response.status>=500?'E_PUSH_TRANSIENT':'E_PUSH_REJECTED'}
  else sent='push-accepted';
 }catch(e){code=errCode(e)}
 const done=Date.now();
 if(code===null){
  await notifyRecord(db,"UPDATE vows_notifications SET status='accepted',error='',provider_ref=?,lease_until=0,updated=? WHERE id=?",[sent,done,id],ref);
  notifyLog('accepted',{ref,attempts:row.tries});return 'accepted'
 }
 if(NOTIFY_PERMANENT.has(code)||row.tries>=NOTIFY_MAX_TRIES){
  await notifyRecord(db,"UPDATE vows_notifications SET status='failed',error=?,lease_until=0,updated=? WHERE id=?",[code,done,id],ref);
  notifyLog('delivery_failed',{ref,code,attempts:row.tries});return 'failed'
 }
 await notifyRecord(db,"UPDATE vows_notifications SET status='retry',error=?,lease_until=0,next_attempt=?,updated=? WHERE id=?",[code,done+NOTIFY_BACKOFF[Math.min(row.tries,NOTIFY_BACKOFF.length)-1],done,id],ref);
 notifyLog('retry_scheduled',{ref,code,attempts:row.tries});return 'retry'
}
// Retry sweep, run by the cron trigger. Adopts recent leads that have no notification row (only leads created on/after the
// enabled_from baseline and within NOTIFY_MAX_AGE, so historical leads are never backfilled), expires rows stuck in 'sending'
// beyond the attempt bound, delivers due rows, prunes old history and records a heartbeat visible at /api/owner/notifications.
export async function processNotifications(env){
 const db=env.DB,summary={disabled:false,adopted:0,expired:0,due:0,errors:0,outcomes:{}};
 if(!db)return summary;
 const at=Date.now(),q=(s,...a)=>db.prepare(s).bind(...a);
 const step=async(name,fn)=>{try{return await fn()}catch(e){summary.errors++;notifyLog('sweep_error',{step:name,code:errCode(e)});return null}};
 await metaSet(db,'last_sweep_at',at);
 const off=await step('read_switch',async()=>(await q("SELECT value FROM vows_notify_meta WHERE key='disabled'").first())?.value);
 if(off){summary.disabled=true;notifyLog('sweep',{disabled:true});return summary}
 const adopted=await step('adopt',()=>q("INSERT OR IGNORE INTO vows_notifications (id,lead_id,status,attempts,next_attempt,lease_until,last_attempt,error,provider_ref,created,updated) SELECT 'enq-'||l.id,l.id,'queued',0,?,0,0,'adopted','',?,? FROM vows_leads l WHERE l.created>=COALESCE((SELECT value FROM vows_notify_meta WHERE key='enabled_from'),9007199254740991) AND l.created>? AND "+NOTIFY_ON+" AND NOT EXISTS(SELECT 1 FROM vows_notifications n WHERE n.lead_id=l.id) LIMIT 20",at,at,at,at-NOTIFY_MAX_AGE).run());
 if(adopted&&adopted.meta.changes){summary.adopted=adopted.meta.changes;notifyLog('adopted',{count:summary.adopted});await metaSet(db,'adopted_total',summary.adopted,true)}
 const stuck=await step('expire_stuck',()=>q("UPDATE vows_notifications SET status='failed',error='lease_expired',updated=? WHERE status='sending' AND lease_until<=? AND attempts>=?",at,at,NOTIFY_MAX_TRIES).run());
 if(stuck&&stuck.meta.changes){summary.expired=stuck.meta.changes;notifyLog('delivery_failed',{code:'lease_expired',count:summary.expired})}
 const due=await step('select_due',async()=>(await q("SELECT lead_id FROM vows_notifications WHERE attempts<? AND ((status IN('queued','retry') AND next_attempt<=?) OR (status='sending' AND lease_until<=?)) ORDER BY next_attempt LIMIT 10",NOTIFY_MAX_TRIES,at,at).all()).results)||[];
 summary.due=due.length;
 for(const r of due){const o=await step('deliver',()=>deliver(env,r.lead_id));if(o)summary.outcomes[o]=(summary.outcomes[o]||0)+1}
 await step('prune',()=>q('DELETE FROM vows_notifications WHERE created<?',at-190*day).run());
 if(summary.errors){await metaSet(db,'sweep_errors',1,true);await metaSet(db,'last_sweep_error_at',at)}else await metaSet(db,'last_sweep_ok_at',at);
 notifyLog('sweep',{due:summary.due,adopted:summary.adopted,errors:summary.errors});
 return summary
}
// Owner-only health view and emergency switch (/api/owner/notifications, behind Cloudflare Access + owner check).
async function notifyHealth(db,now){
 const q=(s,...a)=>db.prepare(s).bind(...a);
 const meta={};for(const r of (await q('SELECT key,value FROM vows_notify_meta').all()).results)meta[r.key]=r.value;
 const counts={};for(const s of NOTIFY_STATES)counts[s]=0;
 for(const r of (await q('SELECT status,count(*) AS n FROM vows_notifications GROUP BY status').all()).results)counts[r.status]=r.n;
 const oldest=await q("SELECT min(created) AS c FROM vows_notifications WHERE status IN('queued','retry','sending')").first();
 const unqueued=await q("SELECT count(*) AS n FROM vows_leads l WHERE l.created>=COALESCE((SELECT value FROM vows_notify_meta WHERE key='enabled_from'),9007199254740991) AND l.created>? AND NOT EXISTS(SELECT 1 FROM vows_notifications n WHERE n.lead_id=l.id)",now-NOTIFY_MAX_AGE).first();
 const recent=(await q('SELECT lead_id,status,attempts,error,created,updated FROM vows_notifications ORDER BY created DESC LIMIT 20').all()).results.map(r=>({ref:notifyRef(r.lead_id),status:r.status,attempts:r.attempts,error:/^[A-Za-z_]{0,40}$/.test(r.error)?r.error:'',created:new Date(r.created).toISOString(),updated:new Date(r.updated).toISOString()}));
 const iso=v=>v?new Date(v).toISOString():null;
 return {installed:true,disabled:!!meta.disabled,enabled_from:iso(meta.enabled_from),counts,oldest_pending_minutes:oldest&&oldest.c?Math.floor((now-oldest.c)/60000):null,
  unqueued_recent:unqueued?unqueued.n:0,last_sweep_at:iso(meta.last_sweep_at),last_sweep_ok_at:iso(meta.last_sweep_ok_at),last_sweep_error_at:iso(meta.last_sweep_error_at),
  sweep_errors:meta.sweep_errors||0,enqueue_failures:meta.enqueue_failures||0,record_failures:meta.record_failures||0,adopted_total:meta.adopted_total||0,
  limits:{max_attempts:NOTIFY_MAX_TRIES,hourly_cap:NOTIFY_HOURLY_CAP,lease_seconds:NOTIFY_LEASE/1000,max_age_days:NOTIFY_MAX_AGE/day},recent}
}
async function notifyAdmin(db,method,body,now){
 if(method==='GET'){try{return json(await notifyHealth(db,now))}catch{return json({installed:false})}}
 if(method!=='POST')return bad(405);
 if(typeof body.disabled!=='boolean'||(body.discardPending!==undefined&&typeof body.discardPending!=='boolean'))return bad();
 const q=(s,...a)=>db.prepare(s).bind(...a),up="INSERT INTO vows_notify_meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value";
 const ops=[q(up,'disabled',body.disabled?1:0)];
 // Re-enabling moves the baseline forward so enquiries received while alerts were off are never backfilled.
 if(!body.disabled)ops.push(q("UPDATE vows_notify_meta SET value=max(value,?) WHERE key='enabled_from'",now));
 if(body.discardPending)ops.push(q("UPDATE vows_notifications SET status='skipped',error='discarded',lease_until=0,updated=? WHERE status IN('queued','retry')",now));
 await db.batch(ops);
 notifyLog(body.disabled?'alerts_disabled':'alerts_enabled',{discard:!!body.discardPending});
 return json({saved:true,disabled:body.disabled})
}
export default {async fetch(req,env,ctx){try{return await handle(req,env,ctx)}catch{return bad(503)}}};
