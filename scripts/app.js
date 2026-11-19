/* 놀러왕 · JOY UIWANG v0.1 — library-free WebGL mini-world, made for portrait phones.
   Tourism-inspired miniature, NOT an exact 3D survey or route navigation map.
   All meshes, sounds and UI graphics are generated in this project. */
(()=>{'use strict';
const $=id=>document.getElementById(id);
const canvas=$('world'), cover=$('startCover'), hint=$('hint');
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
const CONFIG={walkSpeed:4.8,walkAcceleration:7.5,stopDamping:16.0,steerPerPixel:.0092,tapThreshold:12,
  cameraFollow:3.4,baseDistance:12.6,baseHeight:8.3,fieldOfView:57,rippleDuration:4.3};
let started=false, introOpen=true, sheetOpen=false, soundEnabled=true, audio=null, running=true;
let lastTime=performance.now(), elapsed=0, dpr=1, width=1, height=1;
const gl=canvas.getContext('webgl',{alpha:true,antialias:true,depth:true,preserveDrawingBuffer:false,powerPreference:'high-performance'})
  ||canvas.getContext('experimental-webgl',{alpha:true,antialias:true,depth:true});
if(!gl){$('error').hidden=false;cover.style.display='none';$('errorRetry').onclick=()=>location.reload();return;}

const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,d,t)=>mix(a,b,1-Math.exp(-d*t));
const len2=(x,z)=>Math.hypot(x,z);
const v3=(x=0,y=0,z=0)=>[x,y,z];
const add3=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const sub3=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const scale3=(a,s)=>[a[0]*s,a[1]*s,a[2]*s];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=a=>{const l=Math.hypot(...a)||1;return scale3(a,1/l)};
function matIdentity(){return new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1])}
function matMul(a,b){const o=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)o[c*4+r]+=a[k*4+r]*b[c*4+k];return o;}
function matPerspective(fovy,aspect,near,far){let f=1/Math.tan(fovy/2),o=new Float32Array(16);o[0]=f/aspect;o[5]=f;o[10]=(far+near)/(near-far);o[11]=-1;o[14]=2*far*near/(near-far);return o;}
function matLookAt(eye,target){const z=norm(sub3(eye,target));const x=norm(cross([0,1,0],z));const y=cross(z,x);return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1]);}
function matTransform(pos,angle=0,s=[1,1,1]){let c=Math.cos(angle),t=Math.sin(angle);return new Float32Array([c*s[0],0,-t*s[0],0,0,s[1],0,0,t*s[2],0,c*s[2],0,pos[0],pos[1],pos[2],1]);}
function mulVec(m,p){let x=p[0],y=p[1],z=p[2],w=p[3]??1;return [m[0]*x+m[4]*y+m[8]*z+m[12]*w,m[1]*x+m[5]*y+m[9]*z+m[13]*w,m[2]*x+m[6]*y+m[10]*z+m[14]*w,m[3]*x+m[7]*y+m[11]*z+m[15]*w]}
const RGB={ground:'#acc79b',sand:'#d8c9a3',plank:'#b98e69',edge:'#8c6c57',leaf:'#729b7b',deep:'#4f805e',water:'#94d5ce'};
function hex(c){if(Array.isArray(c))return c;const n=parseInt(c.slice(1),16);return [(n>>16&255)/255,(n>>8&255)/255,(n&255)/255]}
function tint(c,k){return hex(c).map(v=>clamp(v*k,0,1));}
let seed=13021953;function rnd(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
function random(a,b){return mix(a,b,rnd())}

// Retained 3D geometry in a single interleaved static draw call.
class Builder{
  constructor(){this.data=[];this.triangles=0}
  tri(a,b,c,color){const n=norm(cross(sub3(b,a),sub3(c,a))),col=hex(color);for(const p of [a,b,c])this.data.push(...p,...n,...col);this.triangles++}
  quad(a,b,c,d,color){this.tri(a,b,c,color);this.tri(a,c,d,color)}
  box(cx,cy,cz,sx,sy,sz,color,rot=0){const C=Math.cos(rot),S=Math.sin(rot),pts=[];for(const x of [-1,1])for(const y of [-1,1])for(const z of [-1,1]){let X=x*sx*.5,Z=z*sz*.5;pts.push([cx+C*X+S*Z,cy+y*sy*.5,cz-S*X+C*Z]);}
    const p=(x,y,z)=>pts[((x+1)>>1)*4+((y+1)>>1)*2+((z+1)>>1)];
    for(const f of [[p(-1,-1,-1),p(-1,-1,1),p(-1,1,1),p(-1,1,-1)], [p(1,-1,1),p(1,-1,-1),p(1,1,-1),p(1,1,1)], [p(-1,1,-1),p(-1,1,1),p(1,1,1),p(1,1,-1)], [p(-1,-1,1),p(-1,-1,-1),p(1,-1,-1),p(1,-1,1)], [p(-1,-1,1),p(1,-1,1),p(1,1,1),p(-1,1,1)], [p(1,-1,-1),p(-1,-1,-1),p(-1,1,-1),p(1,1,-1)]])this.quad(...f,color);
  }
  cylinder(cx,by,cz,r,h,color,sides=7,r2=r){for(let j=0;j<sides;j++){let a=j/sides*2*Math.PI,b=(j+1)/sides*2*Math.PI;let p=[cx+r*Math.cos(a),by,cz+r*Math.sin(a)],q=[cx+r*Math.cos(b),by,cz+r*Math.sin(b)],t=[cx+r2*Math.cos(a),by+h,cz+r2*Math.sin(a)],u=[cx+r2*Math.cos(b),by+h,cz+r2*Math.sin(b)];this.quad(p,q,u,t,color);this.tri([cx,by+h,cz],t,u,color)} }
  ball(cx,cy,cz,rx,ry,rz,color,lat=7,lon=9){const col=hex(color);for(let i=0;i<lat;i++){let th1=i/lat*Math.PI,th2=(i+1)/lat*Math.PI;for(let j=0;j<lon;j++){let ph1=j/lon*2*Math.PI,ph2=(j+1)/lon*2*Math.PI;const pt=(th,ph)=>[cx+rx*Math.sin(th)*Math.cos(ph),cy+ry*Math.cos(th),cz+rz*Math.sin(th)*Math.sin(ph)];let p=pt(th1,ph1),q=pt(th2,ph1),r=pt(th2,ph2),s=pt(th1,ph2);let shade=0.92+0.14*Math.sin(i*1.7+j*.8);this.tri(p,q,r,col.map(x=>clamp(x*shade,0,1)));this.tri(p,r,s,col.map(x=>clamp(x*shade,0,1)));}} }
  flatCircle(cx,cy,cz,rad,color,segments=14){for(let i=0;i<segments;i++){const a=i/segments*Math.PI*2,b=(i+1)/segments*Math.PI*2;this.tri([cx,cy,cz],[cx+Math.cos(a)*rad,cy,cz+Math.sin(a)*rad],[cx+Math.cos(b)*rad,cy,cz+Math.sin(b)*rad],color)}}
  mesh(){const array=new Float32Array(this.data),buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,array,gl.STATIC_DRAW);return {buffer,count:array.length/9,triangles:this.triangles}}
}

