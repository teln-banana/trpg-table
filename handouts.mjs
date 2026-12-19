import {cleanDrawing} from './drawing.mjs?v=keeper1';
import {cleanPublicNPC} from './npc.mjs?v=character2';
// Shared scene and portrait payloads: only inert text and bounded raster data.
export const HANDOUT_STYLES=Object.freeze({paper:'紙切れ',stone:'石碑',sign:'看板',letter:'古い手紙',led:'電光掲示板',station:'駅名表示板',monitor:'モニター'});
export const MAX_HANDOUT_BODY=2500;
export const MAX_PORTRAIT=180000;
const imagePattern=/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
export function cleanPortrait(value){return typeof value==='string'&&value.length<=MAX_PORTRAIT&&imagePattern.test(value)?value:''}
export function cleanScene(value){
 if(!value||!Number.isFinite(value.ts))return null;
 if(value.kind==='document'){
  if(!Object.hasOwn(HANDOUT_STYLES,value.template)||typeof value.title!=='string'||typeof value.body!=='string'||value.title.length>80||value.body.length>MAX_HANDOUT_BODY||!value.body.trim())return null;
  const doc={kind:'document',template:value.template,title:value.title,body:value.body,ts:value.ts};
  if(value.template==='led'){doc.motion=['static','left','right'].includes(value.motion)?value.motion:'static';doc.speed=['slow','normal','fast'].includes(value.speed)?value.speed:'normal'}return doc;
 }
 if(value.kind==='drawing'){const drawing=cleanDrawing(value.drawing);return drawing?{kind:'drawing',drawing,ts:value.ts}:null}
 if(value.kind==='npc'){const npc=cleanPublicNPC(value.npc);return npc?{kind:'npc',npc,ts:value.ts}:null}
 if(value.kind!==undefined&&value.kind!=='image')return null;
 if(typeof value.url!=='string'||value.url.length>=350000||(value.url&&!imagePattern.test(value.url)))return null;
 return{kind:'image',url:value.url,name:typeof value.name==='string'?value.name.slice(0,80):'',ts:value.ts};
}
