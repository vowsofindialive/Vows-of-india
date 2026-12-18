// Android Web Push notification tests. Runs against the BUILT bundle (dist/server/index.js),
// an in-memory SQLite stand-in for D1 with transactional batches, and a mocked fetch endpoint.
// No network, no real customer data, no real push delivery.
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {generateKeyPairSync, webcrypto, createHash} from 'node:crypto';
import * as built from '../dist/server/index.js';

const app = built.default, {processNotifications} = built;
assert.equal(typeof processNotifications, 'function', 'build must keep the named processNotifications export used by deploy/worker.js');
assert.equal(built.buildNotificationEmail, undefined, 'obsolete email notification helper must not be exported');

const logs = [];
for (const level of ['log', 'warn', 'error', 'info']) {
  const orig = console[level];
  console[level] = (...a) => {
    const line = a.map(String).join(' ');
    if (line.includes('vows_notify')) logs.push(line);
    else orig(...a);
  };
}
const say = m => process.stdout.write(m + '\n');

const origin = 'https://vowsofindia.live';
const migrations = ['0000_vows', '0001_planning', '0002_consultations', '0003_enquiry_notifications', '0004_duplicate_enquiry_prevention'].map(n => fs.readFileSync('drizzle/' + n + '.sql', 'utf8'));
const BACKOFF = [60000, 300000, 900000, 3600000, 10800000, 21600000, 43200000];

const {privateKey, publicKey} = generateKeyPairSync('ec', {namedCurve: 'prime256v1'});
const pubJwk = publicKey.export({format: 'jwk'});
const vapidPublicKey = Buffer.concat([Buffer.from([4]), Buffer.from(pubJwk.x, 'base64url'), Buffer.from(pubJwk.y, 'base64url')]).toString('base64url');
const vapidPrivatePem = privateKey.export({format: 'pem', type: 'pkcs8'}).toString();
const vapidVerifyKey = await webcrypto.subtle.importKey('spki', publicKey.export({format: 'der', type: 'spki'}), {name: 'ECDSA', namedCurve: 'P-256'}, false, ['verify']);

const DEFAULT_ENDPOINT = 'https://fcm.googleapis.com/fcm/send/example-device-1';
const makeSub = (endpoint = DEFAULT_ENDPOINT) => ({endpoint, keys: {p256dh: vapidPublicKey, auth: 'AQIDBAUGBwgJCgsMDQ4PEA'}});

function makeDb(applied = 5) {
  const db = new DatabaseSync(':memory:');
  if (applied === 'no0003') [0, 1, 2, 4].forEach(i => db.exec(migrations[i]));
  else migrations.slice(0, applied).forEach(sql => db.exec(sql));
  return db;
}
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

let activePushHandler = null;
const origFetch = globalThis.fetch;
globalThis.fetch = async (url, opts) => {
  if (activePushHandler) return activePushHandler(url, opts);
  throw new Error('Unexpected fetch in test: ' + url);
};

function fakePush() {
  const push = {sent: [], script: [], calls: 0, delay: 0};
  push.handle = async (url, opts) => {
    push.calls++;
    if (push.delay) await new Promise(r => setTimeout(r, push.delay));
    const next = push.script.length ? push.script.shift() : {status: 201};
    if (next instanceof Error) throw next;
    if (typeof next === 'function') return next(url, opts);
    if ((next.status ?? 201) >= 200 && (next.status ?? 201) < 300) {
      push.sent.push({url, opts});
      return new Response(null, {status: next.status ?? 201});
    }
    return new Response(next.body || '', {status: next.status});
  };
  return push;
}

function setup({applied = 5, vapid = true, subscribed = true} = {}) {
  const raw = makeDb(applied), push = fakePush(), hooks = {};
  const env = {VOWS_OWNER_EMAIL: 'owner@example.invalid', DB: d1(raw, hooks)};
  if (vapid) { env.VAPID_PRIVATE_KEY = vapidPrivatePem; env.VAPID_PUBLIC_KEY = vapidPublicKey; }
  if ((applied === 5) && subscribed) {
    const now = Date.now();
    raw.prepare('INSERT INTO vows_push_subscriptions (endpoint,p256dh,auth,created,updated) VALUES (?,?,?,?,?)')
      .run(DEFAULT_ENDPOINT, vapidPublicKey, 'AQIDBAUGBwgJCgsMDQ4PEA', now, now);
  }
  const ctx = {jobs: [], waitUntil(p) { this.jobs.push(p); }};
  activePushHandler = push.handle;
  return {raw, push, env, ctx, hooks};
}

