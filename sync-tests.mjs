import {test} from 'node:test';
import assert from 'node:assert/strict';
import {RoomSync,newSecret} from './sync.mjs';
const endpoints=[{name:'Relay A',url:'wss://a.test/mqtt'},{name:'Relay B',url:'wss://b.test/mqtt'}];
class FakeNetwork {
 constructor(blocked=[]){
  this.blocked=new Set(blocked);this.clients=new Map();const net=this;
  this.Socket=class {
   constructor(url,protocol){assert.equal(protocol,'mqtt');this.url=url;this.readyState=0;this.topic=null;this.closed=false;queueMicrotask(()=>{if(this.closed)return;if(net.blocked.has(url)){this.onerror?.({});return}this.readyState=1;this.onopen?.()})}
   deliver(data){queueMicrotask(()=>{if(!this.closed)this.onmessage?.({data:Uint8Array.from(data).buffer})})}
   send(packet){
    assert.equal(this.readyState,1);let i=1;while(packet[i++]&128){}const body=packet.slice(i);
    if(packet[0]===0x10){assert.equal(body[6],4);this.deliver([0x20,2,0,0]);return}
    if(packet[0]===0x82){const n=(body[2]<<8)|body[3];this.topic=new TextDecoder().decode(body.slice(4,4+n));let clients=net.clients.get(this.url);if(!clients)net.clients.set(this.url,clients=new Set());clients.add(this);this.deliver([0x90,3,0,1,0]);return}
    if(packet[0]===0x30){for(const other of net.clients.get(this.url)??[])if(other.topic===this.topic)other.deliver(packet);return}
    if(packet[0]===0xc0)this.deliver([0xd0,0]);
   }
   close(){this.closed=true;this.readyState=3;net.clients.get(this.url)?.delete(this)}
  }
 }
}
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(fn){for(let i=0;i<80;i++){if(fn())return;await wait(5)}assert.fail('timeout')}
function client(net,received,states){return new RoomSync({onMessage:m=>received.push(m),onStatus:(status,info)=>states.push({status,info}),brokers:endpoints,WebSocketImpl:net.Socket,ChannelImpl:null})}
test('separate clients use both relays without BroadcastChannel and deduplicate encrypted messages',async()=>{
 const net=new FakeNetwork(),a=[],b=[],as=[],bs=[],x=client(net,a,as),y=client(net,b,bs),secret=newSecret();
 try{
  await Promise.all([x.open(secret),y.open(secret)]);await until(()=>as.at(-1)?.info.every(r=>r.state==='ready')&&bs.at(-1)?.info.every(r=>r.state==='ready'));
  const message={id:'message-1',type:'roll',total:42};assert.equal(await x.send(message),true);await until(()=>b.length===1);await wait(30);assert.deepEqual(b,[message]);
  // Different secrets cannot subscribe to the same room.
  await y.open(newSecret());await until(()=>y.connected);await x.send({id:'message-2',type:'roll',total:19});await wait(30);assert.equal(b.length,1);
 }finally{x.close();y.close()}
});
test('if one broker is unavailable, independent clients exchange messages on the remaining broker',async()=>{
 const net=new FakeNetwork([endpoints[0].url]),a=[],b=[],as=[],bs=[],x=client(net,a,as),y=client(net,b,bs),secret=newSecret();
 try{
  await Promise.all([x.open(secret),y.open(secret)]);await until(()=>x.connected&&y.connected);
  assert.equal(as.at(-1).info[0].state,'retry');assert.equal(as.at(-1).info[1].state,'ready');
  const m={id:'fallback-1',type:'sheet',name:'NPC'};assert.equal(await y.send(m),true);await until(()=>a.length===1);assert.deepEqual(a,[m]);
 }finally{x.close();y.close()}
});
test('total failure is never reported as connected',async()=>{
 const net=new FakeNetwork(endpoints.map(x=>x.url)),received=[],states=[],r=client(net,received,states);
 try{await r.open(newSecret());await until(()=>states.at(-1)?.status==='再接続待ち');assert.equal(r.connected,false);assert.equal(await r.send({id:'offline'}),false);assert.equal(received.length,0)}finally{r.close()}
});
