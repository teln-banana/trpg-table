// Shared scene and portrait payloads: only inert text and bounded raster data.
export const HANDOUT_STYLES=Object.freeze({paper:'紙切れ',stone:'石碑',sign:'看板',letter:'古い手紙'});
export const MAX_HANDOUT_BODY=2500;
export const MAX_PORTRAIT=180000;
const imagePattern=/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
export function cleanPortrait(value){return typeof value==='string'&&value.length<=MAX_PORTRAIT&&imagePattern.test(value)?value:''}
export function cleanScene(value){
 if(!value||!Number.isFinite(value.ts))return null;
 if(value.kind==='document'){
  if(!Object.hasOwn(HANDOUT_STYLES,value.template)||typeof value.title!=='string'||typeof value.body!=='string'||value.title.length>80||value.body.length>MAX_HANDOUT_BODY||!value.body.trim())return null;
  return{kind:'document',template:value.template,title:value.title,body:value.body,ts:value.ts};
 }
 if(value.kind!==undefined&&value.kind!=='image')return null;
 if(typeof value.url!=='string'||value.url.length>=350000||(value.url&&!imagePattern.test(value.url)))return null;
 return{kind:'image',url:value.url,name:typeof value.name==='string'?value.name.slice(0,80):'',ts:value.ts};
}
