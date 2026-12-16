// ===== 별빛 비디오: DVD 정리 게임 =====
(function(){
'use strict';
const $=s=>document.getElementById(s);
function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;}}
const SEED=20261216;
const rng=mulberry32(SEED);
const pick=(r,a)=>a[Math.floor(r()*a.length)];
function hasJong(w){const ch=w.charCodeAt(w.length-1);if(ch<0xAC00||ch>0xD7A3)return false;return (ch-0xAC00)%28!==0;}
function fillT(t,v){return t.replace(/\{(\w)(?:\|([^|}]*)\|([^}]*))?\}/g,(m,k,a,b)=>{const w=String(v[k]);return a===undefined?w:w+(hasJong(w)?a:b);});}
const fmt=n=>Math.floor(n).toLocaleString('ko-KR');

// ---------- 밸런스 ----------
const ZONES=[
 {name:'카운터 & 신작 코너',x0:0,x1:12,z0:-5,z1:5,n:400,val:3,door:0,upw:4,rare:4,floor:0,wall:0x6b4a3a},
 {name:'메인 홀',x0:12,x1:32,z0:-8,z1:8,n:1600,val:4,door:300,upw:4,rare:8,floor:1,wall:0x2f4f6b},
 {name:'고전 영화관',x0:32,x1:52,z0:-8,z1:8,n:4000,val:5,door:2500,upw:4,rare:10,floor:2,wall:0x5a2a35},
 {name:'지하 창고',x0:52,x1:82,z0:-12,z1:12,n:14000,val:6,door:12000,upw:12,rare:18,floor:3,wall:0x4a4d52}];
const N=20000, RARE_N=40, RARE_VAL=60;
const UP={
 cap:{name:'대형 장바구니',lv:[5,10,15,25,40,60,90,130,180],cost:[25,70,180,450,1000,2400,5000,10000],fmt:v=>v+'장',desc:'한 번에 들 수 있는 DVD 수'},
 spd:{name:'롤러스케이트',lv:[3.5,4.2,5,6,7],cost:[40,180,700,2200],fmt:v=>v+'m/s',desc:'이동 속도'},
 rad:{name:'쓸어담기 집게',lv:[0,0.5,0.8,1.2,1.6,2.1,2.7],cost:[150,450,1200,3000,7000,14000],fmt:v=>v===0?'한 장씩':'반경 '+v+'m',desc:'클릭 한 번에 조준한 곳 주변의 DVD를 한꺼번에 집습니다. 장르 필터를 켜면 그 장르만 집습니다.',req:'scan'},
 mul:{name:'대여료 인상',lv:[1,1.5,2,2.5,3],cost:[300,1500,5000,14000],fmt:v=>'×'+v,desc:'정리 보상과 대여 수입 배율'}};
const SCAN_COST=120, BOT_BASE=500, BOT_GROWTH=1.6, BOT_MAX=12, BOT_INTERVAL=2.5, PASSIVE=0.002, PENALTY=1;
const botCost=n=>Math.round(BOT_BASE*Math.pow(BOT_GROWTH,n)/10)*10;

// ---------- 상태 ----------
const S={money:0,time:0,lv:{cap:0,spd:0,rad:0,mul:0},scan:false,bots:0,unl:1,shelved:0,rareDone:0,filter:-1,done:false};
let started=false, paused=true, shopOpen=false;

// ---------- DVD 데이터 ----------
const px=new Float32Array(N),py=new Float32Array(N),pz=new Float32Array(N),yaw=new Float32Array(N);
const genre=new Uint8Array(N),ozone=new Uint8Array(N),pzone=new Uint8Array(N),st=new Uint8Array(N),rare=new Uint8Array(N);
const cellOf=new Int32Array(N),layer=new Int16Array(N),zpos=new Int32Array(N);
const baseCol=new Float32Array(N*3);
const GX0=-0.5,GZ0=-12.5,CS=0.25,GW=Math.ceil(83/CS),GH=Math.ceil(25/CS);
const cells=new Array(GW*GH);
const zl=ZONES.map(()=>[]);
function cidx(x,z){let i=Math.floor((x-GX0)/CS),j=Math.floor((z-GZ0)/CS);if(i<0)i=0;if(j<0)j=0;if(i>=GW)i=GW-1;if(j>=GH)j=GH-1;return j*GW+i;}
function zoneAt(x){for(let i=ZONES.length-1;i>=0;i--)if(x>=ZONES[i].x0)return i;return 0;}

// ---------- Three ----------
const canvas=$('c');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.5));
const scene=new THREE.Scene();
scene.background=new THREE.Color(0x15121a);
scene.fog=new THREE.Fog(0x15121a,16,46);
const camera=new THREE.PerspectiveCamera(72,1,0.05,120);
camera.rotation.order='YXZ';
scene.add(camera);
scene.add(new THREE.HemisphereLight(0xfff0dc,0x3a3440,0.95));
scene.add(new THREE.AmbientLight(0xffffff,0.22));
const dl=new THREE.DirectionalLight(0xfff4e6,0.35);dl.position.set(3,10,4);scene.add(dl);
function resize(){const w=innerWidth,h=innerHeight;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
addEventListener('resize',resize);resize();

function ctex(w,h,draw,rep){const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');draw(g,w,h);const t=new THREE.CanvasTexture(c);t.anisotropy=4;if(rep){t.wrapS=t.wrapT=THREE.RepeatWrapping;}return t;}
const FONT='"Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif';

// DVD 텍스처
const coverTex=ctex(128,180,(g,w,h)=>{g.fillStyle='#dcdcdc';g.fillRect(0,0,w,h);const gr=g.createLinearGradient(0,0,0,h);gr.addColorStop(0,'#fff');gr.addColorStop(1,'#8a8a8a');g.fillStyle=gr;g.fillRect(8,8,w-16,h-50);g.fillStyle='rgba(0,0,0,.35)';g.beginPath();g.arc(w*0.62,h*0.38,30,0,7);g.fill();g.fillStyle='#fff';g.fillRect(12,h-36,w-24,9);g.fillRect(12,h-22,w*0.5,6);g.strokeStyle='#555';g.lineWidth=3;g.strokeRect(2,2,w-4,h-4);});
const spineTex=ctex(32,256,(g,w,h)=>{g.fillStyle='#cfcfcf';g.fillRect(0,0,w,h);g.fillStyle='#fff';g.fillRect(6,40,w-12,150);g.fillStyle='#777';for(let y=50;y<180;y+=14)g.fillRect(10,y,w-20,6);g.fillStyle='#333';g.fillRect(0,0,w,14);g.fillRect(0,h-26,w,26);});
const sideMat=new THREE.MeshLambertMaterial({color:0xb8b8b8});
const coverMat=new THREE.MeshLambertMaterial({map:coverTex});
const spineMat=new THREE.MeshLambertMaterial({map:spineTex});
const dvdGeo=new THREE.BoxGeometry(0.135,0.014,0.19);
const dvdMats=[sideMat,sideMat,coverMat,sideMat,sideMat,sideMat];
const shelfGeo=new THREE.BoxGeometry(0.014,0.19,0.135);
const shelfMats=[sideMat,sideMat,sideMat,sideMat,spineMat,sideMat];

function makeInst(geo,mats,count){const m=new THREE.InstancedMesh(geo,mats,count);m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);m.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(count*3),3);m.instanceColor.setUsage(THREE.DynamicDrawUsage);m.frustumCulled=false;scene.add(m);return m;}
const floorMesh=makeInst(dvdGeo,dvdMats,N);
const shelfMesh=makeInst(shelfGeo,shelfMats,N);shelfMesh.count=0;
const FLY_MAX=1200;
const flyMesh=makeInst(dvdGeo,dvdMats,FLY_MAX);flyMesh.count=0;
const FM=floorMesh.instanceMatrix.array, FC=floorMesh.instanceColor.array;
const SM=shelfMesh.instanceMatrix.array, SC=shelfMesh.instanceColor.array;
function writeMat(a,i,x,y,z,ry,s){const c=Math.cos(ry)*s,sn=Math.sin(ry)*s,o=i*16;a[o]=c;a[o+1]=0;a[o+2]=-sn;a[o+3]=0;a[o+4]=0;a[o+5]=s;a[o+6]=0;a[o+7]=0;a[o+8]=sn;a[o+9]=0;a[o+10]=c;a[o+11]=0;a[o+12]=x;a[o+13]=y;a[o+14]=z;a[o+15]=1;}
let floorDirty=true, floorColDirty=true, shelfDirty=true;