const route=[[9.8,40],[9.6,29],[9.1,19],[10.1,10],[11.7,0],[12.8,-12],[13,-24],[11.5,-35],[9,-46],[6,-57],[4.5,-70]];
const path=[];let totalPath=0;path.push({x:route[0][0],z:route[0][1],d:0});
for(let i=1;i<route.length;i++){const A=route[i-1],B=route[i],L=len2(B[0]-A[0],B[1]-A[1]);totalPath+=L;path.push({x:B[0],z:B[1],d:totalPath});}
function samplePath(d){d=clamp(d,0,totalPath);let i=1;while(i<path.length-1&&d>path[i].d)i++;const a=path[i-1],b=path[i],t=(d-a.d)/(b.d-a.d);let dx=b.x-a.x,dz=b.z-a.z,l=len2(dx,dz);return {x:mix(a.x,b.x,t),z:mix(a.z,b.z,t),dx:dx/l,dz:dz/l};}
function distanceToPath(x,z){let best=Infinity,at=0;for(let i=1;i<path.length;i++){const a=path[i-1],b=path[i],dx=b.x-a.x,dz=b.z-a.z,L2=dx*dx+dz*dz,t=clamp(((x-a.x)*dx+(z-a.z)*dz)/L2,0,1);let dist=Math.hypot(x-(a.x+dx*t),z-(a.z+dz*t));if(dist<best){best=dist;at=mix(a.d,b.d,t)}}return {distance:best,at};}
function makeLake(){const pts=[];for(let i=0;i<60;i++){const a=i/60*Math.PI*2,noise=.93+.07*Math.sin(a*3+1)+.04*Math.sin(a*7+.7);pts.push([-43+53*Math.cos(a)*noise,-17+63*Math.sin(a)*noise]);}return pts;}
const lake=makeLake();function insideLake(x,z){let inside=false;for(let i=0,j=lake.length-1;i<lake.length;j=i++){let A=lake[i],B=lake[j];if(((A[1]>z)!==(B[1]>z))&&(x<(B[0]-A[0])*(z-A[1])/(B[1]-A[1])+A[0]))inside=!inside;}return inside;}
const world=new Builder();
// Broad land and a subtle shoreline; silhouettes are deliberately illustrated, not surveyed.
for(let x=-170;x<155;x+=18)for(let z=-190;z<155;z+=18){let k=random(.97,1.04),c=tint('#b6cba3',k);world.quad([x,-.59,z],[x+18,-.59,z],[x+18,-.59,z+18],[x,-.59,z+18],c)}
for(let i=0;i<lake.length;i++){let a=lake[i],b=lake[(i+1)%lake.length],scale=1.025,ax=-43+(a[0]+43)*scale,az=-17+(a[1]+17)*scale,bx=-43+(b[0]+43)*scale,bz=-17+(b[1]+17)*scale;world.quad([ax,-.30,az],[bx,-.30,bz],[b[0],-.13,b[1]],[a[0],-.13,a[1]],i%3===0?'#d0c19b':'#dfd3ae');}
// Distant hills, visible above the shoreline.
for(let i=0;i<24;i++){let x=-145+i*13+random(-4,4),z=-121+random(-18,18);world.ball(x,random(1,3),z,random(16,23),random(9,19),random(15,24),['#7d9f8c','#91af93','#a1b798','#7f9e82'][i%4],5,7);}
for(let i=0;i<14;i++){let x=32+random(0,70),z=-90+i*13;world.ball(x,random(1,3),z,random(8,17),random(6,12),random(10,17),i%2?'#8cb092':'#9ebda0',5,7)}
// Curving timber deck, no heavy structures copied from copyrighted imagery.
const deckY=.72,deckW=4.15,N=Math.round(totalPath/.82);
for(let i=0;i<N;i++){let a=samplePath(totalPath*i/N),b=samplePath(totalPath*(i+1)/N),dx=b.x-a.x,dz=b.z-a.z,L=len2(dx,dz),rot=Math.atan2(-dx,-dz);let px=(a.x+b.x)*.5,pz=(a.z+b.z)*.5;world.box(px,deckY,pz,deckW,.20,L+.06,i%7===0?'#b88664':i%3===0?'#c29774':'#c79c78',rot);}
for(let i=0;i<N;i+=4){let a=samplePath(totalPath*i/N),b=samplePath(totalPath*Math.min(N,i+4)/N),dx=b.x-a.x,dz=b.z-a.z,L=len2(dx,dz),rot=Math.atan2(-dx,-dz);let pr=[-dz/L,dx/L],mx=(a.x+b.x)/2,mz=(a.z+b.z)/2;
  for(const side of [-1,1]){let ox=pr[0]*deckW*.51*side,oz=pr[1]*deckW*.51*side;
    world.box(mx+ox,1.65,mz+oz,.14,.14,L+.22,'#94765d',rot);
    world.box(mx+ox,1.20,mz+oz,.08,.09,L+.22,'#b48c6a',rot);
    world.box(a.x+ox,1.37,a.z+oz,.20,1.35,.20,'#936e56');
  }
}
// Decorative foliage on the land side and the far shore.
function tree(x,z,s=1,hue=0){const trunk='#9c8065',pal=['#6b9878','#85aa83','#8db58c','#608d73','#a1b79b'];world.cylinder(x,-.3,z,.23*s,1.9*s,trunk,7,.14*s);world.ball(x,2.1*s,z,.95*s,1.2*s,.95*s,pal[(hue+5)%5],6,7);world.ball(x-.52*s,1.95*s,z-.18*s,.71*s,.82*s,.69*s,pal[(hue+1)%5],6,7);world.ball(x+.44*s,2.25*s,z+.1*s,.68*s,.87*s,.74*s,pal[(hue+2)%5],6,7);}
for(let i=0;i<115;i++){let z=random(-105,80),p=samplePath(clamp((40-z)*.9,0,totalPath)),x=p.x+random(5.3,34);if(insideLake(x,z)||Math.hypot(x-10,z-40)<6)continue;tree(x,z,random(.72,1.8),i%5)}
for(let i=0;i<65;i++){let x=random(-115,-78),z=random(-90,46);if(insideLake(x,z))continue;tree(x,z,random(.8,1.7),i%5)}
for(let i=0;i<65;i++){let z=random(-92,75),p=samplePath(clamp((40-z)*.93,0,totalPath)),x=p.x+random(4.1,19);if(insideLake(x,z))continue;world.ball(x,.02,z,random(.4,.8),random(.24,.42),random(.4,.7),['#9dbb85','#8eae81','#c5cca1'][i%3],5,7)}
for(let i=0;i<80;i++){const z=random(-79,58),p=samplePath(clamp(40-z,0,totalPath));let x=p.x+random(3,18);if(insideLake(x,z))continue;world.cylinder(x,-.28,z,.07,random(.20,.6),'#719c70',5,.03);world.ball(x,random(.17,.5),z,.15,.13,.15,['#f0d49e','#f1e1d1','#e8b9a3','#dce5be'][i%4],5,6)}
// In-world minimal landmark pin bases; textual labels are accessible DOM buttons.
for(const [d,shade] of [[14,'#dec58e'],[49,'#dec58e'],[85,'#a4d8c7'],[totalPath-3,'#e4c693']]){let p=samplePath(d);world.cylinder(p.x,deckY+.09,p.z,.23,.05,shade,10);}
const staticMesh=world.mesh();
const waterBuilder=new Builder();for(let i=0;i<lake.length;i++){let a=lake[i],b=lake[(i+1)%lake.length];waterBuilder.tri([-43,-.09,-17],[a[0],-.09,a[1]],[b[0],-.09,b[1]],'#92cdc6')}
const waterMesh=waterBuilder.mesh();
// One-time character primitive meshes.
function primitive(type='ball',color='#ffffff'){let b=new Builder();if(type==='ball')b.ball(0,0,0,1,1,1,color,9,11);else if(type==='cylinder')b.cylinder(0,-.5,0,.5,1,color,8);else if(type==='box')b.box(0,0,0,1,1,1,color);else if(type==='cone')b.cylinder(0,-.5,0,.6,1,color,9,0);return b.mesh()}
const shape={head:primitive('ball','#f7e6c5'),hair:primitive('ball','#695943'),cap:primitive('ball','#d2b17b'),body:primitive('ball','#8cb8a1'),hood:primitive('ball','#c1d6b5'),pack:primitive('ball','#c28c71'),limb:primitive('ball','#d3ac83'),pants:primitive('ball','#667d71'),shoe:primitive('ball','#6b685b'),blush:primitive('ball','#e0ab96'),shadow:primitive('ball','#779879')};

