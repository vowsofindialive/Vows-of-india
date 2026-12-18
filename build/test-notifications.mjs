// Owner e-mail alert tests. Runs against the BUILT bundle (dist/server/index.js, produced by `npm run build`), an in-memory
// SQLite stand-in for D1 with transactional batches, and a fake mail binding. No network, no real e-mail.
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import * as built from '../dist/server/index.js';

const app = built.default, {processNotifications, buildNotificationEmail} = built;
assert.equal(typeof processNotifications, 'function', 'build must keep the named processNotifications export used by deploy/worker.js');
assert.equal(typeof buildNotificationEmail, 'function');

// Capture every log line the code emits so we can prove no customer data is ever logged.
const logs = [];
for (const level of ['log', 'warn', 'error', 'info']) { const orig = console[level]; console[level] = (...a) => { const line = a.map(String).join(' '); if (line.includes('vows_notify')) logs.push(line); else orig(...a); }; }
const say = m => process.stdout.write(m + '\n');

const origin = 'https://example.invalid';
const migrations = ['0000_vows', '0001_planning', '0002_consultations', '0003_enquiry_notifications'].map(n => fs.readFileSync('drizzle/' + n + '.sql', 'utf8'));
const BACKOFF = [60000, 300000, 900000, 3600000, 10800000, 21600000, 43200000];

function makeDb(applied = 4) { const db = new DatabaseSync(':memory:'); migrations.slice(0, applied).forEach(sql => db.exec(sql)); return db; }
// D1-shaped wrapper. batch() is transactional like D1: a failing statement rolls the whole batch back.
function d1(db, hooks) {
  return {
    prepare(sql) {
      hooks.onPrepare?.(sql);
      const q = db.prepare(sql);
      return {bind: (...a) => ({
        first: async () => { await null; hooks.onRun?.(sql); return q.get(...a) ?? null; },
        run: async () => { await null; if (hooks.gate) await hooks.gate(sql); hooks.onRun?.(sql); return {meta: q.run(...a)}; },
        all: async () => { await null; hooks.onRun?.(sql); return {results: q.all(...a)}; },
        runSync: () => { hooks.onRun?.(sql); return {meta: q.run(...a)}; }
      })};
    },
    async batch(stmts) {
      await null;
      db.exec('BEGIN');
      try { const r = stmts.map(s => s.runSync()); db.exec('COMMIT'); return r; }
      catch (e) { db.exec('ROLLBACK'); throw e; }
    }
  };
}
function fakeEmail() {
  const mail = {sent: [], script: [], calls: 0, delay: 0};
  mail.send = async msg => {
    mail.calls++;
    if (mail.delay) await new Promise(r => setTimeout(r, mail.delay));
    const next = mail.script.length ? mail.script.shift() : 'ok';
    if (next !== 'ok') throw next;
    mail.sent.push(structuredClone(msg));
    return {messageId: 'msg-' + mail.sent.length};
  };
  return mail;
}
function setup({applied = 4, email = true} = {}) {
  const raw = makeDb(applied), mail = fakeEmail(), hooks = {};
  const env = {VOWS_OWNER_EMAIL: 'owner@example.invalid', DB: d1(raw, hooks)};
  if (email) env.EMAIL = mail;
  const ctx = {jobs: [], waitUntil(p) { this.jobs.push(p); }};
  return {raw, mail, env, ctx, hooks};
}
const flush = async ctx => { while (ctx.jobs.length) await Promise.all(ctx.jobs.splice(0)); };
let ipCounter = 0;
async function call(t, path, data, {owner = false, method = data ? 'POST' : 'GET', ip} = {}) {
  const headers = {origin, 'content-type': 'application/json', 'cf-connecting-ip': ip || '203.0.113.' + (++ipCounter)};
  if (owner) Object.assign(headers, {'oai-authenticated-user-id': 'fixture', 'oai-authenticated-user-email': t.env.VOWS_OWNER_EMAIL});
  return app.fetch(new Request(origin + path, {method, headers, body: data ? JSON.stringify(data) : undefined}), t.env, t.ctx);
}
const PII = ['Asha', 'Verma', 'Mumbai', 'example.invalid', 'Zorblat', 'Quincy', 'lagoon', '9876543210', 'Udaipur', 'PRIVATE', 'secret provider text'];
const enq = (over = {}) => ({id: crypto.randomUUID(), name: 'Asha Verma', origin: 'Mumbai', method: 'Email', contact: 'asha' + Math.random().toString(36).slice(2, 8) + '@example.invalid', consent: true, message: 'Unique message ' + Math.random(), ...over});
const rows = (t, sql = 'SELECT * FROM vows_notifications ORDER BY created, id') => t.raw.prepare(sql).all();
const count = (t, table, where = '') => t.raw.prepare('SELECT count(*) AS n FROM ' + table + (where ? ' WHERE ' + where : '')).get().n;
const meta = (t, k) => t.raw.prepare('SELECT value FROM vows_notify_meta WHERE key=?').get(k)?.value;
const due = t => t.raw.prepare('UPDATE vows_notifications SET next_attempt=0').run();
const health = async t => (await call(t, '/api/owner/notifications', null, {owner: true, method: 'GET'})).json();

