// 台北落地窗遙控連線：公開 MQTT 中繼 + 配對碼加密（AES-GCM）。電腦版與遙控網頁共用。
const WWLink=(()=>{
 const BROKER=window.WW_BROKER||'wss://broker.emqx.io:8084/mqtt';
 const ABC='abcdefghjkmnpqrstuvwxyz23456789';
 const enc=new TextEncoder(),dec=new TextDecoder();
 const newCode=()=>[...crypto.getRandomValues(new Uint8Array(20))].map(n=>ABC[n%ABC.length]).join('');
 const valid=c=>/^[a-z0-9]{20}$/.test(c||'');
 const sha=async t=>new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(t)));
 const str=s=>{const b=enc.encode(s);return [b.length>>8,b.length&255,...b];};
 function packet(head,body){const len=[];let n=body.length;do{let d=n%128;n=n/128|0;if(n)d|=128;len.push(d);}while(n);
  const p=new Uint8Array(1+len.length+body.length);p[0]=head;p.set(len,1);p.set(body,1+len.length);return p;}
 // send 傳給另一端；onMessage 收另一端的訊息；onStatus 回報中繼站是否連上
 async function open(code,role,onMessage,onStatus){
  const key=await crypto.subtle.importKey('raw',await sha('key:'+code),'AES-GCM',false,['encrypt','decrypt']);
  const room='tpwin/'+[...await sha('room:'+code)].slice(0,12).map(b=>b.toString(16).padStart(2,'0')).join('');
  const mine=room+(role==='screen'?'/cmd':'/state'),out=room+(role==='screen'?'/state':'/cmd');
  const seen=new Map();
  let ws,buf=new Uint8Array(0),ping,retry,closed=false,ready=false;
  const status=v=>{ready=v;onStatus&&onStatus(v);};
  async function receive(data){
   try{
    const m=JSON.parse(dec.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:data.slice(0,12)},key,data.slice(12))));
    // 超過 5 分鐘或重複的訊息不理（防止被人重送）
    const now=Date.now();if(Math.abs(now-m.at)>5*60e3||seen.has(m.id))return;
    seen.set(m.id,now);seen.forEach((t,id)=>{if(now-t>10*60e3)seen.delete(id);});
    onMessage(m.body);
   }catch(e){}
  }
  function handle(type,body){
   if(type===2){if(body[1]!==0){ws.close();return;}ws.send(packet(0x82,[0,1,...str(mine),0]));}
   else if(type===9)status(true);
   else if(type===3){const n=body[0]*256+body[1];if(dec.decode(body.slice(2,2+n))===mine)receive(body.slice(2+n));}
  }
  function feed(chunk){
   const all=new Uint8Array(buf.length+chunk.length);all.set(buf);all.set(chunk,buf.length);buf=all;
   for(;;){let len=0,mul=1,i=1,d;
    do{if(i>=buf.length)return;d=buf[i++];len+=(d&127)*mul;mul*=128;}while(d&128&&i<5);
    if(len>65536){ws.close();return;}
    if(buf.length<i+len)return;
    handle(buf[0]>>4,buf.slice(i,i+len));buf=buf.slice(i+len);}
  }
  function connect(){
   buf=new Uint8Array(0);ws=new WebSocket(BROKER,'mqtt');ws.binaryType='arraybuffer';
   ws.onopen=()=>{ws.send(packet(0x10,[...str('MQTT'),4,2,0,60,...str('tpw'+newCode().slice(0,16))]));
    ping=setInterval(()=>{if(ws.readyState===1)ws.send(new Uint8Array([0xc0,0]));},25e3);};
   ws.onmessage=e=>feed(new Uint8Array(e.data));
   ws.onclose=()=>{clearInterval(ping);status(false);if(!closed)retry=setTimeout(connect,3000);};
   ws.onerror=()=>{};
  }
  connect();
  return {
   async send(body){
    if(!ready||ws.readyState!==1)return false;
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const data=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,enc.encode(JSON.stringify({at:Date.now(),id:newCode(),body}))));
    ws.send(packet(0x30,[...str(out),...iv,...data]));return true;
   },
   close(){closed=true;clearTimeout(retry);clearInterval(ping);ws.close();}
  };
 }
 return {open,newCode,valid};
})();
