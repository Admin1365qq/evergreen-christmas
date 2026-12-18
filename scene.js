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
// Solar elevation (degrees), sky zenith, sky middle, horizon, far hills,
 // ambient daylight, star visibility, and the color of ambient scene light.
const skyStages=[
 [-18,[7,17,32],[17,34,54],[34,51,67],[35,51,63],.00,1,[.83,.91,1]],
 [-12,[12,24,48],[26,43,74],[53,68,100],[48,62,83],.045,.88,[.84,.91,1]],
 [-6,[27,40,77],[53,67,110],[128,102,132],[82,86,111],.16,.24,[.90,.92,1]],
 [-.833,[48,65,108],[131,116,147],[246,154,109],[145,113,124],.32,0,[1,.89,.76]],
 [0,[56,77,122],[149,132,150],[247,171,118],[150,126,131],.40,0,[1,.92,.80]],
 [6,[68,111,150],[159,183,194],[241,201,153],[151,158,159],.73,0,[1,.98,.91]],
 [15,[65,119,158],[151,193,215],[219,222,208],[138,166,171],.94,0,[1,1,1]],
 [45,[53,104,132],[144,190,207],[178,208,210],[130,160,166],1,0,[1,1,1]]
];
function smoothRange(from,to,value){
 const t=clamp((value-from)/(to-from),0,1);
 return t*t*(3-2*t);
}
function atmosphereAt(sun){
 const elevation=Math.asin(clamp(sun,-1,1))*180/Math.PI;
 const upper=skyStages.findIndex(stage=>stage[0]>elevation);
 const a=upper===0?skyStages[0]:upper<0?skyStages.at(-1):skyStages[upper-1];
 const b=upper<=0?a:skyStages[upper];
 const t=a===b?0:smoothRange(a[0],b[0],elevation);
 return {
   elevation,top:mix(a[1],b[1],t),middle:mix(a[2],b[2],t),
   horizon:mix(a[3],b[3],t),ridge:mix(a[4],b[4],t),
   daylight:a[5]+(b[5]-a[5])*t,stars:a[6]+(b[6]-a[6])*t,
   tint:mix(a[7],b[7],t)
 };
}
function backdrop(sun,now,atmosphere=atmosphereAt(sun)){
 const w=innerWidth,h=innerHeight;
 const {elevation,top,middle,horizon,ridge:ridgeColor,stars:starVisibility}=atmosphere;
 const color=rgb=>'rgb('+rgb.map(Math.round).join(',')+')';
 const grad=ctx.createLinearGradient(0,0,0,h);
 grad.addColorStop(0,color(top));
 grad.addColorStop(.43,color(middle));
 grad.addColorStop(.67,color(horizon));
 grad.addColorStop(1,color(mix(horizon,ridgeColor,.62)));
 ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
 const starStrength=starVisibility*(1-.55*env.cloud);
 if(starStrength>0)for(const [x,y,r] of stars){
   const pulse=.66+.34*Math.sin(now*(.00075+.0014*r)+x*97+y*19);
   ctx.fillStyle='rgba(255,236,205,'+starStrength*(.4+r*.6)*pulse+')';
   ctx.fillRect(x*w,y*h,1+r,1+r);
 }
 const solarVisibility=smoothRange(-3,1.3,elevation);
 if(solarVisibility>0){
   const mode=el('light').value;
   const angle=mode==='day'?-.40:mode==='dusk'?1.5:env.hourAngle;
   const x=w*(.5+.43*Math.sin(angle/2)),y=h*(.65-.55*sun);
   const radius=clamp(w*.016,10,22);
   const warm=1-smoothRange(0,15,elevation);
   const halo=ctx.createRadialGradient(x,y,0,x,y,radius*(5+2*warm));
   const sunlight=solarVisibility*(1-.55*env.cloud);
   const haloColor=mix([255,239,186],[255,160,100],warm).map(Math.round);
   const [r,g,b]=haloColor;
   halo.addColorStop(0,'rgba('+[r,g,b,sunlight*.72].join(',')+')');
   halo.addColorStop(1,'rgba('+[r,g,b,0].join(',')+')');
   ctx.fillStyle=halo;ctx.fillRect(x-radius*7,y-radius*7,radius*14,radius*14);
   ctx.globalAlpha=sunlight;
   ctx.fillStyle=color(mix([255,244,202],[255,190,119],warm));
   ctx.beginPath();ctx.arc(x,y,radius,0,TAU);ctx.fill();
   ctx.globalAlpha=1;
 }
 ridges.forEach((ridge,k)=>{
   ctx.beginPath();ctx.moveTo(0,h);
   ridge.forEach((v,i)=>ctx.lineTo(i*w/50,h*v));ctx.lineTo(w,h);
   ctx.fillStyle=color(ridgeColor.map((channel,i)=>Math.max(0,channel-k*(i===0?12:10))));
   ctx.fill();
 });
 if((env.snow&&!gl)||(env.rain&&snowStarted===null)){ctx.fillStyle='#eef9ff99';stars.forEach(([x,y,r])=>ctx.fillRect(((x+now*.000012)%1)*w,((y+now*(env.snow?.00009:.00042))%1)*h,1+r,env.snow?2:8))}
}
let yaw=.15,pitch=.12,dist=9,focus=2.35,drawGifts=()=>{};
let snowStarted=null;
const branchTipTransparency=.16; // 0 = fully opaque, 1 = transparent at the outermost tips.
const branchTipFadeStart=.80;
const snowPeakTime=20000;
const snowRefillTime=14500;
const snowReleaseSlots=8;
const snowStages=[[0,0],[5000,.064],[7000,.125],[8500,.25],[10000,.50],[snowPeakTime,1]];
const spiralRise=3.93,spiralTurns=6.8;
const maxBranchSnow=spiralRise/spiralTurns/3;
const snowBlanketDepth=maxBranchSnow*.38;
function snowCoverage(elapsed){
 if(elapsed<=0)return 0;
 if(elapsed>=snowPeakTime)return 1;
 const next=snowStages.findIndex(([time])=>time>elapsed);
 const [start,from]=snowStages[next-1],[end,to]=snowStages[next];
 const t=(elapsed-start)/(end-start),span=end-start;
 const left=snowStages[next-2],right=snowStages[next+1];
 const slope=(timeA,timeB,valueA,valueB)=>(valueB-valueA)/(timeB-timeA);
 const slopeBetween=slope(start,end,from,to);
 const tangent=(a,b)=>2*a*b/(a+b);
 const m0=left?tangent(slope(left[0],start,left[1],from),slopeBetween):0;
 const m1=right?tangent(slopeBetween,slope(end,right[0],to,right[1])):0;
 const smooth=t*t*(3-2*t);
 return from+(to-from)*smooth+span*t*(1-t)*(m0*(1-t)-m1*t);
}
el('snowButton').onclick=()=>{
 if(snowStarted===null)snowStarted=performance.now();
 el('snowButton').setAttribute('aria-pressed','true');
};
el('reset').onclick=()=>{
 yaw=.15;pitch=.12;dist=9;focus=2.35;
 snowStarted=null;
 el('snowButton').setAttribute('aria-pressed','false');
 el('light').value='auto';
 cancelLightingOverride();
};
const fingers=new Map();
let giftBoxes=[], tap=null;
function cameraScale(width,height){
 const aspect=width/height;
 return width<700?Math.min(2,aspect*2.9):Math.min(2.6,aspect*2.12);
}
function giftAt(clientX,clientY){
 const {left,top,width,height}=canvas.getBoundingClientRect();
 const scale=cameraScale(width,height);
 const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
 let hit=null,nearest=Infinity;
 for(const gift of giftBoxes){
   const {x,y,z,w,h,footprint}=gift;
   const horizontal=x*cy+z*sy, forward=z*cy-x*sy, vertical=y+h*.65-focus;
   const depth=dist-forward*cp-vertical*sp;
   if(depth<=.06||depth>=nearest)continue;
   const px=left+width*(1+(width<700?0:.24))/2+horizontal*scale*height/(2*depth);
   const py=top+height/2-(vertical*cp-forward*sp)*scale*height/(2*depth);
   const unit=scale*height/(2*depth);
   if(Math.abs(clientX-px)<=Math.max(11,footprint*unit)&&Math.abs(clientY-py)<=Math.max(11,(h*.7+w*.18)*unit)){
     hit=gift;nearest=depth;
   }
 }
 return hit;
}
function span(){let [a,b]=fingers.values();return Math.hypot(a[0]-b[0],a[1]-b[1])}
canvas.onpointerdown=e=>{tap=fingers.size===0?[e.clientX,e.clientY]:null;canvas.setPointerCapture(e.pointerId);fingers.set(e.pointerId,[e.clientX,e.clientY])};
canvas.onpointermove=e=>{let p=fingers.get(e.pointerId);if(!p)return;if(tap&&Math.hypot(e.clientX-tap[0],e.clientY-tap[1])>5)tap=null;let old=fingers.size===2?span():0;fingers.set(e.pointerId,[e.clientX,e.clientY]);if(old){dist=clamp(dist*old/Math.max(1,span()),1.55,16)}else{yaw+=(e.clientX-p[0])*.008;pitch=clamp(pitch+(e.clientY-p[1])*.004,-.32,1)}};
canvas.onpointercancel=e=>{tap=null;fingers.delete(e.pointerId)};
canvas.onpointerup=e=>{
 fingers.delete(e.pointerId);
 const tapped=tap&&Math.hypot(e.clientX-tap[0],e.clientY-tap[1])<=5;
 tap=null;
 if(tapped){
   const gift=giftAt(e.clientX,e.clientY);
   if(gift)canvas.dispatchEvent(new CustomEvent('open-gift',{detail:gift}));
 }
};
canvas.onwheel=e=>{e.preventDefault();dist=clamp(dist*Math.exp(clamp(e.deltaY,-200,200)*.0015),1.55,16) };
function setup(){
 const program=gl.createProgram();
 function shader(type,src){let s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));gl.attachShader(program,s)}
 shader(gl.VERTEX_SHADER,`attribute vec3 pos,col,norm;attribute float glow;uniform vec4 cam;uniform vec4 view;uniform mediump vec3 light;uniform vec2 wind;uniform float lights,innerLights;uniform mediump float haloScale;varying mediump vec3 c;varying mediump vec3 world;varying mediump vec2 boardUV;
 uniform mediump vec3 snowState;uniform vec4 snowRelease;uniform vec4 snowScars[8];
 varying mediump float snowAlpha,foliageOpacity;
 uniform vec2 branchTipFade;
 uniform mediump vec4 skyLight;
 void main(){
 boardUV=col.xy;world=pos;vec3 p=pos;
 foliageOpacity=1.;
 if(glow<0. && glow>-1. && col.g>col.r && col.g>col.b){
   float crownRadius=max(.18,1.91-.37*pos.y);
   float outerNeedles=smoothstep(branchTipFade.x,1.16,length(pos.xz)/crownRadius);
   foliageOpacity=1.-branchTipFade.y*outerNeedles;
 }
 float shed=0.;
 float surfaceWhitening=smoothstep(0.,.35,snowState.y);
 if(snowState.x!=2. && snowState.y>0.){
   float radius=length(pos.xz);
   float tip=smoothstep(.69,1.07,radius/max(.22,1.87-.36*pos.y));
   float crown=step(.68,pos.y)*(1.-step(4.86,pos.y))*(1.-step(1.97,radius));
   if(snowState.x==1.||snowState.x==3.)crown=max(0.,col.z);
   float distanceToTip=length(pos-snowRelease.xyz);
   float flex=exp(-12.*distanceToTip*distanceToTip)*exp(-3.8*snowRelease.w)*sin(22.*snowRelease.w);
   p.y-=crown*tip*(.078*snowState.y-.05*flex);
   if(snowState.x==1.||snowState.x==3.){
     for(int i=0;i<8;i++){
       vec4 scar=snowScars[i];
       float spot=length(pos-scar.xyz);
       float refill=smoothstep(2.8,14.5,scar.w);
       shed=max(shed,exp(-17.*spot*spot)*(1.-refill));
     }
     shed*=max(0.,col.z);
     float coverage=snowState.y*smoothstep(col.y,min(1.,col.y+.26),snowState.y);
     if(col.z<0.)coverage=smoothstep(.15,1.,snowState.y);
     if(col.z==0.)coverage=snowState.y;
     p.y-=norm.x*(1.-coverage*(1.-.47*shed));
   }
 }p.x+=sin(wind.x+p.y*1.4)*wind.y*pow(max(0.,p.y)/5.,2.);p.y-=view.w;
 float x=p.x*cos(cam.x)+p.z*sin(cam.x),z=p.z*cos(cam.x)-p.x*sin(cam.x);
 float y=p.y*cos(cam.y)-z*sin(cam.y);float depth=cam.z-z*cos(cam.y)-p.y*sin(cam.y);
 gl_Position=vec4(x*cam.w/view.x+view.y*depth,y*cam.w,depth*1.004-.12,depth);
 if(snowState.x==2.){
   gl_PointSize=clamp(snowState.z*cam.w*norm.x/max(.061,depth),1.,13.);
   snowAlpha=col.x;
   c=vec3(.67,.76,.87)*( .59+.41*view.z)*skyLight.rgb;
   return;
 }
 if(snowState.x==3.){
   snowAlpha=smoothstep(col.y*.20,.125+col.y*.16,snowState.y);
   float grain=sin(pos.x*91.+pos.z*53.)*sin(pos.y*127.+pos.z*67.)*.022;
   c=vec3(.78,.84,.91)*(.40+view.z*.43+norm.y*.21+grain)*skyLight.rgb;
   return;
 }
 if(snowState.x==1.){
   float opacity=smoothstep(col.y,min(1.,col.y+.30),snowState.y);
   if(col.z<0.)opacity=surfaceWhitening;
   if(col.z==0.)opacity=smoothstep(0.,.12,snowState.y);
   snowAlpha=col.x*opacity*(1.-.23*shed);
   c=vec3(.75,.82,.88)*(.55+view.z*.42)*skyLight.rgb;
   return;
 }
 float inner=smoothstep(0.,1.,innerLights);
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
 float diffuse=max(0.,dot(norm,normalize(light)));c=col*(.40+view.z*.32+diffuse*(.10+view.z*.66))*skyLight.rgb;
 if(glow==-2.){
   vec3 snowWhite=vec3(.78,.84,.91)*(.46+view.z*.40+diffuse*.14)*skyLight.rgb;
   c=mix(c,snowWhite,surfaceWhitening);
 }
 else if(glow<0.){
   if(col.g>col.r&&col.g>col.b){
     vec3 lit=c*(1.-.13*inner)+col*vec3(.47,.39,.34)*(-glow)*inner;
     float neutral=dot(lit,vec3(.24,.61,.15));
     c=mix(lit,vec3(neutral),.17*inner);
   }else{
     c+=col*vec3(1.06,.90,.70)*(-glow)*inner;
   }
 }
 if(glow>0.){
   vec3 emission=col*1.35+vec3(.22,.16,.10);
   c=mix(c*(smallBulb ? .18 : .42),emission*(smallBulb ? .48 : 1.),lit);
 }}`);
 shader(gl.FRAGMENT_SHADER,`precision mediump float;varying vec3 c;varying vec3 world;uniform mediump vec3 light;
 uniform mediump float haloScale;uniform bool terrain,board;
 varying mediump vec2 boardUV;uniform sampler2D boardTexture;
 uniform vec2 boardLighting;uniform vec3 boardGlowOrigin;
 uniform mediump vec3 snowState;varying mediump float snowAlpha,foliageOpacity;
 uniform mediump vec4 skyLight;
 void main(){
 if(snowState.x>0.){
   float alpha=snowAlpha;
   if(snowState.x==2.){
     vec2 point=gl_PointCoord*2.-1.;
     alpha*=1.-smoothstep(.55,1.,dot(point,point));
   }
   if(alpha<.01)discard;
   gl_FragColor=vec4(c,alpha);
   return;
 }
 if(board){
   vec2 uv=boardUV;
   if(!gl_FrontFacing)uv.x=1.-uv.x;
   vec3 normal=vec3(0.,0.,gl_FrontFacing ? 1. : -1.);
   float sunFacing=max(0.,dot(normal,normalize(light)));
   float daylight=boardLighting.x;
   float ambient=mix(.22,.78,daylight)+.26*daylight*sunFacing;
   // The lower branches cast a warm, diffuse pool of light onto the nearer edge.
   vec3 fromTree=world-boardGlowOrigin;
   float warmth=boardLighting.y*exp(-.53*dot(fromTree,fromTree));
   vec3 illumination=ambient*skyLight.rgb+warmth*vec3(.60,.43,.25);
   gl_FragColor=vec4(texture2D(boardTexture,uv).rgb*illumination,1.);
   return;
 }
 if(haloScale>0.){
   vec2 d=gl_PointCoord*2.-1.;
   float falloff=max(0.,1.-dot(d,d));
   gl_FragColor=vec4(c*falloff*falloff*falloff*.42,0.);
   return;
 }
 float shade=1.;if(terrain){vec2 dir=normalize(light.xz);float reach=1.6/max(.22,light.y);float t=clamp(-dot(world.xz,dir)/reach,0.,1.);float d=length(world.xz+dir*t*reach);shade=1.-(.38-.38*smoothstep(.12,1.45,d+t*.8))*(.25+.75*skyLight.a);}gl_FragColor=vec4(c*shade,foliageOpacity);}`);gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.useProgram(program);
 const loc=n=>gl.getUniformLocation(program,n),u=['cam','view','light','wind','lights','haloScale','terrain','board','boardTexture','boardLighting','boardGlowOrigin','snowState','snowRelease','snowScars[0]','branchTipFade','innerLights','skyLight'].map(loc);
 const boardImage=document.createElement('canvas');
 boardImage.width=768;
 boardImage.height=368;
 const boardCtx=boardImage.getContext('2d');
 const boardTexture=gl.createTexture();
 gl.activeTexture(gl.TEXTURE0);
 gl.bindTexture(gl.TEXTURE_2D,boardTexture);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 gl.uniform1i(u[8],0);
 const boardLines=['sceneRegion','sceneWeather','sceneSun'].map(el);
 const woodFace=document.createElement('canvas');
 woodFace.width=boardImage.width;woodFace.height=boardImage.height;
 const woodCtx=woodFace.getContext('2d');
 const lettering=document.createElement('canvas');
 lettering.width=boardImage.width;lettering.height=boardImage.height;
 const ink=lettering.getContext('2d');
 // Keep the texture stable as the weather and countdown change.
 for(const [row,base] of ['#d8ac79','#d4a673','#cfa16f'].entries()){
   const y=row*123;
   const paint=woodCtx.createLinearGradient(0,y,0,y+123);
   paint.addColorStop(0,'#b58152');paint.addColorStop(.12,base);
   paint.addColorStop(.62,'#dfb787');paint.addColorStop(1,'#ad784a');
   woodCtx.fillStyle=paint;woodCtx.fillRect(0,y,768,123);
   for(let strand=0;strand<47;strand++){
     const key=strand+row*47;
     const grainY=y+4+strand*2.47;
     woodCtx.beginPath();
     for(let x=0;x<=768;x+=16){
       const offset=Math.sin(x*.011+key*.65)*2.8+Math.sin(x*.024+key)*1.1;
       woodCtx.lineTo(x,grainY+offset);
     }
     woodCtx.strokeStyle=key%4===0?'#fff1c75a':'#73442929';
     woodCtx.lineWidth=key%9===0?1.7:.75;woodCtx.stroke();
   }
   woodCtx.fillStyle='#593c2b';
   if(row<2)woodCtx.fillRect(0,y+121,768,2);
 }
 for(const [x,y] of [[116,96],[643,280]]){
   woodCtx.save();woodCtx.translate(x,y);woodCtx.rotate(-.13);
   for(let loop=0;loop<5;loop++){
     woodCtx.beginPath();woodCtx.ellipse(0,0,8+loop*8,2+loop*1.4,0,0,TAU);
     woodCtx.strokeStyle=loop%2?'#98623965':'#71442956';woodCtx.stroke();
   }
   woodCtx.restore();
 }
 woodCtx.strokeStyle='#6f472e';woodCtx.lineWidth=9;woodCtx.strokeRect(4.5,4.5,759,359);
 woodCtx.strokeStyle='#efd0a2aa';woodCtx.lineWidth=2;woodCtx.strokeRect(10,10,748,348);
 for(const x of [30,738])for(const y of [25,343]){
   woodCtx.fillStyle='#4a3a2e';woodCtx.beginPath();woodCtx.arc(x,y,6,0,TAU);woodCtx.fill();
   woodCtx.fillStyle='#c7b19a';woodCtx.fillRect(x-3,y-2,6,1.5);
 }
 let lastBoardText;
 function updateBoard(){
   const lines=boardLines.map(item=>item.textContent);
   if(snowStarted!==null)lines[1]='降雪';
   const text=lines.join('\n');
   if(text===lastBoardText)return;
   lastBoardText=text;
   boardCtx.drawImage(woodFace,0,0);
   ink.clearRect(0,0,768,368);
   ink.textBaseline='middle';ink.textAlign='center';
   for(const [i,line] of lines.entries()){
     ink.font=(i===0?'900 86px':'700 68px')+' "Microsoft YaHei", SimHei, Arial, sans-serif';
     const y=63+i*123;
     ink.fillStyle='#49302094';ink.fillText(line,385,y+1,670);
     ink.fillStyle='#2d211a';ink.fillText(line,383,y,670);
   }
   ink.globalCompositeOperation='destination-out';
   ink.fillStyle='#0009';
   for(let fleck=0;fleck<580;fleck++){
     const x=(fleck*173.27)%768,y=(fleck*31.91)%368;
     ink.fillRect(x,y,1+fleck%4,.8+fleck%3*.6);
   }
   ink.globalCompositeOperation='source-over';
   boardCtx.drawImage(lettering,0,0);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,boardImage);
 }
 let vertices=[];const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
 for(const [i,name] of ['pos','col','norm','glow'].entries()){let a=gl.getAttribLocation(program,name);gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,i===3?1:3,gl.FLOAT,false,40,i*12)}
 function tri(a,b,c,color,g=0){let v=b.map((n,i)=>n-a[i]),w=c.map((n,i)=>n-a[i]),normal=[v[1]*w[2]-v[2]*w[1],v[2]*w[0]-v[0]*w[2],v[0]*w[1]-v[1]*w[0]],l=Math.hypot(...normal)||1;normal=normal.map(x=>x/l);for(let p of [a,b,c])vertices.push(...p,...color,...normal,g)}
 function ring(y,r,n,x=0,z=0){return Array.from({length:n},(_,i)=>[x+r*Math.cos(i*TAU/n),y,z+r*Math.sin(i*TAU/n)])}
 function join(a,b,col,tag=0){a.forEach((p,i)=>{let j=(i+1)%a.length;tri(p,b[i],b[j],col,tag);tri(p,b[j],a[j],col,tag)})}
 function ball(x,y,z,r,col,g){let rings=Array.from({length:7},(_,i)=>ring(y-r*Math.cos(i*Math.PI/6),r*Math.sin(i*Math.PI/6),9,x,z));for(let i=1;i<7;i++){if(!g)join(rings[i-1],rings[i],col,i>=5?-2:0);else rings[i].forEach((p,j)=>{let k=(j+1)%9;tri(rings[i-1][j],p,rings[i][k],col,g);tri(rings[i-1][j],rings[i][k],rings[i-1][k],col,g)})}}
 const brickStart=1.86,brickEnd=3.12,brickHeight=.035;
 const soilBands=[[0,-.18],[.55,-.175],[1.18,-.16],[1.48,-.13],[1.68,-.09],[brickStart,-.005]];
 function terrainHeight(radius){
   if(radius>=brickStart)return brickHeight;
   const upper=soilBands.findIndex(([r])=>r>=radius);
   if(upper<=0)return soilBands[0][1];
   const [r0,y0]=soilBands[upper-1],[r1,y1]=soilBands[upper];
   return y0+(y1-y0)*(radius-r0)/(r1-r0);
 }
 function annulus(inner,outer,colorForSegment){
   for(let i=0;i<inner.length;i++){
     const j=(i+1)%inner.length,color=colorForSegment(i);
     tri(inner[i],inner[j],outer[i],color);
     tri(inner[j],outer[j],outer[i],color);
   }
 }
 const soilRings=soilBands.map(([r,y])=>ring(y,r,128));
 for(let band=1;band<soilRings.length;band++){
   annulus(soilRings[band-1],soilRings[band],i=>{
     const tone=.5+.22*Math.sin(i*2.41+band*4)+.16*Math.cos(i*1.13-band);
     return mix([.24,.145,.085],[.43,.285,.16],tone);
   });
 }
 const mortar=[.37,.29,.24];
 annulus(ring(-.005,brickStart,128),ring(-.005,brickEnd,128),()=>mortar);
 join(ring(-.24,brickEnd,128),ring(-.005,brickEnd,128),[.34,.16,.12]);
 const courses=5;
 for(let row=0;row<courses;row++){
   const inner=brickStart+(brickEnd-brickStart)*row/courses;
   const outer=brickStart+(brickEnd-brickStart)*(row+1)/courses;
   const count=48+row*6,step=TAU/count;
   for(let brick=0;brick<count;brick++){
     const start=(brick+(row%2)*.5)*step+.004;
     const end=start+step-.008;
     const point=(r,a,y)=>[r*Math.cos(a),y,r*Math.sin(a)];
     const top=[point(inner+.008,start,brickHeight),point(inner+.008,end,brickHeight),
       point(outer-.008,end,brickHeight),point(outer-.008,start,brickHeight)];
     const tint=.5+.24*Math.sin(brick*4.73+row)+.20*Math.cos(brick*1.21+row*3);
     const color=mix([.36,.105,.07],[.68,.28,.19],tint);
     tri(top[0],top[1],top[2],color);
     tri(top[0],top[2],top[3],color);
     join(top.map(([x,,z])=>[x,-.005,z]),top,mix(color,[.20,.08,.05],.28));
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
 const branchSnow=[],snowTips=[],crownBranches=[];
 const particleCount=360,crumbCount=30;
 const particles=Array.from({length:particleCount},()=>[
   (rand()-.5)*12,rand()*8,(rand()-.5)*11,.58+rand()*1.06,.011+rand()*.032
 ]);
 const particleData=new Float32Array((particleCount+crumbCount)*10);
 let solidSnowStart=0,snowStartVertex=0,particleStartVertex=0;
 let release=null,nextRelease=0,lastSnowStart=null;
 const snowScars=[];
 const scarUniforms=new Float32Array(snowReleaseSlots*4);
 function snowVertex(point,height,opacity,threshold,type){
   return [point[0],point[1]+height,point[2],opacity,threshold,type,height,1,0,0];
 }
 function snowGrid(target,rows){
   for(let i=1;i<rows.length;i++){
     const a=rows[i-1],b=rows[i];
     for(let j=1;j<a.length;j++){
       target.push(...a[j-1],...a[j],...b[j-1],...a[j],...b[j],...b[j-1]);
     }
   }
 }
 function solidSnowCap(target,project,height,threshold,branch=0){
   // A square contact rim rolls into a rounded upper surface.
   const levels=[[0,0,1,.16],[0,1,1,.18],[.12,1,.93,.36],[.32,1,.80,.55],
     [.72,.99,.72,.73],[.91,.93,.62,.89],[1,.80,.58,1],[1,0,.58,1]];
   const perimeter=32;
   const rows=levels.map(([level,scale,squareMix,shade])=>Array.from({length:perimeter+1},(_,i)=>{
     const a=i*TAU/perimeter,cos=Math.cos(a),sin=Math.sin(a);
     const square=Math.max(Math.abs(cos),Math.abs(sin));
     const boxiness=branch?0:squareMix;
     const u=scale*(boxiness*cos/square+(1-boxiness)*Math.sign(cos)*Math.abs(cos)**.58);
     const v=scale*(boxiness*sin/square+(1-boxiness)*Math.sign(sin)*Math.abs(sin)**.58);
     const point=project(u,v);
     const exposure=branch?.72+.28*smoothOutward(u):1;
     const lift=height*level*exposure*(.97+.03*Math.sin(4.6*u+2*v));
     return [point[0],point[1]+lift,point[2],1,threshold,branch,lift,
       shade*(.94+.06*Math.cos(a-.75)),0,0];
   }));
   snowGrid(target,rows);
 }
 function smoothOutward(value){
   const t=clamp((value+1)/2,0,1);
   return t*t*(3-2*t);
 }
 function bridgeChance(layer){
   return .20+.30*clamp(layer/17,0,1);
 }
 function bridgeInnerSnow(anchors){
   for(const [index,anchor] of anchors.entries()){
     const {point,layer,length}=anchor;
     if(layer>=18)continue;
     // Stable per branch so short connections do not jump between snowfalls.
     const seed=Math.sin((index+1)*91.71+layer*13.23)*43758.5453;
     if(seed-Math.floor(seed)>=bridgeChance(layer))continue;
     let closest=null,closestDistance=Infinity;
     for(const other of anchors){
       if(other.layer!==layer+1)continue;
       const distance=Math.hypot(...point.map((value,i)=>other.point[i]-value));
       if(distance<closestDistance){closest=other;closestDistance=distance;}
     }
     if(!closest||closestDistance>Math.min(.42,.26+length*.10))continue;
     const [dx,dy,dz]=closest.point.map((value,i)=>value-point[i]);
     const horizontal=Math.hypot(dx,dz);
     if(horizontal<.02)continue;
     const width=.034+.018*Math.min(length,1.4);
     solidSnowCap(branchSnow,(u,v)=>{
       const t=(u+1)*.5;
       const spread=width*v*(1-.35*Math.sin(Math.PI*t));
       return [point[0]+dx*t-dz/horizontal*spread,
         point[1]+dy*t-.028*Math.sin(Math.PI*t),
         point[2]+dz*t+dx/horizontal*spread];
     },snowBlanketDepth*.69,.25,1);
   }
 }
 function snowLinkRoll(layer,index){
   const hash=Math.sin((layer+1)*127.1+(index+1)*311.7)*43758.5453;
   return hash-Math.floor(hash);
 }
 function selectTierSnowLinks(tier,layer){
   const count=tier.length;
   const isolated=new Set(tier.map((_,index)=>index));
   const mustStaySeparate=Math.ceil(count*.30);
   const linked=new Set();
   const candidates=tier.map((_,index)=>({index,roll:snowLinkRoll(layer,index)}))
     .filter(candidate=>candidate.roll<.70).sort((a,b)=>a.roll-b.roll);
   for(const {index} of candidates){
     const neighbor=(index+1)%count;
     const newlyJoined=Number(isolated.has(index))+Number(isolated.has(neighbor));
     if(isolated.size-newlyJoined<mustStaySeparate)continue;
     // Keep a run to at most three branches so the ring never reads as a wreath.
     if((linked.has((index+count-1)%count)&&linked.has((index+1)%count))||
       linked.has((index+count-1)%count)&&linked.has((index+count-2)%count)||
       linked.has((index+1)%count)&&linked.has((index+2)%count))continue;
     const a=tier[index].right,b=tier[neighbor].left;
     if(Math.hypot(a[0]-b[0],a[2]-b[2])>.34||Math.abs(a[1]-b[1])>.10)continue;
     linked.add(index);
     isolated.delete(index);
     isolated.delete(neighbor);
   }
   return linked;
 }
 function layTierSnowLinks(tier,layer){
   for(const index of selectTierSnowLinks(tier,layer)){
     const a=tier[index].right,b=tier[(index+1)%tier.length].left;
     const dx=b[0]-a[0],dz=b[2]-a[2],distance=Math.hypot(dx,dz);
     if(distance<.008)continue;
     solidSnowCap(branchSnow,(u,v)=>{
       const t=(u+1)*.5;
       const width=v*.072*(1-.27*Math.sin(t*Math.PI));
       return [a[0]+dx*t-dz/distance*width,a[1]+(b[1]-a[1])*t,
         a[2]+dz*t+dx/distance*width];
     },snowBlanketDepth*.91,.18,1);
   }
 }
 function bakeExposedSnow(){
   const anchors=[];
   for(let layer=0;layer<19;layer++){
     const branches=crownBranches.filter(branch=>branch.layer===layer);
     const tier=[];
     for(const [index,branch] of branches.entries()){
       const {L,pt,angle}=branch;
       const previous=branches[(index+branches.length-1)%branches.length];
       const next=branches[(index+1)%branches.length];
       const gap=Math.min((angle-previous.angle+TAU)%TAU,(next.angle-angle+TAU)%TAU);
       const inner=.68+.06*((index*11+layer)%9)/8;
       const outer=1.045+.05*((index*7+layer)%11)/10;
       const limit=Math.tan(gap*.39)*L;
       const threshold=.035+.14*((index*13+layer)%17)/16;
       const depth=snowBlanketDepth*(.98+.27*((index*5+layer)%11)/10);
       const halfWidth=(t,side)=>{
         // Two staggered banks of lateral shoots taper toward the tip.
         const phase=(t-.028*side)*11;
         const leafFan=.64+.36*Math.cos(phase*Math.PI)**2;
         const spread=(.11+.17*(1-t))*L+.022;
         return Math.min(spread*leafFan,t*limit);
       };
       const surface=(t,side)=>pt(t*L,side*halfWidth(t,Math.sign(side)),.051+.036*t);
       solidSnowCap(branchSnow,(u,v)=>{
         const t=inner+(u+1)*.5*(outer-inner);
         return surface(t,v);
       },depth,threshold,1);
       const linkT=inner+(outer-inner)*.48;
       tier.push({left:surface(linkT,-.69),right:surface(linkT,.69)});
       anchors.push({point:pt((inner*.65+outer*.35)*L,0,.065),layer,length:L});
       snowTips.push({point:pt((outer-.045)*L,0,.09+depth*.86),layer,
         capture:.88+.12*((index*19+layer*7)%17)/16,lastShed:-Infinity});
     }
     layTierSnowLinks(tier,layer);
   }
   bridgeInnerSnow(anchors);
 }
 function snowSlab(x,y,z,width,depth){
   const profile=[[-.52,0,0],[-.44,1,.97],[.44,1,.97],[.52,0,0]];
   snowGrid(vertices,profile.map(([u,h,a])=>profile.map(([v,k,b])=>
     snowVertex([x+u*width,y,z+v*depth],snowBlanketDepth*Math.min(h,k),Math.min(a,b),.025,0))));
 }
 function snowGround(){
   const profile=[[0,0,0],[.08,.22,.51],[.23,.98,.96],[.70,1,.98],[.93,.50,.71],[1,0,0]];
   snowGrid(vertices,profile.map(([fraction,height,opacity])=>Array.from({length:129},(_,i)=>{
     const angle=i*TAU/128;
     const radius=brickStart+(brickEnd-brickStart)*fraction;
     const ripple=.96+.035*Math.sin(angle*7)+.025*Math.cos(angle*11);
     return snowVertex([radius*Math.cos(angle),brickHeight+.003,radius*Math.sin(angle)],
       snowBlanketDepth*height*ripple,opacity,0,-1);
   })));
 }
 function drawSnow(amount,falling,time){
   if(!falling&&amount===0)return;
   if(amount>0){
     if(amount<.18){
       gl.enable(gl.BLEND);
       gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
     }
     gl.uniform3f(u[11],3,amount,0);
     gl.drawArrays(gl.TRIANGLES,solidSnowStart,snowStartVertex-solidSnowStart);
   }
   gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
   gl.depthMask(false);
   if(amount>0){
     gl.uniform3f(u[11],1,amount,0);
     gl.drawArrays(gl.TRIANGLES,snowStartVertex,particleStartVertex-snowStartVertex);
   }
   if(falling){
     let count=0;
     const push=(x,y,z,size,alpha)=>{
       const i=count++*10;
       particleData[i]=x;particleData[i+1]=y;particleData[i+2]=z;
       particleData[i+3]=alpha;particleData[i+6]=size;
     };
     const seconds=time*.001;
     for(const [x,phase,z,speed,size] of particles){
       const y=((phase-seconds*speed)%8+8)%8;
       push(x+Math.sin(seconds*.5+phase)*.24,y,z,size,.58+size*6);
     }
     if(release){
       const age=(time-release.time)*.001;
       for(const [vx,vy,vz,size] of release.chips){
         const y=release.point[1]+vy*age-1.85*age*age;
         if(y>.045)push(release.point[0]+vx*age,y,release.point[2]+vz*age,size,Math.max(0,.9-age*.35));
       }
     }
     gl.bufferSubData(gl.ARRAY_BUFFER,particleStartVertex*40,particleData.subarray(0,count*10));
     gl.uniform3f(u[11],2,amount,canvas.height*.80);
     gl.drawArrays(gl.POINTS,particleStartVertex,count);
   }
   gl.uniform3f(u[11],0,0,0);
   gl.depthMask(true);gl.disable(gl.BLEND);
 }
 for(let layer=0;layer<20;layer++){const y=.82+layer*.209;
 const len=1.78*(1-layer/21)*(layer<2?.87:1);
 const n=14-Math.floor(layer/3);
 for(let j=0;j<n;j++){let angle=(j/n+layer*.381)*TAU+fixed()*.12,cs=Math.cos(angle),sn=Math.sin(angle),L=len*(.89+.19*fixed());
 const droop=.075*L*clamp((15-layer)/12,0,1);
 const pt=(r,s,h)=>{
   const bend=Math.max(0,(r/L-.58)/.42);
   return [cs*r-sn*s,y+h-droop*bend*bend,sn*r+cs*s];
 };
 crownBranches.push({layer,L,angle,pt});
 for(let segment=0;segment<6;segment++){
   const from=segment*L/6,to=(segment+1)*L/6;
   const a=pt(from,-.035*(1-segment/6),0),b=pt(from,.035*(1-segment/6),.02);
   const c=pt(to,-.035*(1-(segment+1)/6),0),d=pt(to,.035*(1-(segment+1)/6),.016);
   tri(a,c,b,wood,-.38);tri(b,c,d,wood,-.38);
 }
 // Angled shoots cross between adjacent tiers while staying inside the main tips.
 if(layer>0){
   for(let index=0;index<4;index++){
     const phase=j*2.39996+layer*1.37+index*1.91;
     const start=L*(.40+.065*index);
     const direction=(index%2===0?1:-1)*(.57+.54*(.5+.5*Math.sin(phase)));
     const length=L*(.33+.06*Math.cos(phase));
     const rise=.13*Math.sin(phase)+.025;
     const shoot=(f,offset,height)=>pt(
       start+f*length*Math.cos(direction)-offset*Math.sin(direction),
       f*length*Math.sin(direction)+offset*Math.cos(direction),
       f*rise+height
     );
     tri(shoot(0,-.012,0),shoot(1,0,0),shoot(0,.012,.013),wood,-.66);
     for(let needle=0;needle<16;needle++){
       const f=needle/16;
       const tint=.5+.28*Math.sin(phase+needle*1.13);
       const green=mix([.032,.20,.13],[.16,.42,.265],tint);
       for(const side of [-1,1]){
         const spread=(.035+.035*L)*(1-f*.65);
         const height=.017+.026*Math.cos(phase+needle*.72+side);
         tri(shoot(f,-.009,0),shoot(f+.09,side*spread,height),shoot(f,.009,.01),green,-.72);
       }
     }
   }
 }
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
 bakeExposedSnow();
 const red=[.84,.095,.085],gold=[1,.69,.23];
 const bulbColors=[gold,[.98,.15,.12],[.12,.82,.58],[.24,.55,1]];
 for(let i=0;i<290;i++){
   const t=i/290,angle=t*TAU*spiralTurns,r=1.71*(1-t)+.10;
   const center=[Math.cos(angle)*r,.78+t*spiralRise+.055*Math.sin(3*angle),Math.sin(angle)*r];
   const size=i%5===0?.046:.021,color=bulbColors[i%4],threshold=.08+.84*t;
   ball(...center,size,color,threshold);
   halos.push(...center,...color,size+.004,0,0,threshold);
 }
 halos.push(0,5.04,0,...gold,.135,0,0,1);
 for(let i=0;i<68;i++){let t=fixed(),a=fixed()*TAU,r=(1-t)*1.69+.09;ball(Math.cos(a)*r,.74+t*3.96,Math.sin(a)*r,.05+fixed()*.064,i%3?red:gold,0)}
 for(let i=0;i<10;i++){let tip=j=>{let a=Math.PI/2+j*Math.PI/5,r=j%2?.144:.32;return [r*Math.cos(a),5.04+r*Math.sin(a),0]};tri([0,5.04,.095],tip(i),tip(i+1),i%2?gold:[1,.85,.43],1);tri([0,5.04,-.095],tip(i+1),tip(i),gold,1)}
 const boardX=2.52,boardZ=-.70,boardWidth=1.30;
 const boardBottom=1.60,boardTop=boardBottom+.72,boardHalfDepth=.065;
 const boardCorners=side=>[
   [boardX-boardWidth/2,boardBottom,boardZ+side*boardHalfDepth],
   [boardX+boardWidth/2,boardBottom,boardZ+side*boardHalfDepth],
   [boardX+boardWidth/2,boardTop,boardZ+side*boardHalfDepth],
   [boardX-boardWidth/2,boardTop,boardZ+side*boardHalfDepth]
 ];
 function box(x,y,z,w,h,d,col){let layer=yy=>[[-1,-1],[-1,1],[1,1],[1,-1]].map(([a,b])=>[x+a*w/2,yy,z+b*d/2]);let top=layer(y+h);join(layer(y),top,col);tri(top[0],top[1],top[2],col);tri(top[0],top[2],top[3],col)}
 box(boardX,brickHeight,boardZ,.12,boardBottom-brickHeight,.105,[.39,.25,.14]);
 // The textured faces close the board, leaving only the four wooden edges here.
 join(boardCorners(-1),boardCorners(1),[.53,.34,.20]);
 const fixedCount=vertices.length;
 let surfaceCount=0;
 const boardFaceVertices=12;
 function addBoardFaces(){
   // The color attribute holds texture coordinates during the board pass.
   const uv=[[0,1],[1,1],[1,0],[0,0]];
   for(const side of [1,-1]){
     const corners=boardCorners(side);
     for(const i of [0,1,2,0,2,3]){
       vertices.push(...corners[i],...uv[i],0,0,0,1,0);
     }
   }
 }
 drawGifts=()=>{vertices.length=fixedCount;const placed=[];giftBoxes=placed;
 const colors=[red,[.06,.35,.29],[.72,.53,.31],[.61,.13,.22]];
 const count=7+Math.floor(rand()*3);
 for(let i=0;i<count;i++){
   const onBricks=i%2===0,w=.29+rand()*.27,h=.23+rand()*.33,d=.28+rand()*.23;
   const footprint=Math.hypot(w,d)/2;
   for(let attempt=0;attempt<80;attempt++){
     const angle=rand()*TAU;
     const radius=onBricks?2.23+rand()*.48:.54+rand()*.55;
     const x=radius*Math.cos(angle),z=radius*Math.sin(angle);
     if(Math.abs(x-boardX)<boardWidth/2+footprint&&Math.abs(z-boardZ)<footprint+.17)continue;
     if(placed.some(g=>Math.hypot(x-g.x,z-g.z)<footprint+g.footprint+.065))continue;
     const y=terrainHeight(radius);
     placed.push({x,y,z,w,h,d,footprint});
     box(x,y,z,w,h,d,colors[Math.floor(rand()*colors.length)]);
     box(x,y-.001,z,.058,h+.009,d+.007,gold);
     box(x,y,z,w+.008,h+.015,.055,gold);
     for(const side of [-1,1])tri([x,y+h+.02,z],[x+side*.13,y+h+.135,z],[x+side*.14,y+h+.05,z+.025],gold);
     break;
   }
 }

 surfaceCount=vertices.length/10;
 addBoardFaces();
 vertices.push(...halos);
 solidSnowStart=vertices.length/10;
 for(const value of branchSnow)vertices.push(value);
 for(const gift of giftBoxes){
   solidSnowCap(vertices,(u,v)=>[gift.x+u*gift.w/2,gift.y+gift.h,gift.z+v*gift.d/2],
     snowBlanketDepth,.025);
 }
 snowStartVertex=vertices.length/10;
 snowSlab(boardX,boardTop+.006,boardZ,boardWidth,.16);
 snowGround();
 particleStartVertex=vertices.length/10;
 const mesh=new Float32Array(vertices.length+particleData.length);
 mesh.set(vertices);
 gl.bufferData(gl.ARRAY_BUFFER,mesh,gl.DYNAMIC_DRAW)};drawGifts();
 gl.enable(gl.DEPTH_TEST);return (sun,time,atmosphere=atmosphereAt(sun))=>{gl.viewport(0,0,canvas.width,canvas.height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 if(lastSnowStart!==snowStarted){
   lastSnowStart=snowStarted;
   release=null;
   snowScars.length=0;
   nextRelease=(snowStarted??0)+snowPeakTime+350;
   for(const tip of snowTips)tip.lastShed=-Infinity;
 }
 const snowAge=snowStarted===null?0:Math.max(0,time-snowStarted);
 const snowAmount=snowCoverage(snowAge);
 if(snowAmount===1&&time>=nextRelease){
   // Only saturated tips can shed. A tip that has just shed needs fresh snow first.
   const mature=snowTips.filter(tip=>{
     const replenishment=clamp((time-tip.lastShed)/snowRefillTime,0,1);
     return snowAmount*tip.capture*(.58+.42*replenishment)>=.91;
   });
   if(mature.length){
     const weights=mature.map(tip=>(20-tip.layer)**1.65);
     let roll=rand()*weights.reduce((sum,weight)=>sum+weight,0);
     const tip=mature.find((_,i)=>(roll-=weights[i])<0)??mature[0];
     tip.lastShed=time;
     snowScars.push({point:tip.point,time});
     release={point:tip.point,time,chips:Array.from({length:9},()=>[
       (rand()-.5)*.66,rand()*.25,(rand()-.5)*.66,.010+rand()*.023
     ])};
   }
   nextRelease=time+1900+rand()*1150;
 }
 while(snowScars.length&&time-snowScars[0].time>=snowRefillTime)snowScars.shift();
 for(let i=0;i<snowReleaseSlots;i++){
   const scar=snowScars[i];
   scarUniforms.set(scar?[...scar.point,(time-scar.time)*.001]:[0,0,0,30],i*4);
 }
 gl.uniform4fv(u[13],scarUniforms);
 const [rx,ry,rz]=release?.point??[0,0,0];
 gl.uniform4f(u[12],rx,ry,rz,release?(time-release.time)*.001:30);
 gl.uniform3f(u[11],0,snowAmount,0);
 const daylight=atmosphere.daylight*(1-env.cloud*.55);
 gl.uniform4f(u[16],...atmosphere.tint,daylight);
 let narrow=innerWidth<700,aspect=innerWidth/innerHeight;gl.uniform4f(u[0],yaw,pitch,dist,cameraScale(innerWidth,innerHeight));gl.uniform4f(u[1],aspect,narrow?0:.24,daylight,focus);gl.uniform3f(u[2],Math.sin(env.az)*Math.sqrt(Math.max(0,1-sun*sun)),
   Math.max(.02,sun),Math.cos(env.az)*Math.sqrt(Math.max(0,1-sun*sun)));gl.uniform2f(u[3],time*.001,Math.min(.07,env.wind*.002));gl.uniform1f(u[4],lightLevel);gl.uniform1f(u[15],innerLightLevel);gl.uniform1f(u[5],0);
 gl.uniform1i(u[6],1);
 gl.drawArrays(gl.TRIANGLES,0,terrainVertexCount);
 gl.uniform1i(u[6],0);
 gl.uniform2f(u[14],branchTipFadeStart,branchTipTransparency);
 gl.enable(gl.BLEND);
 gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
 gl.drawArrays(gl.TRIANGLES,terrainVertexCount,surfaceCount-terrainVertexCount);
 gl.disable(gl.BLEND);
 updateBoard();
 gl.uniform2f(u[9],daylight,Math.max(lightLevel,innerLightLevel*.55)*(1-daylight*.7));
 gl.uniform3f(u[10],boardX-.46,boardBottom+.915,boardZ-.92);
 gl.uniform1i(u[7],1);
 gl.drawArrays(gl.TRIANGLES,surfaceCount,boardFaceVertices);
 gl.uniform1i(u[7],0);
 if(lightLevel>0||innerLightLevel>0){
   gl.uniform1f(u[5],canvas.height*4);
   gl.enable(gl.BLEND);
   gl.blendFunc(gl.ONE,gl.ONE);
   gl.depthMask(false);
   gl.drawArrays(gl.POINTS,surfaceCount+boardFaceVertices,halos.length/10);
   gl.depthMask(true);
   gl.disable(gl.BLEND);
 }
 gl.uniform1f(u[5],0);
 drawSnow(snowAmount,snowStarted!==null||env.snow>0,time);
 }
}
const render=gl?setup():null;if(render)el('sceneRegion').parentElement.classList.add('in-world');
if(!gl){el('info').hidden=false;el('info').textContent='浏览器需要启用 WebGL 才能显示立体树'}
let prev=0,currentSun=null,lightLevel=0,innerLightLevel=0,ceremony=false;
const sunsetAltitude=-Math.sin(.833*Math.PI/180);
const twilightLightAltitude=.14;
const twilightFadeDuration=1400;
const spiralLightingDuration=6500;
const innerLightingDuration=2100;
let nightLighting=false,lightPhase='twilight',lightingStarted=0,fadeFrom=0;

function beginNightLighting(now){
 fadeFrom=innerLightLevel;
 lightLevel=0;
 lightingStarted=now;
 lightPhase=fadeFrom>.001?'fade':'spiral';
}
function startLighting(){
 ceremony=true;
 beginNightLighting(performance.now());
}
function cancelLightingOverride(){
 ceremony=false;
 nightLighting=false;
}
el('light').addEventListener('change',cancelLightingOverride);

function updateLighting(now,sun,mode,elapsed){
 // The sun decides when to switch stages. It never sets the spiral's progress.
 if(mode==='auto'){
   if(sun<=sunsetAltitude)nightLighting=true;
   else if(sun>=sunsetAltitude+.025)nightLighting=false;
 }
 if(ceremony&&lightPhase==='complete'&&mode==='auto'&&env.hourAngle<0&&sun>sunsetAltitude+.025){
   ceremony=false;
 }
 const shouldLight=ceremony||mode==='night'||(mode==='auto'&&nightLighting);
 if(!shouldLight){
   lightPhase='twilight';
   lightLevel=0;
   const evening=mode==='dusk'||(mode==='auto'&&env.hourAngle>=0);
   const targetInner=evening?clamp((twilightLightAltitude-sun)/(twilightLightAltitude-sunsetAltitude),0,1):0;
   innerLightLevel+=clamp(targetInner-innerLightLevel,-elapsed/twilightFadeDuration,elapsed/twilightFadeDuration);
   return;
 }
 if(lightPhase==='twilight')beginNightLighting(now);
 if(lightPhase==='fade'){
   const t=clamp((now-lightingStarted)/twilightFadeDuration,0,1);
   innerLightLevel=fadeFrom*(1-t*t*(3-2*t));
   if(t<1)return;
   innerLightLevel=0;
   lightingStarted+=twilightFadeDuration;
   lightPhase='spiral';
 }
 if(lightPhase==='spiral'){
   const clock=Math.max(0,now-lightingStarted);
   lightLevel=clamp(clock/spiralLightingDuration,0,1);
   innerLightLevel=clamp((clock-spiralLightingDuration)/innerLightingDuration,0,1);
   if(lightLevel===1&&innerLightLevel===1)lightPhase='complete';
 }
 if(lightPhase==='complete')lightLevel=innerLightLevel=1;
}
function frame(now){requestAnimationFrame(frame);if(now-prev<32)return;const elapsed=Math.min(now-prev,100);prev=now;const dpi=Math.min(devicePixelRatio,1.6);for(let c of [sky,canvas]){let w=Math.round(innerWidth*dpi),h=Math.round(innerHeight*dpi);if(c.width!==w||c.height!==h){c.width=w;c.height=h}}
 const mode=el('light').value;
 const target=({day:.78,dusk:.018,night:-.6})[mode]??env.sun;
 currentSun=currentSun===null?target:currentSun+.06*(target-currentSun);
 updateLighting(now,target,mode,elapsed);
 const atmosphere=atmosphereAt(currentSun);
 ctx.setTransform(dpi,0,0,dpi,0,0);backdrop(currentSun,now,atmosphere);if(render)render(currentSun,now,atmosphere)}
requestAnimationFrame(frame);

