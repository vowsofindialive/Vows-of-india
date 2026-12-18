// Duplicate enquiry prevention tests against built dist/server/index.js + migrations 0000-0004.
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import app, {normalizeEmail, normalizePhone} from '../dist/server/index.js';

const EXPECTED_MSG = "We've already received an enquiry with these contact details. Our team will get in touch with you soon.";
const migrations = ['0000_vows', '0001_planning', '0002_consultations', '0003_enquiry_notifications', '0004_duplicate_enquiry_prevention'].map(n => fs.readFileSync('drizzle/' + n + '.sql', 'utf8'));

const {privateKey, publicKey} = generateKeyPairSync('ec', {namedCurve: 'prime256v1'});
const pubJwk = publicKey.export({format: 'jwk'});
const vapidPublicKey = Buffer.concat([Buffer.from([4]), Buffer.from(pubJwk.x, 'base64url'), Buffer.from(pubJwk.y, 'base64url')]).toString('base64url');
const vapidPrivatePem = privateKey.export({format: 'pem', type: 'pkcs8'}).toString();

let fetchOrig = globalThis.fetch;
function setup() {
  const raw = new DatabaseSync(':memory:');
  migrations.forEach(s => raw.exec(s));
  const now = Date.now();
  raw.prepare('INSERT INTO vows_push_subscriptions (endpoint,p256dh,auth,created,updated) VALUES (?,?,?,?,?)')
    .run('https://fcm.googleapis.com/fcm/send/dup-test', vapidPublicKey, 'AQIDBAUGBwgJCgsMDQ4PEA', now, now);
  const db = {
    prepare(sql) {
      const q = raw.prepare(sql);
      return {bind: (...a) => ({
        first: async () => { await null; return q.get(...a) ?? null; },
        run: async () => { await null; return {meta: q.run(...a)}; },
        all: async () => { await null; return {results: q.all(...a)}; },
        runSync: () => ({meta: q.run(...a)})
      })};
    },
    async batch(stmts) {
      await null;
      raw.exec('BEGIN');
      try { const r = stmts.map(s => s.runSync()); raw.exec('COMMIT'); return r; }
      catch (e) { raw.exec('ROLLBACK'); throw e; }
    }
  };
  const pushes = [];
  globalThis.fetch = async (url, opts) => { pushes.push({url, opts}); return new Response(null, {status: 201}); };
  const ctx = {jobs: [], waitUntil(p) { this.jobs.push(p); }};
  const env = {DB: db, VOWS_OWNER_EMAIL: 'owner@example.invalid', VAPID_PUBLIC_KEY: vapidPublicKey, VAPID_PRIVATE_KEY: vapidPrivatePem};
  return {raw, pushes, ctx, env};
}
const flush = async ctx => { while (ctx.jobs.length) await Promise.all(ctx.jobs.splice(0)); };
let ipSeq = 0;
async function call(t, path, data, {owner = false, method = data ? 'POST' : 'GET', ip} = {}) {
  const headers = {origin: 'https://vowsofindia.live', 'content-type': 'application/json', 'cf-connecting-ip': ip || '198.51.100.' + (++ipSeq)};
  if (owner) Object.assign(headers, {'oai-authenticated-user-id': 'owner', 'oai-authenticated-user-email': t.env.VOWS_OWNER_EMAIL});
  return app.fetch(new Request('https://vowsofindia.live' + path, {method, headers, body: data ? JSON.stringify(data) : undefined}), t.env, t.ctx);
}
const makeLead = (over = {}) => ({
  id: crypto.randomUUID(),
  name: 'Alex',
  origin: 'United Kingdom',
  country: 'United Kingdom',
  method: 'Email',
  contact: 'alex@example.invalid',
  consent: true,
  message: 'Palace wedding in Udaipur',
  ...over
});