// Shader setup.
function shader(type,src){let s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;}
function program(v,f){let p=gl.createProgram();gl.attachShader(p,shader(gl.VERTEX_SHADER,v));gl.attachShader(p,shader(gl.FRAGMENT_SHADER,f));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));return p;}
const solidVS=`attribute vec3 a_pos;attribute vec3 a_normal;attribute vec3 a_color;
uniform mat4 u_vp;uniform mat4 u_model;uniform vec3 u_eye;
varying vec3 v_color;varying float v_fog;
void main(){vec3 p=(u_model*vec4(a_pos,1.)).xyz;vec3 n=normalize(mat3(u_model)*a_normal);float light=.81+max(dot(n,normalize(vec3(-.45,.9,.35))),0.)*.25;v_color=a_color*light;v_fog=clamp((distance(p,u_eye)-38.)/125.,0.,.64);gl_Position=u_vp*vec4(p,1.);}`;
const solidFS=`precision mediump float;varying vec3 v_color;varying float v_fog;void main(){gl_FragColor=vec4(mix(v_color,vec3(.83,.90,.84),v_fog),1.);}`;
const waterVS=`attribute vec3 a_pos;uniform mat4 u_vp;varying vec3 v_world;void main(){v_world=a_pos;gl_Position=u_vp*vec4(a_pos,1.);}`;
const waterFS=`precision mediump float;varying vec3 v_world;uniform float u_time;uniform vec3 u_ripples[5];
void main(){float sw=sin(v_world.x*.37+u_time*.86)*sin(v_world.z*.19-u_time*.55);float shimmer=sin(v_world.x*.88+v_world.z*.25+u_time*.70);vec3 col=vec3(.48,.75,.72)+vec3(sw*.018+shimmer*.012);
float r=0.;for(int i=0;i<5;i++){float age=u_time-u_ripples[i].z;if(age>0.&&age<4.5){float d=length(v_world.xz-u_ripples[i].xy);float ring=exp(-pow((d-age*4.2)/.44,2.));float ring2=exp(-pow((d-age*4.2+1.6)/.39,2.));r+=(.32*ring+.13*ring2)*(1.-age/4.5);}}col=mix(col,vec3(.92,.98,.88),clamp(r,0.,.7));gl_FragColor=vec4(col,.94);}`;
let solidProg,waterProg;try{solidProg=program(solidVS,solidFS);waterProg=program(waterVS,waterFS)}catch(e){console.error(e);$('error').hidden=false;cover.hidden=true;return;}
function locs(prog,names){const o={};for(const n of names)o[n]=n[0]==='a'?gl.getAttribLocation(prog,n):gl.getUniformLocation(prog,n);return o}
const L=locs(solidProg,['a_pos','a_normal','a_color','u_vp','u_model','u_eye']);
const W=locs(waterProg,['a_pos','u_vp','u_time','u_ripples[0]']);
function useMesh(mesh,prog,attr){gl.bindBuffer(gl.ARRAY_BUFFER,mesh.buffer);gl.enableVertexAttribArray(attr.a_pos);gl.vertexAttribPointer(attr.a_pos,3,gl.FLOAT,false,36,0);if(attr.a_normal!=null){gl.enableVertexAttribArray(attr.a_normal);gl.vertexAttribPointer(attr.a_normal,3,gl.FLOAT,false,36,12)}if(attr.a_color!=null){gl.enableVertexAttribArray(attr.a_color);gl.vertexAttribPointer(attr.a_color,3,gl.FLOAT,false,36,24)}}
let vp=matIdentity();let camera={eye:v3(10,8,56),target:v3(10,1,17),right:v3(1,0,0),up:v3(0,1,0),forward:v3(0,0,-1),orbit:0,zoom:1};
const startPt=samplePath(3);let player={x:startPt.x,z:startPt.z,heading:0,speed:0,walkPhase:0,walked:0};
let pointer=new Map(),finger=null, moved=false,twoFinger={active:false,dist:0,cx:0};
let lastCollisionToast=0;const ripples=[];const visited=new Set();let cachedProgress=0;
const stops=[{id:'intro',name:'호수 이야기',d:15,side:0,body:'백운호수는 1953년 준공된 인공호수입니다. 농업용수를 공급하던 저수지에서 지금은 의왕의 대표적인 산책 명소로 알려졌어요.',detail:'백운산과 청계산의 풍경을 감상할 수 있으며, 호수 주변에 산책로와 식음 공간이 조성되어 있습니다.',link:'https://www.uiwang.go.kr/culture/UWTOURSEE0106'},
{id:'deck',name:'수변 산책로',d:48,side:0,body:'호수 가장자리를 따라 이어진 생태탐방로는 나무 데크를 중심으로 조성되어 있습니다. 의왕시는 2023년 단절된 500m 구간을 연결하면서 전체 탐방로를 약 2.9km로 연장했습니다.',detail:'여기 보이는 미니어처 산책로는 실제 구간을 축척대로 복제한 것이 아니라, 해당 장소의 특징을 압축해 표현한 모습입니다.',link:'https://www.uiwang.go.kr/UWKORINFO0201/6981387/?curPage=106'},
{id:'water',name:'호수의 물결',d:84,side:0,body:'잠깐 걸음을 멈추고 호수 표면을 터치해 보세요. 손끝에서 시작된 동그란 파문이 물 위로 퍼집니다.',detail:'실제 수면 상태를 재현한 물리 시뮬레이션이 아니라, 백운호수의 고요함을 느끼기 위한 작은 인터랙티브 연출입니다.',link:'https://www.uiwang.go.kr/culture/UWTOURSEE0106'},
{id:'finish',name:'작은 산책의 끝',d:totalPath-2,side:0,body:'백운호수에서의 작은 가상 산책을 마쳤습니다. 직접 찾아가면 화면 너머의 풍경과는 또 다른 계절, 소리와 빛을 만날 수 있습니다.',detail:'이 앱은 실제 길찾기용 지도가 아닙니다. 현장 이동 시에는 공식 관광 정보와 지도 서비스를 이용해 주세요.',link:'https://www.uiwang.go.kr/culture/UWTOURSEE0106'}];
const labels=[...document.querySelectorAll('.point-label')];
function cssScreen(x,y,z){const p=mulVec(vp,[x,y,z,1]);if(p[3]<=.001)return null;const ndcX=p[0]/p[3],ndcY=p[1]/p[3],ndcZ=p[2]/p[3];if(ndcZ<-.9||ndcZ>1.1||Math.abs(ndcX)>1.12||Math.abs(ndcY)>1.1)return null;return {x:(ndcX*.5+.5)*width,y:(1-(ndcY*.5+.5))*height};}
function toast(message){const el=$('toast');el.textContent=message;el.classList.add('show');clearTimeout(toast._timer);toast._timer=setTimeout(()=>el.classList.remove('show'),2400)}
function updateLabels(){for(let i=0;i<labels.length;i++){let s=stops[i],p=samplePath(s.d),dist=Math.hypot(player.x-p.x,player.z-p.z),label=labels[i],screen=cssScreen(p.x,3.25,p.z);
    const show=started&&!sheetOpen&&dist<23&&dist>2&&screen&&screen.y>115&&screen.y<height-22;
    label.hidden=!show;if(show){label.style.left=screen.x+'px';label.style.top=screen.y+'px';label.classList.toggle('visited',visited.has(s.id));}
  }}