const flush = async ctx => { while (ctx.jobs.length) await Promise.all(ctx.jobs.splice(0)); };
let ipCounter = 0;
async function call(t, path, data, {owner = false, method = data ? 'POST' : 'GET', ip} = {}) {
  activePushHandler = t.push.handle;
  const headers = {origin, 'content-type': 'application/json', 'cf-connecting-ip': ip || '203.0.113.' + (++ipCounter)};
  if (owner) Object.assign(headers, {'oai-authenticated-user-id': 'fixture', 'oai-authenticated-user-email': t.env.VOWS_OWNER_EMAIL});
  return app.fetch(new Request(origin + path, {method, headers, body: data ? JSON.stringify(data) : undefined}), t.env, t.ctx);
}

const PII = ['Asha', 'Verma', 'Mumbai', 'example.invalid', 'Zorblat', 'Quincy', 'lagoon', '9876543210', 'Udaipur', 'PRIVATE', 'secret provider text', 'BEGIN PRIVATE KEY'];
const enq = (over = {}) => ({id: crypto.randomUUID(), name: 'Asha Verma', origin: 'Mumbai', method: 'Email', contact: 'asha' + Math.random().toString(36).slice(2, 8) + '@example.invalid', consent: true, message: 'Unique message ' + Math.random(), ...over});
const rows = (t, sql = 'SELECT * FROM vows_notifications ORDER BY created, id') => t.raw.prepare(sql).all();
const count = (t, table, where = '') => t.raw.prepare('SELECT count(*) AS n FROM ' + table + (where ? ' WHERE ' + where : '')).get().n;
const meta = (t, k) => t.raw.prepare('SELECT value FROM vows_notify_meta WHERE key=?').get(k)?.value;
const due = t => t.raw.prepare('UPDATE vows_notifications SET next_attempt=0').run();
const health = async t => (await call(t, '/api/owner/notifications', null, {owner: true, method: 'GET'})).json();

