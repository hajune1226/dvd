// ===== 별빛 비디오 v2 =====
(function(){
'use strict';
const $=id=>document.getElementById(id);
function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;}}
const SEED=20261216,rng=mulberry32(SEED);
const pick=(r,a)=>a[Math.floor(r()*a.length)];
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
function hasJong(w){const c=w.charCodeAt(w.length-1);if(c<0xAC00||c>0xD7A3)return false;return (c-0xAC00)%28!==0;}
function fillT(t,v){return t.replace(/\{(\w)(?:\|([^|}]*)\|([^}]*))?\}/g,(m,k,a,b)=>{const w=String(v[k]);return a===undefined?w:w+(hasJong(w)?a:b);});}
const fmt=n=>Math.floor(n).toLocaleString('ko-KR');
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// ================= 밸런스 =================
const FLOORY=[0,4.2];
const FL=[{name:'1층 · 대여 코너',n:4000,val:3,rare:10},{name:'2층 · 시네마 라운지',n:16000,val:5,rare:30}];
const N=20000,RARE_N=40,RARE_VAL=60,UNLOCK_2F=1600;
const UP={
 cap:{name:'대형 장바구니',lv:[5,10,15,25,40,60,90,130,180],cost:[25,70,180,450,1000,2400,5000,10000],f:v=>v+'장',desc:'한 번에 들 수 있는 DVD 수'},
 spd:{name:'롤러스케이트',lv:[3.5,4.2,5,6,7],cost:[40,180,700,2200],f:v=>v+'m/s',desc:'이동 속도'},
 rad:{name:'쓸어담기 집게',lv:[0,0.5,0.8,1.2,1.6,2.1,2.7],cost:[150,450,1200,3000,7000,14000],f:v=>v?'반경 '+v+'m':'한 장씩',desc:'클릭 한 번에 조준한 곳 주변을 한꺼번에 집습니다. 장르 필터를 켜면 그 장르만 집습니다.',req:'scan'},
 mul:{name:'대여료 인상',lv:[1,1.5,2,2.5,3],cost:[300,1500,5000,14000],f:v=>'×'+v,desc:'정리 보상과 대여 수입 배율'}};
const ONE={
 scan:{name:'장르 스캐너',cost:120,desc:'표지 색이 정확한 장르 색으로 바뀌고, 숫자키 0~8로 장르 필터를 쓸 수 있습니다. 바랜 표지도 구별됩니다.'},
 radar:{name:'DVD 레이더',cost:600,req:'scan',desc:'F키를 누르면 같은 층에서 가까운 DVD 위치에 빛기둥이 섭니다. 필터 장르와 한정판을 먼저 찾습니다.'},
 auto:{name:'자동 꽂기 장갑',cost:800,req:'scan',desc:'선반 2m 안으로 다가가면 들고 있는 DVD 가운데 그 장르인 것만 저절로 꽂힙니다.'}};
const DR_BASE=500,DR_G=1.6,DR_MAX=12,DR_INT=2.5;
const droneCost=n=>Math.round(DR_BASE*Math.pow(DR_G,n)/10)*10;
const PASSIVE=0.002,PENALTY=1,ROW_BONUS=0.5,PER_ROW=119,ROWS=6,UNIT_CAP=PER_ROW*ROWS;

// ================= 상태 =================
const S={money:0,time:0,lv:{cap:0,spd:0,rad:0,mul:0},scan:false,radar:false,auto:false,drones:0,f2:false,shelved:0,rareDone:0,filter:-1,done:false,
 st:{picked:0,thrownIn:0,rows:0,miss:0}};
let started=false,paused=true,shopOpen=false;
const opt={mus:0.6,sfx:0.7,sens:1,q:'high'};
try{Object.assign(opt,JSON.parse(localStorage.getItem('starlight-opt')||'{}'));}catch(e){}

// ================= 렌더러 =================
const canvas=$('c');
const renderer=new THREE.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'});
const scene=new THREE.Scene();
scene.background=new THREE.Color(0x070403);
scene.fog=new THREE.FogExp2(0x120a06,0.022);
const camera=new THREE.PerspectiveCamera(70,1,0.03,140);camera.rotation.order='YXZ';scene.add(camera);
const GradeShader={uniforms:{tDiffuse:{value:null},uTime:{value:0},uExp:{value:0.85}},
 vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:'uniform sampler2D tDiffuse;uniform float uTime,uExp;varying vec2 vUv;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}void main(){vec3 c=texture2D(tDiffuse,vUv).rgb*uExp;c=clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.);c=pow(c,vec3(1./2.2));c*=vec3(1.05,1.0,.9);c+=vec3(.03,.014,0.)*(1.-c);vec2 d=vUv-.5;c*=mix(.6,1.,smoothstep(.75,.2,length(d)));c+=(h(vUv*vec2(1733.,977.)+fract(uTime))-.5)*.02;gl_FragColor=vec4(c,1.);}'};
let composer=null,bloom=null,grade=null,fxaa=null;
try{
 const rt=new THREE.WebGLRenderTarget(4,4,{type:THREE.HalfFloatType,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter});
 composer=new THREE.EffectComposer(renderer,rt);
 composer.addPass(new THREE.RenderPass(scene,camera));
 bloom=new THREE.UnrealBloomPass(new THREE.Vector2(256,256),0.8,0.6,0.92);composer.addPass(bloom);
 grade=new THREE.ShaderPass(GradeShader);composer.addPass(grade);
 fxaa=new THREE.ShaderPass(THREE.FXAAShader);composer.addPass(fxaa);
}catch(e){composer=null;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.outputEncoding=THREE.sRGBEncoding;}
function resize(){
 const w=innerWidth,h=innerHeight,pr=opt.q==='high'?Math.min(devicePixelRatio,1.25):1;
 renderer.setPixelRatio(pr);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
 if(composer){if(composer.setPixelRatio)composer.setPixelRatio(pr);composer.setSize(w,h);fxaa.uniforms.resolution.value.set(1/(w*pr),1/(h*pr));bloom.enabled=opt.q==='high';}
}
addEventListener('resize',resize);

// ================= 텍스처 =================
const FONT='"Jua","Gowun Dodum","Apple SD Gothic Neo","Malgun Gothic",sans-serif';
function cnv(w,h,draw){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);return c;}
function tex(c,rep){const t=new THREE.CanvasTexture(c);t.encoding=THREE.sRGBEncoding;t.anisotropy=8;if(rep){t.wrapS=t.wrapT=THREE.RepeatWrapping;}return t;}
const R=mulberry32(77);
const woodC=cnv(512,512,(g,w,h)=>{const rows=8,rh=h/rows;for(let r=0;r<rows;r++){let x=-R()*200;while(x<w){const len=140+R()*220,l=26+R()*12,s=42+R()*12;g.fillStyle='hsl('+(24+R()*8)+','+s+'%,'+l+'%)';g.fillRect(x,r*rh,len,rh);for(let k=0;k<14;k++){g.strokeStyle='rgba(60,30,10,'+(0.05+R()*0.12)+')';g.lineWidth=1+R()*1.5;g.beginPath();const y=r*rh+R()*rh;g.moveTo(x,y);g.bezierCurveTo(x+len*.3,y+(R()-.5)*8,x+len*.7,y+(R()-.5)*8,x+len,y+(R()-.5)*6);g.stroke();}g.fillStyle='rgba(20,8,2,.7)';g.fillRect(x,r*rh,2,rh);x+=len;}g.fillStyle='rgba(20,8,2,.75)';g.fillRect(0,r*rh,w,2);}});
const carpetC=cnv(256,256,(g,w,h)=>{g.fillStyle='#6a2a24';g.fillRect(0,0,w,h);for(let i=0;i<3000;i++){g.fillStyle='rgba('+(R()<.5?'0,0,0':'255,200,160')+','+R()*0.05+')';g.fillRect(R()*w,R()*h,2,2);}g.strokeStyle='rgba(230,170,90,.22)';g.lineWidth=3;for(let i=0;i<=w;i+=64){g.beginPath();g.moveTo(i,0);g.lineTo(i+64,64);g.moveTo(i+64,0);g.lineTo(i,64);g.stroke();}g.save();g.translate(0,128);g.beginPath();for(let i=0;i<=w;i+=64){g.moveTo(i,0);g.lineTo(i+64,64);g.moveTo(i+64,0);g.lineTo(i,64);}g.stroke();g.restore();g.fillStyle='rgba(240,190,110,.25)';for(let i=32;i<w;i+=64)for(let j=32;j<h;j+=64){g.beginPath();g.arc(i,j,4,0,7);g.fill();}});
const wallC=cnv(256,256,(g,w,h)=>{g.fillStyle='#4f5a3c';g.fillRect(0,0,w,h);for(let x=0;x<w;x+=32){g.fillStyle='rgba(255,240,200,.06)';g.fillRect(x,0,14,h);}g.fillStyle='rgba(240,210,140,.18)';for(let x=24;x<w;x+=64)for(let y=24;y<h;y+=64){g.save();g.translate(x,y);g.rotate(.78);g.fillRect(-5,-5,10,10);g.restore();}});
const panelC=cnv(256,128,(g,w,h)=>{g.fillStyle='#4a2a16';g.fillRect(0,0,w,h);g.strokeStyle='rgba(0,0,0,.35)';g.lineWidth=4;g.strokeRect(16,14,w/2-28,h-28);g.strokeRect(w/2+12,14,w/2-28,h-28);g.strokeStyle='rgba(255,200,140,.12)';g.lineWidth=2;g.strokeRect(19,17,w/2-34,h-34);g.strokeRect(w/2+15,17,w/2-34,h-34);for(let i=0;i<60;i++){g.strokeStyle='rgba(30,12,4,.15)';g.beginPath();const y=R()*h;g.moveTo(0,y);g.lineTo(w,y+(R()-.5)*6);g.stroke();}});
const ceilC=cnv(256,256,(g,w,h)=>{for(let x=0;x<w;x+=32){g.fillStyle='hsl(22,35%,'+(14+R()*6)+'%)';g.fillRect(x,0,32,h);g.fillStyle='rgba(0,0,0,.5)';g.fillRect(x,0,2,h);}});
const nightC=cnv(512,384,(g,w,h)=>{const gr=g.createLinearGradient(0,0,0,h);gr.addColorStop(0,'#0a1030');gr.addColorStop(.6,'#24183a');gr.addColorStop(1,'#3a2030');g.fillStyle=gr;g.fillRect(0,0,w,h);for(let i=0;i<9;i++){const bw=40+R()*70,bh=90+R()*200,bx=i*58-10;g.fillStyle='#0c0a16';g.fillRect(bx,h-bh,bw,bh);for(let y=h-bh+10;y<h-6;y+=14)for(let x=bx+6;x<bx+bw-6;x+=12)if(R()<.35){g.fillStyle=R()<.7?'rgba(255,200,120,.8)':'rgba(150,200,255,.7)';g.fillRect(x,y,6,7);}}for(let i=0;i<40;i++){const x=R()*w,y=h*.55+R()*h*.45,r=6+R()*22;const rg=g.createRadialGradient(x,y,0,x,y,r);const c=R()<.6?'255,170,80':R()<.5?'255,90,120':'120,180,255';rg.addColorStop(0,'rgba('+c+',.55)');rg.addColorStop(1,'rgba('+c+',0)');g.fillStyle=rg;g.beginPath();g.arc(x,y,r,0,7);g.fill();}});
const rainC=cnv(256,512,(g,w,h)=>{for(let i=0;i<260;i++){const x=R()*w,y=R()*h,l=10+R()*30;g.strokeStyle='rgba(200,220,255,'+(0.15+R()*0.3)+')';g.lineWidth=1;g.beginPath();g.moveTo(x,y);g.lineTo(x-2,y+l);g.stroke();}for(let i=0;i<60;i++){g.fillStyle='rgba(220,235,255,.25)';g.beginPath();g.arc(R()*w,R()*h,1+R()*2.5,0,7);g.fill();}});
const skyC=cnv(256,256,(g,w,h)=>{g.fillStyle='#0b1030';g.fillRect(0,0,w,h);for(let i=0;i<180;i++){g.fillStyle='rgba(255,250,230,'+R()+')';g.fillRect(R()*w,R()*h,R()<.1?2:1,R()<.1?2:1);}const rg=g.createRadialGradient(190,60,0,190,60,40);rg.addColorStop(0,'rgba(255,245,210,1)');rg.addColorStop(.25,'rgba(255,240,200,.9)');rg.addColorStop(1,'rgba(255,240,200,0)');g.fillStyle=rg;g.fillRect(140,10,100,100);});
const poolC=cnv(128,128,(g,w,h)=>{const rg=g.createRadialGradient(64,64,0,64,64,64);rg.addColorStop(0,'rgba(255,255,255,1)');rg.addColorStop(.4,'rgba(255,255,255,.4)');rg.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=rg;g.fillRect(0,0,w,h);});
const dotC=cnv(32,32,(g)=>{const rg=g.createRadialGradient(16,16,0,16,16,16);rg.addColorStop(0,'rgba(255,255,255,1)');rg.addColorStop(.35,'rgba(255,255,255,.6)');rg.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=rg;g.fillRect(0,0,32,32);});
const wickerC=cnv(128,128,(g,w,h)=>{g.fillStyle='#b07a40';g.fillRect(0,0,w,h);for(let y=0;y<h;y+=8)for(let x=0;x<w;x+=16){g.fillStyle=((x/16+y/8)%2)?'#c99050':'#8a5a2a';g.fillRect(x+((y/8)%2)*8,y,14,6);}});

