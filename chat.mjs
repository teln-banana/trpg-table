// Room-local memory only. A message is immutable, while each participant owns
// one versioned set of emoji per message. Empty sets also travel in snapshots.
export const EMOJI=['👍','👏','😂','😮','😭','❤️'];
export const CHAT_LIMIT=60;
const MAX_PEOPLE=48;
const idOK=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(x);
const nameOf=x=>typeof x==='string'?x.trim().slice(0,40)||'探索者':'探索者';
const byTime=(a,b)=>a.at-b.at||(a.id<b.id?-1:a.id>b.id?1:0);
function cleanMessage(m){
 if(!m||!idOK(m.id)||!idOK(m.from)||!Number.isSafeInteger(m.at)||m.at<0||m.at>8640000000000000)return;
 if(typeof m.text!=='string'||!m.text.trim()||m.text.length>500)return;
 return {id:m.id,from:m.from,name:nameOf(m.name),kp:m.kp===true,at:m.at,text:m.text.trim()};
}
export class ChatStore {
 constructor(){this.clear()}
 clear(){this.items=[];this.byId=new Map();this.waiting=new Map()}
 add(raw){
  const m=cleanMessage(raw);
  if(!m||this.byId.has(m.id))return false;
  if(this.items.length===CHAT_LIMIT&&byTime(m,this.items[0])<=0)return false;
  m.votes=this.waiting.get(m.id)??new Map();this.waiting.delete(m.id);
  this.items.push(m);this.items.sort(byTime);this.byId.set(m.id,m);
  if(this.items.length>CHAT_LIMIT)this.byId.delete(this.items.shift().id);
  return true
 }
 toggle(id,from,name,emoji){
  const m=this.byId.get(id);
  if(!m||!EMOJI.includes(emoji))return;
  const prev=m.votes.get(from),icons=new Set(prev?.icons);
  if(!icons.delete(emoji))icons.add(emoji);
  const vote={from,name,icons:[...icons],seq:(prev?.seq??0)+1};
  if(this.react(id,vote))return vote
 }
 react(id,v){
  if(!idOK(id)||!v||!idOK(v.from)||!Number.isSafeInteger(v.seq)||v.seq<1)return false;
  if(!Array.isArray(v.icons)||v.icons.length>EMOJI.length||v.icons.some(x=>!EMOJI.includes(x)))return false;
  let votes=this.byId.get(id)?.votes??this.waiting.get(id);
  // A second relay can deliver a reaction ahead of its parent message.
  if(!votes){
   if(this.waiting.size>=CHAT_LIMIT)this.waiting.delete(this.waiting.keys().next().value);
   votes=new Map();this.waiting.set(id,votes)
  }
  const prev=votes.get(v.from);
  if(prev?prev.seq>=v.seq:votes.size>=MAX_PEOPLE)return false;
  votes.set(v.from,{from:v.from,name:nameOf(v.name),seq:v.seq,icons:[...new Set(v.icons)]});
  return this.byId.has(id)
 }
 merge(rows){
  if(!Array.isArray(rows))return false;
  let changed=false;
  for(const row of rows.slice(0,CHAT_LIMIT)){
   if(this.add(row))changed=true;
   if(!row||!this.byId.has(row.id)||!Array.isArray(row.votes))continue;
   for(const vote of row.votes.slice(0,MAX_PEOPLE))if(this.react(row.id,vote))changed=true;
  }
  return changed
 }
 *batches(){
  // Bound encrypted history packets separately from large scene images.
  let batch=[],size=0;
  for(const m of this.items){
   const row={...m,votes:[...m.votes.values()]},n=JSON.stringify(row).length;
   if(size+n>28000&&batch.length){yield batch;batch=[];size=0}
   batch.push(row);size+=n;
  }
  if(batch.length)yield batch
 }
}
