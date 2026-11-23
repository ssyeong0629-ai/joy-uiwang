/* 놀러왕 캐릭터 모델 (독자 디자인). 체형은 사용자가 준 참고 인형 비율:
   큰 둥근 머리, 목 없이 이어지는 달걀형 몸통, 굵고 긴 팔과 큰 벙어리손, 짧은 다리, 둥근 신발.
   모든 형태는 코드로 만든 매끈한 곡면(회전체·튜브)이고, 옷은 같은 몸에 겹쳐 입는 방식. */
import * as THREE from '../vendor/three.module.min.js';
export const HEAD={y:2.23,rx:.63,ry:.62,rz:.6};
export const CAP_TOP=3.08;
const V2=(x,y)=>new THREE.Vector2(x,y),V3=(x,y,z)=>new THREE.Vector3(x,y,z);
const mix=(a,b,t)=>a+(b-a)*t;
// soft felt/cloth look: matte with a gentle sheen on the rim
const cloth=(color,o={})=>new THREE.MeshPhysicalMaterial({color,roughness:.9,metalness:0,sheen:.55,sheenRoughness:.75,sheenColor:new THREE.Color(color).lerp(new THREE.Color(0xffffff),.45),...o});
const mat=(color,o={})=>new THREE.MeshStandardMaterial({color,roughness:.75,metalness:0,...o});
const flat=color=>new THREE.MeshBasicMaterial({color});
export const SEASONS={
  spring:{label:'봄',top:0xfff4dc,coach:0xf3b3c1,trim:0xeaa1b0,sleeve:'long',lower:'pants',lowerColor:0x9fbed1,hat:'cap',hatColor:0xf4dfbe,shoe:0x9e978e,hands:null,bag:'flower',strap:0xd98a9c,magpie:'azalea'},
  summer:{label:'여름',top:0xf7f4ec,trim:0x86c3d3,sleeve:'short',lower:'shorts',lowerColor:0xd9bf9a,hat:'straw',hatColor:0xe6c98a,shoe:0x9bb8c8,hands:null,bag:'canteen',strap:0xd3b692,magpie:'cap'},
  autumn:{label:'가을',top:0xf4ecdc,trim:0xc58c43,cardigan:0xedaa4b,sleeve:'long',lower:'pants',lowerColor:0x654630,hat:'bucket',hatColor:0xb08b61,shoe:0x6f5442,hands:null,bag:'drawstring',strap:0x8f5a2e,magpie:'acorn'},
  winter:{label:'겨울',top:0xf3e6d3,trim:0xd9ccb3,sleeve:'puffy',lower:'pants',lowerColor:0x354151,hat:'beanie',hatColor:0xbd4935,shoe:0x8a6a50,hands:0xbd4935,bag:'cushion',strap:0xd9cfbd,magpie:'knit',padding:true,scarf:0xbd4935}
};
export function seasonForDate(d=new Date()){const m=d.getMonth()+1;return m>=3&&m<=5?'spring':m>=6&&m<=8?'summer':m>=9&&m<=11?'autumn':'winter';}

// ---------- torso shape (shared by every garment layer) ----------
const TORSO_Y=.63,ZS=.86;
const PROF=new THREE.SplineCurve([[0,0],[.2,.012],[.33,.07],[.39,.2],[.4,.33],[.37,.5],[.31,.7],[.25,.86],[.2,.95],[.1,.985],[0,.99]].map(([r,y])=>V2(r,y))).getPoints(120);
function rAt(y){if(y<=0)return 0;for(let i=1;i<PROF.length;i++)if(y<=PROF[i].y){const a=PROF[i-1],b=PROF[i];return mix(a.x,b.x,(y-a.y)/((b.y-a.y)||1));}return 0;}
function torsoPt(a,yl,off=0,sc=1){const r=rAt(yl)*sc+off;return V3(Math.sin(a)*r,TORSO_Y+yl,-Math.cos(a)*r*ZS);}
// layer profile between y0..y1: radius = body*sc+off, soft rolled hem at the bottom, closes at the top if y1 reaches the neck
function layerProf(y0,y1,sc=1,off=0,{puff=null,closeTop=true,topRoll=false}={}){
  const R=y=>rAt(y)*sc+off,pts=[],n=Math.max(8,Math.round((y1-y0)*90));
  pts.push(V2(Math.max(0,rAt(y0)*.97),y0+.004),V2(R(y0)-.012,y0-.006),V2(R(y0),y0+.014));
  for(let i=1;i<=n;i++){const y=y0+.014+(y1-y0-.014)*i/n;pts.push(V2(R(y)*(puff?puff((y-y0)/(y1-y0)):1),y));}
  if(closeTop)pts.push(V2(0,y1+.004));else if(topRoll)pts.push(V2(R(y1)-.012,y1+.008),V2(Math.max(0,rAt(y1)*.97),y1+.002));
  return pts;}
