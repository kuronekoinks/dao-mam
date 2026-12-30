const prefix = 'island:' + self.registration.scope + '|'
const cacheName = prefix + revision
self.addEventListener('install', e => e.waitUntil((async()=>{
  const cache = await caches.open(cacheName)
  await cache.addAll(assets.map(f=>new Request(new URL(f,self.registration.scope),{cache:'reload'})))
  await self.skipWaiting()
})()))
self.addEventListener('activate', e=>e.waitUntil((async()=>{
  for (const k of await caches.keys()) if(k.startsWith(prefix)&&k!==cacheName) await caches.delete(k)
  await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
  const r=e.request
  if(r.method!=='GET'||!r.url.startsWith(self.registration.scope))return
  const key=r.mode==='navigate'?'./index.html':r
  e.respondWith(caches.open(cacheName).then(async c=>(await c.match(key))||fetch(r)))
})