// 1. A genuinely new enquiry creates exactly one notification and one e-mail.
{
  const t = setup(), e = enq();
  const r = await call(t, '/api/enquiry', e);
  assert.equal(r.status, 200); assert.equal((await r.json()).received, true);
  await flush(t.ctx);
  const all = rows(t); assert.equal(all.length, 1);
  const [n] = all;
  assert.equal(n.id, 'enq-' + e.id); assert.equal(n.lead_id, e.id); assert.equal(n.status, 'accepted'); assert.equal(n.attempts, 1); assert.equal(n.error, ''); assert.equal(n.provider_ref, 'msg-1');
  assert.equal(t.mail.sent.length, 1);
  const m = t.mail.sent[0];
  assert.equal(m.to, 'hello@vowsofindia.live'); assert.equal(m.from.email, 'notifications@vowsofindia.live'); assert.equal(m.subject, 'New Wedding Enquiry | Vows of India'); assert(m.html && m.text);
  say('1 new enquiry -> one durable notification, one e-mail to hello@vowsofindia.live: passed');
}

// 2. Duplicates never notify again.
{
  const t = setup(), e = enq();
  for (let i = 0; i < 3; i++) assert.equal((await call(t, '/api/enquiry', e)).status, 200);
  assert.equal((await call(t, '/api/enquiry', {...e, id: crypto.randomUUID()})).status, 200);
  await flush(t.ctx);
  assert.equal(count(t, 'vows_leads'), 1); assert.equal(count(t, 'vows_notifications'), 1); assert.equal(t.mail.sent.length, 1);
  const slot = new Date(Math.ceil(Date.now() / 1800000 + 8) * 1800000).toISOString();
  t.raw.prepare('INSERT INTO vows_times VALUES(?)').run(Date.parse(slot));
  const h = enq({utc: slot, hold: slot});
  assert.equal((await (await call(t, '/api/enquiry', h)).json()).reserved, true);
  assert.equal((await (await call(t, '/api/enquiry', h)).json()).reserved, true);
  assert.equal((await call(t, '/api/enquiry', {...h, id: crypto.randomUUID()})).status, 409);
  await flush(t.ctx);
  assert.equal(count(t, 'vows_leads'), 2); assert.equal(count(t, 'vows_notifications'), 2); assert.equal(t.mail.sent.length, 2);
  assert(t.mail.sent[1].text.includes('Status: Consultation Scheduled'));
  say('2 duplicate enquiries and repeated consultation holds create no extra notification: passed');
}

// 3. Invalid enquiries never notify.
{
  const t = setup();
  for (const b of [{consent: false}, {name: ''}, {contact: 'not-an-email'}, {company: 'bot'}, {id: 'nope'}, {message: ''}, {method: 'Fax'}])
    assert.equal((await call(t, '/api/enquiry', enq(b))).status, 400);
  await flush(t.ctx);
  assert.equal(count(t, 'vows_leads'), 0); assert.equal(count(t, 'vows_notifications'), 0); assert.equal(t.mail.calls, 0);
  say('3 invalid enquiries create no notification: passed');
}

// 4. Rate-limited requests never notify.
{
  const t = setup(); let ok = 0, limited = 0;
  for (let i = 0; i < 15; i++) { const r = await call(t, '/api/enquiry', enq(), {ip: '198.51.100.7'}); r.status === 200 ? ok++ : r.status === 429 ? limited++ : assert.fail('unexpected ' + r.status); }
  await flush(t.ctx);
  assert.equal(ok, 12); assert.equal(limited, 3); assert.equal(count(t, 'vows_notifications'), 12); assert.equal(t.mail.sent.length, 12);
  say('4 rate-limited requests create no notification: passed');
}

