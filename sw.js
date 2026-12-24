// Lets the app open without internet. The newest files are used when there is a connection, the saved ones when there is not.
const BOX="wisdom-atlas-1";
self.addEventListener("install",e=>e.waitUntil((async()=>{
 const c=await caches.open(BOX),base=self.registration.scope,page=await fetch(base,{cache:"no-cache"});if(!page.ok)throw new Error("No page");const html=await page.clone().text();await c.put(base,page);
 const l=[...html.matchAll(/(?:src|href)="((?:js|css)\/[^"]+)"/g)].map(m=>m[1]);await c.addAll([...l,"js/bangla.js","manifest.json","docs/icon-192.png","fonts/geist-latin.woff2","fonts/anek-bangla.woff2"].map(u=>new Request(new URL(u,base),{cache:"no-cache"})));await self.skipWaiting();
})()));
self.addEventListener("activate",e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith("wisdom-atlas-")&&k!==BOX)await caches.delete(k);await self.clients.claim()})()));
const late=ms=>new Promise((_,no)=>setTimeout(()=>no(new Error("slow")),ms));
self.addEventListener("fetch",e=>{
 const r=e.request,u=new URL(r.url);if(r.method!=="GET"||u.origin!==location.origin||!r.url.startsWith(self.registration.scope)||r.headers.has("range"))return;
 e.respondWith((async()=>{const c=await caches.open(BOX),key=r.mode==="navigate"?self.registration.scope:r,old=()=>c.match(key,{ignoreSearch:true}),net=fetch(r).then(x=>{if(x.ok&&x.status===200)c.put(key,x.clone());return x});net.catch(()=>{});
  try{return await(await old()?Promise.race([net,late(4000)]):net)}catch(x){return await old()||net}})());
});
