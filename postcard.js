'use strict';
const postcard=el('postcard'), photo=el('postcardPhoto'), credit=el('postcardCredit');
const usedPhotos=new Set();
const missingPhoto='哎呀，照片被麋鹿快递员搞丢了，换一个试试！';
const scenicTheme=/\b(streets?|roads?|avenues?|alleys?|cityscapes?|skylines?|panoramas?|landscapes?|mountains?|rivers?|lakes?|beaches?|gardens?|waterfronts?|squares?|parks?)\b|街道|街景|風景|风景|公園|公园|山景|海岸/i;
const unwantedTheme=/\b(portraits?|logos?|diagrams?|screenshots?|documents?)\b/i;
let activeGift, postcardRequest=0;

function isOtherCity(destination){
 const [,lat,lon]=destination;
 return cityKey(destination)!==place.value&&(!coords||Math.hypot(lat-coords[0],lon-coords[1])>.5);
}

const englishCities={
 香港:'Hong Kong',上海:'Shanghai',哈尔滨:'Harbin',赫尔辛基:'Helsinki',东京:'Tokyo',
 悉尼:'Sydney',奥克兰:'Auckland',檀香山:'Honolulu',洛杉矶:'Los Angeles',纽约:'New York',
 里约热内卢:'Rio de Janeiro',雷克雅未克:'Reykjavik',开普敦:'Cape Town',迪拜:'Dubai',孟买:'Mumbai'
};

function httpsLink(value){
 return typeof value==='string'&&value.startsWith('https://');
}

async function openverseCards(destination,theme){
 const name=englishCities[destination[0]]||destination[0];
 const params=new URLSearchParams({q:name+' '+theme,category:'photograph',license:'by,by-sa,cc0,pdm',page_size:'20'});
 const data=await json('https://api.openverse.org/v1/images/?'+params);
 return (data.results??[]).flatMap(item=>{
   const thumbnail=[item.thumbnail,item.url].find(httpsLink);
   if(!thumbnail||!httpsLink(item.foreign_landing_url)||!httpsLink(item.license_url)||
     !['by','by-sa','cc0','pdm'].includes(item.license))return [];
   const license={by:'CC BY','by-sa':'CC BY-SA',cc0:'CC0',pdm:'Public Domain Mark'}[item.license];
   const label=[item.title,...(item.tags??[]).map(tag=>tag.name)].join(' ');
   if(unwantedTheme.test(label))return [];
   return [{
     destination,thumb:thumbnail,alternate:httpsLink(item.url)?item.url:undefined,
     source:item.foreign_landing_url,title:item.title||name,
     artist:item.creator||'作者见原图',license:[license,item.license_version].filter(Boolean).join(' '),
     licenseUrl:item.license_url
   }];
 });
}

async function commonsCards(destination){
 const params=new URLSearchParams({
   origin:'*',action:'query',format:'json',formatversion:2,generator:'geosearch',
   ggscoord:destination[1]+'|'+destination[2],ggsradius:'6500',ggsnamespace:'6',ggslimit:'40',
   prop:'imageinfo|categories',cllimit:'20',clshow:'!hidden',
   iiprop:'url|mime|extmetadata',iiurlwidth:'800',
   iiextmetadatafilter:'Artist|LicenseShortName|LicenseUrl|ObjectName|ImageDescription'
 });
 const data=await json('https://commons.wikimedia.org/w/api.php?'+params);
 return (data.query?.pages??[]).flatMap(page=>{
   const info=page.imageinfo?.[0],meta=info?.extmetadata;
   if(!info||info.mime!=='image/jpeg'||!info.thumburl?.startsWith('https://upload.wikimedia.org/')||
     !info.descriptionurl?.startsWith('https://commons.wikimedia.org/'))return [];
   const title=plainMetadata(meta?.ObjectName?.value)||page.title.replace(/^File:|\.jpe?g$/gi,'');
   const theme=[title,plainMetadata(meta?.ImageDescription?.value),...(page.categories??[]).map(category=>category.title)].join(' ');
   const license=meta?.LicenseShortName?.value??'';
   if(!scenicTheme.test(theme)||unwantedTheme.test(theme)||!(/^(CC BY(?:-SA)? [1-4]\.\d|CC0(?: 1\.0)?|Public domain)$/i.test(license)))return [];
   return [{destination,thumb:info.thumburl,source:info.descriptionurl,title,
     artist:plainMetadata(meta?.Artist?.value)||'作者见原图',license,licenseUrl:meta?.LicenseUrl?.value}];
 });
}

function canLoadPhoto(url){
 return new Promise(resolve=>{
   const image=new Image();
   const finish=ok=>{clearTimeout(timer);image.onload=image.onerror=null;resolve(ok)};
   const timer=setTimeout(()=>finish(false),2400);
   image.onload=()=>finish(image.naturalWidth>0);
   image.onerror=()=>finish(false);
   image.src=url;
 });
}

