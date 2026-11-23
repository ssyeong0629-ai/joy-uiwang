/* 놀러왕 · JOY UIWANG v0.4.9 — Three.js mini-world, made for portrait phones.
   Tourism-inspired miniature, NOT an exact 3D survey or route navigation map.
   All meshes, sounds and UI graphics are generated in this project (no external models,
   images or audio files). Three.js (MIT) is bundled locally in ../vendor/. */
import * as THREE from '../vendor/three.module.min.js';
import {makeCharacter,SEASONS,seasonForDate,CAP_TOP} from './character.js';

function main(){
const $=id=>document.getElementById(id);
const canvas=$('world'), cover=$('startCover'), hint=$('hint');
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
const CONFIG={walkSpeed:4.8,walkAcceleration:10.5,stopDamping:13.5,turnSmoothing:12,tapThreshold:12,dragMax:90,cameraYawReturn:2.1,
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
scene.fog=new THREE.Fog(0xd8e8dc,48,175);
const camera=new THREE.PerspectiveCamera(CONFIG.fieldOfView,1,.1,450);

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

// ---------- Route (illustrative, NOT digitized from a road view) ----------
const ROADVIEW_VERIFIED=false;
const routeControls=[[9.8,40],[9.6,29],[9.1,19],[10.1,10],[11.7,0],[12.8,-12],[13,-24],[11.5,-35],[9,-46],[6,-57],[4.5,-70]];
function curvePoint(a,b,c,d,t){const t2=t*t,t3=t2*t;return [0,1].map(i=>.5*((2*b[i])+(-a[i]+c[i])*t+(2*a[i]-5*b[i]+4*c[i]-d[i])*t2+(-a[i]+3*b[i]-3*c[i]+d[i])*t3));}
const route=[];
for(let i=0;i<routeControls.length-1;i++){const a=routeControls[Math.max(0,i-1)],b=routeControls[i],c=routeControls[i+1],d=routeControls[Math.min(routeControls.length-1,i+2)];for(let s=0;s<8;s++)route.push(curvePoint(a,b,c,d,s/8));}
route.push(routeControls[routeControls.length-1]);
const path=[];let totalPath=0;path.push({x:route[0][0],z:route[0][1],d:0});
for(let i=1;i<route.length;i++){const A=route[i-1],B=route[i],L=len2(B[0]-A[0],B[1]-A[1]);totalPath+=L;path.push({x:B[0],z:B[1],d:totalPath});}
function samplePath(d){d=clamp(d,0,totalPath);let i=1;while(i<path.length-1&&d>path[i].d)i++;const a=path[i-1],b=path[i],t=(d-a.d)/(b.d-a.d);let dx=b.x-a.x,dz=b.z-a.z,l=len2(dx,dz);return {x:mix(a.x,b.x,t),z:mix(a.z,b.z,t),dx:dx/l,dz:dz/l};}
function distanceToPath(x,z){let best=Infinity,at=0;for(let i=1;i<path.length;i++){const a=path[i-1],b=path[i],dx=b.x-a.x,dz=b.z-a.z,L2=dx*dx+dz*dz,t=clamp(((x-a.x)*dx+(z-a.z)*dz)/L2,0,1);let dist=Math.hypot(x-(a.x+dx*t),z-(a.z+dz*t));if(dist<best){best=dist;at=mix(a.d,b.d,t)}}return {distance:best,at};}
function makeLake(){const pts=[];for(let i=0;i<72;i++){const a=i/72*Math.PI*2,noise=.93+.07*Math.sin(a*3+1)+.04*Math.sin(a*7+.7);pts.push([-43+53*Math.cos(a)*noise,-17+63*Math.sin(a)*noise]);}return pts;}
const lake=makeLake();
function insideLake(x,z){let inside=false;for(let i=0,j=lake.length-1;i<lake.length;j=i++){let A=lake[i],B=lake[j];if(((A[1]>z)!==(B[1]>z))&&(x<(B[0]-A[0])*(z-A[1])/(B[1]-A[1])+A[0]))inside=!inside;}return inside;}

// ---------- Ground, shore, hills ----------
{
  const g=new THREE.PlaneGeometry(340,360,48,48);g.rotateX(-Math.PI/2);g.translate(-8,-.59,-18);
  const col=[],base=new THREE.Color(0xb3c9a0),c=new THREE.Color();
  for(let i=0;i<g.attributes.position.count;i++){const x=g.attributes.position.getX(i),z=g.attributes.position.getZ(i);const k=.97+.035*Math.sin(x*.07)*Math.cos(z*.06)+.02*Math.sin(x*.21+z*.13);c.copy(base).multiplyScalar(k);col.push(c.r,c.g,c.b);}
  g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
  const ground=new THREE.Mesh(g,mat(0xffffff,{vertexColors:true}));ground.receiveShadow=true;scene.add(ground);
  // Sandy shore band hugging the lake outline.
  const pos=[];for(let i=0;i<lake.length;i++){const a=lake[i],b=lake[(i+1)%lake.length],s=1.035,ax=-43+(a[0]+43)*s,az=-17+(a[1]+17)*s,bx=-43+(b[0]+43)*s,bz=-17+(b[1]+17)*s;
    pos.push(ax,-.32,az, bx,-.32,bz, b[0],-.12,b[1],  ax,-.32,az, b[0],-.12,b[1], a[0],-.12,a[1]);}
  const sg=new THREE.BufferGeometry();sg.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));sg.computeVertexNormals();
  const shore=new THREE.Mesh(sg,mat(0xdccfa8,{side:THREE.DoubleSide}));shore.receiveShadow=true;scene.add(shore);
  // Distant rounded hills (instanced, smooth).
  const hillGeo=new THREE.SphereGeometry(1,28,18),hills=[];
  for(let i=0;i<24;i++)hills.push([-145+i*13+random(-4,4),random(1,3),-121+random(-18,18),random(16,23),random(9,19),random(15,24),[0x7d9f8c,0x91af93,0xa1b798,0x7f9e82][i%4]]);
  for(let i=0;i<14;i++)hills.push([32+random(0,70),random(1,3),-90+i*13,random(8,17),random(6,12),random(10,17),i%2?0x8cb092:0x9ebda0]);
  const hm=new THREE.InstancedMesh(hillGeo,mat(0xffffff),hills.length),m4=new THREE.Matrix4(),q=new THREE.Quaternion();
  hills.forEach((h,i)=>{m4.compose(new THREE.Vector3(h[0],h[1],h[2]),q,new THREE.Vector3(h[3],h[4],h[5]));hm.setMatrixAt(i,m4);hm.setColorAt(i,new THREE.Color(h[6]));});
  scene.add(hm);
}

