/* 놀러왕 · JOY UIWANG v0.8.1 — Three.js mini-world, made for portrait phones.
   Tourism-inspired miniature, NOT an exact 3D survey or route navigation map.
   All meshes, sounds and UI graphics are generated in this project (no external models,
   images or audio files). Three.js (MIT) is bundled locally in ../vendor/. */
import * as THREE from '../vendor/three.module.min.js';
import {makeCharacter,SEASONS,seasonForDate,CAP_TOP} from './character.js';
import {LAKE,LOOP,MARKS} from './baegun-geo.js';
// ---------- Language: Korean / English ----------
// ?lang=en|ko in the address wins (handy for a QR code for visitors), then the saved choice, then the browser language.
const LANG_KEY='joy-uiwang-lang-v1';
const LANG=(()=>{try{const q=new URLSearchParams(location.search).get('lang');if(q==='en'||q==='ko')return q;const sv=localStorage.getItem(LANG_KEY);if(sv==='en'||sv==='ko')return sv;}catch(e){}return /^ko/i.test(navigator.language||'ko')?'ko':'en';})();
const EN=LANG==='en';const L=(ko,en)=>EN?en:ko;
function setLang(l){try{localStorage.setItem(LANG_KEY,l);const u=new URL(location.href);u.searchParams.set('lang',l);location.replace(u.toString());}catch(e){location.reload();}}
document.documentElement.lang=LANG;
const DESKTOP=matchMedia('(hover: hover) and (pointer: fine)').matches;

function main(){
const $=id=>document.getElementById(id);
const canvas=$('world'), cover=$('startCover'), hint=$('hint');
{const q=(sel,ko,en,attr)=>{const el=document.querySelector(sel);if(!el)return;if(attr)el.setAttribute(attr,L(ko,en));else el.innerHTML=L(ko,en);};
  if(EN){document.title='JOY UIWANG — A 3D walk around Baegun Lake';
  q('#world','','A 3D miniature walk around Baegun Lake','aria-label');q('#placeBtn','','Settings and seasonal outfits (about this app)','aria-label');q('.place-name strong','','Baegun Lake');
  q('#handBtn','','Look around: nearby stories and things to do','aria-label');q('#handBtn','','Look around','title');q('#chatBtn','','Open the guide','aria-label');q('#chatBtn','','Guide','title');
  q('#handBtn .top-label','','Nearby');q('#chatBtn .top-label','','Guide');q('.progress-rail','','Walk progress · tap for the lake map','aria-label');q('.map-chip','','Map');q('#progressText','','Take your time');
  q('.start-cover .eyebrow','','<span class="tiny-sun" aria-hidden="true"></span> A small trip to walk Uiwang first');q('.cover-copy h1','','Come play in Uiwang!<br><em>First walk · Baegun Lake</em>');
  q('.cover-copy p','','Walk it here first, then come for real.<br>Small discoveries are waiting by the lake.');q('#startBtn','','Walk to Baegun Lake <span aria-hidden="true">↗</span>');
  q('.start-footnote','','A personal prototype · a miniature inspired by a real place');q('.gesture-hint div:last-child','','<strong>Press and push to walk</strong><span>Move any direction · let go to stop</span>');
  q('#pcPanel','','Postcard options','aria-label');q('#closeSheet','','Close','aria-label');q('#error h2','','Could not start the 3D view');q('#error p','','Please try the latest Safari or Chrome, or check that WebGL is turned on.');q('#errorRetry','','Try again');}
  if(DESKTOP)q('.gesture-hint div:last-child',`<strong>방향키(WASD)나 마우스로 끌어서 걸어요</strong><span>마우스 휠로 확대·축소 · 손을 떼면 정지</span>`,`<strong>Walk with arrow keys (WASD) or drag</strong><span>Mouse wheel to zoom · let go to stop</span>`);}
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
const CONFIG={walkSpeed:4.1,walkAcceleration:10.5,stopDamping:13.5,turnSmoothing:12,tapThreshold:12,dragMax:90,cameraYawReturn:2.1,
  cameraFollow:3.4,baseDistance:12.6,baseHeight:8.3,fieldOfView:57};
let started=false, sheetOpen=false, audio=null, running=true;
let lastTime=performance.now(), elapsed=0, width=1, height=1;

// ---------- Sound preferences (three channels) ----------
// ambient = synthesized wind + occasional synthesized bird call (not a field recording)
// music   = gentle synthesized background melody (off by default)
// sfx     = footsteps, ripple and tap sounds
const SOUND_KEY='joy-uiwang-sound-v1';
let sound={ambient:true,music:false,sfx:true,ambientVol:70,musicVol:60};
try{const saved=JSON.parse(localStorage.getItem(SOUND_KEY)||'null');if(saved)for(const k of Object.keys(sound)){if(typeof sound[k]==='boolean'&&typeof saved[k]==='boolean')sound[k]=saved[k];if(typeof sound[k]==='number'&&Number.isFinite(saved[k]))sound[k]=Math.min(100,Math.max(0,Math.round(saved[k])));}}catch(e){}
function saveSound(){try{localStorage.setItem(SOUND_KEY,JSON.stringify(sound))}catch(e){}}
const anySound=()=>sound.ambient||sound.music||sound.sfx;
// Volume sliders use a squared curve so the middle of the slider feels like the middle loudness.
// ambient base is higher than music: at defaults (70 / 60) ambient ≈ 1.47, music ≈ 0.50.
const BUS_BASE={ambient:3,music:1.4,sfx:1};
const busLevel=k=>!sound[k]?0:k==='sfx'?BUS_BASE.sfx:BUS_BASE[k]*Math.pow(sound[k+'Vol']/100,2);

// ---------- Renderer ----------
let renderer;
try{renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance'});}
catch(e){console.error(e);$('error').hidden=false;cover.style.display='none';$('errorRetry').onclick=()=>location.reload();return;}
renderer.setClearColor(0x000000,0);
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=THREE.PCFSoftShadowMap;
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();running=false;$('error').hidden=false;$('errorRetry').onclick=()=>location.reload();},false);

const scene=new THREE.Scene();
scene.fog=new THREE.Fog(0xd8e8dc,70,300);
const camera=new THREE.PerspectiveCamera(CONFIG.fieldOfView,1,.1,800);

// Soft, sunny daylight: sky/ground hemisphere + warm sun with a small soft shadow around the walker.
scene.add(new THREE.HemisphereLight(0xe8f4ff,0xb9c9a2,1.55));
const sun=new THREE.DirectionalLight(0xfff1dc,1.9);
sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);
Object.assign(sun.shadow.camera,{left:-9,right:9,top:9,bottom:-9,near:1,far:60});
sun.shadow.bias=-.0006;sun.shadow.normalBias=.03;sun.shadow.radius=4;
scene.add(sun,sun.target);

const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,d,t)=>mix(a,b,1-Math.exp(-d*t));
const len2=(x,z)=>Math.hypot(x,z);
let seed=13021953;function rnd(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
function random(a,b){return mix(a,b,rnd())}
const mat=(color,o={})=>new THREE.MeshStandardMaterial({color,roughness:.86,metalness:0,...o});
const flat=color=>new THREE.MeshBasicMaterial({color});

// ---------- Route: one full loop around Baegun Lake, following the real lake outline ----------
// Shape from OpenStreetMap (© OpenStreetMap contributors, ODbL), scaled to ~2.6 m per unit and smoothed.
// The order of places (dam → north deck → viewing shelter → east cafes → south → west) follows the real map;
// scenery, buildings and trees are a miniature interpretation, not a copy. Not checked against a road view.
const ROADVIEW_VERIFIED=false;
const GEO_SOURCE='OpenStreetMap';
const path=[];let totalPath=0;path.push({x:LOOP[0][0],z:LOOP[0][1],d:0});
for(let i=1;i<=LOOP.length;i++){const A=LOOP[i-1],B=LOOP[i%LOOP.length],L=len2(B[0]-A[0],B[1]-A[1]);totalPath+=L;path.push({x:B[0],z:B[1],d:totalPath});}
function samplePath(d){d=clamp(d,0,totalPath);let lo=1,hi=path.length-1;while(lo<hi){const m=(lo+hi)>>1;if(path[m].d<d)lo=m+1;else hi=m;}const i=Math.max(1,lo),a=path[i-1],b=path[i],t=(d-a.d)/((b.d-a.d)||1);let dx=b.x-a.x,dz=b.z-a.z,l=len2(dx,dz)||1;return {x:mix(a.x,b.x,t),z:mix(a.z,b.z,t),dx:dx/l,dz:dz/l};}
// nearest point on the loop; lo/hi (path distance) narrow the search so progress never jumps across the loop
function distanceToPath(x,z,lo=0,hi=totalPath){let best=Infinity,at=0;for(let i=1;i<path.length;i++){const a=path[i-1],b=path[i];if(b.d<lo||a.d>hi)continue;const dx=b.x-a.x,dz=b.z-a.z,L2=dx*dx+dz*dz||1,t=clamp(((x-a.x)*dx+(z-a.z)*dz)/L2,0,1);let dist=Math.hypot(x-(a.x+dx*t),z-(a.z+dz*t));if(dist<best){best=dist;at=mix(a.d,b.d,t)}}return {distance:best,at};}
const lake=LAKE;
function insideLake(x,z){let inside=false;for(let i=0,j=lake.length-1;i<lake.length;j=i++){let A=lake[i],B=lake[j];if(((A[1]>z)!==(B[1]>z))&&(x<(B[0]-A[0])*(z-A[1])/(B[1]-A[1])+A[0]))inside=!inside;}return inside;}
// outward (away from the water) side of the path at distance d: returns a point `off` units out
function outward(d,off){const p=samplePath(d);let nx=-p.dz,nz=p.dx;if(insideLake(p.x+nx*9,p.z+nz*9)){nx=-nx;nz=-nz;}return {x:p.x+nx*off,z:p.z+nz*off,nx,nz,p};}
function offsetLake(dist){const n=lake.length,out=[];for(let i=0;i<n;i++){const a=lake[(i-1+n)%n],b=lake[(i+1)%n];let tx=b[0]-a[0],tz=b[1]-a[1],l=Math.hypot(tx,tz)||1,nx=tz/l,nz=-tx/l;const p=lake[i];if(insideLake(p[0]+nx*2,p[1]+nz*2)){nx=-nx;nz=-nz;}out.push([p[0]+nx*dist,p[1]+nz*dist]);}return out;}
const LAKE_C=[lake.reduce((s,p)=>s+p[0],0)/lake.length,lake.reduce((s,p)=>s+p[1],0)/lake.length];

// Where each story sits along the loop (path distance), matched to the real place's position on the map.
const PLACE_D={intro:8,deck:94,view:176,cafe:270,water:488,park:604,south:737,west:934,finish:totalPath-6};

// Instanced scenery is split into ~80-unit cells so the GPU skips cells outside the camera view (phones).
const CELL=120;
function addChunked(geo,material,entries,shadow=false){const cells=new Map();for(const e of entries){const k=Math.floor(e.x/CELL)+','+Math.floor(e.z/CELL);if(!cells.has(k))cells.set(k,[]);cells.get(k).push(e);}
  for(const list of cells.values()){const m=new THREE.InstancedMesh(geo,material,list.length);list.forEach((e,i)=>{m.setMatrixAt(i,e.m);if(e.c!==undefined)m.setColorAt(i,new THREE.Color(e.c));});m.castShadow=shadow;m.computeBoundingSphere();scene.add(m);}}
const M4=(x,y,z,sx=1,sy=1,sz=1)=>new THREE.Matrix4().compose(new THREE.Vector3(x,y,z),new THREE.Quaternion(),new THREE.Vector3(sx,sy,sz));
// ---------- Ground, shore, hills ----------
{
  const g=new THREE.PlaneGeometry(900,920,90,90);g.rotateX(-Math.PI/2);g.translate(LAKE_C[0],-.59,LAKE_C[1]);
  const col=[],base=new THREE.Color(0xb3c9a0),c=new THREE.Color();
  for(let i=0;i<g.attributes.position.count;i++){const x=g.attributes.position.getX(i),z=g.attributes.position.getZ(i);const k=.97+.035*Math.sin(x*.05)*Math.cos(z*.045)+.02*Math.sin(x*.17+z*.11);c.copy(base).multiplyScalar(k);col.push(c.r,c.g,c.b);}
  g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
  const ground=new THREE.Mesh(g,mat(0xffffff,{vertexColors:true}));ground.receiveShadow=true;scene.add(ground);
  // Sandy shore band hugging the real lake outline.
  const outer=offsetLake(2.6),pos=[];
  for(let i=0;i<lake.length;i++){const j=(i+1)%lake.length,a=lake[i],b=lake[j],A=outer[i],B=outer[j];
    pos.push(A[0],-.32,A[1], B[0],-.32,B[1], b[0],-.12,b[1],  A[0],-.32,A[1], b[0],-.12,b[1], a[0],-.12,a[1]);}
  const sg=new THREE.BufferGeometry();sg.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));sg.computeVertexNormals();
  const shore=new THREE.Mesh(sg,mat(0xdccfa8,{side:THREE.DoubleSide}));shore.receiveShadow=true;scene.add(shore);
  // Mountains all around, softened by haze. Larger to the north (Cheonggyesan side), east/south-east (Baegunsan, Barasan)
  // and west (Moraksan). Directions are only roughly suggested; shapes are not real terrain.
  const hillGeo=new THREE.SphereGeometry(1,22,14),hills=[];
  for(let i=0;i<46;i++){const a=i/46*Math.PI*2+random(-.05,.05),big=Math.max(Math.cos(a+Math.PI/2)*1.2,Math.cos(a)*1.0,Math.cos(a-.6)*.9,Math.cos(a-Math.PI)*.85,0),r=random(285,345)+big*25;
    hills.push([LAKE_C[0]+Math.cos(a)*r,random(1,3),LAKE_C[1]+Math.sin(a)*r,random(40,62)+big*22,random(20,34)+big*26,random(36,54),[0x7d9f8c,0x91af93,0xa1b798,0x7f9e82][i%4]]);}
  for(let i=0;i<30;i++){const a=random(0,Math.PI*2),r=random(225,265);hills.push([LAKE_C[0]+Math.cos(a)*r,random(0,2),LAKE_C[1]+Math.sin(a)*r,random(22,34),random(9,16),random(20,30),i%2?0x8cb092:0x9ebda0]);}
  const hm=new THREE.InstancedMesh(hillGeo,mat(0xffffff),hills.length),m4=new THREE.Matrix4(),q=new THREE.Quaternion();
  hills.forEach((h,i)=>{m4.compose(new THREE.Vector3(h[0],h[1],h[2]),q,new THREE.Vector3(h[3],h[4],h[5]));hm.setMatrixAt(i,m4);hm.setColorAt(i,new THREE.Color(h[6]));});
  scene.add(hm);
}

