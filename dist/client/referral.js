// Only coarse public source categories, never the referring URL or search terms.
const channels=new Map([
 ['google.com','google'],['google.co.uk','google'],['google.it','google'],['google.co.in','google'],['bing.com','bing'],['duckduckgo.com','duckduckgo'],['yandex.ru','yandex'],['yandex.com','yandex'],
 ['weddingsabroadguide.com','weddings_abroad_guide'],['destinationweddingdirectory.co','destination_wedding_directory'],
 ['pinterest.com','pinterest'],['instagram.com','instagram'],['facebook.com','facebook'],['reddit.com','reddit']
]);
export function referral(value,origin){
 try{
  const u=new URL(value);
  if(u.origin===origin||!['http:','https:'].includes(u.protocol))return '';
  for(const [host,label] of channels)if(u.hostname===host||u.hostname.endsWith('.'+host))return label;
 }catch{}
 return '';
}
