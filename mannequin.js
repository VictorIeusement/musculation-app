/* Mannequin 3D dessiné par le téléphone (WebGL), pour tourner autour du geste.
   Les poses viennent de `gestes/mannequin.bin`, le même modèle que les images
   WebP. Sans WebGL ou sans ce fichier, l'image reste en place : rien ici n'est
   nécessaire à la séance.

   Un seul canvas pour toute l'app, posé sur l'image de la figure affichée. Le
   maillage est posé une fois par position (neuf par geste), puis la carte
   graphique glisse d'une position à l'autre. */
window.Mannequin=(()=>{
"use strict";
/* Angle de départ de chaque geste : direction de la caméra en degrés (0 = de
   face pour quelqu'un debout, -90 = de son côté droit), hauteur de vue, puis la
   tranche de hauteur à cadrer quand tout le corps ne sert à rien. */
const VUES={
  "developpe-couche":[-148,20], "developpe-incline":[-142,14], "couche-halteres":[-138,20], "sol-halteres":[-55,24],
  "pompes-poignees":[-65,12], "pompes-banc":[-65,14], "dips-banc":[-98,14], "rowing-poitrine":[-115,16],
  "rowing-barre":[-125,14], "rowing-halteres":[-115,12], "rowing-unilateral":[-75,14], "pullover":[-72,14],
  "oiseau":[-145,14], "ecartement-elastique":[-145,14,.85], "tirage-visage":[-125,16], "developpe-militaire":[-42,8],
  "epaules-assis":[-140,10], "elevations-laterales":[-25,8], "elevations-un-bras":[-35,8], "curl-biceps":[-65,8,.8],
  "curl-marteau":[-65,8,.8], "extension-triceps":[-102,8,1], "triceps-allonge":[-75,12], "squat-goblet":[-65,10],
  "fente-bulgare":[-70,12], "fente-arriere":[-70,10], "souleve-roumain":[-122,10], "roumain-halteres":[-105,10],
  "hip-thrust":[-45,16], "pont-fessier":[-70,14], "mollets-debout":[-128,10,0,1.05], "mollets-mur":[-115,10],
  "mollets-une-jambe":[-115,10], "roue-abdominale":[-65,12], "dead-bug":[-105,16], "planche":[-72,10],
  "gainage-lateral":[-80,10], "etirement-A":[-140,8,1], "etirement-B":[-65,18], "etirement-C":[-80,12],
  "echauffement":[-30,8]};
const FOND=[.937,.949,.945], RAD=Math.PI/180, OUVERTURE=.33;
const TEINTES=["#B9C4BF","#22352E","#22352E","#A9B3AE","#14251F","#2C3E37","#8D9993","#D9A13B","#C3CCC8"];
const ROUGE="#D2352B", PALE="#E59A90";
let data=null, chargement=null, gl=null, toile=null, prog=null, progO=null, progF=null, tampons=null;
let geste="", nb=0, fig=null, boucle=0, dernier=0, temps=0, marche=true, cam=null, elan=0, sale=true, essaye=false;
const angles={};

const hexa=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255);
const mix=(a,b,t)=>a+(b-a)*t;
const croix=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>{const l=Math.hypot(a[0],a[1],a[2])||1;return [a[0]/l,a[1]/l,a[2]/l]};

/* ---------- lecture du fichier ---------- */
function lire(buf){
  const n=new DataView(buf).getUint32(0,true), j=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,4,n)));
  let o=4+n; const cale=()=>{o+=(4-o%4)%4};
  const pos=new Int16Array(buf,o,j.v*3); o+=j.v*6; cale();
  const os=new Uint8Array(buf,o,j.v*4); o+=j.v*4;
  const poids=new Uint8Array(buf,o,j.v*4); o+=j.v*4;
  const tri=new Uint16Array(buf,o,j.t*3); o+=j.t*6; cale();
  const poses=new Int16Array(buf,o);
  const P0=new Float32Array(j.v*3); for(let i=0;i<P0.length;i++) P0[i]=pos[i]/32767*j.ech;
  return {...j,P0,P:P0,N:normales(P0,tri),osv:os,poids,tri,poses};
}
function normales(P,tri){
  const N=new Float32Array(P.length);
  for(let t=0;t<tri.length;t+=3){
    const a=tri[t]*3,b=tri[t+1]*3,c=tri[t+2]*3;
    const u=[P[b]-P[a],P[b+1]-P[a+1],P[b+2]-P[a+2]], v=[P[c]-P[a],P[c+1]-P[a+1],P[c+2]-P[a+2]], k=croix(u,v);
    for(const s of [a,b,c]){N[s]+=k[0];N[s+1]+=k[1];N[s+2]+=k[2]}
  }
  for(let i=0;i<N.length;i+=3){const k=unit([N[i],N[i+1],N[i+2]]);N[i]=k[0];N[i+1]=k[1];N[i+2]=k[2]}
  return N;
}
/* Le corps suit l'évolution de l'utilisateur : `formes.bin` tient quatre corps (étapes
   0, 5, 10 et 15), en décalages par sommet, et on glisse de l'un à l'autre. Les
   articulations, les mains et les pieds ne bougent pas : gestes, prises et appuis
   restent exacts. Sans ce fichier, ou sans étape, c'est le corps d'origine. */