function dvdColor(id,out,o){
 let r,g,b;
 if(rare[id]){r=1.5;g=1.15;b=0.3;}
 else if(S.scan){const c=GENRES[genre[id]].color,v=baseCol[id*3+1]*0.35+0.8;r=c[0]*v;g=c[1]*v;b=c[2]*v;if(S.filter>=0&&genre[id]!==S.filter){r*=0.2;g*=0.2;b*=0.2;}}
 else{r=baseCol[id*3];g=baseCol[id*3+1];b=baseCol[id*3+2];}
 out[o]=r;out[o+1]=g;out[o+2]=b;
}
function refreshFloorColors(){for(let i=0;i<N;i++)if(st[i]===0)dvdColor(i,FC,i*3);floorColDirty=true;}

// ---------- 월드 ----------
const solids=[]; // {x0,x1,z0,z1}
const pickables=[]; // shelf/barrier meshes
const WALL_H=3.2;
function boxMesh(w,h,d,mat,x,y,z){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);m.position.set(x,y,z);scene.add(m);return m;}
function wallSeg(x0,x1,z0,z1,mat){if(x1-x0<0.01||z1-z0<0.01)return;boxMesh(x1-x0,WALL_H,z1-z0,mat,(x0+x1)/2,WALL_H/2,(z0+z1)/2);solids.push({x0,x1,z0,z1});}

const floorTex=[
 ctex(128,128,(g)=>{for(let i=0;i<2;i++)for(let j=0;j<2;j++){g.fillStyle=(i+j)%2?'#2b2422':'#e8dcc4';g.fillRect(i*64,j*64,64,64);}},true),
 ctex(128,128,(g)=>{g.fillStyle='#3d5568';g.fillRect(0,0,128,128);g.strokeStyle='#2c3e4d';g.lineWidth=4;g.strokeRect(0,0,128,128);g.fillStyle='rgba(255,255,255,.05)';g.fillRect(8,8,50,50);},true),
 ctex(128,128,(g)=>{g.fillStyle='#5a1d27';g.fillRect(0,0,128,128);g.fillStyle='#7a2a36';for(let i=0;i<128;i+=32)for(let j=0;j<128;j+=32){g.beginPath();g.arc(i+16,j+16,6,0,7);g.fill();}g.fillStyle='#d4a84a';for(let i=0;i<128;i+=32)for(let j=0;j<128;j+=32)g.fillRect(i+15,j+4,2,4);},true),
 ctex(128,128,(g)=>{g.fillStyle='#6b6e72';g.fillRect(0,0,128,128);for(let i=0;i<500;i++){g.fillStyle='rgba(0,0,0,'+(Math.random()*0.08)+')';g.fillRect(Math.random()*128,Math.random()*128,3,3);}g.strokeStyle='rgba(0,0,0,.25)';g.lineWidth=2;g.strokeRect(0,0,128,128);g.fillStyle='rgba(240,200,40,.5)';g.fillRect(0,60,128,4);},true)];
const floorRep=[1.0,1.6,1.0,4.0];

ZONES.forEach((Z,zi)=>{
 const w=Z.x1-Z.x0,d=Z.z1-Z.z0;
 const t=floorTex[Z.floor].clone();t.needsUpdate=true;t.repeat.set(w/floorRep[zi],d/floorRep[zi]);
 const fl=new THREE.Mesh(new THREE.PlaneGeometry(w,d),new THREE.MeshLambertMaterial({map:t}));fl.rotation.x=-Math.PI/2;fl.position.set(Z.x0+w/2,0,Z.z0+d/2);scene.add(fl);
 const ce=new THREE.Mesh(new THREE.PlaneGeometry(w,d),new THREE.MeshLambertMaterial({color:0x1c1a22}));ce.rotation.x=Math.PI/2;ce.position.set(Z.x0+w/2,WALL_H,Z.z0+d/2);scene.add(ce);
 const lp=new THREE.MeshBasicMaterial({color:zi===3?0xd8e4ff:0xfff1d6});
 for(let x=Z.x0+2;x<Z.x1-1;x+=4)for(let z=Z.z0+2.5;z<Z.z1-1;z+=4){const p=new THREE.Mesh(new THREE.PlaneGeometry(1.4,0.35),lp);p.rotation.x=Math.PI/2;p.position.set(x,WALL_H-0.01,z);scene.add(p);}
 const wm=new THREE.MeshLambertMaterial({color:Z.wall});
 wallSeg(Z.x0,Z.x1,Z.z1,Z.z1+0.2,wm);wallSeg(Z.x0,Z.x1,Z.z0-0.2,Z.z0,wm);
 if(zi===0)wallSeg(-0.2,0,Z.z0,Z.z1,wm);
 const N2=ZONES[zi+1];
 const zmin=N2?Math.min(Z.z0,N2.z0):Z.z0, zmax=N2?Math.max(Z.z1,N2.z1):Z.z1;
 if(N2){wallSeg(Z.x1,Z.x1+0.2,zmin-0.2,-1.3,wm);wallSeg(Z.x1,Z.x1+0.2,1.3,zmax+0.2,wm);boxMesh(0.2,WALL_H-2.9,2.6,wm,Z.x1+0.1,2.9+(WALL_H-2.9)/2,0);}
 else wallSeg(Z.x1,Z.x1+0.2,Z.z0,Z.z1,wm);
});