function progressUpdate(){let near=distanceToPath(player.x,player.z);cachedProgress=Math.max(cachedProgress,near.at/totalPath);$('progressFill').style.width=(cachedProgress*100).toFixed(1)+'%';
 let n=Math.min(3,Math.max(1,Math.floor(cachedProgress*3)+1));$('stageLabel').textContent=`작은 산책 · 0${n}`;
 $('progressText').textContent=cachedProgress>.94?'도착까지 조금만 더':'천천히 둘러보세요';
 for(const s of stops){let p=samplePath(s.d);let dist=Math.hypot(player.x-p.x,player.z-p.z);if(dist<4.2&&!visited.has(s.id)){visited.add(s.id);if(s.id==='finish'){toast('백운호수 산책을 마쳤어요');setTimeout(()=>{if(!sheetOpen)openStop(s)},900)}else toast(s.name+'에 도착했어요');}}
}
function openStop(s){if(!s)return;visited.add(s.id);openSheet(s.name,'JOY UIWANG · 발견한 이야기',`<p class="sheet-lead">${s.body}</p><p>${s.detail}</p><span class="info-tag">의왕시 공식 자료 참고</span><span class="info-tag">미니어처 체험</span><div><button class="sheet-action" id="listenBtn">▶ 해설 듣기</button><button class="sheet-action secondary" id="stopSpeechBtn">■ 해설 정지</button></div>${s.id==='finish'?'<div class="visit-link"><a class="sheet-action" target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/search/?api=1&amp;query=%EB%B0%B1%EC%9A%B4%ED%98%B8%EC%88%98%20%EC%9D%98%EC%99%95">실제 백운호수 지도 열기 ↗</a></div>':''}<p class="credit">정보 출처: <a target="_blank" rel="noopener noreferrer" href="${s.link}">의왕시 공식 자료 확인 ↗</a></p>`);
  $('listenBtn').onclick=()=>speak(s.body+' '+s.detail);$('stopSpeechBtn').onclick=()=>stopSpeak();}