// 표지 아틀라스 (4×4, 칸 128×180)
const CW=128,CH=180;
function drawCover(g,k){
 g.fillStyle='#f2f2f2';g.fillRect(0,0,CW,CH);
 const art=(f)=>{g.save();g.beginPath();g.rect(8,22,CW-16,CH-62);g.clip();f();g.restore();};
 if(k===0)art(()=>{g.fillStyle='#bdbdbd';g.fillRect(0,0,CW,CH);g.fillStyle='#fff';g.beginPath();for(let i=0;i<24;i++){const a=i/24*6.283,r=i%2?22:52;g.lineTo(64+Math.cos(a)*r,80+Math.sin(a)*r);}g.fill();g.fillStyle='#111';g.beginPath();g.arc(64,74,8,0,7);g.fill();g.fillRect(57,82,14,26);g.fillRect(50,86,30,6);g.fillRect(57,106,5,20);g.fillRect(66,106,5,20);});
 else if(k===1)art(()=>{g.fillStyle='#e0e0e0';g.fillRect(0,0,CW,CH);g.fillStyle='#fff';g.beginPath();g.arc(64,82,40,0,7);g.fill();g.strokeStyle='#111';g.lineWidth=5;g.stroke();g.fillStyle='#111';g.beginPath();g.arc(50,72,5,0,7);g.arc(78,72,5,0,7);g.fill();g.beginPath();g.arc(64,86,20,.2,2.94);g.stroke();});
 else if(k===2)art(()=>{g.fillStyle='#dcdcdc';g.fillRect(0,0,CW,CH);const ht=(x,y,s)=>{g.beginPath();g.moveTo(x,y+s*.3);g.bezierCurveTo(x,y-s*.3,x-s,y-s*.3,x-s,y+s*.2);g.bezierCurveTo(x-s,y+s*.6,x,y+s,x,y+s*1.1);g.bezierCurveTo(x,y+s,x+s,y+s*.6,x+s,y+s*.2);g.bezierCurveTo(x+s,y-s*.3,x,y-s*.3,x,y+s*.3);g.fill();};g.fillStyle='#fff';ht(50,60,26);g.fillStyle='#777';ht(82,86,20);});
 else if(k===3)art(()=>{g.fillStyle='#151515';g.fillRect(0,0,CW,CH);g.fillStyle='#eee';g.beginPath();g.arc(64,70,30,3.14,0);g.lineTo(94,120);for(let i=0;i<5;i++){g.lineTo(94-i*15-7,110);g.lineTo(94-i*15-15,120);}g.closePath();g.fill();g.fillStyle='#151515';g.beginPath();g.ellipse(53,72,6,9,0,0,7);g.ellipse(75,72,6,9,0,0,7);g.fill();g.beginPath();g.ellipse(64,92,5,7,0,0,7);g.fill();});
 else if(k===4)art(()=>{g.fillStyle='#222';g.fillRect(0,0,CW,CH);g.fillStyle='#fff';for(let i=0;i<40;i++)g.fillRect((i*37)%112+8,(i*53)%110+22,2,2);g.fillStyle='#ddd';g.beginPath();g.arc(64,82,26,0,7);g.fill();g.strokeStyle='#fff';g.lineWidth=4;g.beginPath();g.ellipse(64,82,46,12,-.3,0,7);g.stroke();g.fillStyle='#999';g.beginPath();g.arc(56,76,6,0,7);g.fill();});
 else if(k===5)art(()=>{g.fillStyle='#e8e8e8';g.fillRect(0,0,CW,CH);g.fillStyle='#fff';g.beginPath();g.ellipse(34,46,22,10,0,0,7);g.ellipse(96,120,24,10,0,0,7);g.fill();g.beginPath();for(let i=0;i<10;i++){const a=i/10*6.283-1.57,r=i%2?18:40;g.lineTo(64+Math.cos(a)*r,86+Math.sin(a)*r);}g.fillStyle='#fff';g.fill();g.strokeStyle='#666';g.lineWidth=3;g.stroke();g.fillStyle='#333';g.beginPath();g.arc(56,84,3.5,0,7);g.arc(72,84,3.5,0,7);g.fill();g.strokeStyle='#333';g.beginPath();g.arc(64,90,6,.3,2.8);g.stroke();});
 else if(k===6)art(()=>{g.fillStyle='#d0d0d0';g.fillRect(0,0,CW,CH);g.fillStyle='#fff';g.beginPath();g.arc(88,56,16,0,7);g.fill();g.fillStyle='#777';g.beginPath();g.moveTo(0,140);g.lineTo(40,70);g.lineTo(70,110);g.lineTo(100,60);g.lineTo(140,140);g.fill();g.fillStyle='#fff';g.beginPath();g.moveTo(40,70);g.lineTo(50,88);g.lineTo(32,86);g.fill();g.beginPath();g.moveTo(100,60);g.lineTo(110,78);g.lineTo(90,76);g.fill();});
 else if(k===7)art(()=>{g.fillStyle='#bfbfbf';g.fillRect(0,0,CW,CH);g.strokeStyle='rgba(255,255,255,.7)';g.lineWidth=1.5;for(let i=0;i<40;i++){const x=(i*29)%120,y=(i*47)%140+20;g.beginPath();g.moveTo(x,y);g.lineTo(x-3,y+12);g.stroke();}g.fillStyle='#fff';g.beginPath();g.arc(64,82,32,3.14,0);g.fill();g.fillRect(62,80,4,36);g.strokeStyle='#fff';g.lineWidth=4;g.beginPath();g.arc(56,116,8,0,3.14);g.stroke();g.fillStyle='#333';g.fillRect(56,96,16,30);g.beginPath();g.arc(64,92,7,0,7);g.fill();});
 else if(k>=8&&k<=10)art(()=>{g.fillStyle='#9a9a9a';g.fillRect(0,0,CW,CH);for(let i=0;i<30;i++){g.fillStyle='rgba(255,255,255,'+(0.05+((i*7+k)%10)/50)+')';g.beginPath();g.arc((i*41+k*13)%128,(i*67+k*29)%140+22,8+(i%5)*4,0,7);g.fill();}g.fillStyle='rgba(255,255,255,.3)';g.fillRect(20,60,88,40);});
 else if(k===11)art(()=>{g.fillStyle='#fff';g.fillRect(0,0,CW,CH);g.fillStyle='#ccc';g.beginPath();for(let i=0;i<10;i++){const a=i/10*6.283-1.57,r=i%2?20:46;g.lineTo(64+Math.cos(a)*r,84+Math.sin(a)*r);}g.fill();g.fillStyle='#888';g.font='bold 14px sans-serif';g.textAlign='center';g.fillText('LIMITED',64,138);});
 if(k===12){g.fillStyle='#2a2a2a';g.fillRect(0,0,CW,CH);g.fillStyle='#ddd';for(let i=0;i<7;i++)g.fillRect(14,30+i*12,100-(i%3)*20,4);g.fillStyle='#fff';g.fillRect(20,128,88,34);g.fillStyle='#111';for(let x=24;x<104;x+=3)if((x*7)%5<3)g.fillRect(x,132,2,24);return;}
 g.fillStyle='#1b1b1b';g.fillRect(0,0,CW,18);g.fillStyle='#fff';g.font='bold 11px sans-serif';g.textAlign='left';g.fillText('DVD',8,13);
 g.fillStyle='#fff';g.fillRect(8,CH-34,CW-16,9);g.fillStyle='#d8d8d8';g.fillRect(8,CH-20,(CW-16)*.6,6);
 g.strokeStyle='#1b1b1b';g.lineWidth=4;g.strokeRect(2,2,CW-4,CH-4);
}
const atlasC=cnv(CW*4,CH*4,(g)=>{for(let k=0;k<13;k++){g.save();g.translate((k%4)*CW,Math.floor(k/4)*CH);drawCover(g,k);g.restore();}});
const spineC=cnv(32,256,(g,w,h)=>{g.fillStyle='#e8e8e8';g.fillRect(0,0,w,h);g.fillStyle='#1a1a1a';g.fillRect(0,0,w,18);g.fillRect(0,h-30,w,30);g.fillStyle='#fff';g.fillRect(5,40,w-10,150);g.fillStyle='#888';for(let y=50;y<180;y+=13)g.fillRect(9,y,w-18,6);});

// 색
const lin=(r,g,b)=>new THREE.Color(r,g,b).convertSRGBToLinear();
const GCOL=GENRES.map(G=>lin(...G.color));
const gcss=i=>'rgb('+GENRES[i].color.map(v=>Math.round(v*255)).join(',')+')';
function stdm(o){return new THREE.MeshStandardMaterial(Object.assign({roughness:0.8,metalness:0},o));}
function colHex(h){return new THREE.Color(h).convertSRGBToLinear();}
const M={
 wood:stdm({color:colHex(0x6b3f22),roughness:0.6}),
 woodD:stdm({color:colHex(0x3e2414),roughness:0.6}),
 woodL:stdm({color:colHex(0x9a6a3e),roughness:0.55}),
 trim:stdm({color:colHex(0x2a170c),roughness:0.5}),
 brass:stdm({color:colHex(0xc8a050),roughness:0.35,metalness:0.6}),
 green:stdm({color:colHex(0x2f4a33),roughness:0.5,side:THREE.DoubleSide}),
 red:stdm({color:colHex(0x9a2a24),roughness:0.6}),
 mustard:stdm({color:colHex(0xc8902c),roughness:0.85}),
 teal:stdm({color:colHex(0x2f6b68),roughness:0.85}),
 cream:stdm({color:colHex(0xe8d8b8),roughness:0.8}),
 leaf:stdm({color:colHex(0x3d7a3a),roughness:0.7}),
 leaf2:stdm({color:colHex(0x5a9a48),roughness:0.7}),
 pot:stdm({color:colHex(0xb5603a),roughness:0.8}),
 black:stdm({color:colHex(0x1a1a1a),roughness:0.4}),
 velvet:stdm({color:colHex(0x8a1020),roughness:0.7}),
 runner:stdm({color:colHex(0x7a1e22),roughness:0.95}),
 bulb:new THREE.MeshBasicMaterial({color:new THREE.Color(5,3.4,1.8)}),
 wicker:stdm({map:tex(wickerC,true),roughness:0.8})};

// ================= 정적 배칭 =================
const batches=new Map();const _m=new THREE.Matrix4(),_q=new THREE.Quaternion(),_e=new THREE.Euler(),_s=new THREE.Vector3(),_p=new THREE.Vector3();
const BOX=new THREE.BoxGeometry(1,1,1).toNonIndexed();
const CYL=new THREE.CylinderGeometry(0.5,0.5,1,14).toNonIndexed();
const SPH=new THREE.SphereGeometry(0.5,16,12).toNonIndexed();
function addG(mat,geo,x,y,z,rx,ry,rz,sx,sy,sz){const g=geo.clone();_e.set(rx||0,ry||0,rz||0);_q.setFromEuler(_e);_m.compose(_p.set(x,y,z),_q,_s.set(sx,sy,sz));g.applyMatrix4(_m);let a=batches.get(mat);if(!a)batches.set(mat,a=[]);a.push(g);}
const bx=(m,w,h,d,x,y,z,ry,rx,rz)=>addG(m,BOX,x,y,z,rx,ry,rz,w,h,d);
const cy=(m,r,h,x,y,z,rx,ry,rz)=>addG(m,CYL,x,y,z,rx,ry,rz,r*2,h,r*2);
const sp=(m,sx,sy,sz,x,y,z)=>addG(m,SPH,x,y,z,0,0,0,sx,sy,sz);
function flush(){for(const [mat,list] of batches){let n=0;for(const g of list)n+=g.attributes.position.count;const P=new Float32Array(n*3),No=new Float32Array(n*3),U=new Float32Array(n*2);let o=0;for(const g of list){P.set(g.attributes.position.array,o*3);No.set(g.attributes.normal.array,o*3);if(g.attributes.uv)U.set(g.attributes.uv.array,o*2);o+=g.attributes.position.count;}const G=new THREE.BufferGeometry();G.setAttribute('position',new THREE.BufferAttribute(P,3));G.setAttribute('normal',new THREE.BufferAttribute(No,3));G.setAttribute('uv',new THREE.BufferAttribute(U,2));G.computeBoundingSphere();const me=new THREE.Mesh(G,mat);me.matrixAutoUpdate=false;scene.add(me);}batches.clear();}
function plane(mat,w,h,x,y,z,ry,rx){const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),mat);m.position.set(x,y,z);m.rotation.set(rx||0,ry||0,0);scene.add(m);return m;}
function texMat(c,rw,rh,extra){const t=tex(c,true);t.repeat.set(rw,rh);return stdm(Object.assign({map:t},extra||{}));}

// ================= 건물 =================
const W=32,ZH=12,H1=4.2,H2=8.4;
const ATR={x0:11,x1:20,z0:-4.5,z1:4.5};
const STAIR={x0:11.5,x1:20,z0:-1.25,z1:1.25};
const in2F=(x,z)=>!(x>ATR.x0&&x<ATR.x1&&z>ATR.z0&&z<ATR.z1);
const inStair=(x,z)=>x>=STAIR.x0&&x<=STAIR.x1&&z>=STAIR.z0&&z<=STAIR.z1;
const stairH=x=>clamp((x-STAIR.x0)/(STAIR.x1-STAIR.x0)*H1,0,H1);
const solids=[];
const sol=(x0,x1,z0,z1,y0,y1,tag)=>{const s={x0,x1,z0,z1,y0,y1,tag};solids.push(s);return s;};
plane(texMat(woodC,W/2.4,ZH*2/2.4,{roughness:0.5}),W,ZH*2,W/2,0,0,0,-Math.PI/2);
const R2F=[[0,32,-12,-4.5],[0,32,4.5,12],[0,11,-4.5,4.5],[20,32,-4.5,4.5]];
for(const [x0,x1,z0,z1] of R2F){const w=x1-x0,d=z1-z0;plane(texMat(carpetC,w/1.6,d/1.6,{roughness:0.95}),w,d,(x0+x1)/2,H1,(z0+z1)/2,0,-Math.PI/2);plane(texMat(ceilC,w/2.5,d/2.5,{roughness:0.9}),w,d,(x0+x1)/2,H1-0.2,(z0+z1)/2,0,Math.PI/2);plane(texMat(ceilC,w/2.5,d/2.5,{roughness:0.9,color:colHex(0x8a7a70)}),w,d,(x0+x1)/2,H2,(z0+z1)/2,0,Math.PI/2);}
bx(M.woodD,ATR.x1-ATR.x0+0.1,0.22,0.12,(ATR.x0+ATR.x1)/2,H1-0.1,ATR.z0);bx(M.woodD,ATR.x1-ATR.x0+0.1,0.22,0.12,(ATR.x0+ATR.x1)/2,H1-0.1,ATR.z1);bx(M.woodD,0.12,0.22,ATR.z1-ATR.z0,ATR.x0,H1-0.1,0);bx(M.woodD,0.12,0.22,ATR.z1-ATR.z0,ATR.x1,H1-0.1,0);
plane(new THREE.MeshBasicMaterial({map:tex(skyC),color:new THREE.Color(1.3,1.3,1.5)}),ATR.x1-ATR.x0,ATR.z1-ATR.z0,(ATR.x0+ATR.x1)/2,H2+0.6,0,0,Math.PI/2);
for(const s of [-1,1]){bx(M.woodD,ATR.x1-ATR.x0,0.6,0.1,(ATR.x0+ATR.x1)/2,H2+0.3,s*4.5);bx(M.woodD,0.1,0.6,9,s<0?ATR.x0:ATR.x1,H2+0.3,0);}
for(let x=ATR.x0+1.5;x<ATR.x1;x+=1.5)bx(M.trim,0.08,0.08,9,x,H2+0.55,0);
for(const z of [-11.2,-8.2,-5.6,5.6,8.2,11.2]){bx(M.woodD,W,0.22,0.24,W/2,H1-0.31,z);bx(M.woodD,W,0.22,0.24,W/2,H2-0.11,z);}
for(const x of [2.5,7,24.5,29.5]){bx(M.woodD,0.24,0.2,24,x,H1-0.3,0);bx(M.woodD,0.24,0.2,24,x,H2-0.1,0);}
const wallM=texMat(wallC,W/1.1,H2/1.1,{roughness:0.9}),wallM2=texMat(wallC,24/1.1,H2/1.1,{roughness:0.9});
plane(wallM,W,H2,W/2,H2/2,-ZH,0);plane(wallM,W,H2,W/2,H2/2,ZH,Math.PI);plane(wallM2,24,H2,0,H2/2,0,Math.PI/2);plane(wallM2,24,H2,W,H2/2,0,-Math.PI/2);
sol(-1,0.05,-13,13,-1,20);sol(W-0.05,W+1,-13,13,-1,20);sol(-1,33,-13,-ZH+0.05,-1,20);sol(-1,33,ZH-0.05,13,-1,20);
{const pm=texMat(panelC,W/2,1,{roughness:0.7}),pm2=texMat(panelC,12,1,{roughness:0.7});
 for(const fy of FLOORY)for(const s of [-1,1]){plane(pm,W,1.15,W/2,fy+0.575,s*(ZH-0.02),s>0?Math.PI:0);plane(pm2,24,1.15,s<0?0.02:W-0.02,fy+0.575,0,s<0?Math.PI/2:-Math.PI/2);
  bx(M.trim,W,0.07,0.07,W/2,fy+1.18,s*(ZH-0.035));bx(M.trim,0.07,0.07,24,s<0?0.035:W-0.035,fy+1.18,0);bx(M.trim,W,0.14,0.04,W/2,fy+0.07,s*(ZH-0.02));bx(M.trim,0.04,0.14,24,s<0?0.02:W-0.02,fy+0.07,0);}}
for(const s of [-1,1]){bx(M.woodD,W,0.4,0.1,W/2,H1-0.05,s*(ZH-0.05));bx(M.woodD,0.1,0.4,24,s<0?0.05:W-0.05,H1-0.05,0);}
const nightT=tex(nightC),rainT=tex(rainC,true);rainT.repeat.set(2,1.5);
const winM=new THREE.MeshBasicMaterial({map:nightT,color:new THREE.Color(0.9,0.9,1.0)});
const rainM=new THREE.MeshBasicMaterial({map:rainT,transparent:true,opacity:0.55,depthWrite:false,blending:THREE.AdditiveBlending});
function windowAt(z,y,w,h){plane(winM,w,h,0.03,y,z,Math.PI/2);plane(rainM,w,h,0.05,y,z,Math.PI/2);bx(M.woodD,0.12,0.1,w+0.2,0.06,y-h/2-0.05,z);bx(M.woodD,0.12,0.1,w+0.2,0.06,y+h/2+0.05,z);bx(M.woodD,0.12,h+0.2,0.1,0.06,y,z-w/2-0.05);bx(M.woodD,0.12,h+0.2,0.1,0.06,y,z+w/2+0.05);const n=Math.round(w/1.2);for(let k=1;k<n;k++)bx(M.woodD,0.08,h,0.05,0.06,y,z-w/2+k*w/n);bx(M.woodD,0.08,0.05,w,0.06,y+h*0.18,z);bx(M.wood,0.3,0.06,w+0.3,0.15,y-h/2-0.08,z);}
windowAt(-6.5,2.05,4.6,2.2);windowAt(6.5,2.05,4.6,2.2);windowAt(0,6.35,8.4,3.0);
plane(new THREE.MeshBasicMaterial({map:nightT,color:new THREE.Color(0.5,0.5,0.6)}),1.7,2.6,0.03,1.3,0,Math.PI/2);
bx(M.woodD,0.14,2.7,0.12,0.07,1.35,-0.9);bx(M.woodD,0.14,2.7,0.12,0.07,1.35,0.9);bx(M.woodD,0.14,0.12,1.9,0.07,2.66,0);bx(M.woodD,0.1,0.06,1.7,0.07,1.25,0);bx(M.brass,0.12,0.04,0.3,0.14,1.1,0.55);
function neonTex(text,color,w=1024,h=200,size=120){return tex(cnv(w,h,(g)=>{g.font=size+'px '+FONT;g.textAlign='center';g.textBaseline='middle';g.shadowColor=color;g.shadowBlur=26;g.fillStyle=color;g.fillText(text,w/2,h/2+6);g.shadowBlur=8;g.fillStyle='#fff';g.globalAlpha=.6;g.fillText(text,w/2,h/2+6);}));}
const neons=[];
function neon(text,color,x,y,z,ry,w,h,boost){const m=new THREE.MeshBasicMaterial({map:neonTex(text,color),transparent:true,depthWrite:false,color:new THREE.Color(boost||2.2,boost||2.2,boost||2.2)});const p=plane(m,w,h,x,y,z,ry);neons.push({p,text,color});return p;}
neon('★ 별빛 비디오 ★','#ff7ac8',0.08,3.45,0,Math.PI/2,4.4,0.86,2.6);
neon('OPEN','#ff5a8a',0.07,2.0,0,Math.PI/2,0.9,0.18,3);
{const n=21,run=(STAIR.x1-STAIR.x0)/n,rise=H1/n;
 for(let i=0;i<n;i++){const x=STAIR.x0+(i+0.5)*run,top=(i+1)*rise;bx(M.wood,run,top,2.5,x,top/2,0);bx(M.woodL,run+0.03,0.04,2.54,x+0.015,top-0.02,0);bx(M.runner,run+0.01,0.01,1.3,x,top+0.005,0);}
 const ang=Math.atan2(H1,STAIR.x1-STAIR.x0),len=Math.hypot(H1,STAIR.x1-STAIR.x0);
 for(const s of [-1,1]){bx(M.woodD,len,0.38,0.08,(STAIR.x0+STAIR.x1)/2,H1/2+0.1,s*1.3,0,0,ang);bx(M.wood,len+0.2,0.07,0.1,(STAIR.x0+STAIR.x1)/2,H1/2+1.0,s*1.3,0,0,ang);
  for(let k=0;k<=12;k++){const x=STAIR.x0+0.2+k*(STAIR.x1-STAIR.x0-0.4)/12;bx(M.woodD,0.05,0.9,0.05,x,stairH(x)+0.48,s*1.3);}
  sol(STAIR.x0,STAIR.x1,s<0?-1.42:1.25,s<0?-1.25:1.42,-1,H1+1.2,'stairside');}}
