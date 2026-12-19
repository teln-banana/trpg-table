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
    if(packet[0]===0x10){
     assert.equal(body[6],4);
     if(body[7]===6){
      let pos=10;
      const read=()=>{const n=(body[pos]<<8)|body[pos+1];pos+=2;const b=body.slice(pos,pos+n);pos+=n;return b};
      read();const topic=read(),payload=read();assert.equal(pos,body.length);
      this.will={topic:new TextDecoder().decode(topic),payload};
     }else assert.equal(body[7],2);
     this.deliver([0x20,2,0,0]);return
    }
    if(packet[0]===0xe0){this.will=null;return}
    if(packet[0]===0x82){const n=(body[2]<<8)|body[3];this.topic=new TextDecoder().decode(body.slice(4,4+n));let clients=net.clients.get(this.url);if(!clients)net.clients.set(this.url,clients=new Set());clients.add(this);this.deliver([0x90,3,0,1,0]);return}
    if(packet[0]===0x30){for(const other of net.clients.get(this.url)??[])if(other.topic===this.topic)other.deliver(packet);return}
    if(packet[0]===0xc0)this.deliver([0xd0,0]);
   }
   close(){
    this.closed=true;this.readyState=3;const set=net.clients.get(this.url);set?.delete(this);
    if(this.will){
     const {topic,payload}=this.will,raw=new TextEncoder().encode(topic),len=raw.length+payload.length+2;
     const data=[0x30,(len&127)|128,len>>7,0,raw.length,...raw,...payload];
     for(const other of set??[])if(other.topic===topic)other.deliver(data)
    }
   }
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

import {Presence} from './presence.mjs';
test('close queues one encrypted leave before disconnect even with an outstanding send',async()=>{
 const net=new FakeNetwork(),received=[],x=client(net,[],[]),y=client(net,received,[]),secret=newSecret();
 try{
  await Promise.all([x.open(secret,'participant'),y.open(secret,'observer')]);
  await until(()=>[x,y].every(c=>c.relays.every(r=>r.state==='ready')));
  const delayed=x.send({from:'participant',id:'test',type:'sheet'});
  x.close();x.close();assert.equal(await delayed,false);
  await until(()=>received.length>0);await wait(20);
  assert.deepEqual(received.map(m=>[m.from,m.type]),[['participant','leave']]);
 }finally{x.close();y.close()}
});
test('same browser tabs receive departure without any MQTT connection',async()=>{
 const received=[],x=new RoomSync({brokers:[],onMessage:()=>{}}),y=new RoomSync({brokers:[],onMessage:m=>received.push(m)}),secret=newSecret();
 try{
  await Promise.all([x.open(secret,'tab-a'),y.open(secret,'tab-b')]);
  x.close();await until(()=>received.length>0);
  assert.equal(received[0].from,'tab-a');assert.equal(received[0].type,'leave')
 }finally{x.close();y.close()}
});
test('each severed relay emits its own encrypted will, not an explicit leave',async()=>{
 const net=new FakeNetwork(),received=[],x=client(net,[],[]),y=client(net,received,[]),secret=newSecret();
 try{
  await Promise.all([x.open(secret,'participant'),y.open(secret,'observer')]);
  await until(()=>[x,y].every(c=>c.relays.every(r=>r.state==='ready')));
  x.relays[0].socket.close();await until(()=>received.length===1);
  assert.equal(received[0].type,'link-down');assert.equal(received[0].from,'participant');
  await x.send({id:'still-connected',from:'participant',type:'pulse'});await until(()=>received.length===2);
  x.relays[1].socket.close();await until(()=>received.length===3);
  assert.equal(received[2].type,'link-down');assert.notEqual(received[0].id,received[2].id);
 }finally{x.close();y.close()}
});
test('departure is final for the old visit, and rejoining has independent presence',()=>{
 const peers=new Map(),removed=[],p=new Presence(peers,{probe:()=>{},removed:id=>removed.push(id)});
 p.receive({type:'sheet',from:'a'});p.receive({type:'leave',from:'a'});
 assert.equal(peers.size,0);assert.deepEqual(removed,['a']);
 for(const type of ['sheet','pulse','link-down','leave'])assert.equal(p.receive({from:'a',type}),null);
 p.receive({type:'sheet',from:'b'});assert.deepEqual([...peers.keys()],['b']);assert.deepEqual(removed,['a'])
});
test('probe before removing a peer, surviving link cancels removal, silent fallback is bounded',()=>{
 let t=0;const peers=new Map(),checks=[],removed=[],p=new Presence(peers,{now:()=>t,probe:id=>checks.push(id),removed:id=>removed.push(id)});
 const message=(type,from='a')=>p.receive({type,from,presence:1});
 message('sheet');message('link-down');message('link-down');assert.deepEqual(checks,['a']);
 t=1000;message('pulse');t=3000;p.tick();assert.equal(peers.size,1);
 message('link-down');t=5600;p.tick();assert.deepEqual(removed,['a']);
 message('request','b');t+=16000;p.tick();assert.equal(checks.at(-1),'b');
 t+=2500;p.tick();assert.deepEqual(removed,['a','b']);
 message('pulse','b');assert.equal(peers.size,1);p.reset();assert.equal(peers.size,0);
});

