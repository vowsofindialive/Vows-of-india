const day=86400000;
const json=(obj,status=200)=>Response.json(obj,{status,headers:{'Cache-Control':'no-store','X-Robots-Tag':'noindex','X-Content-Type-Options':'nosniff'}});
const bad=(s=400)=>json({ok:false},s);
const uuid=()=>crypto.randomUUID().replaceAll('-','');
const hash=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),b=>b.toString(16).padStart(2,'0')).join('');
const str=(v,n)=>typeof v==='string'&&v.length<=n;
const clean=(s,n=100)=>str(s,n)?s.trim():'';
const tag=s=>/^[a-zA-Z][\w.-]{0,59}$/.test(clean(s))?s:'';
const codes=['New','Contacted','Interested','Consultation Scheduled','Proposal Sent','Confirmed','Closed'];
async function handle(req,env){
 const url=new URL(req.url),p=url.pathname,method=req.method;
 if(!p.startsWith('/api/')){
  if(env.ASSETS)return env.ASSETS.fetch(req);
  return new Response('<title>Vows of India</title><h1>We could not find this page.</h1><a href="/">Explore India</a>',{status:404,headers:{'Content-Type':'text/html;charset=utf-8'}})
 }
 const admin=['/api/owner','/api/owner/settings','/api/owner/report','/api/owner/times'].includes(p);
 if(admin&&(!env.VOWS_OWNER_EMAIL||!req.headers.get('oai-authenticated-user-id')||req.headers.get('oai-authenticated-user-email')?.toLowerCase()!==env.VOWS_OWNER_EMAIL.toLowerCase()))return bad(403);
 let body={};
 if(method!=='GET'){
  if(req.headers.get('origin')!==url.origin||!req.headers.get('content-type')?.startsWith('application/json'))return bad(403);
  if(Number(req.headers.get('content-length'))>16000)return bad(413);
  try{const text=await req.text();if(text.length>13000)return bad(413);body=JSON.parse(text);if(!body||typeof body!=='object')return bad()}catch{return bad()}
 }
 const db=env.DB,now=Date.now(),stmt=(s,...args)=>db.prepare(s).bind(...args);
 const halfHour=1800000;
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
  await stmt('INSERT OR IGNORE INTO vows_leads (id,created,payload,fingerprint,status) SELECT ?,?,?,?,? FROM vows_times WHERE starts=?',id,now,JSON.stringify(lead),fingerprint,'Consultation Scheduled',ms).run();
  const saved=await stmt('SELECT 1 FROM vows_leads WHERE id=? AND fingerprint=?',id,fingerprint).first();
  return saved?json({received:true,reserved:true}):bad(409)
 }
 const fingerprint=await hash(contact+message);
 await stmt('INSERT OR IGNORE INTO vows_leads (id,created,payload,fingerprint) SELECT ?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM vows_leads WHERE fingerprint=? AND created>?)',id,now,JSON.stringify(lead),fingerprint,fingerprint,now-600000).run();
 const exists=await stmt('SELECT 1 FROM vows_leads WHERE fingerprint=? AND (id=? OR created>?)',fingerprint,id,now-600000).first();
 return exists?json({received:true}):bad(409)
}
export default {async fetch(req,env){try{return await handle(req,env)}catch{return bad(503)}}};
