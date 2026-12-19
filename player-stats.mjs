import {derivedStats,applyDerived} from './sheet-stats.mjs?v=rollchain1';
import {recalcSkillPoints} from './skill-points.mjs?v=skillpoints1';

export const VITALS=[['hp','HP'],['san','SAN'],['mp','MP']];
export const ABILITIES=['STR','CON','POW','DEX','APP','SIZ','INT','EDU','LUCK'];
const limits=VITALS.map(([k])=>k+'Max');
const keys=[...VITALS.map(([k])=>k),...limits,...ABILITIES];
export const statValue=(s,k)=>ABILITIES.includes(k)?s.stats[k]:s[k];
export const statLabel=k=>k.endsWith('Max')?k.slice(0,-3).toUpperCase()+'上限':k.toUpperCase();
export function portraitVitals(s){
 return VITALS.filter(([k])=>Number.isFinite(s?.[k])&&Number.isFinite(s?.[k+'Max']))
  .map(([k,label])=>({key:k,label,value:s[k],max:s[k+'Max']}));
}
export function writableStat(s,k){
 return keys.includes(k)&&!(s.autoComplete&&(limits.includes(k)||(s.edition==='6'&&k==='LUCK')));
}
// Apply only explicit, unchanged-since-open fields. The owner recomputes
// dependent stats and retains their portrait catalogue, skills and settings.
export function patchedSheet(s,changes){
 if(!Array.isArray(changes)||!changes.length||changes.length>keys.length)throw Error('変更内容を確認してください');
 const changed=new Set();
 for(const item of changes){
  const {key,before,value}=item??{};
  if(!writableStat(s,key)||changed.has(key)||!Number.isInteger(value)||value<0||value>999)throw Error('変更できない項目または値です');
  if(before!==statValue(s,key))throw Error('値が更新されました。開き直してください');
  changed.add(key);
 }
 const copy={...s,stats:{...s.stats},skills:s.skills.map(x=>({...x}))};
 for(const {key,value} of changes){
  if(ABILITIES.includes(key))copy.stats[key]=value;
  else if(limits.includes(key))copy[key]=value;
 }
 recalcSkillPoints(copy);
 if(s.autoComplete)applyDerived(copy,{previous:derivedStats(s)});
 for(const {key,value} of changes){
  if(ABILITIES.includes(key)||limits.includes(key))continue;
  if(s.autoComplete&&value>copy[key+'Max'])throw Error(statLabel(key)+'が最大値を超えています');
  copy[key]=value;
 }
 return copy;
}

// The invitation contains the public verification key. Only the creator's
// tab keeps the signing key. Legacy invitations require local confirmation.
const alg={name:'ECDSA',namedCurve:'P-256'};
const signAlg={name:'ECDSA',hash:'SHA-256'};
const pack=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const unpack=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
export async function createKeeperKeys(){
 const pair=await crypto.subtle.generateKey(alg,true,['sign','verify']);
 return {publicKey:pack(await crypto.subtle.exportKey('raw',pair.publicKey)),privateKey:await crypto.subtle.exportKey('jwk',pair.privateKey)};
}
export const validPublicKey=s=>typeof s==='string'&&/^[\w-]{87}$/.test(s);
function rulesBytes(m){
 return new TextEncoder().encode(JSON.stringify(['table-rules-v1',m.from,m.rules]));
}
function editBytes(m){
 return new TextEncoder().encode(JSON.stringify(['table-edit-v1',m.from,m.to,m.editId,m.changes]));
}
async function signPacket(keys,m,bytes){
 const key=await crypto.subtle.importKey('jwk',keys.privateKey,alg,false,['sign']);
 return pack(await crypto.subtle.sign(signAlg,key,bytes(m)));
}
async function verifyPacket(publicKey,m,bytes){
 if(!validPublicKey(publicKey)||typeof m.signature!=='string'||m.signature.length!==86)return false;
 try{
  const key=await crypto.subtle.importKey('raw',unpack(publicKey),alg,false,['verify']);
  return await crypto.subtle.verify(signAlg,key,unpack(m.signature),bytes(m))
 }catch{return false}
}

export const signEdit=(keys,m)=>signPacket(keys,m,editBytes);
export const verifyEdit=(key,m)=>verifyPacket(key,m,editBytes);
export const signRules=(keys,m)=>signPacket(keys,m,rulesBytes);
export const verifyRules=(key,m)=>verifyPacket(key,m,rulesBytes);