function openSheet(title,eyebrow,html){stopSpeak();sheetOpen=true;finger=null;player.speed=0;pointer.clear();$('sheetTitle').textContent=title;$('sheetEyebrow').textContent=eyebrow;$('sheetBody').innerHTML=html;$('shade').hidden=false;$('sheet').hidden=false;}
function closeSheet(){stopSpeak();sheetOpen=false;$('shade').hidden=true;$('sheet').hidden=true;}
$('closeSheet').onclick=closeSheet;$('shade').onclick=closeSheet;window.addEventListener('keydown',e=>{if(e.key==='Escape'&&sheetOpen)closeSheet();});
function openPlace(){openSheet('놀러왕 · 백운호수','JOY UIWANG · ABOUT',`<p class="sheet-lead">의왕 백운호수의 특징에서 영감을 받은, 작은 미니어처 산책 공간입니다.</p>
<p>실제 공간과 1:1로 일치하는 지형도나 길찾기 서비스는 아니에요. 현재는 직접 촬영한 사진 없이 만들어진 <strong>체험용 첫 프로토타입</strong>입니다.</p>
<h3>조작 안내</h3><ul><li>한 손가락을 <strong>위로 드래그한 채 유지</strong>하면 전진해요.</li><li>움직이면서 좌우 드래그로 방향을 바꿔요.</li><li>손가락을 떼면 부드럽게 멈춰요.</li><li>두 손가락으로 시점을 돌리거나 확대해요.</li><li>호수 표면을 짧게 터치해 물결을 만들어 보세요.</li></ul>
<h3>나에게 맞게 설정</h3>
<div class="setting-row"><div><strong>환경음과 효과음</strong><small>바람·물소리·발걸음과 터치 효과</small></div><button id="soundSwitch" class="switch ${soundEnabled?'on':''}" role="switch" aria-checked="${soundEnabled}" aria-label="사운드 켜기 또는 끄기"></button></div>
<div class="setting-row"><div><strong>움직임 줄이기</strong><small>카메라 추적을 더 부드럽게 유지</small></div><button id="motionSwitch" class="switch ${motionReduced?'on':''}" role="switch" aria-checked="${motionReduced}" aria-label="움직임 줄이기"></button></div>
<div class="setting-row"><div><strong>경량 화면</strong><small>고해상도 렌더링 제한</small></div><button id="lightSwitch" class="switch ${lowPower?'on':''}" role="switch" aria-checked="${lowPower}" aria-label="경량 화면 설정"></button></div>
<div class="setting-row"><div><strong>큰 글씨로 보기</strong><small>관광 해설과 안내 글자 확대</small></div><button id="typeSwitch" class="switch ${largeText?'on':''}" role="switch" aria-checked="${largeText}" aria-label="큰 글씨 설정"></button></div>
<p class="credit">관광 정보: 의왕시 문화관광 및 의왕시 2023년 보도자료. 실측 지도 아님 · 입장권·상업 시설과 무관한 개인 제작 시범 앱.</p>`);
$('soundSwitch').onclick=()=>{soundEnabled=!soundEnabled;updateSwitch('soundSwitch',soundEnabled);if(soundEnabled)unlockAudio();else stopAudio()};
$('motionSwitch').onclick=()=>{motionReduced=!motionReduced;updateSwitch('motionSwitch',motionReduced)};
$('lightSwitch').onclick=()=>{lowPower=!lowPower;updateSwitch('lightSwitch',lowPower);resize()};
$('typeSwitch').onclick=()=>{largeText=!largeText;document.body.classList.toggle('large-type',largeText);updateSwitch('typeSwitch',largeText)};}
function updateSwitch(id,on){$(id).classList.toggle('on',on);$(id).setAttribute('aria-checked',String(on));}
let motionReduced=reduceMotion,lowPower=false,largeText=false;
$('placeBtn').onclick=openPlace;
$('handBtn').onclick=()=>{const nearest=stops.map(s=>({s,p:samplePath(s.d)})).map(x=>({...x,d:Math.hypot(player.x-x.p.x,player.z-x.p.z)})).sort((a,b)=>a.d-b.d)[0];
  if(nearest.d<20)openStop(nearest.s);else openSheet('주변 살펴보기','INTERACTION',`<p class="sheet-lead">데크를 따라 천천히 걸으며 작은 이야기 지점을 찾아보세요.</p><p>호수가 보이는 방향을 터치하면 물결이 퍼져요. 이야기 지점 가까이에서는 작은 말풍선이 나타납니다.</p><span class="info-tag">물결 만들기</span><span class="info-tag">안내 표지 읽기</span>`);};
