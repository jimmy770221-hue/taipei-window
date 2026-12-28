// 只管電腦版首頁和圖示：一律先抓網路最新版，沒網路才用上次存的。電視版（tv/）、音樂、天氣都不經過這裡。
const CACHE='window-shell-5';
const BASE=new URL('./',self.location).pathname;
const FILES=['','index.html','manifest.webmanifest','icon-192.png','icon-512.png','alarms.js','alarm/wake.mp3',
 ...['bg/day.jpg','bg/day_nosun.jpg','bg/night.jpg',...['cloud_still','stormcloud_still','fog_still','drizzle','heavy','medium','typhoon','hail','lightning'].map(n=>'fx/'+n+'.webp')].map(f=>'tv/'+f)].map(f=>BASE+f);
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))));});
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==self.location.origin||!FILES.includes(u.pathname))return;
  e.respondWith(fetch(u.href,{cache:'no-cache'}).then(r=>{
    if(r.ok){const copy=r.clone();caches.open(CACHE).then(c=>c.put(u.pathname,copy));}
    return r;
  }).catch(()=>caches.match(u.pathname).then(r=>r||Response.error())));
});
