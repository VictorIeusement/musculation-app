/* Incrémenter à chaque version qui change une image, la police ou une icône :
   ces fichiers-là sont servis depuis le cache sans repasser par le réseau. */
const CACHE="seances-v22";
const FILES=["./","./index.html","./mannequin.js","./manifest.webmanifest","./icone-192.png","./icone-512.png","./polices/figtree.woff2"];
const ANIMES=["echauffement","developpe-couche","developpe-incline","pompes-poignees","elevations-laterales","dips-banc","rowing-poitrine","oiseau","squat-goblet","pompes-banc",
  "extension-triceps","roue-abdominale","rowing-barre","rowing-unilateral","pullover","tirage-visage","curl-biceps",
  "souleve-roumain","fente-bulgare","hip-thrust","developpe-militaire","mollets-debout","mollets-mur",
  "couche-halteres","sol-halteres","epaules-assis","rowing-halteres","fente-arriere","roumain-halteres","pont-fessier",
  "curl-marteau","triceps-allonge","mollets-une-jambe","ecartement-elastique","dead-bug","elevations-un-bras"];
const FIXES=["planche","gainage-lateral","etirement-A","etirement-B","etirement-C"];
const EVOLUTION=Array.from({length:16},(_,k)=>[`./gestes/evolution-${k}-face.webp`,`./gestes/evolution-${k}-dos.webp`]).flat();
const GESTES=[...EVOLUTION,"./gestes/mannequin.bin","./gestes/formes.bin","./gestes/charge.webp",...ANIMES.map(g=>`./gestes/${g}.webp`),...ANIMES.concat(FIXES).map(g=>`./gestes/${g}-fixe.webp`)];
self.addEventListener("install",e=>{
  /* `reload` : sans lui, le cache du navigateur pourrait rendre l'ancienne
     version d'une image sous le nouveau nom de cache. Une image qui manque
     n'empêche pas l'app de s'installer, elle se chargera à l'usage. */
  const neuf=u=>new Request(u,{cache:"reload"});
  e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(neuf))
    .then(()=>Promise.all(GESTES.map(u=>c.add(neuf(u)).catch(()=>{}))))).then(()=>self.skipWaiting()));
});
self.addEventListener("activate",e=>{
  e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n!==CACHE).map(n=>caches.delete(n)))).then(()=>self.clients.claim()));
});
self.addEventListener("fetch",e=>{
  if(e.request.method!=="GET") return;
  /* Seuls les fichiers de l'app se gardent. Le serveur de sauvegarde ne passe
     pas par ici : une vieille réponse rejouée hors ligne ferait fusionner avec
     un état périmé, puis écraser le bon. */
  const u=new URL(e.request.url);
  if(u.origin!==self.location.origin) return;
  const reseau=()=>fetch(e.request).then(r=>{
    if(r.ok){                    // jamais une page d'erreur
      const copy=r.clone();
      caches.open(CACHE).then(c=>c.put(e.request,copy)).catch(()=>{});
    }
    return r;
  });
  /* Images et police : le cache d'abord, elles ne changent qu'avec CACHE. */
  if(/\/(gestes|polices)\//.test(u.pathname))
    return e.respondWith(caches.match(e.request).then(r=>r||reseau()));
  e.respondWith(reseau().catch(()=>caches.match(e.request).then(r=>r||(e.request.mode==="navigate"?caches.match("./index.html"):Response.error()))));
});