$('chatBtn').onclick=()=>{const near=stops.map(s=>({...s,p:samplePath(s.d)})).sort((a,b)=>Math.hypot(player.x-a.p.x,player.z-a.p.z)-Math.hypot(player.x-b.p.x,player.z-b.p.z))[0];openSheet('놀러왕, 의왕!','OPTIONAL GUIDE',`<p class="sheet-lead">이곳은 백운호수에서 영감을 받은 작은 3D 산책길이에요.</p><p>시작부터 끝까지 직접 자유롭게 걸을 수도 있고, 호수에 관한 이야기를 선택해서 들을 수도 있어요.</p><p>지금 가까운 이야기: <strong>${near.name}</strong></p><button class="sheet-action" id="guideStory">가까운 이야기 보기 ↗</button><p class="credit">자동 대화형 AI 가이드가 아닌 선택형 안내 콘텐츠입니다.</p>`);$('guideStory').onclick=()=>openStop(near)};
labels.forEach(el=>{el.onclick=()=>{const s=stops.find(s=>s.id===el.dataset.point);openStop(s)}});

// Procedural Web Audio, only enabled by a user gesture.
function createAudio(){if(audio)return audio;const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return null;try{const ctx=new AC(),master=ctx.createGain();master.gain.value=.23;master.connect(ctx.destination);
 const buffer=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate),data=buffer.getChannelData(0);let prior=0;for(let i=0;i<data.length;i++){const white=Math.random()*2-1;prior=(prior+.024*white)/1.024;data[i]=prior*3.2;}
 const src=ctx.createBufferSource();src.buffer=buffer;src.loop=true;const filter=ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=720;const ambient=ctx.createGain();ambient.gain.value=.12;src.connect(filter);filter.connect(ambient);ambient.connect(master);src.start();audio={ctx,master,src,ambient,lastStep:0,lastBird:0};return audio;}catch(e){console.warn('Audio unavailable',e);return null;}}
function unlockAudio(){if(!soundEnabled)return;let a=createAudio();if(a&&a.ctx.state==='suspended')a.ctx.resume().catch(()=>{});if(a)a.master.gain.setTargetAtTime(.23,a.ctx.currentTime,.1)}
function stopAudio(){if(audio)audio.master.gain.setTargetAtTime(0,audio.ctx.currentTime,.09)}
function beep(freq=510,duration=.11,volume=.07,type='sine'){if(!soundEnabled||!audio)return;const a=audio,t=a.ctx.currentTime,o=a.ctx.createOscillator(),g=a.ctx.createGain();o.type=type;o.frequency.setValueAtTime(freq,t);o.frequency.exponentialRampToValueAtTime(Math.max(130,freq*.72),t+duration);g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(volume,t+.018);g.gain.exponentialRampToValueAtTime(.001,t+duration+.10);o.connect(g);g.connect(a.master);o.start(t);o.stop(t+duration+.15)}
function speak(text){stopSpeak();if(!('speechSynthesis' in window)){toast('이 브라우저는 음성 해설을 지원하지 않아요');return;}let u=new SpeechSynthesisUtterance(text);u.lang='ko-KR';u.rate=.91;u.pitch=1.02;u.onend=()=>{};speechSynthesis.speak(u);}
function stopSpeak(){if('speechSynthesis'in window)speechSynthesis.cancel();}

function resize(){dpr=Math.min(window.devicePixelRatio||1,lowPower?1:1.65);width=Math.max(1,canvas.clientWidth);height=Math.max(1,canvas.clientHeight);canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);gl.viewport(0,0,canvas.width,canvas.height);}
window.addEventListener('resize',resize);resize();