let formes=null, etape=-1, forme=-1;
function mouler(){
  if(!formes||forme===etape) return false;
  forme=etape;
  if(etape<0) data.P=data.P0;
  else {
    const L=data.P0.length, x=Math.min(3,etape/5), a=Math.min(2,Math.floor(x)), t=x-a, k=formes.pas, d=formes.d;
    data.P=data.P0.map((p,i)=>p+k*mix(d[a*L+i],d[(a+1)*L+i],t));
  }
  data.N=normales(data.P,data.tri);
  return true;
}
const chargerFormes=()=>fetch("gestes/formes.bin").then(r=>{if(!r.ok) throw 0;return r.arrayBuffer()})
  .then(b=>{const d=new Int8Array(b,8);if(d.length===data.v*12) formes={pas:new DataView(b).getFloat32(0,true)/127,d}}).catch(()=>{});
const charger=()=>chargement||(chargement=fetch("gestes/mannequin.bin").then(r=>{if(!r.ok) throw 0;return r.arrayBuffer()}).then(b=>{data=lire(b);return chargerFormes()}));

/* ---------- maillage posé ---------- */
/* Position `f` du geste : chaque sommet suit jusqu'à quatre os. */
function peau(ex,f,out){
  const {v,os:nos,P,N,osv,poids,tetes,poses}=data, M=new Float32Array(nos*12);
  for(let b=0;b<nos;b++){
    const o=((ex.d+f)*nos+b)*7, q=[0,1,2,3].map(i=>poses[o+i]/32767), l=Math.hypot(...q), [x,y,z,w]=q.map(c=>c/l), t=tetes[b];
    const m=[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w), 2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w), 2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)];
    for(let r=0;r<3;r++){
      M.set(m.slice(r*3,r*3+3),b*12+r*4);
      M[b*12+r*4+3]=poses[o+4+r]/8000-(m[r*3]*t[0]+m[r*3+1]*t[1]+m[r*3+2]*t[2]);
    }
  }
  for(let i=0;i<v;i++){
    const p=i*3, px=P[p],py=P[p+1],pz=P[p+2],nx=N[p],ny=N[p+1],nz=N[p+2]; let a=0,b=0,c=0,d=0,e=0,g=0;
    for(let k=0;k<4;k++){
      const w=poids[i*4+k]/255; if(!w) continue; const m=osv[i*4+k]*12;
      a+=w*(M[m]*px+M[m+1]*py+M[m+2]*pz+M[m+3]); b+=w*(M[m+4]*px+M[m+5]*py+M[m+6]*pz+M[m+7]); c+=w*(M[m+8]*px+M[m+9]*py+M[m+10]*pz+M[m+11]);
      d+=w*(M[m]*nx+M[m+1]*ny+M[m+2]*nz); e+=w*(M[m+4]*nx+M[m+5]*ny+M[m+6]*nz); g+=w*(M[m+8]*nx+M[m+9]*ny+M[m+10]*nz);
    }
    out.push(a,b,c,d,e,g);
  }
}
/* Accessoires : cylindres, boîtes à bords doux, élastique. Même découpage à
   chaque position, pour pouvoir glisser de l'une à l'autre. */
