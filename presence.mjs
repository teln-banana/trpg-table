// A membership ID belongs to one visit. An explicit leave is final for that
// visit, even when an earlier sheet packet arrives late via another broker.
export const PULSE_MS=4000;
const IDLE_MS=16000,LEGACY_IDLE_MS=75000,PROBE_MS=2500;
export class Presence {
 constructor(peers,{probe,removed,now=Date.now}){
  this.peers=peers;this.probe=probe;this.removed=removed;this.now=now;
  this.departed=new Set();this.probes=new Map();
 }
 reset(){
  this.peers.clear();this.departed.clear();this.probes.clear()
 }
 drop(id,final=false){
  if(final){
   this.departed.add(id);
   if(this.departed.size>2048)this.departed.delete(this.departed.values().next().value)
  }
  this.probes.delete(id);
  if(this.peers.delete(id))this.removed(id)
 }
 check(id){
  if(!this.peers.has(id)||this.probes.has(id))return;
  this.probes.set(id,this.now()+PROBE_MS);
  this.probe(id)
 }
 receive(m){
  const id=m.from;
  if(this.departed.has(id))return null;
  if(m.type==='leave'){this.drop(id,true);return null}
  // A single failed MQTT connection can coexist with a healthy second
  // connection or another tab on the same machine. Ask over all paths.
  if(m.type==='link-down'){this.check(id);return null}
  const peer=this.peers.get(id)??{};
  this.probes.delete(id);peer.seen=this.now();
  if(m.presence===1)peer.hasPulse=true;
  this.peers.set(id,peer);return peer
 }
 tick(){
  const now=this.now();
  for(const [id,peer] of this.peers){
   const deadline=this.probes.get(id);
   if(deadline!==undefined){if(now>=deadline)this.drop(id);continue}
   if(now-peer.seen>=(peer.hasPulse?IDLE_MS:LEGACY_IDLE_MS))this.check(id)
  }
 }
}