// 간판·포스터
function signTex(text,bg,fg,w=512,h=128,size=64){return ctex(w,h,(g)=>{g.fillStyle=bg;g.fillRect(0,0,w,h);g.font='bold '+size+'px '+FONT;g.textAlign='center';g.textBaseline='middle';g.fillStyle=fg;g.shadowColor=fg;g.shadowBlur=18;g.fillText(text,w/2,h/2+4);});}
function plane(tex,w,h,x,y,z,ry,basic=true){const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),basic?new THREE.MeshBasicMaterial({map:tex,transparent:true}):new THREE.MeshLambertMaterial({map:tex}));m.position.set(x,y,z);m.rotation.y=ry;scene.add(m);return m;}
plane(signTex('★ 별빛 비디오 ★','#1a0f24','#ff6fd8',1024,160,96),4.2,0.66,0.02,2.55,0,Math.PI/2);
// 앞 유리창
const winMat=new THREE.MeshBasicMaterial({color:0x223a5c});
[-3.3,3.3].forEach(z=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(2.4,1.5),winMat);m.position.set(0.02,1.4,z);m.rotation.y=Math.PI/2;scene.add(m);});
const doorM=new THREE.Mesh(new THREE.PlaneGeometry(1.4,2.3),new THREE.MeshBasicMaterial({color:0x334a66}));doorM.position.set(0.02,1.15,0);doorM.rotation.y=Math.PI/2;scene.add(doorM);
// 카운터 + TV
boxMesh(0.8,1.0,4.4,new THREE.MeshLambertMaterial({color:0x7a4b2a}),2.0,0.5,0);solids.push({x0:1.6,x1:2.4,z0:-2.2,z1:2.2});
boxMesh(0.5,0.42,0.55,new THREE.MeshLambertMaterial({color:0x2a2a2e}),2.0,1.21,-1.2);
const tvScreen=new THREE.Mesh(new THREE.PlaneGeometry(0.42,0.32),new THREE.MeshBasicMaterial({color:0x66ccff}));tvScreen.position.set(2.26,1.22,-1.2);tvScreen.rotation.y=Math.PI/2;scene.add(tvScreen);
const tvLabel=plane(signTex('반납은 여기로','#00000000','#ffe28a',512,128,54),1.2,0.3,2.42,0.75,0.8,Math.PI/2);
const POSTERS=['엉망진창 삼촌','분노의 리모컨','거울 속 연체료','프로젝트 2187','오래된 국밥','반짝반짝 원정대'];
const posterTex=POSTERS.map((t,i)=>ctex(256,370,(g,w,h)=>{const hue=i*57%360;const gr=g.createLinearGradient(0,0,0,h);gr.addColorStop(0,'hsl('+hue+',60%,35%)');gr.addColorStop(1,'hsl('+((hue+40)%360)+',70%,12%)');g.fillStyle=gr;g.fillRect(0,0,w,h);g.fillStyle='hsla('+((hue+180)%360)+',80%,65%,.8)';g.beginPath();g.arc(w/2,h*0.42,70,0,7);g.fill();g.fillStyle='rgba(0,0,0,.5)';g.fillRect(70,190,116,60);g.fillStyle='#fff';g.font='bold 28px '+FONT;g.textAlign='center';g.fillText(t,w/2,h-62);g.font='16px '+FONT;g.fillStyle='#ddd';g.fillText('주연 김하준',w/2,h-32);g.strokeStyle='#000';g.lineWidth=8;g.strokeRect(0,0,w,h);}));
let pi=0;
ZONES.forEach((Z,zi)=>{if(zi===3)return;const x=Z.x1-0.01;[-3.2,-5.2,3.2,5.2].forEach(z=>{if(Math.abs(z)>-Z.z0-1)return;plane(posterTex[pi++%6],1.1,1.6,x,1.6,z,-Math.PI/2,false);});});

// 구역 개방 셔터
const barriers=[];
ZONES.forEach((Z,zi)=>{if(zi===0)return;const P=ZONES[zi-1];
 const t=ctex(512,512,(g,w,h)=>{g.fillStyle='#8d9096';g.fillRect(0,0,w,h);for(let y=0;y<h;y+=22){g.fillStyle='#6f7278';g.fillRect(0,y,w,4);}g.fillStyle='rgba(20,18,26,.85)';g.fillRect(40,150,w-80,210);g.fillStyle='#ffd54a';g.font='bold 54px '+FONT;g.textAlign='center';g.fillText('🔒 '+Z.name,w/2,230);g.fillStyle='#fff';g.font='bold 46px '+FONT;g.fillText('개방 $'+fmt(Z.door),w/2,300);g.font='28px '+FONT;g.fillStyle='#ccc';g.fillText('B키 → 상점에서 개방',w/2,345);});
 const m=new THREE.Mesh(new THREE.BoxGeometry(0.14,2.9,2.6),[new THREE.MeshLambertMaterial({map:t}),new THREE.MeshLambertMaterial({map:t}),sideMat,sideMat,sideMat,sideMat]);
 m.position.set(P.x1+0.1,1.45,0);scene.add(m);m.userData={barrier:zi};pickables.push(m);
 const sol={x0:P.x1-0.05,x1:P.x1+0.25,z0:-1.3,z1:1.3};solids.push(sol);
 plane(signTex('→ '+Z.name,'#120e18','#8fd3ff',768,128,64),2.4,0.4,P.x1-0.02,3.0-0.05,0,-Math.PI/2);
 barriers.push({zi,mesh:m,sol});
});

// ---------- 선반 ----------
const units=[], unitsByGenre=GENRES.map(()=>[]);
const PER_ROW=119, ROWS=5, UNIT_CAP=PER_ROW*ROWS;
const boardY=r=>0.08+r*0.38;
function mergeBoxes(list){const pos=[],nor=[],uv=[];list.forEach(([w,h,d,x,y,z])=>{const g=new THREE.BoxGeometry(w,h,d).toNonIndexed();g.translate(x,y,z);pos.push(...g.attributes.position.array);nor.push(...g.attributes.normal.array);uv.push(...g.attributes.uv.array);});const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));return g;}
const unitBoxes=[[2.0,2.0,0.03,0,1.0,-0.2],[0.03,2.02,0.42,-1.0,1.01,0],[0.03,2.02,0.42,1.0,1.01,0]];
for(let r=0;r<=ROWS;r++)unitBoxes.push([2.0,0.025,0.42,0,boardY(r),0]);
const unitGeo=mergeBoxes(unitBoxes);
const unitMat=new THREE.MeshLambertMaterial({color:0x3b2f2a});
const genreSign=GENRES.map(G=>{const c=G.color.map(v=>Math.round(Math.min(1,v)*255));return signTex(G.name,'rgb('+c.map(v=>v*0.25|0)+')','rgb('+c+')',512,96,60);});
ZONES.forEach((Z,zi)=>{
 const span=Z.upw*2.15, cx0=(Z.x0+Z.x1)/2-span/2+1.075;
 for(let side=0;side<2;side++){
  for(let k=0;k<Z.upw;k++){
   const per=Z.upw/4, g=side*4+Math.floor(k/per);
   const cx=cx0+k*2.15, cz=side===0?Z.z0+0.25:Z.z1-0.25, ry=side===0?0:Math.PI;
   const m=new THREE.Mesh(unitGeo,unitMat);m.position.set(cx,0,cz);m.rotation.y=ry;scene.add(m);
   const s=plane(genreSign[g],1.9,0.36,0,2.25,0.0,0);m.add(s);s.position.set(0,2.22,-0.15);s.rotation.y=0;
   const u={i:units.length,zi,g,cx,cz,ry,fill:0,mesh:m};m.userData={unit:u.i};
   units.push(u);unitsByGenre[g].push(u);pickables.push(m);
   solids.push({x0:cx-1.03,x1:cx+1.03,z0:cz-0.23,z1:cz+0.23});
  }}
});
function slotPos(u,s){const row=Math.floor(s/PER_ROW),col=s%PER_ROW;const lx=-0.97+col*0.0163+0.008,ly=boardY(row)+0.0125+0.095,lz=0.06;const c=Math.cos(u.ry),sn=Math.sin(u.ry);return [u.cx+lx*c+lz*sn,ly,u.cz-lx*sn+lz*c];}
let shelfN=0;
function reserve(u,g,zi){
 if(!u||u.fill>=UNIT_CAP){u=null;const L=unitsByGenre[g];for(const v of L)if(v.zi===zi&&v.fill<UNIT_CAP){u=v;break;}if(!u)for(const v of L)if(v.fill<UNIT_CAP){u=v;break;}}
 if(!u)return null;const s=u.fill++;const p=slotPos(u,s);return {u,idx:shelfN++,x:p[0],y:p[1],z:p[2],ry:u.ry};
}
function shelfColor(id,i){const c=rare[id]?[1.5,1.15,0.3]:GENRES[genre[id]].color,v=0.82+baseCol[id*3+1]*0.3;SC[i*3]=c[0]*v;SC[i*3+1]=c[1]*v;SC[i*3+2]=c[2]*v;}
function placeShelved(r,id){writeMat(SM,r.idx,r.x,r.y,r.z,r.ry,1);shelfDirty=true;}

