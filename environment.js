'use strict';
let coords=null,city='',weather='',sunEvents=[],version=0;
const rad=Math.PI/180;
let clockFormat;
let ipLocation,ipLookup,deviceLocation;
const deviceZone=Intl.DateTimeFormat().resolvedOptions().timeZone;
const mainlandZone=zone=>['Asia/Shanghai','Asia/Urumqi','Asia/Chongqing','Asia/Harbin','Asia/Kashgar','PRC'].includes(zone);
let useLocalPhotoLibrary=mainlandZone(deviceZone);
const placeMenu=el('place');
const mainlandCities=document.createElement('optgroup');
mainlandCities.label='中国大陆城市与景区';
const addedRegions=new Set();
for(const card of localPostcards){
 if(!card.china||['香港','澳门','台湾'].includes(card.region)||addedRegions.has(card.region))continue;
 const [name,lat,lon,zone]=card.destination;
 const value=[lat,lon].join(',');
 let option=Array.from(placeMenu.options).find(option=>option.value===value);
 if(!option){
   option=new Option(card.region===name?name:card.region+' · '+name,value);
   mainlandCities.append(option);
 }
 option.dataset.zone=zone;
 option.dataset.mainland='true';
 addedRegions.add(card.region);
}
placeMenu.add(mainlandCities);
const skyClock=el('skyClock');
function fitSkyClock(){
 const viewport=document.documentElement;
 const width=viewport.clientWidth;
 const currentWidth=skyClock.getBoundingClientRect().width;
 if(!width||!currentWidth)return;
 const currentSize=parseFloat(getComputedStyle(skyClock).fontSize);
 // Leave progressively more side margin as the viewport widens.
 const coverage=.82+.165/(1+Math.pow(width/800,3));
 const fittedSize=currentSize*width*coverage/currentWidth;
 skyClock.style.fontSize=Math.min(fittedSize,viewport.clientHeight*.60)+'px';
}
function tick(){
 const now=new Date(), digits=clockFormat.format(now);
 skyClock.dateTime=now.toISOString();
 if(skyClock.textContent!==digits){
   skyClock.textContent=digits;
   fitSkyClock();
 }
}
window.addEventListener('resize',fitSkyClock);
function clockZone(zone){const options={hour:'2-digit',minute:'2-digit',hourCycle:'h23'};
 try{clockFormat=new Intl.DateTimeFormat('zh-CN',{...options,timeZone:zone})}catch{clockFormat=new Intl.DateTimeFormat('zh-CN',options)}tick()}