// ---------- Water with touch ripples ----------
const rippleUniform=Array.from({length:5},()=>new THREE.Vector3(0,0,-1000));
const waterUniforms={u_time:{value:0},u_ripples:{value:rippleUniform}};
{
  const g=new THREE.ShapeGeometry(new THREE.Shape(lake.map(p=>new THREE.Vector2(p[0],p[1]))));g.rotateX(Math.PI/2);g.translate(0,-.09,0);
  const m=new THREE.ShaderMaterial({uniforms:waterUniforms,transparent:true,depthWrite:false,
    vertexShader:`varying vec3 vW;void main(){vW=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 vW;uniform float u_time;uniform vec3 u_ripples[5];
void main(){float sw=sin(vW.x*.37+u_time*.86)*sin(vW.z*.19-u_time*.55);float shimmer=sin(vW.x*.88+vW.z*.25+u_time*.70);
vec3 col=vec3(.50,.77,.74)+vec3(sw*.018+shimmer*.012);
float r=0.;for(int i=0;i<5;i++){float age=u_time-u_ripples[i].z;if(age>0.&&age<4.5){float d=length(vW.xz-u_ripples[i].xy);
float ring=exp(-pow((d-age*4.2)/.44,2.));float ring2=exp(-pow((d-age*4.2+1.6)/.39,2.));r+=(.32*ring+.13*ring2)*(1.-age/4.5);}}
col=mix(col,vec3(.93,.98,.90),clamp(r,0.,.7));gl_FragColor=vec4(col,.94);}`});
  m.side=THREE.DoubleSide;const water=new THREE.Mesh(g,m);water.renderOrder=1;scene.add(water);
}