// Pointer input: no joystick. Holding an upward drag continues moving; releasing stops.
function screenRay(sx,sy){const ndcX=(sx/width)*2-1,ndcY=1-(sy/height)*2,spread=Math.tan(CONFIG.fieldOfView*Math.PI/360);return norm(add3(camera.forward,add3(scale3(camera.right,ndcX*width/height*spread),scale3(camera.up,ndcY*spread))))}
function groundHit(sx,sy,y=-.09){const ray=screenRay(sx,sy);if(ray[1]>=-.003)return null;const t=(y-camera.eye[1])/ray[1];if(t<=0||t>300)return null;return add3(camera.eye,scale3(ray,t));}
function handleTap(x,y){const hit=groundHit(x,y);if(hit&&insideLake(hit[0],hit[2])){ripples.push({x:hit[0],z:hit[2],t:elapsed});if(ripples.length>5)ripples.shift();beep(440+random(0,95),.16,.05);if(!visited.has('water')){visited.add('water');toast('호수에 작은 물결이 퍼졌어요')}}}
canvas.addEventListener('pointerdown',e=>{if(!started||sheetOpen)return;e.preventDefault();try{canvas.setPointerCapture(e.pointerId)}catch(err){};pointer.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(pointer.size===1){finger={id:e.pointerId,startX:e.clientX,startY:e.clientY,lastX:e.clientX,lastY:e.clientY,dy:0,steer:0};moved=false;twoFinger.active=false;}
 if(pointer.size===2){let pts=[...pointer.values()],dx=pts[1].x-pts[0].x,dy=pts[1].y-pts[0].y;twoFinger={active:true,dist:Math.hypot(dx,dy),cx:(pts[0].x+pts[1].x)/2};finger=null;player.speed=0;}
},{passive:false});
canvas.addEventListener('pointermove',e=>{if(!pointer.has(e.pointerId)||!started||sheetOpen)return;e.preventDefault();const prev=pointer.get(e.pointerId);pointer.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(pointer.size===2){const pts=[...pointer.values()];let dx=pts[1].x-pts[0].x,dy=pts[1].y-pts[0].y,dist=Math.hypot(dx,dy),cx=(pts[0].x+pts[1].x)/2;if(twoFinger.active){camera.orbit=clamp(camera.orbit-(cx-twoFinger.cx)*.010,-1.5,1.5);camera.zoom=clamp(camera.zoom*twoFinger.dist/dist,.70,1.55)}twoFinger={active:true,dist,cx};return;}
 if(finger&&finger.id===e.pointerId){let dx=e.clientX-finger.lastX,dy=finger.startY-e.clientY;finger.lastX=e.clientX;finger.lastY=e.clientY;finger.dy=dy;if(Math.hypot(e.clientX-finger.startX,e.clientY-finger.startY)>CONFIG.tapThreshold){moved=true;hint.classList.remove('visible');}
  if(moved){player.heading-=dx*CONFIG.steerPerPixel;camera.orbit=smooth(camera.orbit,0,4,.016);}}
},{passive:false});
function endPointer(e){if(!pointer.has(e.pointerId))return;const was=pointer.get(e.pointerId);pointer.delete(e.pointerId);
 if(finger&&finger.id===e.pointerId){if(!moved&&started&&!sheetOpen)handleTap(was.x,was.y);finger=null;}
 if(pointer.size===0)twoFinger.active=false;
 else if(pointer.size===1){let [id,pt]=[...pointer][0];finger={id,startX:pt.x,startY:pt.y,lastX:pt.x,lastY:pt.y,dy:0};moved=true;}
}
canvas.addEventListener('pointerup',endPointer);canvas.addEventListener('pointercancel',endPointer);canvas.addEventListener('lostpointercapture',endPointer);
// Desktop keyboard is only an optional testing aid; touch drag is the intended interface.
const keys=new Set();addEventListener('keydown',e=>{if(['ArrowUp','ArrowLeft','ArrowRight','KeyW','KeyA','KeyD'].includes(e.code)){keys.add(e.code);if(started&&!sheetOpen)e.preventDefault();}});addEventListener('keyup',e=>keys.delete(e.code));addEventListener('blur',()=>{keys.clear();finger=null;pointer.clear()});
$('startBtn').onclick=()=>{started=true;introOpen=false;cover.classList.add('closed');setTimeout(()=>cover.hidden=true,650);if(soundEnabled)unlockAudio();setTimeout(()=>hint.classList.add('visible'),950);setTimeout(()=>hint.classList.remove('visible'),7600);};

function update(dt){if(!started||sheetOpen)return;let desired=0;if(finger&&moved)desired=clamp((finger.dy-5)/95,0,1)*CONFIG.walkSpeed;
 if(keys.has('ArrowUp')||keys.has('KeyW'))desired=CONFIG.walkSpeed;if(keys.has('ArrowLeft')||keys.has('KeyA'))player.heading-=dt*1.7;if(keys.has('ArrowRight')||keys.has('KeyD'))player.heading+=dt*1.7;
 player.speed=smooth(player.speed,desired,desired>player.speed?CONFIG.walkAcceleration:CONFIG.stopDamping,dt);
 if(player.speed>.025){let nx=player.x-Math.sin(player.heading)*player.speed*dt,nz=player.z-Math.cos(player.heading)*player.speed*dt;
   const near=distanceToPath(nx,nz);
   if(near.distance<2.0&&near.at<totalPath-.35){player.x=nx;player.z=nz;player.walked+=player.speed*dt;player.walkPhase+=dt*player.speed*7;}
   else{player.speed*=.2;if(elapsed-lastCollisionToast>4){toast('산책로를 따라 걸어보세요');lastCollisionToast=elapsed}}}
 if(audio&&soundEnabled&&player.speed>1.4&&elapsed-audio.lastStep>.42){beep(150+random(0,35),.035,.014,'triangle');audio.lastStep=elapsed;}
 if(audio&&soundEnabled&&elapsed-audio.lastBird>random(7.5,12)){beep(800+random(0,250),.19,.011,'sine');audio.lastBird=elapsed;}
 progressUpdate();
}
function updateCamera(dt){let forward=[-Math.sin(player.heading),0,-Math.cos(player.heading)],orbitYaw=player.heading+camera.orbit,back=[Math.sin(orbitYaw),0,Math.cos(orbitYaw)];
 let target=[player.x+forward[0]*7.2-1.15,1.35,player.z+forward[2]*7.2];
 let eye=[player.x+back[0]*CONFIG.baseDistance*camera.zoom,CONFIG.baseHeight*camera.zoom,player.z+back[2]*CONFIG.baseDistance*camera.zoom];
 let responsiveness=motionReduced?1.7:CONFIG.cameraFollow;
 camera.eye=camera.eye.map((v,i)=>smooth(v,eye[i],responsiveness,dt));camera.target=camera.target.map((v,i)=>smooth(v,target[i],responsiveness,dt));
 camera.forward=norm(sub3(camera.target,camera.eye));camera.right=norm(cross(camera.forward,[0,1,0]));camera.up=norm(cross(camera.right,camera.forward));
 vp=matMul(matPerspective(CONFIG.fieldOfView*Math.PI/180,width/height,.1,450),matLookAt(camera.eye,camera.target));}
