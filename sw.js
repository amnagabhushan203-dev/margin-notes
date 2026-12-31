const C='margin-v2',CDN='https://cdnjs.cloudflare.com/ajax/libs/';
const FILES=['./','index.html','app.js','extra.js','theme.css','manifest.json','icon-192.png','icon-512.png',CDN+'pdf.js/3.11.174/pdf.min.js',CDN+'pdf.js/3.11.174/pdf.worker.min.js',CDN+'pdf-lib/1.17.1/pdf-lib.min.js'];
self.oninstall=e=>e.waitUntil(caches.open(C).then(c=>c.addAll(FILES)).then(()=>skipWaiting()));
self.onactivate=e=>e.waitUntil(clients.claim());
self.onfetch=e=>{
 const r=e.request;if(r.method!=='GET')return;
 const net=()=>fetch(r).then(res=>{if(res.ok){const copy=res.clone();caches.open(C).then(c=>c.put(r,copy))}return res});
 e.respondWith(r.url.startsWith(CDN)?caches.match(r).then(m=>m||net()):net().catch(()=>caches.match(r)));
};
