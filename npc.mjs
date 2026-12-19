// A public NPC is a projection, not a copy of the private record.
// Missing values are intentionally omitted. They are never filled from defaults.
import {damageBonus} from './dice.mjs';
import {publicSkills} from './skill-points.mjs?v=skillpoints1';
import {cleanPortrait} from './handouts.mjs?v=table2';
export const NPC_STAT_KEYS=['STR','CON','POW','DEX','APP','SIZ','INT','EDU','LUCK'];
export const NPC_VISIBILITY_KEYS=['portrait','hp','san','mp',...NPC_STAT_KEYS,'DB','skills'];
export function defaultVisibility(ally=false){return Object.fromEntries(NPC_VISIBILITY_KEYS.map(key=>[key,ally||key==='portrait']))}
export function cleanVisibility(input){return Object.fromEntries(NPC_VISIBILITY_KEYS.map(key=>[key,input?.[key]===true]))}
const str=(x,n)=>typeof x==='string'?x.slice(0,n):'';
const validVal=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=999;
const validID=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,70}$/.test(x);
export function projectNPC(npc,withPortrait=true){
 const s=npc.sheet,v=cleanVisibility(npc.visibility),out={id:npc.id,name:s.name||'NPC',edition:s.edition,stats:{}};
 for(const k of NPC_STAT_KEYS)if(v[k])out.stats[k]=s.stats[k];
 for(const k of ['hp','san','mp'])if(v[k]){out[k]=s[k];out[k+'Max']=s[k+'Max']}
 if(v.san&&validVal(s.sanStart))out.sanStart=s.sanStart;
 if(v.DB)out.DB=damageBonus(s.edition,s.stats.STR,s.stats.SIZ);
 if(v.skills)out.skills=publicSkills(s.skills);
 if(v.portrait){const portrait=cleanPortrait(s.portrait);if(portrait){out.portraitRev=s.portraitRev||1;if(withPortrait)out.portrait=portrait}}
 return cleanPublicNPC(out);
}
export function cleanPublicNPC(input){
 if(!input||!validID(input.id))return null;
 const out={id:input.id,name:str(input.name,40)||'NPC',edition:input.edition==='6'?'6':'7',stats:{}};
 if(input.characterType==='player')out.characterType='player';
 for(const k of NPC_STAT_KEYS)if(validVal(input.stats?.[k]))out.stats[k]=input.stats[k];
 for(const k of ['hp','san','mp'])if(validVal(input[k])&&validVal(input[k+'Max'])){out[k]=input[k];out[k+'Max']=input[k+'Max']}
 if(validVal(out.san)&&validVal(input.sanStart))out.sanStart=input.sanStart;
 if(typeof input.DB==='string'&&/^(?:-?\d+|-?\d+D\d+)$/i.test(input.DB)&&input.DB.length<=20)out.DB=input.DB;
 if(Array.isArray(input.skills))out.skills=input.skills.slice(0,100).filter(x=>x&&typeof x.name==='string'&&validVal(x.value)&&x.value<=100).map(x=>({name:str(x.name,40),value:x.value}));
 if(Number.isSafeInteger(input.portraitRev)&&input.portraitRev>=0)out.portraitRev=input.portraitRev;
 const portrait=cleanPortrait(input.portrait);if(portrait)out.portrait=portrait;
 return out;
}
// Player sheets are already public to room participants; the handout still uses
// the same field allowlist, excluding presets, internal metadata and private notes.
export function projectPlayer(id,sheet){
 const projection=projectNPC({id:'pc-'+id,sheet,visibility:defaultVisibility(true)},true);
 return projection?cleanPublicNPC({...projection,characterType:'player'}):null;
}
export function publicCharacterFields(input){
 const n=cleanPublicNPC(input);if(!n)return {vitals:[],stats:[],skills:null};
 const vitals=[['hp','HP'],['san','SAN'],['mp','MP']].filter(([key])=>Object.hasOwn(n,key)).map(([key,label])=>({key,label,value:n[key],max:n[key+'Max']}));
 const stats=NPC_STAT_KEYS.filter(key=>Object.hasOwn(n.stats,key)).map(key=>({key,value:n.stats[key]}));
 if(Object.hasOwn(n,'DB'))stats.push({key:'DB',value:n.DB});
 return {vitals,stats,skills:n.skills??null};
}
export function publicNPCVars(npc){
 const v={...npc.stats};
 for(const [k,name] of [['hp','HP'],['san','SAN'],['mp','MP']])if(Object.hasOwn(npc,k))v[name]=npc[k];
 if(Object.hasOwn(npc,'DB'))v.DB=npc.DB;
 if(Object.hasOwn(npc.stats,'INT'))v.IDE=npc.edition==='6'?npc.stats.INT*5:npc.stats.INT;
 for(const sk of npc.skills??[])if(!Object.hasOwn(v,sk.name))v[sk.name]=sk.value;
 return v;
}
function shareableRoll({actorId,effect,private:secret,followup,...event},depth=0){
 if(!depth&&followup&&!followup.private)event.followup=shareableRoll(followup,1);
 return event;
}
export const shareableLogs=logs=>logs.filter(e=>!e.private).slice(0,60).map(e=>shareableRoll(e));
// Conservative disclosure guard: a custom, literal predicate or expression
// involving unavailable values must stay local when the relevant stats are hidden.
export function npcRollIsPrivate(npc,formula,options={}){
 if(options.forcePrivate)return true;
 const v=cleanVisibility(npc.visibility);
 if(!npc.ally)return true;
 if(options.skill&&!v.skills)return true;
 const f=String(formula).normalize('NFKC').replace(/\s+/g,'');
 const allowed=publicNPCVars(projectNPC(npc,false));
 // Every referenced variable must be present in the public projection. Dice and numeric literals are not variables.
 const words=f.match(/\d*[dD]\d+|[\p{L}_][\p{L}\p{N}_]*/gu)??[];
 if(words.some(w=>!/^\d*[dD]\d+$/i.test(w)&&!Object.hasOwn(allowed,w)&&!Object.hasOwn(allowed,w.toUpperCase())))return true;
 // A manually entered comparison could reveal a concealed threshold; the skill-specific button is explicitly guarded.
 if(/[<>]|==/.test(f)&&!options.skill&&!NPC_VISIBILITY_KEYS.filter(k=>k!=='portrait').every(k=>v[k])&&words.every(w=>/^\d*[dD]\d+$/i.test(w)))return true;
 return false;
}