const railPts=[];
function railSeg(x0,z0,x1,z1){const L=Math.hypot(x1-x0,z1-z0),ry=Math.atan2(-(z1-z0),x1-x0);bx(M.wood,L,0.07,0.1,(x0+x1)/2,H1+1.05,(z0+z1)/2,ry);bx(M.woodD,L,0.05,0.06,(x0+x1)/2,H1+0.12,(z0+z1)/2,ry);const n=Math.round(L/0.22);for(let i=0;i<=n;i++){const t=i/n;bx(M.woodD,0.035,0.92,0.035,x0+(x1-x0)*t,H1+0.58,z0+(z1-z0)*t);}const m=Math.round(L/0.26);for(let i=0;i<m;i++){const t=(i+0.5)/m;railPts.push([x0+(x1-x0)*t,H1+1.0-Math.sin(((i%6)+0.5)/6*Math.PI)*0.12,z0+(z1-z0)*t]);}
 sol(Math.min(x0,x1)-0.06,Math.max(x0,x1)+0.06,Math.min(z0,z1)-0.06,Math.max(z0,z1)+0.06,H1-0.1,H1+1.2,'rail');}
railSeg(ATR.x0,ATR.z0,ATR.x1,ATR.z0);railSeg(ATR.x0,ATR.z1,ATR.x1,ATR.z1);railSeg(ATR.x0,ATR.z0,ATR.x0,ATR.z1);railSeg(ATR.x1,ATR.z0,ATR.x1,-1.25);railSeg(ATR.x1,1.25,ATR.x1,ATR.z1);
const fairy=new THREE.InstancedMesh(new THREE.SphereGeometry(0.028,8,6),new THREE.MeshBasicMaterial(),railPts.length);
fairy.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(railPts.length*3),3);
railPts.forEach((p,i)=>{_m.makeTranslation(p[0],p[1],p[2]);fairy.setMatrixAt(i,_m);});scene.add(fairy);
const rope=new THREE.Group();
{const pm=new THREE.Mesh(new THREE.CylinderGeometry(0.04,0.06,1.0,12),M.brass);for(const z of [-1.05,1.05]){const p=pm.clone();p.position.set(11.25,0.5,z);rope.add(p);const b=new THREE.Mesh(new THREE.SphereGeometry(0.07,12,8),M.brass);b.position.set(11.25,1.03,z);rope.add(b);}
 const r=new THREE.Mesh(new THREE.TorusGeometry(1.05,0.035,8,24,Math.PI),M.velvet);r.position.set(11.25,0.98,0);r.rotation.set(Math.PI,Math.PI/2,0);r.scale.set(1,0.25,1);rope.add(r);
 const sg=new THREE.Mesh(new THREE.PlaneGeometry(1.2,0.5),new THREE.MeshBasicMaterial({map:tex(cnv(480,200,(g,w,h)=>{g.fillStyle='#2a160a';g.fillRect(0,0,w,h);g.strokeStyle='#ffb547';g.lineWidth=6;g.strokeRect(8,8,w-16,h-16);g.fillStyle='#ffd9a0';g.font='52px '+FONT;g.textAlign='center';g.fillText('2층 준비 중',w/2,90);g.font='30px '+FONT;g.fillStyle='#e8d2b4';g.fillText('1층에서 1,600장 정리 시 개방',w/2,150);}))}));
 sg.position.set(11.18,0.72,0);sg.rotation.y=-Math.PI/2;rope.add(sg);scene.add(rope);}
const ropeSol=sol(10.9,11.4,-1.3,1.3,-1,2.5,'rope');

// 조명
scene.add(new THREE.HemisphereLight(colHex(0xffd8b0),colHex(0x3a2214),0.38));
scene.add(new THREE.AmbientLight(colHex(0xffe0c0),0.08));
const lights2=[];
for(const p of [[6,3.1,-8],[6,3.1,8],[26,3.1,-8],[26,3.1,8]]){const l=new THREE.PointLight(colHex(0xffb064),1.5,16,1.8);l.position.set(...p);scene.add(l);}
{const l=new THREE.PointLight(colHex(0xffc27a),2.2,22,1.6);l.position.set(15.5,6.6,0);scene.add(l);}
for(const p of [[6,7.4,-8],[6,7.4,8],[26,7.4,0]]){const l=new THREE.PointLight(colHex(0xffa860),0.35,20,1.6);l.position.set(...p);scene.add(l);lights2.push(l);}
const pools=[],bulbPts=[];
function pendant(x,z,top,drop){cy(M.black,0.008,drop,x,top-drop/2,z);const sh=top-drop;addG(M.green,new THREE.CylinderGeometry(0.06,0.34,0.28,20,1,true).toNonIndexed(),x,sh-0.1,z,0,0,0,1,1,1);addG(M.brass,new THREE.TorusGeometry(0.34,0.012,6,24).toNonIndexed(),x,sh-0.24,z,Math.PI/2,0,0,1,1,1);bulbPts.push([x,sh-0.2,z,0.075]);pools.push([x,z,top>5?1:0]);}
for(const z of [-8,8])for(const x of [3.5,9,15.5,22,28.5])pendant(x,z,H1-0.2,0.85);
for(const z of [-8.5,8.5])for(const x of [3.5,9,15.5,22,28.5])pendant(x,z,H2,1.0);
for(const x of [4,27.5])pendant(x,0,H2,1.0);
{const cx=15.5;for(const [dx,dz,y] of [[0,0,7.6],[0.7,0.4,7.2],[-0.6,0.5,7.0],[0.3,-0.7,6.8],[-0.5,-0.4,7.35],[0.9,-0.3,6.6],[-0.9,0.1,6.5]]){cy(M.black,0.006,H2+0.6-y,cx+dx,(H2+0.6+y)/2,dz);bulbPts.push([cx+dx,y,dz,0.13]);}addG(M.brass,new THREE.TorusGeometry(1.0,0.02,6,32).toNonIndexed(),cx,7.9,0,Math.PI/2,0,0,1,1,1);}
const bulbs=new THREE.InstancedMesh(new THREE.SphereGeometry(1,12,8),M.bulb,bulbPts.length);bulbPts.forEach((p,i)=>{_m.makeScale(p[3],p[3],p[3]);_m.setPosition(p[0],p[1],p[2]);bulbs.setMatrixAt(i,_m);});scene.add(bulbs);
{const pm=new THREE.MeshBasicMaterial({map:tex(poolC),color:colHex(0x4a2a10),transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});
 const ins=new THREE.InstancedMesh(new THREE.PlaneGeometry(4.2,4.2),pm,pools.length);let k=0;
 for(const [x,z,f] of pools){_e.set(-Math.PI/2,0,0);_q.setFromEuler(_e);_m.compose(_p.set(x,FLOORY[f]+0.012,z),_q,_s.set(1,1,1));ins.setMatrixAt(k++,_m);}scene.add(ins);}

// ================= 가구·소품 =================
function plant(x,z,fy,s=1){cy(M.pot,0.22*s,0.42*s,x,fy+0.21*s,z);cy(M.woodD,0.2*s,0.02,x,fy+0.43*s,z);const r=mulberry32(Math.round(x*100+z*7+fy));for(let i=0;i<16;i++){const a=r()*6.28,tilt=0.35+r()*0.7,len=(0.45+r()*0.4)*s,h=0.45*s+r()*0.25*s;addG(i%3?M.leaf:M.leaf2,SPH,x+Math.cos(a)*Math.sin(tilt)*len*0.5,fy+h+Math.cos(tilt)*len*0.5,z+Math.sin(a)*Math.sin(tilt)*len*0.5,0,-a,-tilt,0.07*s,len,0.16*s);}sol(x-0.3*s,x+0.3*s,z-0.3*s,z+0.3*s,fy-0.1,fy+1.6);}
function poster(c,x,y,z,ry){plane(stdm({map:tex(c),roughness:0.6}),1.05,1.5,x,y,z,ry);bx(M.trim,0.03,1.6,1.15,x+(x>16?0.012:-0.012),y,z);}
const POST=[['엉망진창 삼촌','코미디'],['분노의 리모컨','액션'],['거울 속 연체료','공포'],['프로젝트 2187','SF'],['오래된 국밥','드라마'],['반짝반짝 원정대','애니메이션'],['파리의 바게트','로맨스'],['느린 달팽이','다큐멘터리']];
const posterC=POST.map(([t,gn],i)=>cnv(256,370,(g,w,h)=>{const gi=GENRES.findIndex(G=>G.name===gn),c=GENRES[gi].color.map(v=>Math.round(v*255));const gr=g.createLinearGradient(0,0,0,h);gr.addColorStop(0,'rgb('+c.map(v=>v*.55|0)+')');gr.addColorStop(1,'rgb('+c.map(v=>v*.12|0)+')');g.fillStyle=gr;g.fillRect(0,0,w,h);g.save();g.translate(64,40);drawCover(g,gi);g.globalCompositeOperation='multiply';g.fillStyle='rgb('+c+')';g.fillRect(0,0,128,180);g.restore();g.fillStyle='#fff';g.font='30px '+FONT;g.textAlign='center';g.fillText(t,w/2,268);g.font='17px '+FONT;g.fillStyle='#ffd9a0';g.fillText(i%4===0?'주연 김하준':i%4===2?'감독 김하준':'출연 송린 · 안희랑',w/2,300);g.font='13px '+FONT;g.fillStyle='rgba(255,255,255,.6)';g.fillText('지금 별빛 비디오에서 대여 중',w/2,336);}));
{bx(M.wood,1.0,1.0,5.6,2.6,0.5,5.8);bx(M.woodL,1.25,0.07,5.8,2.6,1.035,5.8);for(let z=3.4;z<8.6;z+=0.7)bx(M.woodD,0.03,0.8,0.05,3.11,0.5,z);sol(2.0,3.25,2.95,8.65,-1,1.2);
 bx(M.black,0.38,0.22,0.36,2.5,1.18,4.0);bx(M.black,0.06,0.2,0.3,2.72,1.34,4.0,0,0,-0.5);bx(M.cream,0.3,0.04,0.3,2.5,1.3,4.0);
 bx(M.cream,0.52,0.44,0.5,2.5,1.29,7.4);bx(M.black,0.4,0.06,0.3,2.5,1.04,7.4);
 sp(M.brass,0.12,0.08,0.12,2.6,1.1,5.2);bx(M.red,0.5,0.4,0.5,2.55,1.27,6.2);plant(2.45,9.05,0,0.8);
 bx(M.woodD,0.32,0.04,5.4,0.2,1.5,5.8);bx(M.woodD,0.32,0.04,5.4,0.2,2.0,5.8);
 for(let i=0;i<14;i++)bx([M.red,M.mustard,M.teal,M.cream,M.green][i%5],0.18,0.26,0.05,0.25,1.65,3.4+i*0.36);
 for(let i=0;i<12;i++)bx([M.teal,M.mustard,M.red,M.cream][i%4],0.18,0.26,0.05,0.25,2.15,3.6+i*0.4);}
const tvC=document.createElement('canvas');tvC.width=128;tvC.height=96;const tvT=tex(tvC);
plane(new THREE.MeshBasicMaterial({map:tvT,color:new THREE.Color(1.6,1.6,1.6)}),0.4,0.32,2.77,1.3,7.4,Math.PI/2);
neon('반납은 여기로','#ffd36a',3.14,0.75,4.6,Math.PI/2,1.4,0.27,1.8);
{bx(M.red,0.7,0.8,0.6,2.2,0.4,-7.2);const g=new THREE.Mesh(new THREE.BoxGeometry(0.64,0.6,0.54),new THREE.MeshStandardMaterial({color:colHex(0xfff0d0),transparent:true,opacity:0.25,roughness:0.1}));g.position.set(2.2,1.1,-7.2);scene.add(g);bx(M.red,0.74,0.14,0.64,2.2,1.47,-7.2);bx(M.mustard,0.5,0.06,0.4,2.2,0.84,-7.2);
 for(let i=0;i<60;i++)sp(M.cream,0.05,0.045,0.05,2.0+R()*0.4,0.88+R()*0.12,-7.4+R()*0.4);
 const l=new THREE.PointLight(colHex(0xffd080),0.6,3,2);l.position.set(2.2,1.2,-7.2);scene.add(l);
 neon('POPCORN','#ffe08a',2.58,1.47,-7.2,Math.PI/2,0.6,0.12,3);sol(1.8,2.6,-7.55,-6.85,-1,1.6);}
const screenC=document.createElement('canvas');screenC.width=320;screenC.height=180;const screenT=tex(screenC);
{plane(new THREE.MeshBasicMaterial({map:screenT,color:new THREE.Color(1.4,1.4,1.4)}),4.4,2.48,W-0.04,2.1,0,-Math.PI/2);bx(M.black,0.08,2.7,4.65,W-0.05,2.1,0);
 bx(M.mustard,1.0,0.42,3.2,27.3,0.21,0);bx(M.mustard,0.28,0.78,3.2,26.86,0.62,0);for(const s of [-1,1])bx(M.mustard,1.0,0.62,0.26,27.3,0.31,s*1.72);
 for(const z of [-1.05,0,1.05])bx(M.cream,0.82,0.14,0.98,27.38,0.48,z);
 sol(26.7,27.9,-1.9,1.9,-1,1.2);
 bx(M.woodL,0.9,0.05,1.4,29.0,0.42,0);for(const [dx,dz] of [[-.38,-.6],[.38,-.6],[-.38,.6],[.38,.6]])cy(M.woodD,0.025,0.4,29+dx,0.2,dz);sol(28.5,29.5,-0.75,0.75,-1,0.6);
 sp(M.red,0.3,0.14,0.3,29,0.5,0.2);for(let i=0;i<14;i++)sp(M.cream,0.05,0.045,0.05,28.9+R()*0.2,0.56,0.1+R()*0.2);
 cy(M.brass,0.02,1.6,26.7,0.8,2.6);addG(new THREE.MeshBasicMaterial({color:new THREE.Color(3,2,1.1),side:THREE.DoubleSide}),new THREE.CylinderGeometry(0.16,0.22,0.3,16,1,true).toNonIndexed(),26.7,1.65,2.6,0,0,0,1,1,1);
 const fl=new THREE.PointLight(colHex(0xffb060),0.9,6,2);fl.position.set(26.7,1.5,2.6);scene.add(fl);
 poster(posterC[0],W-0.03,2.0,-4.6,-Math.PI/2);poster(posterC[1],W-0.03,2.0,4.6,-Math.PI/2);poster(posterC[2],W-0.03,2.0,-8.5,-Math.PI/2);poster(posterC[3],W-0.03,2.0,8.5,-Math.PI/2);}
{const fy=H1;
 for(const [x,z,c] of [[29.5,-2,M.teal],[29.6,0.6,M.mustard],[29.2,2.9,M.red]]){sp(c,1.0,0.55,1.0,x,fy+0.25,z);sp(c,0.6,0.4,0.25,x+0.35,fy+0.5,z);sol(x-0.5,x+0.5,z-0.5,z+0.5,fy,fy+0.8);}
 cy(M.woodL,0.4,0.04,28,fy+0.45,0.4);cy(M.woodD,0.05,0.44,28,fy+0.22,0.4);sol(27.6,28.4,0,0.8,fy,fy+0.6);
 neon('▶ PLAY','#7ad8ff',W-0.06,fy+2.9,0,-Math.PI/2,2.2,0.43,2.4);
 poster(posterC[4],W-0.03,fy+2.0,-3.4,-Math.PI/2);poster(posterC[5],W-0.03,fy+2.0,3.4,-Math.PI/2);poster(posterC[6],W-0.03,fy+2.0,-7.5,-Math.PI/2);poster(posterC[7],W-0.03,fy+2.0,7.5,-Math.PI/2);
 bx(M.woodD,0.6,0.45,8,0.4,fy+0.225,0);for(const z of [-2.6,0,2.6])bx(M.cream,0.5,0.12,2.4,0.42,fy+0.5,z);sol(0,0.75,-4.1,4.1,fy,fy+0.6);
 for(const [x,z] of [[1,-10.6],[31,-10.6],[1,10.6],[31,10.6],[1,-5.4],[1,5.4]])plant(x,z,fy,1);}