// ---------- Four-person timber deck with smooth rails ----------
const deckY=.72, deckTop=deckY+.1;
const WALKWAY={width:8.0,edgeGap:.75};
{
  const W=WALKWAY.width,step=.82,N=Math.ceil(totalPath/step),pos=[],nor=[],col=[],c=new THREE.Color();
  const shades=[0xc79c78,0xc29774,0xcaa07d,0xbf946f,0xb88664];
  const push=(p,n,cc)=>{pos.push(...p);nor.push(...n);col.push(cc.r,cc.g,cc.b);};
  for(let i=0;i<N;i++){
    const a=samplePath(i*step),b=samplePath(Math.min(totalPath,(i+1)*step-.06));
    const na=[-a.dz,a.dx],nb=[-b.dz,b.dx],h=W/2;
    const aL=[a.x+na[0]*h,deckTop,a.z+na[1]*h],aR=[a.x-na[0]*h,deckTop,a.z-na[1]*h],bL=[b.x+nb[0]*h,deckTop,b.z+nb[1]*h],bR=[b.x-nb[0]*h,deckTop,b.z-nb[1]*h];
    c.set(shades[(i*7+(i>>2))%shades.length]);const up=[0,1,0];
    for(const p of [aL,bL,bR,aL,bR,aR])push(p,up,c);
    // front edge of the plank (small step so boards read individually)
    const lo=v=>[v[0],v[1]-.2,v[2]];const edge=c.clone().multiplyScalar(.82),fn=[a.dx,0,a.dz];
    for(const p of [aL,aR,lo(aR),aL,lo(aR),lo(aL)])push(p,fn,edge);
    // outer sides
    for(const [s0,s1,nn] of [[aL,bL,[na[0],0,na[1]]],[bR,aR,[-na[0],0,-na[1]]]])for(const p of [s0,s1,lo(s1),s0,lo(s1),lo(s0)])push(p,nn,edge);
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
  const deck=new THREE.Mesh(g,mat(0xffffff,{vertexColors:true,roughness:.92,side:THREE.DoubleSide}));deck.receiveShadow=true;scene.add(deck);
  // Rails: continuous rounded tubes along both edges, rounded posts.
  const off=W*.51;
  for(const side of [-1,1]){
    const pts=[];for(let d=0;d<=totalPath;d+=2){const p=samplePath(d);pts.push(new THREE.Vector3(p.x-p.dz*off*side,0,p.z+p.dx*off*side));}
    for(const [y,r,color] of [[1.68,.085,0x94765d],[1.22,.055,0xb48c6a]]){
      const curve=new THREE.CatmullRomCurve3(pts.map(v=>new THREE.Vector3(v.x,y,v.z)));
      const tube=new THREE.Mesh(new THREE.TubeGeometry(curve,Math.round(totalPath*.8),r,6,false),mat(color,{roughness:.8}));tube.castShadow=false;scene.add(tube);
    }
  }
  const postGeo=new THREE.CylinderGeometry(.1,.12,1.05,8,1,true),capGeo=new THREE.SphereGeometry(.13,6,4);
  const posts=[];for(let d=0;d<totalPath;d+=4.4){const p=samplePath(d);for(const side of [-1,1])posts.push([p.x-p.dz*off*side,p.z+p.dx*off*side]);}
  addChunked(postGeo,mat(0x936e56),posts.map(p=>({x:p[0],z:p[1],m:M4(p[0],deckTop+.52,p[1])})));addChunked(capGeo,mat(0x9a7459),posts.map(p=>({x:p[0],z:p[1],m:M4(p[0],deckTop+1.1,p[1])})));
}

// ---------- Foliage, benches and small landmarks along the loop (instanced, smooth) ----------
{
  const nearPath=(x,z,min)=>distanceToPath(x,z).distance<min;
  const trees=[];
  for(let d=0;d<totalPath;d+=3.2){for(let k=0;k<(rnd()<.45?2:1);k++){const o=outward(d+random(0,3.2),random(9.2,46));if(insideLake(o.x,o.z)||nearPath(o.x,o.z,6.5))continue;trees.push([o.x,o.z,random(.75,1.85),trees.length%5]);}}
  const nearCount=trees.length;
  for(let i=0;i<320;i++){const x=random(LAKE_C[0]-330,LAKE_C[0]+330),z=random(LAKE_C[1]-330,LAKE_C[1]+330);if(insideLake(x,z)||nearPath(x,z,14))continue;trees.push([x,z,random(1,2.1),i%5]);}
  const pal=[0x6b9878,0x85aa83,0x8db58c,0x608d73,0xa1b79b];
  const trunkE=[],nearE=[],farE=[];
  trees.forEach(([x,z,k,h],i)=>{trunkE.push({x,z,m:M4(x,-.3+.95*k,z,k,k,k)});
    const parts=[[0,2.1,0,.95,1.2,.95,h+5],[-.52,1.95,-.18,.71,.82,.69,h+1],[.44,2.25,.1,.68,.87,.74,h+2]];
    for(const b of parts)(i<nearCount?nearE:farE).push({x,z,m:M4(x+b[0]*k,b[1]*k,z+b[2]*k,b[3]*k,b[4]*k,b[5]*k),c:pal[b[6]%5]});});
  const crownMat=mat(0xffffff,{roughness:.9});
  addChunked(new THREE.CylinderGeometry(.14,.23,1.9,7),mat(0x9c8065),trunkE);addChunked(new THREE.SphereGeometry(1,10,7),crownMat,nearE);addChunked(new THREE.SphereGeometry(1,6,5),crownMat,farE);
  const m4=new THREE.Matrix4(),q=new THREE.Quaternion(),v=new THREE.Vector3(),s=new THREE.Vector3();
  const bushes=[];for(let d=0;d<totalPath;d+=4.2){const o=outward(d,random(6.3,18));if(insideLake(o.x,o.z)||nearPath(o.x,o.z,5.8))continue;bushes.push([o.x,o.z,random(.4,.8),random(.24,.42),random(.4,.7),[0x9dbb85,0x8eae81,0xc5cca1][bushes.length%3]]);}
  addChunked(new THREE.SphereGeometry(1,10,7),mat(0xffffff,{roughness:.9}),bushes.map(b=>({x:b[0],z:b[1],m:M4(b[0],.02,b[1],b[2],b[3],b[4]),c:b[5]})));
  const flowers=[];for(let d=0;d<totalPath;d+=3){const o=outward(d+random(0,3),random(5.8,17));if(insideLake(o.x,o.z)||nearPath(o.x,o.z,5.4))continue;flowers.push([o.x,o.z,random(.2,.6),[0xf0d49e,0xf1e1d1,0xe8b9a3,0xdce5be][flowers.length%4]]);}
  addChunked(new THREE.CylinderGeometry(.03,.05,1,6),mat(0x719c70),flowers.map(f=>({x:f[0],z:f[1],m:M4(f[0],-.28+f[2]/2,f[1],1,f[2],1)})));
  addChunked(new THREE.SphereGeometry(.15,7,5),mat(0xffffff),flowers.map(f=>({x:f[0],z:f[1],m:M4(f[0],-.28+f[2],f[1]),c:f[3]})));
  // Benches on the lake side of the deck every ~70 units: places to stop and look at the water.
  const seatGeo=new THREE.BoxGeometry(1.7,.12,.5),backGeo=new THREE.BoxGeometry(1.7,.42,.1),legGeo=new THREE.BoxGeometry(.1,.45,.42),wood=mat(0xa47b58,{roughness:.85}),iron=mat(0x6c6a62);
  for(let d=40;d<totalPath-20;d+=70){const o=outward(d,-3.55),ang=Math.atan2(o.nx,o.nz),g=new THREE.Group();
    const seat=new THREE.Mesh(seatGeo,wood);seat.position.y=.47;const back=new THREE.Mesh(backGeo,wood);back.position.set(0,.78,.22);
    g.add(seat,back);for(const sx of [-.7,.7]){const l=new THREE.Mesh(legGeo,iron);l.position.set(sx,.22,0);g.add(l);}
    g.position.set(o.x,deckTop,o.z);g.rotation.y=ang+Math.PI;g.traverse(m=>{m.castShadow=true});scene.add(g);}
  // Dam embankment: a long grassy slope beside the deck at the north-west edge (start/finish stretch).
  {const pos=[],add=(a,b,c)=>pos.push(...a,...b,...c),from=totalPath-118,to=totalPath+14;let prev=null;
    for(let d=from;d<=to;d+=2){const dd=d%totalPath,o1=outward(dd,4.3),o2=outward(dd,15);const cur=[[o1.x,deckTop-.05,o1.z],[o2.x,-.5,o2.z]];
      if(prev){add(prev[0],cur[0],cur[1]);add(prev[0],cur[1],prev[1]);}prev=cur;}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.computeVertexNormals();
    const m=new THREE.Mesh(g,mat(0xa9c493,{side:THREE.DoubleSide}));m.receiveShadow=true;scene.add(m);}
  // Viewing shelter (pergola) beside the north deck.
  const placeShelter=d=>{const o=outward(d,9),g=new THREE.Group(),post=new THREE.CylinderGeometry(.16,.18,3.2,12),pm=mat(0x8d6a4f);
    for(const [x,z] of [[-2,-1.6],[2,-1.6],[-2,1.6],[2,1.6]]){const p=new THREE.Mesh(post,pm);p.position.set(x,1.6,z);g.add(p);}
    const roof=new THREE.Mesh(new THREE.BoxGeometry(5.4,.3,4.4),mat(0x7a5a43));roof.position.y=3.3;g.add(roof);
    for(let i=-2;i<=2;i++){const s=new THREE.Mesh(new THREE.BoxGeometry(.18,.22,4.6),mat(0x9b7656));s.position.set(i*1.1,3.55,0);g.add(s);}
    g.position.set(o.x,-.3,o.z);g.rotation.y=Math.atan2(o.nx,o.nz);g.traverse(m=>{m.castShadow=true});scene.add(g);};
  // Cafe houses across the road near the east tip (generic, not real shops).
  const placeHouses=(d0,count)=>{const roofs=[0xc77b5b,0x7f9f8f,0xd9b46b,0xb76e6e,0x8b8fa8],walls=[0xf3ead8,0xfbf3e4,0xeee3cf];
    for(let i=0;i<count;i++){const o=outward(d0+(i-(count-1)/2)*13+random(-2,2),random(20,30));if(insideLake(o.x,o.z))continue;const g=new THREE.Group(),w=random(5,7.5),h=random(3,4.6),dp=random(4.5,6);
      const body=new THREE.Mesh(new THREE.BoxGeometry(w,h,dp),mat(walls[i%3]));body.position.y=h/2;g.add(body);
      const roof=new THREE.Mesh(new THREE.CylinderGeometry(.01,dp*.78,2.2,4,1),mat(roofs[i%5]));roof.scale.set(w/dp*1.05,1,1.05);roof.rotation.y=Math.PI/4;roof.position.y=h+1.1;g.add(roof);
      const win=new THREE.Mesh(new THREE.BoxGeometry(w*.55,h*.38,.08),mat(0xcfe6ea,{roughness:.3}));win.position.set(0,h*.45,dp/2+.04);g.add(win);
      g.position.set(o.x,-.5,o.z);g.rotation.y=Math.atan2(-o.nx,-o.nz);g.traverse(m=>{m.castShadow=true});scene.add(g);}};
  // Park lawn near the south-east (generic open lawn with round bushes; no characters).
  const placeLawn=(x,z)=>{const lawn=new THREE.Mesh(new THREE.CircleGeometry(26,48),mat(0xc3d6a3));lawn.rotation.x=-Math.PI/2;lawn.position.set(x,-.55,z);lawn.receiveShadow=true;scene.add(lawn);
    for(let i=0;i<14;i++){const a=i/14*Math.PI*2,b=new THREE.Mesh(new THREE.SphereGeometry(1,16,10),mat([0x9dbb85,0x8eae81,0xb9c98f][i%3]));b.scale.set(2.2,1.4,2.2);b.position.set(x+Math.cos(a)*22,.2,z+Math.sin(a)*22);scene.add(b);}};
  placeShelter(PLACE_D.view);placeHouses(PLACE_D.cafe,5);placeLawn(MARKS.moomin[0],MARKS.moomin[1]);
}


// ---------- The walker + magpie: approved 3D design (scripts/character.js, 시안 v2) ----------
// The model is rebuilt whenever the season changes; animation drives body/legs/arms/headG/magpie.
const SEASON_ORDER=['auto','spring','summer','autumn','winter'];
const seasonName=k=>EN?{spring:'Spring',summer:'Summer',autumn:'Autumn',winter:'Winter'}[k]:SEASONS[k].label;
let walker=null,magpie=null,perchY=CAP_TOP-.01;
function disposeTree(o){o.traverse(m=>{if(m.geometry)m.geometry.dispose();const ms=Array.isArray(m.material)?m.material:m.material?[m.material]:[];for(const x of ms)x.dispose();});}
function buildWalker(season){
  const keep=walker?{p:walker.root.position.clone(),r:walker.root.rotation.y}:null;
  if(walker){scene.remove(walker.root);disposeTree(walker.root);}
  walker=makeCharacter(season);magpie=walker.magpie;perchY=walker.perchY;scene.add(walker.root);
  if(keep){walker.root.position.copy(keep.p);walker.root.rotation.y=keep.r;}
}
// ---------- Player profile: nickname + name tag, outfit season, narration camera (saved on this device only) ----------
const PROFILE_KEY='joy-uiwang-profile-v1';
const NICK_ADJ=['포근한','산뜻한','반짝이는','느긋한','상냥한','싱그러운','동글동글한','보송보송한','잔잔한','해맑은','다정한','살랑이는','따스한','말랑한'];
const NICK_NOUN=['느티나무','물결','호숫가','조약돌','솔방울','나뭇잎','구름','물방울','버들잎','도토리','산들바람','데크길','징검돌','들꽃','철쭉','윤슬'];
const NICK_BLOCKED=['시발','씨발','씨팔','병신','븅신','개새','좆','존나','지랄','엿먹','섹스','fuck','shit','bitch','sex'];
const pick=a=>a[Math.floor(Math.random()*a.length)];
const NICK_ADJ_EN=['Cozy','Breezy','Bright','Mellow','Gentle','Fresh','Round','Fluffy','Calm','Sunny','Kind','Warm','Soft','Quiet'];
const NICK_NOUN_EN=['Zelkova','Ripple','Pebble','Pinecone','Leaf','Cloud','Raindrop','Willow','Acorn','Breeze','Azalea','Magpie','Shore','Glimmer'];
const NICK_MAX=EN?20:12;
function suggestNick(prev=''){let n='';for(let i=0;i<8&&(!n||n===prev);i++)n=EN?pick(NICK_ADJ_EN)+' '+pick(NICK_NOUN_EN):pick(NICK_ADJ)+' '+pick(NICK_NOUN);return n;}
function checkNick(raw){const v=String(raw||'').replace(/\s+/g,' ').trim();
  if(v.length<2)return {ok:false,msg:L('2자 이상으로 적어 주세요','Use at least 2 characters')};
  if(v.length>NICK_MAX)return {ok:false,msg:L('12자 이하로 적어 주세요','Use 20 characters or fewer')};
  if(!/^[가-힣A-Za-z0-9 ]+$/.test(v))return {ok:false,msg:L('한글(완성된 글자)·영문·숫자·띄어쓰기만 쓸 수 있어요','Use Korean, English letters, numbers and spaces only')};
  const plain=v.replace(/\s/g,'').toLowerCase();if(NICK_BLOCKED.some(w=>plain.includes(w)))return {ok:false,msg:L('다른 이름을 써 주세요','Please choose another name')};
  return {ok:true,value:v};}
const esc=t=>String(t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let profile={nickname:'',showName:true,season:'auto',narrCam:true},freshProfile=false;
try{const saved=JSON.parse(localStorage.getItem(PROFILE_KEY)||'null');if(saved){if(typeof saved.nickname==='string'&&checkNick(saved.nickname).ok)profile.nickname=checkNick(saved.nickname).value;
  for(const k of ['showName','narrCam'])if(typeof saved[k]==='boolean')profile[k]=saved[k];}}catch(e){}
// season is NOT saved: a chosen season lasts only for this window; a new visit starts at 'auto'.
function saveProfile(){try{const {season,...keep}=profile;localStorage.setItem(PROFILE_KEY,JSON.stringify(keep))}catch(e){}}
if(!profile.nickname){profile.nickname=suggestNick();freshProfile=true;saveProfile();}
const activeSeason=()=>profile.season==='auto'?seasonForDate():profile.season;
function applyOutfit(){const k=activeSeason();if(!walker||walker.season!==SEASONS[k])buildWalker(k);}
applyOutfit();
// ---------- Expressions: basic · joy · focus · excited · surprised ----------
let exprTemp='basic',exprUntil=0,forcedExpr=null,speakingNow=false,nextBlink=2.5,blinkUntil=0,edgeCooldown=0,narrStop=null,snapCam=false,viewShift=0;
function react(name,sec){exprTemp=name;exprUntil=elapsed+sec;}
function currentExpr(){if(forcedExpr)return forcedExpr;if(speakingNow&&narrStop)return 'focus';if(exprUntil>elapsed)return exprTemp;return 'basic';}
const STOP_REACTION={intro:['joy',2.6],deck:['joy',2.6],view:['joy',2.6],cafe:['joy',2.6],water:['surprised',2.2],park:['joy',2.6],south:['joy',2.2],west:['joy',2.2],finish:['excited',4.5]};
const blobShadow=new THREE.Mesh(new THREE.CircleGeometry(.75,32),new THREE.MeshBasicMaterial({color:0x5f7f62,transparent:true,opacity:.18,depthWrite:false}));
blobShadow.rotation.x=-Math.PI/2;scene.add(blobShadow);

// ---------- State ----------
const camState={eye:new THREE.Vector3(LOOP[0][0],8,LOOP[0][1]+14),target:new THREE.Vector3(LOOP[0][0],1,LOOP[0][1]),orbit:0,zoom:1,yaw:Math.atan2(-(LOOP[1][0]-LOOP[0][0]),-(LOOP[1][1]-LOOP[0][1]))};
const startPt=samplePath(3),startHeading=Math.atan2(-startPt.dx,-startPt.dz);let player={x:startPt.x,z:startPt.z,heading:startHeading,targetHeading:startHeading,speed:0,vx:0,vz:0,walkPhase:0,walked:0};
let pointer=new Map(),finger=null,moved=false,twoFinger={active:false,dist:0,cx:0};
let facePreviewUntil=0; // face camera kept for the future narration view; no public button
const ripples=[];const visited=new Set();let cachedProgress=0;
const CITY_TOUR='https://www.uiwang.go.kr/culture/UWTOURSEE0106';
// body/detail = what is shown; say = the spoken script (written to be read aloud: short sentences, numbers in words).
const stops=[
{id:'intro',name:'제방에서 출발',icon:'i',d:PLACE_D.intro,
 body:'백운호수는 농사에 쓸 물을 모아 두던 저수지에서 시작해, 지금은 의왕을 대표하는 호숫길이 되었어요. 여기는 호수 북서쪽 제방 쪽이에요.',
 detail:'의왕시 관광 안내는 백운호수를 1953년에 만들어진 저수지로 소개합니다. 실제 한 바퀴는 약 3km, 걸어서 40~45분 정도예요. 이 앱은 실제 호수 모양과 지점 순서를 따르되 크기를 줄인 미니어처입니다.',
 say:'안녕하세요. 여기는 백운호수 제방이에요. 농사에 쓸 물을 모아 두던 저수지가, 이제는 천천히 걷기 좋은 호숫길이 되었어요. 실제로 한 바퀴는 삼 킬로미터쯤이고, 사십 분 남짓 걸려요. 오늘은 서두르지 말고, 물가를 따라 한 바퀴 걸어 봐요.',
 link:CITY_TOUR,src:'의왕시 문화관광'},
{id:'deck',name:'수변 생태탐방로',icon:'i',d:PLACE_D.deck,
 body:'발밑의 나무 데크가 백운호수 생태탐방로예요. 호수를 따라 폭 3m 남짓한 데크가 이어집니다.',
 detail:'의왕시는 2018년 8월 호수를 도는 생태탐방로를 전면 개장했어요. 이후 끊겨 있던 구간이 이어져 지금은 한 바퀴를 모두 걸을 수 있습니다.',
 say:'발밑의 나무 데크가 바로 백운호수 생태탐방로예요. 이천십팔 년 여름, 호수를 도는 길이 열렸어요. 폭이 삼 미터쯤이라, 여럿이 나란히 걸어도 넉넉해요. 물가 쪽 벤치에 잠깐 앉아 쉬어 가도 좋아요.',
 link:'https://www.ajunews.com/view/20180813152333578',src:'아주경제 2018-08-13'},
{id:'view',name:'호수 전망쉼터',icon:'i',d:PLACE_D.view,
 body:'잠깐 쉬어 가요. 호수 너머로 산자락이 겹겹이 보이는 자리예요.',
 detail:'백운호수는 백운산·청계산·모락산을 병풍처럼 두른 호수로 소개됩니다. 지도에도 호수 북쪽 길가에 ‘백운호수전망쉼터’가 있어요. 화면 속 산과 쉼터는 실제 모양을 옮긴 것이 아닙니다.',
 say:'여기서 잠깐 쉬어 갈까요? 호수 너머로 산자락이 겹겹이 보여요. 백운호수는 백운산과 청계산, 모락산을 병풍처럼 두르고 있대요. 숨을 한 번 크게 쉬고, 천천히 물빛을 바라봐요.',
 link:'https://www.jjan.kr/articleAmp/20240111580152',src:'전북일보 2024-01-11'},
{id:'cafe',name:'호수 동쪽 끝 카페 거리',icon:'i',d:PLACE_D.cafe,
 body:'호수 동쪽 끝이에요. 길 건너편에 카페와 식당이 모여 있어요.',
 detail:'의왕시는 호수 주변에 산책로와 식음 공간이 조성되어 있다고 안내합니다. 화면 속 건물은 실제 가게가 아니라 분위기만 담은 모습이에요.',
 say:'호수 동쪽 끝까지 왔어요. 길 건너편에는 카페와 식당이 모여 있어요. 걷다가 따뜻한 차 한 잔 하기 좋은 곳이에요. 화면 속 건물은 실제 가게가 아니라, 분위기만 담았어요.',
 link:CITY_TOUR,src:'의왕시 문화관광'},
{id:'water',name:'호수의 물결',icon:'~',d:PLACE_D.water,
 body:'잠깐 걸음을 멈추고 호수 표면을 터치해 보세요. 손끝에서 시작된 동그란 물결이 퍼집니다.',
 detail:'실제 수면을 재현한 물리 시뮬레이션이 아니라, 백운호수의 고요함을 느끼기 위한 작은 놀이예요.',
 say:'잠깐 걸음을 멈춰 볼까요? 호수 위를 살짝 눌러 보세요. 손끝에서 동그란 물결이 천천히 퍼져 나가요.',
 link:CITY_TOUR,src:'의왕시 문화관광'},
{id:'park',name:'공원 쪽 물가',icon:'i',d:PLACE_D.park,
 body:'호수 남동쪽, 길 건너에는 의왕무민공원이 있어요.',
 detail:'제방 공영주차장에서 무민공원을 잇는 500m 산책로가 연결되면서 호수 주변 산책로 전 구간이 개방되었다고 보도됐습니다(2024년 1월 기사 기준 2023년 6월). 화면 속 잔디밭은 공원을 단순하게 표현한 것입니다.',
 say:'이쪽 길 건너에는 의왕무민공원이 있어요. 제방 주차장과 이곳 사이, 끊겨 있던 오백 미터 길이 이어지면서, 이제는 호수 둘레를 한 바퀴 다 걸을 수 있게 되었어요.',
 link:'https://www.jjan.kr/articleAmp/20240111580152',src:'전북일보 2024-01-11'},
{id:'south',name:'남쪽 산책로 입구',icon:'i',d:PLACE_D.south,
 body:'호수 남쪽 끝이에요. 여기에도 호숫길로 들어오는 입구가 있어요.',
 detail:'지도에는 이 근처에 ‘호수산책로입구’ 정류장이 있어요. 데크에는 그늘이 적은 편이라, 여름 한낮에는 모자를 챙기면 좋다고 소개됩니다.',
 say:'호수 남쪽 끝이에요. 여기에도 호숫길로 들어오는 입구가 있어요. 이제부터는 서쪽 물가를 따라, 처음 출발한 제방 쪽으로 돌아가요. 데크에는 그늘이 적은 편이라, 여름 한낮에는 모자를 챙기면 좋아요.',
 link:'https://www.ardentnews.co.kr/news/articleView.html?idxno=10388',src:'아던트뉴스'},
{id:'west',name:'서쪽 물가',icon:'i',d:PLACE_D.west,
 body:'호수 서쪽 물가예요. 조금만 더 가면 처음 출발한 제방이 보여요.',
 detail:'데크는 경사가 거의 없어 휠체어와 유모차로도 다니기 수월하다고 소개됩니다.',
 say:'호수 서쪽 물가예요. 조금만 더 걸으면, 처음 출발한 제방이 다시 보여요. 이 데크는 경사가 거의 없어서, 유모차나 휠체어로도 다니기 수월하대요. 천천히, 남은 길을 즐겨 봐요.',
 link:'https://www.ardentnews.co.kr/news/articleView.html?idxno=10388',src:'아던트뉴스'},
{id:'finish',name:'한 바퀴 산책의 끝',icon:'✦',d:PLACE_D.finish,
 body:'백운호수 한 바퀴를 다 돌았어요. 직접 찾아가면 화면 너머의 풍경과는 또 다른 계절, 소리와 빛을 만날 수 있어요.',
 detail:'이 앱은 실제 길찾기용 지도가 아닙니다. 현장에 갈 때는 공식 관광 정보와 지도 서비스를 이용해 주세요.',
 say:'한 바퀴를 다 돌았어요. 오늘 산책은 어땠나요? 직접 찾아가면, 화면 속과는 또 다른 계절과 소리, 빛을 만날 수 있어요. 다음엔 백운호수에서 만나요.',
 link:CITY_TOUR,src:'의왕시 문화관광'}];

// English versions of the stories (same facts and sources as Korean).
const STOPS_EN={
 intro:{name:'Start at the embankment',body:'Baegun Lake began as a reservoir that stored water for farming. Today it is one of Uiwang’s favourite lakeside walks. You are at the embankment on the north-west side.',detail:'Uiwang City describes the lake as a reservoir built in 1953. A real lap is about 3 km and takes 40–45 minutes. This app follows the real lake shape and the order of places, scaled down as a miniature.',say:'Hello, and welcome to the Baegun Lake embankment. This reservoir once held water for nearby farms. Now it is a quiet lakeside path. A real lap is about three kilometres, around forty minutes. There is no need to hurry. Let’s walk one slow lap together.',src:'Uiwang City Culture & Tourism'},
 deck:{name:'Lakeside eco trail',body:'The wooden boardwalk under your feet is the Baegun Lake Eco Trail. It runs about 3 m wide along the water.',detail:'Uiwang City fully opened the loop trail in August 2018. Later the missing section was connected, so you can now walk all the way around.',say:'The wooden boardwalk under your feet is the Baegun Lake Eco Trail. It opened in the summer of twenty eighteen. It is about three metres wide, so friends can walk side by side. Feel free to rest on a bench by the water.',src:'Aju News, 2018-08-13'},
 view:{name:'Lake view rest area',body:'Let’s take a short break. From here you can see layers of mountains beyond the water.',detail:'Baegun Lake is described as being framed by Baegunsan, Cheonggyesan and Moraksan mountains. Maps also show a “Baegun Lake View Rest Area” on the north side. The mountains and shelter on screen are not exact copies.',say:'Shall we take a short break here? Beyond the water, the mountains overlap like folded paper. Baegun Lake is framed by three mountains: Baegunsan, Cheonggyesan and Moraksan. Take a deep breath, and enjoy the colour of the water.',src:'Jeonbuk Ilbo, 2024-01-11'},
 cafe:{name:'Cafe street at the east end',body:'This is the east end of the lake. Cafes and restaurants gather across the road.',detail:'Uiwang City notes that walking paths and places to eat and drink surround the lake. The buildings on screen are not real shops; they only show the mood.',say:'We have reached the east end of the lake. Across the road there are cafes and restaurants. It is a nice spot for a warm cup of tea on your walk. The buildings here are not real shops. They just show the feeling of the place.',src:'Uiwang City Culture & Tourism'},
 water:{name:'Ripples on the lake',body:'Stop for a moment and tap the surface of the lake. Round ripples spread from your fingertip.',detail:'This is not a physical simulation of the real water. It is a small play moment to feel the calm of Baegun Lake.',say:'Let’s pause for a moment. Gently tap the lake. Round ripples will slowly spread from your fingertip.',src:'Uiwang City Culture & Tourism'},
 park:{name:'By the park',body:'South-east of the lake, across the road, is Uiwang Moomin Park.',detail:'News reports say a 500 m path linking the embankment car park and Moomin Park was finished in June 2023, opening the whole loop around the lake. The lawn on screen is a simple stand-in for the park.',say:'Across the road from here is Uiwang Moomin Park. When a missing five hundred metre path between the embankment car park and this park was connected, the whole loop around the lake opened up.',src:'Jeonbuk Ilbo, 2024-01-11'},
 south:{name:'South trail entrance',body:'This is the south end of the lake. There is another entrance to the lakeside path here.',detail:'Maps show a bus stop called “Hosu Sanchaengno Ipgu” (Lake Trail Entrance) nearby. The boardwalk has little shade, so a hat helps on summer afternoons.',say:'This is the south end of the lake, with another entrance to the path. From here we follow the west shore back to the embankment. There is little shade on the boardwalk, so bring a hat on summer afternoons.',src:'Ardent News'},
 west:{name:'West shore',body:'This is the west shore. A little further and you will see the embankment where you started.',detail:'The boardwalk is described as nearly flat, easy for wheelchairs and strollers.',say:'This is the west shore. Walk a little further, and the embankment where we started comes back into view. The boardwalk is almost flat, so it is easy with a stroller or a wheelchair. Enjoy the rest of the path, slowly.',src:'Ardent News'},
 finish:{name:'One full lap',body:'You have walked all the way around Baegun Lake. In person, you will find other seasons, sounds and light beyond the screen.',detail:'This app is not a navigation map. When you visit, please use official tourism information and a map service.',say:'You have walked one full lap. How was your walk today? In person, you will find seasons, sounds and light that a screen cannot show. See you at Baegun Lake.',src:'Uiwang City Culture & Tourism'}};
if(EN)for(const st of stops)Object.assign(st,STOPS_EN[st.id]||{});
// Walking exhibition: one artwork spot per story, for works by Kaywon University of Art & Design students.
// Fill title/artist/dept/note (and img: 'assets/exhibit/<id>.jpg') only with the artist's consent and credit.
const EXHIBIT={intro:{no:1},deck:{no:2},view:{no:3},cafe:{no:4},water:{no:5},park:{no:6},south:{no:7},west:{no:8},finish:{no:9}};
function exhibitCard(s){const x=EXHIBIT[s.id];if(!x)return '';const n=String(x.no).padStart(2,'0');
  const img=x.img?`<img src="${x.img}" alt="${esc(x.title||'')}">`:`<div class="ex-empty" aria-hidden="true"><span>${n}</span></div>`;
  return `<div class="ex-card">${img}<div class="ex-meta"><div class="ex-eyebrow">${L('걷는 전시','WALKING EXHIBITION')} · ${n}</div><strong>${x.title?esc(x.title):L('작품을 기다리는 자리','A spot waiting for an artwork')}</strong><small>${x.artist?esc(x.artist)+(x.dept?' · '+esc(x.dept):''):L('계원예술대학교 학생 작품이 이 자리에 걸릴 예정이에요.','Work by a Kaywon University of Art & Design student will hang here.')}</small>${x.note?`<p>${esc(x.note)}</p>`:''}</div></div>`;}
// Discovery labels are built from the stops (one small icon button per story).
const labels=stops.map(s=>{const b=document.createElement('button');b.className='point-label';b.type='button';b.dataset.point=s.id;b.hidden=true;b.setAttribute('aria-label',s.name+' 보기');b.title=s.name+' 보기';
  b.innerHTML=`<span class="point-dot${s.icon==='~'?' wave':''}">${s.icon}</span><span class="label-name">${s.name}</span><span class="offscreen-arrow" aria-hidden="true"></span>`;$('worldLabels').appendChild(b);return b;});
// A story is available only in its part of the loop (start and finish share the same spot on the dam).
const stopActive=s=>s.id==='finish'?cachedProgress>.85:s.id==='intro'?cachedProgress<.85:true;
const nameTag=document.createElement('div');nameTag.className='name-tag';nameTag.hidden=true;nameTag.setAttribute('aria-hidden','true');$('worldLabels').appendChild(nameTag);
const tmpV=new THREE.Vector3();
function cssScreen(x,y,z){tmpV.set(x,y,z).project(camera);if(tmpV.z>1||tmpV.z<-1||Math.abs(tmpV.x)>1.12||Math.abs(tmpV.y)>1.1)return null;return {x:(tmpV.x*.5+.5)*width,y:(1-(tmpV.y*.5+.5))*height};}
function cameraRight(){return new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld,0);}
function toast(message){const el=$('toast');el.textContent=message;el.classList.add('show');clearTimeout(toast._timer);toast._timer=setTimeout(()=>el.classList.remove('show'),2400)}

// Discovery pins: icon only nearby; a passed pin stays reachable as one small marker at the bottom.
const DISCOVERY_RANGE=28; // trial value, not an approved distance
const BEHIND_MARKER_OFFSET=150; // px above the bottom edge; keeps the marker above the toast and iPhone home bar
function updateLabels(){
  let nearestBehind=null;const right=cameraRight();
  for(let i=0;i<labels.length;i++){
    const s=stops[i],p=samplePath(s.d),label=labels[i];
    const dx=p.x-player.x,dz=p.z-player.z,dist=Math.hypot(dx,dz);
    label.classList.remove('is-behind');label.classList.toggle('visited',visited.has(s.id));label.hidden=true;
    if(!started||sheetOpen||dist>DISCOVERY_RANGE||!stopActive(s))continue;
    const inFront=dx*(-Math.sin(player.heading))+dz*(-Math.cos(player.heading))>=-2.2;
    const screen=cssScreen(p.x,3.25,p.z);
    const onScreen=screen&&screen.x>=27&&screen.x<=width-27&&screen.y>125&&screen.y<height-70;
    if(inFront&&onScreen){label.style.left=screen.x+'px';label.style.top=screen.y+'px';label.style.opacity=String(Math.min(1,(DISCOVERY_RANGE-dist)/5));label.hidden=false;}
    else if(!nearestBehind||dist<nearestBehind.dist)nearestBehind={label,dx,dz,dist,screen};
  }
  if(nearestBehind){
    const {label,dx,dz,dist,screen}=nearestBehind;const side=dx*right.x+dz*right.z;
    const x=screen&&screen.x>15&&screen.x<width-15?screen.x:width/2+clamp(side*6,-width*.27,width*.27);
    label.style.left=clamp(x,42,width-42)+'px';label.style.top=(height-BEHIND_MARKER_OFFSET)+'px';
    label.style.opacity=String(Math.min(.95,(DISCOVERY_RANGE-dist)/5));label.classList.add('is-behind');
    const arrow=label.querySelector('.offscreen-arrow');if(arrow)arrow.textContent=side<-2.6?'↙':side>2.6?'↘':'↓';
    label.hidden=false;
  }
}
// Name tag: a 2D overlay pinned to the player's position (not to the magpie), always facing the screen.
function updateNameTag(){
  if(!started||sheetOpen||pcMode||!profile.showName){nameTag.hidden=true;return;}
  const sc=cssScreen(player.x,deckTop+3.95,player.z);
  if(!sc||sc.y<70){nameTag.hidden=true;return;}
  if(nameTag.textContent!==profile.nickname)nameTag.textContent=profile.nickname;
  nameTag.style.left=sc.x+'px';nameTag.style.top=sc.y+'px';nameTag.hidden=false;
}
// Progress counts net forward walking along the loop (walking back cancels it), so the lap is honest even though
// the start and finish share the same spot. The search follows the walker around the loop, wrapping at the end.
let progressAt=0,lapDist=0,lapCount=1;
const circDiff=(a,b)=>{let d=((a-b)%totalPath+totalPath)%totalPath;if(d>totalPath/2)d-=totalPath;return d;};
function nearOnLoop(x,z,center,back,fwd){let best=Infinity,at=center;for(let i=1;i<path.length;i++){const a=path[i-1],b=path[i],off=circDiff((a.d+b.d)/2,center);if(off<-back-3||off>fwd+3)continue;
  const dx=b.x-a.x,dz=b.z-a.z,L2=dx*dx+dz*dz||1,t=clamp(((x-a.x)*dx+(z-a.z)*dz)/L2,0,1),dist=Math.hypot(x-(a.x+dx*t),z-(a.z+dz*t));if(dist<best){best=dist;at=mix(a.d,b.d,t)%totalPath;}}return {distance:best,at};}
function newLap(){lapDist-=totalPath;lapCount++;cachedProgress=clamp(lapDist/totalPath,0,1);visited.clear();toast(L(`${lapCount}번째 바퀴를 시작해요. 천천히 한 번 더 걸어 봐요`,`Starting lap ${lapCount}. Enjoy another slow walk`));}
function progressUpdate(){const near=nearOnLoop(player.x,player.z,progressAt,30,60);if(near.distance<9){const delta=circDiff(near.at,progressAt);if(Math.abs(delta)<15)lapDist+=delta;progressAt=near.at;
  if(lapDist>totalPath+25&&visited.has('finish'))newLap();cachedProgress=Math.max(cachedProgress,clamp(lapDist/totalPath,0,1));}$('progressFill').style.width=(cachedProgress*100).toFixed(1)+'%';

 $('progressText').textContent=cachedProgress>.94?L('제방까지 조금만 더','Almost back to the embankment'):cachedProgress>.5?L('한 바퀴의 절반을 지났어요','Past halfway around'):L('천천히 둘러보세요','Take your time');
 for(const s of stops){let p=samplePath(s.d);let dist=Math.hypot(player.x-p.x,player.z-p.z);if(dist<4.2&&stopActive(s)&&!visited.has(s.id)){visited.add(s.id);if(s.id==='finish'){toast(L('백운호수 산책을 마쳤어요','You finished the walk around Baegun Lake'));react('excited',3);setTimeout(()=>{if(!sheetOpen)openStop(s)},900)}else{toast(L(s.name+'에 도착했어요','You reached '+s.name));react('joy',2.2);}}}
}
function openStop(s){if(!s)return;visited.add(s.id);openSheet(s.name,L('JOY UIWANG · 발견한 이야기','JOY UIWANG · STORY'),`<p class="sheet-lead">${s.body}</p><p>${s.detail}</p><span class="info-tag">${L(s.src+' 참고','Source: '+s.src)}</span><span class="info-tag">${L('미니어처 체험','Miniature')}</span><div><button class="sheet-action" id="listenBtn">${L('▶ 해설 듣기','▶ Listen')}</button><button class="sheet-action secondary" id="stopSpeechBtn">${L('■ 해설 정지','■ Stop')}</button></div>${exhibitCard(s)}<div><button class="sheet-action postcard-open" id="postcardBtn">${L('여기서 엽서 찍기','Make a postcard here')}</button></div>${s.id==='finish'?'<div class="visit-link"><a class="sheet-action" target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/search/?api=1&amp;query=%EB%B0%B1%EC%9A%B4%ED%98%B8%EC%88%98%20%EC%9D%98%EC%99%95">'+L('실제 백운호수 지도 열기 ↗','Open Baegun Lake on a map ↗')+'</a></div>':''}<p class="credit">${L('정보 출처','Source')}: <a target="_blank" rel="noopener noreferrer" href="${s.link}">${s.src} ↗</a> · ${L('호수 모양','Lake shape')}: © OpenStreetMap contributors</p>`);
  $('listenBtn').onclick=()=>speak(s.say||(s.body+' '+s.detail));$('postcardBtn').onclick=()=>startPostcard(s);$('stopSpeechBtn').onclick=()=>stopSpeak();
  narrStop=s;const r=STOP_REACTION[s.id]||['joy',2.4];react(r[0],r[1]);
  const narr=profile.narrCam;$('sheet').classList.toggle('narrate',narr);$('shade').classList.toggle('narrate',narr);}
function openSheet(title,eyebrow,html){stopSpeak();narrStop=null;$('sheet').classList.remove('narrate');$('shade').classList.remove('narrate');sheetOpen=true;labels.forEach(l=>l.hidden=true);finger=null;player.speed=0;player.vx=0;player.vz=0;pointer.clear();$('sheetTitle').textContent=title;$('sheetEyebrow').textContent=eyebrow;$('sheetBody').innerHTML=html;$('sheetBody').scrollTop=0;$('shade').hidden=false;$('sheet').hidden=false;}
function closeSheet(){stopSpeak();if(narrStop&&profile.narrCam&&motionReduced)snapCam=true;narrStop=null;$('sheet').classList.remove('narrate');$('shade').classList.remove('narrate');sheetOpen=false;$('shade').hidden=true;$('sheet').hidden=true;}
$('closeSheet').onclick=closeSheet;$('shade').onclick=closeSheet;window.addEventListener('keydown',e=>{if(e.key==='Escape'&&sheetOpen)closeSheet();});
let motionReduced=reduceMotion,lowPower=false,largeText=false;
function openPlace(){openSheet(L('놀러왕 · 백운호수','JOY UIWANG · Baegun Lake'),'JOY UIWANG · ABOUT',`${L(`<p class="sheet-lead">실제 백운호수 모양을 따라 천천히 한 바퀴 걷는 미니어처 산책이에요.</p>
<p>길찾기 지도는 아니에요. 길을 따라 의왕에 있는 계원예술대학교 학생들의 <strong>걷는 전시</strong> 자리가 이어지고, 장소마다 소리의 분위기도 달라져요.</p>
<h3>조작 안내</h3><ul><li>화면을 누른 채 <strong>원하는 방향으로 드래그</strong>하면 그 방향으로 걸어요.</li><li>위·아래·좌·우 및 대각선으로 자유롭게 이동해요. 캐릭터는 자동으로 이동 방향을 바라봐요.</li><li>손가락을 떼면 부드럽게 멈춰요.</li><li>두 손가락으로 시점을 돌리거나 확대해요.</li><li>호수 표면을 짧게 터치해 물결을 만들어 보세요.</li><li>컴퓨터에서는 방향키(또는 W·A·S·D)로 걷고, 마우스로 끌어도 돼요. 마우스 휠로 확대·축소해요.</li><li>위쪽 가운데 진행 표시를 누르면 실제 호수 모양 지도가 열려요.</li></ul>`,`<p class="sheet-lead">A slow miniature walk, one lap around the real shape of Baegun Lake in Uiwang, Korea.</p>
<p>It is not a navigation map. Along the path are spots for a <strong>walking exhibition</strong> by students of Kaywon University of Art & Design, and the soundscape changes from place to place.</p>
<h3>How to move</h3><ul><li>Press and <strong>drag in any direction</strong> to walk that way.</li><li>Move up, down, left, right or diagonally; your character turns to face the way you go.</li><li>Let go to stop gently.</li><li>Use two fingers to turn or zoom the view.</li><li>Tap the lake surface to make ripples.</li><li>On a computer, walk with the arrow keys (or W A S D) or drag with the mouse. Use the mouse wheel to zoom.</li><li>Tap the progress bar at the top to open a map of the real lake shape.</li></ul>`)}
<h3>${L('언어 · Language','Language · 언어')}</h3>
<div class="setting-row stack"><div class="grow"><div class="seg" role="radiogroup" aria-label="Language"><button type="button" role="radio" data-lang="ko" class="${EN?'':'on'}" aria-checked="${!EN}">한국어</button><button type="button" role="radio" data-lang="en" class="${EN?'on':''}" aria-checked="${EN}">English</button></div><small>${L('바꾸면 화면을 새로 불러와요. 주소 끝에 ?lang=en 을 붙이면 영어로 시작해요.','Switching reloads the page. Add ?lang=en to the address to start in English.')}</small></div></div>
<h3>${L('내 캐릭터','My character')}</h3>
<div class="setting-row stack"><div class="grow"><strong>${L('닉네임','Nickname')}</strong><small>${L('형용사와 자연물을 엮어 자동으로 제안해요. 직접 고쳐도 돼요 (2–12자, 이 기기에만 저장).','Suggested from an adjective and a bit of nature. Edit it if you like (2–20 characters, saved on this device only).')}</small>
<div class="nick-edit"><input id="nickInput" type="text" maxlength="${NICK_MAX}" autocomplete="off" spellcheck="false" enterkeyhint="done" value="${esc(profile.nickname)}" aria-label="${L('닉네임','Nickname')}" aria-describedby="nickMsg"><button id="nickDice" type="button" class="nick-btn">${L('다시 제안','Suggest')}</button><button id="nickSave" type="button" class="nick-btn primary">${L('저장','Save')}</button></div><small id="nickMsg" class="nick-msg" aria-live="polite"></small></div></div>
<div class="setting-row"><div><strong>${L('이름표 표시','Name tag')}</strong><small>${L('내 캐릭터 머리 위에 닉네임 보이기','Show your nickname above your character')}</small></div><button id="nameSwitch" class="switch ${profile.showName?'on':''}" role="switch" aria-checked="${profile.showName}" aria-label="${L('이름표 표시','Name tag')}"></button></div>
<div class="setting-row stack"><div class="grow"><strong>${L('계절 옷','Seasonal outfit')}</strong><small id="seasonNow"></small><div class="seg" role="radiogroup" aria-label="${L('계절 옷','Seasonal outfit')}">${SEASON_ORDER.map(k=>`<button type="button" role="radio" data-season="${k}">${k==='auto'?L('자동','Auto'):seasonName(k)}</button>`).join('')}</div></div></div>
<div class="setting-row"><div><strong>${L('해설 카메라','Story camera')}</strong><small>${L('이야기를 열면 캐릭터 얼굴과 풍경이 함께 보이도록 시점을 돌려요. 움직임 줄이기를 켜면 돌지 않고 바로 바뀌어요.','When a story opens, the view turns so you see your character’s face and the scenery. With Reduce motion on, it cuts instead of turning.')}</small></div><button id="narrSwitch" class="switch ${profile.narrCam?'on':''}" role="switch" aria-checked="${profile.narrCam}" aria-label="${L('해설 카메라','Story camera')}"></button></div>
<h3>${L('나에게 맞게 설정','Comfort settings')}</h3>
<div class="setting-row"><div><strong>${L('환경음','Ambient sound')}</strong><small>${L('장소마다 달라지는 바람·물결·새·길 소리 (브라우저 합성음, 실제 녹음 아님)','Wind, water, birds and distant road sounds that change by place (synthesized in the browser, not field recordings)')}</small></div><button id="ambientSwitch" class="switch ${sound.ambient?'on':''}" role="switch" aria-checked="${sound.ambient}" aria-label="${L('환경음 켜기 또는 끄기','Ambient sound on or off')}"></button></div>
<div class="vol-row ${sound.ambient?'':'off'}" id="ambientVolRow"><label for="ambientVol">${L('환경음 크기','Ambient volume')}</label><input type="range" id="ambientVol" min="0" max="100" step="5" value="${sound.ambientVol}" aria-valuetext="${sound.ambientVol}${L('퍼센트',' percent')}"><output id="ambientVolOut">${sound.ambientVol}</output></div>
<div class="setting-row"><div><strong>${L('배경음','Music')}</strong><small>${L('장소마다 분위기가 바뀌는 잔잔한 음악 (브라우저 합성음)','Gentle music whose mood changes by place (synthesized in the browser)')}</small></div><button id="musicSwitch" class="switch ${sound.music?'on':''}" role="switch" aria-checked="${sound.music}" aria-label="${L('배경음 켜기 또는 끄기','Music on or off')}"></button></div>
<div class="vol-row ${sound.music?'':'off'}" id="musicVolRow"><label for="musicVol">${L('배경음 크기','Music volume')}</label><input type="range" id="musicVol" min="0" max="100" step="5" value="${sound.musicVol}" aria-valuetext="${sound.musicVol}${L('퍼센트',' percent')}"><output id="musicVolOut">${sound.musicVol}</output></div>
<div class="setting-row"><div><strong>${L('효과음','Sound effects')}</strong><small>${L('발걸음·물결 터치 소리','Footsteps and ripple taps')}</small></div><button id="sfxSwitch" class="switch ${sound.sfx?'on':''}" role="switch" aria-checked="${sound.sfx}" aria-label="${L('효과음 켜기 또는 끄기','Sound effects on or off')}"></button></div>
<div class="setting-row stack"><div class="grow"><strong>${L('해설 목소리','Guide voice')}</strong><small id="voiceNow"></small></div></div>
<div class="setting-row"><div><strong>${L('움직임 줄이기','Reduce motion')}</strong><small>${L('카메라 추적을 더 부드럽게 유지','Keep camera movement gentler')}</small></div><button id="motionSwitch" class="switch ${motionReduced?'on':''}" role="switch" aria-checked="${motionReduced}" aria-label="${L('움직임 줄이기','Reduce motion')}"></button></div>
<div class="setting-row"><div><strong>${L('경량 화면','Light mode')}</strong><small>${L('고해상도 렌더링과 그림자 끄기','Turn off high resolution and shadows')}</small></div><button id="lightSwitch" class="switch ${lowPower?'on':''}" role="switch" aria-checked="${lowPower}" aria-label="${L('경량 화면 설정','Light mode')}"></button></div>
<div class="setting-row"><div><strong>${L('큰 글씨로 보기','Large text')}</strong><small>${L('관광 해설과 안내 글자 확대','Bigger text for stories and guides')}</small></div><button id="typeSwitch" class="switch ${largeText?'on':''}" role="switch" aria-checked="${largeText}" aria-label="${L('큰 글씨 설정','Large text')}"></button></div>
<p class="credit">${L('놀러왕 v0.8.1 · 호수와 산책로 모양: © OpenStreetMap contributors(ODbL) 지도 데이터를 줄여 다듬은 것 · 머리 위 새는 독립 제작한 임시 까치 모티프이며 의왕시 공식 캐릭터 까비가 아닙니다. 걷는 전시는 학생 제안 프로젝트이며 계원예술대학교 공식 행사가 아닙니다. 산책로는 4명이 나란히 걸을 수 있도록 실제보다 넓게 표현했습니다. 시설 위치는 로드뷰와 대조하지 않았습니다. 3D 엔진: three.js (MIT).','JOY UIWANG v0.8.1 · Lake and path shape: scaled and smoothed from © OpenStreetMap contributors (ODbL). The bird is an original magpie motif, not Uiwang City’s official character Kkabi. The walking exhibition is a student-proposed project, not an official Kaywon University event. The path is drawn wider than the real one so four people can walk side by side. Facility positions were not checked against street view. 3D engine: three.js (MIT).')}</p>`);
for(const k of ['ambient','music','sfx'])$(k+'Switch').onclick=()=>{sound[k]=!sound[k];updateSwitch(k+'Switch',sound[k]);const row=$(k+'VolRow');if(row)row.classList.toggle('off',!sound[k]);saveSound();if(sound[k])unlockAudio();applyBuses();};
for(const k of ['ambient','music']){const el=$(k+'Vol');el.oninput=()=>{sound[k+'Vol']=+el.value;$(k+'VolOut').textContent=el.value;el.setAttribute('aria-valuetext',el.value+L('퍼센트',' percent'));applyBuses();};el.onchange=()=>{saveSound();if(sound[k])unlockAudio();};}
$('motionSwitch').onclick=()=>{motionReduced=!motionReduced;updateSwitch('motionSwitch',motionReduced)};
const nickInput=$('nickInput'),nickMsg=$('nickMsg');
const setNickMsg=(t,err)=>{nickMsg.textContent=t;nickMsg.classList.toggle('err',!!err);};
const saveNick=v=>{const r=checkNick(v);if(!r.ok){setNickMsg(r.msg,true);return;}profile.nickname=r.value;nickInput.value=r.value;saveProfile();setNickMsg(L(`'${r.value}'(으)로 저장했어요`,`Saved as “${r.value}”`));};
$('nickSave').onclick=()=>saveNick(nickInput.value);
nickInput.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter'){e.preventDefault();saveNick(nickInput.value);nickInput.blur();}});
$('nickDice').onclick=()=>saveNick(suggestNick(profile.nickname));
$('nameSwitch').onclick=()=>{profile.showName=!profile.showName;updateSwitch('nameSwitch',profile.showName);saveProfile();};
$('narrSwitch').onclick=()=>{profile.narrCam=!profile.narrCam;updateSwitch('narrSwitch',profile.narrCam);saveProfile();};
for(const b of document.querySelectorAll('[data-lang]'))b.onclick=()=>{if(b.dataset.lang!==LANG)setLang(b.dataset.lang);};
const segBtns=[...document.querySelectorAll('.seg button[data-season]')];
const syncSeason=()=>{for(const b of segBtns){const on=b.dataset.season===profile.season;b.classList.toggle('on',on);b.setAttribute('aria-checked',String(on));}
  $('seasonNow').textContent=L(`지금 입은 옷: ${seasonName(activeSeason())}${profile.season==='auto'?' (오늘 날짜에 맞춤)':''} · 까치 소품도 함께 바뀌어요. 고른 계절은 이번 창에서만 유지되고, 다시 열면 자동으로 돌아가요.`,`Now wearing: ${seasonName(activeSeason())}${profile.season==='auto'?' (matched to today)':''} · the magpie’s accessory changes too. Your choice lasts for this visit only and returns to Auto next time.`);};
{const vn=$('voiceNow');if(vn){const v=pickVoice();vn.textContent=EN?(v?`Current voice: ${v.name}. `:'No English voice found on this device. ')+'The most natural English voice on your device is chosen automatically. On iPhone, download an “Enhanced” voice in Settings → Accessibility → Spoken Content → Voices → English for a more natural sound.':(v?`지금 목소리: ${v.name}. `:'이 기기에서 한국어 음성을 찾지 못했어요. ')+'기기에 있는 가장 자연스러운 한국어 음성을 자동으로 골라요. iPhone은 설정 → 손쉬운 사용 → 읽기 및 말하기 → 음성 → 한국어에서 ‘향상된’ 음성을 내려받으면 더 자연스러워요.';}}
for(const b of segBtns)b.onclick=()=>{profile.season=b.dataset.season;applyOutfit();syncSeason();};
syncSeason();
$('lightSwitch').onclick=()=>{lowPower=!lowPower;updateSwitch('lightSwitch',lowPower);resize()};
$('typeSwitch').onclick=()=>{largeText=!largeText;document.body.classList.toggle('large-type',largeText);updateSwitch('typeSwitch',largeText)};}
function updateSwitch(id,on){$(id).classList.toggle('on',on);$(id).setAttribute('aria-checked',String(on));}
$('placeBtn').onclick=openPlace;
$('handBtn').onclick=()=>{const nearest=stops.filter(stopActive).map(s=>({s,p:samplePath(s.d)})).map(x=>({...x,d:Math.hypot(player.x-x.p.x,player.z-x.p.z)})).sort((a,b)=>a.d-b.d)[0];
  if(nearest.d<20)openStop(nearest.s);else openSheet(L('주변 살펴보기','Look around'),'INTERACTION',L(`<p class="sheet-lead">데크를 따라 천천히 걸으며 작은 이야기 지점을 찾아보세요.</p><p>호수가 보이는 방향을 터치하면 물결이 퍼져요. 이야기 지점 가까이에서는 작은 아이콘이 나타나고, 누르면 이야기가 열려요. 이야기마다 계원예대 학생 작품이 걸릴 ‘걷는 전시’ 자리도 있어요.</p><span class="info-tag">물결 만들기</span><span class="info-tag">안내 표지 읽기</span>`,`<p class="sheet-lead">Walk slowly along the boardwalk and look for small story spots.</p><p>Tap the lake to make ripples. Near a story spot a small icon appears; tap it to open the story. Each story also has a “walking exhibition” spot for student artworks.</p><span class="info-tag">Make ripples</span><span class="info-tag">Read the signs</span>`));};
$('chatBtn').onclick=()=>{const near=stops.filter(stopActive).map(s=>({...s,p:samplePath(s.d)})).sort((a,b)=>Math.hypot(player.x-a.p.x,player.z-a.p.z)-Math.hypot(player.x-b.p.x,player.z-b.p.z))[0];openSheet(L('놀러왕, 의왕!','JOY UIWANG'),'OPTIONAL GUIDE',L(`<p class="sheet-lead">실제 백운호수 모양을 따라 한 바퀴 도는 미니어처 산책길이에요.</p><p>제방에서 출발해 북쪽 데크, 전망쉼터, 동쪽 끝 카페 거리, 남쪽 입구, 서쪽 물가를 지나 다시 제방으로 돌아와요. 천천히 걸으며 아홉 개의 이야기를 골라 들을 수 있어요.</p><p>길을 따라 의왕에 있는 계원예술대학교 학생들의 ‘걷는 전시’ 자리가 이어져요. 학생들이 작품으로 소개하는 의왕을 만날 수 있도록 준비 중이에요.</p>`,`<p class="sheet-lead">A miniature walk that follows the real shape of Baegun Lake, one full lap.</p><p>Start at the embankment, pass the north boardwalk, the lake view rest area, the cafe street at the east end, the south entrance and the west shore, then return. Walk slowly and choose from nine stories.</p><p>Along the way are spots for a “walking exhibition” by students of Kaywon University of Art & Design, an art school in Uiwang, introducing the city through their work.</p>`)+`<p>${L('지금 가까운 이야기','Nearest story')}: <strong>${near.name}</strong></p><button class="sheet-action" id="guideStory">${L('가까운 이야기 보기 ↗','Open nearest story ↗')}</button><p class="credit">${L('자동 대화형 AI 가이드가 아닌 선택형 안내 콘텐츠입니다. 걷는 전시는 학생 제안 프로젝트이며 학교 공식 행사가 아닙니다.','This is a selectable guide, not an AI chat. The walking exhibition is a student-proposed project, not an official university event.')}</p>`);$('guideStory').onclick=()=>openStop(near)};

// ---------- Lake map: the real lake shape (OpenStreetMap), your position, the nine stories ----------
function openMap(){const xs=LAKE.map(p=>p[0]).concat(LOOP.map(p=>p[0])),zs=LAKE.map(p=>p[1]).concat(LOOP.map(p=>p[1]));const pad=14,x0=Math.min(...xs)-pad,x1=Math.max(...xs)+pad,z0=Math.min(...zs)-pad,z1=Math.max(...zs)+pad;
  const pts=a=>a.map(p=>p[0].toFixed(1)+','+p[1].toFixed(1)).join(' ');
  const marks=stops.map((st,i)=>{const p=samplePath(st.d),on=visited.has(st.id);return `<g class="mp-stop${on?' on':''}"><circle cx="${p.x.toFixed(1)}" cy="${p.z.toFixed(1)}" r="9"/><text x="${p.x.toFixed(1)}" y="${(p.z+3.6).toFixed(1)}">${i+1}</text></g>`;}).join('');
  const me=`<g class="mp-me"><circle cx="${player.x.toFixed(1)}" cy="${player.z.toFixed(1)}" r="13" opacity=".25"/><circle cx="${player.x.toFixed(1)}" cy="${player.z.toFixed(1)}" r="6.5"/></g>`;
  const svg=`<svg class="lake-map" viewBox="${x0.toFixed(0)} ${z0.toFixed(0)} ${(x1-x0).toFixed(0)} ${(z1-z0).toFixed(0)}" role="img" aria-label="${L('백운호수 지도와 지금 위치','Map of Baegun Lake and your position')}"><polygon points="${pts(LAKE)}" class="mp-lake"/><polygon points="${pts(LOOP)}" class="mp-path"/>${marks}${me}<text class="mp-n" x="${(x1-18).toFixed(0)}" y="${(z0+26).toFixed(0)}">N ↑</text></svg>`;
  const list=stops.map((st,i)=>`<li class="${visited.has(st.id)?'on':''}"><b>${i+1}</b>${esc(st.name)}</li>`).join('');
  openSheet(L('백운호수 한 바퀴 지도','Baegun Lake loop map'),'JOY UIWANG · MAP',`${svg}<p class="sheet-lead">${L(`실제 호수 모양을 따라 걷고 있어요. 한 바퀴 ${Math.round(cachedProgress*100)}% · 만난 이야기 ${visited.size}개${lapCount>1?` · ${lapCount}번째 바퀴`:''}`,`You are walking the real shape of the lake. ${Math.round(cachedProgress*100)}% of the lap · ${visited.size} ${visited.size===1?'story':'stories'} found${lapCount>1?` · lap ${lapCount}`:''}`)}</p><ol class="mp-list">${list}</ol><p class="credit">${L('호수와 산책로 모양: © OpenStreetMap contributors(ODbL)를 줄여 다듬음 · 북쪽이 위 · 길찾기용 지도가 아니에요','Lake and path shape: scaled from © OpenStreetMap contributors (ODbL) · north is up · not for navigation')}</p>`);}
$('mapBtn').onclick=()=>{if(started&&!pcMode)openMap();};
labels.forEach(el=>{el.onclick=()=>{const s=stops.find(s=>s.id===el.dataset.point);openStop(s)}});

// ---------- Procedural Web Audio (user gesture only) ----------
function createAudio(){if(audio)return audio;const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return null;try{const ctx=new AC(),master=ctx.createGain();master.gain.value=.23;master.connect(ctx.destination);
 const buffer=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate),data=buffer.getChannelData(0);let prior=0;for(let i=0;i<data.length;i++){const white=Math.random()*2-1;prior=(prior+.024*white)/1.024;data[i]=prior*3.2;}
 const src=ctx.createBufferSource();src.buffer=buffer;src.loop=true;const filter=ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=720;
 const buses={};for(const k of ['ambient','music','sfx']){buses[k]=ctx.createGain();buses[k].gain.value=busLevel(k);buses[k].connect(master);}
 const ambient=ctx.createGain();ambient.gain.value=.12;src.connect(filter);filter.connect(ambient);ambient.connect(buses.ambient);
 // extra layers for the place-based soundscape (all synthesized): lapping water, a trickling stream, distant road hum
 const mk=(type,freq,q)=>{const f=ctx.createBiquadFilter();f.type=type;f.frequency.value=freq;f.Q.value=q;const g=ctx.createGain();g.gain.value=0;src.connect(f);f.connect(g);g.connect(buses.ambient);return {f,g};};
 const water=mk('bandpass',420,.9),stream=mk('bandpass',2600,1.3),road=mk('lowpass',150,.7);
 src.start();audio={ctx,master,src,ambient,filter,water,stream,road,buses,lastStep:0,lastBird:0,lastClink:0,lastLap:0,nextNote:0,noteIndex:0,zone:null};return audio;}catch(e){console.warn('Audio unavailable',e);return null;}}