try {
  // 0. Owner-only push subscription management, SSRF prevention, single-device replacement, no private key exposure.
  {
    const t = setup({subscribed: false});
    assert.equal((await call(t, '/api/owner/push', null)).status, 403, 'GET /api/owner/push must be owner-only');
    assert.equal((await call(t, '/api/owner/push', {subscription: makeSub()})).status, 403, 'POST /api/owner/push must be owner-only');
    assert.equal((await call(t, '/api/owner/push', {endpoint: DEFAULT_ENDPOINT}, {method: 'DELETE'})).status, 403, 'DELETE /api/owner/push must be owner-only');

    for (const badEndpoint of [
      'https://attacker.example/push',
      'http://fcm.googleapis.com/fcm/send/1',
      'https://fcm.googleapis.com:8443/fcm/send/1',
      'https://user:pass@fcm.googleapis.com/fcm/send/1',
      'not-a-url'
    ]) {
      assert.equal((await call(t, '/api/owner/push', {subscription: makeSub(badEndpoint)}, {owner: true})).status, 400, 'reject bad endpoint: ' + badEndpoint);
    }
    assert.equal((await call(t, '/api/owner/push', {subscription: {endpoint: DEFAULT_ENDPOINT, keys: {p256dh: 'bad!', auth: 'abc'}}}, {owner: true})).status, 400);
    assert.equal((await call(t, '/api/owner/push', {}, {owner: true})).status, 400);
    assert.equal((await call(t, '/api/owner/push', {}, {owner: true, method: 'PUT'})).status, 405);

    assert.equal((await call(t, '/api/owner/push', {subscription: makeSub()}, {owner: true})).status, 200);
    const secondEndpoint = 'https://fcm.googleapis.com/wp/example-device-2';
    assert.equal((await call(t, '/api/owner/push', {subscription: makeSub(secondEndpoint)}, {owner: true})).status, 200);
    const conf = await (await call(t, '/api/owner/push', null, {owner: true})).json();
    assert.equal(conf.installed, true);
    assert.equal(conf.configured, true);
    assert.equal(conf.subscribed, true);
    assert.equal(conf.deviceCount, 1, 'registering a new device replaces the previous one');
    assert.equal(conf.publicKey, vapidPublicKey);
    assert.equal(conf.activeEndpointHash, createHash('sha256').update(secondEndpoint).digest('hex'));
    assert(!JSON.stringify(conf).includes('PRIVATE KEY'));

    assert.equal((await call(t, '/api/owner/push', {endpoint: secondEndpoint}, {owner: true, method: 'DELETE'})).status, 200);
    const afterDel = await (await call(t, '/api/owner/push', null, {owner: true})).json();
    assert.equal(afterDel.deviceCount, 0);
    assert.equal(afterDel.activeEndpointHash, null);

    const unmigrated = setup({applied: 3, subscribed: false});
    const pre = await (await call(unmigrated, '/api/owner/push', null, {owner: true})).json();
    assert.equal(pre.installed, false);
    say('0 push subscription API: owner auth, SSRF/port guards, activeEndpointHash, 1-device replacement, pre-migration safety: passed');
  }

  // 1. A genuinely new enquiry creates exactly one notification and one empty-payload VAPID push.
  {
    const t = setup(), e = enq();
    const r = await call(t, '/api/enquiry', e);
    assert.equal(r.status, 200); assert.equal((await r.json()).received, true);
    await flush(t.ctx);
    const all = rows(t); assert.equal(all.length, 1);
    const [n] = all;
    assert.equal(n.id, 'enq-' + e.id); assert.equal(n.lead_id, e.id); assert.equal(n.status, 'accepted'); assert.equal(n.attempts, 1); assert.equal(n.error, ''); assert.equal(n.provider_ref, 'push-accepted');
    assert.equal(t.push.sent.length, 1);
    const req = t.push.sent[0];
    assert.equal(req.url, DEFAULT_ENDPOINT);
    assert.equal(req.opts.method, 'POST');
    assert.equal(req.opts.body, undefined, 'data-free push must send no payload or PII');
    assert.equal(req.opts.headers.TTL, '86400');
    assert.equal(req.opts.headers.Urgency, 'high');
    assert.match(req.opts.headers.Authorization, /^vapid t=[^,]+, k=/);
    const [tPart, kPart] = req.opts.headers.Authorization.split(', k=');
    assert.equal(kPart, vapidPublicKey);
    const token = tPart.slice('vapid t='.length);
    const [header, payload, signature] = token.split('.');
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString());
    assert.equal(claims.aud, 'https://fcm.googleapis.com');
    assert.equal(claims.sub, 'mailto:hello@vowsofindia.live');
    assert(claims.exp > Math.floor(Date.now() / 1000));
    assert.equal(await webcrypto.subtle.verify({name: 'ECDSA', hash: 'SHA-256'}, vapidVerifyKey, Buffer.from(signature, 'base64url'), new TextEncoder().encode(header + '.' + payload)), true);
    say('1 new enquiry -> one durable notification, one empty-payload ES256 VAPID push: passed');
  }

  // 2. Duplicates and repeated consultation holds never notify again.
  {
    const t = setup(), e = enq();
    for (let i = 0; i < 3; i++) assert.equal((await call(t, '/api/enquiry', e)).status, 200);
    const dupRes = await call(t, '/api/enquiry', {...e, id: crypto.randomUUID()});
    assert.equal(dupRes.status, 409);
    assert.equal((await dupRes.json()).duplicate, true);
    await flush(t.ctx);
    assert.equal(count(t, 'vows_leads'), 1); assert.equal(count(t, 'vows_notifications'), 1); assert.equal(t.push.sent.length, 1);

    const slot = new Date(Math.ceil(Date.now() / 1800000 + 8) * 1800000).toISOString();
    t.raw.prepare('INSERT INTO vows_times VALUES(?)').run(Date.parse(slot));
    const h = enq({utc: slot, hold: slot});
    assert.equal((await (await call(t, '/api/enquiry', h)).json()).reserved, true);
    assert.equal((await (await call(t, '/api/enquiry', h)).json()).reserved, true);
    assert.equal((await call(t, '/api/enquiry', {...h, id: crypto.randomUUID()})).status, 409);
    await flush(t.ctx);
    assert.equal(count(t, 'vows_leads'), 2); assert.equal(count(t, 'vows_notifications'), 2); assert.equal(t.push.sent.length, 2);
    say('2 duplicate enquiries and repeated consultation holds create no extra notification: passed');
  }

  // 3. Invalid enquiries never notify.
  {
    const t = setup();
    for (const b of [{consent: false}, {name: ''}, {contact: 'not-an-email'}, {company: 'bot'}, {id: 'nope'}, {message: ''}, {method: 'Fax'}])
      assert.equal((await call(t, '/api/enquiry', enq(b))).status, 400);
    await flush(t.ctx);
    assert.equal(count(t, 'vows_leads'), 0); assert.equal(count(t, 'vows_notifications'), 0); assert.equal(t.push.calls, 0);
    say('3 invalid enquiries create no notification: passed');
  }

  // 4. Rate-limited requests never notify.
  {
    const t = setup(); let ok = 0, limited = 0;
    for (let i = 0; i < 15; i++) {
      const r = await call(t, '/api/enquiry', enq(), {ip: '198.51.100.7'});
      r.status === 200 ? ok++ : r.status === 429 ? limited++ : assert.fail('unexpected ' + r.status);
    }
    await flush(t.ctx);
    assert.equal(ok, 12); assert.equal(limited, 3); assert.equal(count(t, 'vows_notifications'), 12); assert.equal(t.push.sent.length, 12);
    say('4 rate-limited requests create no notification: passed');
  }

  // 5. Database failures: lead failure -> nothing; alert-queue failure -> enquiry saved, counted+logged, recovered by cron.
  {
    const t = setup();
    t.hooks.onPrepare = sql => { if (sql.includes('INSERT OR IGNORE INTO vows_leads')) throw new Error('simulated D1 outage'); };
    assert.equal((await call(t, '/api/enquiry', enq())).status, 503);
    await flush(t.ctx);
    assert.equal(count(t, 'vows_leads'), 0); assert.equal(count(t, 'vows_notifications'), 0); assert.equal(t.push.calls, 0);

    const u = setup(); let queueDown = true;
    u.hooks.onPrepare = sql => { if (queueDown && sql.startsWith('INSERT OR IGNORE INTO vows_notifications') && sql.includes('FROM vows_leads WHERE id=?')) throw new Error('queue unavailable'); };
    const before = logs.length;
    assert.equal((await call(u, '/api/enquiry', enq())).status, 200);
    await flush(u.ctx);
    assert.equal(count(u, 'vows_leads'), 1); assert.equal(count(u, 'vows_notifications'), 0); assert.equal(u.push.calls, 0);
    assert.equal(meta(u, 'enqueue_failures'), 1);
    assert(logs.slice(before).some(l => l.includes('"vows_notify":"enqueue_failed"')));
    assert.equal((await health(u)).unqueued_recent, 1);
    queueDown = false;
    activePushHandler = u.push.handle;
    const s = await processNotifications(u.env);
    assert.equal(s.adopted, 1); assert.equal(u.push.sent.length, 1); assert.equal(rows(u)[0].status, 'accepted');
    assert.equal(meta(u, 'adopted_total'), 1); assert.equal((await health(u)).unqueued_recent, 0);

    const v = setup(); let once = true;
    v.hooks.onPrepare = sql => { if (once && sql.startsWith('INSERT OR IGNORE INTO vows_notifications') && sql.includes('FROM vows_leads WHERE id=?')) { once = false; throw new Error('blip'); } };
    assert.equal((await call(v, '/api/enquiry', enq())).status, 200); await flush(v.ctx);
    assert.equal(v.push.sent.length, 1); assert.equal(meta(v, 'enqueue_failures'), undefined);
    say('5 database failure: no alert for unsaved leads; queue failure keeps enquiry, counted, logged, recovered by cron: passed');
  }

  // 6. Push provider failure never fails the enquiry.
  {
    const t = setup(); t.push.script.push({status: 503, body: 'secret provider text'});
    const r = await call(t, '/api/enquiry', enq());
    assert.equal(r.status, 200); assert.equal((await r.json()).received, true);
    await flush(t.ctx);
    const [n] = rows(t);
    assert.equal(n.status, 'retry'); assert.equal(n.attempts, 1); assert.equal(n.error, 'E_PUSH_TRANSIENT'); assert(n.next_attempt > Date.now());
    assert(!JSON.stringify(n).includes('secret provider text'));
    say('6 push provider failure leaves enquiry saved and alert queued for retry: passed');
  }

  // 7. Retryable errors (429 / 5xx) back off exponentially and stop after 8 attempts.
  {
    const t = setup(); t.push.script.push(...Array(20).fill({status: 429}));
    await call(t, '/api/enquiry', enq()); await flush(t.ctx);
    for (let attempt = 1; attempt <= 7; attempt++) {
      const [n] = rows(t);
      assert.equal(n.status, 'retry'); assert.equal(n.attempts, attempt);
      assert.equal(n.next_attempt - n.updated, BACKOFF[attempt - 1], 'backoff after attempt ' + attempt);
      const calls = t.push.calls; await processNotifications(t.env); assert.equal(t.push.calls, calls, 'no send before retry time');
      due(t); await processNotifications(t.env);
    }
    const [last] = rows(t);
    assert.equal(last.status, 'failed'); assert.equal(last.attempts, 8); assert.equal(last.error, 'E_PUSH_TRANSIENT');
    due(t); await processNotifications(t.env); await processNotifications(t.env);
    assert.equal(t.push.calls, 8); assert.equal(rows(t)[0].attempts, 8);
    say('7 retryable errors: exponential backoff, bounded at 8 attempts: passed');
  }

  // 8. Expired subscription (404/410) cleanup, permanent rejections (400/401/403), malformed VAPID key, and unknown errors.
  {
    // 410 Gone deletes subscription and stops retrying
    const t = setup(); t.push.script.push({status: 410});
    await call(t, '/api/enquiry', enq()); await flush(t.ctx);
    let [n] = rows(t); assert.equal(n.status, 'failed'); assert.equal(n.attempts, 1); assert.equal(n.error, 'E_SUBSCRIPTION_GONE');
    assert.equal(count(t, 'vows_push_subscriptions'), 0, 'expired subscription cleaned up');
    // Subsequent enquiry waits safely as not_configured until owner re-subscribes
    await call(t, '/api/enquiry', enq()); await flush(t.ctx);
    assert.equal(rows(t)[1].status, 'queued'); assert.equal(rows(t)[1].error, 'not_configured');

    // 403 Rejected marks failed immediately without deleting subscription; 3xx redirect is also rejected without following
    const r = setup(); r.push.script.push({status: 403});
    await call(r, '/api/enquiry', enq()); await flush(r.ctx);
    [n] = rows(r); assert.equal(n.status, 'failed'); assert.equal(n.attempts, 1); assert.equal(n.error, 'E_PUSH_REJECTED');

    const redir = setup(); redir.push.script.push({status: 302});
    await call(redir, '/api/enquiry', enq()); await flush(redir.ctx);
    [n] = rows(redir); assert.equal(n.status, 'failed'); assert.equal(n.attempts, 1); assert.equal(n.error, 'E_PUSH_REJECTED');

    // Escaped \n PEM works cleanly; malformed PEM yields E_CONFIG
    const esc = setup(); esc.env.VAPID_PRIVATE_KEY = vapidPrivatePem.replace(/\n/g, '\\n');
    await call(esc, '/api/enquiry', enq()); await flush(esc.ctx);
    assert.equal(rows(esc)[0].status, 'accepted');

    const badPem = setup(); badPem.env.VAPID_PRIVATE_KEY = 'not-a-valid-pem';
    await call(badPem, '/api/enquiry', enq()); await flush(badPem.ctx);
    assert.equal(rows(badPem)[0].status, 'retry'); assert.equal(rows(badPem)[0].error, 'E_CONFIG');

    // Unknown error never leaks message
    const v = setup(), e = enq({message: 'PRIVATE-WEDDING-DETAILS'}); v.push.script.push(new Error('failed for ' + e.contact + ' ' + e.message));
    await call(v, '/api/enquiry', e); await flush(v.ctx);
    [n] = rows(v); assert.equal(n.status, 'retry'); assert.equal(n.error, 'E_UNKNOWN');
    assert(!JSON.stringify(n).includes(e.contact) && !JSON.stringify(n).includes('PRIVATE'));
    say('8 410 cleanup, 403 permanent rejection, escaped/bad VAPID key, unknown error safety: passed');
  }

  // 9. Concurrency, leases and stale 'sending' rows.
  {
    const t = setup(), e = enq(); t.push.delay = 15;
    const same = Array.from({length: 8}, () => call(t, '/api/enquiry', e));
    const other = Array.from({length: 8}, () => call(t, '/api/enquiry', {...e, id: crypto.randomUUID()}));
    for (const r of await Promise.all(same)) assert.equal(r.status, 200);
    for (const r of await Promise.all(other)) assert([200, 409].includes(r.status));
    await Promise.all([flush(t.ctx), processNotifications(t.env), processNotifications(t.env), processNotifications(t.env)]);
    await flush(t.ctx);
    assert.equal(count(t, 'vows_leads'), 1); assert.equal(count(t, 'vows_notifications'), 1); assert.equal(t.push.calls, 1);

    const r3 = setup({subscribed: false}); await call(r3, '/api/enquiry', enq()); await flush(r3.ctx);
    await call(r3, '/api/owner/push', {subscription: makeSub()}, {owner: true});
    r3.push.delay = 15; due(r3);
    await Promise.all([processNotifications(r3.env), processNotifications(r3.env), processNotifications(r3.env)]);
    assert.equal(r3.push.calls, 1); assert.equal(rows(r3)[0].status, 'accepted'); assert.equal(rows(r3)[0].attempts, 1);

    const t2 = setup({subscribed: false}); await call(t2, '/api/enquiry', enq()); await flush(t2.ctx);
    await call(t2, '/api/owner/push', {subscription: makeSub()}, {owner: true});
    t2.raw.prepare("UPDATE vows_notifications SET status='sending',lease_until=?,next_attempt=0,attempts=1").run(Date.now() + 60000);
    await processNotifications(t2.env); assert.equal(t2.push.calls, 0, 'live lease is respected');
    t2.raw.prepare('UPDATE vows_notifications SET lease_until=?').run(Date.now() - 1);
    await processNotifications(t2.env); assert.equal(t2.push.calls, 1, 'expired lease is reclaimed'); assert.equal(rows(t2)[0].status, 'accepted'); assert.equal(rows(t2)[0].attempts, 2);

    const t3 = setup({subscribed: false}); await call(t3, '/api/enquiry', enq()); await flush(t3.ctx);
    await call(t3, '/api/owner/push', {subscription: makeSub()}, {owner: true});
    t3.raw.prepare("UPDATE vows_notifications SET status='sending',lease_until=?,next_attempt=0,attempts=8").run(Date.now() - 1);
    await processNotifications(t3.env);
    assert.equal(t3.push.calls, 0); assert.equal(rows(t3)[0].status, 'failed'); assert.equal(rows(t3)[0].error, 'lease_expired');
    say('9 concurrency: one push; leases respected and reclaimed; crashed sends never exceed 8 attempts: passed');
  }

  // 10. Historical leads: 12 synthetic leads exist before migration 0003 and can never be queued or backfilled.
  {
    const t = setup({applied: 3});
    const old = Array.from({length: 12}, (_, i) => ({id: crypto.randomUUID(), created: Date.now() - 2000 - i * 3600000}));
    for (const o of old) t.raw.prepare('INSERT INTO vows_leads (id,created,payload,fingerprint) VALUES (?,?,?,?)').run(o.id, o.created, JSON.stringify({name: 'Old'}), 'fp' + o.id);
    const before = t.raw.prepare('SELECT * FROM vows_leads ORDER BY id').all();
    t.raw.exec(migrations[3]);
    const baseline = meta(t, 'enabled_from');
    t.raw.exec(migrations[3]);
    assert.equal(meta(t, 'enabled_from'), baseline, 're-running 0003 must not move the baseline'); assert.equal(meta(t, 'disabled'), 0);
    await call(t, '/api/owner/push', {subscription: makeSub()}, {owner: true});
    const tables = t.raw.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all().map(r => r.name);
    assert.deepEqual(tables.filter(n => n.startsWith('vows_')), ['vows_activity', 'vows_leads', 'vows_limits', 'vows_links', 'vows_notifications', 'vows_notify_meta', 'vows_push_subscriptions', 'vows_settings', 'vows_times']);
    assert.deepEqual(t.raw.prepare('SELECT * FROM vows_leads ORDER BY id').all(), before);
    assert.equal(count(t, 'vows_leads', "created >= (SELECT value FROM vows_notify_meta WHERE key='enabled_from')"), 0);
    for (let i = 0; i < 3; i++) await processNotifications(t.env);
    assert.equal(count(t, 'vows_notifications'), 0); assert.equal(t.push.calls, 0);
    assert.equal((await health(t)).unqueued_recent, 0);
    assert.equal((await call(t, '/api/owner', {id: old[0].id, status: 'Contacted', notes: '', followup: ''}, {owner: true, method: 'PATCH'})).status, 200);
    await processNotifications(t.env); assert.equal(count(t, 'vows_notifications'), 0);

    const fresh = crypto.randomUUID();
    t.raw.prepare('INSERT INTO vows_leads (id,created,payload,fingerprint) VALUES (?,?,?,?)').run(fresh, Date.now(), '{}', 'fpfresh');
    await processNotifications(t.env); await processNotifications(t.env);
    assert.equal(count(t, 'vows_notifications'), 1); assert.equal(t.push.calls, 1);

    t.raw.prepare('DELETE FROM vows_leads WHERE id<>?').run(fresh);
    t.raw.prepare("UPDATE vows_notify_meta SET value=0 WHERE key='enabled_from'").run();
    t.raw.prepare('INSERT INTO vows_leads (id,created,payload,fingerprint) VALUES (?,?,?,?)').run(crypto.randomUUID(), Date.now() - 8 * 86400000, '{}', 'fpolder');
    await processNotifications(t.env);
    assert.equal(count(t, 'vows_notifications'), 1); assert.equal(t.push.calls, 1);

    const early = setup({applied: 'no0003'});
    assert.equal((await call(early, '/api/enquiry', enq())).status, 200); await flush(early.ctx);
    assert.equal(count(early, 'vows_leads'), 1); assert.equal(early.push.calls, 0);
    assert.equal(await processNotifications(early.env).then(s => s.due), 0);
    say('10 12 historical leads never queued or backfilled; additive/idempotent 0003; code-before-migration safe: passed');
  }

  // 11. Unsubscribed device waits safely, then wakes up immediately on subscription registration.
  {
    const t = setup({subscribed: false});
    assert.equal((await call(t, '/api/enquiry', enq())).status, 200); await flush(t.ctx);
    let [n] = rows(t); assert.equal(n.status, 'queued'); assert.equal(n.error, 'not_configured'); assert.equal(n.attempts, 0);
    assert.equal((await call(t, '/api/owner/push', {subscription: makeSub()}, {owner: true})).status, 200);
    await processNotifications(t.env);
    [n] = rows(t); assert.equal(n.status, 'accepted'); assert.equal(t.push.sent.length, 1);
    say('11 missing subscription: enquiry succeeds, alert waits, delivers on next sweep once subscribed: passed');
  }

  // 12. Owner API authentication and lead response unchanged; deleted leads are not pushed.
  {
    const t = setup(), e = enq();
    await call(t, '/api/enquiry', e); await flush(t.ctx);
    assert.equal((await call(t, '/api/owner')).status, 403);
    const ok = await call(t, '/api/owner', null, {owner: true, method: 'GET'});
    assert.equal(ok.status, 200);
    const [lead] = (await ok.json()).leads;
    for (const k of ['attempts', 'provider_ref', 'lease_until', 'next_attempt', 'error']) assert(!(k in lead));
    assert.equal(lead.id, e.id); assert.equal(lead.status, 'New');
    assert.equal((await call(t, '/api/owner', {id: e.id}, {owner: true, method: 'DELETE'})).status, 200);

    const u = setup({subscribed: false}), d = enq();
    await call(u, '/api/enquiry', d); await flush(u.ctx);
    await call(u, '/api/owner', {id: d.id}, {owner: true, method: 'DELETE'});
    await call(u, '/api/owner/push', {subscription: makeSub()}, {owner: true});
    due(u); await processNotifications(u.env);
    assert.equal(rows(u)[0].status, 'skipped'); assert.equal(rows(u)[0].error, 'lead_removed'); assert.equal(u.push.calls, 0);
    say('12 owner auth/response unchanged; deleted leads skipped: passed');
  }

  // 13. Hourly cap (20/hour) enforced atomically under concurrent requests and sweeps.
  {
    const t = setup(); t.push.delay = 10;
    const res = await Promise.all(Array.from({length: 30}, () => call(t, '/api/enquiry', enq())));
    assert(res.every(r => r.status === 200));
    await flush(t.ctx);
    assert.equal(t.push.sent.length, 20, 'exactly hourly cap');
    assert.equal(count(t, 'vows_notifications', "status='queued' AND error='throttled'"), 10);
    await Promise.all([processNotifications(t.env), processNotifications(t.env), processNotifications(t.env)]);
    assert.equal(t.push.sent.length, 20);
    t.raw.prepare("UPDATE vows_notifications SET last_attempt=? WHERE status='accepted'").run(Date.now() - 3700000); due(t);
    await processNotifications(t.env);
    assert.equal(t.push.sent.length, 30, 'deferred alerts deliver after hour passes');
    say('13 atomic hourly cap: 30 concurrent alerts -> 20 sent, 10 deferred then delivered: passed');
  }

  // 14. Emergency kill switch: owner-only, stops scheduling & retries, keeps leads, no backfill on re-enable, optional discard.
  {
    const t = setup({subscribed: false});
    await call(t, '/api/enquiry', enq()); await flush(t.ctx);
    assert.equal((await call(t, '/api/owner/notifications', {disabled: true})).status, 403);
    assert.equal((await call(t, '/api/owner/notifications', {disabled: 'yes'}, {owner: true})).status, 400);
    assert.equal((await call(t, '/api/owner/notifications', {disabled: true}, {owner: true, method: 'DELETE'})).status, 405);
    assert.equal((await call(t, '/api/owner/notifications', {disabled: true}, {owner: true})).status, 200);
    assert.equal(meta(t, 'disabled'), 1);
    await call(t, '/api/owner/push', {subscription: makeSub()}, {owner: true});
    due(t);
    const s = await processNotifications(t.env);
    assert.equal(s.disabled, true); assert.equal(t.push.calls, 0);
    const during = enq();
    assert.equal((await call(t, '/api/enquiry', during)).status, 200); await flush(t.ctx);
    assert.equal(count(t, 'vows_leads'), 2); assert.equal(count(t, 'vows_notifications'), 1); assert.equal(t.push.calls, 0);
    await new Promise(r => setTimeout(r, 2));
    assert.equal((await call(t, '/api/owner/notifications', {disabled: false}, {owner: true})).status, 200);
    await processNotifications(t.env);
    assert.equal(t.push.calls, 1);
    assert.equal(count(t, 'vows_notifications', 'lead_id=' + JSON.stringify(during.id).replaceAll('"', "'")), 0);

    const u = setup({subscribed: false}); await call(u, '/api/enquiry', enq()); await call(u, '/api/enquiry', enq()); await flush(u.ctx);
    assert.equal((await call(u, '/api/owner/notifications', {disabled: true, discardPending: true}, {owner: true})).status, 200);
    assert.equal(count(u, 'vows_notifications', "status='skipped' AND error='discarded'"), 2);
    await call(u, '/api/owner/push', {subscription: makeSub()}, {owner: true});
    await call(u, '/api/owner/notifications', {disabled: false}, {owner: true}); due(u); await processNotifications(u.env);
    assert.equal(u.push.calls, 0);

    const r = setup(); let release; const held = new Promise(x => { release = x; });
    r.hooks.gate = sql => sql.startsWith("UPDATE vows_notifications SET status='sending'") ? held : null;
    await call(r, '/api/enquiry', enq());
    r.hooks.gate = null;
    assert.equal((await call(r, '/api/owner/notifications', {disabled: true}, {owner: true})).status, 200);
    release(); await flush(r.ctx);
    assert.equal(r.push.calls, 0, 'claim re-checks switch atomically'); assert.equal(rows(r)[0].status, 'queued');
    say('14 emergency switch: owner-only, blocks scheduling/retries, no backfill, discard, in-flight race safe: passed');
  }

  // 15. Monitoring & record_failures lease recovery.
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

    const rf = setup(); let d1Down = true;
    rf.hooks.onRun = sql => { if (d1Down && sql.startsWith("UPDATE vows_notifications SET status='accepted'")) throw new Error('D1 write failed'); };
    await call(rf, '/api/enquiry', enq()); await flush(rf.ctx);
    assert.equal(rf.push.calls, 1); assert.equal(rows(rf)[0].status, 'sending'); assert.equal(meta(rf, 'record_failures'), 1);
    await processNotifications(rf.env); assert.equal(rf.push.calls, 1, 'lease respected');
    d1Down = false; rf.raw.prepare('UPDATE vows_notifications SET lease_until=?').run(Date.now() - 1);
    await processNotifications(rf.env);
    assert.equal(rf.push.calls, 2, 'at-least-once resend after lease'); assert.equal(rows(rf)[0].status, 'accepted');
    say('15 monitoring health view and record_failures lease recovery: passed');
  }

  // 16. Wiring, service worker, owner UI, and additive migration checks.
  {
    const worker = fs.readFileSync('deploy/worker.js', 'utf8'), serverSrc = fs.readFileSync('server/index.js', 'utf8'), cfg = JSON.parse(fs.readFileSync('wrangler.jsonc', 'utf8'));
    assert(!/redirect\s*:\s*['"]error['"]/.test(worker) && !/redirect\s*:\s*['"]error['"]/.test(serverSrc), 'workerd rejects redirect:error without compat flag');
    assert(worker.includes("import app, {processNotifications} from '../dist/server/index.js'"));
    assert(worker.includes('async scheduled(event, env, ctx)') && worker.includes('app.fetch(new Request(req, { headers }), env, ctx)'));
    assert.equal(cfg.send_email, undefined, 'obsolete send_email binding must be removed');
    assert.deepEqual(cfg.triggers.crons, ['*/5 * * * *']);
    assert.equal(cfg.d1_databases[0].binding, 'DB');
    const sql = migrations[3].replace(/--.*$/gm, '');
    assert(!/\b(DROP|ALTER|DELETE|UPDATE)\b/i.test(sql), 'migration 0003 must be purely additive');
    assert(!/vows_(leads|links|limits|settings|activity|times)\b/.test(sql), 'migration 0003 must not touch existing tables');
    const baseline = fs.readFileSync('deploy/d1-migrations-baseline.sql', 'utf8').replace(/--.*$/gm, '');
    assert(!/vows_/.test(baseline) && !/\b(DROP|DELETE|UPDATE|ALTER)\b/i.test(baseline), 'baseline touches only d1_migrations');

    const sw = fs.readFileSync('dist/client/owner/push-sw.js', 'utf8');
    assert(!sw.includes('/favicon.ico'), 'service worker must not reference nonexistent favicon.ico');
    assert(!sw.includes('renotify:true'), 'avoid tag/renotify notification replacement suppression');
    assert(sw.includes('showNotification(title') && sw.includes('Vows of India — New Wedding Enquiry') && sw.includes('/owner/'));
    for (const bad of PII) assert(!sw.includes(bad));
    const ownerHtml = fs.readFileSync('dist/client/owner/index.html', 'utf8');
    assert(ownerHtml.includes('id="push-setup"') && ownerHtml.includes('id="push-enable"') && ownerHtml.includes('id="push-disable"') && ownerHtml.includes('id="push-test-local"') && ownerHtml.includes('id="push-diag"'));
    const ownerJs = fs.readFileSync('dist/client/owner/app.js', 'utf8');
    assert(ownerJs.includes('/owner/push-sw.js') && ownerJs.includes('activeEndpointHash') && ownerJs.includes('showNotification') && ownerJs.includes('pushDiag'));
    say('16 wiring, service worker, owner UI, additive migration, baseline checks: passed');
  }

  // 17. Log safety: zero PII or email addresses in any log line emitted during the suite.
  {
    assert(logs.length > 20, 'logs were captured');
    for (const line of logs) {
      for (const s of PII) assert(!line.includes(s), 'log leaked ' + s + ': ' + line);
      assert(!line.includes('@'), 'log contains an address: ' + line);
    }
    say('17 logs: ' + logs.length + ' structured lines, zero customer PII or secrets: passed');
  }
  say('All Android Web Push notification tests passed');
} finally {
  globalThis.fetch = origFetch;
}
