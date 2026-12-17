import {comparePages} from './compare.mjs';
import {notes,features} from './editorial.mjs';
import {venueReference} from '../dist/client/venues.js';
import fs from 'node:fs';
import {places} from '../dist/client/places.js';
import {marketing} from '../dist/client/settings.js';
import {sizes} from '../dist/client/sizes.js';
const root='https://vowsofindia.live';
const html=fs.readFileSync('dist/client/index.html','utf8'),urls=[];
const esc=s=>s.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
const write=(path,data)=>{fs.mkdirSync('dist/client/'+path,{recursive:true});fs.writeFileSync('dist/client/'+path+'index.html',data)};
function page(path,title,desc,img,body,noindex=false){
 const url=root+'/'+path,photo=root+img;
 const graph={'@context':'https://schema.org','@type':'WebPage',name:title,description:desc,url,image:photo,isPartOf:{'@type':'WebSite',name:'Vows of India',url:root+'/'}};
 if(path && !noindex){
  const crumbs=[['Vows of India','']];
  if(path.startsWith('weddings/')) crumbs.push(['Destinations','destination-weddings-in-india/']);
  crumbs.push([title.split(' · ')[0],path]);
  graph.breadcrumb={'@type':'BreadcrumbList',itemListElement:crumbs.map(([name,part],i)=>({'@type':'ListItem',position:i+1,name,item:root+'/'+part}))};
 }else if(!path){
  graph.isPartOf.publisher={'@type':'Organization',name:'Vows of India',url:root+'/'};
 }
 if(!noindex && body.includes('/app.js')){
  if(!path)body=body.replace('Planning from abroad? Step into a palace in Rajasthan or a sunset in Goa and picture your wedding together.', 'Plan a symbolic ceremony in India with personal support from your first call to your flight home.');
  body=body.replace('Share your contact details and we’ll arrange a 30-minute Google Meet. Choose a time below or let us suggest one.', 'On a 30-minute Google Meet, we’ll plan your ceremony around you, from your airport welcome to your departure. We’ll confirm who meets you, what’s included and what costs extra before you book.');
  body=body.replace('<link rel="preload" href="/assets/hero.webp" as="image"', '<link rel="preload" href="/assets/hero.webp" imagesrcset="/assets/compact/hero.webp 1024w, /assets/hero.webp 1672w, /assets/hires/hero.webp 3840w" imagesizes="max(100vw, 178vh)" as="image"').replace('<img src="/assets/hero.webp"', '<img src="/assets/hero.webp" width="1672" height="941" srcset="/assets/compact/hero.webp 1024w, /assets/hero.webp 1672w, /assets/hires/hero.webp 3840w" sizes="max(100vw, 178vh)"');
  if(!path || path==='international-wedding-planning/')body=body.replace('<footer>', '<nav class="atlas-links" aria-label="International guides"><a href="/it/matrimonio-simbolico-in-india/" lang="it">Matrimonio in India</a><a href="/ru/simvolicheskaya-svadba-v-indii/" lang="ru">Свадьба в Индии</a></nav><footer>');
  const links=features.filter(([slug])=>path!==slug+'/').map(([slug,label])=>'<a href="/'+slug+'/">'+esc(label)+'</a>').join('');
  body=body.replace('<footer>', '<nav class="atlas-links" aria-label="Explore wedding guides">'+(path?'<a href="/">Home</a>':'')+links+'</nav><footer>');
 }
 if(!noindex){
  const social='<a data-instagram href="https://www.instagram.com/vowsofindia.live/" target="_blank" rel="noopener noreferrer">Instagram</a>';
  const standalone=!body.includes('/app.js');
  body=body.replace('</footer>',social+'</footer>');
  if(standalone)body=body.replace('</body>','<script type="module" src="/guide-stats.js"></script></body>');
  if(!path)graph.isPartOf.publisher.sameAs=['https://www.instagram.com/vowsofindia.live/'];
 }
 const tags=(!path?'<meta name="google-site-verification" content="lqEfhgBa-M-aErQcZbC3A1zZWBkAizA0i8beyPjsCq0">':'')+'<title>'+esc(title)+'</title><meta name="description" content="'+esc(desc)+'"><link rel="canonical" href="'+url+'">'+(noindex?'<meta name="robots" content="noindex,nofollow,noarchive">':'<meta name="robots" content="max-image-preview:large">')+
 Object.entries({title,description:desc,url,image:photo,type:'website',site_name:'Vows of India'}).map(([k,v])=>'<meta property="og:'+k+'" content="'+esc(v)+'">').join('')+
 '<meta name="twitter:card" content="summary_large_image"><script type="application/ld+json">'+JSON.stringify(graph).replaceAll('<','\\u003c')+'</script>'+(marketing.searchConsole?'<meta name="google-site-verification" content="'+esc(marketing.searchConsole)+'">':'');
 write(path,body.replace(/<title>.*?<meta name="description"[^>]+>/,tags));
 if(!noindex)urls.push(url)
}
page('','Indian Wedding Experiences for Couples Abroad | Vows of India','Explore symbolic Indian wedding ceremonies and vow renewals for international couples. Compare palaces in Rajasthan, Goa beaches and Kerala retreats.','/assets/hero.webp',html);
page('together/','A note for you · Vows of India','Someone special imagined a wedding with you.','/assets/hero.webp',html,true);
const entries=[];
for(const [slug,list] of places)for(const story of list){
 const path='weddings/'+slug+'/'+story.city.toLowerCase().replaceAll(' ','-').normalize('NFD').replace(/[^a-z0-9-]/g,'')+'/';
 entries.push({slug,story,path})
}
const guides=[
 ['renew-wedding-vows-in-india','Your vows,','once more.','Renew your wedding vows in India','Plan a symbolic vow renewal in India, from a private morning in Kerala to a family dinner in Jaipur.','Start with the part of your first wedding you would love to live again. Build the day around that moment.'],
 ['destination-weddings-in-india','The wedding','atlas.','Destination weddings in India by city','Compare settings across India. Start with a city, choose your entrance and make a wedding card for your partner.','Choose a place by how you want to spend time with your guests. A shared house makes room for long breakfasts. A courtyard keeps everyone together for the ceremony. A beach makes sunset the centre of the evening.'],
 ['indian-wedding-traditions','The rituals,','your way.','Indian wedding traditions explained','Decide which moments belong to you, from the first line of henna to a final embrace.','Ask each family for one tradition they would miss. Have someone explain its meaning in both languages, leave space to practise and agree with the officiant which parts can be adapted. The journal below follows one possible Hindu wedding.'],
 ['wedding-cost-in-india','Let’s talk','together.','Indian wedding experience costs for couples','A starting point of about US$1,000 per guest. We’ll talk through your plans on Google Meet.','This figure is an approximate planning reference. Your dates, guest travel, venues and number of celebrations all matter. Bring your preferred month, guest count and a favourite setting to the call. We’ll discuss inclusions and a personalised quotation together.'],
 ['international-wedding-planning','From afar,','together.','Planning a wedding in India from the US and abroad','Plan a symbolic wedding in India from the US or overseas. Compare venue quotes, align travel dates and prepare for a video walkthrough.','For a remote venue visit, ask to see the full route from the guest drop-off to the last table. Check lifts, sound restrictions, indoor alternatives and the cancellation clause. Request a written proposal before paying.'],
 ['planning-from-the-uk','From the UK','to India.','Planning an Indian wedding experience from the UK','Compare places and prepare a wedding brief for your first call.','Use Europe/London in the meeting planner to preview your call in India. Discuss your budget and what’s included on the call. Compare cancellation deadlines with your guests’ travel plans before inviting them.'],
 ['intimate-weddings-in-india','A table','for two.','Intimate weddings in India','Explore ideas for a small ceremony, from a private terrace to a garden villa.','Consider a weekday celebration with dinner on site. Ask about minimum numbers, privacy and whether the dining area stays open in rain. A small group can share one long table and a morning together before leaving.'],
 ['experience-india','Imagine','your day.','Indian wedding experiences for international couples','Choose the setting. Add your names. Share a little glimpse of the day with the person you love.','Pick the people you want to walk in with and decide how to end the evening. Your story can become a personalised card, or an invitation for your partner to explore the setting.']
];
const link=(p,label)=>'<a href="/'+p+'">'+esc(label)+'</a>';
const nav='<nav aria-label="Planning guides">'+guides.map(([p,a,b,t])=>link(p+'/',t)).join('')+'</nav>';
const guide=(head,copy,extra)=>'<section class="guide"><h2>'+esc(head)+'</h2><p>'+esc(copy)+'</p>'+extra+'</section>';
const tools='<div class="vactions"><button class="button wine" data-tool="quiz">Find our setting</button><a href="#brief" data-meet>Request a Google Meet</a></div>';
for(const [p,a,b,t,lead,copy] of guides){
 let directory=p==='destination-weddings-in-india'?'<nav aria-label="All wedding settings">'+entries.map(({story,path})=>link(path,story.city+' · '+story.kind)).join('')+'</nav>':'';
 if(['wedding-cost-in-india','planning-from-the-uk','international-wedding-planning','renew-wedding-vows-in-india'].includes(p))directory+='<p><a href="/india-wedding-budget-calculator/">Compare two wedding quotes with travel and room costs</a></p>';
 let markup=html.replace('Your vows,<br><em>in India.',a+'<br><em>'+b).replace(/<p class="hero-lead">.*?<\/p>/,'<p class="hero-lead">'+esc(lead)+'</p>').replace('<section class="atlas',guide(t,copy,(notes[p]||[]).map(([q,a])=>'<div class="field-note"><h3>'+esc(q)+'</h3><p>'+esc(a)+'</p></div>').join('')+tools+directory+nav)+'<section class="atlas');
 if(p==='indian-wedding-traditions')markup=markup.replace('href="#atlas">Explore destinations','href="#rituals">Explore the rituals');
 if(p==='wedding-cost-in-india')markup=markup.replace('<a class="button ivory" href="#atlas">Explore destinations</a>','<a class="button ivory" data-meet href="#brief">Request a Google Meet</a>');
 if(p==='experience-india')markup=markup.replace('href="#atlas">Explore destinations','href="#atlas">Explore India').replace('<div class="hero-actions">','<div class="hero-actions">').replace('<a class="button ivory" href="#atlas">Explore India</a>','<button class="button ivory" data-tool="quiz">Find our setting</button>').replace('<a href="#rituals">The rituals</a>','<button data-tool="share">Share with my partner</button>');
 page(p+'/',t+' · Vows of India',lead,'/assets/hero.webp',markup)
}
for(const {slug,story:s,path} of entries){
 const img='/assets/photos/'+s.photo+'.webp',region=slug.split('-').map(x=>x[0].toUpperCase()+x.slice(1)).join(' ');
 const [w,h,small]=sizes[s.photo];
 const label=s.city+' · '+s.kind;
 const tip=/lake|beach|river|coast|boat|lagoon|palm|island|seaside|cove/i.test(s.kind)?'Check water access, transfer times and a dry route to a covered ceremony.':/mountain|hill|tea|orchard|valley|pine|alpine/i.test(s.kind)?'Leave time for the last stretch of the drive and ask about paths, heating and indoor seating.':'Check the route from the guest drop-off, step-free access, a covered alternative and permitted event hours.';
 const venue=venueReference(s.city);
 const hotel=venue?'<p><a href="'+esc(venue.url)+'" target="_blank" rel="noopener noreferrer">'+esc(venue.name)+' ↗</a> · '+esc(venue.note)+'</p><small>Independent venue example. The image is a concept. Availability and any arrangements must be checked directly.</small>':'';
 const extra='<p>'+esc(s.chapters[2][1])+'</p><p>'+tip+'</p>'+hotel+tools+'<nav aria-label="Nearby ideas">'+entries.filter(e=>e.slug===slug&&e.path!==path).map(e=>link(e.path,e.story.setting)).join('')+link('destination-weddings-in-india/','All destinations')+'</nav>';
 let markup=html.replace('<body>','<body data-slug="'+slug+'" data-variant="'+s.key+'">').replace('class="hero"','class="hero city-hero"')
 .replace(/<link rel="preload" href="\/assets\/hero.webp"[^>]+>/,'')
 .replace(/<img src="\/assets\/hero.webp".*?>/,'<img src="'+img+'" srcset="/assets/compact/photos/'+s.photo+'.webp '+small+'w, '+img+' '+w+'w, /assets/hires/photos/'+s.photo+'.webp 3840w" sizes="max(100vw, '+Math.ceil(100*w/h)+'vh)" fetchpriority="high" alt="'+esc(label)+' wedding concept">')
 .replace('Destination weddings in India</p>',esc(s.kind)+' · '+esc(region)+'</p>').replace('Your vows,<br><em>in India.','A wedding in<br><em>'+esc(s.city)+'.')
 .replace(/<p class="hero-lead">.*?<\/p>/,'<p class="hero-lead">'+esc(s.chapters[1][1])+'</p>')
 .replace('<a class="button ivory" href="#atlas">Explore destinations</a>','<button class="button ivory" id="launch-cta">Step inside</button>')
 .replace('The garland exchange <i>·</i> Varmala','Illustrative wedding concept').replace('<section class="atlas',guide(label,s.chapters[0][1],extra)+'<section class="atlas')
 .replace('href="#home" aria-label="Vows of India home"','href="/" aria-label="Vows of India home"');
 if(s.city==='South Goa'||s.city==='Jodhpur'){
 const royal=s.city==='Jodhpur';
 const title=royal?'Royal palace wedding in India':'A sunset beach wedding in Goa';
 let campaign=markup.replace('A wedding in<br><em>'+esc(s.city)+'.',royal?'Your palace<br><em>wedding.</em>'.replace('</em>',''):'Sunset in<br><em>Goa.').replace('>Step inside</button>', '>Experience this wedding</button>').replace('id="launch-cta">Experience this wedding','id="launch-cta">Experience this wedding').replace('class="hero city-hero"','class="hero city-hero campaign"');
 campaign=campaign.replace('<nav aria-label="Main navigation">','<nav aria-label="Main navigation">').replace('<a href="#rituals">The rituals</a>','').replace('<a href="#atlas">Destinations</a>','<button data-tool="share">Share this setting</button>');
 campaign=campaign.replace('<section class="guide">','<section class="guide"><p class="eyebrow"><i></i>Plan from anywhere</p>').replace('<nav aria-label="Nearby ideas">','<div class="vactions"><button class="textlink" data-tool="style">Style this wedding</button><button class="textlink" data-tool="share">Send a card to your partner</button></div><nav aria-label="Nearby ideas">');
 page(royal?'royal-palace-wedding/':'beach-wedding-goa/',title+' · Vows of India',s.chapters[1][1],img,campaign)
 }
 page(path,s.kind+' wedding in '+s.city+', '+region+' · Vows of India','Explore a symbolic '+s.kind.toLowerCase()+' wedding in '+s.city+', '+region+'. '+s.chapters[0][1],img,markup);
 if((slug==='goa'||slug==='kerala')&&s.key==='classic')write('weddings/'+slug+'/', '<!doctype html><title>'+region+' weddings</title><meta http-equiv="refresh" content="0;url=/'+path+'"><link rel="canonical" href="'+root+'/'+path+'">'+link(path,label))
}
import {writeJourneys} from './journeys.mjs';
writeJourneys(page,root);
comparePages(page,root);
fs.writeFileSync('dist/client/sitemap.xml','<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+urls.map(url=>'<url><loc>'+url+'</loc></url>').join('')+'</urlset>');
fs.writeFileSync('dist/client/robots.txt','User-agent: *\nDisallow: /api/\nSitemap: '+root+'/sitemap.xml\n');
fs.writeFileSync('dist/client/404.html','<!doctype html><html lang="en"><title>Page not found · Vows of India</title><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/style.css"><main class="section-pad"><h2>Let’s find your setting.</h2><p>This page isn’t available.</p><a href="/#atlas" class="button wine">Explore the atlas</a></main></html>');
if(new Set(urls).size!==91)throw Error(urls.length);console.log(urls.length+' canonical URLs')