for(const [x,z] of [[31,-10.6],[31,10.6],[1.2,-10.6],[1.2,10.6],[10.4,-4.2],[10.4,4.2]])plant(x,z,0,1);
const dustN=700,dustG=new THREE.BufferGeometry(),dustP=new Float32Array(dustN*3),dustS=[];
for(let i=0;i<dustN;i++){dustP[i*3]=R()*32;dustP[i*3+1]=R()*8;dustP[i*3+2]=R()*24-12;dustS.push(R()*6.28);}
dustG.setAttribute('position',new THREE.BufferAttribute(dustP,3));
const dust=new THREE.Points(dustG,new THREE.PointsMaterial({map:tex(dotC),color:new THREE.Color(1.4,1.0,0.6),size:0.045,transparent:true,opacity:0.5,depthWrite:false,blending:THREE.AdditiveBlending}));scene.add(dust);

// ================= 선반 =================
const units=[],unitsBy=GENRES.map(()=>[[],[]]);
const boardY=r=>0.12+r*0.4;
const backM=GCOL.map(c=>stdm({color:c.clone().multiplyScalar(0.16),roughness:0.7}));
function rugTex(gi){const c=GENRES[gi].color.map(v=>Math.round(v*255));return tex(cnv(512,320,(g,w,h)=>{g.fillStyle='rgb('+c.map(v=>v*.45|0)+')';g.fillRect(0,0,w,h);g.fillStyle='rgb('+c.map(v=>v*.75|0)+')';g.fillRect(26,26,w-52,h-52);g.strokeStyle='rgba(255,240,210,.55)';g.lineWidth=5;g.strokeRect(40,40,w-80,h-80);g.fillStyle='rgba(255,240,210,.35)';for(let x=60;x<w-50;x+=34){g.beginPath();g.arc(x,33,5,0,7);g.arc(x,h-33,5,0,7);g.fill();}g.save();g.translate(w/2,h/2);g.rotate(.785);g.strokeStyle='rgba(255,240,210,.4)';g.lineWidth=6;g.strokeRect(-48,-48,96,96);g.restore();for(let i=0;i<2500;i++){g.fillStyle='rgba(0,0,0,'+R()*0.06+')';g.fillRect(R()*w,R()*h,2,2);}for(let x=0;x<w;x+=8){g.fillStyle='rgba(240,220,190,.6)';g.fillRect(x,0,3,8);g.fillRect(x,h-8,3,8);}}));}
const rugT=GENRES.map((_,i)=>rugTex(i));
const ledN=32*6;const leds=new THREE.InstancedMesh(new THREE.BoxGeometry(1.92,0.012,0.02),new THREE.MeshBasicMaterial(),ledN);leds.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(ledN*3),3);scene.add(leds);
const LED_IDLE=[0.9,0.55,0.28];
function addUnit(f,g,cx,cz,ry){
 const fy=FLOORY[f],c=Math.cos(ry),s=Math.sin(ry);
 const T=(lx,ly,lz)=>[cx+lx*c+lz*s,fy+ly,cz-lx*s+lz*c];
 const B=(m,w,h,d,lx,ly,lz)=>{const p=T(lx,ly,lz);bx(m,w,h,d,p[0],p[1],p[2],ry);};
 B(backM[g],2.0,2.6,0.03,0,1.3,-0.2);
 B(M.wood,0.06,2.7,0.46,-1.0,1.35,0);B(M.wood,0.06,2.7,0.46,1.0,1.35,0);
 for(let r=0;r<=ROWS;r++)B(M.wood,2.0,0.035,0.44,0,boardY(r),0);
 B(M.woodD,2.14,0.12,0.52,0,2.73,0.02);B(M.woodD,2.06,0.1,0.47,0,0.05,0.01);B(M.woodL,2.14,0.03,0.53,0,2.8,0.02);
 const u={i:units.length,f,g,cx,cz,ry,fill:0,rows:0,led:units.length*6};
 for(let r=0;r<ROWS;r++){const p=T(0,boardY(r+1)-0.03,0.2);_m.makeRotationY(ry);_m.setPosition(p[0],p[1],p[2]);leds.setMatrixAt(u.led+r,_m);leds.instanceColor.setXYZ(u.led+r,...LED_IDLE);}
 units.push(u);unitsBy[g][f].push(u);
 const a=T(-1.05,0,-0.25),b=T(1.05,0,0.27);sol(Math.min(a[0],b[0]),Math.max(a[0],b[0]),Math.min(a[2],b[2]),Math.max(a[2],b[2]),fy-0.1,fy+2.85,'unit');
 return u;
}
function rug(g,x,z,f,w,d){const m=new THREE.Mesh(new THREE.PlaneGeometry(w,d),stdm({map:rugT[g],roughness:0.95}));m.rotation.x=-Math.PI/2;m.position.set(x,FLOORY[f]+0.006,z);scene.add(m);}
function signBoard(g,x,y,z,ry,w,h){const c=Math.cos(ry),s=Math.sin(ry);bx(M.woodD,w+0.25,h+0.2,0.06,x-s*0.03,y,z-c*0.03,ry);neon(GENRES[g].name,gcss(g),x+s*0.01,y,z+c*0.01,ry,w,h,2.4);}
[6.5,12.5,19.5,25.5].forEach((x,k)=>{for(const side of [0,1]){const g=side*4+k,z=side?-ZH+0.27:ZH-0.27,ry=side?0:Math.PI,dir=side?1:-1;addUnit(0,g,x,z,ry);rug(g,x,z+dir*1.45,0,3.0,2.1);signBoard(g,x,3.35,side?-ZH+0.06:ZH-0.06,ry,2.2,0.48);}});
for(let k=0;k<4;k++){const sx=1.36+k*7.66;for(const side of [0,1]){const g=side*4+k,z=side?-ZH+0.27:ZH-0.27,ry=side?0:Math.PI,dir=side?1:-1;for(let u=0;u<3;u++)addUnit(1,g,sx+1.05+u*2.1,z,ry);rug(g,sx+3.15,z+dir*1.5,1,6.6,2.2);signBoard(g,sx+3.15,H1+3.4,side?-ZH+0.06:ZH-0.06,ry,2.9,0.6);}}
leds.instanceMatrix.needsUpdate=true;leds.instanceColor.needsUpdate=true;
flush();
function slotPos(u,s){const row=Math.floor(s/PER_ROW),col=s%PER_ROW;const lx=-0.962+col*0.01625,ly=boardY(row)+0.0175+0.095,lz=0.07;const c=Math.cos(u.ry),sn=Math.sin(u.ry);return [u.cx+lx*c+lz*sn,FLOORY[u.f]+ly,u.cz-lx*sn+lz*c];}

// ================= DVD =================
const px=new Float32Array(N),py=new Float32Array(N),pz=new Float32Array(N),yaw=new Float32Array(N);
const genre=new Uint8Array(N),ofl=new Uint8Array(N),pfl=new Uint8Array(N),st=new Uint8Array(N),rare=new Uint8Array(N),cover=new Uint8Array(N);
const cellOf=new Int32Array(N),layer=new Int16Array(N),zpos=new Int32Array(N);
const hintC=new Float32Array(N*3),exactC=new Float32Array(N*3);
const GX0=-0.5,GZ0=-12.5,CS=0.25,GW=Math.ceil(33/CS),GH=Math.ceil(25/CS);
const cells=[new Array(GW*GH),new Array(GW*GH)];
const zl=[[],[]];
const cidx=(x,z)=>clamp(Math.floor((z-GZ0)/CS),0,GH-1)*GW+clamp(Math.floor((x-GX0)/CS),0,GW-1);
const atlasT=tex(atlasC);
const coverMat=new THREE.MeshLambertMaterial({map:atlasT});
coverMat.onBeforeCompile=sh=>{sh.vertexShader='attribute float aCover;\n'+sh.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\nvUv=vUv*vec2(.25,.25)+vec2(mod(aCover,4.)*.25,(3.-floor(aCover/4.))*.25);');};
const caseMat=new THREE.MeshLambertMaterial({color:colHex(0x262626)});
const spineMat=new THREE.MeshLambertMaterial({map:tex(spineC)});
const baseDvd=new THREE.BoxGeometry(0.135,0.014,0.19);
const dvdMats=[caseMat,caseMat,coverMat,caseMat,caseMat,caseMat];
function dvdMesh(count){const g=baseDvd.clone();g.setAttribute('aCover',new THREE.InstancedBufferAttribute(new Float32Array(count),1));const m=new THREE.InstancedMesh(g,dvdMats,count);m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);m.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(count*3),3);m.instanceColor.setUsage(THREE.DynamicDrawUsage);m.frustumCulled=false;return m;}
const floorMesh=dvdMesh(N);scene.add(floorMesh);
const FM=floorMesh.instanceMatrix.array,FC=floorMesh.instanceColor.array,FA=floorMesh.geometry.attributes.aCover;
const shelfMesh=new THREE.InstancedMesh(new THREE.BoxGeometry(0.014,0.19,0.135),[caseMat,caseMat,caseMat,caseMat,spineMat,caseMat],N);
shelfMesh.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(N*3),3);shelfMesh.frustumCulled=false;shelfMesh.count=0;scene.add(shelfMesh);
const SM=shelfMesh.instanceMatrix.array,SC=shelfMesh.instanceColor.array;
const FLY_MAX=1500;const flyMesh=dvdMesh(FLY_MAX);flyMesh.count=0;scene.add(flyMesh);
function writeMat(a,i,x,y,z,ry,s){const c=Math.cos(ry)*s,sn=Math.sin(ry)*s,o=i*16;a[o]=c;a[o+1]=0;a[o+2]=-sn;a[o+3]=0;a[o+4]=0;a[o+5]=s;a[o+6]=0;a[o+7]=0;a[o+8]=sn;a[o+9]=0;a[o+10]=c;a[o+11]=0;a[o+12]=x;a[o+13]=y;a[o+14]=z;a[o+15]=1;}
let floorDirty=true,colDirty=true,shelfDirty=true;
const GOLD=[2.4,1.7,0.45];
function shownColor(id,out,o,noDim){
 if(rare[id]){out[o]=GOLD[0];out[o+1]=GOLD[1];out[o+2]=GOLD[2];return;}
 const src=S.scan?exactC:hintC;let k=1;if(!noDim&&S.scan&&S.filter>=0&&genre[id]!==S.filter)k=0.16;
 out[o]=src[id*3]*k;out[o+1]=src[id*3+1]*k;out[o+2]=src[id*3+2]*k;
}
function refreshColors(){for(let i=0;i<N;i++)if(st[i]===0)shownColor(i,FC,i*3);colDirty=true;}
const tmpC=new THREE.Color();
function floorAdd(id,x,z,ry,f){
 const ci=cidx(x,z);const a=cells[f][ci]||(cells[f][ci]=[]);layer[id]=a.length;a.push(id);cellOf[id]=ci;pfl[id]=f;
 px[id]=x;pz[id]=z;yaw[id]=ry;py[id]=FLOORY[f]+0.0075+layer[id]*0.0145;st[id]=0;
 zpos[id]=zl[f].length;zl[f].push(id);
 writeMat(FM,id,x,py[id],z,ry,1);shownColor(id,FC,id*3);FA.array[id]=cover[id];FA.needsUpdate=true;floorDirty=colDirty=true;
}
function floorRemove(id){
 const f=pfl[id],a=cells[f][cellOf[id]],k=a.indexOf(id);a.splice(k,1);const L=layer[id];
 for(const o of a)if(layer[o]>L){layer[o]--;py[o]=FLOORY[f]+0.0075+layer[o]*0.0145;writeMat(FM,o,px[o],py[o],pz[o],yaw[o],1);}
 const Z=zl[f],p=zpos[id],last=Z[Z.length-1];Z[p]=last;zpos[last]=p;Z.pop();
 writeMat(FM,id,0,-50,0,0,0);st[id]=1;floorDirty=true;
}
function okSpot(f,x,z){
 if(x<0.9||x>31.1||z<-11.05||z>11.05)return false;
 if(f===0){if(x<3.6&&z>2.4&&z<9.4)return false;if(x<2.4&&z>-2&&z<2)return false;if(x<3.2&&z<-6.2&&z>-8.2)return false;if(x>26.2&&z>-2.4&&z<3.4)return false;if(x>11&&x<20.6&&z>-1.7&&z<1.7)return false;if(x>10.6&&x<11.6&&Math.abs(z)<1.6)return false;}
 else{if(x>ATR.x0-0.4&&x<ATR.x1+0.4&&z>ATR.z0-0.4&&z<ATR.z1+0.4)return false;if(x>27.2&&z>-3&&z<3.8)return false;if(x<1.1&&Math.abs(z)<4.3)return false;}
 return true;
}
(function gen(){
 let id=0;
 FL.forEach((F,f)=>{
  const start=id,gs=[];for(let i=0;i<F.n;i++)gs.push(i%8);
  for(let i=gs.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[gs[i],gs[j]]=[gs[j],gs[i]];}
  const nc=Math.round(F.n/160),C=[];while(C.length<nc){const x=1+rng()*30,z=-11+rng()*22;if(okSpot(f,x,z))C.push([x,z,0.5+rng()*1.4]);}
  for(let i=0;i<F.n;i++,id++){
   const g=gs[i];genre[id]=g;ofl[id]=f;
   const decoy=rng()<0.12;cover[id]=decoy?8+Math.floor(rng()*3):g;
   const gc=GENRES[g].color;tmpC.setRGB(gc[0],gc[1],gc[2]);const hsl={};tmpC.getHSL(hsl);
   if(decoy)tmpC.setHSL(rng(),0.18+rng()*0.15,0.45+rng()*0.2);else tmpC.setHSL((hsl.h+(rng()-0.5)*0.09+1)%1,hsl.s*(0.55+rng()*0.3),clamp(hsl.l*(0.8+rng()*0.3),0.3,0.75));
   tmpC.convertSRGBToLinear();hintC[id*3]=tmpC.r;hintC[id*3+1]=tmpC.g;hintC[id*3+2]=tmpC.b;
   const v=0.85+rng()*0.25;exactC[id*3]=GCOL[g].r*v;exactC[id*3+1]=GCOL[g].g*v;exactC[id*3+2]=GCOL[g].b*v;
   let x,z,tries=0;
   while(true){tries++;if(rng()<0.66){const c=C[Math.floor(rng()*nc)];const a=rng()*6.283,r=c[2]*Math.sqrt(-2*Math.log(rng()+1e-9))*0.7;x=c[0]+Math.cos(a)*r;z=c[1]+Math.sin(a)*r;}else{x=1+rng()*30;z=-11+rng()*22;}
    if(!okSpot(f,x,z)){if(tries>200){x=5;z=-1;break;}continue;}const cc=cells[f][cidx(x,z)];if(!cc||cc.length<20||tries>30)break;}
   floorAdd(id,x,z,rng()*6.283,f);
  }
  let r=0;while(r<F.rare){const k=start+Math.floor(rng()*F.n);if(!rare[k]){rare[k]=1;cover[k]=11;FA.array[k]=11;shownColor(k,FC,k*3);r++;}}
 });
})();

// ================= DVD 정보 =================
const infoCache=new Map();
function info(id){
 if(infoCache.has(id))return infoCache.get(id);
 const r=mulberry32((id+1)*2654435761^SEED),g=genre[id],T=TXT[g];
 let title=pick(r,T.A)+' '+pick(r,T.B);const sx=r();if(sx<0.07)title+=' 2';else if(sx<0.1)title+=': 리턴즈';else if(sx<0.13)title+=' 리마스터';
 const v={a:pick(r,ANIMALS),k:2+Math.floor(r()*300),h:3+Math.floor(r()*56)};
 const r1=r();const c1=r1<0.06?BIGSTAR:r1<0.15?STARS[Math.floor(r()*3)]:pick(r,EXTRAS);
 let c2=r()<0.04?pick(r,STARS):pick(r,EXTRAS);if(c2===c1)c2=pick(r,EXTRAS.filter(n=>n!==c1));
 const dir=r()<0.05?BIGSTAR:pick(r,DIRECTORS);
 const star=c1===BIGSTAR||c2===BIGSTAR||dir===BIGSTAR;
 const l1=fillT(pick(r,T.s1),v);let l2=fillT(pick(r,T.s2),v);if(star&&r()<0.55)l2=fillT(pick(r,STAR_LINES),v);
 const rt=RUNTIME[g];
 const o={title,year:1979+Math.floor(r()*46),run:rt[0]+Math.floor(r()*(rt[1]-rt[0])),rating:pick(r,RATING[g]),dir,cast:[c1,c2],l1,l2,castLabel:g===5?'목소리':g===6?'내레이션':'주연'};
 infoCache.set(id,o);if(infoCache.size>600)infoCache.delete(infoCache.keys().next().value);return o;
}
function coverCanvas(id){
 const c=document.createElement('canvas');c.width=CW;c.height=CH;const g=c.getContext('2d');const k=cover[id];
 g.drawImage(atlasC,(k%4)*CW,Math.floor(k/4)*CH,CW,CH,0,0,CW,CH);
 let col;if(rare[id])col='rgb(255,205,90)';else{const src=S.scan?exactC:hintC;tmpC.setRGB(src[id*3],src[id*3+1],src[id*3+2]).convertLinearToSRGB();col='rgb('+[tmpC.r,tmpC.g,tmpC.b].map(v=>Math.round(clamp(v,0,1)*255))+')';}
 g.globalCompositeOperation='multiply';g.fillStyle=col;g.fillRect(0,0,CW,CH);g.globalCompositeOperation='source-over';return c;
}

