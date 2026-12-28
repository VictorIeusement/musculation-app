const CACHE="seances-v17";
const FILES=["./","./index.html","./manifest.webmanifest","./icone-192.png","./icone-512.png"];
self.addEventListener("install",e=>{
  e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()));
});
self.addEventListener("activate",e=>{
  e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n!==CACHE).map(n=>caches.delete(n)))).then(()=>self.clients.claim()));
});
self.addEventListener("fetch",e=>{
  if(e.request.method!=="GET") return;
  /* Seuls les fichiers de l'app se gardent. Le serveur de sauvegarde ne passe
     pas par ici : une vieille réponse rejouée hors ligne ferait fusionner avec
     un état périmé, puis écraser le bon. */
  if(new URL(e.request.url).origin!==self.location.origin) return;
  e.respondWith(
    fetch(e.request).then(r=>{
      if(r.ok){                    // jamais une page d'erreur
        const copy=r.clone();
        caches.open(CACHE).then(c=>c.put(e.request,copy)).catch(()=>{});
      }
      return r;
    }).catch(()=>caches.match(e.request).then(r=>r||caches.match("./index.html")))
  );
});