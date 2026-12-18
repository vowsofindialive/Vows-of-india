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
 const admin=['/api/owner','/api/owner/settings','/api/owner/report','/api/owner/times','/api/owner/notifications'].includes(p);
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
 if(admin){
 if(method==='GET'){
 const rows=await stmt('SELECT id,created,payload,status,notes,followup FROM vows_leads WHERE created>? ORDER BY created DESC LIMIT 100 OFFSET ?',now-180*day,Math.max(0,parseInt(url.searchParams.get('offset'))||0)).all();
 return json({leads:rows.results.map(({payload,...r})=>({...JSON.parse(payload),...r}))})
 }
 if(!str(body.id,40))return bad();
 if(method==='DELETE'){await db.batch([stmt("DELETE FROM vows_times WHERE starts=(SELECT json_extract(payload,'$.hold') FROM vows_leads WHERE id=?)",body.id),stmt('DELETE FROM vows_leads WHERE id=?',body.id)]);return json({ok:true})}
 if(method!=='PATCH'||!codes.includes(body.status)||!str(body.notes,2000)||!str(body.followup,10))return bad();
 const result=await stmt('UPDATE vows_leads SET status=?,notes=?,followup=? WHERE id=?',body.status,body.notes,body.followup,body.id).run();return result.meta.changes?json({ok:true}):bad(404)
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
 if(channel==='Email'?!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact):channel!=='WhatsApp'||!/^\+[1-9]\d{6,14}$/.test(contact.replaceAll(' ','')))return bad();
 const lead={method:channel,contact,message,consent,campaign:{}};
 for(const k of ['name','origin','country','destination','guests','slot','utc'])lead[k]=clean(body[k],160);
 for(const k of ['source','medium','campaign','content','term'])lead.campaign[k]=tag(body.campaign?.[k]);
 if(body.hold){
  const ms=Date.parse(body.hold);
  if(!canOffer(ms)||new Date(ms).toISOString()!==body.hold||body.hold!==lead.utc)return bad(409);
  lead.hold=ms;
  const fingerprint=await hash(contact+message+body.hold);
  const made=await addLead(id,stmt('INSERT OR IGNORE INTO vows_leads (id,created,payload,fingerprint,status) SELECT ?,?,?,?,? FROM vows_times WHERE starts=?',id,now,JSON.stringify(lead),fingerprint,'Consultation Scheduled',ms));
  const saved=await stmt('SELECT 1 FROM vows_leads WHERE id=? AND fingerprint=?',id,fingerprint).first();
  if(saved&&made.inserted&&made.queued)notifyLater(id);
  return saved?json({received:true,reserved:true}):bad(409)
 }
 const fingerprint=await hash(contact+message);
 const made=await addLead(id,stmt('INSERT OR IGNORE INTO vows_leads (id,created,payload,fingerprint) SELECT ?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM vows_leads WHERE fingerprint=? AND created>?)',id,now,JSON.stringify(lead),fingerprint,fingerprint,now-600000));
 const exists=await stmt('SELECT 1 FROM vows_leads WHERE fingerprint=? AND (id=? OR created>?)',fingerprint,id,now-600000).first();
 if(exists&&made.inserted&&made.queued)notifyLater(id);
 return exists?json({received:true}):bad(409)
}
// ---- Owner e-mail alerts for new enquiries (see docs/ENQUIRY-ALERTS.md) ----
// Delivery is AT-LEAST-ONCE, bounded and tracked in vows_notifications. The notification row is written in the
// same D1 batch (transaction) as the lead, so a row exists only for a lead this request genuinely inserted.
// No customer data is ever placed in the message, the notification table, health output or logs.
const NOTIFY_TO='hello@vowsofindia.live',NOTIFY_FROM='notifications@vowsofindia.live',OWNER_URL='https://vowsofindia.live/owner/';
const NOTIFY_SUBJECT='New Wedding Enquiry | Vows of India';
const NOTIFY_MAX_TRIES=8,NOTIFY_LEASE=120000,NOTIFY_HOURLY_CAP=20,NOTIFY_MAX_AGE=7*day,NOTIFY_THROTTLE_WAIT=600000;
const NOTIFY_BACKOFF=[60000,300000,900000,3600000,10800000,21600000,43200000];
// Errors that retrying cannot fix. Everything else is retried within the bound above.
const NOTIFY_PERMANENT=new Set(['E_VALIDATION_ERROR','E_FIELD_MISSING','E_TOO_MANY_RECIPIENTS','E_TOO_MANY_ATTACHMENTS','E_CONTENT_TOO_LARGE','E_RECIPIENT_SUPPRESSED','E_HEADER_NOT_ALLOWED','E_HEADER_USE_API_FIELD','E_HEADER_VALUE_INVALID','E_HEADER_VALUE_TOO_LONG','E_HEADER_NAME_INVALID','E_HEADERS_TOO_LARGE','E_HEADERS_TOO_MANY','E_TYPE']);
const NOTIFY_ON="NOT EXISTS(SELECT 1 FROM vows_notify_meta WHERE key='disabled' AND value<>0)";
const NOTIFY_STATES=['queued','sending','retry','accepted','failed','skipped'];
const MONTHS=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const istStamp=ms=>{const d=new Date(ms+19800000),p=n=>String(n).padStart(2,'0');return d.getUTCDate()+' '+MONTHS[d.getUTCMonth()]+' '+d.getUTCFullYear()+', '+p(d.getUTCHours())+':'+p(d.getUTCMinutes())+' IST'};
const escapeHtml=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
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
export function buildNotificationEmail({id,created,status}){
 const ref=notifyRef(id);
 const state=codes.includes(status)?status:'New';
 const received=Number.isFinite(created)?istStamp(created):'Unknown';
 const text=['A new wedding enquiry has been received on Vows of India.','','Enquiry reference: '+ref,'Received: '+received,'Status: '+state,'','Review securely:',OWNER_URL,'','This is an automated notification from Vows of India.'].join('\n');
 const row=(k,v)=>'<tr><td style="padding:6px 16px 6px 0;color:#8a7466;font-size:14px">'+k+'</td><td style="padding:6px 0;font-size:14px;color:#2b2320">'+escapeHtml(v)+'</td></tr>';
 const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+NOTIFY_SUBJECT+'</title></head><body style="margin:0;background:#f6f1ea">'
  +'<div style="max-width:560px;margin:0 auto;padding:24px 16px;font-family:Georgia,\'Times New Roman\',serif;color:#2b2320">'
  +'<div style="background:#ffffff;border:1px solid #e7dccd;border-radius:10px;padding:28px 24px">'
  +'<p style="margin:0 0 6px;font-size:12px;letter-spacing:.16em;text-transform:uppercase;color:#8a5a44">Vows of India</p>'
  +'<h1 style="margin:0 0 16px;font-size:22px;font-weight:normal;line-height:1.3">A new wedding enquiry has arrived</h1>'
  +'<p style="margin:0 0 16px;font-size:15px;line-height:1.6">A new wedding enquiry has been received on Vows of India.</p>'
  +'<table role="presentation" style="border-collapse:collapse;margin:0 0 22px">'+row('Enquiry reference',ref)+row('Received',received)+row('Status',state)+'</table>'
  +'<p style="margin:0 0 22px"><a href="'+OWNER_URL+'" style="display:inline-block;padding:12px 22px;background:#7a2e2e;color:#ffffff;text-decoration:none;border-radius:6px;font-size:15px">Review securely</a></p>'
  +'<p style="margin:0;font-size:12px;line-height:1.6;color:#8a7466">This is an automated notification from Vows of India. Enquiry details are shown only in the secure dashboard.</p>'
  +'</div></div></body></html>';
 return {subject:NOTIFY_SUBJECT,text,html}
}
// Writes the outcome of an attempt. Retried once; if D1 still refuses, the row stays 'sending' and is reclaimed after the
// lease, which can repeat an e-mail the provider already accepted (documented at-least-once case).
async function notifyRecord(db,sql,args,ref){
 for(let i=0;i<2;i++){try{await db.prepare(sql).bind(...args).run();return true}catch{}}
 notifyLog('record_failed',{ref});await metaSet(db,'record_failures',1,true);return false
}
// One delivery attempt. The claim is a single atomic UPDATE that also enforces the kill switch, the attempt bound and the
// hourly cap (D1 executes each statement serially), so concurrent requests and sweeps cannot double-send or exceed the cap.
async function deliver(env,leadId){
 const db=env.DB,id='enq-'+leadId,ref=notifyRef(leadId),at=Date.now(),q=(s,...a)=>db.prepare(s).bind(...a);
 if(!env.EMAIL||typeof env.EMAIL.send!=='function'){
  await q("UPDATE vows_notifications SET error='not_configured',next_attempt=?,updated=? WHERE id=? AND status IN('queued','retry') AND next_attempt<=? AND "+NOTIFY_ON,at+3600000,at,id,at).run();
  notifyLog('not_configured',{ref});return 'not_configured'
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
  const mail=buildNotificationEmail({id:row.lead,created:row.created,status:row.status});
  const result=await env.EMAIL.send({from:{email:NOTIFY_FROM,name:'Vows of India'},to:NOTIFY_TO,subject:mail.subject,html:mail.html,text:mail.text});
  sent=typeof result?.messageId==='string'?result.messageId.slice(0,200):''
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
 if(method!=='POST'||typeof body.disabled!=='boolean'||(body.discardPending!==undefined&&typeof body.discardPending!=='boolean'))return bad();
 const q=(s,...a)=>db.prepare(s).bind(...a),up="INSERT INTO vows_notify_meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value";
 const ops=[q(up,'disabled',body.disabled?1:0)];
 // Re-enabling moves the baseline forward so enquiries received while alerts were off are never backfilled.
 if(!body.disabled)ops.push(q("UPDATE vows_notify_meta SET value=max(value,?) WHERE key='enabled_from'",now+1));
 if(body.discardPending)ops.push(q("UPDATE vows_notifications SET status='skipped',error='discarded',lease_until=0,updated=? WHERE status IN('queued','retry')",now));
 await db.batch(ops);
 notifyLog(body.disabled?'alerts_disabled':'alerts_enabled',{discard:!!body.discardPending});
 return json({saved:true,disabled:body.disabled})
}
export default {async fetch(req,env,ctx){try{return await handle(req,env,ctx)}catch{return bad(503)}}};