// ---------- Water with touch ripples ----------
const rippleUniform=Array.from({length:5},()=>new THREE.Vector3(0,0,-1000));
const waterUniforms={u_time:{value:0},u_ripples:{value:rippleUniform}};
{
  const pos=[];for(let i=0;i<lake.length;i++){const a=lake[i],b=lake[(i+1)%lake.length];pos.push(-43,-.09,-17, b[0],-.09,b[1], a[0],-.09,a[1]);}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  const m=new THREE.ShaderMaterial({uniforms:waterUniforms,transparent:true,depthWrite:false,
    vertexShader:`varying vec3 vW;void main(){vW=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 vW;uniform float u_time;uniform vec3 u_ripples[5];
void main(){float sw=sin(vW.x*.37+u_time*.86)*sin(vW.z*.19-u_time*.55);float shimmer=sin(vW.x*.88+vW.z*.25+u_time*.70);
vec3 col=vec3(.50,.77,.74)+vec3(sw*.018+shimmer*.012);
float r=0.;for(int i=0;i<5;i++){float age=u_time-u_ripples[i].z;if(age>0.&&age<4.5){float d=length(vW.xz-u_ripples[i].xy);
float ring=exp(-pow((d-age*4.2)/.44,2.));float ring2=exp(-pow((d-age*4.2+1.6)/.39,2.));r+=(.32*ring+.13*ring2)*(1.-age/4.5);}}
col=mix(col,vec3(.93,.98,.90),clamp(r,0.,.7));gl_FragColor=vec4(col,.94);}`});
  const water=new THREE.Mesh(g,m);water.renderOrder=1;scene.add(water);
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
    const pts=[];for(let d=0;d<=totalPath;d+=1.2){const p=samplePath(d);pts.push(new THREE.Vector3(p.x-p.dz*off*side,0,p.z+p.dx*off*side));}
    for(const [y,r,color] of [[1.68,.085,0x94765d],[1.22,.055,0xb48c6a]]){
      const curve=new THREE.CatmullRomCurve3(pts.map(v=>new THREE.Vector3(v.x,y,v.z)));
      const tube=new THREE.Mesh(new THREE.TubeGeometry(curve,Math.round(totalPath*1.5),r,8,false),mat(color,{roughness:.8}));tube.castShadow=false;scene.add(tube);
    }
  }
  const postGeo=new THREE.CylinderGeometry(.1,.12,1.05,12),capGeo=new THREE.SphereGeometry(.13,14,10);
  const posts=[];for(let d=0;d<=totalPath;d+=3.3){const p=samplePath(d);for(const side of [-1,1])posts.push([p.x-p.dz*off*side,p.z+p.dx*off*side]);}
  const pm=new THREE.InstancedMesh(postGeo,mat(0x936e56),posts.length),cm=new THREE.InstancedMesh(capGeo,mat(0x9a7459),posts.length),m4=new THREE.Matrix4();
  posts.forEach((p,i)=>{m4.makeTranslation(p[0],deckTop+.52,p[1]);pm.setMatrixAt(i,m4);m4.makeTranslation(p[0],deckTop+1.1,p[1]);cm.setMatrixAt(i,m4);});
  scene.add(pm,cm);
}

