// Local portrait variants. Only the active image is ever projected for sharing.
import {cleanPortrait} from './handouts.mjs?v=character2';
export const MAX_VARIANTS=8;
const validID=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{1,70}$/.test(s);
const label=s=>typeof s==='string'?s.trim().slice(0,32):'';
export function cleanPortraitSet(sheet){
 const variants=[],seen=new Set();
 for(const raw of (Array.isArray(sheet?.portraitVariants)?sheet.portraitVariants:[]).slice(0,MAX_VARIANTS)){
  if(!raw||!validID(raw.id)||seen.has(raw.id))continue;
  const data=cleanPortrait(raw.data);if(!data)continue;
  seen.add(raw.id);variants.push({id:raw.id,name:label(raw.name)||'差分 '+(variants.length+1),data});
 }
 // Migrate the original single-portrait format, including older exports.
 if(!variants.length){const original=cleanPortrait(sheet?.portrait);if(original)variants.push({id:'original',name:'通常',data:original})}
 const active=variants.find(v=>v.id===sheet?.portraitSelected)??variants[0];
 return {portraitVariants:variants,portraitSelected:active?.id??'',portrait:active?.data??''};
}
export function editPortraitSet(sheet,action,now=Date.now()){
 const state=cleanPortraitSet(sheet),variants=state.portraitVariants;
 const current=variants.find(v=>v.id===state.portraitSelected);
 let selected=state.portraitSelected;
 switch(action.type){
  case 'add':{
   if(variants.length>=MAX_VARIANTS)throw Error('立ち絵は1キャラクターにつき'+MAX_VARIANTS+'枚まで登録できます');
   if(!validID(action.id)||variants.some(v=>v.id===action.id))throw Error('立ち絵IDが不正です');
   const data=cleanPortrait(action.data);if(!data)throw Error('画像が不正です');
   let name=label(action.name);
   if(!name){if(!variants.length)name='通常';else{let i=2;while(variants.some(v=>v.name==='差分 '+i))i++;name='差分 '+i}}
   variants.push({id:action.id,name,data});selected=action.id;break;
  }
  case 'replace':{
   const data=cleanPortrait(action.data);if(!data)throw Error('画像が不正です');
   if(!current)throw Error('変更する立ち絵がありません');
   current.data=data;break;
  }
  case 'select':{
   if(!variants.some(v=>v.id===action.id))throw Error('立ち絵が見つかりません');selected=action.id;break;
  }
  case 'rename':{
   if(!current)throw Error('立ち絵が見つかりません');const name=label(action.name);if(!name)throw Error('名前を入力してください');
   current.name=name;break;
  }
  case 'remove':{
   if(!current)throw Error('立ち絵が見つかりません');
   const i=variants.indexOf(current);variants.splice(i,1);selected=variants[Math.min(i,variants.length-1)]?.id??'';break;
  }
  default:throw Error('立ち絵の操作が不正です');
 }
 const active=variants.find(v=>v.id===selected);
 const changed=selected!==state.portraitSelected||(active?.data??'')!==state.portrait;
 const rev=Number.isSafeInteger(sheet?.portraitRev)&&sheet.portraitRev>=0?sheet.portraitRev:0;
 return {portraitVariants:variants,portraitSelected:selected,portrait:active?.data??'',portraitRev:changed?Math.max(now,rev+1):rev};
}
// The entire local variant catalog (including names and selected variant ID)
// must never appear in a public sheet packet.
export function sheetForSharing(sheet){
 const {portrait,portraitVariants,portraitSelected,...publicSheet}=sheet;
 return publicSheet;
}