function repere(a,ref){const u=unit(croix(a,ref));return [u,croix(a,u)]}
function cylindre(c,a,r,l,ref,S,out,idx,n0){
  const [u,w]=repere(a,ref), b=Math.min(.005,r*.3,l*.3);
  const an=[[0,l/2,0,1],[r-b,l/2,0,1],[r,l/2-b,1,0],[r,b-l/2,1,0],[r-b,-l/2,0,-1],[0,-l/2,0,-1]];
  for(const [ra,h,nr,na] of an) for(let i=0;i<S;i++){
    const t=i/S*2*Math.PI, co=Math.cos(t), si=Math.sin(t);
    for(let k=0;k<3;k++) out.push(c[k]+a[k]*h+(u[k]*co+w[k]*si)*ra);
    for(let k=0;k<3;k++) out.push(a[k]*na+(u[k]*co+w[k]*si)*nr);
  }
  if(idx) for(let j=0;j<5;j++) for(let i=0;i<S;i++){const p=n0+j*S+i,q=n0+j*S+(i+1)%S;idx.push(p,p+S,q,q,p+S,q+S)}
  return 6*S;
}
function boite(c,e,d,out,idx,n0){
  const [ex,ey,ez]=e, r=Math.min(d[3],d[0]/2.01,d[1]/2.01,d[2]/2.01), h=[d[0]/2,d[1]/2,d[2]/2];
  const [cx,sx,cy,sy,cz,sz]=[Math.cos(ex),Math.sin(ex),Math.cos(ey),Math.sin(ey),Math.cos(ez),Math.sin(ez)];
  const R=[cz*cy,cz*sy*sx-sz*cx,cz*sy*cx+sz*sx, sz*cy,sz*sy*sx+cz*cx,sz*sy*cx-cz*sx, -sy,cy*sx,cy*cx];
  const pas=k=>[-h[k],-h[k]+r*.45,-h[k]+r,h[k]-r,h[k]-r*.45,h[k]], tour=p=>[0,1,2].map(i=>R[i*3]*p[0]+R[i*3+1]*p[1]+R[i*3+2]*p[2]);
  let n=0;
  for(let ax=0;ax<3;ax++) for(const s of [-1,1]){
    const u=(ax+1)%3, v=(ax+2)%3, U=pas(u), W=pas(v);
    for(let i=0;i<6;i++) for(let j=0;j<6;j++){
      const p=[0,0,0]; p[ax]=s*h[ax]; p[u]=U[i]; p[v]=W[j];
      const q=p.map((x,k)=>Math.max(r-h[k],Math.min(h[k]-r,x))), no=unit([0,1,2].map(k=>p[k]-q[k])), f=tour(q.map((x,k)=>x+no[k]*r));
      out.push(c[0]+f[0],c[1]+f[1],c[2]+f[2],...tour(no));
      if(idx&&i<5&&j<5){const a=n0+n+i*6+j; idx.push(a,a+1,a+6,a+6,a+1,a+7)}
    }
    n+=36;
  }
  return n;
}
function monterGeste(k){
  const ex=data.ex[k], cadres=[], idx=Array.from(data.tri), teintes=[], bouts=[]; let total=0;
  /* le mur vient en dernier : vu de derrière, il cacherait le geste, on l'enlève */
  const mur=a=>a[0]==="b"&&a[1]===8, ac=[...ex.a].sort((a,b)=>mur(a)-mur(b)), leMur=ac.find(mur); let sansMur=0;
  const refs=ac.map(([t,,p])=>t==="c"&&Math.abs(p[0][1][2])>.8?[1,0,0]:[0,0,1]);
  for(let f=0;f<ex.n;f++){
    const out=[]; peau(ex,f,out); let n=data.v; const I=f?null:idx;
    for(let i=0;i<data.v;i+=9) bouts.push([out[i*6],out[i*6+1],out[i*6+2]]);
    ac.forEach((a,q)=>{
      if(!f&&a===leMur) sansMur=idx.length;
      const [t,m,ps]=a, p=ps[Math.min(f,ps.length-1)], avant=n;
      if(t==="c") n+=cylindre(p[0],p[1],p[2][0],p[2][1],refs[q],p[2][0]>.03?40:16,out,I,n);
      else if(t==="b") n+=boite(p[0],p[1],p[2],out,I,n);
      else for(let i=0;i+5<p[0].length;i+=3){
        const x=p[0].slice(i,i+3), y=p[0].slice(i+3,i+6), d=y.map((c,j)=>c-x[j]), l=Math.hypot(...d), u=l?d.map(c=>c/l):[0,0,1];
        n+=cylindre(x.map((c,j)=>(c+y[j])/2),u,p[2][0],l+p[2][0],Math.abs(u[2])>.8?[1,0,0]:[0,0,1],8,out,I,n);
      }
      if(!mur(a)) for(let i=avant;i<n;i+=5) bouts.push([out[i*6],out[i*6+1],out[i*6+2]]);
      if(!f) teintes.push([n-avant,m]);
    });
    total=n; cadres.push(new Float32Array(out));
  }
  /* couleurs : le rouge suit les muscles, repérés sur le corps au repos */
  const C=new Uint8Array(total*4), [nv,ns]=data.parts, fort=hexa(ROUGE), pale=hexa(PALE);
  for(let i=0;i<data.v;i++){
    let c=hexa(TEINTES[i<nv?0:1]); const x=data.P0[i*3], y=data.P0[i*3+1], z=data.P0[i*3+2], ax=Math.abs(x);
    if(i<nv+ns) for(const [l,t] of [[ex.g,pale],[ex.f,fort]]) for(const m of l) for(const e of data.mus[m]){
      const d=Math.hypot((ax-e[0])/e[3],(y-e[1])/e[4],(z-e[2])/e[5]); let w=Math.max(0,Math.min(1,(1.12-d)/.24));
      w=w*w*(3-2*w); if(ex.un) w*=1-Math.max(0,Math.min(1,(x+.02)/.04));
      if(w) c=c.map((a,q)=>mix(a,t[q],w));
    }
    C.set([...c.map(a=>a*255),i<nv?30:12],i*4);
  }
  let n=data.v;
  for(const [k2,m] of teintes){const c=hexa(TEINTES[m]).map(a=>a*255), b=m===3?200:m===6?110:m===4?60:20; for(let i=0;i<k2;i++) C.set([...c,b],(n++)*4)}
  return {cadres,idx:new Uint16Array(idx),C,bouts,ex,mur:leMur&&{n:sansMur,x:leMur[2][0][0][0]}};
}