// ---------- Foliage (instanced, smooth) ----------
{
  const trees=[];
  for(let i=0;i<115;i++){let z=random(-105,80),p=samplePath(clamp((40-z)*.9,0,totalPath)),x=p.x+random(7.2,35);if(insideLake(x,z)||Math.hypot(x-10,z-40)<6)continue;trees.push([x,z,random(.72,1.8),i%5]);}
  for(let i=0;i<65;i++){let x=random(-115,-78),z=random(-90,46);if(insideLake(x,z))continue;trees.push([x,z,random(.8,1.7),i%5]);}
  const pal=[0x6b9878,0x85aa83,0x8db58c,0x608d73,0xa1b79b];
  const trunk=new THREE.InstancedMesh(new THREE.CylinderGeometry(.14,.23,1.9,10),mat(0x9c8065),trees.length);
  const blob=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,2),mat(0xffffff,{roughness:.9}),trees.length*3);
  const m4=new THREE.Matrix4(),q=new THREE.Quaternion(),v=new THREE.Vector3(),s=new THREE.Vector3();
  trees.forEach(([x,z,k,h],i)=>{m4.compose(v.set(x,-.3+.95*k,z),q,s.set(k,k,k));trunk.setMatrixAt(i,m4);
    const parts=[[0,2.1,0,.95,1.2,.95,h+5],[-.52,1.95,-.18,.71,.82,.69,h+1],[.44,2.25,.1,.68,.87,.74,h+2]];
    parts.forEach((b,j)=>{m4.compose(v.set(x+b[0]*k,b[1]*k,z+b[2]*k),q,s.set(b[3]*k,b[4]*k,b[5]*k));blob.setMatrixAt(i*3+j,m4);blob.setColorAt(i*3+j,new THREE.Color(pal[b[6]%5]));});});
  scene.add(trunk,blob);
  const bushes=[];for(let i=0;i<65;i++){let z=random(-92,75),p=samplePath(clamp((40-z)*.93,0,totalPath)),x=p.x+random(6.7,20);if(insideLake(x,z))continue;bushes.push([x,z,random(.4,.8),random(.24,.42),random(.4,.7),[0x9dbb85,0x8eae81,0xc5cca1][i%3]]);}
  const bm=new THREE.InstancedMesh(new THREE.SphereGeometry(1,16,10),mat(0xffffff,{roughness:.9}),bushes.length);
  bushes.forEach((b,i)=>{m4.compose(v.set(b[0],.02,b[1]),q,s.set(b[2],b[3],b[4]));bm.setMatrixAt(i,m4);bm.setColorAt(i,new THREE.Color(b[5]));});scene.add(bm);
  const flowers=[];for(let i=0;i<80;i++){const z=random(-79,58),p=samplePath(clamp(40-z,0,totalPath));let x=p.x+random(6.5,21);if(insideLake(x,z))continue;flowers.push([x,z,random(.2,.6),[0xf0d49e,0xf1e1d1,0xe8b9a3,0xdce5be][i%4]]);}
  const stem=new THREE.InstancedMesh(new THREE.CylinderGeometry(.03,.05,1,6),mat(0x719c70),flowers.length),head=new THREE.InstancedMesh(new THREE.SphereGeometry(.15,12,8),mat(0xffffff),flowers.length);
  flowers.forEach((f,i)=>{m4.compose(v.set(f[0],-.28+f[2]/2,f[1]),q,s.set(1,f[2],1));stem.setMatrixAt(i,m4);m4.makeTranslation(f[0],-.28+f[2],f[1]);head.setMatrixAt(i,m4);head.setColorAt(i,new THREE.Color(f[3]));});
  scene.add(stem,head);
  // Landmark pin bases on the deck.
  for(const [d,shade] of [[14,0xdec58e],[49,0xdec58e],[85,0xa4d8c7],[totalPath-3,0xe4c693]]){const p=samplePath(d);const b=new THREE.Mesh(new THREE.CylinderGeometry(.26,.28,.06,24),mat(shade));b.position.set(p.x,deckTop+.03,p.z);scene.add(b);}
}

// ---------- The walker + magpie: approved 3D design (scripts/character.js, 시안 v2) ----------
// The model is rebuilt whenever the season changes; animation drives body/legs/arms/headG/magpie.
const SEASON_ORDER=['auto','spring','summer','autumn','winter'];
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
function suggestNick(prev=''){let n='';for(let i=0;i<8&&(!n||n===prev);i++)n=pick(NICK_ADJ)+' '+pick(NICK_NOUN);return n;}
function checkNick(raw){const v=String(raw||'').replace(/\s+/g,' ').trim();
  if(v.length<2)return {ok:false,msg:'2자 이상으로 적어 주세요'};
  if(v.length>12)return {ok:false,msg:'12자 이하로 적어 주세요'};
  if(!/^[가-힣A-Za-z0-9 ]+$/.test(v))return {ok:false,msg:'한글(완성된 글자)·영문·숫자·띄어쓰기만 쓸 수 있어요'};
  const plain=v.replace(/\s/g,'').toLowerCase();if(NICK_BLOCKED.some(w=>plain.includes(w)))return {ok:false,msg:'다른 이름을 써 주세요'};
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
const STOP_REACTION={intro:['joy',2.6],deck:['joy',2.6],water:['surprised',2.2],finish:['excited',4.5]};
const blobShadow=new THREE.Mesh(new THREE.CircleGeometry(.75,32),new THREE.MeshBasicMaterial({color:0x5f7f62,transparent:true,opacity:.18,depthWrite:false}));
blobShadow.rotation.x=-Math.PI/2;scene.add(blobShadow);

// ---------- State ----------
const camState={eye:new THREE.Vector3(10,8,56),target:new THREE.Vector3(10,1,17),orbit:0,zoom:1,yaw:0};
const startPt=samplePath(3);let player={x:startPt.x,z:startPt.z,heading:0,targetHeading:0,speed:0,vx:0,vz:0,walkPhase:0,walked:0};
let pointer=new Map(),finger=null,moved=false,twoFinger={active:false,dist:0,cx:0};
let facePreviewUntil=0; // face camera kept for the future narration view; no public button
const ripples=[];const visited=new Set();let cachedProgress=0;
const stops=[{id:'intro',name:'호수 이야기',d:15,body:'백운호수는 1953년 준공된 인공호수입니다. 농업용수를 공급하던 저수지에서 지금은 의왕의 대표적인 산책 명소로 알려졌어요.',detail:'백운산과 청계산의 풍경을 감상할 수 있으며, 호수 주변에 산책로와 식음 공간이 조성되어 있습니다.',link:'https://www.uiwang.go.kr/culture/UWTOURSEE0106'},
{id:'deck',name:'수변 산책로',d:48,body:'호수 가장자리를 따라 이어진 생태탐방로는 나무 데크를 중심으로 조성되어 있습니다. 의왕시는 2023년 단절된 500m 구간을 연결하면서 전체 탐방로를 약 2.9km로 연장했습니다.',detail:'여기 보이는 미니어처 산책로는 실제 구간을 축척대로 복제한 것이 아니라, 해당 장소의 특징을 압축해 표현한 모습입니다.',link:'https://www.uiwang.go.kr/UWKORINFO0201/6981387/?curPage=106'},
{id:'water',name:'호수의 물결',d:84,body:'잠깐 걸음을 멈추고 호수 표면을 터치해 보세요. 손끝에서 시작된 동그란 파문이 물 위로 퍼집니다.',detail:'실제 수면 상태를 재현한 물리 시뮬레이션이 아니라, 백운호수의 고요함을 느끼기 위한 작은 인터랙티브 연출입니다.',link:'https://www.uiwang.go.kr/culture/UWTOURSEE0106'},
{id:'finish',name:'작은 산책의 끝',d:totalPath-2,body:'백운호수에서의 작은 가상 산책을 마쳤습니다. 직접 찾아가면 화면 너머의 풍경과는 또 다른 계절, 소리와 빛을 만날 수 있습니다.',detail:'이 앱은 실제 길찾기용 지도가 아닙니다. 현장 이동 시에는 공식 관광 정보와 지도 서비스를 이용해 주세요.',link:'https://www.uiwang.go.kr/culture/UWTOURSEE0106'}];
const labels=[...document.querySelectorAll('.point-label')];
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
    if(!started||sheetOpen||dist>DISCOVERY_RANGE)continue;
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
  if(!started||sheetOpen||!profile.showName){nameTag.hidden=true;return;}
  const sc=cssScreen(player.x,deckTop+3.95,player.z);
  if(!sc||sc.y<70){nameTag.hidden=true;return;}
  if(nameTag.textContent!==profile.nickname)nameTag.textContent=profile.nickname;
  nameTag.style.left=sc.x+'px';nameTag.style.top=sc.y+'px';nameTag.hidden=false;
}
function progressUpdate(){let near=distanceToPath(player.x,player.z);cachedProgress=Math.max(cachedProgress,near.at/totalPath);$('progressFill').style.width=(cachedProgress*100).toFixed(1)+'%';
 let n=Math.min(3,Math.max(1,Math.floor(cachedProgress*3)+1));$('stageLabel').textContent=`작은 산책 · 0${n}`;
 $('progressText').textContent=cachedProgress>.94?'도착까지 조금만 더':'천천히 둘러보세요';
 for(const s of stops){let p=samplePath(s.d);let dist=Math.hypot(player.x-p.x,player.z-p.z);if(dist<4.2&&!visited.has(s.id)){visited.add(s.id);if(s.id==='finish'){toast('백운호수 산책을 마쳤어요');react('excited',3);setTimeout(()=>{if(!sheetOpen)openStop(s)},900)}else{toast(s.name+'에 도착했어요');react('joy',2.2);}}}
}
function openStop(s){if(!s)return;visited.add(s.id);openSheet(s.name,'JOY UIWANG · 발견한 이야기',`<p class="sheet-lead">${s.body}</p><p>${s.detail}</p><span class="info-tag">의왕시 공식 자료 참고</span><span class="info-tag">미니어처 체험</span><div><button class="sheet-action" id="listenBtn">▶ 해설 듣기</button><button class="sheet-action secondary" id="stopSpeechBtn">■ 해설 정지</button></div>${s.id==='finish'?'<div class="visit-link"><a class="sheet-action" target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/search/?api=1&amp;query=%EB%B0%B1%EC%9A%B4%ED%98%B8%EC%88%98%20%EC%9D%98%EC%99%95">실제 백운호수 지도 열기 ↗</a></div>':''}<p class="credit">정보 출처: <a target="_blank" rel="noopener noreferrer" href="${s.link}">의왕시 공식 자료 확인 ↗</a></p>`);
  $('listenBtn').onclick=()=>speak(s.body+' '+s.detail);$('stopSpeechBtn').onclick=()=>stopSpeak();
  narrStop=s;const r=STOP_REACTION[s.id]||['joy',2.4];react(r[0],r[1]);
  const narr=profile.narrCam;$('sheet').classList.toggle('narrate',narr);$('shade').classList.toggle('narrate',narr);}
