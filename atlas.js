'use strict';
const cities=[
 ['香港',22.32,114.17,'Asia/Hong_Kong'],['上海',31.23,121.47,'Asia/Shanghai'],
 ['哈尔滨',45.8,126.53,'Asia/Shanghai'],['赫尔辛基',60.17,24.94,'Europe/Helsinki'],
 ['东京',35.7,139.7,'Asia/Tokyo'],['悉尼',-33.9,151.2,'Australia/Sydney'],
 ['奥克兰',-36.9,174.8,'Pacific/Auckland'],['檀香山',21.3,-157.9,'Pacific/Honolulu'],
 ['洛杉矶',34.1,-118.2,'America/Los_Angeles'],['纽约',40.7,-74,'America/New_York'],
 ['里约热内卢',-22.9,-43.2,'America/Sao_Paulo'],['雷克雅未克',64.1,-21.9,'Atlantic/Reykjavik'],
 ['开普敦',-33.9,18.4,'Africa/Johannesburg'],['迪拜',25.2,55.3,'Asia/Dubai'],['孟买',19.1,72.9,'Asia/Kolkata']
];
const continents=[
 [[-168,66],[-145,71],[-108,69],[-95,76],[-60,65],[-55,48],[-77,40],[-81,25],[-94,29],[-89,18],[-77,8],[-86,10],[-106,22],[-123,38],[-130,54]],
 [[-81,10],[-62,12],[-35,-5],[-43,-22],[-57,-38],[-68,-55],[-75,-44],[-70,-18]],
 [[-73,80],[-20,82],[-44,59],[-53,61]],
 [[-10,36],[-9,44],[6,51],[5,59],[26,71],[43,66],[74,73],[105,77],[178,65],[158,52],[138,47],[122,31],[106,21],[105,9],[96,19],[80,8],[69,23],[53,26],[44,13],[35,30],[23,40],[10,44]],
 [[-17,15],[-9,34],[10,37],[33,31],[43,12],[51,11],[41,-5],[33,-28],[19,-35],[12,-18],[9,2],[-5,5]],
 [[113,-22],[128,-12],[139,-17],[145,-11],[153,-28],[145,-39],[130,-32],[115,-34]]
];
const map=el('map'), atlas=el('atlas'), place=el('place');
function mapPoint(lat,lon){return [(lon+180)*2,(90-lat)*2]}
function cityKey(c){return c.slice(1,3).join(',')}
for(const c of cities){
 const key=cityKey(c);
 let option=Array.from(place.options).find(o=>o.value===key);
 if(!option){option=new Option(c[0],key);place.add(option)}
 option.dataset.zone=c[3];el('mapCity').add(new Option(c[0],key));
}
function paintMap(){
 const pen=map.getContext('2d'),now=new Date();pen.fillStyle='#365969';pen.fillRect(0,0,720,360);
 pen.fillStyle='#78978b';for(const outline of continents){pen.beginPath();outline.forEach(([x,y],i)=>pen[i?'lineTo':'moveTo'](...mapPoint(y,x)));pen.fill()}
 for(let y=0;y<360;y+=6)for(let x=0;x<720;x+=6){let sun=solarAt([90-(y+3)/2,(x+3)/2-180],now).sun;
 if(sun<.06){pen.fillStyle=sun>-.055?'rgba(240,182,108,.48)':'rgba(5,17,40,.65)';pen.fillRect(x,y,6,6)}}
 for(const c of cities){let [x,y]=mapPoint(c[1],c[2]);pen.beginPath();pen.arc(x,y,4.6,0,TAU);pen.fillStyle=place.value===cityKey(c)?'#fff':'#ffd582';pen.fill();pen.strokeStyle='#493e32';pen.stroke()}
}
function visit(c,chasing){
 place.value=cityKey(c);el('light').value='auto';place.onchange();if(chasing)startLighting();atlas.close();
}
el('mapOpen').onclick=()=>{el('mapCity').value='';atlas.showModal();paintMap()};
el('closeMap').onclick=()=>atlas.close();
el('mapCity').onchange=e=>{let c=cities.find(c=>cityKey(c)===e.target.value);if(c)visit(c,false)};
map.onclick=e=>{const rect=map.getBoundingClientRect(),x=(e.clientX-rect.left)*720/rect.width,y=(e.clientY-rect.top)*360/rect.height;
 const hits=cities.map(c=>{let p=mapPoint(c[1],c[2]);return {c,d:Math.hypot(x-p[0],y-p[1])}}).sort((a,b)=>a.d-b.d);if(hits[0].d<16)visit(hits[0].c,false)};
el('chase').onclick=()=>{const now=new Date();const ranked=cities.map(c=>{let s=solarAt(c.slice(1,3),now);return {c,score:Math.abs(s.sun+.0145)+(s.hourAngle<0?2:0)}});ranked.sort((a,b)=>a.score-b.score);visit(ranked[0].c,true)};
setInterval(()=>{if(atlas.open)paintMap()},60000);
