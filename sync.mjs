// MQTT 3.1.1 over secure WebSocket, encrypted room payloads.
// Both public test relays are used concurrently so clients cannot accidentally
// choose different fallback brokers. Message IDs deduplicate arrivals.
const enc=new TextEncoder(),dec=new TextDecoder();
const bytes=(...a)=>Uint8Array.from(a);
const concat=(...a)=>{const out=new Uint8Array(a.reduce((n,b)=>n+b.length,0));let i=0;for(const b of a){out.set(b,i);i+=b.length}return out};
const u16=n=>bytes(n>>8,n&255);
const str=s=>{const b=enc.encode(s);return concat(u16(b.length),b)};
function frame(type,body){let n=body.length,a=[];do{let b=n%128;n=Math.floor(n/128);a.push(b|(n?128:0))}while(n);return concat(bytes(type,...a),body)}
export const newSecret=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
export function validSecret(s){return /^[0-9a-f]{32}$/.test(s)}
export const BROKERS=Object.freeze([
 {name:'EMQX',url:'wss://broker.emqx.io:8084/mqtt'},
 {name:'Mosquitto',url:'wss://test.mosquitto.org:8081/mqtt'}
]);

async function encodeMessage(key,message){
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const payload=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,enc.encode(JSON.stringify(message)));
 const data=concat(iv,new Uint8Array(payload));let bin='';
 for(let i=0;i<data.length;i+=16384)bin+=String.fromCharCode(...data.subarray(i,i+16384));
 const wire=btoa(bin);if(wire.length>800000)throw Error('共有データが大きすぎます');
 return wire;
}
const publishPacket=(topic,wire)=>frame(0x30,concat(str(topic),enc.encode(wire)));

class Relay {
 constructor(room,endpoint,gen){this.room=room;this.endpoint=endpoint;this.gen=gen;this.state='connecting';this.attempt=0;this.socket=null;this.buffer=bytes();this.active=true}
 async connect(){
  if(!this.active||this.room.generation!==this.gen)return;
  this.state='connecting';this.reason='';this.room.status();
  // A will reports only this socket, never a definitive departure.
  const from=this.room.memberId;
  let will;
  try{if(from)will=await encodeMessage(this.room.key,{id:newSecret(),from,type:'link-down'})}
  catch{this.retry('切断通知を準備できません');return}
  if(!this.active||this.room.generation!==this.gen)return;
  let ws;try{ws=new this.room.WebSocketImpl(this.endpoint.url,'mqtt')}catch{this.retry('WebSocket接続を開始できません');return}
  this.socket=ws;this.buffer=bytes();this.lastRx=Date.now();ws.binaryType='arraybuffer';
  const current=()=>this.active&&this.socket===ws&&this.room.generation===this.gen;
  ws.onopen=()=>{if(!current())return;try{ws.send(frame(0x10,concat(str('MQTT'),bytes(4,will?6:2),u16(30),str('tt-'+newSecret().slice(0,18)),...(will?[str(this.room.topic),str(will)]:[]))))}catch{this.disconnect('MQTT接続要求に失敗')}};
  ws.onmessage=e=>{if(!current())return;try{this.lastRx=Date.now();this.feed(new Uint8Array(e.data))}catch(err){this.disconnect(err.message||'MQTT応答エラー')}};
  ws.onerror=()=>{if(current())this.disconnect('WebSocket接続エラー')};
  ws.onclose=e=>{if(current())this.disconnect('接続切断 ('+e.code+')')};
  this.timeout=setTimeout(()=>{if(current()&&this.state!=='ready')this.disconnect('接続タイムアウト')},12000);
 }
 feed(b){
  this.buffer=concat(this.buffer,b);
  while(this.buffer.length>=2){
   const type=this.buffer[0];let len=0,m=1,i=1;
   for(;;){if(i>=this.buffer.length)return;const v=this.buffer[i++];len+=(v&127)*m;if(!(v&128))break;m*=128;if(m>128**3)throw Error('MQTTパケット形式エラー')}
   if(len>2e6)throw Error('MQTTパケットが大きすぎます');if(this.buffer.length<i+len)return;
   const data=this.buffer.slice(i,i+len);this.buffer=this.buffer.slice(i+len);
   if(type>>4===2){
    if(data.length!==2||data[1]!==0)throw Error('MQTT接続拒否 ('+(data[1]??'?')+')');
    this.socket.send(frame(0x82,concat(u16(1),str(this.room.topic),bytes(0))));
   }else if(type>>4===9){
    if(data.length<3||data[0]!==0||data[1]!==1||data[2]!==0)throw Error('MQTT購読拒否');
    if(this.state==='ready')continue;
    this.state='ready';this.attempt=0;clearTimeout(this.timeout);clearInterval(this.ping);this.room.status();this.room.onReady?.(this.endpoint.name);
    this.ping=setInterval(()=>{if(this.socket?.readyState!==1||Date.now()-this.lastRx>50000){this.disconnect('応答が途絶えました');return}try{this.socket.send(bytes(0xc0,0))}catch{this.disconnect('Ping送信失敗')}},18000);
   }else if(type>>4===3){
    if(data.length<2)throw Error('MQTTメッセージ形式エラー');
    let off=2+(data[0]<<8|data[1]);if(off>data.length)throw Error('MQTTトピック形式エラー');
    // Only our exact topic is subscribed, and only QoS 0 was granted.
    if((type&6)!==0||dec.decode(data.slice(2,off))!==this.room.topic)continue;
    this.room.receive(dec.decode(data.slice(off)),this.gen);
   }
  }
 }
 publish(packet){
  if(this.state!=='ready'||this.socket?.readyState!==1)return false;
  try{this.socket.send(packet);return true}catch{this.disconnect('送信エラー');return false}
 }
 disconnect(reason){
  if(!this.active)return;this.closeSocket();this.retry(reason);
 }
 retry(reason){
  this.state='retry';this.reason=reason;this.room.status();clearTimeout(this.timer);
  const delay=Math.min(30000,3000*2**Math.min(this.attempt++,4))+Math.random()*1500;
  this.timer=setTimeout(()=>this.connect(),delay);
 }
 closeSocket(){
  clearTimeout(this.timeout);clearInterval(this.ping);
  if(this.socket){const ws=this.socket;this.socket=null;ws.onopen=ws.onmessage=ws.onerror=ws.onclose=null;try{ws.close()}catch{}}
 }
 close(packet){
  this.active=false;clearTimeout(this.timer);
  if(packet&&this.state==='ready'&&this.socket?.readyState===1){
   // Queue the encrypted departure before DISCONNECT, which cancels the will.
   try{this.socket.send(packet);this.socket.send(bytes(0xe0,0))}catch{}
  }
  this.closeSocket();this.state='closed'
 }
}

