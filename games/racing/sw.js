// The cache name and request filter belong exclusively to this game.
const root = self.registration.scope;
const prefix='gabay-racing.'+root;
const cacheName=prefix+'v2';
const files=['./','index.html','game.css','assets/atlas.js','assets/parts.svg','assets/logo.svg',
  '../core/faces/avi.webp','../core/faces/koko.webp','assets/fuel.svg','assets/coin.svg',
  ...['game','audio','input','terrain','art','vehicle','world','loop','run'].map(n=>'src/'+n+'.js')];
const urls=new Set(files.map(f=>new URL(f,root).href));
self.addEventListener('install',e=>e.waitUntil(caches.open(cacheName).then(c=>c.addAll([...urls]))));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const k of await caches.keys())if(k.startsWith(prefix)&&k!==cacheName)await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
  const req=e.request;
  if(req.method!=='GET'||!urls.has(req.url))return;
  e.respondWith(fetch(req).catch(async()=> (await caches.open(cacheName)).match(req)));
});
