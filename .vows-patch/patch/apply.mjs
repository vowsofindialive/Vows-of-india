// Applies the enquiry e-mail alert integration to a checkout of vowsofindialive/Vows-of-india.
// Usage (from the unzipped bundle):  node patch/apply.mjs /path/to/Vows-of-india
// Every edit is an exact-anchor replacement that must match exactly once; if anything differs the script
// stops BEFORE writing any file, so a partial or wrong application is impossible.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const bundle = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repo = path.resolve(process.argv[2] || '');
if (!process.argv[2] || !fs.existsSync(path.join(repo, 'server/index.js'))) {
  console.error('Usage: node patch/apply.mjs <path to Vows-of-india checkout>'); process.exit(2);
}
const read = f => fs.readFileSync(path.join(repo, f), 'utf8');
const out = new Map();
function once(text, from, to, label) {
  const first = text.indexOf(from);
  if (first < 0) throw new Error('Anchor not found: ' + label);
  if (text.indexOf(from, first + 1) >= 0) throw new Error('Anchor not unique: ' + label);
  return text.slice(0, first) + to + text.slice(first + from.length);
}
try {
  // ---- server/index.js ----
  let s = read('server/index.js');
  if (s.includes('vows_notifications')) throw new Error('server/index.js already contains the notification integration');
  s = once(s, 'async function handle(req,env){', 'async function handle(req,env,ctx){', 'handle signature');
  s = once(s, "const admin=['/api/owner','/api/owner/settings','/api/owner/report','/api/owner/times'].includes(p);",
    "const admin=['/api/owner','/api/owner/settings','/api/owner/report','/api/owner/times','/api/owner/notifications'].includes(p);", 'admin route list');
  s = once(s, 'const halfHour=1800000;',
`const halfHour=1800000;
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
 const notifyLater=leadId=>{const job=deliver(env,leadId).catch(e=>notifyLog('deliver_error',{code:errCode(e)}));if(ctx&&typeof ctx.waitUntil==='function')ctx.waitUntil(job)};`, 'halfHour declaration');
  s = once(s, " if(p==='/api/owner/report'){", " if(p==='/api/owner/notifications')return notifyAdmin(db,method,body,now);\n if(p==='/api/owner/report'){", 'owner notifications route');
  s = once(s,
    "await stmt('INSERT OR IGNORE INTO vows_leads (id,created,payload,fingerprint,status) SELECT ?,?,?,?,? FROM vows_times WHERE starts=?',id,now,JSON.stringify(lead),fingerprint,'Consultation Scheduled',ms).run();",
    "const made=await addLead(id,stmt('INSERT OR IGNORE INTO vows_leads (id,created,payload,fingerprint,status) SELECT ?,?,?,?,? FROM vows_times WHERE starts=?',id,now,JSON.stringify(lead),fingerprint,'Consultation Scheduled',ms));", 'consultation insert');
  s = once(s, 'return saved?json({received:true,reserved:true}):bad(409)',
    'if(saved&&made.inserted&&made.queued)notifyLater(id);\n  return saved?json({received:true,reserved:true}):bad(409)', 'consultation return');
  s = once(s,
    "await stmt('INSERT OR IGNORE INTO vows_leads (id,created,payload,fingerprint) SELECT ?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM vows_leads WHERE fingerprint=? AND created>?)',id,now,JSON.stringify(lead),fingerprint,fingerprint,now-600000).run();",
    "const made=await addLead(id,stmt('INSERT OR IGNORE INTO vows_leads (id,created,payload,fingerprint) SELECT ?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM vows_leads WHERE fingerprint=? AND created>?)',id,now,JSON.stringify(lead),fingerprint,fingerprint,now-600000));", 'enquiry insert');
  s = once(s, 'return exists?json({received:true}):bad(409)',
    'if(exists&&made.inserted&&made.queued)notifyLater(id);\n return exists?json({received:true}):bad(409)', 'enquiry return');
  const block = fs.readFileSync(path.join(bundle, 'patch/notify-block.js'), 'utf8');
  s = once(s, 'export default {async fetch(req,env){try{return await handle(req,env)}catch{return bad(503)}}};',
    block + 'export default {async fetch(req,env,ctx){try{return await handle(req,env,ctx)}catch{return bad(503)}}};', 'default export');
  if (s.split(' if(env.ASSETS)').length !== 2) throw new Error("build/package.mjs anchor ' if(env.ASSETS)' must remain unique");
  out.set('server/index.js', s);

  // ---- deploy/worker.js ----
  let w = read('deploy/worker.js');
  w = once(w, "import app from '../dist/server/index.js';", "import app, {processNotifications} from '../dist/server/index.js';", 'worker import');
  w = once(w, 'export default { async fetch(req, env) {',
`export default {
  // Retry sweep for owner e-mail alerts (cron trigger in wrangler.jsonc). Not reachable over HTTP.
  async scheduled(event, env, ctx) {
    ctx.waitUntil(processNotifications(env).catch(() => console.warn(JSON.stringify({ vows_notify: 'sweep_crashed' }))));
  },
  async fetch(req, env, ctx) {`, 'worker fetch');
  w = once(w, 'return app.fetch(new Request(req, { headers }), env);', 'return app.fetch(new Request(req, { headers }), env, ctx);', 'worker app.fetch');
  out.set('deploy/worker.js', w);

  // ---- wrangler.jsonc (must be plain JSON; parsed and re-serialised) ----
  let cfg; try { cfg = JSON.parse(read('wrangler.jsonc')); } catch { throw new Error('wrangler.jsonc contains comments or is not plain JSON; add the send_email and triggers blocks by hand (see docs/ENQUIRY-ALERTS.md)'); }
  if (cfg.send_email || cfg.triggers) throw new Error('wrangler.jsonc already defines send_email or triggers; review by hand');
  cfg.send_email = [{name: 'EMAIL', allowed_destination_addresses: ['hello@vowsofindia.live']}];
  cfg.triggers = {crons: ['*/5 * * * *']};
  out.set('wrangler.jsonc', JSON.stringify(cfg, null, 2) + '\n');

  // ---- package.json ----
  out.set('package.json', once(read('package.json'), 'node deploy/test-auth.mjs"', 'node deploy/test-auth.mjs && node build/test-notifications.mjs"', 'npm test script'));

  // ---- new files ----
  for (const f of ['drizzle/0003_enquiry_notifications.sql', 'build/test-notifications.mjs', 'docs/ENQUIRY-ALERTS.md', 'deploy/d1-migrations-baseline.sql', 'build/test-migration-baseline.sh']) {
    if (fs.existsSync(path.join(repo, f))) throw new Error('Refusing to overwrite existing ' + f);
    out.set(f, fs.readFileSync(path.join(bundle, f), 'utf8'));
  }
} catch (e) { console.error('NOT APPLIED (no files were written): ' + e.message); process.exit(1); }

for (const [f, text] of out) { fs.mkdirSync(path.dirname(path.join(repo, f)), {recursive: true}); fs.writeFileSync(path.join(repo, f), text, f.endsWith('.sh') ? {mode: 0o755} : undefined); console.log('wrote', f); }
console.log('Done. Run: npm run build && npm test');
