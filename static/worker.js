'use strict';

// Only public offline resources are persisted. Signed-in responses always use the network.
const version='relay-field-v1';
const shell=['/offline.html','/relay-icon.svg'];
self.addEventListener('install',event=>event.waitUntil(caches.open(version).then(cache=>cache.addAll(shell)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const name of await caches.keys())if(name.startsWith('relay-field-')&&name!==version)await caches.delete(name);
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const req=event.request,url=new URL(req.url);
  if(url.origin!==self.location.origin||req.method!=='GET')return;
  if(req.mode==='navigate'&&/^\/(b\d+\/)?$/.test(url.pathname)){
    event.respondWith(fetch(req).catch(()=>caches.match('/offline.html')));
  }
});
self.addEventListener('notificationclick',event=>{
  event.notification.close();
  const path=event.notification.data?.path||'/';
  event.waitUntil(self.clients.openWindow(path+'#inbox'));
});