function openSheet(title,eyebrow,html){stopSpeak();narrStop=null;$('sheet').classList.remove('narrate');$('shade').classList.remove('narrate');sheetOpen=true;labels.forEach(l=>l.hidden=true);finger=null;player.speed=0;player.vx=0;player.vz=0;pointer.clear();$('sheetTitle').textContent=title;$('sheetEyebrow').textContent=eyebrow;$('sheetBody').innerHTML=html;$('sheetBody').scrollTop=0;$('shade').hidden=false;$('sheet').hidden=false;}
function closeSheet(){stopSpeak();if(narrStop&&profile.narrCam&&motionReduced)snapCam=true;narrStop=null;$('sheet').classList.remove('narrate');$('shade').classList.remove('narrate');sheetOpen=false;$('shade').hidden=true;$('sheet').hidden=true;}
$('closeSheet').onclick=closeSheet;$('shade').onclick=closeSheet;window.addEventListener('keydown',e=>{if(e.key==='Escape'&&sheetOpen)closeSheet();});
let motionReduced=reduceMotion,lowPower=false,largeText=false;
function openPlace(){openSheet('놀러왕 · 백운호수','JOY UIWANG · ABOUT',`<p class="sheet-lead">의왕 백운호수의 특징에서 영감을 받은, 작은 미니어처 산책 공간입니다.</p>
<p>실제 공간과 1:1로 일치하는 지형도나 길찾기 서비스는 아니에요. 현재는 직접 촬영한 사진 없이 만들어진 <strong>체험용 첫 프로토타입</strong>입니다.</p>
<h3>조작 안내</h3><ul><li>화면을 누른 채 <strong>원하는 방향으로 드래그</strong>하면 그 방향으로 걸어요.</li><li>위·아래·좌·우 및 대각선으로 자유롭게 이동해요. 캐릭터는 자동으로 이동 방향을 바라봐요.</li><li>손가락을 떼면 부드럽게 멈춰요.</li><li>두 손가락으로 시점을 돌리거나 확대해요.</li><li>호수 표면을 짧게 터치해 물결을 만들어 보세요.</li></ul>
<h3>내 캐릭터</h3>
<div class="setting-row stack"><div class="grow"><strong>닉네임</strong><small>형용사와 자연물을 엮어 자동으로 제안해요. 직접 고쳐도 돼요 (2–12자, 이 기기에만 저장).</small>
<div class="nick-edit"><input id="nickInput" type="text" maxlength="12" autocomplete="off" spellcheck="false" enterkeyhint="done" value="${esc(profile.nickname)}" aria-label="닉네임" aria-describedby="nickMsg"><button id="nickDice" type="button" class="nick-btn">다시 제안</button><button id="nickSave" type="button" class="nick-btn primary">저장</button></div><small id="nickMsg" class="nick-msg" aria-live="polite"></small></div></div>
<div class="setting-row"><div><strong>이름표 표시</strong><small>내 캐릭터 머리 위에 닉네임 보이기</small></div><button id="nameSwitch" class="switch ${profile.showName?'on':''}" role="switch" aria-checked="${profile.showName}" aria-label="이름표 표시"></button></div>
<div class="setting-row stack"><div class="grow"><strong>계절 옷</strong><small id="seasonNow"></small><div class="seg" role="radiogroup" aria-label="계절 옷">${SEASON_ORDER.map(k=>`<button type="button" role="radio" data-season="${k}">${k==='auto'?'자동':SEASONS[k].label}</button>`).join('')}</div></div></div>
<div class="setting-row"><div><strong>해설 카메라</strong><small>이야기를 열면 캐릭터 얼굴과 풍경이 함께 보이도록 시점을 돌려요. 움직임 줄이기를 켜면 돌지 않고 바로 바뀌어요.</small></div><button id="narrSwitch" class="switch ${profile.narrCam?'on':''}" role="switch" aria-checked="${profile.narrCam}" aria-label="해설 카메라"></button></div>
<h3>나에게 맞게 설정</h3>
<div class="setting-row"><div><strong>환경음</strong><small>바람 소리와 가끔 들리는 새소리 (브라우저 합성음)</small></div><button id="ambientSwitch" class="switch ${sound.ambient?'on':''}" role="switch" aria-checked="${sound.ambient}" aria-label="환경음 켜기 또는 끄기"></button></div>
<div class="vol-row ${sound.ambient?'':'off'}" id="ambientVolRow"><label for="ambientVol">환경음 크기</label><input type="range" id="ambientVol" min="0" max="100" step="5" value="${sound.ambientVol}" aria-valuetext="${sound.ambientVol}퍼센트"><output id="ambientVolOut">${sound.ambientVol}</output></div>
<div class="setting-row"><div><strong>배경음</strong><small>잔잔한 배경 음악 (브라우저 합성음)</small></div><button id="musicSwitch" class="switch ${sound.music?'on':''}" role="switch" aria-checked="${sound.music}" aria-label="배경음 켜기 또는 끄기"></button></div>
<div class="vol-row ${sound.music?'':'off'}" id="musicVolRow"><label for="musicVol">배경음 크기</label><input type="range" id="musicVol" min="0" max="100" step="5" value="${sound.musicVol}" aria-valuetext="${sound.musicVol}퍼센트"><output id="musicVolOut">${sound.musicVol}</output></div>
<div class="setting-row"><div><strong>효과음</strong><small>발걸음·물결 터치 소리</small></div><button id="sfxSwitch" class="switch ${sound.sfx?'on':''}" role="switch" aria-checked="${sound.sfx}" aria-label="효과음 켜기 또는 끄기"></button></div>
<div class="setting-row"><div><strong>움직임 줄이기</strong><small>카메라 추적을 더 부드럽게 유지</small></div><button id="motionSwitch" class="switch ${motionReduced?'on':''}" role="switch" aria-checked="${motionReduced}" aria-label="움직임 줄이기"></button></div>
<div class="setting-row"><div><strong>경량 화면</strong><small>고해상도 렌더링과 그림자 끄기</small></div><button id="lightSwitch" class="switch ${lowPower?'on':''}" role="switch" aria-checked="${lowPower}" aria-label="경량 화면 설정"></button></div>
<div class="setting-row"><div><strong>큰 글씨로 보기</strong><small>관광 해설과 안내 글자 확대</small></div><button id="typeSwitch" class="switch ${largeText?'on':''}" role="switch" aria-checked="${largeText}" aria-label="큰 글씨 설정"></button></div>
<p class="credit">놀러왕 v0.4.9 · 머리 위 새는 독립 제작한 임시 까치 모티프이며 의왕시 공식 캐릭터 까비가 아닙니다. 산책로는 4명이 나란히 걸을 수 있도록 실제보다 넓게 표현했습니다. 실제 굴곡 및 좌우 배치는 검증되지 않았습니다. 3D 엔진: three.js (MIT).</p>`);
for(const k of ['ambient','music','sfx'])$(k+'Switch').onclick=()=>{sound[k]=!sound[k];updateSwitch(k+'Switch',sound[k]);const row=$(k+'VolRow');if(row)row.classList.toggle('off',!sound[k]);saveSound();if(sound[k])unlockAudio();applyBuses();};
for(const k of ['ambient','music']){const el=$(k+'Vol');el.oninput=()=>{sound[k+'Vol']=+el.value;$(k+'VolOut').textContent=el.value;el.setAttribute('aria-valuetext',el.value+'퍼센트');applyBuses();};el.onchange=()=>{saveSound();if(sound[k])unlockAudio();};}
$('motionSwitch').onclick=()=>{motionReduced=!motionReduced;updateSwitch('motionSwitch',motionReduced)};
const nickInput=$('nickInput'),nickMsg=$('nickMsg');
const setNickMsg=(t,err)=>{nickMsg.textContent=t;nickMsg.classList.toggle('err',!!err);};
const saveNick=v=>{const r=checkNick(v);if(!r.ok){setNickMsg(r.msg,true);return;}profile.nickname=r.value;nickInput.value=r.value;saveProfile();setNickMsg(`'${r.value}'(으)로 저장했어요`);};
$('nickSave').onclick=()=>saveNick(nickInput.value);
nickInput.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter'){e.preventDefault();saveNick(nickInput.value);nickInput.blur();}});
$('nickDice').onclick=()=>saveNick(suggestNick(profile.nickname));
$('nameSwitch').onclick=()=>{profile.showName=!profile.showName;updateSwitch('nameSwitch',profile.showName);saveProfile();};
$('narrSwitch').onclick=()=>{profile.narrCam=!profile.narrCam;updateSwitch('narrSwitch',profile.narrCam);saveProfile();};
const segBtns=[...document.querySelectorAll('.seg button')];
const syncSeason=()=>{for(const b of segBtns){const on=b.dataset.season===profile.season;b.classList.toggle('on',on);b.setAttribute('aria-checked',String(on));}
  $('seasonNow').textContent=`지금 입은 옷: ${SEASONS[activeSeason()].label}${profile.season==='auto'?' (오늘 날짜에 맞춤)':''} · 까치 소품도 함께 바뀌어요. 고른 계절은 이번 창에서만 유지되고, 다시 열면 자동으로 돌아가요.`;};
for(const b of segBtns)b.onclick=()=>{profile.season=b.dataset.season;applyOutfit();syncSeason();};
syncSeason();
$('lightSwitch').onclick=()=>{lowPower=!lowPower;updateSwitch('lightSwitch',lowPower);resize()};
$('typeSwitch').onclick=()=>{largeText=!largeText;document.body.classList.toggle('large-type',largeText);updateSwitch('typeSwitch',largeText)};}
function updateSwitch(id,on){$(id).classList.toggle('on',on);$(id).setAttribute('aria-checked',String(on));}
$('placeBtn').onclick=openPlace;
$('handBtn').onclick=()=>{const nearest=stops.map(s=>({s,p:samplePath(s.d)})).map(x=>({...x,d:Math.hypot(player.x-x.p.x,player.z-x.p.z)})).sort((a,b)=>a.d-b.d)[0];
  if(nearest.d<20)openStop(nearest.s);else openSheet('주변 살펴보기','INTERACTION',`<p class="sheet-lead">데크를 따라 천천히 걸으며 작은 이야기 지점을 찾아보세요.</p><p>호수가 보이는 방향을 터치하면 물결이 퍼져요. 이야기 지점 가까이에서는 작은 아이콘이 나타나고, 누르면 이야기가 열려요.</p><span class="info-tag">물결 만들기</span><span class="info-tag">안내 표지 읽기</span>`);};