function unlockAudio(){if(!anySound())return;let a=createAudio();if(a&&a.ctx.state==='suspended')a.ctx.resume().catch(()=>{});if(a)a.master.gain.setTargetAtTime(.23,a.ctx.currentTime,.1)}
function applyBuses(){if(!audio)return;const t=audio.ctx.currentTime;for(const k of Object.keys(audio.buses))audio.buses[k].gain.setTargetAtTime(busLevel(k),t,.12);}
// ---------- Place-based soundscape (synthesized mood, not field recordings) ----------
// Each zone covers part of the loop; levels cross-fade over ~40 units as you walk. Choices follow the map:
// open embankment = more wind, boardwalk/east shore = water, view shelter/park = birds in trees,
// cafe street and south entrance sit by roads = soft distant road hum, west shore near small streams = trickle.
const SOUND_ZONES=[
 {id:'dam',   from:1040,to:1182,wind:.20,cut:1000,water:.03,stream:.05,road:.0, birds:.4,clink:0,mood:'open'},
 {id:'north', from:60,  to:150, wind:.11,cut:700, water:.08,stream:0,  road:0,  birds:.9,clink:0,mood:'calm'},
 {id:'view',  from:150, to:215, wind:.08,cut:520, water:.03,stream:0,  road:0,  birds:1.4,clink:0,mood:'airy'},
 {id:'cafe',  from:215, to:330, wind:.07,cut:620, water:.04,stream:0,  road:.10,birds:.5,clink:1,mood:'bright'},
 {id:'east',  from:330, to:560, wind:.09,cut:650, water:.11,stream:0,  road:0,  birds:.8,clink:0,mood:'calm'},
 {id:'park',  from:560, to:680, wind:.08,cut:600, water:.05,stream:0,  road:.03,birds:1.5,clink:0,mood:'playful'},
 {id:'south', from:680, to:800, wind:.10,cut:700, water:.05,stream:0,  road:.08,birds:.6,clink:0,mood:'calm'},
 {id:'west',  from:800, to:1040,wind:.10,cut:680, water:.06,stream:.07,road:.02,birds:.9,clink:0,mood:'low'}];