// ================= 손 (바구니) =================
const carried=[];let sel=0;
const hand=new THREE.Group();hand.position.set(0.36,-0.36,-0.75);hand.rotation.set(0.5,-0.35,0.05);hand.scale.setScalar(0.5);camera.add(hand);
{const add=(w,h,d,x,y,z)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),M.wicker);m.position.set(x,y,z);hand.add(m);};add(0.34,0.015,0.25,0,0,0);add(0.34,0.12,0.015,0,0.06,0.125);add(0.34,0.12,0.015,0,0.06,-0.125);add(0.015,0.12,0.25,0.17,0.06,0);add(0.015,0.12,0.25,-0.17,0.06,0);
 const h=new THREE.Mesh(new THREE.TorusGeometry(0.13,0.012,6,20,Math.PI),M.woodD);h.position.set(0,0.12,0);hand.add(h);}
const handMesh=dvdMesh(48);hand.add(handMesh);handMesh.count=0;
let cardId=-2,cardMode='';
function refreshHand(){
 const n=Math.min(48,carried.length);handMesh.count=n;const a=handMesh.instanceMatrix.array,c=handMesh.instanceColor.array,A=handMesh.geometry.attributes.aCover.array;
 if(sel>=carried.length)sel=Math.max(0,carried.length-1);
 for(let i=0;i<n;i++){const idx=carried.length-n+i,id=carried[idx],isSel=idx===sel,col=i%2,row=i>>1;
  writeMat(a,i,-0.075+col*0.15+Math.sin(id)*0.008,0.02+row*0.0145+(isSel?0.06:0),Math.cos(id)*0.01+(isSel?-0.03:0),Math.sin(id*7)*0.15,1);
  shownColor(id,c,i*3,true);if(isSel){c[i*3]*=1.6;c[i*3+1]*=1.6;c[i*3+2]*=1.6;}A[i]=cover[id];}
 handMesh.instanceMatrix.needsUpdate=true;handMesh.instanceColor.needsUpdate=true;handMesh.geometry.attributes.aCover.needsUpdate=true;cardId=-2;
}
const hw=new THREE.Vector3();
function handPos(){hand.getWorldPosition(hw);return [hw.x,hw.y+0.05,hw.z];}
let recoil=0;

// ================= 비행 =================
const flights=[],throws=[];const dummy=new THREE.Object3D();
function fly(id,a,b,dur,arc,done){if(flights.length>=FLY_MAX-200){done&&done();return;}const col=[0,0,0];shownColor(id,col,0,true);flights.push({id,a,b,t:0,dur,arc,col,done,spin:(Math.random()-0.5)*12});}
function drawFlying(dt){
 const M2=flyMesh.instanceMatrix.array,C=flyMesh.instanceColor.array,A=flyMesh.geometry.attributes.aCover.array;let k=0;
 for(let i=0;i<flights.length;i++){const f=flights[i];f.t+=dt/f.dur;
  if(f.t>=1){f.done&&f.done();flights[i]=flights[flights.length-1];flights.pop();i--;continue;}
  const t=f.t,e=t*t*(3-2*t);dummy.position.set(f.a[0]+(f.b[0]-f.a[0])*e,f.a[1]+(f.b[1]-f.a[1])*e+Math.sin(Math.PI*t)*f.arc,f.a[2]+(f.b[2]-f.a[2])*e);
  dummy.rotation.set(t*f.spin,t*f.spin*0.6,0);dummy.updateMatrix();dummy.matrix.toArray(M2,k*16);C[k*3]=f.col[0];C[k*3+1]=f.col[1];C[k*3+2]=f.col[2];A[k]=cover[f.id];k++;}
 for(const th of throws){if(k>=FLY_MAX)break;dummy.position.set(th.p[0],th.p[1],th.p[2]);dummy.rotation.set(th.t*9,th.ry+th.t*4,0);dummy.updateMatrix();dummy.matrix.toArray(M2,k*16);shownColor(th.id,C,k*3,true);A[k]=cover[th.id];k++;}
 flyMesh.count=k;flyMesh.instanceMatrix.needsUpdate=true;flyMesh.instanceColor.needsUpdate=true;flyMesh.geometry.attributes.aCover.needsUpdate=true;
}

// ================= 파티클 =================
const PN=700,pG=new THREE.BufferGeometry(),pP=new Float32Array(PN*3),pCl=new Float32Array(PN*3),pV=new Float32Array(PN*3),pL=new Float32Array(PN);
pG.setAttribute('position',new THREE.BufferAttribute(pP,3));pG.setAttribute('color',new THREE.BufferAttribute(pCl,3));
const parts=new THREE.Points(pG,new THREE.PointsMaterial({map:tex(dotC),size:0.09,vertexColors:true,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));parts.frustumCulled=false;scene.add(parts);
let pI=0;for(let i=0;i<PN;i++)pP[i*3+1]=-99;
function burst(x,y,z,col,n,spd){for(let k=0;k<n;k++){const i=pI;pI=(pI+1)%PN;pP[i*3]=x;pP[i*3+1]=y;pP[i*3+2]=z;const a=Math.random()*6.283,u=Math.random()*2-1,s=(spd||1.2)*(0.4+Math.random()),q=Math.sqrt(1-u*u);pV[i*3]=Math.cos(a)*q*s;pV[i*3+1]=Math.abs(u)*s+0.6;pV[i*3+2]=Math.sin(a)*q*s;pL[i]=0.6+Math.random()*0.5;pCl[i*3]=col[0]*2;pCl[i*3+1]=col[1]*2;pCl[i*3+2]=col[2]*2;}}
function updParts(dt){for(let i=0;i<PN;i++){if(pL[i]<=0)continue;pL[i]-=dt;if(pL[i]<=0){pP[i*3+1]=-99;continue;}pV[i*3+1]-=2.2*dt;pP[i*3]+=pV[i*3]*dt;pP[i*3+1]+=pV[i*3+1]*dt;pP[i*3+2]+=pV[i*3+2]*dt;pCl[i*3]*=0.985;pCl[i*3+1]*=0.985;pCl[i*3+2]*=0.985;}pG.attributes.position.needsUpdate=true;pG.attributes.color.needsUpdate=true;}
const beamN=20;const beams=new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05,0.12,3.2,8,1,true),new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide}),beamN);
beams.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(beamN*3),3);beams.count=0;beams.frustumCulled=false;scene.add(beams);
let beamT=0,radarCD=0;
const ringM=new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:0.7,depthWrite:false,blending:THREE.AdditiveBlending});
const ring=new THREE.Mesh(new THREE.RingGeometry(0.93,1,56),ringM);ring.rotation.x=-Math.PI/2;ring.visible=false;scene.add(ring);

// ================= 소리 =================
const AU={ctx:null};
function audioInit(){
 if(AU.ctx){if(AU.ctx.state==='suspended')AU.ctx.resume();return;}
 try{AU.ctx=new (window.AudioContext||window.webkitAudioContext)();}catch(e){return;}
 const c=AU.ctx;AU.master=c.createGain();const comp=c.createDynamicsCompressor();AU.master.connect(comp).connect(c.destination);
 AU.mus=c.createGain();AU.sfx=c.createGain();AU.amb=c.createGain();
 const lp=c.createBiquadFilter();lp.type='lowpass';lp.frequency.value=5200;AU.mus.connect(lp).connect(AU.master);AU.sfx.connect(AU.master);AU.amb.connect(AU.master);
 const ir=c.createBuffer(2,c.sampleRate*2.6,c.sampleRate);for(let ch=0;ch<2;ch++){const d=ir.getChannelData(ch);for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/d.length,2.6);}
 AU.rev=c.createConvolver();AU.rev.buffer=ir;AU.rev.connect(AU.master);const rs=c.createGain();rs.gain.value=0.32;AU.mus.connect(rs).connect(AU.rev);const rs2=c.createGain();rs2.gain.value=0.15;AU.sfx.connect(rs2).connect(AU.rev);
 AU.layers=[0,1,2,3,4].map(()=>{const g=c.createGain();g.gain.value=0;g.connect(AU.mus);return g;});
 const nb=c.createBuffer(1,c.sampleRate*4,c.sampleRate),nd=nb.getChannelData(0);let last=0;for(let i=0;i<nd.length;i++){const w=Math.random()*2-1;last=(last+0.02*w)/1.02;nd[i]=last*3.5;}
 const rain=c.createBufferSource();rain.buffer=nb;rain.loop=true;const rf=c.createBiquadFilter();rf.type='lowpass';rf.frequency.value=1200;const rg=c.createGain();rg.gain.value=0.5;rain.connect(rf).connect(rg).connect(AU.amb);rain.start();
 const cb=c.createBuffer(1,c.sampleRate*3,c.sampleRate),cd=cb.getChannelData(0);for(let i=0;i<cd.length;i++)cd[i]=(Math.random()<0.0006?(Math.random()*2-1)*0.6:0)+(Math.random()*2-1)*0.006;
 const cr=c.createBufferSource();cr.buffer=cb;cr.loop=true;const cg=c.createGain();cg.gain.value=0.5;cr.connect(cg).connect(AU.mus);cr.start();
 const wb=c.createBuffer(1,c.sampleRate,c.sampleRate),wd=wb.getChannelData(0);for(let i=0;i<wd.length;i++)wd[i]=Math.random()*2-1;AU.white=wb;
 applyVol();AU.next=c.currentTime+0.1;AU.step=0;setInterval(schedule,25);updateLayers();
}
let musicOn=true;
function applyVol(){if(!AU.ctx)return;const t=AU.ctx.currentTime;AU.mus.gain.setTargetAtTime(musicOn?opt.mus*0.55:0,t,0.3);AU.sfx.gain.setTargetAtTime(opt.sfx*0.8,t,0.05);AU.amb.gain.setTargetAtTime(0.05+opt.mus*0.06,t,0.3);}
const mtof=m=>440*Math.pow(2,(m-69)/12);
const CHORDS=[{b:41,n:[57,60,64,67]},{b:40,n:[55,59,62,66]},{b:38,n:[53,57,60,64]},{b:36,n:[52,55,59,62]}];
const MEL=[72,74,76,79,81,84,86];
const BPM=74,S16=60/BPM/4;
const layerOn=[1,0,0,0,0],LAYER_AT=[0,0.03,0.12,0.35,0.7],LAYER_NAME=['','베이스','드럼','멜로디','종소리'];
function voice(t,f,dur,vel,dest,type){const c=AU.ctx,o=c.createOscillator(),o2=c.createOscillator(),g=c.createGain(),g2=c.createGain();o.type=type||'sine';o.frequency.value=f;o2.type='sine';o2.frequency.value=f*2.001;g2.gain.setValueAtTime(vel*0.35,t);g2.gain.exponentialRampToValueAtTime(0.0001,t+0.4);g.gain.setValueAtTime(0.0001,t);g.gain.linearRampToValueAtTime(vel,t+0.012);g.gain.exponentialRampToValueAtTime(vel*0.35,t+0.5);g.gain.exponentialRampToValueAtTime(0.0001,t+dur);o.connect(g);o2.connect(g2);g2.connect(g);g.connect(dest);o.start(t);o2.start(t);o.stop(t+dur+0.05);o2.stop(t+0.5);}
function noiseHit(t,dur,vel,ftype,freq,dest,q){const c=AU.ctx,s=c.createBufferSource();s.buffer=AU.white;const f=c.createBiquadFilter();f.type=ftype;f.frequency.value=freq;if(q)f.Q.value=q;const g=c.createGain();g.gain.setValueAtTime(vel,t);g.gain.exponentialRampToValueAtTime(0.0001,t+dur);s.connect(f).connect(g).connect(dest);s.start(t,Math.random()*0.5);s.stop(t+dur+0.02);}
function kick(t,dest){const c=AU.ctx,o=c.createOscillator(),g=c.createGain();o.frequency.setValueAtTime(120,t);o.frequency.exponentialRampToValueAtTime(42,t+0.14);g.gain.setValueAtTime(0.9,t);g.gain.exponentialRampToValueAtTime(0.0001,t+0.4);o.connect(g).connect(dest);o.start(t);o.stop(t+0.45);}
function schedule(){
 const c=AU.ctx;if(!c||c.state!=='running')return;
 if(AU.next<c.currentTime)AU.next=c.currentTime+0.05;
 while(AU.next<c.currentTime+0.15){
  const t=AU.next,s=AU.step%16,bar=Math.floor(AU.step/16),ch=CHORDS[bar%4],L=AU.layers;
  const tt=t+((s%2===1)?S16*0.22:0);
  if(s===0)ch.n.forEach((m,i)=>voice(t+i*0.012,mtof(m),2.6,0.075,L[0]));
  if(s===10&&bar%2===1)ch.n.slice(1).forEach(m=>voice(tt,mtof(m),1.2,0.045,L[0]));
  if(layerOn[1]&&(s===0||s===6||s===8||s===14)){const m=s===14?ch.b+7:ch.b;const o=c.createOscillator(),g=c.createGain(),f=c.createBiquadFilter();o.type='triangle';o.frequency.value=mtof(m);f.type='lowpass';f.frequency.value=500;g.gain.setValueAtTime(0.0001,tt);g.gain.linearRampToValueAtTime(0.32,tt+0.02);g.gain.exponentialRampToValueAtTime(0.0001,tt+(s===0?0.9:0.4));o.connect(f).connect(g).connect(L[1]);o.start(tt);o.stop(tt+1);}
  if(layerOn[2]){if(s===0||s===7||s===10)kick(tt,L[2]);if(s===4||s===12)noiseHit(tt,0.18,0.25,'bandpass',1900,L[2],0.8);if(s%2===0)noiseHit(tt,0.045,s%4===2?0.12:0.06,'highpass',7000,L[2]);}
  if(layerOn[3]){const mr=mulberry32(bar*97+s);if(mr()<([0,3,6,8,11,14].includes(s)?0.55:0.08))voice(tt,mtof(pick(mr,MEL)),1.4,0.05,L[3],'triangle');}
  if(layerOn[4]&&s%2===0&&bar%2===0)voice(tt,mtof(ch.n[(s/2)%4]+24),2.2,0.022,L[4],'sine');
  AU.next+=S16;AU.step++;
 }
}
function updateLayers(){
 const p=S.shelved/N;let n=0;
 for(let i=0;i<5;i++){const on=p>=LAYER_AT[i]?1:0;n+=on;if(on!==layerOn[i]){if(i>0&&on&&started)toast('♪ 가게 음악에 '+LAYER_NAME[i]+' 소리가 더해집니다','good');layerOn[i]=on;}if(AU.ctx)AU.layers[i].gain.setTargetAtTime(on?[1,0.8,0.55,0.8,1][i]:0,AU.ctx.currentTime,1.5);}
 $('music').textContent=musicOn?'♪ 음악 '+n+'/5단계 (M)':'♪ 음악 꺼짐 (M)';
}
function blip(f,dur,type,vol,f2,delay){const c=AU.ctx;if(!c)return;const t=c.currentTime+(delay||0),o=c.createOscillator(),g=c.createGain();o.type=type;o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+dur);g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(0.0001,t+dur);o.connect(g).connect(AU.sfx);o.start(t);o.stop(t+dur+0.02);}
const sfx={
 pick:()=>blip(700,0.06,'triangle',0.12,1100),
 whoosh:()=>{if(AU.ctx)noiseHit(AU.ctx.currentTime,0.18,0.25,'bandpass',900+Math.random()*600,AU.sfx,1.2);},
 tock:()=>{blip(1500,0.05,'sine',0.18,900);if(AU.ctx)noiseHit(AU.ctx.currentTime,0.03,0.2,'highpass',3000,AU.sfx);},
 good:()=>{const m=[76,79,83][Math.floor(Math.random()*3)];blip(mtof(m),0.25,'triangle',0.1);blip(mtof(m+5),0.3,'sine',0.07,null,0.06);},
 bad:()=>blip(200,0.22,'square',0.08,95),
 row:()=>[72,76,79,84,88].forEach((m,i)=>blip(mtof(m),0.4,'triangle',0.08,null,i*0.07)),
 fanfare:()=>[60,64,67,72,76,79,84].forEach((m,i)=>blip(mtof(m),0.6,'triangle',0.09,null,i*0.09)),
 buy:()=>[79,83,86,91].forEach((m,i)=>blip(mtof(m),0.3,'sine',0.1,null,i*0.06)),
 full:()=>blip(240,0.12,'square',0.05)};