// 5. Database failures: lead failure -> nothing; alert-queue failure -> enquiry saved, failure counted+logged, recovered by cron.
{
  const t = setup();
  t.hooks.onPrepare = sql => { if (sql.includes('INSERT OR IGNORE INTO vows_leads')) throw new Error('simulated D1 outage'); };
  assert.equal((await call(t, '/api/enquiry', enq())).status, 503);
  await flush(t.ctx);
  assert.equal(count(t, 'vows_leads'), 0); assert.equal(count(t, 'vows_notifications'), 0); assert.equal(t.mail.calls, 0);

  const u = setup(); let queueDown = true;
  u.hooks.onPrepare = sql => { if (queueDown && sql.startsWith('INSERT OR IGNORE INTO vows_notifications') && sql.includes('FROM vows_leads WHERE id=?')) throw new Error('queue unavailable'); };
  const before = logs.length;
  assert.equal((await call(u, '/api/enquiry', enq())).status, 200);
  await flush(u.ctx);
  assert.equal(count(u, 'vows_leads'), 1); assert.equal(count(u, 'vows_notifications'), 0); assert.equal(u.mail.calls, 0);
  assert.equal(meta(u, 'enqueue_failures'), 1);
  assert(logs.slice(before).some(l => l.includes('"vows_notify":"enqueue_failed"')));
  assert.equal((await health(u)).unqueued_recent, 1, 'missing alert is visible in the owner health view');
  queueDown = false;
  const s = await processNotifications(u.env);
  assert.equal(s.adopted, 1); assert.equal(u.mail.sent.length, 1); assert.equal(rows(u)[0].status, 'accepted');
  assert.equal(meta(u, 'adopted_total'), 1); assert.equal((await health(u)).unqueued_recent, 0);

  // transient: the batch fails once, the immediate retry of the enqueue succeeds -> normal immediate delivery, no failure counted
  const v = setup(); let once = true;
  v.hooks.onPrepare = sql => { if (once && sql.startsWith('INSERT OR IGNORE INTO vows_notifications') && sql.includes('FROM vows_leads WHERE id=?')) { once = false; throw new Error('blip'); } };
  assert.equal((await call(v, '/api/enquiry', enq())).status, 200); await flush(v.ctx);
  assert.equal(v.mail.sent.length, 1); assert.equal(meta(v, 'enqueue_failures'), undefined);
  say('5 database failure: no alert for unsaved leads; queue failure keeps the enquiry, is counted, logged, visible and recovered by cron: passed');
}

// 6. Provider failure never fails the enquiry.
{
  const t = setup(); t.mail.script.push({code: 'E_INTERNAL_SERVER_ERROR', message: 'secret provider text'});
  const r = await call(t, '/api/enquiry', enq());
  assert.equal(r.status, 200); assert.equal((await r.json()).received, true);
  await flush(t.ctx);
  const [n] = rows(t);
  assert.equal(n.status, 'retry'); assert.equal(n.attempts, 1); assert.equal(n.error, 'E_INTERNAL_SERVER_ERROR'); assert(n.next_attempt > Date.now());
  assert(!JSON.stringify(n).includes('secret provider text'));
  say('6 provider failure leaves the enquiry successful and the alert queued for retry: passed');
}

// 7. Retryable errors back off exponentially and stop after 8 attempts.
{
  const t = setup(); t.mail.script.push(...Array(20).fill({code: 'E_RATE_LIMIT_EXCEEDED'}));
  await call(t, '/api/enquiry', enq()); await flush(t.ctx);
  for (let attempt = 1; attempt <= 7; attempt++) {
    const [n] = rows(t);
    assert.equal(n.status, 'retry'); assert.equal(n.attempts, attempt);
    assert.equal(n.next_attempt - n.updated, BACKOFF[attempt - 1], 'backoff after attempt ' + attempt);
    const calls = t.mail.calls; await processNotifications(t.env); assert.equal(t.mail.calls, calls, 'no send before the retry time');
    due(t); await processNotifications(t.env);
  }
  const [last] = rows(t);
  assert.equal(last.status, 'failed'); assert.equal(last.attempts, 8); assert.equal(last.error, 'E_RATE_LIMIT_EXCEEDED');
  due(t); await processNotifications(t.env); await processNotifications(t.env);
  assert.equal(t.mail.calls, 8); assert.equal(rows(t)[0].attempts, 8);
  say('7 retryable errors: exponential backoff, bounded at 8 attempts, no unlimited loop: passed');
}

