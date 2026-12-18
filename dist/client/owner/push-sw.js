// No customer PII: the push request intentionally carries no payload.
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('push',event=>{
 let title='Vows of India — New Wedding Enquiry';
 let body='A new enquiry has been received. Tap to view it in your Owner Dashboard.';
 if(event.data){try{const d=event.data.json();if(d&&typeof d.title==='string')title=d.title;if(d&&typeof d.body==='string')body=d.body}catch{}}
 event.waitUntil(self.registration.showNotification(title,{body,tag:'vows-enquiry-'+Date.now(),data:{url:'/owner/'}}));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 const target=(event.notification.data&&typeof event.notification.data.url==='string'&&event.notification.data.url.startsWith('/owner'))?event.notification.data.url:'/owner/';
 event.waitUntil((async()=>{
  const list=await clients.matchAll({type:'window',includeUncontrolled:true});
  for(const client of list){
   if(new URL(client.url).pathname.startsWith('/owner')&&'focus' in client){
    try{const nav=await client.navigate(target);if(nav)return nav.focus()}catch{}
    return client.focus();
   }
  }
  return clients.openWindow(target);
 })());
});