$('chatBtn').onclick=()=>{const near=stops.map(s=>({...s,p:samplePath(s.d)})).sort((a,b)=>Math.hypot(player.x-a.p.x,player.z-a.p.z)-Math.hypot(player.x-b.p.x,player.z-b.p.z))[0];openSheet('놀러왕, 의왕!','OPTIONAL GUIDE',`<p class="sheet-lead">이곳은 백운호수에서 영감을 받은 작은 3D 산책길이에요.</p><p>시작부터 끝까지 직접 자유롭게 걸을 수도 있고, 호수에 관한 이야기를 선택해서 들을 수도 있어요.</p><p>지금 가까운 이야기: <strong>${near.name}</strong></p><button class="sheet-action" id="guideStory">가까운 이야기 보기 ↗</button><p class="credit">자동 대화형 AI 가이드가 아닌 선택형 안내 콘텐츠입니다.</p>`);$('guideStory').onclick=()=>openStop(near)};
labels.forEach(el=>{el.onclick=()=>{const s=stops.find(s=>s.id===el.dataset.point);openStop(s)}});

// ---------- Procedural Web Audio (user gesture only) ----------
function createAudio(){if(audio)return audio;const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return null;try{const ctx=new AC(),master=ctx.createGain();master.gain.value=.23;master.connect(ctx.destination);
 const buffer=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate),data=buffer.getChannelData(0);let prior=0;for(let i=0;i<data.length;i++){const white=Math.random()*2-1;prior=(prior+.024*white)/1.024;data[i]=prior*3.2;}
 const src=ctx.createBufferSource();src.buffer=buffer;src.loop=true;const filter=ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=720;
 const buses={};for(const k of ['ambient','music','sfx']){buses[k]=ctx.createGain();buses[k].gain.value=busLevel(k);buses[k].connect(master);}
 const ambient=ctx.createGain();ambient.gain.value=.12;src.connect(filter);filter.connect(ambient);ambient.connect(buses.ambient);src.start();audio={ctx,master,src,ambient,buses,lastStep:0,lastBird:0,nextNote:0,noteIndex:0};return audio;}catch(e){console.warn('Audio unavailable',e);return null;}}