// 8. Permanent and unknown errors; only fixed error codes are stored.
{
  const t = setup(); t.mail.script.push({code: 'E_VALIDATION_ERROR', message: 'bad'});
  await call(t, '/api/enquiry', enq()); await flush(t.ctx);
  let [n] = rows(t); assert.equal(n.status, 'failed'); assert.equal(n.attempts, 1); assert.equal(n.error, 'E_VALIDATION_ERROR');
  const u = setup(); u.mail.script.push(new TypeError('malformed'));
  await call(u, '/api/enquiry', enq()); await flush(u.ctx);
  [n] = rows(u); assert.equal(n.status, 'failed'); assert.equal(n.error, 'E_TYPE');
  const v = setup(), e = enq({message: 'PRIVATE-WEDDING-DETAILS'}); v.mail.script.push(new Error('failed for ' + e.contact + ' ' + e.message));
  await call(v, '/api/enquiry', e); await flush(v.ctx);
  [n] = rows(v); assert.equal(n.status, 'retry'); assert.equal(n.error, 'E_UNKNOWN');
  assert(!JSON.stringify(n).includes(e.contact) && !JSON.stringify(n).includes('PRIVATE'));
  say('8 permanent/unknown errors: no pointless retries, fixed error categories only: passed');
}

// 9. Concurrency, leases and stale 'sending' rows.
{
  const t = setup(), e = enq(); t.mail.delay = 15;
  const same = Array.from({length: 8}, () => call(t, '/api/enquiry', e));
  const other = Array.from({length: 8}, () => call(t, '/api/enquiry', {...e, id: crypto.randomUUID()}));
  for (const r of await Promise.all([...same, ...other])) assert.equal(r.status, 200);
  await Promise.all([flush(t.ctx), processNotifications(t.env), processNotifications(t.env), processNotifications(t.env)]);
  await flush(t.ctx);
  assert.equal(count(t, 'vows_leads'), 1); assert.equal(count(t, 'vows_notifications'), 1); assert.equal(t.mail.calls, 1);

  const r3 = setup({email: false}); await call(r3, '/api/enquiry', enq()); await flush(r3.ctx);
  r3.env.EMAIL = r3.mail; r3.mail.delay = 15; due(r3);
  await Promise.all([processNotifications(r3.env), processNotifications(r3.env), processNotifications(r3.env)]);
  assert.equal(r3.mail.calls, 1); assert.equal(rows(r3)[0].status, 'accepted'); assert.equal(rows(r3)[0].attempts, 1);

  const t2 = setup({email: false}); await call(t2, '/api/enquiry', enq()); await flush(t2.ctx);
  t2.env.EMAIL = t2.mail; t2.raw.prepare("UPDATE vows_notifications SET status='sending',lease_until=?,next_attempt=0,attempts=1").run(Date.now() + 60000);
  await processNotifications(t2.env); assert.equal(t2.mail.calls, 0, 'live lease is respected');
  t2.raw.prepare('UPDATE vows_notifications SET lease_until=?').run(Date.now() - 1);
  await processNotifications(t2.env); assert.equal(t2.mail.calls, 1, 'expired lease is reclaimed'); assert.equal(rows(t2)[0].status, 'accepted'); assert.equal(rows(t2)[0].attempts, 2);

  const t3 = setup({email: false}); await call(t3, '/api/enquiry', enq()); await flush(t3.ctx);
  t3.env.EMAIL = t3.mail; t3.raw.prepare("UPDATE vows_notifications SET status='sending',lease_until=?,next_attempt=0,attempts=8").run(Date.now() - 1);
  await processNotifications(t3.env);
  assert.equal(t3.mail.calls, 0); assert.equal(rows(t3)[0].status, 'failed'); assert.equal(rows(t3)[0].error, 'lease_expired');
  say('9 concurrency: one notification/e-mail; leases respected and reclaimed; crashed sends never exceed 8 attempts: passed');
}

