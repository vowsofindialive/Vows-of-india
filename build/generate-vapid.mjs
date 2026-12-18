// Run locally; output contains a PRIVATE KEY. Do not paste or commit the output.
import {generateKeyPairSync} from 'node:crypto';
const {privateKey,publicKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
const jwk=publicKey.export({format:'jwk'});
const point=Buffer.concat([Buffer.from([4]),Buffer.from(jwk.x,'base64url'),Buffer.from(jwk.y,'base64url')]);
console.log('VAPID_PUBLIC_KEY='+point.toString('base64url'));
console.log('VAPID_PRIVATE_KEY (secret PEM):\n'+privateKey.export({format:'pem',type:'pkcs8'}));
