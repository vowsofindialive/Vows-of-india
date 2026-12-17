import assert from 'node:assert/strict';
import {referral} from '../dist/client/referral.js';
const check=s=>referral(s,'https://vowsofindia.live');
for(const s of ['','not a URL','https://vowsofindia.live/home','https://fakegoogle.com/','https://google.com.fake.example','https://example.com/path?user=private'])assert.equal(check(s),'');
assert.equal(check('https://www.google.co.uk/search?q=private'),'google');
assert.equal(check('https://www.destinationweddingdirectory.co/foo'),'destination_wedding_directory');
assert.equal(check('https://weddingsabroadguide.com/'),'weddings_abroad_guide');
console.log('Referral checks passed');