// generic smooth tube; outward=true orients a flat ribbon so it lies on the body
function tube(pts,m,{closed=false,w=.05,d=null,segU=90,segV=18,outward=false,taper=null}={}){
  const curve=new THREE.CatmullRomCurve3(pts,closed,'centripetal'),fr=curve.computeFrenetFrames(segU,closed),pos=[],idx=[];
  const P=V3(0,0,0),T=V3(0,0,0),O=V3(0,0,0),W=V3(0,0,0),D=V3(0,0,0);
  for(let i=0;i<=segU;i++){const t=i/segU,tt=closed?t%1:t;curve.getPointAt(tt,P);
    if(outward){curve.getTangentAt(tt,T);O.set(P.x,P.y-Math.min(Math.max(P.y,TORSO_Y+.3),TORSO_Y+.82),P.z).normalize();W.crossVectors(T,O).normalize();D.crossVectors(W,T).normalize();}
    else{W.copy(fr.normals[i]);D.copy(fr.binormals[i]);}
    const k=taper?taper(t):1,rw=w*k,rd=(d??w)*k;
    for(let j=0;j<=segV;j++){const v=j/segV*Math.PI*2,c=Math.cos(v)*rw,s=Math.sin(v)*rd;pos.push(P.x+W.x*c+D.x*s,P.y+W.y*c+D.y*s,P.z+W.z*c+D.z*s);}}
  for(let i=0;i<segU;i++)for(let j=0;j<segV;j++){const a=i*(segV+1)+j,b=a+segV+1;idx.push(a,b,a+1,b,b+1,a+1);}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();
  const mesh=new THREE.Mesh(g,m);mesh.castShadow=mesh.receiveShadow=true;return mesh;}
const roundTip=e=>t=>t<e?Math.sqrt(Math.max(0,1-((e-t)/e)**2)):t>1-e?Math.sqrt(Math.max(0,1-((t-(1-e))/e)**2)):1;
function onHead(group,mesh,lx,ly,lift,roll=0){
  const u=lx/HEAD.rx,v=(ly-HEAD.y)/HEAD.ry,depth=HEAD.rz*Math.sqrt(Math.max(0,1-u*u-v*v));
  const n=V3(lx/(HEAD.rx*HEAD.rx),(ly-HEAD.y)/(HEAD.ry*HEAD.ry),-depth/(HEAD.rz*HEAD.rz)).normalize(),up=V3(0,1,0);
  const yAx=up.clone().addScaledVector(n,-up.dot(n)).normalize(),xAx=V3(0,0,0).crossVectors(yAx,n);
  mesh.position.set(lx,ly,-depth).addScaledVector(n,lift);mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAx,yAx,n));if(roll)mesh.rotateZ(roll);group.add(mesh);return mesh;}

