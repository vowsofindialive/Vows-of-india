// Standalone Cloudflare Worker entrypoint. Never trust public identity headers.
import app, {processNotifications} from '../dist/server/index.js';
import publicKeySnapshot from './access-public-keys.mjs';

const decoder = new TextDecoder();
const encoder = new TextEncoder();
const fromB64 = (str) => {
  if (!/^[A-Za-z0-9_-]+$/.test(str) || str.length % 4 === 1) throw new Error('Invalid base64url');
  const padded = str.replaceAll('-', '+').replaceAll('_', '/').padEnd(Math.ceil(str.length / 4) * 4, '=');
  return Uint8Array.from(atob(padded), c => c.charCodeAt(0));
};
const parsePart = (str) => JSON.parse(decoder.decode(fromB64(str)));
const cache = new Map();
function issuerFor(env) {
  const host = String(env.ACCESS_TEAM_DOMAIN || '').replace(/\/$/, '');
  return /^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/i.test(host) ? host : null;
}
class AccessKeyError extends Error {
  constructor(code) { super(code); this.code = code; }
}
const MAX_SNAPSHOT_MS = 72 * 60 * 60 * 1000;
export function usableSnapshot(snapshot, issuer, now = Date.now()) {
  return !!(snapshot && snapshot.issuer === issuer &&
    Number.isFinite(snapshot.generatedAt) && Number.isFinite(snapshot.validUntil) &&
    snapshot.generatedAt <= now + 60000 && snapshot.validUntil > now &&
    snapshot.validUntil > snapshot.generatedAt &&
    snapshot.validUntil - snapshot.generatedAt <= MAX_SNAPSHOT_MS &&
    Array.isArray(snapshot.keys) && snapshot.keys.length > 0 && snapshot.keys.length <= 10);
}
async function getKey(issuer, kid, snapshot) {
  let cached = cache.get(issuer);
  if (!cached || cached.expires < Date.now() || !cached.keys.some(k => k && k.kid === kid)) {
    let response;
    try {
      response = await fetch(issuer + '/cdn-cgi/access/certs', {
        headers: { Accept: 'application/json' }, redirect: 'manual'
      });
    } catch {
      // The account's verified, time-bounded public keys are a fallback only
      // if outbound certificate retrieval throws. Never bypass verification.
      if (!usableSnapshot(snapshot, issuer)) throw new AccessKeyError('certificate-fetch-failed');
      cached = { keys: snapshot.keys, expires: Math.min(Date.now() + 60000, snapshot.validUntil) };
      cache.set(issuer, cached);
    }
    if (response) {
      if (!response.ok) throw new AccessKeyError('certificate-http-' + response.status);
      let keys;
      try { ({keys} = await response.json()); } catch { throw new AccessKeyError('certificate-json-invalid'); }
      if (!Array.isArray(keys)) throw new AccessKeyError('certificate-key-set-invalid');
      cached = { keys, expires: Date.now() + 300000 };
      cache.set(issuer, cached);
    }
  }
  const jwk = cached.keys.find(k => k && k.kid === kid && k.kty === 'RSA' &&
    (!k.alg || k.alg === 'RS256') && (!k.use || k.use === 'sig') &&
    typeof k.n === 'string' && typeof k.e === 'string');
  if (!jwk) throw new AccessKeyError('certificate-key-not-found');
  try {
    // Import only standard public RSA key fields, excluding provider metadata.
    return await crypto.subtle.importKey('jwk',
      { kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256', ext: true, key_ops: ['verify'] },
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  } catch { throw new AccessKeyError('certificate-import-failed'); }
}
export async function ownerIdentity(req, env, snapshot = publicKeySnapshot) {
  try {
    const issuer = issuerFor(env);
    if (!issuer || !env.ACCESS_AUD || !env.VOWS_OWNER_EMAIL) { console.warn('Vows owner auth denied: config unavailable'); return null; }
    // Cloudflare normally supplies the assertion header. Browser sessions also
    // carry the signed application JWT in CF_Authorization. Validate either
    // cryptographically; never accept identity just because a cookie exists.
    const assertion = req.headers.get('cf-access-jwt-assertion');
    const cookies = (req.headers.get('cookie') || '').split(';');
    const cookie = cookies.map(part => part.trim()).find(part => part.startsWith('CF_Authorization='))?.slice('CF_Authorization='.length);
    const token = assertion || cookie;
    if (!token || token.length > 12000) {
      console.warn('Vows owner auth denied: assertion unavailable');
      return null;
    }
    const parts = token.split('.');
    if (parts.length !== 3) { console.warn('Vows owner auth denied: invalid format'); return null; }
    const [head, payload, sig] = parts;
    const header = parsePart(head), claims = parsePart(payload);
    const now = Math.floor(Date.now() / 1000);
    if (header.alg !== 'RS256' || typeof header.kid !== 'string' ||
        claims.iss !== issuer || !(Array.isArray(claims.aud) ? claims.aud : [claims.aud]).includes(env.ACCESS_AUD) ||
        !Number.isFinite(claims.exp) || claims.exp <= now ||
        (claims.nbf != null && (!Number.isFinite(claims.nbf) || claims.nbf > now)) ||
        typeof claims.sub !== 'string' || !claims.sub ||
        typeof claims.email !== 'string' || claims.email.toLowerCase() !== env.VOWS_OWNER_EMAIL.toLowerCase()) {
      console.warn('Vows owner auth denied: claims mismatch');
      return null;
    }
    const key = await getKey(issuer, header.kid, snapshot);
    let valid;
    try {
      valid = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, fromB64(sig), encoder.encode(head + '.' + payload));
    } catch { throw new AccessKeyError('signature-verification-error'); }
    if (!valid) console.warn('Vows owner auth denied: signature invalid');
    return valid ? { id: claims.sub, email: claims.email } : null;
  } catch (error) {
    // Only log fixed failure categories, never tokens, claim values or private data.
    console.warn('Vows owner auth denied: ' + (error instanceof AccessKeyError ? error.code : 'invalid-token'));

    return null;
  }
}
export default {
  // Retry sweep for owner Android push alerts (cron trigger in wrangler.jsonc). Not reachable over HTTP.
  async scheduled(event, env, ctx) {
    ctx.waitUntil(processNotifications(env).catch(() => console.warn(JSON.stringify({ vows_notify: 'sweep_crashed' }))));
  },
  async fetch(req, env, ctx) {
  const path = new URL(req.url).pathname;
  const protectedPath = path === '/owner' || path.startsWith('/owner/') || path === '/api/owner' || path.startsWith('/api/owner/');
  const headers = new Headers(req.headers);
  headers.delete('oai-authenticated-user-id');
  headers.delete('oai-authenticated-user-email');
  if (protectedPath) {
    const identity = await ownerIdentity(req, env);
    if (!identity) return new Response('Owner access required', { status: 403, headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
    headers.set('oai-authenticated-user-id', identity.id);
    headers.set('oai-authenticated-user-email', identity.email);
  }
  return app.fetch(new Request(req, { headers }), env, ctx);
}};