async function firstUsablePhoto(cards){
 const options=cards.filter(card=>!usedPhotos.has(card.source));
 for(let attempt=0;attempt<3&&options.length;attempt++){
   const [card]=options.splice(Math.floor(rand()*options.length),1);
   for(const url of new Set([card.thumb,card.alternate].filter(Boolean))){
     if(await canLoadPhoto(url)&&!usedPhotos.has(card.source)){
       usedPhotos.add(card.source);
       return {...card,thumb:url};
     }
   }
 }
}

const archiveCards=localPostcards.map(({file,...card})=>({...card,thumb:'pic/'+file,local:true}));

async function archivePostcard(){
 const otherPlaces=archiveCards.filter(card=>isOtherCity(card.destination));
 const pool=otherPlaces.length?otherPlaces:archiveCards;
 const fresh=await firstUsablePhoto(pool);
 if(fresh)return fresh;
 const start=Math.floor(rand()*pool.length);
 for(let i=0;i<pool.length;i++){
   const card=pool[(start+i)%pool.length];
   if(await canLoadPhoto(card.thumb))return card;
 }
 throw Error('本地明信片不可用');
}

async function fetchPostcard(){
 if(ipLocation?.country==='CN'){
   return archivePostcard();
 }
 const pool=cities.filter(isOtherCity);
 const themes=['street','cityscape','landscape','waterfront'];
 for(let attempt=0;attempt<2&&pool.length;attempt++){
   const [destination]=pool.splice(Math.floor(rand()*pool.length),1);
   const theme=themes[Math.floor(rand()*themes.length)];
   for(const loadCards of [()=>openverseCards(destination,theme),()=>commonsCards(destination)]){
     try{
       const card=await firstUsablePhoto(await loadCards());
       if(card)return card;
     }catch(error){console.debug('明信片查询失败',error.message)}
   }
 }
 return archivePostcard();
}

function plainMetadata(value){
 return new DOMParser().parseFromString(value??'','text/html').body.textContent.trim();
}

async function openGift(gift){
 if(!gift)return;
 activeGift=gift;
 const request=++postcardRequest;
 const title=el('postcardTitle'), status=el('postcardStatus'), go=el('postcardVisit');
 title.textContent='城市明信片';
 status.textContent='正在寻找照片…';
 photo.hidden=credit.hidden=go.hidden=true;
 photo.removeAttribute('src');
 if(!postcard.open)postcard.showModal();
 try{
   gift.card??=fetchPostcard().catch(error=>{delete gift.card;throw error});
   const card=await gift.card;
   if(request!==postcardRequest||!postcard.open)return;
   const {destination,thumb,source:sourceUrl,title:name,artist,license,licenseUrl}=card;
   title.textContent='来自'+destination[0]+'的明信片';
   const source=document.createElement('a');
   source.href=sourceUrl;source.target='_blank';source.rel='noopener noreferrer';
   source.textContent=card.local?'馆藏原图':'原图与许可';
   const licenseLabel=document.createElement(httpsLink(licenseUrl)?'a':'span');
   licenseLabel.textContent=license;
   if(httpsLink(licenseUrl)){licenseLabel.href=licenseUrl;licenseLabel.target='_blank';licenseLabel.rel='noopener noreferrer'}
   credit.replaceChildren(name+' · '+artist+' · ',licenseLabel,card.changes?' · '+card.changes+' · ':' · ',source);
   credit.hidden=false;
   photo.alt=name;
   photo.onload=()=>{if(request===postcardRequest){photo.hidden=false;status.textContent=''}};
   photo.onerror=()=>{if(request===postcardRequest){delete gift.card;status.textContent=missingPhoto}};
   photo.src=thumb;
   go.textContent=card.local?'去这个地方':'去这座城市';
   go.hidden=false;
   go.onclick=()=>{
     if(!Array.from(place.options).some(option=>option.value===cityKey(destination))){
       const option=new Option(destination[0],cityKey(destination));
       option.dataset.zone=destination[3];
       place.add(option);
     }
     postcard.close();
     visit(destination,false);
   };
 }catch{
   if(request===postcardRequest&&postcard.open)status.textContent=missingPhoto;
 }
}

function nextGift(){
 const options=giftBoxes.filter(gift=>gift!==activeGift&&!gift.card);
 const available=options.length?options:giftBoxes.filter(gift=>gift!==activeGift);
 openGift(available[Math.floor(rand()*available.length)]??activeGift);
}

canvas.addEventListener('open-gift',event=>openGift(event.detail));
el('openGift').onclick=nextGift;
el('postcardNext').onclick=nextGift;
el('postcardClose').onclick=()=>postcard.close();
postcard.addEventListener('close',()=>{postcardRequest++});