const ZONE_NAMES={dam:['제방','Embankment'],north:['북쪽 데크','North boardwalk'],view:['전망쉼터','View rest area'],cafe:['카페 거리','Cafe street'],east:['동쪽 물가','East shore'],park:['공원 쪽','By the park'],south:['남쪽 입구','South entrance'],west:['서쪽 물가','West shore']};
function zoneMix(d){const W=40,mix={wind:0,cut:0,water:0,stream:0,road:0,birds:0,clink:0},w=[];let sum=0;
  for(const z of SOUND_ZONES){let dd=((d-z.from)%totalPath+totalPath)%totalPath,len=z.to-z.from;let k=dd<=len?1:Math.max(0,1-Math.min(dd-len,totalPath-dd)/W);w.push(k);sum+=k;}
  SOUND_ZONES.forEach((z,i)=>{const k=sum?w[i]/sum:0;for(const key of Object.keys(mix))mix[key]+=z[key]*k;});
  const top=SOUND_ZONES[w.indexOf(Math.max(...w))];return {mix,zone:top};}
function updateSoundscape(){if(!audio||audio.ctx.state!=='running')return;const {mix,zone}=zoneMix(progressAt),t=audio.ctx.currentTime,a=audio;audio.zone=zone;
  a.ambient.gain.setTargetAtTime(mix.wind,t,.8);a.filter.frequency.setTargetAtTime(mix.cut,t,.8);
  a.stream.g.gain.setTargetAtTime(mix.stream*(.75+.25*Math.sin(t*3.1)*Math.sin(t*1.7)),t,.15);a.road.g.gain.setTargetAtTime(mix.road,t,1.2);
  if(t>a.lastLap){const swell=mix.water*(.6+Math.random()*.8);a.water.g.gain.setTargetAtTime(swell,t,.35);a.water.g.gain.setTargetAtTime(mix.water*.25,t+.7,.5);a.lastLap=t+1.3+Math.random()*1.2;}
  if(sound.ambient&&mix.birds>.05&&elapsed-a.lastBird>random(9,14)/mix.birds){const f=760+random(0,420);beep(f,.14,.010,'sine','ambient');if(Math.random()<.5)setTimeout(()=>beep(f*1.12,.1,.008,'sine','ambient'),140);a.lastBird=elapsed;}
  if(sound.ambient&&mix.clink>.3&&elapsed-a.lastClink>random(6,11)){beep(2100+random(0,500),.05,.006,'sine','ambient');a.lastClink=elapsed;}}