// 10 + audit 11. Historical leads: 12 synthetic leads exist before the migration and can never be queued or backfilled.
{
  const t = setup({applied: 3});
  const old = Array.from({length: 12}, (_, i) => ({id: crypto.randomUUID(), created: Date.now() - 2000 - i * 3600000}));
  for (const o of old) t.raw.prepare('INSERT INTO vows_leads (id,created,payload,fingerprint) VALUES (?,?,?,?)').run(o.id, o.created, JSON.stringify({name: 'Old'}), 'fp' + o.id);
  const before = t.raw.prepare('SELECT * FROM vows_leads ORDER BY id').all();
  t.raw.exec(migrations[3]);
  const baseline = meta(t, 'enabled_from');
  t.raw.exec(migrations[3]);
  assert.equal(meta(t, 'enabled_from'), baseline, 're-running 0003 must not move the baseline'); assert.equal(meta(t, 'disabled'), 0);
  const tables = t.raw.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all().map(r => r.name);
  assert.deepEqual(tables.filter(n => n.startsWith('vows_')), ['vows_activity', 'vows_leads', 'vows_limits', 'vows_links', 'vows_notifications', 'vows_notify_meta', 'vows_settings', 'vows_times']);
  assert.deepEqual(t.raw.prepare('SELECT * FROM vows_leads ORDER BY id').all(), before);
  assert.equal(count(t, 'vows_leads', "created >= (SELECT value FROM vows_notify_meta WHERE key='enabled_from')"), 0, 'runbook check query');
  for (let i = 0; i < 3; i++) await processNotifications(t.env);
  assert.equal(count(t, 'vows_notifications'), 0); assert.equal(t.mail.calls, 0);
  assert.equal((await health(t)).unqueued_recent, 0);
  // an owner status update on an old lead must not make it eligible
  assert.equal((await call(t, '/api/owner', {id: old[0].id, status: 'Contacted', notes: '', followup: ''}, {owner: true, method: 'PATCH'})).status, 200);
  await processNotifications(t.env); assert.equal(count(t, 'vows_notifications'), 0);
  // a lead after the baseline but never queued is adopted once; one older than the 7-day window is not
  const fresh = crypto.randomUUID();
  t.raw.prepare('INSERT INTO vows_leads (id,created,payload,fingerprint) VALUES (?,?,?,?)').run(fresh, Date.now(), '{}', 'fpfresh');
  await processNotifications(t.env); await processNotifications(t.env);
  assert.equal(count(t, 'vows_notifications'), 1); assert.equal(t.mail.calls, 1);
  t.raw.prepare('DELETE FROM vows_leads WHERE id<>?').run(fresh);
  t.raw.prepare("UPDATE vows_notify_meta SET value=0 WHERE key='enabled_from'").run();
  t.raw.prepare('INSERT INTO vows_leads (id,created,payload,fingerprint) VALUES (?,?,?,?)').run(crypto.randomUUID(), Date.now() - 8 * 86400000, '{}', 'fpolder');
  await processNotifications(t.env);
  assert.equal(count(t, 'vows_notifications'), 1); assert.equal(t.mail.calls, 1);
  // code deployed before the migration: enquiries still save, nothing is attempted
  const early = setup({applied: 3});
  assert.equal((await call(early, '/api/enquiry', enq())).status, 200); await flush(early.ctx);
  assert.equal(count(early, 'vows_leads'), 1); assert.equal(early.mail.calls, 0);
  assert.deepEqual(await processNotifications(early.env).then(s => s.due), 0);
  say('10/11 12 historical leads never queued or backfilled (also after owner edits); migration additive and re-runnable; code-before-migration safe: passed');
}

// 11. Missing provider configuration fails safely and recovers once configured.
{
  const t = setup({email: false});
  assert.equal((await call(t, '/api/enquiry', enq())).status, 200); await flush(t.ctx); await processNotifications(t.env);
  let [n] = rows(t); assert.equal(n.status, 'queued'); assert.equal(n.error, 'not_configured'); assert.equal(n.attempts, 0);
  t.env.EMAIL = t.mail; due(t); await processNotifications(t.env);
  [n] = rows(t); assert.equal(n.status, 'accepted'); assert.equal(t.mail.sent.length, 1);
  say('11 missing mail binding: enquiry succeeds, alert waits, sends once configured: passed');
}