// ================= 입력 =================
const keys={};
let yawA=-Math.PI/2,pitch=-0.3;
const P={x:5.5,y:0,z:-1,vx:0,vz:0,vy:0,bob:0};
let freeLook=false,everLocked=false,drag=false,dragD=0,rmb=false,throwT=0;
addEventListener('keydown',e=>{
 keys[e.code]=true;if(!started)return;
 if(e.code==='KeyB'||e.code==='Tab'){e.preventDefault();toggleShop();return;}
 if(S.done||shopOpen)return;
 if(e.code==='KeyE')interact();
 if(e.code==='KeyQ')dropAll();
 if(e.code==='KeyR')cycleSel(1);
 if(e.code==='KeyF')radar();
 if(e.code==='KeyH')$('keys').classList.toggle('hide');
 if(e.code==='KeyM'){musicOn=!musicOn;applyVol();updateLayers();}
 const d=e.code.match(/^Digit(\d)$/);if(d){const v=+d[1];if(v<=8)setFilter(v===0?-1:v-1);}
});
addEventListener('keyup',e=>{keys[e.code]=false;});
addEventListener('blur',()=>{for(const k in keys)keys[k]=false;rmb=false;});
function enableFree(){if(freeLook||everLocked||!started)return;freeLook=true;paused=false;$('pause').classList.add('hide');toast('마우스 잠금이 막힌 화면입니다. 왼쪽 드래그로 시점 이동, 짧게 클릭해 집기, 우클릭으로 던지기.','warn');}
function lock(){if(freeLook){paused=false;$('pause').classList.add('hide');return;}if(!canvas.requestPointerLock){enableFree();return;}try{const p=canvas.requestPointerLock();if(p&&p.catch)p.catch(()=>enableFree());}catch(e){enableFree();}}
document.addEventListener('pointerlockerror',enableFree);
document.addEventListener('pointerlockchange',()=>{const L=document.pointerLockElement===canvas;if(L){everLocked=true;paused=false;$('pause').classList.add('hide');}else if(started&&!shopOpen&&!S.done&&!freeLook){paused=true;rmb=false;$('pause').classList.remove('hide');}});
canvas.addEventListener('contextmenu',e=>e.preventDefault());
canvas.addEventListener('mousedown',e=>{
 if(!started||S.done)return;audioInit();
 if(e.button===2){if(freeLook||document.pointerLockElement===canvas){rmb=true;throwT=0;}return;}
 if(freeLook){drag=true;dragD=0;return;}
 if(document.pointerLockElement!==canvas){if(!shopOpen)lock();return;}
 if(e.button===0)interact();
});
addEventListener('mouseup',e=>{if(e.button===2)rmb=false;if(freeLook&&drag&&e.button===0){drag=false;if(dragD<6&&e.target===canvas)interact();}});
addEventListener('mousemove',e=>{
 const k=0.0022*opt.sens;
 if(document.pointerLockElement===canvas){yawA-=e.movementX*k;pitch-=e.movementY*k;}
 else if(freeLook&&drag){dragD+=Math.abs(e.movementX)+Math.abs(e.movementY);yawA-=e.movementX*k*1.8;pitch-=e.movementY*k*1.8;}
 pitch=clamp(pitch,-1.5,1.4);
});
addEventListener('wheel',e=>{if(!started||shopOpen||(paused&&!freeLook))return;if(carried.length>1)cycleSel(e.deltaY>0?1:-1);else if(S.scan){let f=S.filter+(e.deltaY>0?1:-1);if(f<-1)f=7;if(f>7)f=-1;setFilter(f);}},{passive:true});
function cycleSel(d){if(carried.length<2)return;sel=(sel+d+carried.length)%carried.length;refreshHand();sfx.pick();}
function setFilter(f){if(!S.scan){if(f!==-1)toast('장르 필터는 「장르 스캐너」를 산 뒤에 쓸 수 있습니다.','warn');return;}S.filter=f;refreshColors();renderFilters();}

// ================= 이동·충돌 =================
const pFloor=()=>P.y>2.6?1:0;
function groundAt(x,z,y){let g=0;if(in2F(x,z)&&y+0.6>=H1)g=H1;if(inStair(x,z)){const h=stairH(x);if(h<=y+0.6&&h>g)g=h;}return g;}
function blocked(x,z,y){
 if(inStair(x,z)&&stairH(x)>y+0.6)return true;
 for(const s of solids){if(y+1.7<s.y0||y>s.y1)continue;if(x>s.x0-0.28&&x<s.x1+0.28&&z>s.z0-0.28&&z<s.z1+0.28)return true;}
 return false;
}
let lastFloor=0;
function move(dt){
 const sp=UP.spd.lv[S.lv.spd];let f=0,s=0;
 if(keys.KeyW||keys.ArrowUp)f++;if(keys.KeyS||keys.ArrowDown)f--;if(keys.KeyD||keys.ArrowRight)s++;if(keys.KeyA||keys.ArrowLeft)s--;
 const fx=-Math.sin(yawA),fz=-Math.cos(yawA),rx=Math.cos(yawA),rz=-Math.sin(yawA);
 let vx=fx*f+rx*s,vz=fz*f+rz*s;const l=Math.hypot(vx,vz);if(l>0){vx/=l;vz/=l;}
 const k=1-Math.exp(-dt*11);P.vx+=(vx*sp-P.vx)*k;P.vz+=(vz*sp-P.vz)*k;
 const nx=P.x+P.vx*dt;if(!blocked(nx,P.z,P.y))P.x=nx;else P.vx=0;
 const nz=P.z+P.vz*dt;if(!blocked(P.x,nz,P.y))P.z=nz;else P.vz=0;
 const g=groundAt(P.x,P.z,P.y);
 if(g>P.y)P.y+=(g-P.y)*Math.min(1,dt*18);else if(g<P.y-0.02){P.vy-=22*dt;P.y=Math.max(g,P.y+P.vy*dt);if(P.y===g)P.vy=0;}else{P.y=g;P.vy=0;}
 const v=Math.hypot(P.vx,P.vz);P.bob+=v*dt*2.2;
 camera.position.set(P.x,P.y+1.6+Math.sin(P.bob*3.1)*0.028*Math.min(1,v/3),P.z);camera.rotation.set(pitch,yawA,Math.sin(P.bob*1.55)*0.006*Math.min(1,v/3));
 const fl=pFloor();if(fl!==lastFloor){lastFloor=fl;toast(FL[fl].name+' — 남은 DVD '+fmt(zl[fl].length)+'장');}
}

// ================= 조준 =================
const camDir=new THREE.Vector3();
let hoverId=-1,hoverUnit=null,hoverUnitD=0,hoverRope=false,aimPt=null;
const stamp=new Int32Array(GW*GH*2);let stampN=1;
function hitBox(o,d,h,c){let t0=-1e9,t1=1e9;for(let k=0;k<3;k++){const oo=o[k]-(c?c[k]:0);if(Math.abs(d[k])<1e-9){if(Math.abs(oo)>h[k])return -1;continue;}let a=(-h[k]-oo)/d[k],b=(h[k]-oo)/d[k];if(a>b){const q=a;a=b;b=q;}if(a>t0)t0=a;if(b<t1)t1=b;if(t0>t1)return -1;}return t1<0?-1:Math.max(t0,0);}
function hitDvd(id,ox,oy,oz,dx,dy,dz){const c=Math.cos(yaw[id]),s=Math.sin(yaw[id]),rx=ox-px[id],rz=oz-pz[id];return hitBox([rx*c-rz*s,oy-py[id],rx*s+rz*c],[dx*c-dz*s,dy,dx*s+dz*c],[0.078,0.013,0.105]);}
function toLocal(u,x,y,z){const c=Math.cos(u.ry),s=Math.sin(u.ry),dx=x-u.cx,dz=z-u.cz;return [dx*c-dz*s,y-FLOORY[u.f],dx*s+dz*c];}
function aim(){
 camera.getWorldDirection(camDir);const ox=camera.position.x,oy=camera.position.y,oz=camera.position.z,dx=camDir.x,dy=camDir.y,dz=camDir.z;
 const MAXT=4.8;let best=-1,bt=1e9;stampN++;
 for(let s=0;s<=MAXT;s+=0.1){if(s>bt+0.3)break;const y=oy+dy*s;let f;if(y>=H1-0.05&&y<H1+0.8)f=1;else if(y>=-0.05&&y<0.8)f=0;else continue;const x=ox+dx*s,z=oz+dz*s;
  const ci=Math.floor((x-GX0)/CS),cj=Math.floor((z-GZ0)/CS);
  for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){const i=ci+a,j=cj+b;if(i<0||j<0||i>=GW||j>=GH)continue;const c=j*GW+i,si=c+f*GW*GH;if(stamp[si]===stampN)continue;stamp[si]=stampN;const L=cells[f][c];if(!L)continue;for(const id of L){const t=hitDvd(id,ox,oy,oz,dx,dy,dz);if(t>=0&&t<bt){bt=t;best=id;}}}}
 hoverUnit=null;hoverRope=false;let ut=1e9;
 for(const u of units){const c=Math.cos(u.ry),s=Math.sin(u.ry),rx=ox-u.cx,rz=oz-u.cz;const t=hitBox([rx*c-rz*s,oy-FLOORY[u.f],rx*s+rz*c],[dx*c-dz*s,dy,dx*s+dz*c],[1.03,1.4,0.26],[0,1.4,0]);if(t>=0&&t<ut&&t<14){ut=t;hoverUnit=u;}}
 if(!S.f2){const t=hitBox([ox,oy,oz],[dx,dy,dz],[0.25,0.6,1.3],[11.2,0.6,0]);if(t>=0&&t<4&&t<ut&&t<bt)hoverRope=true;}
 if(hoverUnit&&ut<bt){best=-1;hoverUnitD=ut;}else if(hoverUnit)hoverUnit=null;
 if(hoverRope){best=-1;hoverUnit=null;}
 hoverId=best;aimPt=null;
 if(best>=0)aimPt=[ox+dx*bt,oz+dz*bt,pfl[best]];else if(dy<-0.05){const pf=pFloor(),fy=FLOORY[pf];const t=-(oy-fy-0.02)/dy;if(t<MAXT)aimPt=[ox+dx*t,oz+dz*t,pf];}
}

// ================= 행동 =================
const cap=()=>UP.cap.lv[S.lv.cap],radius=()=>UP.rad.lv[S.lv.rad],mul=()=>UP.mul.lv[S.lv.mul];
const valueOf=id=>(rare[id]?RARE_VAL:FL[ofl[id]].val)*mul();
function interact(){
 if(paused&&!freeLook)return;
 if(hoverRope){toast('1층에서 '+fmt(UNLOCK_2F)+'장을 정리하면 2층이 열립니다. ('+fmt(S.shelved)+' / '+fmt(UNLOCK_2F)+')','warn');return;}
 if(hoverUnit){if(!carried.length){toast('들고 있는 DVD가 없습니다.','warn');return;}if(hoverUnitD>3.8){toast('너무 멉니다. 우클릭으로 던지거나 더 다가가세요.','warn');return;}depositAll(hoverUnit);return;}
 pickup();
}
function pickup(){
 const C=cap(),R=radius();
 if(carried.length>=C){toast('장바구니가 가득 찼습니다 ('+carried.length+'/'+C+'). 선반에 넣어 주세요.','warn');sfx.full();return;}
 const got=[];if(hoverId>=0)got.push(hoverId);
 if(R>0&&aimPt){const [cx,cz,f]=aimPt,R2=R*R,cand=[];const i0=Math.floor((cx-R-GX0)/CS),i1=Math.floor((cx+R-GX0)/CS),j0=Math.floor((cz-R-GZ0)/CS),j1=Math.floor((cz+R-GZ0)/CS);
  for(let j=Math.max(0,j0);j<=Math.min(GH-1,j1);j++)for(let i=Math.max(0,i0);i<=Math.min(GW-1,i1);i++){const L=cells[f][j*GW+i];if(!L)continue;for(const id of L){if(id===hoverId||rare[id])continue;if(S.filter>=0&&genre[id]!==S.filter)continue;const dx=px[id]-cx,dz=pz[id]-cz,d=dx*dx+dz*dz;if(d<=R2)cand.push([d,id]);}}
  cand.sort((a,b)=>a[0]-b[0]);for(const c of cand){if(got.length>=C-carried.length)break;got.push(c[1]);}}
 if(!got.length)return;
 const h=handPos();
 for(const id of got.slice(0,C-carried.length)){const a=[px[id],py[id],pz[id]];floorRemove(id);carried.push(id);fly(id,a,h,0.22+Math.random()*0.12,0.25,null);}
 sel=carried.length-1;S.st.picked+=got.length;refreshHand();sfx.pick();
}
let shelfN=0;
const secTot=[GENRES.map(()=>0),GENRES.map(()=>0)],secDone=[GENRES.map(()=>0),GENRES.map(()=>0)];
for(let i=0;i<N;i++)secTot[ofl[i]][genre[i]]++;
function reserve(u,g,f){
 if(!u||u.fill>=UNIT_CAP||u.g!==g){u=null;for(const L of [unitsBy[g][f],unitsBy[g][1-f]])for(const v of L)if(!u&&v.fill<UNIT_CAP)u=v;}
 if(!u)return null;const s=u.fill++;const p=slotPos(u,s);
 if(u.fill%PER_ROW===0){const row=u.fill/PER_ROW-1;u.rows++;S.st.rows++;const c=GCOL[u.g];leds.instanceColor.setXYZ(u.led+row,c.r*3.2,c.g*3.2,c.b*3.2);leds.instanceColor.needsUpdate=true;
  if(started){const b=Math.round(PER_ROW*ROW_BONUS*mul());S.money+=b;sfx.row();toast('선반 한 줄 완성! ['+GENRES[u.g].name+'] 보너스 +$'+fmt(b),'good');burst(p[0],p[1],p[2],[c.r,c.g,c.b],40,1.8);}}
 return {u,idx:shelfN++,x:p[0],y:p[1],z:p[2]};
}
function placeShelf(r,id){const col=[0,0,0];shownColor(id,col,0,true);SC[r.idx*3]=col[0];SC[r.idx*3+1]=col[1];SC[r.idx*3+2]=col[2];shelfMesh.count=shelfN;}
function shelveInto(u,id,from,dur,bonus){
 const r=reserve(u,genre[id],ofl[id]);if(!r)return false;
 st[id]=2;S.shelved++;if(rare[id])S.rareDone++;
 const val=valueOf(id)+(bonus||0);S.money+=val;placeShelf(r,id);
 fly(id,from,[r.x,r.y,r.z],dur,0.25,()=>{writeMat(SM,r.idx,r.x,r.y,r.z,r.u.ry,1);shelfDirty=true;burst(r.x,r.y+0.1,r.z,GCOL[genre[id]].toArray(),5,0.9);});
 popAt(r.x,r.y,r.z,'+$'+fmt(val));
 if(rare[id])toast('★ 한정판 정리! ('+S.rareDone+' / '+RARE_N+')','big');
 secDone[ofl[id]][genre[id]]++;checkSection(ofl[id],genre[id]);
 return true;
}
function checkSection(f,g){if(secDone[f][g]===secTot[f][g]&&started){const b=Math.round(200*(f+1)*mul());S.money+=b;sfx.fanfare();toast((f?'2층':'1층')+' '+GENRES[g].name+' 코너 완성! +$'+fmt(b),'big');for(const u of unitsBy[g][f])burst(u.cx,FLOORY[f]+1.5,u.cz,GCOL[g].toArray(),60,2.4);}}
function depositAll(u){
 const h=handPos();let good=0,bad=0;const keep=[];
 for(const id of carried){if(genre[id]===u.g){if(shelveInto(u,id,h,0.3+Math.random()*0.25))good++;else keep.push(id);}else{bad++;bounceOut(id,h,u);}}
 carried.length=0;carried.push(...keep);sel=Math.max(0,carried.length-1);refreshHand();
 if(good){sfx.tock();sfx.good();S.st.thrownIn+=good;}
 if(bad){const pen=Math.min(S.money,bad*PENALTY);S.money-=pen;sfx.bad();S.st.miss+=bad;toast('장르가 다른 DVD '+bad+'장이 튕겨 나왔습니다 (−$'+fmt(pen)+')','bad');}
}
function bounceOut(id,from,u){const c=Math.cos(u.ry),s=Math.sin(u.ry);const d=0.9+Math.random()*1.2,lat=(Math.random()*2-1)*1.1;let x=clamp(u.cx+s*d+c*lat,1,31),z=clamp(u.cz+c*d-s*lat,-11,11);const f=u.f;fly(id,from,[x,FLOORY[f]+0.05,z],0.5,0.7,()=>floorAdd(id,x,z,Math.random()*6.283,f));}
function throwOne(){
 if(!carried.length)return;const id=carried.splice(sel,1)[0];sel=Math.max(0,Math.min(sel,carried.length-1));refreshHand();
 const h=handPos();camera.getWorldDirection(camDir);const sp=11.5;
 throws.push({id,p:h,v:[camDir.x*sp,camDir.y*sp+1.4,camDir.z*sp],t:0,ry:Math.random()*6,bounced:false});
 recoil=1;sfx.whoosh();
}
function land(th,x,z,f){x=clamp(x,0.9,31.1);z=clamp(z,-11.1,11.1);if(f===1&&!in2F(x,z))f=0;if(f===0&&inStair(x,z))z=z<0?-1.9:1.9;floorAdd(th.id,x,z,th.ry,f);sfx.tock();}
function updThrows(dt){
 const sub=4,h=dt/sub;
 outer:for(let i=0;i<throws.length;i++){const th=throws[i];th.t+=dt;
  for(let k=0;k<sub;k++){
   const p=th.p,v=th.v,py0=p[1];v[1]-=9.8*h;p[0]+=v[0]*h;p[1]+=v[1]*h;p[2]+=v[2]*h;
   if(!th.bounced){for(const u of units){const L=toLocal(u,p[0],p[1],p[2]);if(Math.abs(L[0])<1.0&&L[1]>0.05&&L[1]<2.62&&L[2]>-0.22&&L[2]<0.27){
     if(genre[th.id]===u.g){if(shelveInto(u,th.id,[p[0],p[1],p[2]],0.16,1)){sfx.tock();sfx.good();S.st.thrownIn++;popScreen('쏙!');}else land(th,p[0],p[2],u.f);throws.splice(i,1);i--;continue outer;}
     const c=Math.cos(u.ry),s=Math.sin(u.ry);const lvx=v[0]*c-v[2]*s,lvz=v[0]*s+v[2]*c;const nlz=Math.abs(lvz)*0.35+1.0,nlx=lvx*0.3;v[0]=nlx*c+nlz*s;v[2]=-nlx*s+nlz*c;v[1]=2.2;th.bounced=true;
     const pen=Math.min(S.money,PENALTY);S.money-=pen;S.st.miss++;sfx.bad();popAt(p[0],p[1],p[2],'땡! −$'+pen,true);break;}}}
   if(p[0]<0.2){p[0]=0.2;v[0]=Math.abs(v[0])*0.3;}if(p[0]>31.8){p[0]=31.8;v[0]=-Math.abs(v[0])*0.3;}if(p[2]<-11.8){p[2]=-11.8;v[2]=Math.abs(v[2])*0.3;}if(p[2]>11.8){p[2]=11.8;v[2]=-Math.abs(v[2])*0.3;}
   if(p[1]>H2-0.1){p[1]=H2-0.1;v[1]=-Math.abs(v[1])*0.3;}
   if(in2F(p[0],p[2])&&py0<H1-0.2&&p[1]>=H1-0.22){p[1]=H1-0.22;v[1]=-Math.abs(v[1])*0.3;}
   const f=(p[1]>=H1-0.05&&in2F(p[0],p[2]))?1:0;
   if(f===0&&inStair(p[0],p[2])&&p[1]<=stairH(p[0])+0.02){land(th,p[0],p[2],0);throws.splice(i,1);i--;continue outer;}
   if(p[1]<=FLOORY[f]+0.01||th.t>5){land(th,p[0],p[2],f);throws.splice(i,1);i--;continue outer;}
  }
 }
}
function dropAll(){
 if(!carried.length)return;const h=handPos();camera.getWorldDirection(camDir);const f=pFloor();
 for(const id of carried){let x=clamp(P.x+camDir.x*0.9+(Math.random()-0.5)*0.8,1,31),z=clamp(P.z+camDir.z*0.9+(Math.random()-0.5)*0.8,-11,11);if((f===1&&!in2F(x,z))||(f===0&&inStair(x,z))){x=P.x;z=P.z;}fly(id,h,[x,FLOORY[f]+0.05,z],0.35,0.3,()=>floorAdd(id,x,z,Math.random()*6.283,f));}
 toast('들고 있던 DVD '+carried.length+'장을 내려놓았습니다.');carried.length=0;sel=0;refreshHand();
}
let autoT=0;
function autoShelve(dt){
 if(!S.auto||!carried.length)return;autoT-=dt;if(autoT>0)return;autoT=0.2;const f=pFloor();
 for(const u of units){if(u.f!==f)continue;const L=toLocal(u,P.x,P.y,P.z);if(Math.abs(L[0])<1.4&&L[2]>0&&L[2]<2.3){const h=handPos();let n=0;for(let i=carried.length-1;i>=0;i--){const id=carried[i];if(genre[id]===u.g&&shelveInto(u,id,h,0.3+Math.random()*0.2)){carried.splice(i,1);n++;}}if(n){S.st.thrownIn+=n;sfx.tock();sfx.good();sel=Math.max(0,carried.length-1);refreshHand();}}}
}
function radar(){
 if(!S.radar){toast('「DVD 레이더」를 사면 F키로 가까운 DVD를 찾을 수 있습니다.','warn');return;}
 if(radarCD>0){toast('레이더 충전 중… '+radarCD.toFixed(1)+'초','warn');return;}
 const f=pFloor(),L=zl[f];if(!L.length){toast('이 층에는 남은 DVD가 없습니다.','warn');return;}
 const sc=[];for(const id of L){let d=(px[id]-P.x)**2+(pz[id]-P.z)**2;if(rare[id])d*=0.15;else if(S.filter>=0&&genre[id]!==S.filter)d*=8;sc.push([d,id]);}
 sc.sort((a,b)=>a[0]-b[0]);const n=Math.min(beamN,sc.length);beams.count=n;
 for(let i=0;i<n;i++){const id=sc[i][1];_m.makeTranslation(px[id],FLOORY[f]+1.6,pz[id]);beams.setMatrixAt(i,_m);const c=rare[id]?[2,1.5,0.4]:GCOL[genre[id]].toArray().map(v=>v*1.5);beams.instanceColor.setXYZ(i,c[0],c[1],c[2]);}
 beams.instanceMatrix.needsUpdate=true;beams.instanceColor.needsUpdate=true;beamT=7;radarCD=10;blip(900,0.5,'sine',0.1,1800);
}