// ---------- 바닥 ----------
function floorAdd(id,x,z,ry){
 const c=cidx(x,z);const a=cells[c]||(cells[c]=[]);layer[id]=a.length;a.push(id);cellOf[id]=c;
 px[id]=x;pz[id]=z;yaw[id]=ry;py[id]=0.0075+layer[id]*0.0145;st[id]=0;
 const zi=zoneAt(x);pzone[id]=zi;zpos[id]=zl[zi].length;zl[zi].push(id);
 writeMat(FM,id,x,py[id],z,ry,1);dvdColor(id,FC,id*3);floorDirty=floorColDirty=true;
}
function floorRemove(id){
 const a=cells[cellOf[id]];const k=a.indexOf(id);a.splice(k,1);const L=layer[id];
 for(const o of a)if(layer[o]>L){layer[o]--;py[o]=0.0075+layer[o]*0.0145;writeMat(FM,o,px[o],py[o],pz[o],yaw[o],1);}
 const zz=zl[pzone[id]],p=zpos[id],last=zz[zz.length-1];zz[p]=last;zpos[last]=p;zz.pop();
 writeMat(FM,id,0,-10,0,0,0);st[id]=1;floorDirty=true;
}

// 생성
(function gen(){
 let id=0;const rareIds=new Set();
 ZONES.forEach((Z,zi)=>{
  const start=id,gs=[];for(let i=0;i<Z.n;i++)gs.push(i%8);
  for(let i=gs.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[gs[i],gs[j]]=[gs[j],gs[i]];}
  const xa=zi===0?3.2:Z.x0+0.6,xb=Z.x1-0.6,za=Z.z0+0.85,zb=Z.z1-0.85;
  const nc=Math.max(3,Math.round(Z.n/180)),C=[];for(let i=0;i<nc;i++)C.push([xa+rng()*(xb-xa),za+rng()*(zb-za),0.5+rng()*1.3]);
  for(let i=0;i<Z.n;i++,id++){
   genre[id]=gs[i];ozone[id]=zi;
   const h=rng();baseCol[id*3]=0.25+0.55*rng();baseCol[id*3+1]=0.25+0.5*rng();baseCol[id*3+2]=0.25+0.55*rng();
   let x,z,tries=0;
   do{if(rng()<0.62){const c=C[Math.floor(rng()*nc)];const a=rng()*6.283,r=c[2]*Math.sqrt(-2*Math.log(rng()+1e-9))*0.7;x=c[0]+Math.cos(a)*r;z=c[1]+Math.sin(a)*r;}else{x=xa+rng()*(xb-xa);z=za+rng()*(zb-za);}
    x=Math.min(xb,Math.max(xa,x));z=Math.min(zb,Math.max(za,z));tries++;
    const cc=cells[cidx(x,z)];if(!cc||cc.length<22||tries>20)break;}while(true);
   floorAdd(id,x,z,rng()*6.283);
  }
  let r=0;while(r<Z.rare){const k=start+Math.floor(rng()*Z.n);if(!rare[k]){rare[k]=1;r++;}}
 });
 for(let i=0;i<N;i++)if(rare[i])dvdColor(i,FC,i*3);
})();

// ---------- DVD 정보 ----------
const infoCache=new Map();
function info(id){
 if(infoCache.has(id))return infoCache.get(id);
 const r=mulberry32((id+1)*2654435761^SEED);const g=genre[id],T=TXT[g];
 let title=pick(r,T.A)+' '+pick(r,T.B);const sx=r();if(sx<0.07)title+=' 2';else if(sx<0.11)title+=': 리턴즈';else if(sx<0.14)title+=' 리마스터';
 const n=pick(r,ROLE_NAMES);let m=pick(r,ROLE_NAMES);if(m===n)m=ROLE_NAMES[(ROLE_NAMES.indexOf(n)+3)%ROLE_NAMES.length];
 const v={n,m,a:pick(r,ANIMALS),k:2+Math.floor(r()*300),h:3+Math.floor(r()*56)};
 // 주연
 const c1r=r();let c1=c1r<0.3?BIGSTAR:c1r<0.75?STARS[Math.floor(r()*3)]:pick(r,EXTRAS);
 let c2=r()<0.55?pick(r,STARS):pick(r,EXTRAS);if(c2===c1)c2=pick(r,EXTRAS);
 const cast=[c1,c2];const star=cast.includes(BIGSTAR);
 const s1=fillT(pick(r,T.s1),v),s2=fillT(pick(r,T.s2),v);let s3=fillT(pick(r,T.s3),v);
 if(star&&r()<0.6)s3=fillT(pick(r,STAR_LINES),v);
 const rt=RUNTIME[g];const o={title,year:1979+Math.floor(r()*46),run:rt[0]+Math.floor(r()*(rt[1]-rt[0])),rating:pick(r,RATING[g]),dir:pick(r,DIRECTORS),cast,star,syn:s1+' '+s2+' '+s3,castLabel:g===5?'목소리 출연':g===6?'내레이션':'주연'};
 infoCache.set(id,o);if(infoCache.size>400)infoCache.delete(infoCache.keys().next().value);return o;
}

// ---------- 들고 있는 DVD ----------
const carried=[];
const handMesh=new THREE.InstancedMesh(dvdGeo,dvdMats,40);handMesh.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(120),3);handMesh.frustumCulled=false;handMesh.count=0;
const handGroup=new THREE.Group();handGroup.position.set(0.3,-0.3,-0.55);handGroup.rotation.set(0.35,-0.25,0);handGroup.scale.setScalar(0.85);handGroup.add(handMesh);camera.add(handGroup);
function refreshHand(){const n=Math.min(40,carried.length);handMesh.count=n;const a=handMesh.instanceMatrix.array,c=handMesh.instanceColor.array;for(let i=0;i<n;i++){const id=carried[carried.length-n+i];writeMat(a,i,Math.sin(id)*0.01,i*0.0145,Math.cos(id)*0.01,Math.sin(id*7)*0.25,1);const save=S.filter;S.filter=-1;dvdColor(id,c,i*3);S.filter=save;}handMesh.instanceMatrix.needsUpdate=true;handMesh.instanceColor.needsUpdate=true;}
const handWorld=new THREE.Vector3();
function handPos(){handGroup.getWorldPosition(handWorld);return [handWorld.x,handWorld.y,handWorld.z];}

// ---------- 날아가는 DVD ----------
const flights=[];
const dummy=new THREE.Object3D();
function fly(id,a,b,dur,arc,onDone){
 if(flights.length>=FLY_MAX){onDone&&onDone();return;}
 const col=[0,0,0];const save=S.filter;S.filter=-1;dvdColor(id,col,0);S.filter=save;
 flights.push({id,a,b,t:0,dur,arc,col,onDone,spin:(Math.random()-0.5)*14});
}
function updateFlights(dt){
 const M=flyMesh.instanceMatrix.array,C=flyMesh.instanceColor.array;let k=0;
 for(let i=0;i<flights.length;i++){const f=flights[i];f.t+=dt/f.dur;
  if(f.t>=1){f.onDone&&f.onDone();flights[i]=flights[flights.length-1];flights.pop();i--;continue;}
  const t=f.t,e=t*t*(3-2*t);dummy.position.set(f.a[0]+(f.b[0]-f.a[0])*e,f.a[1]+(f.b[1]-f.a[1])*e+Math.sin(Math.PI*t)*f.arc,f.a[2]+(f.b[2]-f.a[2])*e);
  dummy.rotation.set(t*f.spin,t*f.spin*0.7,0);dummy.scale.setScalar(1);dummy.updateMatrix();dummy.matrix.toArray(M,k*16);C[k*3]=f.col[0];C[k*3+1]=f.col[1];C[k*3+2]=f.col[2];k++;}
 flyMesh.count=k;flyMesh.instanceMatrix.needsUpdate=true;flyMesh.instanceColor.needsUpdate=true;
}