try {
  // 1. Unit tests for email and country-aware international phone normalization (never assuming India).
  {
    assert.equal(normalizeEmail('  Alex.Smith@Example.COM '), 'alex.smith@example.invalid'.replace('invalid', 'com'));
    assert.equal(normalizeEmail('bad-email'), null);
    assert.equal(normalizePhone('+44 7700 900123', 'India'), '+447700900123', 'explicit +44 overrides origin');
    assert.equal(normalizePhone('0044 (7700) 900-123', 'France'), '+447700900123');
    assert.equal(normalizePhone('07700 900123', 'United Kingdom'), '+447700900123');
    assert.equal(normalizePhone('+44 07700 900123', 'UK'), '+447700900123');
    assert.equal(normalizePhone('(202) 555-0143', 'United States'), '+12025550143');
    assert.equal(normalizePhone('011 44 7700 900123', 'USA'), '+447700900123');
    assert.equal(normalizePhone('098765 43210', 'India'), '+919876543210');
    assert.equal(normalizePhone('050 123 4567', 'Dubai, UAE'), '+971501234567');
    assert.equal(normalizePhone('06 12 34 56 78', 'France'), '+33612345678');
    assert.equal(normalizePhone('06 55512345', 'Italy'), '+390655512345', 'Italy keeps leading zero');
    assert.equal(normalizePhone('9876543210', 'Atlantis'), null, 'unknown country must not assume India');
    assert.equal(normalizePhone('9876543210', ''), null, 'no country hint must not assume India');
    console.log('1 email + country-aware international phone normalization: passed');
  }

  // 2. Email case & whitespace differences + privacy-safe friendly message + no notification/activity.
  {
    const t = setup();
    const first = makeLead({contact: '  Bride.Groom@Example.Invalid '});
    assert.equal((await call(t, '/api/enquiry', first)).status, 200);
    await flush(t.ctx);
    assert.equal(t.pushes.length, 1);

    const dup = makeLead({contact: 'BRIDE.GROOM@example.invalid', message: 'Follow up with different wording'});
    const r = await call(t, '/api/enquiry', dup);
    assert.equal(r.status, 409);
    const body = await r.json();
    assert.equal(body.duplicate, true);
    assert.equal(body.message, EXPECTED_MSG);
    assert(!body.message.toLowerCase().includes('email') && !body.message.toLowerCase().includes('phone'), 'must not reveal which field matched');
    await flush(t.ctx);
    assert.equal(t.raw.prepare('SELECT count(*) AS n FROM vows_leads').get().n, 1);
    assert.equal(t.raw.prepare('SELECT count(*) AS n FROM vows_notifications').get().n, 1);
    assert.equal(t.pushes.length, 1, 'duplicate must not trigger Android push');
    console.log('2 email case/whitespace dedupe, friendly message, no field leak, no push: passed');
  }

  // 3. Same email with different phone, AND different email with same phone (formatted internationally).
  {
    const t = setup();
    const first = makeLead({method: 'Email', contact: 'couple@example.invalid', phone: '+44 7700 900123', origin: 'United Kingdom'});
    assert.equal((await call(t, '/api/enquiry', first)).status, 200);
    await flush(t.ctx);

    const sameEmailDiffPhone = makeLead({method: 'Email', contact: 'COUPLE@Example.Invalid', phone: '+1 (202) 555-0143', origin: 'United States'});
    const r1 = await call(t, '/api/enquiry', sameEmailDiffPhone);
    assert.equal(r1.status, 409);
    assert.equal((await r1.json()).message, EXPECTED_MSG);

    const diffEmailSamePhone = makeLead({method: 'WhatsApp', contact: '0044 (7700) 900-123', email: 'partner@example.invalid', origin: 'London, UK'});
    const r2 = await call(t, '/api/enquiry', diffEmailSamePhone);
    assert.equal(r2.status, 409);
    assert.equal((await r2.json()).message, EXPECTED_MSG);

    // Same phone entered in local national format (no +44) with UK origin
    const localNationalSamePhone = makeLead({method: 'WhatsApp', contact: '07700 900123', origin: 'United Kingdom'});
    const r3 = await call(t, '/api/enquiry', localNationalSamePhone);
    assert.equal(r3.status, 409);
    assert.equal((await r3.json()).message, EXPECTED_MSG);

    await flush(t.ctx);
    assert.equal(t.raw.prepare('SELECT count(*) AS n FROM vows_leads').get().n, 1);
    assert.equal(t.pushes.length, 1);
    console.log('3 same-email/diff-phone & diff-email/same-phone + international phone formatting: passed');
  }

  // 4. Concurrent submissions race protection (atomic partial unique index + guard).
  {
    const t = setup();
    const responses = await Promise.all(Array.from({length: 10}, (_, i) =>
      call(t, '/api/enquiry', makeLead({
        method: i % 2 === 0 ? 'Email' : 'WhatsApp',
        contact: i % 2 === 0 ? 'Race@Example.Invalid' : '07700 900888',
        email: 'race@example.invalid',
        phone: '+44 7700 900888',
        message: 'Concurrent attempt ' + i
      }))
    ));
    const statuses = responses.map(r => r.status);
    assert.equal(statuses.filter(s => s === 200).length, 1, 'exactly 1 concurrent submission succeeds');
    assert.equal(statuses.filter(s => s === 409).length, 9, 'all 9 concurrent duplicates rejected with 409');
    await flush(t.ctx);
    assert.equal(t.raw.prepare('SELECT count(*) AS n FROM vows_leads').get().n, 1);
    assert.equal(t.raw.prepare('SELECT count(*) AS n FROM vows_notifications').get().n, 1);
    assert.equal(t.pushes.length, 1);
    console.log('4 concurrent submissions atomic dedupe: 1 created, 9 blocked, 1 push: passed');
  }

  // 5. Existing Closed enquiries permit repeat booking (up to repeat-booking cap), and reopening closed duplicate is blocked.
  {
    const t = setup();
    const first = makeLead({contact: 'repeat@example.invalid', message: 'First enquiry'});
    assert.equal((await call(t, '/api/enquiry', first)).status, 200);
    await flush(t.ctx);
    // Close first enquiry as owner
    assert.equal((await call(t, '/api/owner', {id: first.id, status: 'Closed', notes: 'Completed', followup: ''}, {owner: true, method: 'PATCH'})).status, 200);

    // Repeat enquiry now permitted
    const second = makeLead({contact: 'REPEAT@example.invalid', message: 'New ceremony next year'});
    assert.equal((await call(t, '/api/enquiry', second)).status, 200);
    await flush(t.ctx);
    assert.equal(t.raw.prepare('SELECT count(*) AS n FROM vows_leads').get().n, 2);
    assert.equal(t.pushes.length, 2);

    // Cannot reopen first enquiry while second is active
    assert.equal((await call(t, '/api/owner', {id: first.id, status: 'Contacted', notes: '', followup: ''}, {owner: true, method: 'PATCH'})).status, 409);

    // Close second, submit third -> permitted (cap is 3 in 24h); close third, submit fourth -> blocked by repeat-booking policy
    assert.equal((await call(t, '/api/owner', {id: second.id, status: 'Closed', notes: '', followup: ''}, {owner: true, method: 'PATCH'})).status, 200);
    const third = makeLead({contact: 'repeat@example.invalid', message: 'Third enquiry'});
    assert.equal((await call(t, '/api/enquiry', third)).status, 200);
    assert.equal((await call(t, '/api/owner', {id: third.id, status: 'Closed', notes: '', followup: ''}, {owner: true, method: 'PATCH'})).status, 200);
    const fourth = makeLead({contact: 'repeat@example.invalid', message: 'Fourth enquiry in 24h'});
    const r4 = await call(t, '/api/enquiry', fourth);
    assert.equal(r4.status, 409);
    assert.equal((await r4.json()).duplicate, true);
    console.log('5 closed enquiries permit repeat booking within 24h cap (3/day): passed');
  }

  // 6. Rate-limit violations (12/10min per IP) still enforce 429 even on duplicate attempts.
  {
    const t = setup();
    const ip = '203.0.113.99';
    let ok = 0, dup = 0, limited = 0;
    for (let i = 0; i < 15; i++) {
      const r = await call(t, '/api/enquiry', makeLead({contact: 'flood@example.invalid', message: 'msg ' + i}), {ip});
      if (r.status === 200) ok++;
      else if (r.status === 409) dup++;
      else if (r.status === 429) limited++;
      else assert.fail('unexpected status ' + r.status);
    }
    assert.equal(ok, 1);
    assert.equal(dup, 11);
    assert.equal(limited, 3);
    console.log('6 rate-limit enforcement across duplicate submissions (1 ok, 11 409, 3 429): passed');
  }

  // 7. Migration 0004 safely backfills databases that already contain duplicate active leads without losing rows or failing.
  {
    const raw = new DatabaseSync(':memory:');
    migrations.slice(0, 4).forEach(s => raw.exec(s));
    const old1 = crypto.randomUUID(), old2 = crypto.randomUUID(), closed1 = crypto.randomUUID(), wa1 = crypto.randomUUID();
    raw.prepare('INSERT INTO vows_leads (id,created,payload,status,fingerprint) VALUES (?,?,?,?,?)')
      .run(old1, 1000, JSON.stringify({method: 'Email', contact: ' Legacy@Example.Invalid '}), 'New', 'f1');
    raw.prepare('INSERT INTO vows_leads (id,created,payload,status,fingerprint) VALUES (?,?,?,?,?)')
      .run(old2, 2000, JSON.stringify({method: 'Email', contact: 'legacy@example.invalid'}), 'Contacted', 'f2');
    raw.prepare('INSERT INTO vows_leads (id,created,payload,status,fingerprint) VALUES (?,?,?,?,?)')
      .run(closed1, 1500, JSON.stringify({method: 'Email', contact: 'legacy@example.invalid'}), 'Closed', 'f3');
    raw.prepare('INSERT INTO vows_leads (id,created,payload,status,fingerprint) VALUES (?,?,?,?,?)')
      .run(wa1, 2500, JSON.stringify({method: 'WhatsApp', contact: '+44 (7700) 900-777'}), 'New', 'f4');
    raw.exec(migrations[4]);
    assert.equal(raw.prepare('SELECT count(*) AS n FROM vows_leads').get().n, 4, 'all historical leads preserved');
    assert.equal(raw.prepare('SELECT normalized_email FROM vows_leads WHERE id=?').get(old1).normalized_email, null);
    assert.equal(raw.prepare('SELECT normalized_email FROM vows_leads WHERE id=?').get(old2).normalized_email, 'legacy@example.invalid');
    assert.equal(raw.prepare('SELECT normalized_email FROM vows_leads WHERE id=?').get(closed1).normalized_email, 'legacy@example.invalid');
    assert.equal(raw.prepare('SELECT normalized_phone FROM vows_leads WHERE id=?').get(wa1).normalized_phone, '+447700900777');

    // Verify closing old2 while old1 (normalized_email=NULL) is still active STILL blocks new submissions and blocks reopening closed1!
    const tLegacy = setup(), nowMs = Date.now();
    tLegacy.raw.exec('DELETE FROM vows_leads');
    tLegacy.raw.prepare('INSERT INTO vows_leads (id,created,payload,status,fingerprint,normalized_email) VALUES (?,?,?,?,?,NULL)')
      .run(old1, nowMs - 5000, JSON.stringify({method: 'Email', contact: ' Legacy@Example.Invalid '}), 'New', 'fl1');
    tLegacy.raw.prepare('INSERT INTO vows_leads (id,created,payload,status,fingerprint,normalized_email) VALUES (?,?,?,?,?,?)')
      .run(old2, nowMs - 2000, JSON.stringify({method: 'Email', contact: 'legacy@example.invalid'}), 'Closed', 'fl2', 'legacy@example.invalid');
    assert.equal((await call(tLegacy, '/api/enquiry', makeLead({contact: 'LEGACY@example.invalid', message: 'Should still be blocked'}))).status, 409);
    assert.equal((await call(tLegacy, '/api/owner', {id: old2, status: 'New', notes: '', followup: ''}, {owner: true, method: 'PATCH'})).status, 409);
    // Once old1 is also Closed, new submission succeeds
    assert.equal((await call(tLegacy, '/api/owner', {id: old1, status: 'Closed', notes: '', followup: ''}, {owner: true, method: 'PATCH'})).status, 200);
    assert.equal((await call(tLegacy, '/api/enquiry', makeLead({contact: 'legacy@example.invalid', message: 'Now permitted'}))).status, 200);
    console.log('7 migration 0004 safe backfill + legacy NULL active-row protection: passed');
  }

  // 8. Frontend launch.js & ui.js wiring check: duplicate 409 displays message and skips analytics/activity tracking.
  {
    const launchSrc = fs.readFileSync('dist/client/launch.js', 'utf8');
    const uiSrc = fs.readFileSync('dist/client/ui.js', 'utf8');
    assert(uiSrc.includes('err.data=await res.json()'));
    assert(launchSrc.includes('err.data?.duplicate') && launchSrc.includes("We've already received an enquiry with these contact details. Our team will get in touch with you soon."));
    assert(launchSrc.indexOf('err.data?.duplicate') > launchSrc.indexOf("track('enquiry_submitted')"), 'duplicate catch path does not emit enquiry_submitted');
    console.log('8 frontend duplicate message and no-activity tracking check: passed');
  }

  console.log('All duplicate enquiry prevention tests passed');
} finally {
  globalThis.fetch = fetchOrig;
}
