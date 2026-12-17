'use strict';
let coords=null,city='',weather='',riseSet='',version=0;
const rad=Math.PI/180;
let clockFormat;
let ipLocation;
function tick(){const now=new Date();el('skyClock').dateTime=now.toISOString();el('skyClock').textContent=clockFormat.format(now)}
function clockZone(zone){const options={hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'};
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
function status(){if(gl)el('info').textContent=[city||'设备时间',weather,riseSet].filter(Boolean).join(' · ')}
async function json(url){let ac=new AbortController(),timer=setTimeout(()=>ac.abort(),6500);try{let response=await fetch(url,{signal:ac.signal,credentials:'omit'});if(!response.ok)throw Error(response.status);return await response.json()}finally{clearTimeout(timer)}}
async function locateByIP(){
 if(ipLocation)return ipLocation;
 const endpoints=['https://ipapi.co/json/','https://ipwho.is/?fields=success,city,latitude,longitude,timezone.id'];
 for(const endpoint of endpoints){
   try{
     const result=await json(endpoint);
     const {latitude,longitude,timezone}=result;
     if(result.error||result.success===false||!Number.isFinite(latitude)||!Number.isFinite(longitude)
       ||Math.abs(latitude)>90||Math.abs(longitude)>180)continue;
     ipLocation={coords:[latitude,longitude],city:result.city||'当地',zone:typeof timezone==='string'?timezone:timezone?.id};
     return ipLocation;
   }catch(error){
     console.debug('IP 定位请求失败',new URL(endpoint).hostname,error.message);
   }
 }
 throw Error('IP 定位服务均不可用');
}
async function refresh(){const ticket=++version,p=el('place');clockZone();coords=null;city='';weather='';riseSet='';Object.assign(env,{cloud:.15,wind:4,snow:0,rain:0});sunPosition();status();
 try{if(p.value==='auto'){let loc=await locateByIP();if(ticket!==version)return;coords=loc.coords;env.zone=loc.zone;city=loc.city}else{coords=p.value.split(',').map(Number);city=p.selectedOptions[0].textContent}
 clockZone(p.value==='auto'?env.zone:p.selectedOptions[0].dataset.zone||({'22.32,114.17':'Asia/Hong_Kong','31.23,121.47':'Asia/Shanghai','45.8,126.53':'Asia/Shanghai','60.17,24.94':'Europe/Helsinki'})[p.value]);sunPosition();status();
 const params=new URLSearchParams({latitude:coords[0],longitude:coords[1],timezone:'auto',forecast_days:1,daily:'sunrise,sunset',current:'cloud_cover,wind_speed_10m,rain,showers,snowfall'});
 const data=await json('https://api.open-meteo.com/v1/forecast?'+params);if(ticket!==version)return;
 if(data.timezone)clockZone(data.timezone);
 const c=data.current;env.cloud=c.cloud_cover/100;env.wind=c.wind_speed_10m;env.snow=c.snowfall;env.rain=c.rain+c.showers;weather=env.snow?'降雪':env.rain?'有雨':env.cloud>.75?'阴天':env.cloud>.3?'多云':'晴朗';
 const rise=data.daily.sunrise[0],set=data.daily.sunset[0];if(rise&&set)riseSet='日出 '+rise.slice(11,16)+' / 日落 '+set.slice(11,16);
 }catch{if(ticket!==version)return;weather=coords?'天气暂不可用':'定位暂不可用，可手动选城市'}status()}
el('place').onchange=()=>{ceremony=false;refresh()};refresh();setInterval(()=>{tick();sunPosition()},1000);setInterval(refresh,1800000);

