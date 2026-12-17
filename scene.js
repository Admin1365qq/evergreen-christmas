'use strict';
const el=id=>document.getElementById(id), TAU=Math.PI*2, rand=Math.random;
const env={sun:0,az:1,hourAngle:0,cloud:.15,wind:4,snow:0,rain:0};
const sky=el('sky'), canvas=el('tree'), ctx=sky.getContext('2d'), gl=canvas.getContext('webgl',{alpha:true,antialias:true});
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const mix=(a,b,f)=>a.map((x,i)=>x+(b[i]-x)*f);
let seed=1225;
function fixed(){seed=(1664525*seed+1013904223)>>>0;return seed/4294967296}
const stars=Array.from({length:160},()=>[fixed(),fixed()*.78,fixed()]);
const ridges=Array.from({length:3},(_,k)=>Array.from({length:51},(_,i)=>.64+.065*k+.043*Math.sin(i*.35+k)+fixed()*.035));
function backdrop(sun,now){
 const w=innerWidth,h=innerHeight,day=clamp((sun+.12)*2,0,1),dusk=clamp(1-Math.abs(sun)*4,0,1);
 const color=(n,d,e)=>'rgb('+mix(mix(n,d,day),e,dusk).map(Math.round)+')';
 let grad=ctx.createLinearGradient(0,0,0,h);
 grad.addColorStop(0,color([7,17,32],[53,104,132],[55,56,85]));grad.addColorStop(.7,color([41,64,78],[178,208,210],[224,158,126]));grad.addColorStop(1,'#607679');
 ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
 if(day<1)for(const [x,y,r] of stars){
   const pulse=.66+.34*Math.sin(now*(.00075+.0014*r)+x*97+y*19);
   ctx.fillStyle='rgba(255,236,205,'+(1-day)*(.4+r*.6)*pulse+')';
   ctx.fillRect(x*w,y*h,1+r,1+r);
 }
 if(sun>-.04){
   const mode=el('light').value;
   const angle=mode==='day'?-.40:mode==='dusk'?1.5:env.hourAngle;
   const x=w*(.5+.43*Math.sin(angle/2)),y=h*(.65-.55*Math.max(-.04,sun));
   const radius=clamp(w*.016,10,22),halo=ctx.createRadialGradient(x,y,0,x,y,radius*5);
   halo.addColorStop(0,'rgba(255,224,157,.8)');halo.addColorStop(1,'rgba(255,214,147,0)');
   ctx.fillStyle=halo;ctx.fillRect(x-radius*5,y-radius*5,radius*10,radius*10);
   ctx.fillStyle='rgb(255,239,191)';ctx.beginPath();ctx.arc(x,y,radius,0,TAU);ctx.fill();
 }
 ridges.forEach((ridge,k)=>{ctx.beginPath();ctx.moveTo(0,h);ridge.forEach((v,i)=>ctx.lineTo(i*w/50,h*v));ctx.lineTo(w,h);ctx.fillStyle=color([37-k*5,56-k*5,67-k*4],[130-k*23,160-k*17,166-k*17],[129-k*22,117-k*16,127-k*18]);ctx.fill()});
 if(env.snow||env.rain){ctx.fillStyle='#eef9ff99';stars.forEach(([x,y,r])=>ctx.fillRect(((x+now*.000012)%1)*w,((y+now*(env.snow?.00009:.00042))%1)*h,1+r,env.snow?2:8))}
}
let yaw=.15,pitch=.12,dist=9,focus=2.35,drawGifts=()=>{};
el('reset').onclick=()=>{yaw=.15;pitch=.12;dist=9;focus=2.35};
el('gifts').onclick=()=>drawGifts();
const fingers=new Map();
function span(){let [a,b]=fingers.values();return Math.hypot(a[0]-b[0],a[1]-b[1])}
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);fingers.set(e.pointerId,[e.clientX,e.clientY])};
canvas.onpointermove=e=>{let p=fingers.get(e.pointerId);if(!p)return;let old=fingers.size===2?span():0;fingers.set(e.pointerId,[e.clientX,e.clientY]);if(old){dist=clamp(dist*old/Math.max(1,span()),1.55,16)}else{yaw+=(e.clientX-p[0])*.008;pitch=clamp(pitch+(e.clientY-p[1])*.004,-.32,1)}};
canvas.onpointerup=canvas.onpointercancel=e=>fingers.delete(e.pointerId);
canvas.onwheel=e=>{e.preventDefault();dist=clamp(dist*Math.exp(clamp(e.deltaY,-200,200)*.0015),1.55,16) };
function setup(){
 const program=gl.createProgram();
 function shader(type,src){let s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));gl.attachShader(program,s)}
 shader(gl.VERTEX_SHADER,`attribute vec3 pos,col,norm;attribute float glow;uniform vec4 cam;uniform vec4 view;uniform mediump vec3 light;uniform vec2 wind;uniform float lights;uniform mediump float haloScale;varying mediump vec3 c;varying mediump vec3 world;
 void main(){world=pos;vec3 p=pos;p.x+=sin(wind.x+p.y*1.4)*wind.y*pow(max(0.,p.y)/5.,2.);p.y-=view.w;
 float x=p.x*cos(cam.x)+p.z*sin(cam.x),z=p.z*cos(cam.x)-p.x*sin(cam.x);
 float y=p.y*cos(cam.y)-z*sin(cam.y);float depth=cam.z-z*cos(cam.y)-p.y*sin(cam.y);
 gl_Position=vec4(x*cam.w/view.x+view.y*depth,y*cam.w,depth*1.004-.12,depth);
 float inner=smoothstep(1.,1.32,lights);
 bool smallBulb=glow>1.;
 float lit=smallBulb ? inner : smoothstep(glow-.075,glow,lights);
 if(haloScale>0.){
   float front=max(.061,depth-norm.x);
   gl_Position.z=(1.004-.12/front)*depth;
   float diameter=haloScale*cam.w*norm.x/max(.061,depth);
   gl_PointSize=clamp(diameter,smallBulb ? 5. : 1.,120.);
   c=col*lit*(smallBulb ? .48 : 1.);
   return;
 }
 float diffuse=max(0.,dot(norm,normalize(light)));c=col*(.40+view.z*.32+diffuse*(.43+view.z*.33));
 if(glow<0.)c+=col*vec3(1.06,.90,.70)*(-glow)*inner;
 if(glow>0.){
   vec3 emission=col*1.35+vec3(.22,.16,.10);
   c=mix(c*(smallBulb ? .18 : .42),emission*(smallBulb ? .48 : 1.),lit);
 }}`);
 shader(gl.FRAGMENT_SHADER,`precision mediump float;varying vec3 c;varying vec3 world;uniform mediump vec3 light;
 uniform mediump float haloScale;uniform bool terrain;
 void main(){
 if(haloScale>0.){
   vec2 d=gl_PointCoord*2.-1.;
   float falloff=max(0.,1.-dot(d,d));
   gl_FragColor=vec4(c*falloff*falloff*falloff*.42,0.);
   return;
 }
 float shade=1.;if(terrain){vec2 dir=normalize(light.xz);float reach=1.6/max(.22,light.y);float t=clamp(-dot(world.xz,dir)/reach,0.,1.);float d=length(world.xz+dir*t*reach);shade=.62+.38*smoothstep(.12,1.45,d+t*.8);}gl_FragColor=vec4(c*shade,1.);}`);gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.useProgram(program);
 const loc=n=>gl.getUniformLocation(program,n),u=['cam','view','light','wind','lights','haloScale','terrain'].map(loc);
 let vertices=[];const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
 for(const [i,name] of ['pos','col','norm','glow'].entries()){let a=gl.getAttribLocation(program,name);gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,i===3?1:3,gl.FLOAT,false,40,i*12)}
 function tri(a,b,c,color,g=0){let v=b.map((n,i)=>n-a[i]),w=c.map((n,i)=>n-a[i]),normal=[v[1]*w[2]-v[2]*w[1],v[2]*w[0]-v[0]*w[2],v[0]*w[1]-v[1]*w[0]],l=Math.hypot(...normal)||1;normal=normal.map(x=>x/l);for(let p of [a,b,c])vertices.push(...p,...color,...normal,g)}
 function ring(y,r,n,x=0,z=0){return Array.from({length:n},(_,i)=>[x+r*Math.cos(i*TAU/n),y,z+r*Math.sin(i*TAU/n)])}
 function join(a,b,col){a.forEach((p,i)=>{let j=(i+1)%a.length;tri(p,b[i],b[j],col);tri(p,b[j],a[j],col)})}
 function ball(x,y,z,r,col,g){let rings=Array.from({length:7},(_,i)=>ring(y-r*Math.cos(i*Math.PI/6),r*Math.sin(i*Math.PI/6),9,x,z));for(let i=1;i<7;i++){if(!g)join(rings[i-1],rings[i],col);else rings[i].forEach((p,j)=>{let k=(j+1)%9;tri(rings[i-1][j],p,rings[i][k],col,g);tri(rings[i-1][j],rings[i][k],rings[i-1][k],col,g)})}}
 const terrainBands=[
   [0,-.18],[.55,-.175],[1.18,-.16],[1.48,-.13],[1.72,-.035],
   [1.92,.12],[2.08,.145],[2.31,.095],[2.59,.045],[2.86,.01],[3.05,-.06],[3.12,-.16],[3.08,-.26]
 ];
 function snowRipple(radius,angle){
   return Math.min(radius*.07,.034)*(Math.sin(angle*7+radius*3)+.6*Math.cos(angle*11-radius*6));
 }
 function terrainHeight(radius,angle){
   const upper=terrainBands.findIndex(([r])=>r>=radius);
   if(upper<=0)return terrainBands[0][1];
   const [r0,y0]=terrainBands[upper-1],[r1,y1]=terrainBands[upper];
   return y0+(y1-y0)*(radius-r0)/(r1-r0)+snowRipple(radius,angle);
 }
 const terrainRings=terrainBands.map(([r,y])=>ring(y,r,96).map(([x,h,z],i)=>[x,h+snowRipple(r,i*TAU/96),z]));
 for(let band=1;band<terrainRings.length;band++){
   const inner=terrainRings[band-1],outer=terrainRings[band];
   for(let i=0;i<inner.length;i++){
     const j=(i+1)%inner.length;
     const tone=.5+.23*Math.sin(i*2.41+band*4)+.18*Math.cos(i*1.13-band);
     const soil=mix([.24,.145,.085],[.43,.285,.16],tone);
     const snow=mix([.61,.73,.81],[.94,.97,.98],tone);
     const color=band<=5?soil:band===6?mix(soil,snow,.65+tone*.27):band<12?snow:mix(soil,snow,.38);
     tri(inner[i],inner[j],outer[i],color);
     tri(inner[j],outer[j],outer[i],color);
   }
 }
 const terrainVertexCount=vertices.length/10;
 join(ring(-.205,.15,10),ring(4.9,.018,10),[.34,.19,.09]);
 const wood=[.32,.21,.11];
 const halos=[];
 const innerColors=[[1,.98,.93],[1,.93,.77],[1,.96,.86],[1,.89,.67]];
 // A tiny eight-face bulb stays three-dimensional when the viewer zooms in.
 function innerBulb(center,color){
   const [x,y,z]=center,r=.013;
   const rim=ring(y,r,4,x,z);
   for(let i=0;i<4;i++){
     const next=(i+1)%4;
     tri([x,y+r,z],rim[next],rim[i],color,2);
     tri([x,y-r,z],rim[i],rim[next],color,2);
   }
   halos.push(...center,...color,r+.002,0,0,2);
 }
 for(let layer=0;layer<20;layer++){let y=.69+layer*.216,len=1.78*(1-layer/21),n=14-Math.floor(layer/3);
 for(let j=0;j<n;j++){let angle=(j/n+layer*.381)*TAU+fixed()*.12,cs=Math.cos(angle),sn=Math.sin(angle),L=len*(.89+.19*fixed());
 const pt=(r,s,h)=>[cs*r-sn*s,y+h,sn*r+cs*s];
 tri(pt(0,-.035,0),pt(L,0,-.06),pt(0,.035,.05),wood,-.38);
 for(let k=0;k<11;k++){let t=k/11,r=t*L;
 // Three lamps per branch. Nearby shoots receive a stronger warm fill.
 const lampRow=2+(j+layer)%2;
 const distance=Math.min(...[lampRow,lampRow+3,lampRow+6].map(row=>Math.abs(k-row)));
 const fill=.55+.40*Math.exp(-distance*distance);
 if(distance===0){
   const side=(j+k)%2===0?1:-1;
   const spread=(1-t)*L*.30+.025;
   // Hang the two outer bulbs just below their shoot tips, in the gaps between tiers.
   const atTip=k>lampRow;
   const reach=atTip?.22:.13;
   const height=atTip?.060:.083;
   const center=pt(r+reach*L,side*spread*(atTip?1:.6),-.11*Math.sin(t*Math.PI)+height);
   innerBulb(center,innerColors[(j+2*layer+k)%4]);
 }
 for(let side of [-1,1]){let spread=(1-t)*L*.30+.025,h=-.11*Math.sin(t*Math.PI);let tip=pt(r+.22*L,side*spread,h+.11);
 tri(pt(r,-.014,h),tip,pt(r,.014,h+.012),wood,-fill);
 for(let m=0;m<15;m++){let f=m/15,rr=r+f*.22*L,s=side*spread*f,hh=h+.11*f,green=mix([.025,.19,.125],[.19,.48,.30],fixed()*.7+t*.25);
 for(let sign of [-1,1])tri(pt(rr,s-.012,hh),pt(rr+.06+L*.066,s+sign*(1-f*.6)*.085,hh+.044+fixed()*.04),pt(rr,s+.012,hh+.014),green,-fill)}
 }} }}
 const red=[.84,.095,.085],gold=[1,.69,.23];
 const bulbColors=[gold,[.98,.15,.12],[.12,.82,.58],[.24,.55,1]];
 for(let i=0;i<290;i++){
   const t=i/290,angle=t*TAU*6.8,r=1.71*(1-t)+.10;
   const center=[Math.cos(angle)*r,.78+t*3.93+.055*Math.sin(3*angle),Math.sin(angle)*r];
   const size=i%5===0?.046:.021,color=bulbColors[i%4],threshold=.08+.84*t;
   ball(...center,size,color,threshold);
   halos.push(...center,...color,size+.004,0,0,threshold);
 }
 halos.push(0,5.04,0,...gold,.135,0,0,1);
 for(let i=0;i<68;i++){let t=fixed(),a=fixed()*TAU,r=(1-t)*1.69+.09;ball(Math.cos(a)*r,.74+t*3.96,Math.sin(a)*r,.05+fixed()*.064,i%3?red:gold,0)}
 for(let i=0;i<10;i++){let tip=j=>{let a=Math.PI/2+j*Math.PI/5,r=j%2?.144:.32;return [r*Math.cos(a),5.04+r*Math.sin(a),0]};tri([0,5.04,.095],tip(i),tip(i+1),i%2?gold:[1,.85,.43],1);tri([0,5.04,-.095],tip(i+1),tip(i),gold,1)}
 const fixedCount=vertices.length;
 let surfaceCount=0;
 function box(x,y,z,w,h,d,col){let layer=yy=>[[-1,-1],[-1,1],[1,1],[1,-1]].map(([a,b])=>[x+a*w/2,yy,z+b*d/2]);let top=layer(y+h);join(layer(y),top,col);tri(top[0],top[1],top[2],col);tri(top[0],top[2],top[3],col)}
 drawGifts=()=>{vertices.length=fixedCount;const placed=[];
 const colors=[red,[.06,.35,.29],[.72,.53,.31],[.61,.13,.22]];
 const count=7+Math.floor(rand()*3);
 for(let i=0;i<count;i++){
   const snow=i%2===0,w=.29+rand()*.27,h=.23+rand()*.33,d=.28+rand()*.23;
   const footprint=Math.hypot(w,d)/2;
   for(let attempt=0;attempt<80;attempt++){
     const angle=rand()*TAU;
     const radius=snow?2.05+rand()*.55:.53+rand()*.80;
     const x=radius*Math.cos(angle),z=radius*Math.sin(angle);
     if(placed.some(g=>Math.hypot(x-g.x,z-g.z)<footprint+g.footprint+.065))continue;
     placed.push({x,z,footprint});
     const y=terrainHeight(radius,angle)-(snow?.075+rand()*.045:.022);
     box(x,y,z,w,h,d,colors[Math.floor(rand()*colors.length)]);
     box(x,y-.001,z,.058,h+.009,d+.007,gold);
     box(x,y,z,w+.008,h+.015,.055,gold);
     for(const side of [-1,1])tri([x,y+h+.02,z],[x+side*.13,y+h+.135,z],[x+side*.14,y+h+.05,z+.025],gold);
     break;
   }
 }

 surfaceCount=vertices.length/10;
 vertices.push(...halos);
 gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW)};drawGifts();
 gl.enable(gl.DEPTH_TEST);return (sun,time)=>{gl.viewport(0,0,canvas.width,canvas.height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 let narrow=innerWidth<700,aspect=innerWidth/innerHeight;gl.uniform4f(u[0],yaw,pitch,dist,Math.min(narrow?2:2.6,aspect*3.8));gl.uniform4f(u[1],aspect,narrow?0:.24,clamp((sun+.12)*1.7,0,1)*(1-env.cloud*.55),focus);gl.uniform3f(u[2],Math.sin(env.az),Math.max(.12,sun),Math.cos(env.az));gl.uniform2f(u[3],time*.001,Math.min(.07,env.wind*.002));gl.uniform1f(u[4],lightLevel);gl.uniform1f(u[5],0);
 gl.uniform1i(u[6],1);
 gl.drawArrays(gl.TRIANGLES,0,terrainVertexCount);
 gl.uniform1i(u[6],0);
 gl.drawArrays(gl.TRIANGLES,terrainVertexCount,surfaceCount-terrainVertexCount);
 if(lightLevel>0){
   gl.uniform1f(u[5],canvas.height*4);
   gl.enable(gl.BLEND);
   gl.blendFunc(gl.ONE,gl.ONE);
   gl.depthMask(false);
   gl.drawArrays(gl.POINTS,surfaceCount,halos.length/10);
   gl.depthMask(true);
   gl.disable(gl.BLEND);
 }
 }
}
const render=gl?setup():null;if(!gl)el('info').textContent='浏览器需要启用 WebGL 才能显示立体树';
let prev=0,currentSun=null,lightLevel=0,ceremony=false;
let lightingStarted=0;
function startLighting(){lightLevel=0;ceremony=true;lightingStarted=performance.now()}
el('light').addEventListener('change',()=>{ceremony=false;lightLevel=0});
function frame(now){requestAnimationFrame(frame);if(now-prev<32)return;const elapsed=Math.min(now-prev,100);prev=now;const dpi=Math.min(devicePixelRatio,1.6);for(let c of [sky,canvas]){let w=Math.round(innerWidth*dpi),h=Math.round(innerHeight*dpi);if(c.width!==w||c.height!==h){c.width=w;c.height=h}}
 let target=({day:.78,dusk:.018,night:-.6})[el('light').value]??env.sun;currentSun=currentSun===null?target:currentSun+.06*(target-currentSun);if(ceremony){
   lightLevel=clamp((now-lightingStarted)/6500,0,1.32);
   // Hold the illuminated tree through the evening, then follow morning light.
   if(lightLevel>=1.32 && env.hourAngle<0)ceremony=false;
 }else{
   const goal=el('light').value==='dusk'?1.32:1.32*clamp((.10-target)/.15,0,1);
   lightLevel+=clamp(goal-lightLevel,-elapsed/4500,elapsed/6500);
 }
 ctx.setTransform(dpi,0,0,dpi,0,0);backdrop(currentSun,now);if(render)render(currentSun,now)}
requestAnimationFrame(frame);

