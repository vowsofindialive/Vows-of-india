import assert from 'node:assert/strict';
import worker, {ownerIdentity} from './worker.js';
const kp = await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
const key = {...await crypto.subtle.exportKey('jwk',kp.publicKey),kid:'fixture',alg:'RS256'};
const env={ACCESS_TEAM_DOMAIN:'https://fixture.cloudflareaccess.com',ACCESS_AUD:'fixture-audience',VOWS_OWNER_EMAIL:'owner@example.invalid'};
globalThis.fetch=async url=>{assert.equal(url,env.ACCESS_TEAM_DOMAIN+'/cdn-cgi/access/certs');return Response.json({keys:[key]})};
const toPart=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
const now=Math.floor(Date.now()/1000);
async function token(overrides={}) {
 const content=toPart({alg:'RS256',kid:'fixture'})+'.'+toPart({iss:env.ACCESS_TEAM_DOMAIN,aud:[env.ACCESS_AUD],exp:now+60,sub:'owner',email:env.VOWS_OWNER_EMAIL,...overrides});
 const sig=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',kp.privateKey,new TextEncoder().encode(content));
 return content+'.'+Buffer.from(sig).toString('base64url');
}
const req=t=>new Request('https://example.invalid/owner/',{headers:{'cf-access-jwt-assertion':t}});
assert.deepEqual(await ownerIdentity(req(await token()),env),{id:'owner',email:env.VOWS_OWNER_EMAIL});
for(const bad of [{aud:['wrong']},{iss:'https://other.cloudflareaccess.com'},{exp:now-1},{email:'other@example.invalid'}]) assert.equal(await ownerIdentity(req(await token(bad)),env),null);
const forged=new Request('https://example.invalid/api/owner',{headers:{'oai-authenticated-user-id':'fake','oai-authenticated-user-email':env.VOWS_OWNER_EMAIL}});
assert.equal((await worker.fetch(forged,env)).status,403);
assert.equal((await worker.fetch(req(await token()),env)).status,200);
console.log('Standalone Access validation, invalid claims, spoofed headers and protected owner route passed');

const cookieReq = t => new Request('https://example.invalid/owner/',{headers:{cookie:'other=1; CF_Authorization='+t}});
assert.deepEqual(await ownerIdentity(cookieReq(await token()),env),{id:'owner',email:env.VOWS_OWNER_EMAIL});
assert.equal(await ownerIdentity(cookieReq(await token({aud:['wrong']})),env),null);
assert.equal(await ownerIdentity(cookieReq(await token({email:'other@example.invalid'})),env),null);
assert.equal(await ownerIdentity(cookieReq('invalid'),env),null);
assert.equal((await worker.fetch(cookieReq(await token()),env)).status,200);
console.log('Signed cookie fallback and rejection of invalid cookie claims passed');
// Reject tampered signatures and unavailable/invalid signing keys, even when
// the identity claims otherwise look authorized.
const good = await token();
const [validHeader, validPayload, validSig] = good.split('.');
const corruptSig = (validSig[0] === 'A' ? 'B' : 'A') + validSig.slice(1);
assert.equal(await ownerIdentity(req(validHeader+'.'+validPayload+'.'+corruptSig),env),null);
const unknownKid = toPart({alg:'RS256',kid:'unknown'});
assert.equal(await ownerIdentity(req(unknownKid+'.'+validPayload+'.'+validSig),env),null);
const networkEnv = {...env,ACCESS_TEAM_DOMAIN:'https://network-fixture.cloudflareaccess.com'};
const networkToken = await token({iss:networkEnv.ACCESS_TEAM_DOMAIN});
globalThis.fetch = async () => new Response('unavailable',{status:503});
assert.equal(await ownerIdentity(req(networkToken),networkEnv),null);
globalThis.fetch = async () => new Response('not-json',{status:200});
assert.equal(await ownerIdentity(req(networkToken),networkEnv),null);
globalThis.fetch = async () => { throw new Error('Network failure') };
assert.equal(await ownerIdentity(req(networkToken),networkEnv),null);
console.log('Tampered signatures, unknown key, invalid certificate response and key-service outage fail closed');