function solarAt(coords,now){
 if(!coords){const env={};env.hourAngle=(now.getHours()+now.getMinutes()/60+now.getSeconds()/3600-12)*Math.PI/12;env.sun=Math.cos(env.hourAngle);env.az=env.hourAngle+Math.PI;return env}
 const days=now.getTime()/86400000-10957.5;
 const anomaly=(357.5291+.98560028*days)*rad;
 const longitude=anomaly+(1.9148*Math.sin(anomaly)+.02*Math.sin(2*anomaly)+282.9372)*rad;
 const tilt=23.4397*rad,dec=Math.asin(Math.sin(longitude)*Math.sin(tilt)),ra=Math.atan2(Math.sin(longitude)*Math.cos(tilt),Math.cos(longitude));
 const hour=(280.16+360.9856235*days+coords[1])*rad-ra,lat=coords[0]*rad;
 const env={};env.hourAngle=Math.atan2(Math.sin(hour),Math.cos(hour));
 env.sun=Math.sin(lat)*Math.sin(dec)+Math.cos(lat)*Math.cos(dec)*Math.cos(hour);
 env.az=Math.atan2(Math.sin(hour),Math.cos(hour)*Math.sin(lat)-Math.tan(dec)*Math.cos(lat))+Math.PI;return env;
}
function sunPosition(){Object.assign(env,solarAt(coords,new Date()))}
function showSunCountdown(){
 const now=Date.now()/1000;
 const next=sunEvents.find(event=>event.time>now);
 if(!next){el('sceneSun').textContent='日照时间暂不可用';return}
 const minutes=Math.ceil((next.time-now)/60),hours=Math.floor(minutes/60);
 const duration=(hours?hours+'时':'')+(minutes%60||!hours?minutes%60+'分':'');
 el('sceneSun').textContent=duration+'后'+next.name ;
}
function status(){
 el('sceneRegion').textContent=city||(weather?'按设备时间':'正在定位…');
 el('sceneWeather').textContent=weather||'查询中…';
 el('locationHelp').hidden=Boolean(coords)||!weather;
 showSunCountdown();
}
async function json(url){let ac=new AbortController(),timer=setTimeout(()=>ac.abort(),6500);try{let response=await fetch(url,{signal:ac.signal,credentials:'omit'});if(!response.ok)throw Error(response.status);return await response.json()}finally{clearTimeout(timer)}}
async function queryIPLocation(){
 const endpoints=[
   ['https://ipapi.co/json/',data=>data],
   ['https://ipwho.is/?fields=success,city,latitude,longitude,timezone.id,country_code',data=>data],
   ['https://api.ipapi.is/',data=>data.location]
 ];
 for(const [endpoint,parse] of endpoints){
   try{
     const response=await json(endpoint),result=parse(response);
     if(!result||response.error||result.error||result.success===false)continue;
     const {latitude,longitude,timezone}=result;
     const country=result.country_code?.toUpperCase();
     const zone=typeof timezone==='string'?timezone:timezone?.id;
     if(!country||!Number.isFinite(latitude)||!Number.isFinite(longitude)
       ||Math.abs(latitude)>90||Math.abs(longitude)>180)continue;
     // A mainland device clock and an overseas IP can occur with a proxy.
     // Keep the scene unassigned until another provider agrees or the user chooses.
     if(mainlandZone(deviceZone)&&country!=='CN')continue;
     return {country,coords:[latitude,longitude],city:result.city||'当地',zone};
   }catch(error){
     console.debug('IP 定位请求失败',new URL(endpoint).hostname,error.message);
   }
 }
 throw Error('IP 地区无法确认');
}
async function locateByIP(){
 if(ipLocation)return ipLocation;
 ipLookup??=queryIPLocation().then(result=>{ipLocation=result;return result}).finally(()=>{ipLookup=null});
 return ipLookup;
}
function locateDevice(){
 if(deviceLocation)return Promise.resolve(deviceLocation);
 return new Promise((resolve,reject)=>{
   if(!navigator.geolocation){reject(Error('设备定位不可用'));return}
   navigator.geolocation.getCurrentPosition(({coords:position})=>{
     // City-level precision is enough for weather and local daylight.
     deviceLocation=[position.latitude,position.longitude].map(value=>Math.round(value*100)/100);
     resolve(deviceLocation);
   },reject,{enableHighAccuracy:false,timeout:8000,maximumAge:300000});
 });
}
async function refresh(){const ticket=++version,p=el('place');clockZone();coords=null;city='';weather='';sunEvents=[];Object.assign(env,{cloud:.15,wind:4,snow:0,rain:0});sunPosition();status();
 try{
 let zone;
 if(p.value==='auto'){
   const loc=await locateByIP();
   if(ticket!==version)return;
   coords=loc.coords;city=loc.city;zone=loc.zone;
   useLocalPhotoLibrary=loc.country==='CN';
 }else if(p.value==='device'){
   const location=await locateDevice();
   if(ticket!==version)return;
   coords=location;city='设备位置';
 }else{
   coords=p.value.split(',').map(Number);
   const selected=p.selectedOptions[0];
   city=selected.textContent;
   zone=selected.dataset.zone;
 }
 clockZone(zone);sunPosition();status();
 const params=new URLSearchParams({latitude:coords[0],longitude:coords[1],timezone:'auto',forecast_days:2,timeformat:'unixtime',daily:'sunrise,sunset',current:'cloud_cover,wind_speed_10m,rain,showers,snowfall,temperature_2m'});
 const data=await json('https://api.open-meteo.com/v1/forecast?'+params);if(ticket!==version)return;
 if(data.timezone){
   clockZone(data.timezone);
   if(p.value==='device')useLocalPhotoLibrary=mainlandZone(data.timezone);
 }
 const c=data.current;if(!c)throw Error('缺少当前天气数据');env.cloud=c.cloud_cover/100;env.wind=c.wind_speed_10m;env.snow=c.snowfall;env.rain=c.rain+c.showers;weather=env.snow?'降雪':env.rain?'有雨':env.cloud>.75?'阴天':env.cloud>.3?'多云':'晴朗';
 if(Number.isFinite(c.temperature_2m))weather+=' '+Math.round(c.temperature_2m)+'°C';
 sunEvents=['sunrise','sunset'].flatMap(key=>(data.daily?.[key]??[])
   .filter(Number.isFinite).map(time=>({time,name:key==='sunrise'?'日出':'日落'})))
   .sort((a,b)=>a.time-b.time);
 }catch{if(ticket!==version)return;weather=coords?'天气暂不可用':p.value==='device'?'设备定位不可用，请手动选城':'IP 地区待确认，请选城市或设备位置'}status()}
placeMenu.onchange=event=>{
 cancelLightingOverride();
 if(event?.isTrusted&&placeMenu.selectedOptions[0]?.dataset.mainland==='true')useLocalPhotoLibrary=true;
 refresh();
};
refresh();
setInterval(()=>{tick();sunPosition();showSunCountdown()},1000);
setInterval(()=>{if(placeMenu.value!=='device'||deviceLocation)refresh()},1800000);