// Music moods per zone: same gentle pentatonic idea, different register, pace and density.
const MUSIC_MOODS={calm:{shift:1,step:.72,dense:1},open:{shift:.75,step:.86,dense:.7},airy:{shift:1.5,step:.8,dense:.6},bright:{shift:1.125,step:.58,dense:1},playful:{shift:1.335,step:.6,dense:.9},low:{shift:.89,step:.78,dense:.8}};
// Original, procedurally generated background melody: soft pentatonic notes, no audio files.
const MUSIC_SCALE=[261.63,293.66,329.63,392.00,440.00,523.25];
const MUSIC_PATTERN=[0,2,4,null,3,2,null,1, 2,4,5,null,4,2,1,null];
const MUSIC_BASS=[130.81,110.00,98.00,130.81];
const NOTE_STEP=.72;
function musicVoice(freq,at,len,vol,type){const a=audio,o=a.ctx.createOscillator(),g=a.ctx.createGain();o.type=type;o.frequency.setValueAtTime(freq,at);g.gain.setValueAtTime(.0001,at);g.gain.exponentialRampToValueAtTime(vol,at+.09);g.gain.exponentialRampToValueAtTime(.0001,at+len);o.connect(g);g.connect(a.buses.music);o.start(at);o.stop(at+len+.05);}
function updateMusic(){updateSoundscape();if(!audio||!sound.music||audio.ctx.state!=='running')return;const now=audio.ctx.currentTime;if(audio.nextNote<now)audio.nextNote=now+.08;
  // the mood switches only at the start of a 16-step phrase, so changes feel musical rather than abrupt
  if(!audio.mood||audio.noteIndex%MUSIC_PATTERN.length===0)audio.mood=MUSIC_MOODS[(audio.zone&&audio.zone.mood)||'calm'];const M=audio.mood;
  while(audio.nextNote<now+.5){const i=audio.noteIndex%MUSIC_PATTERN.length,n=MUSIC_PATTERN[i];
    if(n!==null&&(M.dense>=1||((i*7)%10)/10<M.dense))musicVoice(MUSIC_SCALE[n]*M.shift,audio.nextNote,1.5,.05,'sine');
    if(i%4===0)musicVoice(MUSIC_BASS[(i/4)|0]*Math.min(M.shift,1.125),audio.nextNote,M.step*3.6,.035,'triangle');
    audio.nextNote+=M.step;audio.noteIndex++;if(audio.noteIndex%MUSIC_PATTERN.length===0)break;}}
function beep(freq=510,duration=.11,volume=.07,type='sine',bus='sfx'){if(!audio||!sound[bus])return;const a=audio,t=a.ctx.currentTime,o=a.ctx.createOscillator(),g=a.ctx.createGain();o.type=type;o.frequency.setValueAtTime(freq,t);o.frequency.exponentialRampToValueAtTime(Math.max(130,freq*.72),t+duration);g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(volume,t+.018);g.gain.exponentialRampToValueAtTime(.001,t+duration+.10);o.connect(g);g.connect(a.buses[bus]);o.start(t);o.stop(t+duration+.15)}
// Narration voice: pick the most natural Korean voice this device offers (premium/enhanced/natural first,
// novelty voices excluded) and speak sentence by sentence so long texts are not cut off on iOS.
const VOICE_SKIP=/Eddy|Flo|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley|Bubbles|Jester|Whisper|Zarvox|Bad News|Good News|Bahh|Bells|Boing|Cellos|Organ|Trinoids|Wobble|Albert|Fred|Junior|Ralph|Superstar|Kathy/i;
let narrVoice=null;
function voiceScore(v){let n=v.name;return (/Premium|프리미엄/i.test(n)?6:0)+(/Enhanced|향상|Natural|Neural|Online/i.test(n)?4:0)+(/Yuna|유나|Jian|지안|Sora|소라|Suhyun|수현|SunHi|선희|InJoon|인준|Google|Samantha|Ava|Zoe|Allison|Evan|Nathan|Aria|Jenny|Guy|Serena|Daniel/i.test(n)?2:0)+(v.localService?1:0);}
function pickVoice(){if(!('speechSynthesis' in window))return null;const vs=speechSynthesis.getVoices().filter(v=>(EN?/^en/i:/^ko/i).test(v.lang)&&!VOICE_SKIP.test(v.name));vs.sort((a,b)=>voiceScore(b)-voiceScore(a));narrVoice=vs[0]||null;return narrVoice;}
if('speechSynthesis' in window){pickVoice();speechSynthesis.addEventListener?.('voiceschanged',pickVoice);}
function speak(text){stopSpeak();if(!('speechSynthesis' in window)){toast(L('이 브라우저는 음성 해설을 지원하지 않아요','This browser cannot read the guide aloud'));react('focus',3);return;}
  if(!narrVoice)pickVoice();const parts=String(text).split(/(?<=[.!?…])\s+/).map(t=>t.trim()).filter(Boolean);let left=parts.length;speakingNow=true;
  for(const t of parts){const u=new SpeechSynthesisUtterance(t);u.lang=EN?'en-US':'ko-KR';if(narrVoice)u.voice=narrVoice;u.rate=.94;u.pitch=1;u.onend=u.onerror=()=>{if(--left<=0)speakingNow=false};speechSynthesis.speak(u);}}
function stopSpeak(){speakingNow=false;if('speechSynthesis'in window)speechSynthesis.cancel();}

function resize(){width=Math.max(1,canvas.clientWidth);height=Math.max(1,canvas.clientHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,lowPower?1:1.75));renderer.setSize(width,height,false);
  sun.castShadow=!lowPower;blobShadow.visible=lowPower;
  camera.aspect=width/height;camera.updateProjectionMatrix();}
window.addEventListener('resize',resize);resize();

// ---------- Input: invisible, screen-relative drag (no joystick) ----------
const raycaster=new THREE.Raycaster(),waterPlane=new THREE.Plane(new THREE.Vector3(0,1,0),.09),ndc=new THREE.Vector2();
function groundHit(sx,sy){ndc.set((sx/width)*2-1,1-(sy/height)*2);raycaster.setFromCamera(ndc,camera);const hit=new THREE.Vector3();return raycaster.ray.intersectPlane(waterPlane,hit)?hit:null;}
function handleTap(x,y){const hit=groundHit(x,y);if(hit&&insideLake(hit.x,hit.z)){ripples.push({x:hit.x,z:hit.z,t:elapsed});if(ripples.length>5)ripples.shift();beep(440+random(0,95),.16,.05);react('joy',1.6);if(!visited.has('water')){visited.add('water');toast(L('호수에 작은 물결이 퍼졌어요','A little ripple spread across the lake'))}}}
function touchBegin(id,x,y){facePreviewUntil=0;finger={id,startX:x,startY:y,lastX:x,lastY:y,cameraYaw:camState.yaw};moved=false;twoFinger.active=false;}
canvas.addEventListener('pointerdown',e=>{if(!started||sheetOpen||pcMode)return;e.preventDefault();try{canvas.setPointerCapture(e.pointerId)}catch(err){};pointer.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(pointer.size===1)touchBegin(e.pointerId,e.clientX,e.clientY);
 if(pointer.size===2){let pts=[...pointer.values()],dx=pts[1].x-pts[0].x,dy=pts[1].y-pts[0].y;twoFinger={active:true,dist:Math.hypot(dx,dy),cx:(pts[0].x+pts[1].x)/2};finger=null;player.vx=0;player.vz=0;player.speed=0;}
},{passive:false});
canvas.addEventListener('pointermove',e=>{if(!pointer.has(e.pointerId)||!started||sheetOpen)return;e.preventDefault();pointer.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(pointer.size===2){const pts=[...pointer.values()];let dx=pts[1].x-pts[0].x,dy=pts[1].y-pts[0].y,dist=Math.hypot(dx,dy),cx=(pts[0].x+pts[1].x)/2;if(twoFinger.active){camState.orbit=clamp(camState.orbit-(cx-twoFinger.cx)*.010,-1.5,1.5);camState.zoom=clamp(camState.zoom*twoFinger.dist/dist,.70,1.55)}twoFinger={active:true,dist,cx};return;}
 if(finger&&finger.id===e.pointerId){finger.lastX=e.clientX;finger.lastY=e.clientY;if(Math.hypot(e.clientX-finger.startX,e.clientY-finger.startY)>CONFIG.tapThreshold){moved=true;hint.classList.remove('visible');}}
},{passive:false});
function endPointer(e){if(!pointer.has(e.pointerId))return;const was=pointer.get(e.pointerId);pointer.delete(e.pointerId);
 if(finger&&finger.id===e.pointerId){if(!moved&&started&&!sheetOpen)handleTap(was.x,was.y);finger=null;}
 if(pointer.size===0)twoFinger.active=false;else if(pointer.size===1){let [id,pt]=[...pointer][0];touchBegin(id,pt.x,pt.y);}}
