export function cleanRules(raw){
 if(!raw||!Number.isSafeInteger(raw.rev)||raw.rev<1||typeof raw.all!=='boolean'||
  !Array.isArray(raw.blocked)||raw.blocked.length>256||!raw.blocked.every(validSeat)||
  !Array.isArray(raw.presets)||raw.presets.length>50)return null;
 const locks=raw.locks;
 if(locks!==undefined&&(!Array.isArray(locks)||locks.length>256||!locks.every(validSeat)))return null;
 const presets=[];
 for(const p of raw.presets){
  if(!p||typeof p.id!=='string'||!p.id||p.id.length>70||typeof p.name!=='string'||!p.name.trim()||p.name.length>50)return null;
  const {id,name,formula,success='',failure=''}=p;
  if(![formula,success,failure].every(x=>typeof x==='string'&&x.length<=180)||!formula.trim())return null;
  presets.push({id,name,formula,success,failure})
 }
 return {rev:raw.rev,all:raw.all,blocked:[...new Set(raw.blocked)],presets,...(locks?{locks:[...new Set(locks)]}:{})}
}
export const validSeat=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(id);
export function blockedBy(rules,seat){
 return rules.all||rules.blocked.includes(seat)
}

export const forcedObserver=(rules,key)=>!!key&&!!rules.locks?.includes(key);
export function playerRole(rules,key){
 return !rules.rev||forcedObserver(rules,key)?'spectator':'player'
}