// ================= 드론 =================
const drones=[];
const dBody=new THREE.SphereGeometry(0.2,16,10),dRotor=new THREE.CylinderGeometry(0.12,0.12,0.008,16);
const dRotM=new THREE.MeshBasicMaterial({color:0xffe8c8,transparent:true,opacity:0.35});
function addDrone(){
 const g=new THREE.Group();const b=new THREE.Mesh(dBody,M.cream);b.scale.set(1,0.55,1);g.add(b);
 const band=new THREE.Mesh(new THREE.TorusGeometry(0.2,0.025,8,24),M.mustard);band.rotation.x=Math.PI/2;g.add(band);
 const eye=new THREE.Mesh(new THREE.SphereGeometry(0.045,10,8),new THREE.MeshBasicMaterial({color:new THREE.Color(0.6,2.4,3)}));eye.position.set(0,0.02,0.18);g.add(eye);
 const rs=[];for(const [x,z] of [[0.26,0.26],[-0.26,0.26],[0.26,-0.26],[-0.26,-0.26]]){const arm=new THREE.Mesh(new THREE.BoxGeometry(0.03,0.02,0.36),M.woodD);arm.position.set(x/2,0.02,z/2);arm.rotation.y=Math.atan2(x,z);g.add(arm);const r=new THREE.Mesh(dRotor,dRotM);r.position.set(x,0.06,z);g.add(r);rs.push(r);}
 const led=new THREE.Mesh(new THREE.SphereGeometry(0.03,8,6),new THREE.MeshBasicMaterial({color:new THREE.Color(3,1.4,0.5)}));led.position.set(0,-0.11,0);g.add(led);
 g.position.set(15.5,2.4,2.8);scene.add(g);
 drones.push({g,rs,wp:[],timer:Math.random()*DR_INT,ph:Math.random()*6});
}
function updDrones(dt){
 for(const d of drones){
  d.timer-=dt;const p=d.g.position;
  if(d.timer<=0){d.timer+=DR_INT;
   const cf=p.y>H1+0.5?1:0;let f=cf;if(f===1&&!S.f2)f=0;if(!zl[f].length)f=1-f;if(f===1&&!S.f2)f=-1;
   if(f>=0&&zl[f].length){const L=zl[f];let best=-1,bd=1e9;for(let k=0;k<14;k++){const id=L[Math.floor(Math.random()*L.length)];if(rare[id])continue;const dd=(px[id]-p.x)**2+(pz[id]-p.z)**2;if(dd<bd){bd=dd;best=id;}}
    if(best>=0){const id=best,a=[px[id],py[id],pz[id]];floorRemove(id);const r=reserve(null,genre[id],ofl[id]);
     if(r){st[id]=2;S.shelved++;S.money+=valueOf(id);placeShelf(r,id);const dist=Math.hypot(r.x-a[0],r.z-a[2],r.y-a[1]);fly(id,a,[r.x,r.y,r.z],0.6+dist/12,0.8+dist*0.04,()=>{writeMat(SM,r.idx,r.x,r.y,r.z,r.u.ry,1);shelfDirty=true;});secDone[ofl[id]][genre[id]]++;checkSection(ofl[id],genre[id]);}
     else floorAdd(id,a[0],a[2],0,f);
     const ty=FLOORY[f]+1.3;d.wp.length=0;if(cf!==f)d.wp.push([15.5,p.y,2.8],[15.5,ty,2.8]);d.wp.push([a[0],ty,a[2]]);}}}
  if(d.wp.length){const w=d.wp[0],dx=w[0]-p.x,dy=w[1]-p.y,dz=w[2]-p.z,dist=Math.hypot(dx,dy,dz);if(dist<0.08)d.wp.shift();else{const s=Math.min(dist,5.5*dt);p.x+=dx/dist*s;p.y+=dy/dist*s;p.z+=dz/dist*s;let tr=Math.atan2(dx,dz)-d.g.rotation.y;tr=Math.atan2(Math.sin(tr),Math.cos(tr));d.g.rotation.y+=tr*Math.min(1,dt*4);}}
  d.ph+=dt;d.g.rotation.z=Math.sin(d.ph*2)*0.06;d.g.children[0].position.y=Math.sin(d.ph*3)*0.02;for(const r of d.rs)r.rotation.y+=dt*40;
 }
}

// ================= 상점 =================
const ICON={
 cap:'<svg viewBox="0 0 32 32"><path d="M5 12h22l-3 15H8z" fill="#c98a4b"/><path d="M10 12c0-7 12-7 12 0" stroke="#7a4a22" stroke-width="2.5" fill="none"/></svg>',
 spd:'<svg viewBox="0 0 32 32"><path d="M6 8h10l2 8h7v5H6z" fill="#ff8a5c"/><circle cx="10" cy="25" r="3" fill="#ffd9a0"/><circle cx="21" cy="25" r="3" fill="#ffd9a0"/></svg>',
 rad:'<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="11" fill="none" stroke="#7ad8ff" stroke-width="2.5" stroke-dasharray="4 3"/><path d="M12 8l4 9 4-9" stroke="#ffd9a0" stroke-width="3" fill="none"/></svg>',
 mul:'<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="11" fill="#ffb547"/><path d="M16 9v14M12 13l4-4 4 4" stroke="#7a3a08" stroke-width="2.5" fill="none"/></svg>',
 scan:'<svg viewBox="0 0 32 32"><circle cx="13" cy="13" r="8" fill="none" stroke="#ffd9a0" stroke-width="3"/><path d="M19 19l7 7" stroke="#ffd9a0" stroke-width="4"/><circle cx="13" cy="13" r="4" fill="#ff7ac8"/></svg>',
 radar:'<svg viewBox="0 0 32 32"><path d="M16 28V8" stroke="#ffe08a" stroke-width="4"/><circle cx="16" cy="8" r="4" fill="#fff3c0"/><ellipse cx="16" cy="28" rx="9" ry="2.5" fill="#ffb547"/></svg>',
 auto:'<svg viewBox="0 0 32 32"><path d="M9 28V15q0-3 3-3V7q0-2 2-2t2 2v5V5q0-2 2-2t2 2v8V7q0-2 2-2t2 2v12q0 9-8 9z" fill="#ffd9a0"/></svg>',
 drone:'<svg viewBox="0 0 32 32"><ellipse cx="16" cy="17" rx="7" ry="4" fill="#f0e0c0"/><circle cx="16" cy="18" r="1.8" fill="#4ad8ff"/><path d="M4 11h8M20 11h8" stroke="#ffd9a0" stroke-width="2.5"/><path d="M9 11l4 4M23 11l-4 4" stroke="#7a4a22" stroke-width="2"/></svg>'};
function toggleShop(){
 if(S.done)return;shopOpen=!shopOpen;$('shop').classList.toggle('hide',!shopOpen);
 if(shopOpen){rmb=false;paused=false;$('pause').classList.add('hide');if(document.pointerLockElement)document.exitPointerLock();renderShop();}
 else if(freeLook)paused=false;else{paused=true;$('pause').classList.remove('hide');setTimeout(lock,40);}
}
function shopItems(){
 const it=[];
 if(!S.scan)it.push({k:'scan',icon:'scan',name:ONE.scan.name,desc:ONE.scan.desc,cost:ONE.scan.cost,hl:true});
 for(const k of ['cap','rad','spd','mul']){const U=UP[k],l=S.lv[k];if(U.req&&!S[U.req]){it.push({k,icon:k,name:U.name,desc:U.desc,lock:'장르 스캐너 필요'});continue;}
  it.push({k,icon:k,name:U.name,desc:U.desc,cur:U.f(U.lv[l]),next:l<U.cost.length?U.f(U.lv[l+1]):'',cost:l<U.cost.length?U.cost[l]:null,lvl:l,lvls:U.lv.length-1});}
 for(const k of ['radar','auto']){const O=ONE[k];if(S[k])continue;it.push(O.req&&!S[O.req]?{k,icon:k,name:O.name,desc:O.desc,lock:'장르 스캐너 필요'}:{k,icon:k,name:O.name,desc:O.desc,cost:O.cost});}
 it.push(!S.scan?{k:'drone',icon:'drone',name:'정리 드론',desc:'바닥의 DVD를 2.5초마다 1장씩 알아서 제자리에 꽂습니다.',lock:'장르 스캐너 필요'}:{k:'drone',icon:'drone',name:'정리 드론',desc:'바닥의 DVD를 2.5초마다 1장씩 알아서 제자리에 꽂습니다. 한정판은 읽지 못합니다.',cur:S.drones+'대',next:S.drones<DR_MAX?(S.drones+1)+'대':'',cost:S.drones<DR_MAX?droneCost(S.drones):null,lvl:S.drones,lvls:DR_MAX});
 return it;
}
function renderShop(){
 $('shopmoney').textContent='$'+fmt(S.money);
 $('shoplist').innerHTML=shopItems().map(i=>{
  const can=i.cost!=null&&!i.lock&&S.money>=i.cost;
  const pips=i.lvls?'<span class="pips">'+Array.from({length:Math.min(i.lvls,12)},(_,k)=>'<i class="'+(k<i.lvl?'on':'')+'"></i>').join('')+'</span>':'';
  const ch=(i.cur||i.next)?'<div class="ch">'+i.cur+(i.next?' → <b>'+i.next+'</b>':'')+'</div>':'';
  const by=i.lock?'<span class="lk">잠김 · '+i.lock+'</span>':i.cost==null?'<span class="lk">최대 단계</span>':'<button data-k="'+i.k+'" '+(can?'':'disabled')+'>$'+fmt(i.cost)+'</button>';
  return '<div class="it'+(i.hl?' hl':'')+(i.lock?' locked':'')+'"><div class="ic">'+ICON[i.icon]+'</div><div class="bd"><div class="nm">'+i.name+pips+'</div><div class="ds">'+i.desc+'</div>'+ch+'<div class="by">'+by+'</div></div></div>';}).join('');
}
$('shoplist').addEventListener('click',e=>{const b=e.target.closest('button');if(b)buy(b.dataset.k);});
function buy(k){
 const it=shopItems().find(i=>i.k===k);if(!it||it.lock||it.cost==null||S.money<it.cost)return;
 S.money-=it.cost;sfx.buy();
 if(k==='scan'){S.scan=true;refreshColors();refreshHand();renderFilters();toast('장르 스캐너 장착! 숫자키 1~8로 장르를 고르면 그 장르만 밝게 보입니다.','good');}
 else if(k==='radar'||k==='auto'){S[k]=true;toast(ONE[k].name+' 장착!','good');}
 else if(k==='drone'){S.drones++;addDrone();toast('정리 드론 '+S.drones+'대 출동!','good');}
 else S.lv[k]++;
 cardId=-2;renderShop();hud(true);save();
}
$('bshopx').onclick=()=>toggleShop();