function unlockAudio(){if(!anySound())return;let a=createAudio();if(a&&a.ctx.state==='suspended')a.ctx.resume().catch(()=>{});if(a)a.master.gain.setTargetAtTime(.23,a.ctx.currentTime,.1)}
function applyBuses(){if(!audio)return;const t=audio.ctx.currentTime;for(const k of Object.keys(audio.buses))audio.buses[k].gain.setTargetAtTime(busLevel(k),t,.12);}
// Original, procedurally generated background melody: soft pentatonic notes, no audio files.
const MUSIC_SCALE=[261.63,293.66,329.63,392.00,440.00,523.25];
const MUSIC_PATTERN=[0,2,4,null,3,2,null,1, 2,4,5,null,4,2,1,null];
const MUSIC_BASS=[130.81,110.00,98.00,130.81];
const NOTE_STEP=.72;
function musicVoice(freq,at,len,vol,type){const a=audio,o=a.ctx.createOscillator(),g=a.ctx.createGain();o.type=type;o.frequency.setValueAtTime(freq,at);g.gain.setValueAtTime(.0001,at);g.gain.exponentialRampToValueAtTime(vol,at+.09);g.gain.exponentialRampToValueAtTime(.0001,at+len);o.connect(g);g.connect(a.buses.music);o.start(at);o.stop(at+len+.05);}
function updateMusic(){if(!audio||!sound.music||audio.ctx.state!=='running')return;const now=audio.ctx.currentTime;if(audio.nextNote<now)audio.nextNote=now+.08;
  while(audio.nextNote<now+.5){const i=audio.noteIndex%MUSIC_PATTERN.length,n=MUSIC_PATTERN[i];
    if(n!==null)musicVoice(MUSIC_SCALE[n],audio.nextNote,1.5,.05,'sine');
    if(i%4===0)musicVoice(MUSIC_BASS[(i/4)|0],audio.nextNote,NOTE_STEP*3.6,.035,'triangle');
    audio.nextNote+=NOTE_STEP;audio.noteIndex++;}}