canvas.addEventListener('pointerup',endPointer);canvas.addEventListener('pointercancel',endPointer);canvas.addEventListener('lostpointercapture',endPointer);
// Desktop keyboard is only an optional testing aid; touch drag is the intended interface.
// Desktop: arrow keys / WASD move in screen directions, exactly like a drag (no turning on left/right).
// The camera holds its angle while a key is held, then eases back behind the walker. Mouse wheel zooms.
const MOVE_KEYS=['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyA','KeyS','KeyD'];let keyYaw=null;
const keys=new Set();addEventListener('keydown',e=>{if(e.target&&/INPUT|TEXTAREA/.test(e.target.tagName))return;if(MOVE_KEYS.includes(e.code)){keys.add(e.code);if(started&&!sheetOpen)e.preventDefault();}});
canvas.addEventListener('wheel',e=>{if(!started||sheetOpen||pcMode)return;e.preventDefault();camState.zoom=clamp(camState.zoom*(1+Math.sign(e.deltaY)*.08),.70,1.55);},{passive:false});addEventListener('keyup',e=>keys.delete(e.code));addEventListener('blur',()=>{keys.clear();finger=null;player.vx=0;player.vz=0;player.speed=0;pointer.clear()});
$('startBtn').onclick=()=>{started=true;cover.classList.add('closed');setTimeout(()=>cover.hidden=true,650);if(anySound())unlockAudio();setTimeout(()=>hint.classList.add('visible'),950);if(freshProfile){freshProfile=false;setTimeout(()=>toast(L(`오늘의 이름은 '${profile.nickname}' · 설정에서 바꿀 수 있어요`,`Today you are “${profile.nickname}” · change it in Settings`)),1500);}setTimeout(()=>hint.classList.remove('visible'),7600);};

function update(dt){
 if(!started||sheetOpen||pcMode)return;
 let targetVX=0,targetVZ=0,activeMove=false;
 if(finger&&moved){const dx=finger.lastX-finger.startX,dy=finger.startY-finger.lastY,dist=Math.hypot(dx,dy);
   if(dist>CONFIG.tapThreshold){const ratio=clamp((dist-CONFIG.tapThreshold)/(CONFIG.dragMax-CONFIG.tapThreshold),0,1);
     const speed=CONFIG.walkSpeed*(.28+.72*ratio),yaw=finger.cameraYaw,ax=dx/dist,ay=dy/dist;
     const dirX=Math.cos(yaw)*ax-Math.sin(yaw)*ay,dirZ=-Math.sin(yaw)*ax-Math.cos(yaw)*ay;
     targetVX=dirX*speed;targetVZ=dirZ*speed;player.targetHeading=Math.atan2(-dirX,-dirZ);activeMove=true;}}
 {const kx=(keys.has('ArrowRight')||keys.has('KeyD')?1:0)-(keys.has('ArrowLeft')||keys.has('KeyA')?1:0),ky=(keys.has('ArrowUp')||keys.has('KeyW')?1:0)-(keys.has('ArrowDown')||keys.has('KeyS')?1:0);
  if(!activeMove&&(kx||ky)){if(keyYaw===null)keyYaw=camState.yaw;const l=Math.hypot(kx,ky),ax=kx/l,ay=ky/l,yaw=keyYaw;
    const dirX=Math.cos(yaw)*ax-Math.sin(yaw)*ay,dirZ=-Math.sin(yaw)*ax-Math.cos(yaw)*ay;targetVX=dirX*CONFIG.walkSpeed;targetVZ=dirZ*CONFIG.walkSpeed;player.targetHeading=Math.atan2(-dirX,-dirZ);activeMove=true;}
  else if(!(kx||ky))keyYaw=null;}
 const response=activeMove?CONFIG.walkAcceleration:CONFIG.stopDamping;
 player.vx=smooth(player.vx,targetVX,response,dt);player.vz=smooth(player.vz,targetVZ,response,dt);
 const turnError=Math.atan2(Math.sin(player.targetHeading-player.heading),Math.cos(player.targetHeading-player.heading));player.heading+=turnError*(1-Math.exp(-CONFIG.turnSmoothing*dt));
 const oldX=player.x,oldZ=player.z;let nx=oldX+player.vx*dt,nz=oldZ+player.vz*dt;
 const near=distanceToPath(nx,nz),limit=WALKWAY.width*.5-WALKWAY.edgeGap;
 if(near.distance>limit){if(activeMove&&elapsed>edgeCooldown){react('surprised',.9);edgeCooldown=elapsed+5;}const c=samplePath(near.at),dx=nx-c.x,dz=nz-c.z,dist=Math.hypot(dx,dz)||1;nx=c.x+dx/dist*limit;nz=c.z+dz/dist*limit;}
 player.x=nx;player.z=nz;const step=Math.hypot(nx-oldX,nz-oldZ);player.speed=dt>0?step/dt:0;
 if(step>.0001){player.walked+=step;const prev=player.walkPhase;player.walkPhase+=step*STEP_CADENCE;
   if(audio&&sound.sfx&&Math.floor(prev/Math.PI)!==Math.floor(player.walkPhase/Math.PI))beep(150+random(0,35),.03,.012,'triangle');}
 progressUpdate();
}
// Narration camera: while a story is open, swing to a front 3/4 view so the focused face and the
// scenery are visible above the sheet. Reduced motion = instant cut instead of a sweep.
function updateNarrationCamera(dt){
  const sheetTop=$('sheet').getBoundingClientRect().top-canvas.getBoundingClientRect().top;
  const topPad=Math.min(110,height*.13),avail=clamp(sheetTop-topPad-8,140,height);
  const ideal=player.heading+Math.PI-.55,delta=Math.atan2(Math.sin(ideal-camState.yaw),Math.cos(ideal-camState.yaw));
  const f=motionReduced?1:1-Math.exp(-2.6*dt);camState.yaw+=delta*f;
  const yaw=camState.yaw,bx=Math.sin(yaw),bz=Math.cos(yaw),frameH=3.7,fovT=Math.tan(THREE.MathUtils.degToRad(CONFIG.fieldOfView/2));
  const distance=clamp(frameH/2/fovT*(height/avail),4.5,15);
  camState.eye.lerp(tmpV.set(player.x+bx*distance,deckTop+3.1,player.z+bz*distance),f);
  camState.target.lerp(new THREE.Vector3(player.x,deckTop+2.35,player.z),f);
  const wantShift=height/2-(topPad+avail/2);viewShift=motionReduced?wantShift:mix(viewShift,wantShift,f);
}
function applyViewShift(){if(Math.abs(viewShift)>.5)camera.setViewOffset(width,height,0,viewShift,width,height);else if(camera.view&&camera.view.enabled)camera.clearViewOffset();}
function updateCamera(dt){
  if(sheetOpen&&narrStop&&profile.narrCam){updateNarrationCamera(dt);applyViewShift();camera.position.copy(camState.eye);camera.lookAt(camState.target);camera.updateMatrixWorld();
    sun.position.set(player.x-14,26,player.z+10);sun.target.position.set(player.x,0,player.z);return;}
  viewShift=snapCam?0:mix(viewShift,0,1-Math.exp(-6*dt));applyViewShift();
  const showingFace=facePreviewUntil>elapsed&&!sheetOpen;
  if(finger&&moved)camState.yaw=finger.cameraYaw;
  else if(keyYaw!==null&&!pcMode)camState.yaw=keyYaw;
  else{const ideal=pcMode?pcYaw:player.heading+(showingFace?Math.PI:camState.orbit),delta=Math.atan2(Math.sin(ideal-camState.yaw),Math.cos(ideal-camState.yaw));camState.yaw+=snapCam?delta:delta*(1-Math.exp(-(showingFace?3.6:CONFIG.cameraYawReturn)*dt));}
  const yaw=camState.yaw,bx=Math.sin(yaw),bz=Math.cos(yaw);
  const tx=showingFace?player.x:player.x-bx*7.2-1.15,ty=showingFace?(pcMode?1.55:2.45):1.35,tz=showingFace?player.z:player.z-bz*7.2;
  const distance=showingFace?(pcMode?9.4:6.2):CONFIG.baseDistance*camState.zoom,camHeight=showingFace?(pcMode?3.1:4.2):CONFIG.baseHeight*camState.zoom;
  const k=showingFace?4.7:(motionReduced?1.7:CONFIG.cameraFollow),f=snapCam?1:1-Math.exp(-k*dt);
  camState.eye.lerp(tmpV.set(player.x+bx*distance,camHeight,player.z+bz*distance),f);
  camState.target.lerp(new THREE.Vector3(tx,ty,tz),f);
  camera.position.copy(camState.eye);camera.lookAt(camState.target);camera.updateMatrixWorld();
  sun.position.set(player.x-14,26,player.z+10);sun.target.position.set(player.x,0,player.z);snapCam=false;
}
// Toddling walk: short quick steps, a little bounce and side-to-side waddle, loose arms.
const STEP_CADENCE=3.6; // walk-cycle radians per world unit: ~5-6 footfalls per second at full speed
let walkBlend=0;
function animateCharacter(){
  const moving=player.speed>.25;
  walkBlend=smooth(walkBlend,clamp(player.speed/CONFIG.walkSpeed*1.6,0,1),10,1/60);
  const ph=player.walkPhase,w=walkBlend,s1=Math.sin(ph);
  walker.root.position.set(player.x,deckTop,player.z);walker.root.rotation.y=player.heading;
  // bounce twice per cycle (each footfall) + idle breathing
  walker.body.position.y=w*Math.abs(s1)*.07+(1-w)*Math.sin(elapsed*1.6)*.012;
  // waddle: lean onto the stepping foot, tiny yaw wiggle
  walker.body.rotation.z=w*s1*.09;walker.body.rotation.y=w*Math.sin(ph+.6)*.07;
  // short leg swing
  const legSwing=w*s1*.42;walker.legs[0].rotation.x=legSwing;walker.legs[1].rotation.x=-legSwing;walker.poseTrousers(legSwing);
  // loose arms: big swing opposite to legs, flare outward while walking, gentle idle sway
  for(let i=0;i<2;i++){const sd=i?1:-1,a=walker.arms[i];
    a.rotation.x=(i?1:-1)*legSwing*.95; // left arm opposite left leg
    a.rotation.z=sd*(.31+w*(.018+Math.abs(s1)*.018));}
  // head counter-balances the waddle
  walker.headG.rotation.z=-w*s1*.06+Math.sin(elapsed*.9)*.02;
  // face: current expression + an occasional blink on dot eyes
  if(elapsed>nextBlink){blinkUntil=elapsed+.13;nextBlink=elapsed+random(2.6,5.2);}
  walker.setFace(currentExpr(),blinkUntil>elapsed?1:0);
  // magpie: gentle hop, wing flutter and head tilt, always perched on the cap
  magpie.g.position.y=perchY+Math.abs(Math.sin(elapsed*2.7))*.02+(moving?Math.abs(Math.sin(player.walkPhase))*.015:0);
  const flap=Math.sin(elapsed*6.5)*.12+(moving?Math.sin(player.walkPhase*2)*.1:0);
  magpie.wings[0].rotation.z=-flap;magpie.wings[1].rotation.z=flap;
  magpie.headG.rotation.y=Math.sin(elapsed*.7)*.35;magpie.headG.rotation.z=Math.sin(elapsed*1.3)*.08;
  blobShadow.position.set(player.x,deckTop+.012,player.z);
}


// ---------- Walking exhibition frames (placeholders until student works are added) ----------
function exhibitTexture(no,img){const c=document.createElement('canvas');c.width=512;c.height=640;const g=c.getContext('2d');
  const grd=g.createLinearGradient(0,0,0,640);grd.addColorStop(0,'#f6f1e4');grd.addColorStop(1,'#e8efe2');g.fillStyle=grd;g.fillRect(0,0,512,640);
  g.strokeStyle='#cbd8c6';g.lineWidth=3;g.setLineDash([12,10]);g.strokeRect(40,40,432,430);g.setLineDash([]);
  g.fillStyle='#9fbfae';g.beginPath();g.ellipse(256,300,150,60,0,0,Math.PI*2);g.fill();g.fillStyle='#bcd2a8';g.beginPath();g.moveTo(80,250);g.quadraticCurveTo(170,140,260,240);g.quadraticCurveTo(350,130,440,250);g.closePath();g.fill();
  g.fillStyle='#4f7a62';g.font='800 34px "Apple SD Gothic Neo","Noto Sans KR",sans-serif';g.textAlign='center';g.fillText(String(no).padStart(2,'0'),256,120);
  g.font='700 30px "Apple SD Gothic Neo","Noto Sans KR",sans-serif';g.fillText(L('걷는 전시','Walking exhibition'),256,540);g.fillStyle='#7f9586';g.font='600 24px "Apple SD Gothic Neo","Noto Sans KR",sans-serif';g.fillText(L('작품을 기다리는 자리','Waiting for an artwork'),256,584);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;
  if(img){const im=new Image();im.onload=()=>{g.drawImage(im,40,40,432,430);t.needsUpdate=true;};im.src=img;}
  return t;}
{const wood=mat(0x8d6a4f),legGeo=new THREE.CylinderGeometry(.07,.08,2.6,8);
  for(const st of stops){const x=EXHIBIT[st.id];if(!x)continue;const d=Math.min(totalPath-1,st.d+7),o=outward(d,6),g=new THREE.Group();
    const board=new THREE.Mesh(new THREE.BoxGeometry(2.1,2.6,.12),wood);board.position.y=2.35;g.add(board);
    const art=new THREE.Mesh(new THREE.PlaneGeometry(1.86,2.32),new THREE.MeshStandardMaterial({map:exhibitTexture(x.no,x.img),roughness:.9}));art.position.set(0,2.35,.07);g.add(art);
    for(const sx of [-.8,.8]){const l=new THREE.Mesh(legGeo,wood);l.position.set(sx,1.05,-.05);g.add(l);}
    // angled toward walkers coming along the loop, so the artwork is seen before reaching it
    const fx=-o.nx*.62-o.p.dx*.78,fz=-o.nz*.62-o.p.dz*.78;g.position.set(o.x,-.3,o.z);g.rotation.y=Math.atan2(fx,fz);g.scale.setScalar(1.3);g.traverse(m=>{m.castShadow=true});scene.add(g);}}