import {ChatStore,CHAT_LIMIT,EMOJI} from './chat.mjs';
const chatMessage=(i=1)=>({id:'m'+i,from:'alice',name:'探索者',at:i,text:'足音がする…\n<扉>'});
test('chat deduplicates live and history deliveries and retains only the latest messages',()=>{
 const store=new ChatStore();
 for(let i=75;i>0;i--)store.add(chatMessage(i));
 assert.equal(store.items.length,CHAT_LIMIT);
 assert.equal(store.items[0].id,'m16');
 assert.equal(store.add(chatMessage(75)),false);
 assert.equal(store.merge([...store.batches()][0]),false);
 assert.equal(store.items.at(-1).text,'足音がする…\n<扉>');
 assert.equal(store.add({...chatMessage(76),text:' '.repeat(3)}),false);
 assert.equal(store.add({...chatMessage(76),text:'x'.repeat(501)}),false);
 assert.equal(store.add({...chatMessage(76),at:Infinity}),false);
 store.clear();assert.deepEqual([...store.batches()],[]);assert.equal(store.byId.size,0)
});
test('reactions can arrive before chat, combine per person and stay removed across stale snapshots',()=>{
 const a=new ChatStore(),b=new ChatStore();a.add(chatMessage());
 const first=a.toggle('m1','bob','B','👍');b.react('m1',first);b.add(chatMessage());
 assert.deepEqual(b.byId.get('m1').votes.get('bob').icons,['👍']);
 b.toggle('m1','alice','A','👍');a.toggle('m1','bob','B','👏');
 const stale=structuredClone([...a.batches()][0]);
 const remove=a.toggle('m1','bob','B','👍');b.react('m1',remove);
 assert.equal(b.merge(stale),false);
 assert.deepEqual(b.byId.get('m1').votes.get('bob').icons,['👏']);
 assert.equal(b.byId.get('m1').votes.size,2);
 a.toggle('m1','bob','B','👏');b.merge([...a.batches()][0]);
 assert.deepEqual(b.byId.get('m1').votes.get('bob').icons,[]);
 assert.equal(b.react('m1',{from:'bob',icons:['unknown'],seq:99}),false);
 assert.equal(b.toggle('m1','alice','A','unknown'),undefined);
 b.react('later',first);b.clear();b.add({...chatMessage(),id:'later'});
 assert.equal(b.items[0].votes.size,0)
});
test('history batches bound payloads and transfer only chat data',()=>{
 const a=new ChatStore(),b=new ChatStore();
 for(let i=0;i<CHAT_LIMIT;i++){
  const m={...chatMessage(i),text:'あ'.repeat(500),sheet:'must not leak',privateNotes:'secret'};
  a.add(m);
  for(let j=0;j<12;j++)a.react(m.id,{icons:EMOJI,from:'user'+j,name:'名前',seq:1})
 }
 const batches=[...a.batches()];assert.ok(batches.length>1);
 for(const rows of batches.reverse()){
  const raw=JSON.stringify(rows);assert.ok(raw.length<29000);
  assert.ok(!raw.includes('secret')&&!raw.includes('sheet'));b.merge(JSON.parse(raw))
 }
 assert.deepEqual(a.items,b.items)
});
test('chat and emoji are exchanged once via two encrypted relays without a shared browser',async()=>{
 const net=new FakeNetwork(),a=[],b=[],x=client(net,a,[]),y=client(net,b,[]),secret=newSecret();
 try{
  await Promise.all([x.open(secret),y.open(secret)]);await until(()=>x.connected&&y.connected);
  const chat={id:'chat-1',mid:'m1',from:'alice',type:'chat',text:'目星を振ります',at:123};
  const react={id:'react-1',mid:'m1',from:'bob',type:'chat-react',icons:['👍'],seq:1};
  await x.send(chat);await until(()=>b.some(m=>m.id===chat.id));
  await y.send(react);await until(()=>a.some(m=>m.id===react.id));await wait(25);
  assert.deepEqual(b.filter(m=>m.from==='alice'),[chat]);
  assert.deepEqual(a.filter(m=>m.from==='bob'),[react]);
 }finally{x.close();y.close()}
});