// ---------- 소리 ----------
let actx=null;
function snd(f,dur=0.08,type='square',vol=0.05,f2){if(!actx)return;const t=actx.currentTime,o=actx.createOscillator(),g=actx.createGain();o.type=type;o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+dur);g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(0.0001,t+dur);o.connect(g).connect(actx.destination);o.start(t);o.stop(t+dur+0.02);}
const sfx={pick:()=>snd(620,0.07,'triangle',0.06,900),good:()=>{snd(660,0.08,'triangle',0.06);setTimeout(()=>snd(880,0.1,'triangle',0.06),70);setTimeout(()=>snd(1320,0.14,'triangle',0.05),140);},bad:()=>snd(160,0.25,'sawtooth',0.05,90),buy:()=>{[523,659,784,1047].forEach((f,i)=>setTimeout(()=>snd(f,0.12,'sine',0.07),i*60));},full:()=>snd(220,0.12,'square',0.04)};

// ---------- 입력 ----------
const keys={};
let yawA=-Math.PI/2,pitch=-0.25;
const P={x:4,z:0,vx:0,vz:0,bob:0};
addEventListener('keydown',e=>{
 keys[e.code]=true;
 if(!started)return;
 if(e.code==='KeyB'||e.code==='Tab'){e.preventDefault();toggleShop();return;}
 if(S.done)return;
 if(e.code==='KeyE')interact();
 if(e.code==='KeyQ')dropAll();
 if(e.code==='KeyH')$('keys').classList.toggle('hide');
 const d=e.code.match(/^Digit(\d)$/);if(d){const v=+d[1];if(v<=8)setFilter(v===0?-1:v-1);}
});
addEventListener('keyup',e=>{keys[e.code]=false;});
addEventListener('mousemove',e=>{if(document.pointerLockElement!==canvas)return;yawA-=e.movementX*0.0022;pitch-=e.movementY*0.0022;pitch=Math.max(-1.45,Math.min(1.35,pitch));});
let freeLook=false,everLocked=false,drag=false,dragD=0;
function enableFree(){if(freeLook||everLocked||!started)return;freeLook=true;paused=false;$('pause').classList.add('hide');toast('이 화면에서는 마우스 잠금이 막혀 있습니다. 마우스를 드래그해 시점을 돌리고, 짧게 클릭해 집으세요.','warn');}
document.addEventListener('pointerlockerror',enableFree);
canvas.addEventListener('mousedown',e=>{
 if(!started||S.done)return;
 if(freeLook){drag=true;dragD=0;return;}
 if(document.pointerLockElement!==canvas){if(!shopOpen)lock();return;}
 if(e.button===0)interact();
});
addEventListener('mouseup',e=>{if(freeLook&&drag){drag=false;if(dragD<6&&e.button===0&&e.target===canvas)interact();}});
addEventListener('mousemove',e=>{if(!freeLook||!drag)return;dragD+=Math.abs(e.movementX)+Math.abs(e.movementY);yawA-=e.movementX*0.004;pitch-=e.movementY*0.004;pitch=Math.max(-1.45,Math.min(1.35,pitch));});
addEventListener('wheel',e=>{if(document.pointerLockElement!==canvas||!S.scan)return;let f=S.filter+(e.deltaY>0?1:-1);if(f<-1)f=7;if(f>7)f=-1;setFilter(f);},{passive:true});
function lock(){if(freeLook){paused=false;$('pause').classList.add('hide');return;}if(!canvas.requestPointerLock){enableFree();return;}try{const p=canvas.requestPointerLock();if(p&&p.catch)p.catch(()=>enableFree());}catch(e){enableFree();}}
document.addEventListener('pointerlockchange',()=>{const L=document.pointerLockElement===canvas;if(L){everLocked=true;paused=false;$('pause').classList.add('hide');}else if(started&&!shopOpen&&!S.done&&!freeLook){paused=true;$('pause').classList.remove('hide');}});

function setFilter(f){
 if(!S.scan){if(f!==-1)toast('장르 필터는 「장르 스캐너」를 산 뒤에 쓸 수 있습니다.','warn');return;}
 S.filter=f;refreshFloorColors();renderFilters();
}

// ---------- 조준 ----------
const ray=new THREE.Raycaster();ray.far=3.6;
const camDir=new THREE.Vector3();
let hoverId=-1,hoverUnit=null,hoverBarrier=null,aimPt=null;
const stamp=new Int32Array(GW*GH);let stampN=1;
function hitDvd(id,ox,oy,oz,dx,dy,dz){
 const c=Math.cos(yaw[id]),s=Math.sin(yaw[id]);const rx=ox-px[id],ry=oy-py[id],rz=oz-pz[id];
 const o=[rx*c-rz*s,ry,rx*s+rz*c],d=[dx*c-dz*s,dy,dx*s+dz*c],h=[0.0775,0.013,0.105];
 let t0=-1e9,t1=1e9;for(let k=0;k<3;k++){if(Math.abs(d[k])<1e-8){if(Math.abs(o[k])>h[k])return -1;continue;}let a=(-h[k]-o[k])/d[k],b=(h[k]-o[k])/d[k];if(a>b){const q=a;a=b;b=q;}if(a>t0)t0=a;if(b<t1)t1=b;if(t0>t1)return -1;}
 return t1<0?-1:Math.max(t0,0);
}
function aim(){
 camera.getWorldDirection(camDir);const ox=camera.position.x,oy=camera.position.y,oz=camera.position.z,dx=camDir.x,dy=camDir.y,dz=camDir.z;
 const MAXT=4.6;let best=-1,bt=1e9;stampN++;
 for(let s=0;s<=MAXT;s+=0.12){if(s>bt+0.3)break;const y=oy+dy*s;if(y>0.75)continue;const x=ox+dx*s,z=oz+dz*s;
  const ci=Math.floor((x-GX0)/CS),cj=Math.floor((z-GZ0)/CS);
  for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){const i=ci+a,j=cj+b;if(i<0||j<0||i>=GW||j>=GH)continue;const c=j*GW+i;if(stamp[c]===stampN)continue;stamp[c]=stampN;const L=cells[c];if(!L)continue;
   for(const id of L){const t=hitDvd(id,ox,oy,oz,dx,dy,dz);if(t>=0&&t<bt&&t<MAXT){bt=t;best=id;}}}}
 // 선반 / 셔터
 ray.set(camera.position,camDir);const hits=ray.intersectObjects(pickables,false);
 hoverUnit=null;hoverBarrier=null;
 if(hits.length&&hits[0].distance<bt){const u=hits[0].object.userData;if(u.unit!==undefined)hoverUnit=units[u.unit];else if(u.barrier!==undefined&&!barrierOpen(u.barrier))hoverBarrier=u.barrier;best=-1;}
 hoverId=best;
 aimPt=null;
 if(best>=0)aimPt=[ox+dx*bt,oz+dz*bt];else if(dy<-0.05){const t=-(oy-0.02)/dy;if(t<MAXT)aimPt=[ox+dx*t,oz+dz*t];}
}
const barrierOpen=zi=>S.unl>zi;

