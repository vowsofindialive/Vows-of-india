// No customer PII: the push request intentionally carries no payload.
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('push',event=>{
 event.waitUntil(self.registration.showNotification('Vows of India — New Wedding Enquiry',{body:'A new enquiry has been received. Tap to view it in your Owner Dashboard.',tag:'vows-new-enquiry',renotify:true,data:{url:'/owner/'}}));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 event.waitUntil((async()=>{
  const list=await clients.matchAll({type:'window',includeUncontrolled:true});
  for(const client of list){
   if(new URL(client.url).pathname.startsWith('/owner')&&'focus' in client){
    try{const nav=await client.navigate('/owner/');if(nav)return nav.focus()}catch{}
    return client.focus();
   }
  }
  return clients.openWindow('/owner/');
 })());
});