// ================= HUD =================
const card=$('card');
function renderCard(){
 let id=hoverId,mode='floor';
 if(id<0&&carried.length){id=carried[sel];mode='hand';}
 if(id===cardId&&mode===cardMode)return;cardId=id;cardMode=mode;
 if(id===undefined||id<0){card.classList.add('hide');return;}
 const o=info(id),g=genre[id];
 const gt=rare[id]?'<span class="q">라벨 훼손 · 줄거리로 판단</span>':S.scan?'<b style="background:'+gcss(g)+'">'+GENRES[g].name+'</b>':'<span class="q">표지 색으로 짐작 · 줄거리로 확인</span>';
 const nm=n=>n===BIGSTAR?'<span class="star">'+n+'<i>대배우</i></span>':esc(n);
 card.innerHTML='<div class="cv"></div><div><div class="tt">'+esc(o.title)+'</div><div class="meta">'+o.year+' · '+o.run+'분 · '+o.rating+'</div><div class="cast">감독 '+nm(o.dir)+'<br>'+o.castLabel+' '+o.cast.map(nm).join(', ')+'</div><div class="gen">장르 '+gt+'</div></div><div class="syn"><span>'+esc(o.l1)+'</span><span>'+esc(o.l2)+'</span></div>'+
  (mode==='hand'?'<div class="stamp">손에 든 DVD '+(sel+1)+'/'+carried.length+'</div>':rare[id]?'<div class="stamp gold">★ 한정판</div>':'<div class="stamp">바닥</div>');
 card.querySelector('.cv').appendChild(coverCanvas(id));
 card.classList.remove('hide');
}
function renderFilters(){
 let h='<span class="fc'+(S.filter===-1?' on':'')+'"><kbd>0</kbd>전체</span>';
 GENRES.forEach((g,i)=>{h+='<span class="fc'+(S.filter===i?' on':'')+'" style="--c:'+gcss(i)+'"><kbd>'+(i+1)+'</kbd><i style="background:'+gcss(i)+'"></i>'+g.name+'</span>';});
 $('filters').innerHTML=h;$('filters').classList.toggle('off',!S.scan);
 $('fnote').textContent=S.scan?'장르 필터 · 숫자키 (손이 비었을 땐 휠도 가능)':'장르 색 안내 · 「장르 스캐너」를 사면 필터로 쓸 수 있습니다';
}
const TODO=[
 ['바닥의 DVD를 조준하고 클릭해서 집기',()=>S.st.picked>0],
 ['우클릭으로 맞는 장르 선반에 던져 넣기',()=>S.st.thrownIn>0],
 ['$120을 모아 상점(B)에서 장르 스캐너 사기',()=>S.scan],
 ['쓸어담기 집게 사기',()=>S.lv.rad>0],
 ['선반 한 줄 가득 채우기',()=>S.st.rows>0],
 ['1층에서 1,600장 정리해 2층 열기',()=>S.f2],
 ['정리 드론 고용하기',()=>S.drones>0],
 ['한정판 40장 모두 찾기',()=>S.rareDone>=RARE_N],
 ['DVD 20,000장 모두 정리하기',()=>S.shelved>=N]];
let todoKey='';
function renderTodo(){const d=TODO.map(t=>t[1]());let first=d.indexOf(false);if(first<0)first=TODO.length;const show=[];for(let i=Math.max(0,first-1);i<TODO.length&&show.length<4;i++)show.push(i);const key=show.join()+'|'+d.join();if(key===todoKey)return;todoKey=key;$('todolist').innerHTML=show.map(i=>'<li class="'+(d[i]?'done':i===first?'cur':'')+'">'+TODO[i][0]+'</li>').join('');}
let hudT=0;
function hud(force){
 hudT-=1;if(!force&&hudT>0)return;hudT=6;
 $('money').textContent='$'+fmt(S.money);$('income').textContent='대여 수입 +$'+(S.shelved*PASSIVE*mul()).toFixed(1)+' / 초';
 const f=pFloor();$('floorname').textContent=FL[f].name+' · 남은 DVD '+fmt(zl[f].length)+'장';
 $('barfill').style.width=(S.shelved/N*100)+'%';$('proglabel').textContent='정리 '+fmt(S.shelved)+' / '+fmt(N)+'장 ('+(S.shelved/N*100).toFixed(1)+'%)'+(S.f2?'':' · 2층 개방까지 '+fmt(Math.max(0,UNLOCK_2F-S.shelved))+'장');
 const t=Math.floor(S.time);$('clock').textContent=String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0');
 $('rare').textContent='★ 한정판 '+S.rareDone+' / '+RARE_N;
 $('carryn').textContent=carried.length+' / '+cap();$('carrys').textContent=(carried.length>1?'R·휠로 고르기 · ':'')+(radius()>0?'집게 '+radius()+'m':'장바구니');
 $('carry').classList.toggle('full',carried.length>=cap());
 renderTodo();updateLayers();if(shopOpen)renderShop();
}
function updAimLabel(){
 const el=$('aimlabel'),cr=$('cross');
 if(hoverUnit){const g=hoverUnit.g;el.innerHTML='<span style="color:'+gcss(g)+'">['+GENRES[g].name+'] 선반</span> · '+(hoverUnit.f?'2층':'1층')+' '+fmt(hoverUnit.fill)+'/'+UNIT_CAP+(carried.length?(hoverUnitD<=3.8?' · 클릭 전부 꽂기 · 우클릭 한 장 던지기':' · 우클릭으로 던지기'):'');el.classList.remove('hide');cr.classList.add('hot');}
 else if(hoverRope){el.textContent='2층 준비 중 · '+fmt(S.shelved)+' / '+fmt(UNLOCK_2F)+'장';el.classList.remove('hide');cr.classList.add('hot');}
 else{el.classList.add('hide');cr.classList.toggle('hot',hoverId>=0);}
}
function updRing(){const R=radius();if(R>0&&aimPt&&!hoverUnit&&carried.length<cap()){ring.visible=true;ring.position.set(aimPt[0],FLOORY[aimPt[2]]+0.03,aimPt[1]);ring.scale.setScalar(R);if(S.filter>=0)ringM.color.copy(GCOL[S.filter]).multiplyScalar(1.6);else ringM.color.setRGB(1.4,1.1,0.7);}else ring.visible=false;}
function toast(msg,kind){const d=document.createElement('div');d.className='toast '+(kind||'');d.textContent=msg;$('toasts').appendChild(d);const life=kind==='big'?3600:2600;setTimeout(()=>d.classList.add('out'),life);setTimeout(()=>d.remove(),life+600);while($('toasts').children.length>4)$('toasts').firstChild.remove();}
const _v=new THREE.Vector3();let popN=0;
function popAt(x,y,z,txt,bad){if(popN>6)return;_v.set(x,y,z).project(camera);if(_v.z>1||Math.abs(_v.x)>1.1||Math.abs(_v.y)>1.1)return;const d=document.createElement('div');d.className='pop'+(bad?' bad':'');d.textContent=txt;d.style.left=((_v.x+1)/2*innerWidth)+'px';d.style.top=((1-_v.y)/2*innerHeight)+'px';$('pops').appendChild(d);popN++;setTimeout(()=>{d.remove();popN--;},1000);}
function popScreen(txt){const d=document.createElement('div');d.className='pop';d.textContent=txt;d.style.left='50%';d.style.top='44%';$('pops').appendChild(d);setTimeout(()=>d.remove(),1000);}

// ================= 2층 개방 =================
let lightTarget=0.35;
function unlock2F(silent){
 if(S.f2&&!silent)return;S.f2=true;scene.remove(rope);const k=solids.indexOf(ropeSol);if(k>=0)solids.splice(k,1);lightTarget=1.4;
 if(!silent){sfx.fanfare();toast('2층 시네마 라운지가 열렸습니다! DVD 16,000장이 기다립니다','big');burst(11.3,1,0,[2,1.4,0.6],80,2.5);}
}

// ================= 저장 =================
const SAVE='starlight-video-v2';
function save(){
 if(!started)return;
 try{const bits=new Uint8Array(N/8);for(let i=0;i<N;i++)if(st[i]===2)bits[i>>3]|=1<<(i&7);let s='';for(let i=0;i<bits.length;i++)s+=String.fromCharCode(bits[i]);
  localStorage.setItem(SAVE,JSON.stringify({m:S.money,t:S.time,lv:S.lv,sc:S.scan,ra:S.radar,au:S.auto,d:S.drones,f2:S.f2,rd:S.rareDone,st:S.st,done:S.done,bits:btoa(s),p:[P.x,P.y,P.z]}));}catch(e){}
}
function load(){
 let o;try{o=JSON.parse(localStorage.getItem(SAVE)||'null');}catch(e){return false;}if(!o||!o.bits)return false;
 S.money=o.m;S.time=o.t;S.lv=o.lv;S.scan=o.sc;S.radar=!!o.ra;S.auto=!!o.au;S.rareDone=o.rd||0;S.st=Object.assign(S.st,o.st||{});
 const s=atob(o.bits);
 for(let i=0;i<N;i++)if(s.charCodeAt(i>>3)&(1<<(i&7))){floorRemove(i);st[i]=2;const r=reserve(null,genre[i],ofl[i]);if(r){placeShelf(r,i);writeMat(SM,r.idx,r.x,r.y,r.z,r.u.ry,1);}S.shelved++;secDone[ofl[i]][genre[i]]++;}
 shelfMesh.count=shelfN;shelfDirty=true;
 for(let i=0;i<(o.d||0);i++){S.drones++;addDrone();}
 if(o.f2)unlock2F(true);if(o.p){P.x=o.p[0];P.y=o.p[1];P.z=o.p[2];}
 refreshColors();return true;
}
const hasSave=()=>{try{return !!localStorage.getItem(SAVE);}catch(e){return false;}};
setInterval(save,10000);addEventListener('beforeunload',save);
function saveOpt(){try{localStorage.setItem('starlight-opt',JSON.stringify(opt));}catch(e){}}

// ================= 시작·종료·설정 =================
function begin(cont){
 audioInit();if(cont&&!load())cont=false;
 started=true;$('start').classList.add('hide');$('hud').classList.remove('hide');renderFilters();refreshHand();hud(true);lock();
 if(!cont){setTimeout(()=>toast('표지 색과 같은 색 러그가 깔린 코너가 그 장르입니다.'),600);setTimeout(()=>toast('바닥의 DVD를 조준하면 대여 카드가 뜹니다. 클릭해서 집으세요!'),2600);}
}
$('bnew').onclick=()=>{try{localStorage.removeItem(SAVE);}catch(e){}begin(false);};
$('bcont').onclick=()=>begin(true);
if(hasSave())$('bcont').classList.remove('hide');
$('bresume').onclick=()=>{audioInit();lock();};
let confirmReset=false;
$('breset').onclick=()=>{if(!confirmReset){confirmReset=true;$('breset').textContent='한 번 더 누르면 지워집니다';setTimeout(()=>{confirmReset=false;$('breset').textContent='처음부터 다시';},3000);return;}try{localStorage.removeItem(SAVE);}catch(e){}location.reload();};
$('brestart').onclick=()=>{try{localStorage.removeItem(SAVE);}catch(e){}location.reload();};
for(const [id,k,sc] of [['vmus','mus',100],['vsfx','sfx',100],['vsens','sens',100]]){const el=$(id);el.value=Math.round(opt[k]*sc);el.oninput=()=>{opt[k]=el.value/sc;applyVol();saveOpt();};}
$('vq').value=opt.q;$('vq').onchange=()=>{opt.q=$('vq').value;resize();saveOpt();};
resize();
function checkWin(){
 if(S.done||S.shelved<N||flights.length||throws.length)return;S.done=true;save();if(document.pointerLockElement)document.exitPointerLock();
 const t=Math.floor(S.time);$('wtime').textContent=Math.floor(t/60)+'분 '+(t%60)+'초';$('wmoney').textContent='$'+fmt(S.money);$('wrare').textContent=S.rareDone+' / '+RARE_N;$('win').classList.remove('hide');sfx.fanfare();
}

// ================= 화면 속 화면 =================
function drawTV(t){
 const g=tvC.getContext('2d');g.fillStyle='hsl('+((t*20)%360)+',60%,40%)';g.fillRect(0,0,128,96);g.fillStyle='rgba(255,255,255,.85)';g.font='18px '+FONT;g.textAlign='center';g.fillText('별빛 비디오',64,44);g.font='11px '+FONT;g.fillText('신작 입고: 김하준 주연',64,64);for(let y=0;y<96;y+=3){g.fillStyle='rgba(0,0,0,.18)';g.fillRect(0,y,128,1);}tvT.needsUpdate=true;
 const s=screenC.getContext('2d'),w=320,h=180;const sky=s.createLinearGradient(0,0,0,h);sky.addColorStop(0,'#ff9a5a');sky.addColorStop(.55,'#ff5a7a');sky.addColorStop(1,'#3a1a4a');s.fillStyle=sky;s.fillRect(0,0,w,h);
 s.fillStyle='#ffe6a0';s.beginPath();s.arc(220,110+Math.sin(t*0.2)*4,34,0,7);s.fill();
 s.fillStyle='#2a1030';for(let i=0;i<8;i++){const x=((i*60-t*14)%420+420)%420-60;s.fillRect(x,120-(i%3)*18,40,80);}
 s.fillStyle='#120818';s.fillRect(0,150,w,30);const cx=((t*40)%400)-40;s.fillRect(cx,136,50,16);s.beginPath();s.arc(cx+12,154,6,0,7);s.arc(cx+40,154,6,0,7);s.fill();
 s.fillStyle='rgba(0,0,0,.55)';s.fillRect(0,0,w,18);s.fillRect(0,h-18,w,18);s.fillStyle='#fff';s.font='12px '+FONT;s.textAlign='center';s.fillText(['"기다려라. 아직 스트레칭이 안 끝났다."','주연 김하준 · 대배우','"그래도 밥은 먹자."'][Math.floor(t/5)%3],w/2,h-5);screenT.needsUpdate=true;
}
// 폰트가 늦게 오면 네온 다시 그리기
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(()=>{for(const n of neons){const old=n.p.material.map;const w=old.image.width,h=old.image.height;n.p.material.map=neonTex(n.text,n.color,w,h,Math.round(h*0.6));n.p.material.needsUpdate=true;old.dispose();}});

// ================= 루프 =================
let last=performance.now(),secT=0;
function frame(now){
 requestAnimationFrame(frame);
 const dt=Math.min(0.05,(now-last)/1000);last=now;const t=now/1000;
 const run=started&&!S.done&&(!paused||shopOpen||freeLook);
 if(run){
  S.time+=dt;S.money+=S.shelved*PASSIVE*mul()*dt;
  if(!shopOpen){move(dt);aim();renderCard();updAimLabel();updRing();
   if(rmb){throwT-=dt;if(throwT<=0&&carried.length){throwOne();throwT=0.16;}}
   autoShelve(dt);}
  else camera.rotation.set(pitch,yawA,0);
  updThrows(dt);updDrones(dt);
  if(!S.f2&&S.shelved>=UNLOCK_2F)unlock2F();
  if(beamT>0){beamT-=dt;beams.material.opacity=Math.min(1,beamT/1.5)*0.75;if(beamT<=0)beams.count=0;}
  if(radarCD>0)radarCD-=dt;
  hud(false);checkWin();
 }else if(!started){const a=t*0.07;camera.position.set(15.5+Math.sin(a)*9,3.2+Math.sin(a*0.7)*1.2,Math.cos(a)*6);camera.lookAt(15.5,2.4,0);}
 drawFlying(run?dt:0);updParts(dt);
 recoil*=Math.exp(-dt*12);hand.position.z=-0.75+recoil*0.06;hand.position.y=-0.36-recoil*0.02+Math.sin(P.bob*3.1)*0.008;hand.visible=started;
 for(const l of lights2)l.intensity+=(lightTarget-l.intensity)*Math.min(1,dt*1.5);
 rainT.offset.y=(t*0.9)%1;
 const fc=fairy.instanceColor.array;for(let i=0;i<railPts.length;i++){const k=0.75+0.35*Math.sin(t*2.2+i*1.7);fc[i*3]=2.6*k;fc[i*3+1]=1.6*k;fc[i*3+2]=0.7*k;}fairy.instanceColor.needsUpdate=true;
 for(let i=0;i<dustN;i++){dustP[i*3]+=Math.sin(t*0.3+dustS[i])*0.0008;dustP[i*3+1]+=Math.sin(t*0.2+dustS[i]*2)*0.0006;}dustG.attributes.position.needsUpdate=true;
 secT+=dt;if(secT>0.12){secT=0;drawTV(t);}
 if(floorDirty){floorMesh.instanceMatrix.needsUpdate=true;floorDirty=false;}
 if(colDirty){floorMesh.instanceColor.needsUpdate=true;colDirty=false;}
 if(shelfDirty){shelfMesh.instanceMatrix.needsUpdate=true;shelfMesh.instanceColor.needsUpdate=true;shelfDirty=false;}
 if(composer){grade.uniforms.uTime.value=t;composer.render();}else renderer.render(scene,camera);
}
requestAnimationFrame(frame);
window.__G={S,P,zl,units,carried,info,genre,st,pickup,buy,depositAll,throwOne,unlock2F,px,pz,py,pfl,aim:()=>{aim();return{hoverId,unit:hoverUnit&&hoverUnit.i,aimPt};},setAim:(y,p)=>{yawA=y;pitch=p;},tp:(x,z,y)=>{P.x=x;P.z=z;if(y!==undefined)P.y=y;},get sel(){return sel;},cycleSel,throws,flights,renderCard};
})();