// 12. Message content: no customer data, injection-proof, well formed.
{
  const t = setup(), e = enq({name: 'Zorblat Quincy', contact: 'zorblat.quincy@example.invalid', message: 'We love the lagoon chapel 9876543210', destination: 'Udaipur'});
  await call(t, '/api/enquiry', e); await flush(t.ctx);
  const m = t.mail.sent[0], blob = JSON.stringify(m);
  for (const s of ['Zorblat', 'Quincy', 'zorblat', 'lagoon', '9876543210', 'Udaipur', 'Mumbai']) assert(!blob.includes(s), 'leaked ' + s);
  assert(m.text.includes('https://vowsofindia.live/owner/') && m.html.includes('href="https://vowsofindia.live/owner/"'));
  assert(m.text.includes('Enquiry reference: VOI-' + e.id.replaceAll('-', '').slice(0, 8).toUpperCase()));
  assert(!/[\r\n]/.test(m.subject));
  const fixed = buildNotificationEmail({id: '0123abcd-0000-4000-8000-000000000000', created: Date.UTC(2026, 11, 18, 7, 6), status: 'New'});
  assert.equal(fixed.text, ['A new wedding enquiry has been received on Vows of India.', '', 'Enquiry reference: VOI-0123ABCD', 'Received: 18 Dec 2026, 12:36 IST', 'Status: New', '', 'Review securely:', 'https://vowsofindia.live/owner/', '', 'This is an automated notification from Vows of India.'].join('\n'));
  const hostile = buildNotificationEmail({id: '"><script>alert(1)</script>', created: NaN, status: '<b>x</b>'});
  assert(!hostile.html.includes('<script') && !hostile.html.includes('<b>x') && hostile.text.includes('VOI-UNKNOWN') && hostile.text.includes('Status: New'));
  assert(/<meta name="viewport"/.test(fixed.html) && !/<img/i.test(fixed.html));
  say('12 e-mail body: no personal data, escaped, plain-text + mobile HTML, fixed subject: passed');
}

// 13. Owner API authentication and lead response unchanged; deleted leads are not e-mailed.
{
  const t = setup(), e = enq();
  await call(t, '/api/enquiry', e); await flush(t.ctx);
  assert.equal((await call(t, '/api/owner')).status, 403);
  const ok = await call(t, '/api/owner', null, {owner: true, method: 'GET'});
  assert.equal(ok.status, 200);
  const [lead] = (await ok.json()).leads;
  for (const k of ['attempts', 'provider_ref', 'lease_until', 'next_attempt', 'error']) assert(!(k in lead), k + ' must not appear in owner leads API');
  assert.equal(lead.id, e.id); assert.equal(lead.status, 'New');
  assert.equal((await call(t, '/api/owner', {id: e.id}, {owner: true, method: 'DELETE'})).status, 200);
  const u = setup({email: false}), d = enq();
  await call(u, '/api/enquiry', d); await flush(u.ctx);
  await call(u, '/api/owner', {id: d.id}, {owner: true, method: 'DELETE'});
  u.env.EMAIL = u.mail; due(u); await processNotifications(u.env);
  assert.equal(rows(u)[0].status, 'skipped'); assert.equal(rows(u)[0].error, 'lead_removed'); assert.equal(u.mail.calls, 0);
  say('13 owner authentication/response shape unchanged; deleted leads are not e-mailed: passed');
}

// Audit 5. Hourly cap is enforced atomically, even under concurrent requests and overlapping sweeps.
{
  const t = setup(); t.mail.delay = 10;
  const res = await Promise.all(Array.from({length: 30}, () => call(t, '/api/enquiry', enq())));
  assert(res.every(r => r.status === 200));
  await flush(t.ctx);
  assert.equal(t.mail.sent.length, 20, 'exactly the hourly cap, never more');
  assert.equal(count(t, 'vows_notifications', "status='queued' AND error='throttled'"), 10);
  await Promise.all([processNotifications(t.env), processNotifications(t.env), processNotifications(t.env)]);
  assert.equal(t.mail.sent.length, 20, 'sweeps cannot bypass the cap');
  t.raw.prepare("UPDATE vows_notifications SET last_attempt=? WHERE status='accepted'").run(Date.now() - 3700000); due(t);
  await processNotifications(t.env);
  assert.equal(t.mail.sent.length, 30, 'deferred alerts go out once the hour has passed');
  const u = setup({email: false});
  for (let i = 0; i < 30; i++) await call(u, '/api/enquiry', enq());
  u.env.EMAIL = u.mail; u.mail.delay = 10; due(u);
  for (let round = 0; round < 4; round++) {
    await Promise.all(Array.from({length: 6}, () => processNotifications(u.env)));
    assert(u.mail.sent.length <= 20, 'overlapping sweeps never exceed the cap');
  }
  assert.equal(u.mail.sent.length, 20); assert.equal(u.mail.calls, 20);
  assert.equal(count(u, 'vows_notifications', "status='queued' AND error='throttled'"), 10);
  say('audit-5 hourly cap: atomic in the claim statement; 30 concurrent alerts -> exactly 20 sent, rest deferred then delivered: passed');
}