// ---------- 행동 ----------
const cap=()=>UP.cap.lv[S.lv.cap], radius=()=>UP.rad.lv[S.lv.rad], mul=()=>UP.mul.lv[S.lv.mul];
const valueOf=id=>(rare[id]?RARE_VAL:ZONES[ozone[id]].val)*mul();
function interact(){
 if(paused&&!shopOpen)return;
 if(hoverUnit){if(carried.length)deposit(hoverUnit);else toast('들고 있는 DVD가 없습니다. 바닥의 DVD를 먼저 집으세요.','warn');return;}
 if(hoverBarrier){toast('B키로 상점을 열어 「'+ZONES[hoverBarrier].name+'」 구역을 개방하세요.','warn');return;}
 pickup();
}
function pickup(){
 const C=cap(),R=radius();
 if(carried.length>=C){toast('장바구니가 가득 찼습니다 ('+carried.length+'/'+C+'). 맞는 장르 선반에 꽂으세요.','warn');sfx.full();return;}
 const got=[];
 if(hoverId>=0)got.push(hoverId);
 if(R>0&&aimPt){
  const [cx,cz]=aimPt,R2=R*R,cand=[];
  const i0=Math.floor((cx-R-GX0)/CS),i1=Math.floor((cx+R-GX0)/CS),j0=Math.floor((cz-R-GZ0)/CS),j1=Math.floor((cz+R-GZ0)/CS);
  for(let j=Math.max(0,j0);j<=Math.min(GH-1,j1);j++)for(let i=Math.max(0,i0);i<=Math.min(GW-1,i1);i++){const L=cells[j*GW+i];if(!L)continue;
   for(const id of L){if(id===hoverId||rare[id])continue;if(S.filter>=0&&genre[id]!==S.filter)continue;const dx=px[id]-cx,dz=pz[id]-cz,d=dx*dx+dz*dz;if(d<=R2)cand.push([d,id]);}}
  cand.sort((a,b)=>a[0]-b[0]);for(const c of cand){if(got.length>=C-carried.length)break;got.push(c[1]);}
 }
 if(!got.length)return;
 const h=handPos();
 for(const id of got.slice(0,C-carried.length)){const a=[px[id],py[id],pz[id]];floorRemove(id);carried.push(id);fly(id,a,h,0.28+Math.random()*0.12,0.25,null);}
 refreshHand();sfx.pick();
}
function deposit(u){
 const h=handPos();let good=0,bad=0,earn=0,rr=0;
 for(const id of carried){
  if(genre[id]===u.g){const r=reserve(u,u.g,u.zi);if(!r){bad++;continue;}good++;earn+=valueOf(id);if(rare[id]){rr++;S.rareDone++;}S.shelved++;shelfColor(id,r.idx);shelfMesh.count=shelfN;st[id]=2;
   fly(id,h,[r.x,r.y,r.z],0.35+Math.random()*0.25,0.3,()=>placeShelved(r,id));}
  else{bad++;const zi=u.zi,Z=ZONES[zi];const dir=Math.cos(u.ry);let x=u.cx+(Math.random()*2-1)*1.2,z=u.cz+dir*(0.8+Math.random()*1.2);x=Math.max(Z.x0+0.3,Math.min(Z.x1-0.3,x));
   fly(id,h,[x,0.05,z],0.45,0.6,()=>floorAdd(id,x,z,Math.random()*6.283));}
 }
 carried.length=0;refreshHand();
 const pen=Math.min(S.money+earn,bad*PENALTY);S.money+=earn-pen;
 if(good){sfx.good();toast((rr?'★ 한정판 '+rr+'장 포함! ':'')+'['+GENRES[u.g].name+'] '+good+'장 정리 +$'+fmt(earn),'good');}
 if(bad){sfx.bad();toast('장르가 다른 DVD '+bad+'장이 바닥으로 튕겨 나갔습니다 (−$'+fmt(pen)+')','bad');}
 updateHud(true);
}
function dropAll(){
 if(!carried.length)return;const h=handPos();camera.getWorldDirection(camDir);
 for(const id of carried){let x=P.x+camDir.x*0.9+(Math.random()-0.5)*0.8,z=P.z+camDir.z*0.9+(Math.random()-0.5)*0.8;const Z=ZONES[zoneAt(P.x)];x=Math.max(Z.x0+0.3,Math.min(Z.x1-0.3,x));z=Math.max(Z.z0+0.6,Math.min(Z.z1-0.6,z));fly(id,h,[x,0.05,z],0.35,0.3,()=>floorAdd(id,x,z,Math.random()*6.283));}
 toast('들고 있던 DVD '+carried.length+'장을 내려놓았습니다.');carried.length=0;refreshHand();
}

// ---------- 로봇 ----------
const bots=[];
const botBody=new THREE.CylinderGeometry(0.22,0.26,0.5,12),botHead=new THREE.SphereGeometry(0.17,12,10);
function addBot(){
 const g=new THREE.Group();const b=new THREE.Mesh(botBody,new THREE.MeshLambertMaterial({color:0xffc83d}));b.position.y=0.35;g.add(b);
 const hd=new THREE.Mesh(botHead,new THREE.MeshLambertMaterial({color:0xe9eef5}));hd.position.y=0.72;g.add(hd);
 const eye=new THREE.Mesh(new THREE.BoxGeometry(0.2,0.05,0.04),new THREE.MeshBasicMaterial({color:0x33e6ff}));eye.position.set(0,0.74,0.15);g.add(eye);
 const Z=ZONES[Math.min(S.unl-1,1)];g.position.set((Z.x0+Z.x1)/2,0,0);scene.add(g);
 bots.push({g,tx:g.position.x,tz:0,timer:Math.random()*BOT_INTERVAL,ph:Math.random()*6});
}
function updateBots(dt){
 for(const b of bots){
  b.timer-=dt;
  if(b.timer<=0){b.timer+=BOT_INTERVAL;
   let zi=zoneAt(b.g.position.x);const has=z=>z<S.unl&&zl[z].some?zl[z].length>0:false;
   if(!(zi<S.unl&&zl[zi].length)){zi=-1;for(let z=0;z<S.unl;z++)if(zl[z].length){zi=z;break;}}
   if(zi>=0){const L=zl[zi];let best=-1,bd=1e9;for(let k=0;k<14;k++){const id=L[Math.floor(Math.random()*L.length)];if(rare[id])continue;const dx=px[id]-b.g.position.x,dz=pz[id]-b.g.position.z,d=dx*dx+dz*dz;if(d<bd){bd=d;best=id;}}
    if(best>=0){const id=best;const r=reserve(null,genre[id],pzone[id]);if(r){const a=[px[id],py[id],pz[id]];floorRemove(id);st[id]=2;S.shelved++;S.money+=valueOf(id);shelfColor(id,r.idx);shelfMesh.count=shelfN;
      const d=Math.hypot(r.x-a[0],r.z-a[2]);fly(id,a,[r.x,r.y,r.z],0.5+d/14,0.8+d*0.05,()=>placeShelved(r,id));b.tx=a[0];b.tz=a[2];}}}
  }
  const p=b.g.position,dx=b.tx-p.x,dz=b.tz-p.z,d=Math.hypot(dx,dz);
  if(d>0.05){const s=Math.min(d,5*dt);p.x+=dx/d*s;p.z+=dz/d*s;b.g.rotation.y=Math.atan2(dx,dz);}
  b.ph+=dt*8;b.g.children[0].position.y=0.35+Math.abs(Math.sin(b.ph))*0.04;
 }
}

// ---------- 이동 ----------
function collide(){
 const R=0.3;
 for(const s of solids){const cx=Math.max(s.x0,Math.min(P.x,s.x1)),cz=Math.max(s.z0,Math.min(P.z,s.z1));const dx=P.x-cx,dz=P.z-cz,d2=dx*dx+dz*dz;
  if(d2<R*R){if(d2>1e-9){const d=Math.sqrt(d2);P.x=cx+dx/d*R;P.z=cz+dz/d*R;}else{const l=P.x-s.x0,r=s.x1-P.x,t=P.z-s.z0,b=s.z1-P.z,m=Math.min(l,r,t,b);if(m===l)P.x=s.x0-R;else if(m===r)P.x=s.x1+R;else if(m===t)P.z=s.z0-R;else P.z=s.z1+R;}}}
 const Z=ZONES[zoneAt(P.x)];P.z=Math.max(Z.z0+R,Math.min(Z.z1-R,P.z));P.x=Math.max(R,Math.min(ZONES[3].x1-R,P.x));
}
let lastZone=0;
function move(dt){
 const sp=UP.spd.lv[S.lv.spd];let f=0,s=0;
 if(keys.KeyW||keys.ArrowUp)f++;if(keys.KeyS||keys.ArrowDown)f--;if(keys.KeyD||keys.ArrowRight)s++;if(keys.KeyA||keys.ArrowLeft)s--;
 const fx=-Math.sin(yawA),fz=-Math.cos(yawA),rx=Math.cos(yawA),rz=-Math.sin(yawA);
 let vx=fx*f+rx*s,vz=fz*f+rz*s;const l=Math.hypot(vx,vz);if(l>0){vx/=l;vz/=l;}
 const k=1-Math.exp(-dt*12);P.vx+=(vx*sp-P.vx)*k;P.vz+=(vz*sp-P.vz)*k;
 P.x+=P.vx*dt;P.z+=P.vz*dt;collide();
 const v=Math.hypot(P.vx,P.vz);P.bob+=v*dt*2.2;
 camera.position.set(P.x,1.6+Math.sin(P.bob*3.2)*0.025*Math.min(1,v/3),P.z);camera.rotation.set(pitch,yawA,0);
 const zi=zoneAt(P.x);if(zi!==lastZone){lastZone=zi;toast('📼 '+ZONES[zi].name+' — 남은 DVD '+fmt(zl[zi].length)+'장');updateHud(true);}
}