/* ---------- caméra ---------- */
/* La distance se règle sur ce qui dépasse le plus sous l'angle choisi : le geste
   entier tient toujours dans le cadre. */
function camera(b,k,az,hau,ratio){
  const v=VUES[k]||[], bas=v[2]||0, haut=v[3]||9, a=az*RAD, h=hau*RAD;
  const av=[-Math.cos(h)*Math.cos(a),-Math.cos(h)*Math.sin(a),-Math.sin(h)], dr=[-Math.sin(a),Math.cos(a),0], ht=croix(dr,av);
  const ty=OUVERTURE*.92, tx=ty*ratio, li=[9,-9,9,-9];
  /* plans tangents : on cherche l'œil qui les satisfait tous */
  const s=(p,d)=>p[0]*d[0]+p[1]*d[1]+p[2]*d[2]; let x0=9,x1=-9,y0=9,y1=-9;
  for(const p of b){ if(p[2]<bas-.02||p[2]>haut) continue;
    const X=s(p,dr),Y=s(p,ht),Z=s(p,av);
    x0=Math.min(x0,X+Z*tx);x1=Math.max(x1,X-Z*tx);y0=Math.min(y0,Y+Z*ty);y1=Math.max(y1,Y-Z*ty);
  }
  const X=(x0+x1)/2, Y=(y0+y1)/2, Z=Math.min((x0-x1)/2/tx,(y0-y1)/2/ty);
  const oeil=[0,1,2].map(i=>dr[i]*X+ht[i]*Y+av[i]*Z);
  return {oeil,av,dr,ht,ratio};
}
function matrice(c){
  const f=1/OUVERTURE, p=.05, l=30, A=(l+p)/(p-l), B=2*l*p/(p-l), s=(d)=>-(d[0]*c.oeil[0]+d[1]*c.oeil[1]+d[2]*c.oeil[2]);
  const X=[...c.dr,s(c.dr)].map(v=>v*f/c.ratio), Y=[...c.ht,s(c.ht)].map(v=>v*f), Z=[...c.av.map(v=>-v),-s(c.av)], o=[];
  for(let i=0;i<4;i++) o.push(X[i],Y[i],A*Z[i]+(i===3?B:0),-Z[i]);
  return new Float32Array(o);
}