// Audit 8. Emergency switch: stops new scheduling and retry sends, keeps leads and history, resumes safely.
{
  const t = setup({email: false});
  await call(t, '/api/enquiry', enq()); await flush(t.ctx);
  assert.equal((await call(t, '/api/owner/notifications', {disabled: true})).status, 403, 'switch requires owner authentication');
  assert.equal((await call(t, '/api/owner/notifications', {disabled: 'yes'}, {owner: true})).status, 400);
  assert.equal((await call(t, '/api/owner/notifications', {disabled: true}, {owner: true})).status, 200);
  assert.equal(meta(t, 'disabled'), 1);
  t.env.EMAIL = t.mail; due(t);
  const s = await processNotifications(t.env);
  assert.equal(s.disabled, true); assert.equal(t.mail.calls, 0, 'pending retry not sent while disabled');
  const during = enq();
  assert.equal((await call(t, '/api/enquiry', during)).status, 200, 'enquiries still succeed while alerts are off'); await flush(t.ctx);
  assert.equal(count(t, 'vows_leads'), 2); assert.equal(count(t, 'vows_notifications'), 1, 'no new notification scheduled'); assert.equal(t.mail.calls, 0);
  const h = await health(t); assert.equal(h.disabled, true); assert.equal(h.counts.queued, 1);
  await new Promise(r => setTimeout(r, 2));
  assert.equal((await call(t, '/api/owner/notifications', {disabled: false}, {owner: true})).status, 200);
  assert(meta(t, 'enabled_from') > Date.now() - 1000);
  await processNotifications(t.env); await processNotifications(t.env);
  assert.equal(t.mail.calls, 1, 'pending alert resumes; the enquiry received while disabled is not backfilled');
  assert.equal(count(t, 'vows_notifications', 'lead_id=' + JSON.stringify(during.id).replaceAll('"', "'")), 0);
  const after = enq(); await call(t, '/api/enquiry', after); await flush(t.ctx); assert.equal(t.mail.calls, 2, 'new enquiries alert again');
  const u = setup({email: false}); await call(u, '/api/enquiry', enq()); await call(u, '/api/enquiry', enq()); await flush(u.ctx);
  assert.equal((await call(u, '/api/owner/notifications', {disabled: true, discardPending: true}, {owner: true})).status, 200);
  assert.equal(count(u, 'vows_notifications', "status='skipped' AND error='discarded'"), 2); assert.equal(count(u, 'vows_leads'), 2);
  u.env.EMAIL = u.mail; await call(u, '/api/owner/notifications', {disabled: false}, {owner: true}); due(u); await processNotifications(u.env);
  assert.equal(u.mail.calls, 0, 'discarded alerts are never sent');
  // in-flight race: a delivery already scheduled when the switch flips must not send
  const r = setup(); let release; const held = new Promise(x => { release = x; });
  r.hooks.gate = sql => sql.startsWith("UPDATE vows_notifications SET status='sending'") ? held : null;
  await call(r, '/api/enquiry', enq());
  r.hooks.gate = null;
  assert.equal((await call(r, '/api/owner/notifications', {disabled: true}, {owner: true})).status, 200);
  release(); await flush(r.ctx);
  assert.equal(r.mail.calls, 0, 'claim re-checks the switch atomically'); assert.equal(rows(r)[0].status, 'queued');
  say('audit-8 emergency switch: owner-only, blocks scheduling and retries, keeps leads/history, no backfill on re-enable, optional discard: passed');
}