function beep(freq=510,duration=.11,volume=.07,type='sine',bus='sfx'){if(!audio||!sound[bus])return;const a=audio,t=a.ctx.currentTime,o=a.ctx.createOscillator(),g=a.ctx.createGain();o.type=type;o.frequency.setValueAtTime(freq,t);o.frequency.exponentialRampToValueAtTime(Math.max(130,freq*.72),t+duration);g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(volume,t+.018);g.gain.exponentialRampToValueAtTime(.001,t+duration+.10);o.connect(g);g.connect(a.buses[bus]);o.start(t);o.stop(t+duration+.15)}
function speak(text){stopSpeak();if(!('speechSynthesis' in window)){toast('이 브라우저는 음성 해설을 지원하지 않아요');react('focus',3);return;}let u=new SpeechSynthesisUtterance(text);u.lang='ko-KR';u.rate=.91;u.pitch=1.02;u.onend=u.onerror=()=>{speakingNow=false};speakingNow=true;speechSynthesis.speak(u);}
function stopSpeak(){speakingNow=false;if('speechSynthesis'in window)speechSynthesis.cancel();}

function resize(){width=Math.max(1,canvas.clientWidth);height=Math.max(1,canvas.clientHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,lowPower?1:1.75));renderer.setSize(width,height,false);
  sun.castShadow=!lowPower;blobShadow.visible=lowPower;
  camera.aspect=width/height;camera.updateProjectionMatrix();}
window.addEventListener('resize',resize);resize();