/* ---------- carte graphique ---------- */
const VS=`attribute vec3 p,n,p2,n2;attribute vec4 c;uniform mat4 m;uniform float t;varying vec3 N,P;varying vec4 C;
void main(){P=mix(p,p2,t);N=mix(n,n2,t);C=c;gl_Position=m*vec4(P,1.);}`;
const FS=`precision mediump float;varying vec3 N,P;varying vec4 C;uniform vec3 oeil,dr,ht;
void main(){vec3 v=normalize(oeil-P),n=normalize(N);if(dot(n,v)<0.)n=-n;
vec3 k=normalize(v*.75+ht*.8-dr*.55),r=normalize(dr*.9+ht*.35-v*.35);vec3 a=C.rgb*C.rgb;
float cle=max(0.,dot(n,k)),bord=max(0.,dot(n,r)),ciel=.5+.5*n.z,sol=smoothstep(-.05,.55,P.z);
vec3 l=a*(.34+.36*ciel*mix(.6,1.,sol)+.78*cle+.22*bord);
float b=C.a;vec3 h=normalize(k+v);l+=b*.55*pow(max(0.,dot(n,h)),18.+b*50.)+b*.16*pow(1.-max(0.,dot(n,v)),3.);
gl_FragColor=vec4(sqrt(l),1.);}`;
/* Ombre : la silhouette vue du dessus, tracée dans une petite image, floutée puis
   posée au sol. Plus c'est près du sol, plus c'est marqué. */
const VO=`attribute vec3 p,p2;uniform float t;uniform vec4 z;varying float h;void main(){vec3 q=mix(p,p2,t);h=q.z;gl_Position=vec4((q.xy+vec2(.10,.12)*q.z-z.xy)/z.zw,0.,1.);}`;
const FO=`precision mediump float;varying float h;void main(){gl_FragColor=vec4(0.,0.,0.,mix(.62,.16,clamp(h/.9,0.,1.)));}`;
const VQ=`attribute vec2 q;uniform mat4 m;uniform vec4 z;varying vec2 u;void main(){u=q*.5+.5;gl_Position=m*vec4(q*z.zw+z.xy,0.,1.);}`;
const FQ=`precision mediump float;varying vec2 u;uniform sampler2D s;uniform vec2 d;uniform float fin;
void main(){float a=0.;for(int i=-6;i<=6;i++){float x=float(i);a+=texture2D(s,u+d*x).a*exp(-x*x/14.);}a/=6.55;gl_FragColor=vec4(vec3(.09,.15,.13)*a*fin,a*fin);}`;
function programme(v,f,noms){
  const p=gl.createProgram();
  [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]].forEach(([t,s])=>{const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);gl.attachShader(p,o)});
  noms.forEach((n,i)=>gl.bindAttribLocation(p,i,n)); gl.linkProgram(p);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS)) throw new Error("ombrage "+gl.getProgramInfoLog(p));
  return {p,u:n=>gl.getUniformLocation(p,n)};
}
const OMBRE=192;
function ouvrir(){
  toile=document.createElement("canvas"); toile.className="toile"; toile.setAttribute("aria-hidden","true");
  gl=toile.getContext("webgl",{antialias:true,alpha:false,powerPreference:"low-power"});
  if(!gl){toile=null;return false}
  toile.addEventListener("webglcontextlost",()=>{fermer();gl=toile=null;geste=""},{once:true});
  prog=programme(VS,FS,["p","n","p2","n2","c"]); progO=programme(VO,FO,["p","n","p2"]); progF=programme(VQ,FQ,["q"]);
  const cible=()=>{const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,OMBRE,OMBRE,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]].forEach(([a,b])=>gl.texParameteri(gl.TEXTURE_2D,a,b));
    const f=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);return {t,f}};
  const quad=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,quad);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
  tampons={a:cible(),b:cible(),quad,f:[],i:gl.createBuffer(),c:gl.createBuffer()};
  return true;
}
function envoyer(g){
  tampons.f.forEach(b=>gl.deleteBuffer(b));
  tampons.f=g.cadres.map(c=>{const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,c,gl.STATIC_DRAW);return b});
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,tampons.i);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,g.idx,gl.STATIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER,tampons.c);gl.bufferData(gl.ARRAY_BUFFER,g.C,gl.STATIC_DRAW);
  nb=g.idx.length; cam={bouts:g.bouts,n:g.ex.n,mur:g.mur};
  let a=9,b=-9,c=9,d=-9; g.bouts.forEach(p=>{a=Math.min(a,p[0]);b=Math.max(b,p[0]);c=Math.min(c,p[1]);d=Math.max(d,p[1])});
  const r=Math.max(b-a,d-c)/2+.45; cam.z=[(a+b)/2+.05,(c+d)/2+.06,r,r];
}
/* Où en est le geste : un temps d'arrêt à chaque bout, la descente et la montée
   aux mêmes durées que les images. Les cercles de bras, eux, tournent. */
