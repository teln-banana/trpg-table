import {cleanScene,HANDOUT_STYLES} from './handouts.mjs?v=table2';

export const MAX_STORED=48, MAX_SHOWN=6;
const validId=id=>typeof id==='string'&&/^[\w-]{1,70}$/.test(id);
const savedKind=item=>item?.kind==='document'||item?.kind==='drawing';

export function cleanMaterial(raw){
 if(!validId(raw?.id)||(!savedKind(raw)&&raw.kind!=='npc'))return null;
 const item=cleanScene(raw);
 if(!item)return null;
 if(item.kind==='npc'&&raw.id!=='card-'+item.npc.id)return null;
 if(savedKind(item)&&raw.id.startsWith('card-'))return null;
 if(item.kind==='drawing')item.title=typeof raw.title==='string'?raw.title.slice(0,80):'';
 return {...item,id:raw.id}
}

export function cleanLibrary(raw){
 if(!Array.isArray(raw))return [];
 const seen=new Set(),result=[];
 for(const value of raw.slice(0,MAX_STORED)){
  if(!savedKind(value))continue;
  const item=cleanMaterial(value);
  if(item&&!seen.has(item.id)){result.push(item);seen.add(item.id)}
 }
 return result
}

// Drafts never enter this packet. Images have a separate size budget.
export function cleanBoard(raw){
 if(!Number.isSafeInteger(raw?.rev)||raw.rev<0||!Array.isArray(raw.items)||raw.items.length>MAX_SHOWN)return null;
 const items=raw.items.map(cleanMaterial);
 if(items.some(x=>!x)||new Set(items.map(x=>x.id)).size!==items.length)return null;
 const board={rev:raw.rev,items};
 return new TextEncoder().encode(JSON.stringify(board)).length<=560000?board:null
}

export function withMaterial(list,item,show=true){
 const found=list.some(x=>x.id===item.id);
 if(!show)return list.filter(x=>x.id!==item.id);
 if(found)return list.map(x=>x.id===item.id?item:x);
 return [...list,item]
}

export function materialLabel(item){
 if(item.kind==='npc')return item.npc.name;
 return item.title.trim()||item.body?.trim().split('\n')[0].slice(0,32)||'お絵かき'
}
export function materialType(item){
 return item.kind==='npc'?'キャラクター':item.kind==='drawing'?'お絵かき':HANDOUT_STYLES[item.template]
}