// ---------- Input: invisible, screen-relative drag (no joystick) ----------
const raycaster=new THREE.Raycaster(),waterPlane=new THREE.Plane(new THREE.Vector3(0,1,0),.09),ndc=new THREE.Vector2();
function groundHit(sx,sy){ndc.set((sx/width)*2-1,1-(sy/height)*2);raycaster.setFromCamera(ndc,camera);const hit=new THREE.Vector3();return raycaster.ray.intersectPlane(waterPlane,hit)?hit:null;}
function handleTap(x,y){const hit=groundHit(x,y);if(hit&&insideLake(hit.x,hit.z)){ripples.push({x:hit.x,z:hit.z,t:elapsed});if(ripples.length>5)ripples.shift();beep(440+random(0,95),.16,.05);react('joy',1.6);if(!visited.has('water')){visited.add('water');toast('호수에 작은 물결이 퍼졌어요')}}}
function touchBegin(id,x,y){facePreviewUntil=0;finger={id,startX:x,startY:y,lastX:x,lastY:y,cameraYaw:camState.yaw};moved=false;twoFinger.active=false;}
canvas.addEventListener('pointerdown',e=>{if(!started||sheetOpen)return;e.preventDefault();try{canvas.setPointerCapture(e.pointerId)}catch(err){};pointer.set(e.pointerId,{x:e.clientX,y:e.clientY});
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
const keys=new Set();addEventListener('keydown',e=>{if(['ArrowUp','ArrowLeft','ArrowRight','KeyW','KeyA','KeyD'].includes(e.code)){keys.add(e.code);if(started&&!sheetOpen)e.preventDefault();}});addEventListener('keyup',e=>keys.delete(e.code));addEventListener('blur',()=>{keys.clear();finger=null;player.vx=0;player.vz=0;player.speed=0;pointer.clear()});
$('startBtn').onclick=()=>{started=true;cover.classList.add('closed');setTimeout(()=>cover.hidden=true,650);if(anySound())unlockAudio();setTimeout(()=>hint.classList.add('visible'),950);if(freshProfile){freshProfile=false;setTimeout(()=>toast(`오늘의 이름은 '${profile.nickname}' · 설정에서 바꿀 수 있어요`),1500);}setTimeout(()=>hint.classList.remove('visible'),7600);};

function update(dt){
 if(!started||sheetOpen)return;
 let targetVX=0,targetVZ=0,activeMove=false;
 if(finger&&moved){const dx=finger.lastX-finger.startX,dy=finger.startY-finger.lastY,dist=Math.hypot(dx,dy);
   if(dist>CONFIG.tapThreshold){const ratio=clamp((dist-CONFIG.tapThreshold)/(CONFIG.dragMax-CONFIG.tapThreshold),0,1);
     const speed=CONFIG.walkSpeed*(.28+.72*ratio),yaw=finger.cameraYaw,ax=dx/dist,ay=dy/dist;
     const dirX=Math.cos(yaw)*ax-Math.sin(yaw)*ay,dirZ=-Math.sin(yaw)*ax-Math.cos(yaw)*ay;
     targetVX=dirX*speed;targetVZ=dirZ*speed;player.targetHeading=Math.atan2(-dirX,-dirZ);activeMove=true;}}
 if(!activeMove){if(keys.has('ArrowLeft')||keys.has('KeyA'))player.targetHeading-=dt*1.7;if(keys.has('ArrowRight')||keys.has('KeyD'))player.targetHeading+=dt*1.7;
   if(keys.has('ArrowUp')||keys.has('KeyW')){targetVX=-Math.sin(player.heading)*CONFIG.walkSpeed;targetVZ=-Math.cos(player.heading)*CONFIG.walkSpeed;activeMove=true;}}
 const response=activeMove?CONFIG.walkAcceleration:CONFIG.stopDamping;
 player.vx=smooth(player.vx,targetVX,response,dt);player.vz=smooth(player.vz,targetVZ,response,dt);
 const turnError=Math.atan2(Math.sin(player.targetHeading-player.heading),Math.cos(player.targetHeading-player.heading));player.heading+=turnError*(1-Math.exp(-CONFIG.turnSmoothing*dt));
 const oldX=player.x,oldZ=player.z;let nx=oldX+player.vx*dt,nz=oldZ+player.vz*dt;
 const near=distanceToPath(nx,nz),limit=WALKWAY.width*.5-WALKWAY.edgeGap;
 if(near.distance>limit){if(activeMove&&elapsed>edgeCooldown){react('surprised',.9);edgeCooldown=elapsed+5;}const c=samplePath(near.at),dx=nx-c.x,dz=nz-c.z,dist=Math.hypot(dx,dz)||1;nx=c.x+dx/dist*limit;nz=c.z+dz/dist*limit;}
 player.x=nx;player.z=nz;const step=Math.hypot(nx-oldX,nz-oldZ);player.speed=dt>0?step/dt:0;
 if(step>.0001){player.walked+=step;const prev=player.walkPhase;player.walkPhase+=step*STEP_CADENCE;
   if(audio&&sound.sfx&&Math.floor(prev/Math.PI)!==Math.floor(player.walkPhase/Math.PI))beep(150+random(0,35),.03,.012,'triangle');}
 if(audio&&sound.ambient&&elapsed-audio.lastBird>random(7.5,12)){beep(800+random(0,250),.19,.011,'sine','ambient');audio.lastBird=elapsed;}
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
  else{const ideal=player.heading+(showingFace?Math.PI:camState.orbit),delta=Math.atan2(Math.sin(ideal-camState.yaw),Math.cos(ideal-camState.yaw));camState.yaw+=snapCam?delta:delta*(1-Math.exp(-(showingFace?3.6:CONFIG.cameraYawReturn)*dt));}
  const yaw=camState.yaw,bx=Math.sin(yaw),bz=Math.cos(yaw);
  const tx=showingFace?player.x:player.x-bx*7.2-1.15,ty=showingFace?2.45:1.35,tz=showingFace?player.z:player.z-bz*7.2;
  const distance=showingFace?6.2:CONFIG.baseDistance*camState.zoom,camHeight=showingFace?4.2:CONFIG.baseHeight*camState.zoom;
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
function frame(now){if(!running)return;let dt=clamp((now-lastTime)/1000,0,.095);lastTime=now;elapsed+=dt;updateMusic();update(dt);updateCamera(dt);animateCharacter();
  waterUniforms.u_time.value=elapsed;for(let i=0;i<5;i++){const r=ripples[i];if(r)rippleUniform[i].set(r.x,r.z,r.t);else rippleUniform[i].set(0,0,-1000);}
  renderer.render(scene,camera);if(started&&!sheetOpen)updateLabels();updateNameTag();requestAnimationFrame(frame);}
requestAnimationFrame(frame);
if('serviceWorker' in navigator&&location.protocol!=='file:')addEventListener('load',()=>navigator.serviceWorker.register('./sw.js',{scope:'./'}).catch(err=>console.warn('PWA',err)));
// Diagnostics for test automation. No remote calls or analytics.
window.__JOY_UIWANG_TEST__={getSound:()=>({prefs:{...sound},context:audio?audio.ctx.state:'none',buses:audio?Object.fromEntries(Object.entries(audio.buses).map(([k,g])=>[k,+g.gain.value.toFixed(3)])):null,notesScheduled:audio?audio.noteIndex:0}),
  getState:()=>({discoveryRange:DISCOVERY_RANGE,visiblePins:labels.filter(el=>!el.hidden).map(el=>({id:el.dataset.point,behind:el.classList.contains('is-behind')})),facePreview:facePreviewUntil>elapsed,started,position:{x:player.x,z:player.z},heading:player.heading,velocity:{x:player.vx,z:player.vz},cameraYaw:camState.yaw,dragging:!!finger,speed:player.speed,progress:cachedProgress,ripples:ripples.length,visited:[...visited],walkwayWidth:WALKWAY.width,walkableHalfWidth:WALKWAY.width*.5-WALKWAY.edgeGap,roadviewVerified:ROADVIEW_VERIFIED,renderTriangles:renderer.info.render.triangles,drawCalls:renderer.info.render.calls}),
  getPose:()=>({legL:+walker.legs[0].rotation.x.toFixed(3),legR:+walker.legs[1].rotation.x.toFixed(3),armL:+walker.arms[0].rotation.x.toFixed(3),armR:+walker.arms[1].rotation.x.toFixed(3),armOutL:+walker.arms[0].rotation.z.toFixed(3),armOutR:+walker.arms[1].rotation.z.toFixed(3),waddle:+walker.body.rotation.z.toFixed(3),bounce:+walker.body.position.y.toFixed(3),phase:+player.walkPhase.toFixed(2)}),
  getBounds:()=>({width,height,dpr:renderer.getPixelRatio()}),showFace:(sec=5)=>{facePreviewUntil=elapsed+sec},setExpression:n=>{forcedExpr=n||null},setSeason:k=>{profile.season=k;applyOutfit()},
  getCharacter:()=>({expression:currentExpr(),season:activeSeason(),profile:{...profile},narration:!!(sheetOpen&&narrStop&&profile.narrCam),viewShift:+viewShift.toFixed(1),nameTag:nameTag.hidden?null:{text:nameTag.textContent,left:nameTag.style.left,top:nameTag.style.top},perchY}),showInfo:()=>openStop(stops[0]),
  setPosition:d=>{let p=samplePath(d);player.x=p.x;player.z=p.z;player.heading=Math.atan2(-p.dx,-p.dz);player.targetHeading=player.heading;player.vx=0;player.vz=0;player.speed=0;camState.yaw=player.heading;progressUpdate()}};
}
main();
