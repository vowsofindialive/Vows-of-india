import {readFileSync,existsSync,readdirSync} from 'node:fs';
import {strict as assert} from 'node:assert';
import {sizes} from '../dist/client/sizes.js';
const root='dist/client',assets=root+'/assets/';
const all=['hero.webp','moments.webp',...readdirSync(assets+'photos',{recursive:true}).filter(x=>x.endsWith('.webp')).map(x=>'photos/'+x)];
for(const file of all){
 const b=readFileSync(assets+'hires/'+file);
 assert.equal(b.toString('ascii',0,4),'RIFF',file);
 assert.equal(b.readUInt32LE(4)+8,b.length,file);
 assert.equal(b.toString('ascii',12,16),'VP8 ',file);
 const w=b.readUInt16LE(26)&16383,h=b.readUInt16LE(28)&16383;
 const [a,c]=file==='hero.webp'?[1672,941]:file==='moments.webp'?[1254,1254]:sizes[file.slice(7,-5)];
 assert.equal(w,file==='moments.webp'?2508:3840,file);
 assert(Math.abs(h-w*c/a)<=1.1,file);
}
let pages=0;
for(const [,u] of readFileSync(root+'/sitemap.xml','utf8').matchAll(/<loc>https:\/\/vowsofindia.live([^<]+)<\/loc>/g)){
 const s=readFileSync(root+u+'index.html','utf8');
 assert(!s.includes('Find your setting')&&!s.includes('settings-trio'),u);
 const tags=s.match(/<img [^>]*fetchpriority="high"[^>]*>/g);
 assert.equal(tags?.length,1,u);
 const candidates=tags[0].match(/srcset="([^"]+)"/)[1].split(', ');
 assert.equal(candidates.length,3,u);
 for(const entry of candidates)assert(existsSync(root+entry.split(' ')[0]),entry);
 assert(candidates[2].endsWith(' 3840w'),u);
 if(u.startsWith('/weddings/'))assert(s.includes('id="launch-cta"'),u);
 pages++;
}
console.log(all.length+' high-resolution assets and '+pages+' responsive pages verified');