export function makeCharacter(season='spring'){
  const S=SEASONS[season]||SEASONS.spring;
  const root=new THREE.Group(),body=new THREE.Group();root.add(body);
  const add=(parent,geo,m,x=0,y=0,z=0,sx=1,sy=1,sz=1)=>{const o=new THREE.Mesh(geo,m);o.position.set(x,y,z);o.scale.set(sx,sy,sz);o.castShadow=o.receiveShadow=true;parent.add(o);return o;};
  const lathe=(parent,pts,m,y=0,zs=ZS,seg=64,phiStart=0,phiLen=Math.PI*2)=>add(parent,new THREE.LatheGeometry(pts,seg,phiStart,phiLen),m,0,y,0,1,1,zs);
  // Interpolate through the design profile, including the rounded return at a hem.
  function smoothProfile(points,steps=3){
    const curve=new THREE.CatmullRomCurve3(points.map(([r,y])=>V3(r,y,0)));
    return curve.getPoints((points.length-1)*steps).map(p=>V2(Math.max(0,p.x),p.y));
  }
  const sph=(w=40,h=28)=>new THREE.SphereGeometry(1,w,h);
  const skinM=mat(0xf6d4b3,{roughness:.6}),topM=cloth(S.top),trimM=cloth(S.trim),lowM=cloth(S.lowerColor),
        sockM=cloth(0xf6f2ea),shoeM=mat(S.shoe,{roughness:.6}),soleM=mat(0xefe9dc,{roughness:.7}),handM=S.hands?cloth(S.hands):skinM,hairM=mat(0x503521,{roughness:.8}),
        hatM=cloth(S.hatColor,{side:THREE.DoubleSide}),btnM=mat(0xe9c766,{roughness:.45});
  const sleeveM=S.coach?cloth(S.coach):S.cardigan?cloth(S.cardigan):S.padding?cloth(S.top,{roughness:.8}):topM;
  // ----- legs: shoes, socks, shorts or long trousers (pivot at the hip) -----
  const longLeg=S.lower!=='shorts';
  const legSpacing=.199;
  const legs=[-legSpacing,legSpacing].map(x=>{const pv=new THREE.Group();pv.position.set(x,.66,0);body.add(pv);
    add(pv,sph(),shoeM,0,-.562,-.05,.186,.125,.253);
    lathe(pv,[V2(0,-.69),V2(.2,-.69),V2(.222,-.675),V2(.222,-.645),V2(.2,-.632),V2(0,-.632)],soleM,0,1,40).position.z=-.05;
    pv.children.at(-1).scale.set(.85,1,1.16);
    if(!longLeg)lathe(pv,[V2(0,-.29),V2(.15,-.29),V2(.158,-.31),V2(.162,-.345),V2(.152,-.37),V2(.148,-.42),V2(.14,-.47),V2(0,-.47)],sockM,0,1,40);
    const cuffY=longLeg?-.435:-.305;
    lathe(pv,[V2(.16,cuffY-.018),V2(.181,cuffY-.015),V2(.184,cuffY+.044),V2(.177,cuffY+.05)],lowM,0,1,40);
    return pv;});
  // ----- torso: top garment over the whole egg body -----
  lathe(body,layerProf(.243,.99,1,0),topM,TORSO_Y);
  add(body,sph(32,20),skinM,0,1.625,0,.145,.12,.135);
  lathe(body,[V2(.18,1.526),V2(.181,1.55),V2(.16,1.57),V2(.134,1.565)],S.cardigan?sleeveM:topM,0,.91,40);
  // lower body (waist of the trousers / overalls)
  // Each leg opens into half of the waist. The inner arcs share one inseam
  // and the outer arcs continue up to a single waistband.
  const vertices=[],faces=[],weights=[],weld=new Map(),sides=40;
  function vertex(x,y,z,weight){
    const key=[x,y,z].map(v=>Math.round(v*1e6)).join(',');
    if(weld.has(key))return weld.get(key);
    const id=weights.length;vertices.push(x,y,z);weights.push(weight);weld.set(key,id);return id;
  }
  function connect(lower,upper,count,side){
    for(let j=0;j<count;j++){
      const k=(j+1)%lower.length;
      const quad=[lower[j],upper[j],lower[k],lower[k],upper[j],upper[k]];
      faces.push(...(side>0?quad:quad.reverse()));
    }
  }
  for(const side of [-1,1]){
    let prev=[];
    const hem=longLeg?.207:.339;
    for(const [t,y,r,inseamY] of [[0,hem,.169,hem],[0,hem+.03,.177,hem+.03],[.02,.42,.18,.409],[.16,.525,.181,.438],[.41,.603,.184,.461],[.72,.675,.187,.478],[1,.744,.188,.489]]){
      const ring=[];
      for(let j=0;j<sides;j++){
        const a=j*2*Math.PI/sides,u=Math.sin(a),v=Math.cos(a);
        const inner=Math.max(0,-u);
        ring.push(vertex(side*mix(legSpacing+r*u,.383*Math.max(0,u),t),mix(y,inseamY,inner),
          -v*mix(r*1.10,.264,t),side*(1-t)));
      }
      if(prev.length)connect(prev,ring,sides,side);prev=ring;
    }
    prev=prev.slice(0,sides/2+1);
    const waist=.25;
    for(let row=0;row<=12;row++){
      const y=mix(.142,waist,row/12),r=Math.max(.388,rAt(y)*1.035+.004);
      const ring=prev.map((_,j)=>{
        const a=j*2*Math.PI/sides;
        return vertex(side*r*Math.sin(a),TORSO_Y+y,-Math.cos(a)*mix(.284,r*ZS,Math.min(1,row/4)),0);
      });
      connect(prev,ring,sides/2,side);prev=ring;
    }
  }
  const pants=new THREE.BufferGeometry(),rest=new Float32Array(vertices);
  const coords=new THREE.Float32BufferAttribute(vertices,3);
  pants.setAttribute('position',coords);pants.setIndex(faces);pants.computeVertexNormals();
  const garment=add(body,pants,lowM);garment.name='Trousers';garment.frustumCulled=false;
  let lastSwing=0;
  function poseTrousers(swing){
    if(Math.abs(swing-lastSwing)<.0001)return;lastSwing=swing;
    for(let i=0;i<weights.length;i++){
      if(!weights[i])continue;
      const angle=-weights[i]*swing,c=Math.cos(angle),sn=Math.sin(angle);
      const y=rest[3*i+1]-.66,z=rest[3*i+2];
      coords.setY(i,.66+c*y-sn*z);coords.setZ(i,sn*y+c*z);
    }
    coords.needsUpdate=true;pants.computeVertexNormals();
  }
  if(S.coach){
    const shell=cloth(S.coach,{side:THREE.DoubleSide});
    const opening=.19;
    lathe(body,layerProf(.26,.97,1.055,.008,{closeTop:false}),shell,TORSO_Y,ZS,72,Math.PI+opening,Math.PI*2-2*opening);
    // The two rounded collar leaves follow the neckline and turn onto the chest.
    const flap=new THREE.Shape();
    flap.moveTo(.01,.94);
    flap.quadraticCurveTo(.33,.975,.88,.94);
    flap.quadraticCurveTo(.97,.89,.79,.84);
    flap.bezierCurveTo(.62,.78,.33,.73,.22,.78);
    flap.quadraticCurveTo(.10,.85,.01,.94);
    for(const side of [-1,1]){
      const collar=new THREE.ExtrudeGeometry(flap,{depth:.009,bevelThickness:.005,bevelSize:.005,bevelSegments:3,curveSegments:16});
      const pos=collar.attributes.position;
      for(let i=0;i<pos.count;i++){
        const pt=torsoPt(side*pos.getX(i),pos.getY(i),.027+pos.getZ(i),1.055);
        pos.setXYZ(i,pt.x,pt.y,pt.z);
      }
      if(side>0){
        const winding=Array.from({length:pos.count},(_,i)=>i);
        for(let i=0;i<winding.length;i+=3)[winding[i+1],winding[i+2]]=[winding[i+2],winding[i+1]];
        collar.setIndex(winding);
      }
      collar.computeVertexNormals();add(body,collar,cloth(0xf6bfca,{side:THREE.DoubleSide}));
    }
    const snapM=mat(0xffedcb,{roughness:.48});
    for(const height of [.43,.66]){
      const point=torsoPt(.32,height,.024,1.055);
      const snap=add(body,sph(20,12),snapM,point.x,point.y,point.z,.027,.027,.012);
      snap.rotation.y=-.32;
    }
  }
  if(S.lower==='shorts'){ // summer tee: soft rolled hem over the shorts
    lathe(body,layerProf(.17,.3,1.05,.004,{closeTop:false,topRoll:true}),topM,TORSO_Y);
  }
  if(S.cardigan){ // open-front knit cardigan with rib hem, front bands and buttons
    const cM=sleeveM,ribM=cloth(S.trim);
    lathe(body,layerProf(.1,.97,1.06,.008,{closeTop:false}),cloth(S.cardigan,{side:THREE.DoubleSide}),TORSO_Y,ZS,64,Math.PI+.22,Math.PI*2-.44);
    for(const sd of [-1,1]){const pts=[];for(let k=0;k<=8;k++){const y=.1+k/8*.84;pts.push(torsoPt(sd*.22,y,.02,1.06));}body.add(tube(pts,ribM,{w:.032,segU:60,segV:14,taper:roundTip(.04)}));}
    const hem=[];for(let k=0;k<=24;k++){const a=.22+k/24*(Math.PI*2-.44);hem.push(torsoPt(a,.11,.02,1.06));}body.add(tube(hem,ribM,{w:.038,segU:120,segV:14,taper:roundTip(.02)}));
    for(const y of [.32,.5,.68]){const b=add(body,sph(20,14),mat(0x7a5a3c,{roughness:.5}),0,0,0,.03,.03,.018);b.position.copy(torsoPt(-.22,y,.05,1.06));b.lookAt(b.position.clone().add(V3(0,0,-1)));}
  }
  if(S.padding){ // padded jacket: four pillowy chambers built into the shape (no seam lines)
    lathe(body,layerProf(.1,.97,1.1,.01,{puff:t=>1+.065*Math.sin(Math.PI*4*Math.min(1,t/0.92))**2}),cloth(S.top,{roughness:.8}),TORSO_Y,.88,72);
  }
  if(S.cardigan||S.padding){
    const zipM=mat(S.padding?0xd2c2a9:0xaf7741);
    const line=[];
    for(let i=0;i<=24;i++){
      const t=i/24,y=.12+.76*t;
      const puff=S.padding?1+.065*Math.sin(Math.PI*4*(y-.1)/(.87*.92))**2:1;
      const point=torsoPt(S.cardigan?.22:0,y,.016,(S.padding?1.1:1.06)*puff);
      line.push(point);
    }
    body.add(tube(line,zipM,{w:.01,segU:48,segV:8}));
    const pull=line.at(-4);
    const loop=add(body,new THREE.TorusGeometry(.023,.007,8,16),zipM,pull.x,pull.y-.023,pull.z-.018);
    loop.scale.y=1.5;
  }
  // ----- arms (pivot at the shoulder): long, thick, hanging slightly outward; big mitten hands -----
  const arms=[-1,1].map(sd=>{const pv=new THREE.Group();pv.position.set(.235*sd,1.52,0);pv.rotation.z=.31*sd;body.add(pv);
    if(S.sleeve==='puffy'){
      const profile=smoothProfile([[0,-.69],[.117,-.687],[.143,-.671],[.157,-.60],[.156,-.50],
        [.149,-.465],[.160,-.42],[.168,-.31],[.157,-.24],[.167,-.18],[.17,-.065],
        [.156,.025],[.12,.087],[.078,.121],[0,.133]]);
      lathe(pv,profile,sleeveM,0,.95,40);
    }
    else if(S.sleeve==='short'){
      const sleeve=smoothProfile([[0,-.235],[.122,-.236],[.14,-.231],[.145,-.215],
        [.141,-.19],[.137,-.08],[.126,.024],[.106,.060],[.074,.086],[0,.102]]);
      lathe(pv,sleeve,topM,0,.95,40);
      lathe(pv,[V2(0,-.16),V2(.104,-.17),V2(.108,-.4),V2(.11,-.62),V2(.1,-.67),V2(0,-.675)],skinM,0,.95,32);
    }else if(S.cardigan){
      const sleeve=smoothProfile([[0,-.685],[.122,-.685],[.139,-.671],[.144,-.622],
        [.139,-.595],[.135,-.573],[.138,-.30],[.135,-.05],[.123,.036],[.088,.077],[0,.10]]);
      lathe(pv,sleeve,sleeveM,0,.95,40);
    }else{
      lathe(pv,[V2(0,.075),V2(.085,.068),V2(.123,.036),V2(.135,-.05),V2(.138,-.3),V2(.135,-.56),V2(.13,-.62),V2(0,-.63)],sleeveM,0,.95,40);
      lathe(pv,[V2(0,-.58),V2(.138,-.585),V2(.145,-.61),V2(.142,-.67),V2(.128,-.69),V2(0,-.69)],S.cardigan?cloth(S.trim):trimM,0,.95,40);
    }
    add(pv,sph(),handM,0,-.80,-.005,.134,.155,.129);
    add(pv,sph(24,18),handM,-.091*sd,-.770,-.054,.055,.072,.055);
    // Bend every sleeve section along the same centreline. The shoulder stays
    // anchored, the elbow bows out, and the wrist rounds forward toward the hip.
    for(const mesh of pv.children){
      const profile=mesh.geometry.parameters?.points;
      if(profile){
        const sampled=[profile[0]];
        for(let k=1;k<profile.length;k++){
          const from=profile[k-1],to=profile[k],steps=Math.max(1,Math.ceil(from.distanceTo(to)/.035));
          for(let j=1;j<=steps;j++)sampled.push(from.clone().lerp(to,j/steps));
        }
        mesh.geometry=new THREE.LatheGeometry(sampled,mesh.geometry.parameters.segments);
      }
      mesh.updateMatrix();
      mesh.geometry.applyMatrix4(mesh.matrix);
      mesh.position.set(0,0,0);mesh.scale.set(1,1,1);
      const coords=mesh.geometry.attributes.position;
      for(let j=0;j<coords.count;j++){
        const y=coords.getY(j),t=THREE.MathUtils.clamp(-y/.81,0,1);
        const elbow=Math.sin(Math.PI*t);
        const offset=.012*elbow+.018*t;
        coords.setXYZ(j,coords.getX(j)*(.86+.10*t)+sd*offset,y*.89,coords.getZ(j)*.96+.014*elbow-.038*t*t);
      }
      mesh.geometry.computeVertexNormals();
    }
    return pv;});
  // ----- winter scarf: ONE smooth continuous tube (end, once around the neck, end) -----
  if(S.scarf){
    // a soft closed ring around the neck + one end that starts inside the ring and hangs down the front.
    // The ring never crosses itself and the end's start is hidden inside the ring, so no seams show.
    const R=.31,ring=[];for(let k=0;k<24;k++){const u=k/24*Math.PI*2;ring.push(V3(Math.cos(u)*R,1.575+Math.sin(u)*.035,Math.sin(u)*R*.95));}
    const sm=cloth(S.scarf);
    body.add(tube(ring,sm,{closed:true,w:.115,segU:160,segV:28}));
    const end=new THREE.Shape();
    end.moveTo(-.09,0);end.lineTo(.09,0);end.lineTo(.09,-.55);end.quadraticCurveTo(.09,-.57,.075,-.57);end.lineTo(-.075,-.57);end.quadraticCurveTo(-.09,-.57,-.09,-.55);end.closePath();
    const tail=add(body,new THREE.ExtrudeGeometry(end,{depth:.035,bevelThickness:.009,bevelSize:.009,bevelSegments:3}),sm,-.14,1.52,-.365);
    tail.rotation.x=.17;tail.rotation.z=-.05;
  }
  // ----- bags (each season has its own bag SHAPE) -----
  const sc=S.padding?1.1:S.coach?1.055:1,off=S.padding?.03:.018,backZ=rAt(.5)*sc*ZS+off;
  const strapM=cloth(S.strap);
  if(S.bag!=='canteen')for(const sd of [-1,1])
    body.add(tube([torsoPt(sd*(Math.PI-.42),.8,off+.012,sc),V3(sd*.22,1.645,.07),torsoPt(sd*.62,.8,off+.012,sc),torsoPt(sd*1.0,.6,off+.012,sc),torsoPt(sd*1.6,.45,off+.012,sc),torsoPt(sd*(Math.PI-.62),.44,off+.012,sc)],strapM,{w:.042,d:.014,outward:true,segU:90,segV:14}));
  if(S.bag==='flower'){const pk=cloth(0xf0a6b6),ct=cloth(0xf4d27a);
    add(body,sph(),cloth(0x6689a8),0,1.12,backZ+.06,.26,.265,.135);
    for(let i=0;i<5;i++){const a=i/5*Math.PI*2;add(body,sph(),pk,Math.sin(a)*.14,1.14+Math.cos(a)*.14,backZ+.18,.093,.098,.065);}
    add(body,sph(),ct,0,1.14,backZ+.21,.063,.065,.054);}
  if(S.bag==='drawstring'){
    const canvas=cloth(0xeaa540),cord=cloth(0xa66b33);
    add(body,sph(),canvas,0,1.13,backZ+.10,.276,.285,.14);
    add(body,sph(),cloth(0xf2b85e),0,1.24,backZ+.18,.235,.145,.085);
    for(const side of [-1,1]){
      body.add(tube([V3(side*.17,1.27,backZ+.20),V3(side*.12,1.17,backZ+.27),V3(side*.045,1.13,backZ+.27)],cord,{w:.012,segU:20,segV:8}));
      add(body,sph(12,10),cord,side*.045,1.12,backZ+.27,.02,.026,.018);
    }
  }
  if(S.bag==='cushion'){const fm=cloth(0xf4efe4,{roughness:1});add(body,sph(),fm,0,1.12,backZ+.16,.31,.3,.17);
    add(body,new THREE.CapsuleGeometry(.05,.3,12,20),fm,0,1.43,backZ+.12).rotation.z=Math.PI/2;}
  if(S.bag==='canteen'){const bm=cloth(0x8ccbd9),rim=cloth(0xf4f1e8),a=.62,n=V3(Math.sin(a),0,-Math.cos(a));
    const c=torsoPt(a,.3,.12);const disc=[[0,-.055],[.14,-.055],[.185,-.04],[.205,0],[.185,.04],[.14,.055],[0,.055]].map(([x,y])=>V2(x,y));
    const d=add(body,new THREE.LatheGeometry(disc,48),bm);d.position.copy(c);d.quaternion.setFromUnitVectors(V3(0,1,0),n);
    const r=add(body,new THREE.TorusGeometry(.2,.02,12,48),rim);r.position.copy(c);r.quaternion.setFromUnitVectors(V3(0,0,1),n);
    body.add(tube([torsoPt(.5,.42,.03),torsoPt(.05,.62,.03),torsoPt(-.4,.8,.03),V3(-.21,1.65,0),torsoPt(-(Math.PI-.5),.8,.03),torsoPt(Math.PI,.62,.03),torsoPt(Math.PI-.6,.44,.03),torsoPt(1.5,.36,.03),torsoPt(.95,.33,.07)],rim,{closed:true,w:.024,segU:140,segV:12}));}
  if(S.bag==='canteen'){
    const binoculars=new THREE.Group();
    binoculars.name='Binoculars';
    binoculars.position.set(0,1.215,-.334);
    binoculars.rotation.x=.86;
    body.add(binoculars);
    const casing=mat(0x285d59),ivory=mat(0xf3e8ce),glass=mat(0x24444c,{roughness:.24});
    const barrel=smoothProfile([[0,-.125],[.069,-.125],[.080,-.114],[.081,-.081],
      [.073,.026],[.052,.062],[.051,.113],[.045,.122],[0,.122]]);
    add(binoculars,sph(24,16),casing,0,.018,0,.100,.031,.034);
    const tether=cloth(0x55776b);
    for(const side of [-1,1]){
      const x=side*.096;
      lathe(binoculars,barrel,casing,0,1,36).position.x=x;
      lathe(binoculars,[V2(.060,-.130),V2(.077,-.130),V2(.081,-.125),V2(.081,-.108)],ivory,0,1,36).position.x=x;
      add(binoculars,sph(28,16),glass,x,-.129,0,.064,.008,.064);
      const lug=V3(side*.15,.047,0);
      add(binoculars,sph(18,12),casing,lug.x,lug.y,0,.026,.022,.022);
      const end=binoculars.localToWorld(lug.clone());
      body.add(tube([V3(side*.13,1.595,.019),torsoPt(side*.67,.91,.018),
        torsoPt(side*.47,.78,.021),end],tether,{w:.012,segU:40,segV:10}));
    }
  }
  // ----- head: big round head, round ears, hair, flat painted face, hat -----
  const headG=new THREE.Group();headG.scale.set(1.075,1,1.025);body.add(headG);
  add(headG,sph(64,48),skinM,0,HEAD.y,0,HEAD.rx,HEAD.ry,HEAD.rz);
  for(const sd of [-1,1]){add(headG,sph(),skinM,.605*sd,2.045,.01,.14,.155,.13);}
  add(headG,sph(48,36),hairM,0,2.38,.12,.642,.58,.595);
  if(S.hat==='bucket'){
    const crown=[[.52,2.42],[.77,2.41],[.845,2.445],[.84,2.48],[.72,2.63],[.655,2.69],[.60,2.91],[.55,3.005],[.46,3.044],[.28,3.062],[0,3.065]];
    const profile=smoothProfile(crown,5);
    lathe(headG,profile,hatM,0,1.015);
    const thread=cloth(0xc7a781);
    for(const y of [2.482,2.52,2.697,2.73]){
      const hi=profile.findIndex((point,i)=>i>0&&point.y>=y&&profile[i-1].y<y);
      const lo=profile[hi-1],up=profile[hi];
      const r=mix(lo.x,up.x,(y-lo.y)/(up.y-lo.y))+.001;
      const seam=add(headG,new THREE.TorusGeometry(r,.006,6,64),thread,0,y,0);
      seam.rotation.x=Math.PI/2;seam.scale.y=1.015;
    }
    for(const side of [-1,1]){
      const eyelet=add(headG,new THREE.TorusGeometry(.023,.006,8,18),btnM,.615*side,2.84,0);
      eyelet.rotation.y=Math.PI/2;
    }
  }else if(S.hat==='cap'){ // spring: soft baseball cap — round crown + gently curved visor
    // Continuous rings run from the crown across the bill, around its rolled
    // edge and underneath. Neighbouring rings share vertices and normals.
    const segments=96,vertices=[0,3.09,.02],indices=[];
    let rings=0;
    function capRing(sample){
      const first=vertices.length/3;
      for(let i=0;i<segments;i++){
        const angle=2*Math.PI*i/segments;
        vertices.push(...sample(Math.sin(angle),Math.cos(angle)));
        const next=first+(i+1)%segments,current=first+i;
        if(rings===0)indices.push(0,next,current);
        else indices.push(current-segments,next,current,next-segments,next,current-segments);
      }
      rings++;
    }
    for(let j=1;j<=28;j++){
      const angle=j/28*Math.PI/2;
      capRing((x,z)=>[.69*x*Math.sin(angle),2.56+.53*Math.cos(angle),.02-.705*z*Math.sin(angle)]);
    }
    function billPoint(x,z,t,thickness){
      const front=Math.max(0,z),extension=front*front;
      const arch=.078-.25*x*x;
      return [x*(.69+(.014+.054*front)*t),2.56-.026*front*Math.sin(Math.PI*t)+t*(front*arch-.025)-thickness,
        .02-(.705+.014*t)*z-.456*extension*t];
    }
    for(let i=1;i<=18;i++)capRing((x,z)=>billPoint(x,z,i/18,0));
    for(const [t,drop] of [[1.008,.008],[1,.022],[.985,.029],[.80,.033],[.55,.034],[.25,.035],[0,.036]]){
      capRing((x,z)=>billPoint(x,z,t,drop));
    }
    const bottom=vertices.length/3;vertices.push(0,2.53,.02);
    for(let i=0;i<segments;i++)indices.push(bottom,bottom-segments+i,bottom-segments+(i+1)%segments);
    const cap=new THREE.BufferGeometry();
    cap.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    cap.setIndex(indices);cap.computeVertexNormals();add(headG,cap,hatM);
    const seamM=cloth(0xe6ccac);
    for(const longitude of [-.92,.92]){
      const seam=[];
      for(let j=0;j<=16;j++){
        const a=.04+j/16*1.52;
        seam.push(V3(.694*Math.sin(a)*Math.sin(longitude),2.56+.532*Math.cos(a),.02-.708*Math.sin(a)*Math.cos(longitude)));
      }
      headG.add(tube(seam,seamM,{w:.004,segU:36,segV:6}));
    }
  }else if(S.hat==='straw'){ // summer: straw hat — rounded flat-top crown, wide flat brim, ribbon band
    // The straw coils follow the brim itself, from the rolled rim into the crown.
    const brim=[[.56,-.024],[.81,-.034],[1.025,-.042],[1.065,-.033],[1.074,-.018],[1.062,-.006]];
    for(let i=11;i>=0;i--){
      const r=.65+i*.035,y=.023-(r-.65)*.069;
      brim.push([r+.012,y],[r,y+.004],[r-.012,y]);
    }
    brim.push([.627,.032],[.609,.054],[.598,.105],[.58,.20],[.54,.33],[.46,.40],[.30,.425],[0,.43]);
    lathe(headG,smoothProfile(brim,2),hatM,2.62,1.02,88).position.z=.02;
    const band=smoothProfile([[.609,.045],[.615,.048],[.616,.055],[.604,.107],[.600,.113],[.597,.112]]);
    lathe(headG,band,cloth(S.trim),2.62,1.02,88).position.z=.02;
  }else{
    // One continuous knit silhouette turns over at the fold and back under the brim.
    const profile=smoothProfile([[.62,-.09],[.68,-.116],[.735,-.11],[.761,-.091],
      [.769,-.055],[.767,.047],[.758,.076],[.742,.088],[.721,.091],
      [.713,.105],[.697,.2],[.64,.36],[.53,.5],[.38,.60],[.20,.645],[0,.66]]);
    const knit=new THREE.LatheGeometry(profile,240),pos=knit.attributes.position;
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),z=pos.getZ(i),rib=1+.012*Math.cos(40*Math.atan2(x,z));
      pos.setXYZ(i,x*rib,pos.getY(i),z*rib);
    }
    knit.computeVertexNormals();add(headG,knit,hatM,0,2.45,.02,1,1,1.03);
  }
  const disc=new THREE.CircleGeometry(1,40),half=new THREE.CircleGeometry(1,40,Math.PI,Math.PI),arc=new THREE.TorusGeometry(1,.24,10,32,Math.PI),smileArc=arc.clone().rotateZ(Math.PI);
  const eyeM=flat(0x1f2224),mouthM=flat(0x8a5450);
  const decal=(geo,m,lx,ly,w,h,lift,roll=0,sz=1)=>{const o=new THREE.Mesh(geo,m);o.scale.set(w,h,sz);return onHead(headG,o,lx,ly,lift,roll);};

  const face={dot:[-1,1].map(sd=>decal(disc,eyeM,.19*sd,2.19,.05,.054,.007)),big:[-1,1].map(sd=>decal(disc,eyeM,.19*sd,2.2,.064,.074,.008)),
    happy:[-1,1].map(sd=>decal(arc,eyeM,.19*sd,2.18,.048,.048,.008,0,.048)),brow:[-1,1].map(sd=>decal(disc,eyeM,.2*sd,2.285,.05,.011,.008,-.28*sd)),
    smile:[decal(smileArc,mouthM,0,2.03,.062,.062,.007,0,.062)],flatMouth:[decal(disc,mouthM,0,2.02,.04,.011,.007)],oMouth:[decal(disc,mouthM,0,2.0,.032,.042,.007)],
    open:[decal(half,flat(0x7c3f3e),0,2.05,.09,.085,.007),decal(disc,flat(0xe3908b),0,1.99,.045,.024,.011)]};
  const nose=add(headG,new THREE.SphereGeometry(.038,20,14),mat(0xe9b896));onHead(headG,nose,0,2.11,.014);
  const EXPR={basic:['dot','smile'],joy:['happy','smile'],focus:['dot','brow','flatMouth'],excited:['happy','open'],surprised:['big','oMouth']};
  let shown='';
  function setFace(name,blink=0){if(!EXPR[name])name='basic';const key=name+(blink>0?'b':'');if(key===shown)return;shown=key;
    for(const [part,ms] of Object.entries(face))ms.forEach(m=>m.visible=EXPR[name].includes(part));
    for(const m of face.dot)m.scale.y=blink>0?.008:.054;
  }
  setFace('basic');
  const magpie=makeMagpie();const perchY={beanie:3.1,cap:3.08,straw:3.04,bucket:3.065}[S.hat]??CAP_TOP-.01;magpie.g.position.set(0,perchY,.02);headG.add(magpie.g);magpie.setProp(S.magpie);
  // Some garment profiles run from the collar downward. Orient their outer walls
  // consistently for lighting and for front-face culling on mobile GPUs.
  root.traverse(mesh=>{
    if(!mesh.isMesh||mesh.geometry.type!=='LatheGeometry')return;
    const geo=mesh.geometry,pos=geo.attributes.position,normal=geo.attributes.normal;
    let radial=0;
    for(let i=0;i<pos.count;i++)radial+=pos.getX(i)*normal.getX(i)+pos.getZ(i)*normal.getZ(i);
    if(radial>=0)return;
    const index=geo.index.array;
    for(let i=0;i<index.length;i+=3)[index[i+1],index[i+2]]=[index[i+2],index[i+1]];
    for(let i=0;i<normal.count;i++)normal.setXYZ(i,-normal.getX(i),-normal.getY(i),-normal.getZ(i));
  });
  return {root,body,legs,arms,headG,setFace,poseTrousers,magpie,perchY,season:S};
}
function makeMagpie(){
  const g=new THREE.Group(),black=mat(0x24272b,{roughness:.55}),white=mat(0xf3f1ec,{roughness:.7}),grey=mat(0x55595e,{roughness:.6});
  const add=(geo,m,x,y,z,sx=1,sy=1,sz=1,parent=g)=>{const o=new THREE.Mesh(geo,m);o.position.set(x,y,z);o.scale.set(sx,sy,sz);o.castShadow=true;parent.add(o);return o;};
  const s=new THREE.SphereGeometry(1,32,24);
  // feet: short legs with three front toes and one back toe
  for(const sd of [-1,1]){
    add(new THREE.CylinderGeometry(.016,.02,.09,10),grey,.055*sd,.045,0);
    for(const a of [-.45,0,.45]){const t=add(new THREE.CapsuleGeometry(.012,.05,4,8),grey,.055*sd+Math.sin(a)*.03,.008,-Math.cos(a)*.03);t.rotation.set(Math.PI/2,0,-a);}
    const back=add(new THREE.CapsuleGeometry(.011,.035,4,8),grey,.055*sd,.008,.028);back.rotation.x=Math.PI/2;
  }
  // body + white belly (lower front), head merging into the body
  const bodyM=add(s,black,0,.22,.03,.17,.17,.22);bodyM.rotation.x=-.18;
  add(s,white,0,.18,-.025,.15,.13,.17);
  const headG=new THREE.Group();headG.position.set(0,.4,-.08);g.add(headG);
  add(s,black,0,0,0,.145,.14,.145,headG);
  const beak=add(new THREE.ConeGeometry(.045,.13,20),grey,0,-.012,-.19,1,1,.85,headG);beak.rotation.x=-Math.PI/2-.15;
  for(const sd of [-1,1]){const n=new THREE.Vector3(.62*sd,.2,-.76).normalize(),q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,0,1),n);
    const ring=add(new THREE.CircleGeometry(.047,24),flat(0x6b7077),0,0,0,1,1,1,headG);ring.position.copy(n).multiplyScalar(.146);ring.quaternion.copy(q);
    const eye=add(new THREE.CircleGeometry(.037,24),flat(0x0e1012),0,0,0,1,1,1,headG);eye.position.copy(n).multiplyScalar(.148);eye.quaternion.copy(q);
    const shine=add(new THREE.CircleGeometry(.011,14),flat(0xffffff),0,0,0,1,1,1,headG);shine.position.copy(n).multiplyScalar(.15).add(new THREE.Vector3(0,.014,-.008));shine.quaternion.copy(q);}
  // wings: layered black feathers with a white shoulder patch
  const wings=[-1,1].map(sd=>{const pv=new THREE.Group();pv.position.set(.15*sd,.3,-.01);g.add(pv);
    const w1=add(s,black,.005*sd,-.04,.1,.05,.11,.22,pv);w1.rotation.x=.35;
    const w2=add(s,black,.012*sd,-.09,.17,.042,.07,.17,pv);w2.rotation.x=.55;
    add(s,white,.016*sd,0,-.005,.05,.068,.1,pv);
    return pv;});
  // long tail drooping back and down
  const tail=add(new THREE.CapsuleGeometry(.045,.3,8,16),black,0,.17,.36,1.45,1,.5);tail.rotation.x=Math.PI/2+.5;
  // seasonal props: spring azalea / summer short-brim cap / autumn beret / winter knit hat + mini scarf
  const props={};const grp=parent=>{const q=new THREE.Group();parent.add(q);return q;};
  props.azalea=grp(headG);{const f=grp(props.azalea);f.position.set(.085,.1,-.085);f.rotation.set(-.2,Math.PI-.65,.2);const pk=mat(0xe57d9b,{roughness:.7,side:THREE.DoubleSide});
    for(let i=0;i<5;i++){const a=i/5*Math.PI*2;add(new THREE.CircleGeometry(.034,16),pk,Math.sin(a)*.034,Math.cos(a)*.034,0,1,1,1,f);}add(new THREE.SphereGeometry(.016,10,8),mat(0xf6d36b),0,0,.004,1,1,1,f);}
  props.cap=grp(headG);{const cm=mat(0xf2d27a,{roughness:.8});add(new THREE.SphereGeometry(1,24,12,0,Math.PI*2,0,Math.PI/2),cm,0,.1,0,.12,.07,.12,props.cap);
    add(new THREE.CylinderGeometry(.08,.08,.012,20),cm,0,.105,-.1,1,1,.8,props.cap);}
  props.beret=grp(headG);{const bm=mat(0x9a4a3c,{roughness:.9});const top=add(s,bm,.02,.125,0,.16,.045,.16,props.beret);top.rotation.z=-.25;add(new THREE.CylinderGeometry(.008,.008,.03,8),bm,0,.17,0,1,1,1,props.beret);}
  props.knit=grp(g);{const km=mat(0xbd4935,{roughness:1});
    const hat=grp(headG);add(new THREE.SphereGeometry(1,24,12,0,Math.PI*2,0,Math.PI/2),km,0,.04,0,.155,.12,.155,hat);const rb=add(new THREE.TorusGeometry(.15,.025,8,24),km,0,.045,0,1,1,1,hat);rb.rotation.x=Math.PI/2;
    add(new THREE.SphereGeometry(.035,12,10),mat(0xf4efe4,{roughness:1}),0,.17,0,1,1,1,hat);props.knitHat=hat;
    const sc=add(new THREE.TorusGeometry(.115,.03,8,24),km,0,.3,-.04,1,1,1,props.knit);sc.rotation.x=Math.PI/2+.25;}
  props.acorn=grp(headG);{const am=mat(0x8a5a33,{roughness:.85});add(new THREE.SphereGeometry(1,24,12,0,Math.PI*2,0,Math.PI/2),am,0,.085,0,.125,.075,.125,props.acorn);add(new THREE.CylinderGeometry(.01,.014,.04,10),mat(0x5e3c22),0,.175,0,1,1,1,props.acorn);}
  function setProp(name){for(const [k,v] of Object.entries(props)){if(k==='knitHat')continue;v.visible=k===name;}props.knitHat.visible=name==='knit';}
  return {g,headG,wings,setProp};
}