function instant(ms){
  const n=cam.n; if(n<2) return [0,0,0];
  if(n===10){const x=ms/170%10, i=Math.floor(x);return [i,(i+1)%10,x-i]}
  const T=[600,880,600,1200], s=T[0]+T[1]+T[2]+T[3]; let x=ms%s, q;
  if((x-=T[0])<0) q=0; else if(x<T[1]) q=x/T[1]*8; else if((x-=T[1]+T[2])<0) q=8; else q=8-x/T[3]*8;
  const i=Math.min(7,Math.floor(q)); return [i,i+1,q-i];
}
function lier(i,j,couleur){
  const at=(k,b,n,o)=>{gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.enableVertexAttribArray(k);gl.vertexAttribPointer(k,n,gl.FLOAT,false,24,o)};
  at(0,tampons.f[i],3,0);at(1,tampons.f[i],3,12);at(2,tampons.f[j],3,0);
  if(couleur){at(3,tampons.f[j],3,12);gl.bindBuffer(gl.ARRAY_BUFFER,tampons.c);gl.enableVertexAttribArray(4);gl.vertexAttribPointer(4,4,gl.UNSIGNED_BYTE,true,0,0)}
  else {gl.disableVertexAttribArray(3);gl.disableVertexAttribArray(4)}
}
function dessiner(){
  const r=toile.getBoundingClientRect(), d=Math.min(2,window.devicePixelRatio||1), l=Math.round(r.width*d), h=Math.round(r.height*d);
  if(!l||!h) return;
  if(toile.width!==l||toile.height!==h){toile.width=l;toile.height=h}
  const [i,j,t]=instant(temps), a=angles[geste], c=camera(cam.bouts,geste,a[0],a[1],l/h), m=matrice(c);
  /* ombre */
  gl.disable(gl.DEPTH_TEST);gl.viewport(0,0,OMBRE,OMBRE);gl.clearColor(0,0,0,0);
  gl.bindFramebuffer(gl.FRAMEBUFFER,tampons.a.f);gl.clear(gl.COLOR_BUFFER_BIT);gl.useProgram(progO.p);lier(i,j,false);
  gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  gl.uniform1f(progO.u("t"),t);gl.uniform4fv(progO.u("z"),cam.z);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,tampons.i);gl.drawElements(gl.TRIANGLES,cam.mur?cam.mur.n:nb,gl.UNSIGNED_SHORT,0);
  gl.disable(gl.BLEND);gl.useProgram(progF.p);
  gl.disableVertexAttribArray(1);gl.disableVertexAttribArray(2);gl.bindBuffer(gl.ARRAY_BUFFER,tampons.quad);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
  const plat=new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]), passe=(src,dst,dx,dy,mt,z,fin)=>{
    gl.bindFramebuffer(gl.FRAMEBUFFER,dst);gl.bindTexture(gl.TEXTURE_2D,src);gl.uniformMatrix4fv(progF.u("m"),false,mt);gl.uniform4fv(progF.u("z"),z);
    gl.uniform2f(progF.u("d"),dx/OMBRE,dy/OMBRE);gl.uniform1f(progF.u("fin"),fin);gl.drawArrays(gl.TRIANGLE_STRIP,0,4)};
  passe(tampons.a.t,tampons.b.f,1.1,0,plat,[0,0,1,1],1);passe(tampons.b.t,tampons.a.f,0,1.1,plat,[0,0,1,1],1);
  /* scène */
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,l,h);gl.clearColor(...FOND,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  if(c.oeil[2]>0){gl.enable(gl.BLEND);passe(tampons.a.t,null,.6,0,m,cam.z,.5);gl.disable(gl.BLEND)}
  gl.enable(gl.DEPTH_TEST);gl.useProgram(prog.p);lier(i,j,true);
  gl.uniformMatrix4fv(prog.u("m"),false,m);gl.uniform1f(prog.u("t"),t);gl.uniform3fv(prog.u("oeil"),c.oeil);gl.uniform3fv(prog.u("dr"),c.dr);gl.uniform3fv(prog.u("ht"),c.ht);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,tampons.i);gl.drawElements(gl.TRIANGLES,cam.mur&&c.oeil[0]>cam.mur.x?cam.mur.n:nb,gl.UNSIGNED_SHORT,0);
}