// Audit 6. Monitoring: owner health view, sweep heartbeat and counted sweep errors.
{
  const t = setup();
  assert.equal((await call(t, '/api/owner/notifications')).status, 403);
  await call(t, '/api/enquiry', enq()); await flush(t.ctx); await processNotifications(t.env);
  let h = await health(t);
  assert.equal(h.installed, true); assert.equal(h.counts.accepted, 1); assert(h.last_sweep_ok_at); assert.equal(h.sweep_errors, 0);
  assert.match(h.recent[0].ref, /^VOI-[0-9A-F]{8}$/);
  t.hooks.onRun = sql => { if (sql.startsWith('SELECT lead_id FROM vows_notifications WHERE attempts<')) throw new Error('D1 hiccup'); };
  const before = logs.length;
  const s = await processNotifications(t.env);
  assert.equal(s.errors, 1);
  assert(logs.slice(before).some(l => l.includes('"vows_notify":"sweep_error"') && l.includes('"step":"select_due"')));
  t.hooks.onRun = null; h = await health(t);
  assert.equal(h.sweep_errors, 1); assert(h.last_sweep_error_at);
  assert(!JSON.stringify(h).match(/example\.invalid|Asha|Mumbai/));
  const old = setup({applied: 3}); assert.deepEqual(await health(old), {installed: false});
  say('audit-6 monitoring: owner-only health view, heartbeat, counted+logged sweep errors, no customer data: passed');
}

// Audit 7. Provider accepted but D1 could not record it: documented at-least-once duplicate after the lease, and it is visible.
{
  const t = setup(); let d1Down = true;
  t.hooks.onRun = sql => { if (d1Down && sql.startsWith("UPDATE vows_notifications SET status='accepted'")) throw new Error('D1 write failed'); };
  const before = logs.length;
  await call(t, '/api/enquiry', enq()); await flush(t.ctx);
  assert.equal(t.mail.calls, 1); assert.equal(rows(t)[0].status, 'sending');
  assert.equal(meta(t, 'record_failures'), 1); assert(logs.slice(before).some(l => l.includes('"vows_notify":"record_failed"')));
  await processNotifications(t.env); assert.equal(t.mail.calls, 1, 'no resend while the lease is live');
  d1Down = false; t.raw.prepare('UPDATE vows_notifications SET lease_until=?').run(Date.now() - 1);
  await processNotifications(t.env);
  assert.equal(t.mail.calls, 2, 'resent after lease expiry: the documented at-least-once duplicate'); assert.equal(rows(t)[0].status, 'accepted');
  say('audit-7 provider-accepted/D1-record-failed: resend only after the 2-minute lease, counted and logged: passed');
}

// Wiring checks for the files the Worker deploys.
{
  const worker = fs.readFileSync('deploy/worker.js', 'utf8'), cfg = JSON.parse(fs.readFileSync('wrangler.jsonc', 'utf8'));
  assert(worker.includes("import app, {processNotifications} from '../dist/server/index.js'"));
  assert(worker.includes('async scheduled(event, env, ctx)') && worker.includes('app.fetch(new Request(req, { headers }), env, ctx)'));
  assert.deepEqual(cfg.send_email, [{name: 'EMAIL', allowed_destination_addresses: ['hello@vowsofindia.live']}]);
  assert.deepEqual(cfg.triggers.crons, ['*/5 * * * *']);
  assert.equal(cfg.d1_databases[0].binding, 'DB');
  const sql = migrations[3].replace(/--.*$/gm, '');
  assert(!/\b(DROP|ALTER|DELETE|UPDATE)\b/i.test(sql), 'migration 0003 must be purely additive');
  assert(!/vows_(leads|links|limits|settings|activity|times)\b/.test(sql), 'migration 0003 must not touch existing tables');
  const baseline = fs.readFileSync('deploy/d1-migrations-baseline.sql', 'utf8').replace(/--.*$/gm, '');
  assert(!/vows_/.test(baseline) && !/\b(DROP|DELETE|UPDATE|ALTER)\b/i.test(baseline), 'baseline touches only d1_migrations');
  say('wiring: built export, scheduled handler, send_email allowlist, cron, additive migration, journal-only baseline: passed');
}

// No customer data in any log line emitted during the whole suite.
{
  assert(logs.length > 20, 'logs were captured');
  for (const line of logs) { for (const s of PII) assert(!line.includes(s), 'log leaked ' + s + ': ' + line); assert(!line.includes('@'), 'log contains an address'); }
  say('logs: ' + logs.length + ' structured lines, none containing customer data or addresses: passed');
}
say('All enquiry-alert tests passed');
