import assert from 'node:assert/strict';
import fs from 'node:fs';
import app from '../dist/server/index.js';
import {places} from '../dist/client/places.js';
const domain='https://vowsofindia.live',file=p=>fs.readFileSync('dist/client/'+p,'utf8');
const urls=[...file('sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1]);
assert.equal(new Set(urls).size,91);
assert(file('robots.txt').includes('Sitemap: '+domain+'/sitemap.xml'));
const titles=new Set(),desc=new Set(),links=new Map();
for(const url of urls){
 assert(url.startsWith(domain+'/'));
 const page=file(new URL(url).pathname+'index.html');
 assert(!page.includes('chatgpt.site')&&!page.includes('noindex'),url);
 assert.equal(page.match(/rel="canonical"/g)?.length,1);
 assert(page.includes('rel="canonical" href="'+url+'"'));
 assert(page.includes('property="og:url" content="'+url+'"'));
 assert.equal(page.match(/<h1\b/g)?.length,1);
 titles.add(page.match(/<title>(.*?)<\/title>/)[1]);
 desc.add(page.match(/name="description" content="([^"]+)"/)[1]);
 const schema=JSON.parse(page.match(/application\/ld\+json">(.*?)<\/script>/)[1]);
 assert.equal(schema.url,url);
 assert(fs.existsSync('dist/client'+new URL(schema.image).pathname));
 const targets=[...page.matchAll(/<a\b[^>]* href="(\/[^"#]*)"/g)].map(m=>domain+m[1]).filter(u=>!u.includes('/assets/'));
 for(const u of targets)assert(urls.includes(u),u);
 links.set(url,targets)
}
const reached=new Set([domain+'/']);for(const url of reached)for(const u of links.get(url))reached.add(u);
assert.equal(reached.size,91);assert.equal(titles.size,91);assert.equal(desc.size,91);
for(const p of ['owner','together'])assert(file(p+'/index.html').includes('noindex'));
let n=0;
for(const [slug,list] of places)for(const s of list){
 const r=await app.fetch(new Request(domain+'/places/'+slug+'/'+s.key+'?utm_source=check'),{});
 assert.equal(r.status,308);const u=new URL(r.headers.get('location'));assert.equal(u.search,'?utm_source=check');assert(urls.includes(domain+u.pathname));n++;
}
console.log('SEO checks passed:',reached.size,'reachable pages and unique titles, descriptions, canonical, OG, JSON-LD, images, private noindex and',n,'redirects');
const tools=['india-wedding-budget-calculator','it/preventivo-matrimonio-india','ru/svadba-v-indii-stoimost'];
for(const [i,path] of tools.entries()){
 const body=file(path+'/index.html');
 assert(body.includes('<html lang="'+['en','it','ru'][i]+'">'));
 for(const [j,language] of ['en','it','ru','x-default'].entries())assert(body.includes('hreflang="'+language+'" href="'+domain+'/'+tools[j%3]+'/"'));
 assert.equal(body.match(/type="number"/g).length,16);
}
assert(file('index.html').includes('name="google-site-verification"'));
console.log('Verified three localised worksheets, alternate URLs and Google ownership tag');
