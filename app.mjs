import {rollFormula,level,damageBonus} from './dice.mjs';
import {DiceRenderer} from './render-dice.mjs?v=f783d50';
import {RoomSync,newSecret,validSecret} from './sync.mjs';
import {HANDOUT_STYLES,MAX_HANDOUT_BODY,MAX_PORTRAIT,cleanPortrait,cleanScene} from './handouts.mjs?v=handouts1';
const $=id=>document.getElementById(id), el=(name,cls,text)=>{const x=document.createElement(name);if(cls)x.className=cls;if(text!==undefined)x.textContent=text;return x};const clamp=(v,min,max)=>Math.min(max,Math.max(min,Number(v)||0));const txt=(x,n=80)=>typeof x==='string'?x.slice(0,n):'';const button=(text,cls,fn)=>{const b=el('button',cls,text);b.type='button';b.addEventListener('click',fn);return b};const uid=()=>crypto.randomUUID();const load=(k,fallback)=>{try{return JSON.parse(localStorage.getItem(k))??fallback}catch{return fallback}};const save=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
const statNames={STR:'筋力',CON:'体力',POW:'精神力',DEX:'敏捷性',APP:'外見',SIZ:'体格',INT:'知性',EDU:'教育',LUCK:'幸運'};
const defaults=()=>({name:'探索者',portrait:'',portraitRev:0,edition:'7',stats:{STR:50,CON:60,POW:65,DEX:70,APP:55,SIZ:65,INT:75,EDU:70,LUCK:60},hp:12,hpMax:12,san:65,sanMax:99,mp:13,mpMax:13,skills:[{name:'目星',value:75},{name:'聞き耳',value:60},{name:'図書館',value:70},{name:'心理学',value:50},{name:'回避',value:35},{name:'近接戦闘',value:25},{name:'説得',value:45},{name:'鍵開け',value:30},{name:'応急手当',value:30},{name:'オカルト',value:55}],custom:[]});
function cleanSheet(v){const base=defaults();if(!v||typeof v!=='object')return base;const o={...base,name:txt(v.name,40)||'探索者',edition:v.edition==='6'?'6':'7',portrait:cleanPortrait(v.portrait),portraitRev:Number.isSafeInteger(v.portraitRev)&&v.portraitRev>=0?v.portraitRev:0,stats:{},skills:[],custom:[]};for(const k of Object.keys(statNames))o.stats[k]=clamp(v.stats?.[k]??base.stats[k],0,999);for(const k of ['hp','hpMax','san','sanMax','mp','mpMax'])o[k]=clamp(v[k]??base[k],0,999);o.skills=(Array.isArray(v.skills)?v.skills:base.skills).slice(0,100).filter(x=>x&&typeof x.name==='string').map(x=>({name:txt(x.name,40),value:clamp(x.value,0,100)}));o.custom=(Array.isArray(v.custom)?v.custom:[]).slice(0,50).filter(x=>x&&x.name&&x.formula).map(x=>({id:txt(x.id,70)||uid(),name:txt(x.name,50),formula:txt(x.formula,180),success:txt(x.success,180),failure:txt(x.failure,180)}));return o}
let sheet=cleanSheet(load('table-sheet-v1',defaults())),self=uid(),room='',peers=new Map(),view='self',logs=[],sceneState={url:'',name:'',ts:0},zoom=1,latest=null,rollTimer=null,queue=[],animating=false,dialogHandler=null,sheetSendTimer=null,heartbeat=null;const renderer=new DiceRenderer($('dice-canvas'));
const roomSync=new RoomSync({onMessage:receive,onStatus(status){$('connection').lastChild.textContent=' '+status;$('connection').classList.toggle('online',status==='共有中');if(status==='共有中'){send('request',{});publishSheet(true);}}});
function vars(s=sheet){const v={...s.stats,HP:s.hp,SAN:s.san,MP:s.mp,DB:damageBonus(s.edition,s.stats.STR,s.stats.SIZ),IDE:s.edition==='6'?s.stats.INT*5:s.stats.INT};for(const sk of s.skills)if(!Object.hasOwn(v,sk.name))v[sk.name]=sk.value;return v}
function presetsFor(s){const list=[{name:'目星',formula:'1D100<=目星'},{name:'聞き耳',formula:'1D100<=聞き耳'},{name:'図書館',formula:'1D100<=図書館'},{name:'SANチェック',formula:'1D100<=SAN'},{name:'幸運',formula:'1D100<=LUCK'}];if(s.edition==='6')list.push({name:'キック',formula:'1D100<=キック',success:'1D6+DB'},{name:'こぶし',formula:'1D100<=こぶし',success:'1D3+DB'});else list.push({name:'格闘',formula:'1D100<=近接戦闘',success:'1D3+DB'});return [...list.map((p,i)=>({...p,id:'base-'+i})),...s.custom]}
function publishSheet(withPortrait=false){
 const {portrait,...data}=sheet;
 send('sheet',{sheet:data,portraitRev:sheet.portraitRev});
 if(withPortrait)send('portrait',{portrait,rev:sheet.portraitRev});
}
function persist(){save('table-sheet-v1',sheet);clearTimeout(sheetSendTimer);sheetSendTimer=setTimeout(()=>{publishSheet();renderPortraitGallery()},250);$('db').textContent=vars().DB}
function currentPortrait(){return view==='self'?sheet.portrait:peers.get(view)?.portrait??''}
function renderPortraitEditor(){const portrait=currentPortrait();const editable=view==='self';const image=$('portrait-image');$('portrait-preview').hidden=!portrait;$('add-portrait').hidden=!editable;$('add-portrait').textContent=portrait?'立ち絵を変更':'＋ 立ち絵';$('remove-portrait').hidden=!editable||!portrait;$('portrait-preview').setAttribute('aria-label','立ち絵を拡大');if(portrait)image.src=portrait;else image.removeAttribute('src')}
function openPortrait(name,data){if(!data)return;openDialog(name+' の立ち絵','閉じる',()=>{const img=el('img','portrait-large');img.src=data;img.alt=name+'の立ち絵';$('dialog-content').append(img);return()=>{}})}
function renderPortraitGallery(){
 const gallery=$('portrait-gallery'),items=[{id:'self',name:sheet.name||'探索者',portrait:sheet.portrait,rev:sheet.portraitRev},...Array.from(peers,([id,p])=>({id,name:p.sheet?.name||'探索者',portrait:p.portrait,rev:p.portraitRev}))].filter(x=>x.portrait);
 // Avoid recreating images or restarting image decoding for unrelated room messages.
 const fingerprint=JSON.stringify(items.map(x=>[x.id,x.name,x.rev,x.portrait.length]));if(gallery.dataset.fingerprint===fingerprint)return;gallery.dataset.fingerprint=fingerprint;
 gallery.replaceChildren();gallery.hidden=!items.length;for(const p of items){const tile=button('','',()=>openPortrait(p.name,p.portrait));tile.title=p.name+'の立ち絵を拡大';const img=el('img');img.alt='';img.src=p.portrait;tile.append(img,el('span','',p.name));gallery.append(tile)}
}
function updatePortrait(data){
 sheet.portrait=cleanPortrait(data);sheet.portraitRev=Math.max(Date.now(),sheet.portraitRev+1);
 persist();publishSheet(true);renderPortraitEditor();renderPortraitGallery();
}
async function compressPortrait(f){
 if(!/^image\/(jpeg|png|webp|gif)$/.test(f.type)||f.size>15e6)throw Error('PNG・JPEG・WebP・GIF、15MB以下の画像を選択してください');
 const bmp=await createImageBitmap(f),canvas=el('canvas'),ctx=canvas.getContext('2d');
 if(!ctx){bmp.close();throw Error('画像を読み込めませんでした')}
 try{let size=1000;for(let attempt=0;attempt<8;attempt++){
  const factor=Math.min(1,size/Math.max(bmp.width,bmp.height));canvas.width=Math.max(1,Math.round(bmp.width*factor));canvas.height=Math.max(1,Math.round(bmp.height*factor));ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(bmp,0,0,canvas.width,canvas.height);
  // WebP preserves transparency; PNG fallback also retains an alpha channel.
  const data=canvas.toDataURL('image/webp',Math.max(.56,.88-attempt*.045));if(data.length<=MAX_PORTRAIT&&cleanPortrait(data))return data;size*=.8;
 }throw Error('画像を小さくしてください')}finally{bmp.close()}
}
$('add-portrait').onclick=()=>$('portrait-file').click();
$('portrait-preview').onclick=()=>openPortrait(view==='self'?sheet.name:peers.get(view)?.sheet?.name||'探索者',currentPortrait());
$('remove-portrait').onclick=()=>{if(view==='self')updatePortrait('')};
$('portrait-file').onchange=async e=>{try{const f=e.target.files[0];if(!f)return;const data=await compressPortrait(f);updatePortrait(data);toast('立ち絵を登録しました')}catch(err){toast(err.message)}finally{e.target.value=''}};
function toast(message){$('toast').textContent=message;$('toast').hidden=false;clearTimeout(toast.t);toast.t=setTimeout(()=>$('toast').hidden=true,3800)}
function number(value,min,max,onChange,label){const x=el('input');x.type='number';x.min=min;x.max=max;x.value=value;x.setAttribute('aria-label',label);x.onchange=()=>{x.value=clamp(x.value,min,max);onChange(Number(x.value))};return x}
function renderSheet(){const s=view==='self'?sheet:peers.get(view)?.sheet??sheet,editable=view==='self';renderPortraitEditor();$('character-name').value=s.name;$('character-name').disabled=!editable;$('edition').value=s.edition;$('edition').disabled=!editable;$('add-skill').disabled=!editable;$('export-sheet').disabled=!editable;$('import-sheet').disabled=!editable;$('vitals').replaceChildren();for(const [key,label] of [['hp','HP'],['san','SAN'],['mp','MP']]){const wrap=el('div','vital'),l=el('label','',label),group=el('div','vital-input');let a=number(s[key],0,999,v=>{s[key]=v;persist()},`${label} 現在値`),b=number(s[key+'Max'],0,999,v=>{s[key+'Max']=v;persist()},`${label} 最大値`);a.disabled=b.disabled=!editable;b.className='max';group.append(a,el('span','slash','/'),b);wrap.append(l,group);$('vitals').append(wrap)}$('stats').replaceChildren();for(const [key,label] of Object.entries(statNames)){const box=el('label','stat');box.append(el('span','',`${key}（${label}）`));const val=number(s.stats[key],0,999,v=>{s.stats[key]=v;persist()},key);val.disabled=!editable;box.append(val);$('stats').append(box)}$('db').textContent=vars(s).DB;$('skills').replaceChildren();s.skills.forEach((sk,i)=>{const row=el('div','skill-row');const name=el('span','skill-name',sk.name);name.title=sk.name;const value=number(sk.value,0,100,v=>{sk.value=v;persist();renderPresets()},`${sk.name} 技能値`);value.disabled=!editable;const actions=el('div','skill-actions');const roll=button('⬡ ロール','outline-gold',()=>perform(sk.name,`1D100<=${sk.value}`));roll.disabled=!editable;const edit=button('⋯','edit',()=>skillDialog(i));edit.title=sk.name+'を編集';edit.disabled=!editable;actions.append(roll,edit);row.append(name,value,actions);$('skills').append(row)})}
function renderPresets(){const list=$('presets');list.replaceChildren();for(const p of presetsFor(sheet)){const row=el('div','preset'),copy=el('div','preset-copy');copy.append(el('b','',p.name),el('small','',p.formula+(p.success?' → '+p.success:'')));const run=button('▷ 実行','outline-gold',()=>perform(p.name,p.formula,p));row.append(copy,run);const edit=button('⋯','edit',()=>presetDialog(p));edit.title=p.name+' の設定';row.append(edit);list.append(row)}}
function renderMembers(){const list=$('sheet-select');list.replaceChildren(new Option('自分','self'));for(const [id,p]of peers)if(p.sheet)list.append(new Option(p.sheet.name,id));if(view!=='self'&&!peers.has(view)){view='self';renderSheet()}list.value=view;$('member-count').textContent=room?`人数：${peers.size+1}`:'';renderPortraitGallery()}
function changeEdition(edition){if(sheet.edition===edition)return;const to6=edition==='6';for(const k of Object.keys(sheet.stats)){if(k==='LUCK')continue;sheet.stats[k]=to6?Math.round(sheet.stats[k]/5):sheet.stats[k]*5}sheet.edition=edition;const ensure=(name,value)=>{if(!sheet.skills.some(s=>s.name===name))sheet.skills.push({name,value})};if(to6){ensure('キック',25);ensure('こぶし',50)}else ensure('近接戦闘',25);persist();renderSheet();renderPresets();toast('版を切り替えました。能力値・技能を確認してください。')}
$('character-name').addEventListener('input',e=>{sheet.name=txt(e.target.value,40);persist()});$('edition').onchange=e=>changeEdition(e.target.value);$('sheet-select').onchange=e=>{view=e.target.value;renderSheet()};
function field(label,value='',type='text',placeholder=''){const l=el('label','field',label),i=el('input');i.type=type;i.value=value;i.placeholder=placeholder;i.maxLength=180;l.append(i);$('dialog-content').append(l);return i}
function openDialog(title,submit,builder){$('dialog-title').textContent=title;$('dialog-submit').textContent=submit;$('dialog-content').replaceChildren();$('dialog-error').textContent='';dialogHandler=builder();$('dialog').showModal()}
$('dialog-form').onsubmit=async e=>{e.preventDefault();try{await dialogHandler();$('dialog').close()}catch(err){$('dialog-error').textContent=err.message}};$('dialog-close').onclick=$('dialog-cancel').onclick=()=>$('dialog').close();
function skillDialog(i=-1){const old=sheet.skills[i];openDialog(old?'技能を編集':'技能を追加','保存',()=>{const name=field('技能名',old?.name??''),value=field('技能値',old?.value??0,'number');value.min=0;value.max=100;if(old)$('dialog-content').append(button('技能を削除','danger',()=>{sheet.skills.splice(i,1);persist();renderSheet();renderPresets();$('dialog').close()}));return()=>{const n=txt(name.value.trim(),40);if(!n)throw Error('技能名を入力してください');if(sheet.skills.some((s,j)=>j!==i&&s.name===n))throw Error('同じ技能が存在します');const obj={name:n,value:clamp(value.value,0,100)};if(old)sheet.skills[i]=obj;else sheet.skills.push(obj);persist();renderSheet();renderPresets()}})}$('add-skill').onclick=()=>skillDialog();
function presetDialog(p){const custom=p&&!p.id.startsWith('base-');openDialog(custom?'プリセットを編集':p?'プリセットをコピー':'プリセットを追加','保存',()=>{const n=field('行動名',p?.name??''),f=field('判定・計算式',p?.formula??'1D100'),s=field('成功後の式（任意）',p?.success??'','text','例：1D6+DB'),r=field('失敗後の式（任意）',p?.failure??'','text','例：1D3');$('dialog-content').append(el('p','notice','追加の計算式は、判定結果の下に表示されるボタンから振れます。戦闘では命中の確定後に実行してください。'));if(custom)$('dialog-content').append(button('プリセットを削除','danger',()=>{sheet.custom=sheet.custom.filter(x=>x.id!==p.id);persist();renderPresets();$('dialog').close()}));return()=>{if(!n.value.trim())throw Error('行動名を入力してください');rollFormula(f.value,vars(),()=>1);if(s.value.trim())rollFormula(s.value,vars(),()=>1);if(r.value.trim())rollFormula(r.value,vars(),()=>1);const obj={id:custom?p.id:uid(),name:txt(n.value.trim(),50),formula:txt(f.value,180),success:txt(s.value,180),failure:txt(r.value,180)};if(custom)sheet.custom=sheet.custom.map(x=>x.id===p.id?obj:x);else sheet.custom.push(obj);persist();renderPresets()}})}$('add-preset').onclick=()=>presetDialog();
function perform(name,formula,preset={}){try{const result=rollFormula(formula,vars());const status=level(result,sheet.edition);const event={id:uid(),at:Date.now(),who:self,player:sheet.name||'探索者',name:txt(name,50)||'ダイスロール',formula:txt(formula,180),total:result.total,target:result.target,operator:result.operator,success:result.success,rolls:result.rolls,status,effect:result.success===true?txt(preset.success,180):result.success===false?txt(preset.failure,180):''};$('formula-error').textContent='';addRoll(event,true);send('roll',{event});return true}catch(e){$('formula-error').textContent=e.message;toast(e.message);return false}}
function validRoll(e){return e&&typeof e.id==='string'&&typeof e.who==='string'&&Number.isFinite(e.at)&&Number.isFinite(e.total)&&Array.isArray(e.rolls)&&e.rolls.length<=100&&e.rolls.every(x=>Number.isInteger(x.sides)&&x.sides>0&&x.sides<=10000&&Number.isInteger(x.value)&&x.value>=1&&x.value<=x.sides)}
function addRoll(event,animate){if(!validRoll(event)||logs.some(x=>x.id===event.id))return;const e={...event,name:txt(event.name,50),player:txt(event.player,40),formula:txt(event.formula,180),status:txt(event.status,30),effect:txt(event.effect,180)};logs.push(e);logs.sort((a,b)=>b.at-a.at);logs=logs.slice(0,200);renderLog();if(animate){queue.push(e);nextRoll()}}
function nextRoll(){if(animating||!queue.length)return;const e=queue.shift();const skip=$('skip-roll').checked||matchMedia('(prefers-reduced-motion: reduce)').matches;animating=true;latest=e;$('dice-empty').hidden=true;$('roll-overlay').hidden=false;$('roll-player').textContent=e.player;$('roll-caption').textContent=`${e.name}　${e.formula}${e.target!==null&&e.target!==undefined?'　目標 '+e.target:''}`;$('roll-result').textContent='…';$('roll-detail').textContent='';$('effect-roll').hidden=true;renderer.play(e.rolls,{skip});rollTimer=setTimeout(()=>{const result=$('roll-result');result.replaceChildren(document.createTextNode(String(e.total)));if(e.status){result.append(document.createTextNode(' → '),el('span',e.success===false||e.status==='ファンブル'?'result-bad':'result-good',e.status))}$('roll-detail').textContent=e.rolls.length?`出目: ${e.rolls.map(r=>r.value).join(', ')}${e.rolls.length>12?'（演出は最大12個）':''}`:'';if(e.effect&&e.who===self){$('effect-roll').hidden=false;$('effect-roll').textContent='追加ロール '+e.effect;$('effect-roll').onclick=()=>{if(perform(e.name+'・効果',e.effect))$('effect-roll').hidden=true}}animating=false;if(queue.length)rollTimer=setTimeout(nextRoll,800)},skip?0:1570)}
function clearTable(){clearTimeout(rollTimer);queue=[];animating=false;latest=null;renderer.clear();$('dice-empty').hidden=false;$('roll-overlay').hidden=true}
function renderLog(){const root=$('logs');root.replaceChildren();if(!logs.length){root.append(el('p','hint','まだロールされていません。'));return}for(const e of logs){const box=el('div','log-entry'),left=el('div'),right=el('div');const line=el('div','log-person');line.append(el('span','time',new Date(e.at).toLocaleTimeString('ja-JP',{hour:'2-digit',minute:'2-digit'})),document.createTextNode(e.player));left.append(line,el('div','log-title',e.name),el('div','log-formula',e.formula));right.append(el('div','log-number',String(e.total)),el('div',`log-level ${e.success===false?'result-bad':'result-good'}`,e.status));box.append(left,right);box.title=e.rolls.map(r=>`D${r.sides}: ${r.value}`).join(', ');root.append(box)}}
$('roll-form').onsubmit=e=>{e.preventDefault();perform($('action-name').value,$('formula').value)};$('clear-formula').onclick=()=>{$('formula').value='';$('action-name').value='';$('formula-error').textContent='';$('formula').focus()};$('clear-table').onclick=()=>{clearTable();send('table-clear',{})};for(const n of [4,6,8,10,12,20,100])$('quick-dice').append(button('D'+n,'',()=>{$('formula').value='1D'+n;perform($('action-name').value,'1D'+n)}));
function download(name,obj){const blob=new Blob([JSON.stringify(obj,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}$('export-sheet').onclick=()=>download('character.json',sheet);$('export-log').onclick=()=>download('table-log.json',logs);$('import-sheet').onclick=()=>$('sheet-file').click();$('sheet-file').onchange=async e=>{try{const f=e.target.files[0];if(!f)return;if(f.size>500000)throw Error('キャラシが大きすぎます');const oldRev=sheet.portraitRev;sheet=cleanSheet(JSON.parse(await f.text()));sheet.portraitRev=Math.max(Date.now(),oldRev+1);persist();publishSheet(true);renderSheet();renderPresets();renderPortraitGallery();toast('読み込みました')}catch(err){toast('読み込み失敗: '+err.message)}finally{e.target.value=''}};
function renderHandout(container,data){
 const card=el('article','handout-card handout-'+data.template);
 if(data.title.trim())card.append(el('h3','',data.title));
 card.append(el('div','handout-body',data.body));container.replaceChildren(card);return card;
}
function renderScene(){
 const isDoc=sceneState.kind==='document',hasImage=!!sceneState.url,has=isDoc||hasImage;
 $('scene-image').hidden=!hasImage;$('scene-document').hidden=!isDoc;$('scene-empty').hidden=has;$('scene-overlay').hidden=!has;
 if(hasImage)$('scene-image').src=sceneState.url;else $('scene-image').removeAttribute('src');
 if(isDoc)renderHandout($('scene-document'),sceneState);else $('scene-document').replaceChildren();
 $('edit-document').textContent=isDoc?'資料を編集':'資料を作成';$('replace-image').textContent=isDoc?'画像に変更':'画像を変更';
 zoom=1;updateZoom();
}
const validScene=s=>!!cleanScene(s);
function setScene(s,broadcast=true){const value=cleanScene(s);if(!value)return;sceneState=value;renderScene();if(broadcast)send('scene',{scene:sceneState})}
function sceneStamp(){return Math.max(Date.now(),sceneState.ts+1)}
function documentDialog(){
 const old=sceneState.kind==='document'?sceneState:null;
 openDialog(old?'資料を編集':'資料を作成','全員に表示',()=>{
  const selectLabel=el('label','field','資料の種類'),select=el('select');select.setAttribute('aria-label','資料の種類');
  for(const [id,label] of Object.entries(HANDOUT_STYLES))select.append(new Option(label,id));
  select.value=old?.template||'paper';selectLabel.append(select);$('dialog-content').append(selectLabel);
  const title=field('題名（任意）',old?.title??'','text','例：古びたメモ');title.maxLength=80;
  const label=el('label','field','本文'),body=el('textarea');body.value=old?.body??'';body.maxLength=MAX_HANDOUT_BODY;body.placeholder='探索者に見せたい文章を入力';body.rows=5;label.append(body);$('dialog-content').append(label);
  const preview=el('div','dialog-handout-preview');preview.setAttribute('aria-label','資料のプレビュー');$('dialog-content').append(preview);
  const update=()=>renderHandout(preview,{template:select.value,title:title.value,body:body.value||'ここに本文が表示されます。'});
  for(const input of [select,title,body])input.addEventListener('input',update);update();
  return()=>{const scene={kind:'document',template:select.value,title:title.value,body:body.value,ts:sceneStamp()};if(!cleanScene(scene))throw Error('資料の本文を入力してください');setScene(scene);toast(room?'資料を共有しました':'資料を表示しました')};
 });
}
$('create-document').onclick=$('edit-document').onclick=documentDialog;
async function compressImage(f){if(!/^image\/(jpeg|png|webp|gif)$/.test(f.type)||f.size>15e6)throw Error('PNG・JPEG・WebP・GIF、15MB以下の画像を選択してください');const bmp=await createImageBitmap(f);const canvas=el('canvas'),ctx=canvas.getContext('2d');let size=1280;for(let attempt=0;attempt<6;attempt++){const sc=Math.min(1,size/Math.max(bmp.width,bmp.height));canvas.width=Math.max(1,Math.round(bmp.width*sc));canvas.height=Math.max(1,Math.round(bmp.height*sc));ctx.fillStyle='#151515';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bmp,0,0,canvas.width,canvas.height);const data=canvas.toDataURL('image/jpeg',.80-attempt*.07);if(data.length<340000){bmp.close();return data}size*=.8}bmp.close();throw Error('画像を小さくしてください')}
$('share-image').onclick=$('replace-image').onclick=()=>$('image-file').click();$('image-file').onchange=async e=>{try{const f=e.target.files[0];if(!f)return;const url=await compressImage(f);setScene({kind:'image',url,name:f.name,ts:sceneStamp()});toast('画像を共有しました')}catch(err){toast(err.message)}finally{e.target.value=''}};$('clear-image').onclick=()=>setScene({kind:'image',url:'',name:'',ts:sceneStamp()});function updateZoom(){$('zoom-value').textContent=Math.round(zoom*100)+'%';$('scene-image').style.transform=`scale(${zoom})`;const card=$('scene-document').firstElementChild;if(card)card.style.zoom=String(zoom)}$('zoom-out').onclick=()=>{zoom=clamp(zoom-.25,.5,3);updateZoom()};$('zoom-in').onclick=()=>{zoom=clamp(zoom+.25,.5,3);updateZoom()};$('fullscreen-scene').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await $('scene').requestFullscreen()}catch{toast('全画面表示に対応していません')}};
function send(type,payload){if(!room)return;roomSync.send({id:uid(),from:self,type,...payload}).catch(()=>toast('共有データの送信に失敗しました'))}
function receive(m){
 if(!room||!m||m.from===self||typeof m.from!=='string'||m.from.length>90)return;
 const peer=peers.get(m.from)??{};peer.seen=Date.now();
 if(m.type==='leave'){peers.delete(m.from);renderMembers();renderSheet();return}
 peers.set(m.from,peer);
 if(m.type==='sheet'){
  peer.sheet=cleanSheet(m.sheet);
  if(m.sheet?.portrait){peer.portrait=cleanPortrait(m.sheet.portrait)}
  if(Number.isSafeInteger(m.portraitRev)&&m.portraitRev>=0&&m.portraitRev!==(peer.portraitRev??0)&&Date.now()-(peer.portraitRequested??0)>5000){
   peer.portraitRequested=Date.now();send('portrait-request',{to:m.from});
  }
  if(view===m.from)renderSheet();
 }else if(m.type==='portrait'){
  if(Number.isSafeInteger(m.rev)&&m.rev>=0&&m.rev>=(peer.portraitRev??0)&&(m.portrait===''||cleanPortrait(m.portrait))){
   peer.portrait=cleanPortrait(m.portrait);peer.portraitRev=m.rev;if(view===m.from)renderPortraitEditor();
  }
 }else if(m.type==='portrait-request'&&m.to===self){
  send('portrait',{portrait:sheet.portrait,rev:sheet.portraitRev});
 }else if(m.type==='request'){
  publishSheet(true);send('snapshot',{to:m.from,scene:sceneState,logs:logs.slice(0,60)});
 }else if(m.type==='snapshot'&&m.to===self){
  if(validScene(m.scene)&&m.scene.ts>sceneState.ts)setScene(m.scene,false);if(Array.isArray(m.logs))m.logs.slice(0,60).forEach(e=>addRoll(e,false));
 }else if(m.type==='scene'){
  if(validScene(m.scene)&&m.scene.ts>=sceneState.ts)setScene(m.scene,false);
 }else if(m.type==='roll'){addRoll(m.event,true)}else if(m.type==='table-clear'){clearTable()}
 renderMembers();
}
function roomURL(){const u=new URL(location.href);u.hash='room='+room;return u.href}
function uiRoom(){const active=!!room;$('create-room').hidden=active;$('join-room').hidden=active;$('copy-room').hidden=!active;$('leave-room').hidden=!active;$('room-label').textContent=active?'ルーム：'+room.slice(0,8):'';$('connection').lastChild.textContent=active?' 接続中':' オフライン';$('connection').classList.remove('online');renderMembers()}
async function enter(secret){if(!validSecret(secret))throw Error('招待URLまたは32桁の招待コードを確認してください');if(room)leave();room=secret;peers.clear();view='self';logs=[];renderLog();clearTable();sceneState={url:'',name:'',ts:0};renderScene();history.replaceState(null,'',roomURL());uiRoom();await roomSync.open(secret);send('request',{});publishSheet(true);clearInterval(heartbeat);heartbeat=setInterval(()=>{publishSheet();for(const [k,p] of peers)if(Date.now()-p.seen>75000)peers.delete(k);renderMembers()},20000);renderSheet()}
function leave(){if(room)send('leave',{});roomSync.close();clearInterval(heartbeat);room='';peers.clear();view='self';history.replaceState(null,'',location.pathname+location.search);uiRoom();renderSheet();toast('ルームから退出しました')}
$('create-room').onclick=()=>{openDialog('ルームを作成','作成',()=>{$('dialog-content').append(el('p','notice','招待URLを知っている人が参加できます。公開MQTTテストサーバーを使用します。セッションは保存されず、接続が切れることがあります。個人情報を入れず、信頼できる人と使ってください。'));return()=>enter(newSecret())})};$('join-room').onclick=()=>{openDialog('ルームに参加','参加',()=>{const code=field('招待URLまたは招待コード','','text','https://…/#room=…');$('dialog-content').append(el('p','notice','招待URLは第三者に公開しないでください。'));return()=>{const s=code.value.trim(),secret=s.includes('#room=')?s.split('#room=')[1]:s;return enter(secret)}})};$('leave-room').onclick=leave;$('copy-room').onclick=async()=>{try{await navigator.clipboard.writeText(roomURL());toast('招待URLをコピーしました')}catch{openDialog('招待URL','閉じる',()=>{const i=field('このURLを共有',roomURL());i.readOnly=true;i.select();return()=>{}})}};
renderSheet();renderPresets();renderMembers();renderLog();renderScene();const initial=new URLSearchParams(location.hash.slice(1)).get('room');if(initial){if(validSecret(initial))enter(initial).catch(e=>toast(e.message));else toast('招待URLが不正です')}
