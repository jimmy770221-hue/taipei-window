// 鬧鐘鈴聲：全部用程式即時合成，沒有版權問題。電腦版和電視版共用
(function(){
let ctx=null,out=null;
const list=[['bell','傳統鬧鈴'],['beep','電子嗶嗶'],['siren','警報聲'],['alert','警鈴聲'],['soft','溫和鐘聲']];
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
function buffer(id){return cache[id]||(cache[id]=new Promise(ok=>{const o=new OfflineAudioContext(1,Math.round(44100*LEN[id]),44100);make[id](o,o.destination,0);o.oncomplete=e=>ok(e.renderedBuffer);o.startRendering();}));}
let gen=0,src=null,previewT=0,cycle=0;
function silence(){gen++;clearTimeout(previewT);if(src){src.stop();src.disconnect();out.disconnect();src=out=null;}}
function loop(id){silence();const my=gen,c=audio();if(!make[id])id='bell';
 buffer(id).then(b=>{if(my!==gen)return;out=c.createGain();if(id==='soft'){out.gain.setValueAtTime(.05,c.currentTime);out.gain.linearRampToValueAtTime(.35,c.currentTime+30);}
  out.connect(c.destination);src=c.createBufferSource();src.buffer=b;src.loop=true;src.connect(out);src.start();});}
function stop(){clearInterval(cycle);cycle=0;silence();}
// 試聽 8 秒
function preview(id){stop();loop(id);previewT=setTimeout(silence,8000);}
const RING=300,REST=60;
// 正式響鈴：連續響 5 分鐘。repeat 時休息 60 秒再響，一直到呼叫 stop()
// tick(正在響, 休息剩幾秒) 每半秒呼叫一次；不重複時響完呼叫 end()
function start(id,repeat,tick,end){stop();const t0=Date.now();let on=null;
 const step=()=>{const s=(Date.now()-t0)/1000;if(!repeat&&s>=RING){stop();end();return;}
  const pos=s%(RING+REST),now=pos<RING;if(now!==on){on=now;now?loop(id):silence();}tick(now,now?0:Math.ceil(RING+REST-pos));};
 cycle=setInterval(step,500);step();}
window.WWAlarm={list,start,stop,preview,make,unlock:audio,name:id=>(list.find(x=>x[0]===id)||list[0])[1]};
})();