function drawSolid(mesh,model){gl.useProgram(solidProg);gl.uniformMatrix4fv(L.u_vp,false,vp);gl.uniformMatrix4fv(L.u_model,false,model);gl.uniform3fv(L.u_eye,camera.eye);useMesh(mesh,solidProg,L);gl.drawArrays(gl.TRIANGLES,0,mesh.count)}
function bodyPart(mesh,position,size,heading=player.heading){drawSolid(mesh,matTransform(position,heading,size));}
function drawCharacter(){const x=player.x,z=player.z,bob=player.speed>.07?Math.sin(player.walkPhase*2)*.045:Math.sin(elapsed*1.2)*.018;
 const rootY=deckY+.20+bob,c=Math.cos(player.heading),s=Math.sin(player.heading);
 function at(dx,dy,dz){return [x+c*dx+s*dz,rootY+dy,z-s*dx+c*dz]}
 bodyPart(shape.shadow,[x,deckY+.05,z],[.8,.025,.65],0);
 const legSwing=player.speed>.25?Math.sin(player.walkPhase)*.14:0;
 bodyPart(shape.pants,at(-.25,.36,legSwing),[.22,.49,.25]);bodyPart(shape.pants,at(.25,.36,-legSwing),[.22,.49,.25]);
 bodyPart(shape.shoe,at(-.25,.13,legSwing-.04),[.24,.18,.36]);bodyPart(shape.shoe,at(.25,.13,-legSwing-.04),[.24,.18,.36]);
 bodyPart(shape.body,at(0,1.18,0),[.72,.69,.58]);bodyPart(shape.pack,at(0,1.16,.45),[.54,.65,.25]);
 bodyPart(shape.limb,at(-.56,1.12,-legSwing*.45),[.22,.43,.22]);bodyPart(shape.limb,at(.56,1.12,legSwing*.45),[.22,.43,.22]);
 bodyPart(shape.head,at(0,2.10,-.015),[.52,.53,.5]);bodyPart(shape.hair,at(0,2.43,.025),[.56,.3,.52]);
 bodyPart(shape.cap,at(0,2.60,-.13),[.57,.12,.61]);bodyPart(shape.blush,at(-.35,2.04,-.39),[.11,.075,.045]);bodyPart(shape.blush,at(.35,2.04,-.39),[.11,.075,.045]);}
function drawWater(){gl.useProgram(waterProg);gl.uniformMatrix4fv(W.u_vp,false,vp);gl.uniform1f(W.u_time,elapsed);let arr=new Float32Array(15);for(let i=0;i<5;i++){let r=ripples[i];if(r){arr[i*3]=r.x;arr[i*3+1]=r.z;arr[i*3+2]=r.t;}else{arr[i*3+2]=-1000}}gl.uniform3fv(W['u_ripples[0]'],arr);
 gl.bindBuffer(gl.ARRAY_BUFFER,waterMesh.buffer);gl.enableVertexAttribArray(W.a_pos);gl.vertexAttribPointer(W.a_pos,3,gl.FLOAT,false,36,0);gl.drawArrays(gl.TRIANGLES,0,waterMesh.count);}
function frame(now){if(!running)return;let dt=clamp((now-lastTime)/1000,0,.095);lastTime=now;elapsed+=dt;update(dt);updateCamera(dt);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.disable(gl.BLEND);
 drawSolid(staticMesh,matIdentity());gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);drawWater();gl.depthMask(true);gl.disable(gl.BLEND);drawCharacter();
 if(started&&!sheetOpen)updateLabels();requestAnimationFrame(frame);}
requestAnimationFrame(frame);
if('serviceWorker' in navigator && location.protocol!=='file:')addEventListener('load',()=>navigator.serviceWorker.register('./sw.js', {scope: './'}).catch(err=>console.warn('PWA',err)));
// Diagnostics for test automation. No remote calls or analytics.
window.__JOY_UIWANG_TEST__={getState:()=>({started,position:{x:player.x,z:player.z},speed:player.speed,progress:cachedProgress,ripples:ripples.length,visited:[...visited],renderTriangles:staticMesh.triangles}),getBounds:()=>({width,height,dpr}),showInfo:()=>openStop(stops[0]),setPosition:d=>{let p=samplePath(d);player.x=p.x;player.z=p.z;player.heading=Math.atan2(-p.dx,-p.dz);progressUpdate()}};
})();