export class RoomSync {
 constructor({onMessage,onStatus,onReady,brokers=BROKERS,WebSocketImpl=globalThis.WebSocket,ChannelImpl=globalThis.BroadcastChannel}){
  this.onMessage=onMessage;this.onStatus=onStatus;this.onReady=onReady;this.brokers=brokers;this.WebSocketImpl=WebSocketImpl;this.ChannelImpl=ChannelImpl;
  this.generation=0;this.seen=new Set();this.relays=[];this.channel=null;this.connected=false;
 }
 status(){
  const info=this.relays.map(r=>({name:r.endpoint.name,state:r.state,reason:r.reason||''}));
  this.connected=info.some(r=>r.state==='ready');
  const status=this.connected?'共有中':info.some(r=>r.state==='connecting')?'接続中':'再接続待ち';
  this.onStatus?.(status,info);
 }
 async open(secret,memberId=null){
  this.close();if(!validSecret(secret))throw Error('招待コードが不正です');
  const gen=this.generation;const material=Uint8Array.from(secret.match(/../g),x=>parseInt(x,16));
  const key=await crypto.subtle.importKey('raw',material,'AES-GCM',false,['encrypt','decrypt']);
  const hash=await crypto.subtle.digest('SHA-256',concat(enc.encode('tabletop-room-v1'),material));
  // pagehide cannot wait for Web Crypto. Finish the departure packet before
  // becoming visible on either BroadcastChannel or MQTT.
  const goodbye=memberId?await encodeMessage(key,{id:newSecret(),from:memberId,type:'leave'}):null;
  if(gen!==this.generation)return;
  this.goodbye=goodbye;this.memberId=memberId;
  this.secret=secret;this.key=key;this.topic='tabletop/v1/'+Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('');
  // Same-browser tabs can communicate locally, but this does not mark an
  // external MQTT connection as ready.
  if(this.ChannelImpl)try{this.channel=new this.ChannelImpl(this.topic);this.channel.onmessage=e=>this.receive(e.data,gen)}catch{}
  this.relays=this.brokers.map(endpoint=>new Relay(this,endpoint,gen));
  this.status();for(const relay of this.relays)relay.connect();
 }
 async send(message){
  if(!this.key||!this.secret)return false;
  const gen=this.generation,wire=await encodeMessage(this.key,message);
  if(gen!==this.generation)return false;
  this.channel?.postMessage(wire);
  const packet=publishPacket(this.topic,wire);let sent=false;
  for(const relay of this.relays)if(relay.publish(packet))sent=true;
  return sent;
 }
 async receive(wire,gen){
  if(typeof wire!=='string'||wire.length>800000||gen!==this.generation||!this.key)return;
  try{
   const data=Uint8Array.from(atob(wire),x=>x.charCodeAt(0));
   const json=await crypto.subtle.decrypt({name:'AES-GCM',iv:data.subarray(0,12)},this.key,data.subarray(12));if(gen!==this.generation)return;
   const o=JSON.parse(dec.decode(json));if(!o||typeof o.id!=='string'||this.seen.has(o.id))return;
   this.seen.add(o.id);if(this.seen.size>2000)this.seen.delete(this.seen.values().next().value);this.onMessage(o);
  }catch{/* ignore unauthenticated data */}
 }
 close(){
  this.generation++;
  const packet=this.goodbye?publishPacket(this.topic,this.goodbye):null;
  if(this.goodbye)try{this.channel?.postMessage(this.goodbye)}catch{}
  for(const relay of this.relays)relay.close(packet);
  this.relays=[];this.channel?.close();this.channel=null;this.connected=false;
  this.secret=null;this.key=null;this.goodbye=null;this.memberId=null;this.seen.clear();
 }
}