/* ---------- vie de la figure ---------- */
function tourner(dx,dy){const a=angles[geste];if(!a) return;a[0]-=dx;a[1]=Math.max(2,Math.min(75,a[1]+dy));sale=true}
function image(ms){
  if(!fig||!gl||!toile.isConnected){boucle=0;return}
  boucle=requestAnimationFrame(image);
  if(ms-dernier<30) return;                       // trente images par seconde suffisent
  const dt=Math.min(100,ms-dernier); dernier=ms;
  if(document.hidden||fig.closest("[inert]")) return;
  const r=fig.getBoundingClientRect(); if(r.bottom<0||r.top>innerHeight) return;
  if(marche&&cam.n>1){temps+=dt;sale=true}
  if(Math.abs(elan)>.05&&!prise){tourner(elan,0);elan*=.88}
  if(sale){sale=false;dessiner()}
}
function fermer(){fig=null;if(boucle)cancelAnimationFrame(boucle);boucle=0;if(toile)toile.remove()}
function poser(f){
  const k=f.dataset.geste; if(!data||!data.ex[k]) return;
  try{
    if(!gl&&(essaye||!ouvrir())){essaye=true;return}
    etape=f.dataset.corps?+f.dataset.corps:-1;
    if(mouler()||geste!==k){geste=k;envoyer(monterGeste(k));temps=0;elan=0}
    if(!angles[k]) angles[k]=(VUES[k]||[-55,16]).slice(0,2);
    if(fig!==f) f.appendChild(toile);
    fig=f; marche=f.getAttribute("aria-pressed")!=="false"; if(!marche&&!temps) temps=600+440;
    sale=true; dessiner(); f.classList.add("vivante"); if(!boucle) boucle=requestAnimationFrame(image);
  }catch(e){essaye=true;fermer();gl=null}
}
/* L'app redessine ses écrans d'un bloc : on suit la dernière figure affichée. */
function chercher(){
  const l=[...document.querySelectorAll(".fig[data-geste]")].filter(f=>f.offsetWidth), f=l[l.length-1];
  if(!f){if(fig) fermer();return}
  if(f===fig&&f.dataset.geste===geste) return;
  if(!data){charger().then(chercher,()=>{});return}
  if(!fig||fig.dataset.geste!==f.dataset.geste) delete angles[f.dataset.geste];
  poser(f);
}
/* Doigt : à l'horizontale il tourne autour, à la verticale la page défile. */
let prise=null, glisse=false;
addEventListener("pointerdown",e=>{const f=e.target.closest&&e.target.closest(".fig.vivante");glisse=false;if(f&&f===fig&&e.isPrimary) prise={x:e.clientX,y:e.clientY,id:e.pointerId},elan=0});
addEventListener("pointermove",e=>{
  if(!prise||e.pointerId!==prise.id) return;
  const dx=e.clientX-prise.x, dy=e.clientY-prise.y;
  if(!glisse){if(Math.abs(dx)<7||Math.abs(dx)<Math.abs(dy)) return;glisse=true;fig.dispatchEvent(new CustomEvent("tourne",{bubbles:true}));try{fig.setPointerCapture(e.pointerId)}catch(_){}}
  prise.x=e.clientX;prise.y=e.clientY;elan=dx*.5;tourner(dx*.5,dy*.3);
});
const lacher=()=>{prise=null}; addEventListener("pointerup",lacher); addEventListener("pointercancel",lacher);
/* un glissé n'est pas un toucher : il ne met pas le geste en pause */
addEventListener("click",e=>{if(glisse&&e.target.closest(".fig")){e.stopPropagation();e.preventDefault()}glisse=false},true);
if("MutationObserver" in window) addEventListener("DOMContentLoaded",()=>{new MutationObserver(chercher).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:["class","hidden","inert"]});chercher()});
addEventListener("resize",()=>{sale=true});
return {tourner:()=>{elan=0;tourner(45,0)},pause:p=>{marche=!p;sale=true},
  /* pour les outils de contrôle : poser une vue précise */
  regler:(az,h,ms)=>{angles[geste]=[az,h];marche=false;temps=ms;dessiner()},camera:(k,az,h,r)=>camera(monterGeste(k).bouts,k,az,h,r),charger,poser,etat:()=>({corps:forme,geste,temps,angle:[...(angles[geste]||[])],marche}),get geste(){return geste}};
})();