// ---------- Postcard: a light keepsake of this walk (no character editor) ----------
// Choose expression, frame colour and one city-symbol stamp; the picture is made on this device only.
const PC_FRAMES=[[L('흰색','White'),'#ffffff'],[L('크림','Cream'),'#fbf6ea'],[L('연분홍','Pink'),'#f7dfe2'],[L('물빛','Lake blue'),'#dcedee'],[L('연두','Spring green'),'#e5eed6']];
const PC_STAMPS=[['none',L('없음','None')],['azalea',L('철쭉','Azalea')],['leaf',L('느티잎','Zelkova leaf')],['magpie',L('까치','Magpie')]];
const PC_EXPR=[['joy',L('기쁨','Joy')],['basic',L('기본','Calm')],['excited',L('신남','Excited')],['surprised',L('놀람','Surprised')],['focus',L('집중','Focused')]];
let pcYaw=0,pcMode=false,pcCapture=false,pcPlace='',pcOpts={expr:'joy',frame:1,stamp:'azalea'},pcPrevExpr=null;
function pcChips(list,key){return list.map(([v,l],i)=>`<button type="button" class="pc-chip${key==='frame'?' pc-swatch':''}" data-k="${key}" data-v="${key==='frame'?i:v}" ${key==='frame'?`style="--sw:${v}" aria-label="${L('테두리','Frame')} ${PC_FRAMES[i][0]}"`:''}>${key==='frame'?'':l}</button>`).join('');}
function pcSync(){for(const b of $('pcPanel').querySelectorAll('.pc-chip')){const on=String(pcOpts[b.dataset.k])===b.dataset.v;b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on));}forcedExpr=pcOpts.expr;}
function startPostcard(s){closeSheet();pcMode=true;document.body.classList.add('pc-on');
  // camera stands on the land side so the lake is behind the walker, who turns to face the camera
  {const o=outward(progressAt,1);pcYaw=Math.atan2(o.nx,o.nz);player.heading=player.targetHeading=Math.atan2(-o.nx,-o.nz);
   // stand near the middle of the deck (a step toward the water) so trees on the land side stay behind the camera
   player.x=o.p.x-o.nx*2.2;player.z=o.p.z-o.nz*2.2;player.vx=player.vz=player.speed=0;}pcPlace=s?s.name:L('백운호수','Baegun Lake');pcPrevExpr=forcedExpr;facePreviewUntil=elapsed+1e6;
  const P=$('pcPanel');P.innerHTML=`<div class="pc-head"><strong>${L('엽서 찍기','Make a postcard')}</strong><small>${esc(pcPlace)} · ${L('표정, 테두리, 스탬프만 골라요','Pick an expression, a frame and a stamp')}</small></div>
  <div class="pc-row"><span>${L('표정','Face')}</span><div class="pc-chips">${pcChips(PC_EXPR,'expr')}</div></div>
  <div class="pc-row"><span>${L('테두리','Frame')}</span><div class="pc-chips">${pcChips(PC_FRAMES.map(f=>[f[1],f[0]]),'frame')}</div></div>
  <div class="pc-row"><span>${L('스탬프','Stamp')}</span><div class="pc-chips">${pcChips(PC_STAMPS,'stamp')}</div></div>
  <div class="pc-actions"><button type="button" class="sheet-action secondary" id="pcCancel">${L('취소','Cancel')}</button><button type="button" class="sheet-action" id="pcShoot">${L('엽서 만들기','Make postcard')}</button></div>`;
  for(const b of P.querySelectorAll('.pc-chip'))b.onclick=()=>{pcOpts[b.dataset.k]=b.dataset.k==='frame'?+b.dataset.v:b.dataset.v;pcSync();};
  $('pcCancel').onclick=endPostcard;$('pcShoot').onclick=()=>{pcCapture=true;};P.hidden=false;pcSync();}
function endPostcard(){document.body.classList.remove('pc-on');pcMode=false;pcCapture=false;facePreviewUntil=0;forcedExpr=pcPrevExpr;$('pcPanel').hidden=true;}
function pcStamp(ctx,kind,x,y,r,ink){ctx.save();ctx.translate(x,y);ctx.rotate(-.18);ctx.strokeStyle=ink;ctx.lineWidth=5;ctx.setLineDash([10,7]);ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);
  ctx.fillStyle=ink;ctx.font=`800 ${r*(EN?.17:.24)}px "Apple SD Gothic Neo","Noto Sans KR",sans-serif`;ctx.textAlign='center';ctx.fillText(L('백운호수','BAEGUN LAKE'),0,r*.62);
  ctx.translate(0,-r*.12);
  if(kind==='azalea'){for(let i=0;i<5;i++){const a=i/5*Math.PI*2-Math.PI/2;ctx.fillStyle='#e57d9b';ctx.beginPath();ctx.ellipse(Math.cos(a)*r*.2,Math.sin(a)*r*.2,r*.17,r*.12,a,0,Math.PI*2);ctx.fill();}ctx.fillStyle='#f3cf5f';ctx.beginPath();ctx.arc(0,0,r*.08,0,Math.PI*2);ctx.fill();}
  if(kind==='leaf'){ctx.rotate(.6);ctx.fillStyle='#d9973f';ctx.beginPath();ctx.moveTo(0,-r*.4);ctx.bezierCurveTo(r*.3,-r*.2,r*.28,r*.15,0,r*.32);ctx.bezierCurveTo(-r*.28,r*.15,-r*.3,-r*.2,0,-r*.4);ctx.fill();ctx.strokeStyle='#a8682a';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(0,-r*.32);ctx.lineTo(0,r*.42);ctx.stroke();}
  if(kind==='magpie'){ctx.fillStyle='#24272b';ctx.beginPath();ctx.ellipse(0,0,r*.26,r*.17,-.2,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.arc(r*.24,-r*.12,r*.12,0,Math.PI*2);ctx.fill();
    ctx.beginPath();ctx.moveTo(-r*.2,r*.02);ctx.lineTo(-r*.52,r*.16);ctx.lineTo(-r*.48,r*.24);ctx.lineTo(-r*.16,r*.1);ctx.fill();ctx.fillStyle='#f3f1ec';ctx.beginPath();ctx.ellipse(r*.02,r*.06,r*.14,r*.08,-.2,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#6b6f75';ctx.beginPath();ctx.moveTo(r*.34,-r*.13);ctx.lineTo(r*.47,-r*.1);ctx.lineTo(r*.34,-r*.07);ctx.fill();}
  ctx.restore();}
function pcWrap(ctx,text,x,y,maxW,lh){let line='',yy=y;for(const ch of text){const t=line+ch;if(ctx.measureText(t).width>maxW&&line){ctx.fillText(line,x,yy);line=ch;yy+=lh;}else line=t;}ctx.fillText(line,x,yy);return yy;}
function composePostcard(){
  const W=1080,H=1350,c=document.createElement('canvas');c.width=W;c.height=H;const ctx=c.getContext('2d');const frame=PC_FRAMES[pcOpts.frame][1],ink='#2f5a45';
  ctx.fillStyle=frame;ctx.fillRect(0,0,W,H);
  // photo: centre crop of the 3D view around the character (face camera keeps the walker in the middle)
  const src=renderer.domElement,sw=src.width,sh=src.height,pw=960,ph=900,ratio=ph/pw;let cw=Math.min(sw,sh/ratio*.92),ch=cw*ratio;const cx=(sw-cw)/2,cy=clamp(sh*.33-ch/2,0,sh-ch);
  ctx.save();const rx=60,ry=60,rr=36;ctx.beginPath();if(ctx.roundRect)ctx.roundRect(rx,ry,pw,ph,rr);else ctx.rect(rx,ry,pw,ph);ctx.clip();ctx.fillStyle='#cfe3d8';ctx.fillRect(rx,ry,pw,ph);ctx.drawImage(src,cx,cy,cw,ch,rx,ry,pw,ph);ctx.restore();
  if(pcOpts.stamp!=='none')pcStamp(ctx,pcOpts.stamp,W-170,190,92,ink);
  const F='"Apple SD Gothic Neo","Noto Sans KR",sans-serif';ctx.textAlign='left';
  ctx.fillStyle='#6f9a82';ctx.font=`800 30px ${F}`;ctx.fillText(L('놀러왕, 의왕!  ·  JOY UIWANG','JOY UIWANG  ·  Come play in Uiwang!'),64,1030);
  ctx.fillStyle=ink;ctx.font=`850 54px ${F}`;let y=EN?(()=>{let yy=1102,line='';for(const w of `${profile.nickname}’s walk around Baegun Lake`.split(' ')){const t=line?line+' '+w:w;if(ctx.measureText(t).width>W-128&&line){ctx.fillText(line,64,yy);line=w;yy+=64;}else line=t;}ctx.fillText(line,64,yy);return yy;})():pcWrap(ctx,`${profile.nickname}의 백운호수 산책`,64,1102,W-128,64);
  const d=new Date(),date=EN?d.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}):`${d.getFullYear()}. ${d.getMonth()+1}. ${d.getDate()}.`,met=stops.filter(st=>visited.has(st.id)).length;
  ctx.fillStyle='#55705f';ctx.font=`650 32px ${F}`;ctx.fillText(`${pcPlace}  ·  ${date}${met?L(`  ·  만난 이야기 ${met}개`,`  ·  ${met} ${met>1?'stories':'story'} found`):''}`,64,y+58);
  ctx.fillStyle='#7f9586';ctx.font=`700 26px ${F}`;ctx.fillText(L('먼저 걸어보고, 진짜 놀러왕!','Walk it here first, then come for real!'),64,H-48);ctx.textAlign='right';ctx.fillText(L('의왕 백운호수','Baegun Lake, Uiwang'),W-64,H-48);
  const url=c.toDataURL('image/png');endPostcard();
  const file=`noleowang-postcard-${d.getMonth()+1}${String(d.getDate()).padStart(2,'0')}.png`;
  openSheet(L('엽서가 만들어졌어요','Your postcard is ready'),'JOY UIWANG · POSTCARD',`<img class="pc-result" src="${url}" alt="${L(esc(profile.nickname)+'의 백운호수 산책 엽서',esc(profile.nickname)+'’s Baegun Lake postcard')}"><p class="sheet-lead">${L('이 기기에서만 만들어졌어요. 저장하거나 친구에게 보내 백운호수를 소개해 보세요.','Made on this device only. Save it or send it to a friend to share Baegun Lake.')}</p><div><a class="sheet-action" id="pcSave" href="${url}" download="${file}">${L('이미지 저장','Save image')}</a>${navigator.canShare?`<button class="sheet-action secondary" id="pcShare">${L('공유하기','Share')}</button>`:''}<button class="sheet-action secondary" id="pcAgain">${L('다시 찍기','Retake')}</button></div>`);
  $('pcAgain').onclick=()=>startPostcard({name:pcPlace});
  const sh2=$('pcShare');if(sh2)sh2.onclick=async()=>{try{const blob=await (await fetch(url)).blob(),f=new File([blob],file,{type:'image/png'});if(navigator.canShare({files:[f]}))await navigator.share({files:[f],title:L('놀러왕 · 백운호수 산책 엽서','JOY UIWANG · Baegun Lake postcard'),text:L('먼저 걸어보고, 진짜 놀러왕!','Walk it here first, then come for real!')});else toast(L('이 기기에서는 이미지 저장을 이용해 주세요','Please use Save image on this device'));}catch(e){}};
  react('joy',2);}

function frame(now){if(!running)return;let dt=clamp((now-lastTime)/1000,0,.095);lastTime=now;elapsed+=dt;updateMusic();update(dt);updateCamera(dt);animateCharacter();
  waterUniforms.u_time.value=elapsed;for(let i=0;i<5;i++){const r=ripples[i];if(r)rippleUniform[i].set(r.x,r.z,r.t);else rippleUniform[i].set(0,0,-1000);}
  renderer.render(scene,camera);if(pcCapture){pcCapture=false;composePostcard();}if(started&&!sheetOpen&&!pcMode)updateLabels();else if(pcMode)labels.forEach(l=>l.hidden=true);updateNameTag();requestAnimationFrame(frame);}
requestAnimationFrame(frame);
if('serviceWorker' in navigator&&location.protocol!=='file:')addEventListener('load',()=>navigator.serviceWorker.register('./sw.js',{scope:'./'}).catch(err=>console.warn('PWA',err)));
// Diagnostics for test automation. No remote calls or analytics.
window.__JOY_UIWANG_TEST__={getZone:()=>{const z=zoneMix(progressAt);return {zone:z.zone.id,mix:Object.fromEntries(Object.entries(z.mix).map(([k,v])=>[k,+v.toFixed(3)])),layers:audio?{wind:+audio.ambient.gain.value.toFixed(3),water:+audio.water.g.gain.value.toFixed(3),stream:+audio.stream.g.gain.value.toFixed(3),road:+audio.road.g.gain.value.toFixed(3)}:null}},getSound:()=>({prefs:{...sound},context:audio?audio.ctx.state:'none',buses:audio?Object.fromEntries(Object.entries(audio.buses).map(([k,g])=>[k,+g.gain.value.toFixed(3)])):null,notesScheduled:audio?audio.noteIndex:0}),
  walkTo:d=>{const p=samplePath(((d%totalPath)+totalPath)%totalPath);player.x=p.x;player.z=p.z;progressUpdate();return {lap:lapCount,lapDist:+lapDist.toFixed(1),progress:+cachedProgress.toFixed(3),at:+progressAt.toFixed(1)}},getState:()=>({lap:lapCount,lapDist:+lapDist.toFixed(1),discoveryRange:DISCOVERY_RANGE,visiblePins:labels.filter(el=>!el.hidden).map(el=>({id:el.dataset.point,behind:el.classList.contains('is-behind')})),facePreview:facePreviewUntil>elapsed,started,position:{x:player.x,z:player.z},heading:player.heading,velocity:{x:player.vx,z:player.vz},cameraYaw:camState.yaw,dragging:!!finger,speed:player.speed,progress:cachedProgress,ripples:ripples.length,visited:[...visited],walkwayWidth:WALKWAY.width,walkableHalfWidth:WALKWAY.width*.5-WALKWAY.edgeGap,roadviewVerified:ROADVIEW_VERIFIED,renderTriangles:renderer.info.render.triangles,drawCalls:renderer.info.render.calls}),
  getPose:()=>({legL:+walker.legs[0].rotation.x.toFixed(3),legR:+walker.legs[1].rotation.x.toFixed(3),armL:+walker.arms[0].rotation.x.toFixed(3),armR:+walker.arms[1].rotation.x.toFixed(3),armOutL:+walker.arms[0].rotation.z.toFixed(3),armOutR:+walker.arms[1].rotation.z.toFixed(3),waddle:+walker.body.rotation.z.toFixed(3),bounce:+walker.body.position.y.toFixed(3),phase:+player.walkPhase.toFixed(2)}),
  getBounds:()=>({width,height,dpr:renderer.getPixelRatio()}),showFace:(sec=5)=>{facePreviewUntil=elapsed+sec},setExpression:n=>{forcedExpr=n||null},setSeason:k=>{profile.season=k;applyOutfit()},
  startPostcard:n=>startPostcard(stops.find(x=>x.id===n)||stops[0]),shootPostcard:()=>{pcCapture=true},getCharacter:()=>({expression:currentExpr(),season:activeSeason(),profile:{...profile},narration:!!(sheetOpen&&narrStop&&profile.narrCam),viewShift:+viewShift.toFixed(1),nameTag:nameTag.hidden?null:{text:nameTag.textContent,left:nameTag.style.left,top:nameTag.style.top},perchY}),showInfo:()=>openStop(stops[0]),
  setPosition:d=>{let p=samplePath(d);player.x=p.x;player.z=p.z;player.heading=Math.atan2(-p.dx,-p.dz);player.targetHeading=player.heading;player.vx=0;player.vz=0;player.speed=0;camState.yaw=player.heading;progressAt=clamp(d,0,totalPath);lapDist=progressAt;progressUpdate()}};
}
main();
