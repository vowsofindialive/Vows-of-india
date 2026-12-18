import fs from 'node:fs';
import {places} from '../dist/client/places.js';
const aliases={'/weddings':'/destination-weddings-in-india/','/places':'/destination-weddings-in-india/'};
for(const [slug,list] of places)for(const story of list){
 const city=story.city.toLowerCase().replaceAll(' ','-').normalize('NFD').replace(/[^a-z0-9-]/g,'');
 const dest='/weddings/'+slug+'/'+city+'/';
 for(const id of [story.key,city])aliases['/places/'+slug+'/'+id]=dest;
}
const work='dist/client';
const lines=[],map=new Map(),pages={};
function chunk(text){
 if(!map.has(text)){map.set(text,lines.length);lines.push(text)}
 return map.get(text)
}
for(const name of fs.readdirSync(work,{recursive:true}).map(n=>n.replaceAll('\\','/')).sort()){
 if(!/\.html$/.test(name))continue;
 const content=fs.readFileSync(work+'/'+name,'utf8');
 const key='/'+name.replace(/index\.html$/,'');
 pages[key]=content.split('\n').map(chunk);
}
// Share identical lines (particularly the original inline India map) across every HTML response.
let src=fs.readFileSync('server/index.js','utf8').replace('  if(env.ASSETS)',`  let route=p.replace(/index\\.html$/,'');
  const alias=aliases[route.replace(/\\/$/,'')];
  if(typeof alias==='string')return Response.redirect(url.origin+alias+url.search,308);
  if(!route.endsWith('/')&&pages[route+'/'])return Response.redirect(url.origin+route+'/'+url.search,308);
  if(pages[route]||!route.split('/').pop().includes('.')){
   const ok=!!pages[route];
   let html=(pages[route]||pages['/404.html']).map(i=>lines[i]).join('\\n');
   if(route==='/'&&env.DB){
    try{
     const row=await env.DB.prepare('SELECT preferences FROM vows_settings WHERE id=?').bind(1).first();
     const code=row&&JSON.parse(row.preferences).searchConsole;
     if(typeof code==='string'&&/^[A-Za-z0-9_-]{12,150}$/.test(code))html=html.replace('</head>','<meta name="google-site-verification" content="'+code+'"></head>');
    }catch{}
   }
   return new Response(html,{status:ok?200:404,headers:{'content-type':'text/html;charset=utf-8','cache-control':'no-cache','referrer-policy':'strict-origin'}})
  }
  if(env.ASSETS)`);
fs.mkdirSync('dist/server',{recursive:true});
fs.writeFileSync('dist/server/index.js',src+'\nconst lines='+JSON.stringify(lines)+',pages='+JSON.stringify(pages)+',aliases='+JSON.stringify(aliases)+';\n');
console.log('HTML routes',Object.keys(pages).length)