// ---------- 상점 ----------
function toggleShop(){
 if(S.done)return;
 shopOpen=!shopOpen;$('shop').classList.toggle('hide',!shopOpen);
 if(shopOpen){paused=false;$('pause').classList.add('hide');if(document.pointerLockElement)document.exitPointerLock();renderShop();}
 else if(freeLook){paused=false;}else{paused=true;$('pause').classList.remove('hide');setTimeout(lock,30);}
}
function shopItems(){
 const it=[];
 if(S.unl<4){const Z=ZONES[S.unl];it.push({key:'door',name:'🔓 '+Z.name+' 개방',desc:'DVD '+fmt(Z.n)+'장이 쌓인 다음 구역입니다. 1장당 $'+Z.val+'.',cur:'',next:'',cost:Z.door,hl:true});}
 if(!S.scan)it.push({key:'scan',name:'🔍 장르 스캐너',desc:'케이스가 장르 색으로 보이고, 숫자키(0~8)·마우스 휠로 장르 필터를 쓸 수 있습니다. 한정판(금색)은 라벨이 훼손되어 표시되지 않습니다.',cur:'없음',next:'장착',cost:SCAN_COST,hl:true});
 for(const k of ['cap','rad','spd','mul']){const U=UP[k],l=S.lv[k];if(U.req==='scan'&&!S.scan){it.push({key:k,name:U.name,desc:U.desc,cur:'',next:'',cost:null,lock:'장르 스캐너 필요'});continue;}
  it.push({key:k,name:U.name,desc:U.desc,cur:U.fmt(U.lv[l]),next:l<U.cost.length?U.fmt(U.lv[l+1]):'',cost:l<U.cost.length?U.cost[l]:null,max:l>=U.cost.length,lvl:l+1,lvls:U.lv.length});}
 if(S.unl>=2)it.push({key:'bot',name:'🤖 정리 로봇',desc:'바닥의 DVD를 '+BOT_INTERVAL+'초마다 1장씩 알아서 장르별로 꽂습니다. 한정판은 못 읽습니다.',cur:S.bots+'대',next:S.bots<BOT_MAX?(S.bots+1)+'대':'',cost:S.bots<BOT_MAX?botCost(S.bots):null,max:S.bots>=BOT_MAX});
 else it.push({key:'bot',name:'🤖 정리 로봇',desc:'',cur:'',next:'',cost:null,lock:'메인 홀 개방 후 구매 가능'});
 return it;
}
function renderShop(){
 $('shop-money').textContent='$'+fmt(S.money);
 $('shop-list').innerHTML=shopItems().map(i=>{
  const can=i.cost!==null&&!i.lock&&S.money>=i.cost;
  const btn=i.lock?'<span class="lockt">'+i.lock+'</span>':i.max?'<span class="maxt">최대</span>':'<button data-k="'+i.key+'" '+(can?'':'disabled')+'>$'+fmt(i.cost)+'</button>';
  const lv=i.lvls?'<span class="lv">Lv '+i.lvl+'/'+i.lvls+'</span>':'';
  const ch=i.cur||i.next?'<div class="chg">'+i.cur+(i.next?' → <b>'+i.next+'</b>':'')+'</div>':'';
  return '<div class="item'+(i.hl?' hl':'')+(i.lock?' locked':'')+'"><div class="info"><div class="nm">'+i.name+' '+lv+'</div><div class="ds">'+i.desc+'</div>'+ch+'</div><div class="buy">'+btn+'</div></div>';}).join('');
}
$('shop-list').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;buy(b.dataset.k);});
function buy(k){
 const it=shopItems().find(i=>i.key===k);if(!it||it.cost===null||S.money<it.cost)return;
 S.money-=it.cost;sfx.buy();
 if(k==='door'){const zi=S.unl;S.unl++;const B=barriers.find(b=>b.zi===zi);if(B){scene.remove(B.mesh);pickables.splice(pickables.indexOf(B.mesh),1);solids.splice(solids.indexOf(B.sol),1);}toast('🔓 '+ZONES[zi].name+' 개방!','good');}
 else if(k==='scan'){S.scan=true;refreshFloorColors();refreshHand();renderFilters();toast('🔍 장르 스캐너 장착! 숫자키 1~8로 장르를 고르면 그 장르만 밝게 보입니다.','good');}
 else if(k==='bot'){S.bots++;addBot();toast('🤖 정리 로봇 '+S.bots+'대 가동','good');}
 else S.lv[k]++;
 renderShop();updateHud(true);save();
}
$('shop-close').onclick=()=>toggleShop();

