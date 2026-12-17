// Public verification keys only. No tokens, credentials or customer data.
import fs from 'node:fs/promises';
const issuer = 'https://weathered-sunset-f823.cloudflareaccess.com';
const path = new URL('./access-public-keys.mjs', import.meta.url);
const maxLifetime = 72 * 60 * 60 * 1000;
let raw;
if (process.argv[2] === '--seed') {
  // Initial snapshot comes from the account's verified public certificate URL.
  raw = JSON.parse(await fs.readFile(process.argv[3], 'utf8'));
} else {
  const response = await fetch(issuer + '/cdn-cgi/access/certs', {
    headers: {Accept: 'application/json'}, redirect: 'error', signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) throw new Error('Certificate service HTTP ' + response.status);
  raw = await response.json();
}
if (!Array.isArray(raw.keys) || raw.keys.length < 1 || raw.keys.length > 10) throw new Error('Invalid key set');
const keys = [];
for (const k of raw.keys) {
  if (k?.kty !== 'RSA' || (k.alg && k.alg !== 'RS256') || (k.use && k.use !== 'sig') ||
      typeof k.kid !== 'string' || !/^[A-Za-z0-9_-]{1,256}$/.test(k.kid) ||
      typeof k.n !== 'string' || !/^[A-Za-z0-9_-]+$/.test(k.n) ||
      typeof k.e !== 'string' || !/^[A-Za-z0-9_-]+$/.test(k.e)) throw new Error('Invalid RSA public key');
  const publicKey = {kid:k.kid,kty:'RSA',alg:'RS256',use:'sig',n:k.n,e:k.e};
  const imported = await crypto.subtle.importKey('jwk',{kty:'RSA',n:k.n,e:k.e,alg:'RS256',ext:true,key_ops:['verify']},{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
  if (imported.algorithm.modulusLength < 2048) throw new Error('RSA key is too short');
  if (keys.some(existing => existing.kid === k.kid)) throw new Error('Duplicate key ID');
  keys.push(publicKey);
}
const generatedAt = Date.now();
const snapshot = {issuer,generatedAt,validUntil:generatedAt+maxLifetime,keys};
await fs.writeFile(path, '// Public Cloudflare Access verification keys. Automatically refreshed.\nexport default '+JSON.stringify(snapshot,null,2)+';\n');
console.log('Refreshed '+keys.length+' public signing keys; expires '+new Date(snapshot.validUntil).toISOString());
