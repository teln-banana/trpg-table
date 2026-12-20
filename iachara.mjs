import {derivedStats} from './sheet-stats.mjs?v=rollchain1';

const abilities=['STR','CON','POW','DEX','APP','SIZ','INT','EDU'];
const normalize=s=>s.normalize('NFKC').trim();
const numeric=v=>typeof v==='number'&&Number.isInteger(v)&&v>=0&&v<=999?v:
 typeof v==='string'&&/^\d{1,3}$/.test(normalize(v))?Number(normalize(v)):undefined;
const label=s=>({正気度:'SAN',幸運:'LUCK',正気度ポイント:'SAN'}[s]??s.toUpperCase());
function put(raw,key,v,max){
 if(typeof key!=='string')return;
 key=label(normalize(key));
 const n=numeric(v);
 if(n===undefined)return;
 if(abilities.includes(key)||key==='LUCK')raw.stats[key]=n;
 if(['HP','MP','SAN'].includes(key)){
  const k=key.toLowerCase();
  raw[k]=n;
  if(numeric(max)!==undefined)raw[k+'Max']=numeric(max)
 }
}
function skill(raw,name,total,job,personal){
 name=name.trim().replace(/\(\s*\)$/,'').replace(/^こぶし[（(]パンチ[）)]$/,'こぶし')
  .replace(/^近接戦闘[（(]格闘[）)]$/,'近接戦闘');
 if(!name||numeric(total)===undefined)return;
 if(total>100)raw.notes.add('100を超える技能は100に調整します。');
 if(name.length>40)raw.notes.add('技能名は40文字までです。');
 const row={name:name.slice(0,40),value:Math.min(+total,100)};
 // Keep the total authoritative. Include growth and other adjustments in the base.
 if(job>=0&&personal>=0&&job+personal<=row.value)
  Object.assign(row,{base:row.value-job-personal,occupation:job,interest:personal,baseAuto:false});
 if(raw.skills.size>=100&&!raw.skills.has(row.name)){raw.notes.add('技能は先頭100件までです。');return}
 raw.skills.set(row.name,row)
}
function readText(s,raw){
 let section='';
 for(const part of s.split(/\r\n?|\n/)){
  if(part.length>1024)continue;
  const line=normalize(part);
  if(!line)continue;
  const title=/^いあきゃらテキスト\s*(?:第)?([67])版/.exec(line);
  if(title){raw.edition=title[1];continue}
  if(/^【/.test(line)){
   if(section==='skills')break;
   if(line.startsWith('【基本情報】'))section='name';
   else if(line.startsWith('【能力値】'))section='stats';
   else if(line.startsWith('【技能'))section='header';
   else section='other';
   continue
  }
  if(/^『/.test(line)){
   section=/技能』/.test(line)?'skills':'other';continue
  }
  if(section==='name'&&/^名前\s*:/.test(line))raw.name=part.replace(/^\s*名前\s*[:：]\s*/,'').trim();
  if(section==='stats'){
   const m=/^(\S+)\s*[:：]?\s+(\d{1,3})(?:\s*\/\s*(\d{1,3}))?(?:\s|$)/.exec(line);
   if(m)put(raw,m[1].replace(/:$/,''),m[2],m[3])
  }
  if(section==='skills'&&line.length<512){
   const cells=line.split(/\s+/);
   let i=cells.length;
   while(i>1&&cells.length-i<6&&/^[+-]?\d+%?$/.test(cells[i-1]))i--;
   if(i===cells.length)continue;
   const values=cells.slice(i).map(x=>Number(x.replace(/%$/,'')));
   skill(raw,cells.slice(0,i).join(' '),values[0],values[2],values[3])
  }
 }
}
function readPiece(d,raw){
 raw.name=d.name;
 for(const entries of [d.params,d.status]){
  if(!Array.isArray(entries))continue;
  for(const item of entries){
   if(item?.label==='BLD'||item?.label==='MOV')raw.edition='7';
   put(raw,item?.label,item?.value,item?.max)
  }
 }
 const commands=typeof d.commands==='string'?d.commands:'';
 for(const line of commands.split(/\r\n?|\n/)){
  if(line.length>400)continue;
  const m=/^(?:CCB?|1D100)\s*<=\s*(\d{1,3})\s*%?\s*【([^】]+)】/i.exec(normalize(line));
  if(!m)continue;
  const name=m[2].trim();
  if(name==='幸運'){put(raw,name,m[1]);continue}
  if(abilities.includes(name)||['アイデア','知識','SAN','正気度','正気度ロール','SANチェック'].includes(name))continue;
  skill(raw,name,m[1])
 }
 // The exported piece often uses current SAN as its meter maximum.
 if(raw.sanMax===raw.san)delete raw.sanMax;
 raw.notes.add('技能は駒のチャットパレットに含まれる数値判定だけを取り込みます。')
}
export function parseSheet(source){
 const s=source.trim();
 if(!s||s.length>2500000)throw Error('キャラシの内容とサイズを確認してください。');
 const raw={stats:{},skills:new Map(),notes:new Set()};
 const json=s.startsWith('{');
 if(json){
  let data;
  try{data=JSON.parse(s)}catch{throw Error('JSONを最後まで貼り付けてください。')}
  if(data.kind==='character'&&data.data)readPiece(data.data,raw);
  else if(['6','7'].includes(data.edition)&&data.stats&&abilities.every(k=>numeric(data.stats[k])!==undefined)&&Array.isArray(data.skills))
   return {format:'TABLE JSON',native:true,sheet:data,notes:[]};
  else throw Error('このJSONはキャラシとして認識できません。')
 }else readText(s,raw);
 const {stats,notes}=raw;
 const missing=abilities.filter(k=>stats[k]===undefined);
 if(missing.length)throw Error('能力値を読み取れません。いあきゃらのTXT全文かココフォリア駒出力を指定してください。');
 const edition=raw.edition??(abilities.filter(k=>stats[k]>25).length>=3?'7':'6');
 const skills=[...raw.skills.values()];
 const name=typeof raw.name==='string'?raw.name.replace(/\s+\([^()]*\)$/,'').trim():'';
 if(!name)notes.add('名前がないため「探索者」にします。');
 if(!skills.length)notes.add('技能が見つかりません。技能欄は空になります。');
 const sheet={name:name.slice(0,40)||'探索者',edition,stats,skills,autoComplete:false,skillPointMode:false};
 const d=derivedStats(sheet);
 if(stats.LUCK===undefined){
  stats.LUCK=d.luck??0;
  notes.add('幸運がないため'+stats.LUCK+'に設定します。')
 }
 for(const k of ['hp','mp','san']){
  sheet[k+'Max']=raw[k+'Max']??(k==='san'?d.sanMax:raw[k]??d[k+'Max']);
  sheet[k]=raw[k]??(k==='san'?d.initialSAN:sheet[k+'Max'])
 }
 sheet.sanStart=sheet.san;
 return {format:json?'ココフォリア駒':'いあきゃら TXT',native:false,sheet,notes:[...notes]}
}