// ---------- HUD ----------
const card=$('card');let cardId=-2;
function renderCard(){
 if(hoverId===cardId)return;cardId=hoverId;
 if(hoverId<0){card.classList.add('hide');return;}
 const id=hoverId,o=info(id),g=GENRES[genre[id]];
 const col=rare[id]?'#ffd54a':S.scan?'rgb('+g.color.map(v=>Math.round(Math.min(1,v)*255))+')':'rgb('+[0,1,2].map(k=>Math.round(baseCol[id*3+k]*255))+')';
 const gtxt=rare[id]?'<span class="q">★ 한정판 · 라벨 훼손 — 줄거리로 판단하세요</span>':S.scan?'<span style="color:'+col+'">'+g.name+'</span>':'<span class="q">??? — 줄거리로 판단하세요</span>';
 const cast=o.cast.map(c=>c===BIGSTAR?'<b class="star">'+c+' <i>대배우</i></b>':c).join(', ');
 card.innerHTML='<div class="cv" style="background:linear-gradient(160deg,'+col+',#111)"><div>'+o.title+'</div></div><div class="body"><div class="tt">'+o.title+(rare[id]?' <span class="rare">한정판</span>':'')+'</div><div class="meta">'+o.year+' · '+o.run+'분 · '+o.rating+' · 감독 '+o.dir+'</div><div class="cast">'+o.castLabel+' '+cast+'</div><div class="gen">장르 '+gtxt+'</div><p>'+o.syn+'</p><div class="val">정리 보상 $'+fmt(valueOf(id))+'</div></div>';
 card.classList.remove('hide');
}
function renderFilters(){
 let h='<span class="fchip'+(S.filter===-1?' on':'')+'" data-f="-1"><kbd>0</kbd>전체</span>';
 GENRES.forEach((g,i)=>{const c='rgb('+g.color.map(v=>Math.round(Math.min(1,v)*255))+')';h+='<span class="fchip'+(S.filter===i?' on':'')+'" style="--c:'+c+'"><kbd>'+(i+1)+'</kbd><i style="background:'+c+'"></i>'+g.name+'</span>';});
 $('filters').innerHTML=h;$('filters').classList.toggle('off',!S.scan);$('filter-note').textContent=S.scan?'장르 필터 (숫자키·휠)':'장르 필터: 「장르 스캐너」 구매 후 사용 가능';
}
let hudT=0;
function updateHud(force){
 hudT-=1;if(!force&&hudT>0)return;hudT=6;
 $('money').textContent='$'+fmt(S.money);
 $('income').textContent='대여 수입 +$'+(S.shelved*PASSIVE*mul()).toFixed(1)+'/초';
 $('prog-label').textContent='정리 '+fmt(S.shelved)+' / '+fmt(N)+'  ('+(S.shelved/N*100).toFixed(1)+'%)';
 $('barfill').style.width=(S.shelved/N*100)+'%';
 const zi=zoneAt(P.x);$('zone-label').textContent=ZONES[zi].name+' · 남은 DVD '+fmt(zl[zi].length)+'장';
 const t=Math.floor(S.time);$('clock').textContent=String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0');
 $('rare').textContent='★ 한정판 '+S.rareDone+' / '+RARE_N;
 $('carry').innerHTML='<b>'+carried.length+'</b> / '+cap()+'<small>장바구니'+(radius()>0?' · 집게 '+radius()+'m':'')+'</small>';
 $('carry').classList.toggle('full',carried.length>=cap());
 if(shopOpen)renderShop();
}
function updateAimLabel(){
 const el=$('aimlabel');
 if(hoverUnit){const g=GENRES[hoverUnit.g];el.innerHTML='<span style="color:rgb('+g.color.map(v=>Math.round(Math.min(1,v)*255))+')">['+g.name+'] 선반</span>'+(carried.length?' — 클릭해서 '+carried.length+'장 꽂기':'');el.classList.remove('hide');}
 else if(hoverBarrier){el.textContent='🔒 '+ZONES[hoverBarrier].name+' — B키 상점에서 개방';el.classList.remove('hide');}
 else el.classList.add('hide');
}
// 쓸어담기 링
const ringMat=new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:0.55,depthWrite:false});
const ring=new THREE.Mesh(new THREE.RingGeometry(0.94,1,48),ringMat);ring.rotation.x=-Math.PI/2;ring.visible=false;scene.add(ring);
function updateRing(){const R=radius();if(R>0&&aimPt&&!hoverUnit&&!hoverBarrier){ring.visible=true;ring.position.set(aimPt[0],0.03,aimPt[1]);ring.scale.setScalar(R);const c=S.filter>=0?GENRES[S.filter].color:[1,1,1];ringMat.color.setRGB(c[0],c[1],c[2]);}else ring.visible=false;}

function toast(msg,kind){const d=document.createElement('div');d.className='toast '+(kind||'');d.textContent=msg;$('toasts').appendChild(d);setTimeout(()=>d.classList.add('out'),2600);setTimeout(()=>d.remove(),3100);while($('toasts').children.length>5)$('toasts').firstChild.remove();}

// ---------- 저장 ----------
const SAVE_KEY='starlight-video-v1';
function save(){
 if(!started)return;
 try{const bits=new Uint8Array(N/8);for(let i=0;i<N;i++)if(st[i]===2)bits[i>>3]|=1<<(i&7);let s='';for(let i=0;i<bits.length;i++)s+=String.fromCharCode(bits[i]);
  localStorage.setItem(SAVE_KEY,JSON.stringify({m:S.money,t:S.time,lv:S.lv,sc:S.scan,b:S.bots,u:S.unl,rd:S.rareDone,d:S.done,bits:btoa(s)}));}catch(e){}
}
function load(){
 let o;try{o=JSON.parse(localStorage.getItem(SAVE_KEY)||'null');}catch(e){return false;}
 if(!o||!o.bits)return false;
 S.money=o.m;S.time=o.t;S.lv=o.lv;S.scan=o.sc;S.unl=o.u;S.rareDone=o.rd||0;
 for(let zi=1;zi<S.unl;zi++){const B=barriers.find(b=>b.zi===zi);if(B){scene.remove(B.mesh);pickables.splice(pickables.indexOf(B.mesh),1);solids.splice(solids.indexOf(B.sol),1);}}
 const s=atob(o.bits);for(let i=0;i<N;i++)if(s.charCodeAt(i>>3)&(1<<(i&7))){floorRemove(i);st[i]=2;const r=reserve(null,genre[i],ozone[i]);if(r){shelfColor(i,r.idx);placeShelved(r,i);}S.shelved++;}
 shelfMesh.count=shelfN;for(let i=0;i<o.b;i++){S.bots++;addBot();}
 refreshFloorColors();return true;
}
function hasSave(){try{return !!localStorage.getItem(SAVE_KEY);}catch(e){return false;}}
setInterval(save,10000);addEventListener('beforeunload',save);

// ---------- 시작/종료 ----------
function begin(cont){
 try{actx=new (window.AudioContext||window.webkitAudioContext)();}catch(e){}
 if(cont&&!load())cont=false;
 started=true;$('start').classList.add('hide');$('hud').classList.remove('hide');renderFilters();updateHud(true);lock();
 if(!cont){toast('클릭으로 DVD를 집고, 맞는 장르 선반을 클릭해 꽂으세요.');setTimeout(()=>toast('처음엔 장르 표시가 없습니다. 설명을 읽고 판단하세요!'),1500);}
}
$('btn-new').onclick=()=>{try{localStorage.removeItem(SAVE_KEY);}catch(e){}begin(false);};
$('btn-cont').onclick=()=>begin(true);
if(hasSave())$('btn-cont').classList.remove('hide');
$('pause').onclick=()=>lock();
$('btn-restart').onclick=()=>{try{localStorage.removeItem(SAVE_KEY);}catch(e){}location.reload();};
function checkWin(){
 if(S.done||S.shelved<N||flights.length)return;S.done=true;save();
 if(document.pointerLockElement)document.exitPointerLock();
 const t=Math.floor(S.time);$('win-time').textContent=Math.floor(t/60)+'분 '+(t%60)+'초';$('win-money').textContent='$'+fmt(S.money);$('win').classList.remove('hide');sfx.buy();
}

// ---------- 루프 ----------
let last=performance.now();
function frame(now){
 requestAnimationFrame(frame);
 const dt=Math.min(0.05,(now-last)/1000);last=now;
 const run=started&&!S.done&&(!paused||shopOpen);
 if(run){
  S.time+=dt;S.money+=S.shelved*PASSIVE*mul()*dt;
  if(!shopOpen)move(dt);else camera.rotation.set(pitch,yawA,0);
  updateBots(dt);
  if(!shopOpen){aim();renderCard();updateAimLabel();updateRing();}
  updateHud(false);checkWin();
 }else if(!started){const t=now/1000;camera.position.set(6+Math.sin(t*0.1)*2,2.2,Math.cos(t*0.1)*2);camera.rotation.set(-0.3,-Math.PI/2+Math.sin(t*0.13)*0.6,0);}
 updateFlights(run?dt:0);
 tvScreen.material.color.setHSL((now/3000)%1,0.6,0.55+Math.random()*0.05);
 if(floorDirty){floorMesh.instanceMatrix.needsUpdate=true;floorDirty=false;}
 if(floorColDirty){floorMesh.instanceColor.needsUpdate=true;floorColDirty=false;}
 if(shelfDirty){shelfMesh.instanceMatrix.needsUpdate=true;shelfMesh.instanceColor.needsUpdate=true;shelfDirty=false;}
 renderer.render(scene,camera);
}
requestAnimationFrame(frame);
window.__G={tp:(x,z)=>{P.x=x;P.z=z;},units_:units,aimNow:()=>{aim();return {hoverId,u:hoverUnit&&hoverUnit.i,aimPt};},cells,px,pz,S,P,zl,units,carried,flights,info,ZONES,genre,st,pickup,deposit:u=>deposit(u),buy,begin,get hoverId(){return hoverId;},setAim:(y,p)=>{yawA=y;pitch=p;}};
})();
