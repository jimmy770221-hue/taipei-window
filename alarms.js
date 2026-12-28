// 鬧鐘鈴聲：全部用程式即時合成，沒有版權問題。電腦版和電視版共用
(function(){
let ctx=null,out=null;
const list=[['bell','傳統鬧鈴'],['beep','電子嗶嗶'],['siren','警報聲'],['alert','警鈴聲'],['soft','溫和鐘聲'],['wake','起床（我的錄音）']];
// 錄音鈴聲：檔案在本檔旁的 alarm/。開頁就先下載；讀不到或太久時改響傳統鬧鈴，不能沒聲音
const REC={wake:'alarm/wake.mp3'},BASE=document.currentScript.src,data={};
function load(id){return data[id]||(data[id]=fetch(new URL(REC[id],BASE)).then(r=>{if(!r.ok)throw 0;return r.arrayBuffer();}).catch(e=>{delete data[id];throw e;}));}
Object.keys(REC).forEach(id=>load(id).catch(()=>{}));
function audio(){ctx=ctx||new (window.AudioContext||window.webkitAudioContext)();if(ctx.state==='suspended')ctx.resume();return ctx;}
// 一個聲音：波形、頻率、開始秒、長度秒、音量
function tone(c,dest,type,f,at,len,vol){const o=c.createOscillator(),g=c.createGain();o.type=type;o.frequency.value=f;
 g.gain.setValueAtTime(0,at);g.gain.linearRampToValueAtTime(vol,at+.004);g.gain.setValueAtTime(vol,at+len-.008);g.gain.linearRampToValueAtTime(0,at+len);
 o.connect(g);g.connect(dest);o.start(at);o.stop(at+len);return o;}
// 每種鈴聲先算出一小段，再無縫循環播放
const make={
 // 老式雙鈴鬧鐘：小槌快速來回敲兩個鈴
 bell(c,d,t){for(let i=0;i<72;i++){const at=t+i*.042,f=i%2?1.12:1;tone(c,d,'square',2050*f,at,.04,.4);tone(c,d,'square',3150*f,at,.04,.3);tone(c,d,'triangle',5200*f,at,.04,.25);}},
 // 電子鐘：嗶嗶嗶嗶
 beep(c,d,t){for(let k=0;k<5;k++)for(let i=0;i<4;i++){const at=t+k*.6+i*.11;tone(c,d,'square',2800,at,.075,.6);tone(c,d,'square',1400,at,.075,.35);}},
 // 警報器：音高一直上下掃
 siren(c,d,t){[['sawtooth',600,.55],['square',606,.4]].forEach(([type,f,v])=>{const o=tone(c,d,type,f,t,3,v),p=o.frequency;p.setValueAtTime(f,t);
  for(let i=0;i<3;i++){p.linearRampToValueAtTime(f*8/3,t+i+.5);p.linearRampToValueAtTime(f,t+i+1);}});},
 // 警鈴：緊急連續「鈴鈴鈴」
 alert(c,d,t){for(let i=0;i<100;i++){const at=t+i*.03,v=i%2?.55:1;tone(c,d,'square',950,at,.028,.4*v);tone(c,d,'square',1480,at,.028,.35*v);tone(c,d,'sawtooth',2630,at,.028,.25*v);}},
 soft(c,d,t){[523.25,659.25,783.99,1046.5].forEach((f,i)=>{const at=t+i*.28,o=c.createOscillator(),g=c.createGain();o.frequency.value=f;
  g.gain.setValueAtTime(0,at);g.gain.linearRampToValueAtTime(1,at+.02);g.gain.exponentialRampToValueAtTime(.001,at+1.5);o.connect(g);g.connect(d);o.start(at);o.stop(at+1.55);});}
};
const LEN={bell:72*.042,beep:3,siren:3,alert:3,soft:2.4},cache={};
function record(id){const got=load(id).then(b=>new Promise((ok,no)=>audio().decodeAudioData(b.slice(0),ok,no)));
 return new Promise(ok=>{const t=setTimeout(()=>ok(buffer('bell')),5000);got.then(b=>{clearTimeout(t);cache[id]=Promise.resolve(b);ok(b);},()=>{clearTimeout(t);ok(buffer('bell'));});});}
function buffer(id){if(REC[id])return cache[id]||record(id);return cache[id]||(cache[id]=new Promise(ok=>{const o=new OfflineAudioContext(1,Math.round(44100*LEN[id]),44100);make[id](o,o.destination,0);o.oncomplete=e=>ok(e.renderedBuffer);o.startRendering();}));}
let gen=0,src=null,master=null,previewT=0,cycle=0,level=1,previewing=false;
// 鬧鐘音量（和背景音樂分開），10%～100%
function setVolume(v){v=+v;if(!(v>=.1))v=.1;level=Math.min(1,v);if(master)master.gain.value=level;return level;}
function mark(v){if(previewing===v)return;previewing=v;if(api.onpreview)api.onpreview(v);}
function silence(){gen++;clearTimeout(previewT);if(src){src.stop();src.disconnect();out.disconnect();master.disconnect();src=out=master=null;}mark(false);}
function loop(id){silence();const my=gen,c=audio();if(!make[id]&&!REC[id])id='bell';
 buffer(id).then(b=>{if(my!==gen)return;out=c.createGain();if(id==='soft'){out.gain.setValueAtTime(.05,c.currentTime);out.gain.linearRampToValueAtTime(.35,c.currentTime+30);}
  master=c.createGain();master.gain.value=level;out.connect(master);master.connect(c.destination);src=c.createBufferSource();src.buffer=b;src.loop=true;src.connect(out);src.start();});}
function stop(){clearInterval(cycle);cycle=0;silence();}
// 試聽 8 秒
function preview(id){stop();loop(id);mark(true);previewT=setTimeout(silence,8000);}
// 只停試聽，不會停掉正在響的鬧鐘
function stopPreview(){if(previewing)silence();}
const RING=300,REST=60;
// 正式響鈴：連續響 5 分鐘。repeat 時休息 60 秒再響，一直到呼叫 stop()
// tick(正在響, 休息剩幾秒) 每半秒呼叫一次；不重複時響完呼叫 end()
function start(id,repeat,tick,end){stop();const t0=Date.now();let on=null;
 const step=()=>{const s=(Date.now()-t0)/1000;if(!repeat&&s>=RING){stop();end();return;}
  const pos=s%(RING+REST),now=pos<RING;if(now!==on){on=now;now?loop(id):silence();}tick(now,now?0:Math.ceil(RING+REST-pos));};
 cycle=setInterval(step,500);step();}
const TIME=/^([01]\d|2[0-3]):[0-5]\d$/;
const cleanDays=v=>[0,1,2,3,4,5,6].filter(d=>Array.isArray(v)&&v.includes(d));
// 今天這個時間已經過了（含這一分鐘），今天就不響
function passed(time){const d=new Date(Date.now()+8*3600e3),[h,mm]=time.split(':');return d.getUTCHours()*60+d.getUTCMinutes()>=+h*60+ +mm?d.toISOString().slice(0,10):'';}
// 手機遙控改鬧鐘清單（電腦版、電視版共用）。有改到回傳 true
function edit(m,alarms){
 if(m.do==='alarmAdd'){
  if(!TIME.test(m.time)||alarms.length>=20)return false;
  const days=cleanDays(m.days);
  alarms.push({time:m.time,days,on:true,done:passed(m.time)});return true;}
 if(m.do!=='alarmToggle'&&m.do!=='alarmDel'&&m.do!=='alarmSet')return false;
 const a=alarms[m.i];if(!a||a.time!==m.time)return false;
 if(m.do==='alarmDel')alarms.splice(m.i,1);
 else if(m.do==='alarmSet'){if(!TIME.test(m.newTime))return false;Object.assign(a,{time:m.newTime,days:cleanDays(m.days),on:true,done:passed(m.newTime)});}
 else{a.on=!!m.on;a.done='';}
 return true;
}
const api=window.WWAlarm={edit,passed,list,start,stop,preview,stopPreview,setVolume,previewing:()=>previewing,make,unlock:audio,name:id=>(list.find(x=>x[0]===id)||list[0])[1]};
})();
