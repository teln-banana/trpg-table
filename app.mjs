import {parseSheet} from './iachara.mjs?v=access1';
import {setupBooks,renderBook} from './book.mjs?v=book1';
import {icon,setupUI} from './ui.mjs?v=nocturne1';
import {MAX_STORED,MAX_SHOWN,cleanLibrary,cleanBoard,cleanMaterial,withMaterial,materialLabel,materialType} from './materials.mjs?v=book1';
import {maySend,invitation,invitationURL,observerName} from './watch.mjs?v=watch1';
import {cleanRules,validSeat,blockedBy,forcedObserver,playerRole} from './table-rules.mjs?v=access1';
import {sanityBand,shockFormula,sanityCheck} from './checks.mjs?v=table2';
import {setupChat} from './chat-ui.mjs?v=chat1';
import {VITALS,ABILITIES,portraitVitals,writableStat,statValue,statLabel,patchedSheet,createKeeperKeys,signEdit,verifyEdit,validPublicKey,signRules,verifyRules} from './player-stats.mjs?v=table2';
import {rollFormula,level,damageBonus,damageBonusToggle} from './dice.mjs?v=weapondb1';
import {derivedStats,applyDerived} from './sheet-stats.mjs?v=rollchain1';
import {OCCUPATION_STATS,cleanOccupationStat,SKILL_SUGGESTIONS,initialSkillValue,skillBudget,cleanSkillPoints,recalcSkillPoints,activateSkillPoints,setSkillAllocation,mythosSkill,cleanSkillModifier,effectiveSkillValue,publicSkills} from './skill-points.mjs?v=skillpoints1';
import {DiceRenderer} from './render-dice.mjs?v=f783d50';
import {RoomSync,newSecret,validSecret} from './sync.mjs?v=presence1';
import {Presence,PULSE_MS} from './presence.mjs?v=presence1';
import {HANDOUT_STYLES,MAX_HANDOUT_BODY,MAX_PORTRAIT,cleanPortrait,cleanScene} from './handouts.mjs?v=book1';
import {NPC_VISIBILITY_KEYS,cleanVisibility,defaultVisibility,projectNPC,projectPlayer,publicCharacterFields,cleanPublicNPC,publicNPCVars,shareableLogs,npcRollIsPrivate} from './npc.mjs?v=table2';
import {MAX_VARIANTS,cleanPortraitSet,editPortraitSet,sheetForSharing} from './portraits.mjs?v=portraits1';
import {vectorSVG,createDrawingEditor} from './drawing.mjs?v=keeper1';
const $=id=>document.getElementById(id), el=(name,cls,text)=>{const x=document.createElement(name);if(cls)x.className=cls;if(text!==undefined)x.textContent=text;return x};const clamp=(v,min,max)=>Math.min(max,Math.max(min,Number(v)||0));const txt=(x,n=80)=>typeof x==='string'?x.slice(0,n):'';const button=(text,cls,fn)=>{const b=el('button',cls,text);b.type='button';b.addEventListener('click',fn);return b};const uid=()=>crypto.randomUUID();const load=(k,fallback)=>{try{return JSON.parse(localStorage.getItem(k))??fallback}catch{return fallback}};const save=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch{return false}};
setupUI();
setupBooks(el,button);
const statNames={STR:'筋力',CON:'体力',POW:'精神力',DEX:'敏捷性',APP:'外見',SIZ:'体格',INT:'知性',EDU:'教育',LUCK:'幸運'};
const defaults=()=>({name:'探索者',portrait:'',portraitRev:0,portraitVariants:[],portraitSelected:'',autoComplete:false,skillPointMode:false,occupationStat:'EDU',edition:'7',stats:{STR:50,CON:60,POW:65,DEX:70,APP:55,SIZ:65,INT:75,EDU:70,LUCK:60},hp:12,hpMax:12,san:65,sanStart:65,sanMax:99,mp:13,mpMax:13,skills:[{name:'目星',value:75},{name:'聞き耳',value:60},{name:'図書館',value:70},{name:'心理学',value:50},{name:'回避',value:35},{name:'近接戦闘',value:25},{name:'説得',value:45},{name:'鍵開け',value:30},{name:'応急手当',value:30},{name:'オカルト',value:55}],custom:[]});
function cleanSheet(v,local=true){const base=defaults();if(!v||typeof v!=='object')return base;const o={...base,name:txt(v.name,40)||'探索者',edition:v.edition==='6'?'6':'7',autoComplete:local&&v.autoComplete===true,skillPointMode:local&&v.skillPointMode===true,occupationStat:cleanOccupationStat(v.occupationStat),portrait:cleanPortrait(v.portrait),portraitRev:Number.isSafeInteger(v.portraitRev)&&v.portraitRev>=0?v.portraitRev:0,stats:{},skills:[],custom:[]};for(const k of Object.keys(statNames))o.stats[k]=clamp(v.stats?.[k]??base.stats[k],0,999);for(const k of ['hp','hpMax','san','sanMax','mp','mpMax'])o[k]=clamp(v[k]??base[k],0,999);o.skills=(Array.isArray(v.skills)?v.skills:base.skills).slice(0,100).filter(x=>x&&typeof x.name==='string').map(x=>({name:txt(x.name,40),value:clamp(x.value,0,100),...(local?{...cleanSkillPoints(x),modifier:cleanSkillModifier(x.modifier)}:{})}));o.custom=(Array.isArray(v.custom)?v.custom:[]).slice(0,50).filter(x=>x&&x.name&&x.formula).map(x=>({id:txt(x.id,70)||uid(),name:txt(x.name,50),formula:txt(x.formula,180),success:txt(x.success,180),failure:txt(x.failure,180)}));if(local){Object.assign(o,cleanPortraitSet(v));recalcSkillPoints(o);if(o.autoComplete)applyDerived(o)}else{delete o.portraitVariants;delete o.portraitSelected}o.sanStart=Number.isInteger(v.sanStart)?clamp(v.sanStart,0,999):o.san;return o}
let sheet=cleanSheet(load('table-sheet-v1',defaults())),self=uid(),room='',peers=new Map(),view='self',logs=[],sceneState={url:'',name:'',ts:0},zoom=1,latest=null,rollTimer=null,queue=[],animating=false,dialogHandler=null,sheetSendTimer=null,heartbeat=null;let role=load('table-role-offline','player')==='keeper'?'keeper':'player';
let npcs=(Array.isArray(load('table-npcs-v1',[]))?load('table-npcs-v1',[]):[]).slice(0,24).filter(n=>n&&typeof n.id==='string'&&/^[a-zA-Z0-9_-]{1,70}$/.test(n.id)).map(n=>({id:n.id,ally:n.ally===true,visibility:cleanVisibility(n.visibility),sheet:cleanSheet(n.sheet)}));
let board={rev:0,items:[]},focusedCard='';
const watching=()=>role==='spectator';
$('watch-chat').onclick=()=>{if($('chat-panel').hidden)$('chat-toggle').click();$('chat-text').focus()};
$('watch-name').oninput=()=>chat.identity();
let npcTimer=null,npcSequence=0;
const pendingReveal=new Map();
const renderer=new DiceRenderer($('dice-canvas')),effectRenderer=new DiceRenderer($('effect-canvas'));
let pulseTimer=null,peerTimer=null,suspended=false;
const presence=new Presence(peers,{
 probe:id=>send('presence-check',{to:id}),
 removed:()=>renderMembers()
});
const chat=setupChat({$,el,button,send,toast,user:()=>({
 id:self,name:watching()?observerName($('watch-name').value,self):sheet.name.trim()||'探索者',kp:role==='keeper',active:!!room&&!suspended
})});
const roomSync=new RoomSync({
 onMessage:receive,
 onStatus(status,info){
  const c=$('connection'),ready=info.filter(r=>r.state==='ready').map(r=>r.name),describe=r=>r.name+'：'+(r.state==='ready'?'接続済み':r.state==='connecting'?'接続中':r.reason||'再接続待ち');
  c.lastChild.textContent=' '+status+(ready.length?'（'+ready.join(' / ')+'）':'');c.classList.toggle('online',status==='共有中');
  const detail=info.map(describe).join(' ／ ')+(ready.length?'':' ／ 別端末との通信はまだできません。');c.title=detail;c.setAttribute('aria-label',status+'。'+detail);
 },
 onReady(){send('request',{});publishSheet(true);publishNPCs(true);chat.history()}
});
function vars(s=sheet){const v={...s.stats,HP:s.hp,SAN:s.san,MP:s.mp,DB:damageBonus(s.edition,s.stats.STR,s.stats.SIZ),IDE:s.edition==='6'?s.stats.INT*5:s.stats.INT};for(const sk of s.skills)if(!Object.hasOwn(v,sk.name))v[sk.name]=effectiveSkillValue(sk);return v}
function presetsFor(s){const list=[{name:'目星',formula:'1D100<=目星'},{name:'聞き耳',formula:'1D100<=聞き耳'},{name:'図書館',formula:'1D100<=図書館'},{name:'SANチェック',formula:'1D100<=SAN'},sanityCheck('0/1D6 SANc'),{name:'ショックロール',formula:shockFormula(s.edition)},{name:'幸運',formula:'1D100<=LUCK'}];if(s.edition==='6')list.push({name:'キック',formula:'1D100<=キック',success:'1D6+DB'},{name:'こぶし',formula:'1D100<=こぶし',success:'1D3+DB'});else list.push({name:'格闘',formula:'1D100<=近接戦闘',success:'1D3+DB'});const base=list.map((p,i)=>({...p,id:'base-'+i,base:true}));
 const personal=s!==sheet&&role==='keeper'?(s.custom??[]).map(p=>({...p,npcOnly:true})):[];
 const custom=room&&role==='player'?rules.presets:sheet.custom;
 return [...custom.map(p=>({...p,shared:!!room})),...personal,...base]
}
function publishSheet(withPortrait=false){
 if(watching())return;
 const data={...sheetForSharing(sheet),skills:publicSkills(sheet.skills)};
 delete data.custom;publishRules(withPortrait);
 send('sheet',{sheet:data,portraitRev:sheet.portraitRev,sequence:++sheetSequence,statEdits:1});
 if(withPortrait)send('portrait',{portrait:sheet.portrait,rev:sheet.portraitRev});
}
function actorFor(id=view){
 if(id==='self')return {id,s:sheet,editable:!watching(),rollable:!watching()};
 if(id.startsWith('npc:')&&role==='keeper'){const npc=npcs.find(n=>n.id===id.slice(4));if(npc)return {id,s:npc.sheet,npc,editable:true,rollable:true}}
 if(id.startsWith('ally:')){const [,peerId,npcId]=id.split(':');const s=peers.get(peerId)?.npcs?.get(npcId);if(s)return {id,s,public:true,editable:false,rollable:!watching()}}
 const p=peers.get(id);if(p?.sheet)return {id,s:{...p.sheet,portrait:p.portrait??''},editable:false,rollable:false};
 return null;
}
const actor=()=>actorFor()??actorFor('self');
const actorVars=a=>a.public?publicNPCVars(a.s):vars(a.s);
const canPublishScene=()=>!room||role==='keeper';
function characterHandout(a){
 if(!a)return null;
 if(a.npc)return projectNPC(a.npc,true);
 if(a.public)return cleanPublicNPC(a.s);
 return projectPlayer(a.id==='self'?self:a.id,a.s);
}
function refreshCharacterHandout(a){
 if(!canPublishScene()||!board.items.some(x=>x.kind==='npc'))return;
 const npc=characterHandout(a);if(!npc)return;
 const card=board.items.find(x=>x.id==='card-'+npc.id);
 if(!card||JSON.stringify(npc)===JSON.stringify(card.npc))return;
 try{publishBoard(nextBoard(withMaterial(board.items,{...card,npc,ts:Date.now()})))}
 catch{hideMaterial(card.id);toast('容量の上限を超えたためキャラクター資料を外しました')}
}
function showCharacterHandout(){
 if(!canPublishScene())return;
 const npc=characterHandout(actor());
 if(!npc){toast('キャラクター資料を作成できませんでした');return}
 const card={id:'card-'+npc.id,kind:'npc',npc,ts:Date.now()};
 try{
  focusedCard='';
  publishBoard(nextBoard(withMaterial(board.items,card)));
  toast('公開項目を資料として表示しました')
 }catch(err){toast(err.message)}
}

function saveNPCs(){if(save('table-npcs-v1',npcs))return true;toast('NPCの保存容量が不足しています。JSON保存を利用してください。');return false}
function publishNPCs(withPortrait=false){
 if(role!=='keeper')return;
 const allies=npcs.filter(n=>n.ally).map(n=>projectNPC(n,false));
 send('npc-list',{npcs:allies,sequence:++npcSequence});
 if(withPortrait)for(const n of npcs.filter(n=>n.ally)){const data=projectNPC(n,true);if(data?.portrait)send('npc-portrait',{npcId:n.id,rev:data.portraitRev,portrait:data.portrait})}
}
function editableActor(a){return !!(!watching()&&a?.editable&&(a.npc?npcs.includes(a.npc)&&role==='keeper':a.s===sheet))}
function persistActor(a=actor(),withPortrait=false,{requireSave=false}={}){
 if(!editableActor(a))return false;
 recalcSkillPoints(a.s);if(a.s.autoComplete)applyDerived(a.s);
 const saved=a.npc?saveNPCs():save('table-sheet-v1',sheet);
 if(!saved&&!a.npc)toast('キャラシの保存容量が不足しています。JSON保存を利用してください。');
 if(!saved&&requireSave)return false;
 refreshCharacterHandout(a);
 if(a.npc){clearTimeout(npcTimer);npcTimer=setTimeout(()=>publishNPCs(),200);if(withPortrait)publishNPCs(true)}
 else{clearTimeout(sheetSendTimer);sheetSendTimer=setTimeout(()=>publishSheet(),250);if(withPortrait)publishSheet(true)}
 if(view===a.id){
  renderSanity(a);
  $('db').textContent=actorVars(a).DB??'非公開';
  refreshRollDB();
 }
 renderPortraitGallery();return true;
}
function currentPortrait(){return actor().s.portrait??''}
function renderPortraitEditor(){
 const a=actor(),portrait=a.s.portrait??'',editable=a.editable,variants=editable?(a.s.portraitVariants??[]):[],active=variants.find(x=>x.id===a.s.portraitSelected),image=$('portrait-image');
 $('portrait-preview').hidden=!portrait;if(portrait)image.src=portrait;else image.removeAttribute('src');
 const select=$('portrait-select');$('portrait-switcher').hidden=!editable||!variants.length;select.replaceChildren(...variants.map(v=>new Option(v.name,v.id)));select.value=active?.id??'';
 $('portrait-count').textContent=variants.length+' / '+MAX_VARIANTS;
 $('add-portrait').hidden=!editable;$('add-portrait').replaceChildren(icon(portrait?'picture':'plus'),portrait?'画像を変更':'立ち絵');
 $('add-portrait-variant').hidden=!editable||!variants.length;$('add-portrait-variant').disabled=variants.length>=MAX_VARIANTS;
 $('rename-portrait').hidden=!editable||!active;$('remove-portrait').hidden=!editable||!active;
}
function canEditPlayer(id){
 const p=peers.get(id);
 return !!(room&&!suspended&&role==='keeper'&&p?.role==='player'&&p.sheet&&p.canReceiveStats)
}
function drawPortraitVitals(node,s){
 const rows=portraitVitals(s),signature=JSON.stringify(rows);
 if(node.dataset.values===signature)return;
 node.dataset.values=signature;
 node.replaceChildren(...rows.map(({key,label,value,max})=>{
  const line=el('span','portrait-meter '+key);
  line.style.setProperty('--fill',(max?Math.min(100,value/max*100):0)+'%');
  line.append(el('b','',label),el('span','',value+' / '+max));
  return line
 }))
}
function portraitSheet(id){
 const a=actorFor(id);
 return a?.npc?projectNPC(a.npc,false):a?.s
}
function openPortrait(name,data,id=view){
 if(!data)return;
 openDialog(name+' の立ち絵','閉じる',()=>{
  const img=el('img','portrait-large'),stats=el('div','portrait-vitals');
  img.src=data;img.alt=name+'の立ち絵';stats.dataset.actor=id;
  drawPortraitVitals(stats,portraitSheet(id));
  $('dialog-content').append(img,stats);return()=>{}
 })
}
function renderPortraitGallery(){
 const gallery=$('portrait-gallery'),items=[...(watching()?[]:[{...sheet,id:'self'}]),
  ...Array.from(peers,([id,p])=>({...p.sheet,id,portrait:p.portrait,portraitRev:p.portraitRev})),
  ...(role==='keeper'?npcs.filter(n=>n.ally).map(n=>({...projectNPC(n,true),id:'npc:'+n.id})):[]),
  ...Array.from(peers).flatMap(([id,p])=>Array.from(p.npcs??[],([npcId,n])=>({...n,id:'ally:'+id+':'+npcId})))
 ].filter(x=>x.portrait);
 const expanded=$('dialog-content').querySelector('.portrait-vitals');
 if(expanded&&$('dialog').open)drawPortraitVitals(expanded,portraitSheet(expanded.dataset.actor));
 // Keep images and the horizontal scroll position when only a meter changes.
 const fingerprint=JSON.stringify(items.map(x=>[x.id,x.name,x.portraitRev,x.portrait.length,canEditPlayer(x.id)]));
 if(gallery.dataset.fingerprint!==fingerprint){
  gallery.dataset.fingerprint=fingerprint;gallery.hidden=!items.length;
  gallery.replaceChildren(...items.map(p=>{
   const name=p.name||'探索者',tile=el('div','portrait-tile');
   const zoom=button('','portrait-zoom',()=>openPortrait(name,p.portrait,p.id));
   zoom.title=name+'の立ち絵を拡大';
   const img=el('img');img.alt='';img.src=p.portrait;
   zoom.append(img,el('span','',name));
   const stats=canEditPlayer(p.id)?button('','portrait-vitals',()=>editPlayerStats(p.id)):el('div','portrait-vitals');
   if(stats.tagName==='BUTTON')stats.title=name+'のステータスを編集';
   tile.append(zoom,stats);return tile
  }))
 }
 items.forEach((p,i)=>drawPortraitVitals(gallery.children[i].lastElementChild,p))
}
function commitPortrait(a,action){
 if(!editableActor(a))throw Error('このキャラクターの立ち絵を変更できません');
 const before={portrait:a.s.portrait,portraitVariants:a.s.portraitVariants,portraitSelected:a.s.portraitSelected,portraitRev:a.s.portraitRev};
 const next=editPortraitSet(a.s,action);Object.assign(a.s,next);
 // An upload may exceed browser storage limits. Do not share an unsaved edit.
 if(!persistActor(a,next.portraitRev!==before.portraitRev,{requireSave:true})){
  Object.assign(a.s,before);if(view===a.id)renderPortraitEditor();throw Error('保存容量が不足しています。不要な差分を削除するか、画像を小さくしてください。');
 }
 if(view===a.id)renderPortraitEditor();renderPortraitGallery();return next;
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
let portraitUpload=null;
function choosePortraitFile(mode){
 const a=actor();if(!editableActor(a))return;
 if(mode==='add'&&(a.s.portraitVariants??[]).length>=MAX_VARIANTS){toast('立ち絵の上限は'+MAX_VARIANTS+'枚です');return}
 portraitUpload={actor:a,mode,selected:a.s.portraitSelected};$('portrait-file').click();
}
$('add-portrait').onclick=()=>choosePortraitFile(currentPortrait()?'replace':'add');
$('add-portrait-variant').onclick=()=>choosePortraitFile('add');
$('portrait-preview').onclick=()=>openPortrait(actor().s.name,currentPortrait());
$('portrait-select').onchange=e=>{try{commitPortrait(actor(),{type:'select',id:e.target.value})}catch(err){toast(err.message);renderPortraitEditor()}};
$('rename-portrait').onclick=()=>{
 const a=actor(),active=a.s.portraitVariants?.find(v=>v.id===a.s.portraitSelected);if(!a.editable||!active)return;
 openDialog('立ち絵の名前を変更','保存',()=>{const input=field('差分の名前',active.name);input.maxLength=32;return()=>{
  if(a.s.portraitSelected!==active.id)throw Error('選択中の立ち絵が変更されました');commitPortrait(a,{type:'rename',name:input.value})
 }});
};
$('remove-portrait').onclick=()=>{
 const a=actor(),active=a.s.portraitVariants?.find(v=>v.id===a.s.portraitSelected);if(!a.editable||!active)return;
 if(!confirm('立ち絵「'+active.name+'」を削除しますか？'))return;
 try{commitPortrait(a,{type:'remove'});toast('立ち絵を削除しました')}catch(err){toast(err.message)}
};
$('portrait-file').onchange=async e=>{
 const pending=portraitUpload;portraitUpload=null;
 try{const f=e.target.files[0];if(!f||!pending)return;
  const data=await compressPortrait(f),a=pending.actor;
  if(pending.mode==='replace'&&a.s.portraitSelected!==pending.selected)throw Error('選択中の立ち絵が変更されました。もう一度画像を選択してください');
  commitPortrait(a,pending.mode==='replace'?{type:'replace',data}:{type:'add',id:uid(),data});
  toast(pending.mode==='replace'?'立ち絵を変更しました':'立ち絵を登録しました');
 }catch(err){toast(err.message)}finally{e.target.value=''}
};
function toast(message){$('toast').textContent=message;$('toast').hidden=false;clearTimeout(toast.t);toast.t=setTimeout(()=>$('toast').hidden=true,3800)}
function number(value,min,max,onChange,label){const x=el('input');x.type='number';x.min=min;x.max=max;x.value=value;x.setAttribute('aria-label',label);x.onchange=()=>{x.value=clamp(x.value,min,max);onChange(Number(x.value))};return x}
function updateMeter(wrap,value,max){
 const pct=max>0?clamp(value/max*100,0,100):0;
 wrap.style.setProperty('--fill',pct+'%')
}
function renderSanity(a){
 const s=a.s,band=sanityBand(s);
 $('san-band').hidden=!band;if(!band)return;
 $('san-band').classList.toggle('reached',band.reached);
 $('san-threshold').textContent='不定領域 '+band.threshold+' 以下';
 $('san-distance').textContent=s.san===0?'SAN 0':band.reached?'不定領域に到達':'あと '+band.remaining+' 点';
 $('san-toggle').hidden=!a.editable;
 $('san-controls').hidden=!a.editable||$('san-toggle').getAttribute('aria-expanded')!=='true';
 $('san-start').value=s.sanStart;
 $('san-start').title='基準SANの5分の1（端数切り上げ）を失うと到達。区切りは卓で決めてください';
}
function setSanStart(current){
 const a=actor();if(!editableActor(a))return;
 a.s.sanStart=current?a.s.san:Math.round(clamp($('san-start').value,0,999));
 persistActor(a)
}
$('san-toggle').onclick=()=>{
 const show=$('san-controls').hidden;
 $('san-toggle').setAttribute('aria-expanded',String(show));
 $('san-controls').hidden=!show;
 if(show)$('san-start').focus()
};
$('san-reset').onclick=()=>setSanStart(true);
$('san-start').onchange=()=>setSanStart(false);
function renderSheet(){
 chat.identity();
 const a=actor(),s=a.s,editable=a.editable;renderPortraitEditor();
 $('edit-player-stats').hidden=!canEditPlayer(a.id);
 $('auto-stats').hidden=!editable;$('auto-complete').checked=!!s.autoComplete;$('init-vitals').hidden=!editable||!s.autoComplete;
 $('auto-hint').hidden=!editable||!s.autoComplete;
 if(editable&&s.autoComplete){const d=derivedStats(s);$('auto-hint').textContent='初期SAN '+d.initialSAN+' ｜ 最大値を自動計算・現在値は手動調整できます。';}
 $('character-name').value=s.name;$('character-name').disabled=!editable;$('edition').value=s.edition;$('edition').disabled=!editable;
 for(const id of ['add-skill','export-sheet','import-sheet'])$(id).disabled=!editable;
 $('vitals').replaceChildren();for(const [key,label] of [['hp','HP'],['san','SAN'],['mp','MP']]){
  const wrap=el('div','vital '+key),group=el('div','vital-input'),caption=el('span','vital-caption',label);
  caption.prepend(icon(key));wrap.append(caption,group);
  if(!Object.hasOwn(s,key))group.append(el('span','hidden-stat','非公開'));
  else{const x=number(s[key],0,999,v=>{s[key]=s.autoComplete?Math.min(v,s[key+'Max']):v;persistActor(a);if(s.autoComplete)renderSheet()},label+' 現在値'),y=number(s[key+'Max'],0,999,v=>{s[key+'Max']=v;persistActor(a)},label+' 最大値');x.disabled=!editable;y.disabled=!editable||!!s.autoComplete;y.className='max';group.append(x,el('span','slash','/'),y);
   wrap.append(el('div','vital-track'));
   const paint=()=>updateMeter(wrap,Number(x.value),Number(y.value));
   group.addEventListener('input',paint);group.addEventListener('change',paint);paint()
  }
  $('vitals').append(wrap)
 }
 renderSanity(a);
 $('stats').replaceChildren();for(const [key,label] of Object.entries(statNames)){
  const box=el('label','stat');box.append(el('span','',key+'（'+label+'）'));
  if(!Object.hasOwn(s.stats,key))box.append(el('span','hidden-stat','非公開'));else{const val=number(s.stats[key],0,999,v=>{const prev=s.autoComplete?derivedStats(s):null;s.stats[key]=v;if(s.autoComplete)applyDerived(s,{previous:prev});persistActor(a);if(s.autoComplete||s.skillPointMode)renderSheet()},key);val.disabled=!editable||(s.autoComplete&&s.edition==='6'&&key==='LUCK');box.append(val)}$('stats').append(box)
 }
 $('db').textContent=actorVars(a).DB??'非公開';renderSkills(a);
 $('npc-bar').hidden=role!=='keeper';$('npc-count').textContent=npcs.length+' 人';
 $('npc-settings').hidden=!a.npc;$('character-handout').hidden=!!a.npc||!canPublishScene();
 if(a.npc){
  $('npc-ally').checked=a.npc.ally;
  const fields=publicCharacterFields(projectNPC(a.npc,false)),labels=[...fields.vitals.map(x=>x.label),...fields.stats.map(x=>x.key),...(fields.skills!==null?['技能']:[])];
  $('npc-private-hint').textContent=(labels.length?'公開ステータス：'+labels.join('・'):'公開ステータスなし。「公開項目」から表示する数値を選択できます。')+(a.npc.ally?'':'（判定はKPのみ）');
 }
 $('roll-actor').textContent=a.rollable?s.name:'自分（他PLのシート閲覧中）';
 $('roll-actor').title=$('roll-actor').textContent;
 $('secret-roll-label').hidden=role!=='keeper';
 refreshRollDB();
 renderPresets()
}
function renderSkillBudget(a){
 const s=a.s,active=a.editable&&s.skillPointMode;
 $('skill-point-controls').hidden=!a.editable;$('reset-skill-modifiers').hidden=!a.editable||!s.skills.some(x=>x.modifier);$('skill-point-mode').checked=!!s.skillPointMode;$('skill-budget-controls').hidden=!active;
 if(!active)return;
 const b=skillBudget(s);
 for(const key of ['occupation','interest']){
  const left=b[key+'Left'],node=$(key+'-left');node.textContent='残り '+left;node.classList.toggle('result-bad',left<0);
  $(key+'-budget').textContent=b[key+'Used']+' / '+b[key]+' 使用';
 }
 $('occupation-stat-label').hidden=s.edition==='6';
 $('occupation-stat').value=s.occupationStat;
 $('interest-formula').textContent=s.edition==='6'?'職業 EDU×20 ／ 興味 INT×10':'興味ポイント INT×2';
 const overflow=s.skills.some(x=>x.base+x.occupation+x.interest>100);
 $('skill-budget-warning').hidden=b.occupationLeft>=0&&b.interestLeft>=0&&!overflow;
 $('skill-budget-warning').textContent=overflow?'合計が100を超える技能があります。配分を調整してください。':'上限を超えています。割り振りを減らしてください。';
}
for(const k of OCCUPATION_STATS)$('occupation-stat').append(new Option(k==='EDU'?'EDU × 4':'EDU × 2 + '+k+' × 2',k));
$('skill-point-mode').onchange=e=>{
 const a=actor();if(!a.editable)return;
 if(e.target.checked){activateSkillPoints(a.s);toast('現在の技能値を保持して仮配分しました。職業・興味の内訳を調整できます。')}
 else a.s.skillPointMode=false;
 persistActor(a);renderSheet()
};
$('occupation-stat').onchange=e=>{const a=actor();if(!a.editable)return;a.s.occupationStat=cleanOccupationStat(e.target.value);persistActor(a);renderSkillBudget(a)};
$('reset-skill-modifiers').onclick=()=>{
 const a=actor();if(!a.editable)return;
 for(const sk of a.s.skills)sk.modifier=0;
 persistActor(a);renderSheet();toast('一時補正を解除しました')
};
$('reset-skill-allocations').onclick=()=>{
 const a=actor();if(!a.editable||!a.s.skillPointMode)return;
 openDialog('技能ポイントを初期化','初期化する',()=>{
  $('dialog-content').append(el('p','notice','すべての職業・興味ポイントを未配分に戻します。初期値と一時補正はそのままです。'));
  return()=>{for(const sk of a.s.skills){sk.occupation=0;sk.interest=0}persistActor(a);renderSheet();toast('技能ポイントの配分を初期化しました')}
 })
};
function renderSkills(a){
 const s=a.s,editable=a.editable,points=editable&&s.skillPointMode,root=$('skills');
 $('skill-head').classList.toggle('with-modifier',editable);
 $('modifier-heading').hidden=!editable;
 renderSkillBudget(a);root.replaceChildren();if(!Array.isArray(s.skills))root.append(el('p','hint','技能は非公開です。'));
 for(const [i,sk] of (s.skills??[]).entries()){
  const row=el('div',points?'skill-row point-row':'skill-row'),name=el('span','skill-name',sk.name);name.title=sk.name;
  const value=points?el('output','skill-value',String(sk.value)):number(sk.value,0,100,v=>{sk.value=v;delete sk.base;delete sk.occupation;delete sk.interest;delete sk.baseAuto;persistActor(a);if(s.autoComplete&&mythosSkill(sk.name))renderSheet();else showModifier()},sk.name+' 技能値');
  if(points)value.setAttribute('aria-label',sk.name+' 技能値');else value.disabled=!editable;
  const actions=el('div','skill-actions'),roll=button('ロール','outline-gold',()=>{const preset=presetsFor(s).find(p=>p.formula==='1D100<='+sk.name&&(p.success||p.failure));perform(sk.name,'1D100<='+effectiveSkillValue(sk),preset??{}, {actorId:a.id,skill:true})}),edit=button('⋯','edit',()=>skillDialog(i));roll.disabled=!a.rollable||rollDisabled();edit.disabled=!editable;roll.prepend(icon('die'));
  roll.title=sk.name+' をロール';edit.setAttribute('aria-label',sk.name+' を編集');actions.append(roll,edit);
  row.append(name,value);
  const preview=el('div','skill-modifier');
  preview.hidden=true;
  const showModifier=(amount=sk.modifier??0)=>{
   preview.hidden=!amount;
   if(!amount)return;
   const effective=effectiveSkillValue({...sk,modifier:amount});
   preview.textContent=sk.value+(amount>0?' + ':' − ')+Math.abs(amount)+' → 判定 '+effective+'%';
  };
  if(editable){
   row.classList.add('with-modifier');
   const modifier=number(sk.modifier||'',-100,100,v=>{
    sk.modifier=cleanSkillModifier(v);
    modifier.value=sk.modifier||'';
    showModifier();
    persistActor(a);
    renderSkillBudget(a);
   },sk.name+' 一時補正');
   modifier.className='skill-offset';
   modifier.placeholder='±0';
   modifier.title='判定値に加算（−100〜100）。空欄または0で解除';
   modifier.oninput=()=>showModifier(cleanSkillModifier(modifier.value));
   modifier.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();modifier.blur()}};
   modifier.onblur=()=>{modifier.value=sk.modifier||'';showModifier()};
   row.append(modifier);
   showModifier();
  }
  row.append(actions,preview);
  if(points){
   const allocation=el('div','skill-allocation');
   for(const [key,label] of [['base','初期値'],['occupation','職業'],['interest','興味']]){
    const wrap=el('label','',label);
    const input=number(sk[key],0,100,v=>{
     const actual=setSkillAllocation(s,sk,key,v);input.value=actual;
     if(actual!==v)toast('技能値または残りポイントの上限に達しています');
     persistActor(a);value.textContent=String(sk.value);showModifier();renderSkillBudget(a);renderPresets();
     if(s.autoComplete&&mythosSkill(sk.name))renderSheet();
    },sk.name+' '+label);
    if(key!=='base'&&mythosSkill(sk.name))input.disabled=true;
    wrap.append(input);allocation.append(wrap)
   }
   row.append(allocation)
  }
  root.append(row)
 }
}
function rollActor(){const a=actor();return a.rollable?a:actorFor('self')}
// Browser identity is random per room. It is independent of names and per-tab roll controls.
let playerKey='',lockNames=new Map();
let seat='',rules={rev:0,all:false,blocked:[],presets:[]},rulesKey='';
function restoreControls(){
 let saved;
 try{saved=JSON.parse(sessionStorage.getItem('table-controls'))}catch{}
 if(saved?.room!==room)saved=null;
 seat=validSeat(saved?.seat)?saved.seat:uid();
 if(role==='player'){
  const key='table-player-'+room.slice(0,20),cached=load(key,null);
  playerKey=validSeat(cached)?cached:validSeat(saved?.playerKey)?saved.playerKey:uid();
  if(!save(key,playerKey))toast('ブラウザに参加情報を保存できませんでした')
 }else playerKey='';
 const prior=role==='keeper'?cleanRules(saved?.rules):null;
 lockNames=new Map((prior?.locks??[]).map(key=>[key,txt(saved?.names?.[key],40)||'PL']));
 rules={rev:prior?.rev??0,all:prior?.all??false,blocked:prior?.blocked??[],locks:prior?.locks??[],presets:[]};
 if(playerKey)role=playerRole(rules,playerKey);
 rulesKey='';saveControls()
}
function saveControls(){
 try{sessionStorage.setItem('table-controls',JSON.stringify({room,seat,playerKey,names:Object.fromEntries(lockNames),rules:{...rules,presets:[]}}))}catch{}
}
function rollDisabled(){
 return watching()||!!room&&role==='player'&&(!rules.rev||blockedBy(rules,seat))
}
function renderControls(){
 const disabled=rollDisabled(),manager=room&&role==='keeper';
 $('roll-access').hidden=$('watch-access').hidden=!manager;
 $('roll-access').textContent=rules.all?'全員禁止中':'ロール制限';
 const note=$('roll-notice');
 note.hidden=!disabled;
 note.textContent=watching()?'観戦中はロールできません':!rules.rev?'KPの設定を受信中です':'KPがロールを一時停止しています';
 for(const b of document.querySelectorAll('#quick-dice button,#roll-form [type=submit],#presets .outline-gold'))b.disabled=disabled;
 for(const b of document.querySelectorAll('.skill-actions .outline-gold'))b.disabled=disabled||!actor().rollable;
 $('clear-table').disabled=disabled;
}
async function publishRules(force=false){
 if(!room||role!=='keeper'||!keeperKeys||suspended)return;
 const key=JSON.stringify([rules.all,rules.blocked,rules.locks,sheet.custom]);
 if(key!==rulesKey){
  rulesKey=key;
  rules={...rules,rev:Math.max(Date.now(),rules.rev+1),presets:sheet.custom.map(p=>({...p}))};
  saveControls()
 }else if(!force)return;
 const m={from:self,rules};
 try{
  const signature=await signRules(keeperKeys,m);
  if(m.from===self&&m.rules===rules&&role==='keeper')send('table-rules',{rules,signature})
 }catch{toast('卓の設定を送信できませんでした')}
}
async function receiveRules(m){
 const session=self;
 if(role==='keeper'||m.role!=='keeper'||!m.rules||m.rules.rev<=rules.rev)return;
 if(keeperPublic&&!await verifyRules(keeperPublic,m))return;
 const next=cleanRules(m.rules);
 if(!next||next.rev<=rules.rev||!room||session!==self||suspended||role==='keeper')return;
 const was=rollDisabled(),ready=rules.rev>0;
 rules=next;
 syncPeerLocks();
 if(playerKey){
  const nextRole=playerRole(rules,playerKey);
  if(role!==nextRole){
   role=nextRole;
   if(watching()){
    if($('dialog').open)$('dialog').close();
    clearTimeout(sheetSendTimer);
    if(!$('watch-name').value)$('watch-name').value=sheet.name.slice(0,24)
   }
   view='self';uiRoom(true);send('pulse',{});publishSheet(true);
   if(ready)toast(watching()?'KPが観戦に切り替えました':'観戦固定が解除され、PLに戻りました');
   return
  }
  showWatchReason()
 }
 renderPresets();
 if(ready&&was!==rollDisabled())toast(rollDisabled()?'KPがロールを一時停止しました':'ロールできるようになりました')
}
function showWatchReason(){
 const note=$('watch-reason');
 note.hidden=!playerKey||!watching();
 note.textContent=rules.rev?'KPが観戦に固定しています。解除されるとPLに戻ります。':'KPに参加設定を確認中です。'
}
function syncPeerLocks(){
 for(const p of peers.values()){
  if(!p.playerKey)continue;
  const locked=forcedObserver(rules,p.playerKey);
  if(locked){
   p.role='spectator';
   delete p.sheet;delete p.portrait;delete p.portraitRev;delete p.canReceiveStats
  }else if(p.forced)p.role='player';
  p.forced=locked
 }
 renderMembers()
}
$('watch-access').onclick=()=>{
 if(!room||role!=='keeper')return;
 openDialog('観戦管理','卓に反映',()=>{
  const root=$('dialog-content'),choices=new Map(),online=new Map();
  root.append(el('p','notice','チェックしたPLを観戦に固定します。チャット・リアクションは使えます。チェックを外すとPLに戻ります。'));
  for(const p of peers.values()){
   if(p.playerKey)online.set(p.playerKey,p.sheet?.name||lockNames.get(p.playerKey));
   else if(p.role==='player'&&p.sheet)root.append(el('p','hint',p.sheet.name+' は更新が必要です。再読み込みを案内してください。'))
  }
  for(const key of new Set([...rules.locks,...online.keys()])){
   const name=online.get(key)||lockNames.get(key);
   if(!name)continue;
   const label=el('label','access-item'),box=el('input');
   box.type='checkbox';box.checked=forcedObserver(rules,key);
   label.append(box,el('span','',name+' ・ '+key.slice(0,5)+(online.has(key)?'':'（退出中）')));
   choices.set(key,{box,name});root.append(label)
  }
  if(!choices.size)root.append(el('p','hint','管理できるPLはいません。'));
  root.append(el('p','hint','同じブラウザの別タブや再参加にも適用されます。別の端末・ブラウザは別の参加者として扱います。'));
  return()=>{
   if(!room||role!=='keeper')return;
   const names=new Map();
   for(const [key,{box,name}] of choices)if(box.checked)names.set(key,name);
   if(names.size>256)throw Error('観戦に固定できるのは256人までです');
   lockNames=names;rules={...rules,locks:[...names.keys()]};
   syncPeerLocks();publishRules(true);toast('観戦設定を更新しました')
  }
 })
};
$('roll-access').onclick=()=>{
 if(!room||role!=='keeper')return;
 openDialog('参加者のロール制限','卓に反映',()=>{
  const root=$('dialog-content');
  function check(text,checked){
   const label=el('label','access-item'),box=el('input');
   box.type='checkbox';box.checked=checked;label.append(box,el('span','',text));root.append(label);return box
  }
  const all=check('PL全員のロールを禁止（途中参加を含む）',rules.all);
  root.append(el('p','hint','個別に禁止するPLを選択できます。全員禁止を解除しても個別の設定は残ります。'));
  const people=[];
  for(const [id,p] of peers)if(p.role==='player'&&p.sheet){
   const key=p.seat||id;
   people.push([key,check(p.sheet.name+' ・ '+id.slice(0,5),rules.blocked.includes(key))])
  }
  if(!people.length)root.append(el('p','hint','参加中のPLはいません。'));
  return()=>{
   if(!room||role!=='keeper')return;
   const ids=new Set(rules.blocked);
   for(const [id,box] of people)box.checked?ids.add(id):ids.delete(id);
   rules={...rules,all:all.checked,blocked:[...ids].slice(-256)};
   publishRules(true);renderControls();toast('ロール制限を更新しました')
  }
 })
};

function renderPresets(){
 const a=rollActor(),list=$('presets'),canEdit=role==='keeper';
 $('preset-source').classList.toggle('sr-only',!room);
 list.replaceChildren();if(watching()){renderControls();return}
 $('add-preset').hidden=!canEdit;
 $('preset-source').textContent=room?(canEdit?'KPの追加・編集は卓全員に共有されます。':'共有プリセットは自分の能力値・技能値で判定します。'):(canEdit?'追加したプリセットはルーム作成時に共有されます。':'プリセットの作成はKPが行えます。');
 for(const p of presetsFor(a.s)){
  if(a.public){
   try{rollFormula(sanityCheck(p.formula)?.formula??p.formula,actorVars(a),()=>1)}catch{continue}
  }
  const row=el('div','preset'),copy=el('div','preset-copy');
  let effect=p.success,failure=p.failure;
  if(a.public){
   try{if(effect)rollFormula(effect,actorVars(a),()=>1)}catch{effect=''}
   try{if(failure)rollFormula(failure,actorVars(a),()=>1)}catch{failure=''}
  }
  copy.append(el('b','',(p.shared?'卓 ・ ':'')+p.name),el('small','',p.formula.replace('<=',' ≤ ')+(effect?' → '+effect:'')+(failure?' / '+failure:'')));
  const execute=button('実行','outline-gold',()=>perform(p.name,p.formula,{...p,success:effect,failure},{actorId:a.id}));
  execute.prepend(icon('play'));execute.title=p.name+' を実行';row.append(copy,execute);
  if(canEdit){const edit=button('⋯','edit',()=>presetDialog(p));edit.title=p.name+' の設定';row.append(edit)}list.append(row)
 }
 renderControls()
}
function renderMembers(){
 const list=$('sheet-select');list.replaceChildren();if(!watching())list.append(new Option('自分'+(role==='keeper'?'（KP）':''),'self'));
 for(const [id,p] of peers)if(p.sheet)list.append(new Option(p.sheet.name+(p.role==='keeper'?'（KP）':''),id));
 if(role==='keeper')for(const n of npcs)list.append(new Option(n.sheet.name+(n.ally?'（仲間NPC）':'（KP専用NPC）'),'npc:'+n.id));
 for(const [peerId,p] of peers)for(const [id,n] of p.npcs??[])list.append(new Option(n.name+'（仲間NPC）','ally:'+peerId+':'+id));
 const empty=watching()&&!list.options.length;
 $('watch-wait').hidden=!empty;document.querySelector('.character-body').hidden=empty;
 list.hidden=empty;
 const next=watching()&&(view==='self'||!actorFor())?list.options[0]?.value??'self':actorFor()?view:'self';
 if(next!==view){view=next;renderSheet()}
 list.value=view;
 const observers=Number(watching())+[...peers.values()].filter(p=>p.role==='spectator').length;
 $('member-count').textContent=room?'参加 '+(peers.size+1-observers)+(observers?' ／ 観戦 '+observers:''):'';
 renderPortraitGallery()
}
function selectActor(id){view=id;renderMembers();renderSheet()}
function changeEdition(edition){
 const a=actor(),s=a.s;if(!a.editable||s.edition===edition)return;const to6=edition==='6',previous=s.autoComplete?derivedStats(s):null;
 for(const k of Object.keys(s.stats)){if(k==='LUCK')continue;s.stats[k]=to6?Math.round(s.stats[k]/5):s.stats[k]*5}
 s.edition=edition;const ensure=(name,value)=>{if(!s.skills.some(sk=>sk.name===name))s.skills.push({name,value,...(s.skillPointMode?{base:value,occupation:0,interest:0,baseAuto:true}:{})})};
 if(to6){ensure('キック',25);ensure('こぶし',50)}else ensure('近接戦闘',25);
 if(s.autoComplete)applyDerived(s,{previous});persistActor(a);renderSheet();toast('版を切り替えました。能力値・技能を確認してください。')
}
$('character-name').addEventListener('input',e=>{const a=actor();if(!a.editable)return;a.s.name=txt(e.target.value,40);chat.identity();persistActor(a);renderMembers();$('roll-actor').title=$('roll-actor').textContent=a.s.name});
$('auto-complete').onchange=e=>{const a=actor();if(!a.editable)return;a.s.autoComplete=e.target.checked;persistActor(a);renderSheet()};
$('init-vitals').onclick=()=>{const a=actor();if(!a.editable||!a.s.autoComplete)return;if(!confirm('HP・MPを最大値、SANを初期値に戻しますか？'))return;applyDerived(a.s,{initial:true});a.s.sanStart=a.s.san;persistActor(a);renderSheet()};
$('edition').onchange=e=>changeEdition(e.target.value);$('sheet-select').onchange=e=>selectActor(e.target.value);
function askDeleteNPC(n){
 if(role!=='keeper'||!npcs.includes(n))return;
 if($('dialog').open)$('dialog').close();
 openDialog('NPCを削除','削除する',()=>{
  const root=$('dialog-content');root.append(el('p','npc-delete-confirm',n.sheet.name+' を削除します。キャラシと登録した立ち絵がこのブラウザから削除され、仲間一覧からも外れます。必要なら先にJSON保存してください。'));
  return()=>{
   if(role!=='keeper'||!npcs.includes(n))throw Error('NPCが見つかりません');
   // Save the removed list first; do not announce a deletion that failed.
   const next=npcs.filter(x=>x!==n);
   if(!save('table-npcs-v1',next))throw Error('保存できませんでした。NPCは削除されていません。');
   npcs=next;if(view==='npc:'+n.id)view='self';
   hideMaterial('card-'+n.id);
   clearTimeout(npcTimer);publishNPCs(true);renderMembers();renderSheet();toast(n.sheet.name+' を削除しました')
  }
 })
}
function npcManager(){
 if(role!=='keeper')return;openDialog('NPC管理','閉じる',()=>{
  const root=$('dialog-content');root.append(el('p','notice','NPCはこのブラウザに保存されます。仲間に設定すると、指定した項目がルームに共有されます。'));
  const list=el('div','npc-list');root.append(button('＋ NPCを作成','outline-gold',()=>{
   if(npcs.length>=24){toast('NPCは24人までです');return}const n={id:uid(),ally:false,visibility:defaultVisibility(false),sheet:{...defaults(),name:'NPC '+(npcs.length+1)}};
   npcs.push(n);saveNPCs();$('dialog').close();selectActor('npc:'+n.id);
  }),list);
  if(!npcs.length)list.append(el('p','hint','NPCはまだありません。'));
  for(const n of npcs){
   const row=el('div','npc-list-row');row.append(el('b','',n.sheet.name),el('span','hint',n.ally?'仲間':'KP専用'),button('編集','compact',()=>{$('dialog').close();selectActor('npc:'+n.id)}),button('削除','compact danger npc-remove',()=>askDeleteNPC(n)));list.append(row)
  }return()=>{};
 });
}
$('npc-delete').onclick=()=>{const a=actor();if(a.npc)askDeleteNPC(a.npc)};
$('npc-manager').onclick=npcManager;
$('npc-ally').onchange=e=>{const a=actor();if(!a.npc)return;a.npc.ally=e.target.checked;persistActor(a,true);renderMembers();renderSheet();if(a.npc.ally)toast('仲間に追加しました。公開項目を確認してください。')};
$('npc-visibility').onclick=()=>{
 const a=actor();if(!a.npc)return;
 openDialog(a.s.name+' の公開項目','保存',()=>{
  const root=$('dialog-content'),grid=el('div','npc-visibility-grid'),checks=new Map(),labels={portrait:'立ち絵',hp:'HP',san:'SAN',mp:'MP',DB:'DB',skills:'技能一覧'};
  root.append(el('p','notice','チェックした情報だけを他の参加者に送ります。一度公開した情報を相手の記憶や保存データから消すことはできません。'),grid);
  for(const k of NPC_VISIBILITY_KEYS){const l=el('label','npc-check'),c=el('input');c.type='checkbox';c.checked=a.npc.visibility[k];l.append(c,document.createTextNode(labels[k]??k+'（'+statNames[k]+'）'));grid.append(l);checks.set(k,c)}
  root.append(button('全公開','compact',()=>checks.forEach(c=>c.checked=true)),button('全非公開','compact',()=>checks.forEach(c=>c.checked=false)));
  return()=>{a.npc.visibility=Object.fromEntries(Array.from(checks,([k,c])=>[k,c.checked]));persistActor(a,true);renderSheet();toast('公開項目を保存しました')};
 });
};
$('npc-handout').onclick=$('character-handout').onclick=showCharacterHandout;

function field(label,value='',type='text',placeholder=''){const l=el('label','field',label),i=el('input');i.type=type;i.value=value;i.placeholder=placeholder;i.maxLength=180;l.append(i);$('dialog-content').append(l);return i}
function openDialog(title,submit,builder){$('dialog').classList.remove('drawing-dialog');$('dialog-title').textContent=title;$('dialog-submit').textContent=submit;$('dialog-content').replaceChildren();$('dialog-error').textContent='';dialogHandler=builder();$('dialog').showModal()}
$('dialog-form').onsubmit=async e=>{e.preventDefault();try{await dialogHandler();$('dialog').close()}catch(err){$('dialog-error').textContent=err.message}};$('dialog-close').onclick=$('dialog-cancel').onclick=()=>$('dialog').close();
function skillDialog(i=-1){
 const a=actor();if(!a.editable)return;const s=a.s,old=s.skills[i],points=s.skillPointMode;
 openDialog(old?'技能を編集':'技能を追加','保存',()=>{
  const name=field('技能名',old?.name??''),value=field(points?'初期値':'技能値',points?(old?.base??0):(old?.value??0),'number');
  value.min=0;value.max=100;
  let automatic=points&&(!old||!!old.baseAuto);
  if(points){
   const data=el('datalist');data.id='skill-name-suggestions';for(const n of SKILL_SUGGESTIONS)data.append(new Option(n,n));name.setAttribute('list',data.id);$('dialog-content').append(data);
   name.addEventListener('input',()=>{if(!old&&automatic){const suggestion=initialSkillValue(s,name.value.trim());value.value=suggestion??0}});
   value.addEventListener('input',()=>automatic=false);
   $('dialog-content').append(el('p','notice','初期値と職業・興味の配分から技能値を計算します。対応する技能名を入力すると初期値の候補が入ります。'));
  }
  if(old)$('dialog-content').append(button('技能を削除','danger',()=>{s.skills.splice(i,1);persistActor(a);renderSheet();$('dialog').close()}));
  return()=>{
   const n=txt(name.value.trim(),40);if(!n)throw Error('技能名を入力してください');if(s.skills.some((sk,j)=>j!==i&&sk.name===n))throw Error('同じ技能が存在します');
   let obj={name:n,value:clamp(value.value,0,100)};
   if(points){
    const base=Math.trunc(obj.value),occupation=old?.occupation??0,interest=old?.interest??0;
    if(base+occupation+interest>100)throw Error('初期値と配分の合計は100以下にしてください');
    obj={name:n,base,occupation,interest,baseAuto:automatic&&initialSkillValue(s,n)===base,value:base+occupation+interest}
   }
   obj.modifier=old?.modifier??0;if(old)s.skills[i]=obj;else s.skills.push(obj);persistActor(a);renderSheet()
  }
 })
}
$('add-skill').onclick=()=>skillDialog();
function attachDBButton(input,getActor){
 const label=input.closest('label'),row=el('div','db-formula'),name=label.textContent.trim();
 const toggle=button('','db-toggle',()=>{
  const state=damageBonusToggle(input.value);
  if(state.reason||actorVars(getActor()).DB===undefined)return;
  input.value=state.next;
  input.dispatchEvent(new Event('input',{bubbles:true}));
 });
 label.before(row);row.append(label,toggle);
 function refresh(){
  const db=actorVars(getActor()).DB,state=damageBonusToggle(input.value);
  toggle.disabled=db===undefined||!!state.reason;
  toggle.textContent=db===undefined?'DB 非公開':(state.active?'✓ DB':'＋ DB')+'（'+db+'）';
  toggle.title=db===undefined?'このNPCのDBは非公開です':state.reason||(state.active?'ダメージボーナスを外す':'ダメージボーナスを加算');
  toggle.setAttribute('aria-label',name+'のダメージボーナス（'+(db??'非公開')+'）');
  toggle.setAttribute('aria-pressed',String(state.active));
 }
 input.addEventListener('input',refresh);
 refresh();
 return refresh
}
const refreshRollDB=attachDBButton($('formula'),rollActor);
$('roll-form').querySelector('.db-toggle').setAttribute('aria-describedby','db-hint');
function presetDialog(p){
 if(role!=='keeper')return;
 const a=p?.npcOnly?rollActor():actorFor('self');if(!a.editable)return;
 const sh=a.s,custom=p&&!p.base;
 openDialog(custom?'プリセットを編集':p?'プリセットをコピー':'プリセットを追加','保存',()=>{
  const root=$('dialog-content');
  root.append(el('p','hint',p?.npcOnly?'このNPC専用です。':'卓に共有されます。技能名は各キャラの技能欄と一致させてください。'));
  const n=field('行動名',p?.name??'');
  const f=field('判定・計算式',p?.formula??'1D100');
  root.append(el('p','hint','SANチェックの例　0/1D6 SANc （成功時／失敗時の減少量）'));
  attachDBButton(f,()=>a);
  const s=field('成功後の式（任意）',p?.success??'','text','例：1D6');
  attachDBButton(s,()=>a);
  const r=field('失敗後の式（任意）',p?.failure??'','text','例：1D3');
  root.append(el('p','notice','武器の例　判定に「1D100<=近接戦闘」、成功後に「1D6」を入力し、隣の「＋ DB」でダメージボーナスを加算できます。追加ロールは判定結果の後に表示されます。'));
  if(custom)root.append(button('プリセットを削除','danger',()=>{
   sh.custom=sh.custom.filter(x=>x.id!==p.id);persistActor(a);publishRules();renderPresets();$('dialog').close()
  }));
  return()=>{
   if(!n.value.trim())throw Error('行動名を入力してください');
   const san=sanityCheck(f.value);
   if(san&&(s.value.trim()||r.value.trim()))throw Error('SANcは成功・失敗の減少量を式に含めてください');
   if(!custom&&sh.custom.length>=50)throw Error('追加プリセットは50件までです');
   const values=vars(sh);
   // A keeper may prepare a skill that only exists on a player's sheet.
   for(const source of [f.value,s.value,r.value]){
    for(const key of source.normalize('NFKC').match(/[\p{L}_][\p{L}\p{N}_]*/gu)??[]){
     if(!Object.hasOwn(values,key)&&!Object.hasOwn(values,key.toUpperCase()))values[key]=1
    }
   }
   const check=rollFormula(san?.formula??f.value,values,()=>1);
   if(check.success===null&&(s.value.trim()||r.value.trim()))throw Error('追加ロールには「1D100<=近接戦闘」などの判定式が必要です。ダメージだけ振る場合は「判定・計算式」に入力してください。');
   if(s.value.trim())rollFormula(s.value,values,()=>1);
   if(r.value.trim())rollFormula(r.value,values,()=>1);
   const obj={id:custom?p.id:uid(),name:txt(n.value.trim(),50),formula:txt(f.value,180),success:txt(s.value,180),failure:txt(r.value,180)};
   if(custom)sh.custom=sh.custom.map(x=>x.id===p.id?obj:x);else sh.custom.push(obj);
   persistActor(a);publishRules();renderPresets()
  }
 })
}
$('add-preset').onclick=()=>presetDialog();
const localLosses=new Map();
function showLossButton(box,e){
 const loss=localLosses.get(e.id);
 if(!loss||!e.followup||!e.followup.total)return;
 const {a}=loss;
 if(!editableActor(a))return;
 const apply=button(loss.applied?'SAN反映済み':'SAN −'+e.followup.total+' を反映','compact loss-apply',()=>{
  if(!editableActor(a)||loss.applied)return;
  if(a.s.san!==loss.before){toast('SANが変更されています。現在値を確認して手動で反映してください');return}
  a.s.san=Math.max(0,loss.before-e.followup.total);
  if(!persistActor(a,false,{requireSave:true})){a.s.san=loss.before;return}
  loss.applied=true;
  if(view===a.id)renderSheet();renderLog();toast(a.s.name+'　SAN '+loss.before+' → '+a.s.san)
 });
 apply.disabled=!!loss.applied;box.append(apply);
}
function perform(name,formula,preset={},opts={}){
 if(rollDisabled()){toast($('roll-notice').textContent);return false}
 try{
  const a=opts.actorId?actorFor(opts.actorId):rollActor();if(!a?.rollable)throw Error('このキャラクターのロールはできません');
  const san=sanityCheck(formula);
  if(san){formula=san.formula;name=name?.trim()||san.name;preset={...preset,...san}}
  const isSan=!!san||(formula==='1D100<=SAN'&&!!preset.success&&!!preset.failure);
  const hiddenCustom=a.npc&&preset.id&&!preset.id.startsWith('base-')&&NPC_VISIBILITY_KEYS.some(k=>k!=='portrait'&&!a.npc.visibility[k]);
  const privateRoll=(f,options={})=>!!options.forcePrivate||(role==='keeper'&&$('secret-roll').checked)||!!(a.npc&&npcRollIsPrivate(a.npc,f,{...options,forcePrivate:options.forcePrivate||hiddenCustom}));
  const makeEvent=(n,f,secret)=>{
   const result=rollFormula(f,actorVars(a)),status=level(result,a.s.edition);
   return {id:uid(),at:Date.now(),who:self,player:a.s.name||'探索者',actorId:a.id,private:!!secret,name:txt(n,50)||'ダイスロール',formula:txt(f,180),total:result.total,target:result.target,operator:result.operator,success:status==='ファンブル'?false:result.success,rolls:result.rolls,status,calculation:result.calculation};
  };
  const event=makeEvent(name,formula,privateRoll(formula,opts));
  const effect=event.success===true?txt(preset.success,180):event.success===false?txt(preset.failure,180):'';
  let error='';
  // Resolve the follow-up with the same actor at the same time, then reveal
  // it after the first animation. One message keeps both stages in order.
  if(effect.trim()){try{event.followup=makeEvent(isSan?'SAN減少':event.success?'成功後のロール':'失敗後のロール',effect,privateRoll(effect,{forcePrivate:event.private}))}catch(err){error='追加ロール: '+err.message;toast(error)}}
  if(isSan&&event.followup&&event.followup.total<0){
   event.followup.total=0;event.followup.calculation='減少量の下限 0';
  }
  if(isSan&&event.followup&&editableActor(a)){
   localLosses.set(event.id,{a,before:a.s.san});
   if(localLosses.size>200)localLosses.delete(localLosses.keys().next().value)
  }
  $('formula-error').textContent=error;addRoll(event,true);
  if(!event.private)send('roll',{event:shareableLogs([event])[0]});
  // On a phone the controls are below the mat. Follow only the local roll.
  if(matchMedia('(max-width:760px)').matches&&$('dice-table').getBoundingClientRect().top<0){
   document.querySelector('.table-section').scrollIntoView({block:'start'})
  }
  return true
 }catch(e){$('formula-error').textContent=e.message;toast(e.message);return false}
}
function validRoll(e){return e&&typeof e.id==='string'&&typeof e.who==='string'&&Number.isFinite(e.at)&&Number.isFinite(e.total)&&Array.isArray(e.rolls)&&e.rolls.length<=100&&e.rolls.every(x=>x&&Number.isInteger(x.sides)&&x.sides>0&&x.sides<=10000&&Number.isInteger(x.value)&&x.value>=1&&x.value<=x.sides)}
function cleanRoll(event,depth=0){
 if(!validRoll(event)||(event.private&&event.who!==self))return null;
 const {followup,...rest}=event,e={...rest,name:txt(event.name,50),player:txt(event.player,40),formula:txt(event.formula,180),status:txt(event.status,30),calculation:txt(event.calculation,500)};
 if(!depth&&followup?.who===event.who){const child=cleanRoll(followup,1);if(child)e.followup=child}
 return e;
}
function visibleLogs(){
 return logs.flatMap(e=>{const phase=pendingReveal.get(e.id);if(phase==='pending')return [];if(phase==='primary'&&e.followup){const {followup,...main}=e;return [main]}return [e]})
}
function addRoll(event,animate){
 const e=cleanRoll(event);if(!e||logs.some(x=>x.id===e.id))return;
 logs.push(e);logs.sort((a,b)=>b.at-a.at);logs=logs.slice(0,200);
 if(animate){pendingReveal.set(e.id,'pending');queue.push(e);nextRoll()}
 renderLog()
}
function equation(e){return e.calculation&&e.calculation!==String(e.total)?e.calculation+' = '+e.total:''}
function startStage(e,prefix,r,skip){
 $(prefix+'-overlay').hidden=false;$(prefix+'-player').textContent=e.player+(e.private?' ｜ KPのみ':'');
 const caption=$(prefix+'-caption');
 caption.replaceChildren(el('span','',e.name),el('span','',e.formula.replace('<=',' ≤ ')));
 if(e.target!==null&&e.target!==undefined)caption.append(el('span','roll-target','目標 '+e.target));
 $(prefix+'-result').textContent='…';$(prefix+'-detail').textContent='';r.play(e.rolls,{skip})
}
function finishStage(e,prefix){
 const result=$(prefix+'-result');result.replaceChildren(document.createTextNode(String(e.total)));
 if(e.status)result.append(document.createTextNode(' → '),el('span',e.success===false||e.status==='ファンブル'?'result-bad':'result-good',e.status));
 const details=[];if(equation(e))details.push('計算: '+equation(e));if(e.rolls.length)details.push('出目: '+e.rolls.map(r=>r.value).join(', ')+(e.rolls.length>12?'（演出は最大12個）':''));
 $(prefix+'-detail').textContent=details.join('\n');
}
function nextRoll(){
 if(animating||!queue.length)return;
 const e=queue.shift(),skip=$('skip-roll').checked||matchMedia('(prefers-reduced-motion: reduce)').matches,duration=skip?0:1570;
 animating=true;latest=e;$('dice-empty').hidden=true;
 $('dice-table').classList.remove('chained');$('secondary-roll').hidden=true;$('effect-overlay').hidden=true;effectRenderer.clear();
 startStage(e,'roll',renderer,skip);
 const done=()=>{animating=false;if(queue.length)rollTimer=setTimeout(nextRoll,800)};
 rollTimer=setTimeout(()=>{
  finishStage(e,'roll');
  if(!e.followup){pendingReveal.delete(e.id);renderLog();done();return}
  pendingReveal.set(e.id,'primary');renderLog();
  rollTimer=setTimeout(()=>{
   $('dice-table').classList.add('chained');$('secondary-roll').hidden=false;
   startStage(e.followup,'effect',effectRenderer,skip);
   rollTimer=setTimeout(()=>{finishStage(e.followup,'effect');pendingReveal.delete(e.id);renderLog();done()},e.followup.rolls.length?duration:0)
  },skip?0:300)
 },duration);
}
function clearTable(){clearTimeout(rollTimer);pendingReveal.clear();renderLog();queue=[];animating=false;latest=null;renderer.clear();effectRenderer.clear();$('dice-empty').hidden=false;$('roll-overlay').hidden=true;$('effect-overlay').hidden=true;$('secondary-roll').hidden=true;$('dice-table').classList.remove('chained')}
function renderLog(){
 const root=$('logs'),visible=visibleLogs();root.replaceChildren();if(!visible.length){const empty=el('p','hint empty-log','まだロールされていません。');empty.prepend(icon('die'));root.append(empty);return}
 for(const e of visible){
  const box=el('div','log-entry'),left=el('div'),right=el('div'),line=el('div','log-person');
  line.append(el('span','time',new Date(e.at).toLocaleTimeString('ja-JP',{hour:'2-digit',minute:'2-digit'})),document.createTextNode(e.player+(e.private?' 🔒 KPのみ':'')));
  left.append(line,el('div','log-title',e.name),el('div','log-formula',e.formula));if(equation(e))left.append(el('div','log-calc',equation(e)));
  right.append(el('div','log-number',String(e.total)),el('div',`log-level ${e.success===false?'result-bad':'result-good'}`,e.status));box.append(left,right);
  if(e.followup){const f=e.followup,sub=el('div','log-followup'),copy=el('div');copy.append(el('div','log-formula','↳ '+f.name+(f.private?' 🔒 KPのみ':'')+'　'+f.formula));if(equation(f))copy.append(el('div','log-calc',equation(f)));sub.append(copy,el('div','log-number',String(f.total)+(f.status?' · '+f.status:'')));box.append(sub)}
  showLossButton(box,e);
  box.title=e.rolls.map(r=>`D${r.sides}: ${r.value}`).join(', ');root.append(box)
 }
}
$('roll-form').onsubmit=e=>{e.preventDefault();perform($('action-name').value,$('formula').value)};$('clear-formula').onclick=()=>{$('formula').value='';refreshRollDB();$('action-name').value='';$('formula-error').textContent='';$('formula').focus()};$('clear-table').onclick=()=>{if(rollDisabled())return;const wasPrivate=latest?.private;clearTable();if(!wasPrivate)send('table-clear',{})};for(const n of [4,6,8,10,12,20,100])$('quick-dice').append(button('D'+n,'',()=>{$('formula').value='1D'+n;refreshRollDB();perform($('action-name').value,'1D'+n)}));
function download(name,obj){const blob=new Blob([JSON.stringify(obj,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}$('export-sheet').onclick=()=>{const a=actor();if(a.editable)download('character.json',a.s)};$('export-log').onclick=()=>download('table-log.json',visibleLogs());
$('import-sheet').onclick=()=>{
 const a=actor();
 if(!editableActor(a))return;
 openDialog('キャラシを読み込む','反映する',()=>{
  const root=$('dialog-content'),file=$('sheet-file'),preview=el('div','import-preview');
  const choose=button('ファイルを選択','outline-gold',()=>file.click());
  const input=el('textarea');
  input.rows=3;input.maxLength=2500000;
  input.setAttribute('aria-label','キャラシの貼り付け');
  input.placeholder='いあきゃらのTXT全文、または「ココフォリア駒出力」をここに貼り付け';
  input.spellcheck=false;
  const info=el('span','hint','TXT / JSON');
  const controls=el('div','import-controls');controls.append(choose,info);
  const target=el('p','notice','「'+a.s.name+'」のキャラシを上書きします。必要なら先にJSON保存してください。');
  preview.setAttribute('aria-live','polite');preview.hidden=true;
  root.append(el('p','notice','いあきゃらのテキスト出力（6版・7版）、ココフォリア用の駒、TABLEの保存データに対応しています。'),controls,input,preview,target);
  let pending=null,version=0;
  const reset=()=>{
   version++;pending=null;preview.replaceChildren();preview.hidden=true;
   $('dialog-error').textContent=''
  };
  const parse=source=>{
   if(!source.trim())return;
   try{
    const result=parseSheet(source),s=cleanSheet(result.sheet);
    preview.hidden=false;
    preview.append(el('span','hint',result.format),el('strong','',s.name+'　'+s.edition+'版'),
     el('div','import-vitals',['hp','san','mp'].map(k=>k.toUpperCase()+' '+s[k]+'/'+s[k+'Max']).join('　')),
     el('div','import-stats',Object.entries(s.stats).map(([k,v])=>k+'\u00a0'+v).join('　')));
    const details=el('details');
    details.append(el('summary','','技能 '+s.skills.length+'件'),el('div','import-skills',s.skills.map(sk=>sk.name+' '+sk.value).join('　')));
    preview.append(details);
    if(!result.native)preview.append(el('p','hint','立ち絵とプリセットは現在のものを残します。メモ・所持品・画像は取り込みません。'));
    for(const note of result.notes)preview.append(el('p','hint',note));
    pending={native:result.native,sheet:s}
   }catch(err){$('dialog-error').textContent=err.message}
  };
  input.oninput=()=>{reset();info.textContent='TXT / JSON';parse(input.value)};
  file.value='';
  file.onchange=async()=>{
   const f=file.files[0];if(!f)return;
   reset();const current=version;
   info.textContent=f.name;input.value='';file.value='';
   try{
    if(f.size>2500000)throw Error('キャラシが大きすぎます。');
    const bytes=await f.arrayBuffer();
    if(version!==current||!root.contains(input))return;
    let text;
    try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes)}catch{text=new TextDecoder('shift_jis').decode(bytes)}
    if(!text.trim())throw Error('ファイルが空です。');
    parse(text)
   }catch(err){if(current===version&&root.contains(input))$('dialog-error').textContent=err.message}
  };
  return()=>{
   if(!pending)throw Error($('dialog-error').textContent||'ファイルを選択するか、キャラシを貼り付けてください。');
   if(!editableActor(a)||actor().s!==a.s)throw Error('読み込み先を選び直してください。');
   const previous={...a.s},next=pending.sheet;
   if(!pending.native)Object.assign(next,cleanPortraitSet(a.s),{custom:a.s.custom});
   next.portraitRev=Math.max(Date.now(),a.s.portraitRev+1);
   Object.assign(a.s,next);
   if(!persistActor(a,true,{requireSave:true})){Object.assign(a.s,previous);throw Error('保存容量が不足しています')}
   renderMembers();renderSheet();toast('キャラシを読み込みました')
  }
 })
};

function renderHandout(container,data){
 if(data.template==='book')return renderBook(container,data);
 const card=el('article','handout-card handout-'+data.template);
 if(data.title.trim())card.append(el('h3','',data.title));
 const body=el('div','handout-body',data.body);
 if(data.template==='led'){
  const window=el('div','led-window');window.append(body);card.append(window);
  if(data.motion==='left'||data.motion==='right'){card.classList.add('led-motion','led-'+data.motion);const scale={slow:1.8,normal:1,fast:.55}[data.speed]??1;card.style.setProperty('--led-duration',Math.max(5,Math.min(90,Math.ceil(data.body.length*.65+7)*scale))+'s')}
 }else card.append(body);
 container.replaceChildren(card);return card;
}
function renderNPCReference(container,n){
 const card=el('article','npc-reference character-reference');
 const header=el('header','ref-nameplate');
 header.append(el('h3','',n.name),el('p','hint',(n.characterType==='player'?'探索者':'NPC')+' ・ 第'+n.edition+'版'));
 card.append(header);
 const fields=publicCharacterFields(n),main=el('div','ref-main'),status=el('div','ref-status');
 if(n.portrait){const figure=el('div','ref-portrait'),img=el('img');img.src=n.portrait;img.alt=n.name+'の立ち絵';figure.append(img);main.classList.add('has-portrait');main.append(figure)}
 if(fields.vitals.length){
  const group=el('div','ref-vitals');
  for(const v of fields.vitals){
   const cell=el('div','ref-vital ref-vital-'+v.key),num=el('div','ref-vital-value'),meter=el('div','ref-meter');
   num.append(el('b','',String(v.value)),el('span','',' / '+v.max));
   const fill=el('div','ref-meter-fill');fill.style.width=(v.max>0?Math.min(100,Math.max(0,v.value/v.max*100)):0)+'%';
   meter.append(fill);meter.setAttribute('aria-hidden','true');cell.append(el('span','ref-label',v.label),num,meter);group.append(cell)
  }
  status.append(group)
 }
 if(fields.stats.length){
  const group=el('section','ref-section'),grid=el('div','ref-stat-grid');
  group.append(el('h4','','能力値'));
  for(const stat of fields.stats){const tile=el('div','ref-stat-tile'),name=el('div','ref-stat-label');name.append(el('b','',stat.key));if(statNames[stat.key])name.append(el('small','',statNames[stat.key]));tile.append(name,el('strong','',String(stat.value)));grid.append(tile)}
  group.append(grid);status.append(group)
 }
 if(fields.skills!==null){
  const group=el('section','ref-section'),list=el('div','ref-skill-list');group.append(el('h4','','技能'));
  for(const sk of fields.skills){const row=el('div','ref-skill-row');row.append(el('span','',sk.name),el('b','',sk.value+'%'));list.append(row)}
  if(!fields.skills.length)list.append(el('p','hint','登録された公開技能はありません。'));
  group.append(list);status.append(group)
 }
 if(!status.childElementCount)status.append(el('p','ref-no-stats','公開されているステータスはありません。'));
 main.append(status);card.append(main);container.replaceChildren(card);
}
// The local collection survives leaving a room. Only the selected cards are sent.
const libraryKey='table-materials-v1';
const readLibrary=()=>cleanLibrary(load(libraryKey,[]));
const isShown=id=>board.items.some(x=>x.id===id);
function nextBoard(items){
 if(items.length>MAX_SHOWN)throw Error('同時に表示できる資料は'+MAX_SHOWN+'件までです。先に資料を外してください');
 const next=cleanBoard({items,rev:Math.max(Date.now(),board.rev+1)});
 if(!next)throw Error('資料の容量が大きすぎます。立ち絵や描画を減らしてください');
 return next
}
function publishBoard(next){
 if(!canPublishScene())return;
 board=next;renderScene();send('materials',{board})
}
function hideMaterial(id){
 if(!canPublishScene()||!isShown(id))return;
 publishBoard(nextBoard(board.items.filter(x=>x.id!==id)))
}
function saveLibrary(list){
 if(list.length>MAX_STORED)throw Error('保存できる資料は'+MAX_STORED+'件までです');
 if(!save(libraryKey,list))throw Error('ブラウザの保存容量が不足しています。資料は更新されませんでした')
}
function editMaterial(old,raw,show){
 if(!canPublishScene())throw Error('この卓の資料はKPが管理します');
 const item=cleanMaterial({...raw,id:old?.id??uid(),ts:Date.now()});
 if(!item)throw Error('資料の内容を確認してください');
 const list=readLibrary();
 if(old&&list.find(x=>x.id===old.id)?.ts!==old.ts)throw Error('別のタブで変更されました。資料管理から開き直してください');
 const next=show||isShown(item.id)?nextBoard(withMaterial(board.items,item,show)):null;
 saveLibrary(withMaterial(list,item));
 if(next)publishBoard(next);
 toast(show?'資料を保存して表示しました':'非公開で保存しました')
}
function showOption(initial){
 const label=el('label','watch-choice'),input=el('input');input.type='checkbox';input.checked=initial;
 label.append(input,room?' 保存して卓の全員に表示する':' 保存してシーンに表示する');
 const update=()=>$('dialog-submit').textContent=input.checked?'保存して表示':'非公開で保存';
 input.onchange=update;update();$('dialog-content').append(label);
 return input
}
function materialManager(){
 if(!canPublishScene())return;
 openDialog('資料管理','完了',()=>{
  const root=$('dialog-content'),actions=el('div','material-actions'),list=el('div','material-list');
  const create=(old,kind=old?.kind)=>{
   $('dialog').close();
   const edit=kind==='drawing'?drawingDialog:documentDialog;
   edit(old,!!old&&isShown(old.id))
  };
  actions.append(button('＋ 文章','outline-gold',()=>create(null,'document')),
   button('＋ お絵かき','outline-gold',()=>create(null,'drawing')));
  const summary=el('p','hint');
  root.append(actions,el('p','notice','文章とお絵かきはこのブラウザに保存されます。「表示」で卓に追加、「外す」で手元に残せます。'),summary,list);
  function refresh(){
   $('dialog-error').textContent='';
   const library=readLibrary(),items=[...board.items,...library.filter(x=>!isShown(x.id))];
   summary.textContent='表示中 '+board.items.length+' / '+MAX_SHOWN+'　保存済み '+library.length+' / '+MAX_STORED;
   list.replaceChildren();
   if(!items.length)list.append(el('p','hint','上のボタンから資料を作成できます。'));
   for(const item of items){
    const row=el('div','material-row'),name=el('div','material-name'),active=isShown(item.id);
    row.classList.toggle('showing',active);
    const label=materialLabel(item);
    name.append(el('small','',(active?'表示中':'非公開')+' · '+materialType(item)),el('b','',label));
    row.append(name,button(active?'外す':'表示','compact'+(active?'':' outline-gold'),()=>{
     try{
      if(active)hideMaterial(item.id);
      else{
       const current=readLibrary().find(x=>x.id===item.id);
       if(!current||current.ts!==item.ts)throw Error('資料が変更されました。開き直してください');
       publishBoard(nextBoard(withMaterial(board.items,current)))
      }
      refresh()
     }catch(e){$('dialog-error').textContent=e.message}
    }));
    if(item.kind!=='npc'){
     row.append(button('編集','compact',()=>create(item)),button('削除','compact danger',()=>{
      if(!confirm('「'+label+'」をこのブラウザから削除しますか？'))return;
      try{
       const current=readLibrary();
       if(current.find(x=>x.id===item.id)?.ts!==item.ts)throw Error('資料が変更されました。開き直してください');
       saveLibrary(withMaterial(current,item,false));hideMaterial(item.id);refresh()
      }catch(e){$('dialog-error').textContent=e.message}
     }))
    }
    list.append(row)
   }
  }
  refresh();return()=>{}
 })
}
$('materials').onclick=materialManager;
function renderMaterial(node,item){
 if(item.kind==='document')renderHandout(node,item);
 else if(item.kind==='drawing'){
  const wrap=el('div','vector-sheet');wrap.append(vectorSVG(item.drawing));node.replaceChildren(wrap)
 }else if(item.kind==='npc')renderNPCReference(node,item.npc)
}
function renderScene(){
 const images=sceneImages(),allowed=canPublishScene();
 const items=[...images.map((image,i)=>({...image,kind:'image',id:'image-'+i})),...board.items];
 // Single handouts from previous clients can still be viewed.
 if(['document','drawing','npc'].includes(sceneState.kind))items.push({...sceneState,id:'legacy'});
 const many=items.length>1,has=!!items.length;
 const selected=many?items.find(x=>x.id===focusedCard):null;
 if(!selected)focusedCard='';
 const single=selected??(!many?items[0]:null),image=single?.kind==='image';
 $('materials').hidden=!allowed;
 $('materials').replaceChildren(icon('folder'),'資料管理'+(board.items.length?' ('+board.items.length+')':''));
 $('board-back').hidden=!selected;
 $('scene-image').hidden=!image;$('scene-document').hidden=!has||image;$('scene-empty').hidden=has;
 $('scene-overlay').hidden=!has||!allowed;$('scene-create-actions').hidden=!allowed;
 $('scene-empty').dataset.locked=String(!allowed);
 $('scene-empty').querySelector('h3').textContent=allowed?'画像・資料を共有':'シーンを待機中';
 $('scene-empty').querySelector('p').textContent=allowed?'シナリオの風景や資料を全員に表示できます。':'KPが公開した画像・資料がここに表示されます。';
 if(image)$('scene-image').src=single.url;else $('scene-image').removeAttribute('src');
 $('add-image').hidden=!images.length||images.length>=6;
 $('replace-image').textContent=images.length?'画像を差替':'＋ 画像';
 $('clear-image').hidden=!images.length;
 $('clear-image').textContent=images.length>1?'全画像を外す':'画像を外す';
 $('edit-document').textContent='＋ 文章';$('edit-drawing').textContent='＋ お絵かき';
 const node=$('scene-document');node.replaceChildren();
 if(many&&!selected)renderGallery(items,images,allowed);
 else if(single&&!image)renderMaterial(node,single);
 zoom=1;updateZoom()
}
$('board-back').onclick=()=>{focusedCard='';renderScene()};
function renderGallery(items,images,allowed){
 const grid=el('div','image-grid mixed-grid'),cols=items.length>4?3:2;
 grid.style.setProperty('--cols',cols);
 grid.style.setProperty('--rows',Math.ceil(items.length/cols));
 items.forEach((item,index)=>{
  const tile=el('div','image-tile'),image=item.kind==='image';
  const label=image?'画像 '+(index+1):materialLabel(item);
  const focus=button('','image-focus',()=>{focusedCard=item.id;renderScene()});
  focus.title=label+' を拡大';focus.setAttribute('aria-label',focus.title);
  if(image){
   const img=el('img');img.src=item.url;img.alt=label;focus.append(img)
  }else{
   const sample=el('div','material-preview');sample.setAttribute('aria-hidden','true');
   if(item.kind==='npc'){
    if(item.npc.portrait){const img=el('img');img.src=item.npc.portrait;img.alt='';sample.append(img)}
    else sample.append(el('strong','',item.npc.name))
   }else renderMaterial(sample,item);
   tile.append(sample);focus.classList.add('card-focus');focus.append(el('span','',label+' ↗'))
  }
  tile.append(focus);
  if(allowed){
   const erase=button('×','remove-image',()=>{
    if(!canPublishScene())return;
    if(image)placeImages(images.filter((_,i)=>i!==index));
    else hideMaterial(item.id)
   });
   erase.title=label+' を外す';erase.setAttribute('aria-label',erase.title);tile.append(erase)
  }
  grid.append(tile)
 });
 $('scene-document').replaceChildren(grid)
}
const validScene=s=>!!cleanScene(s);
function setScene(s,broadcast=true){if(broadcast&&!canPublishScene())return;const value=cleanScene(s);if(!value)return;sceneState=value;if(focusedCard.startsWith('image-'))focusedCard='';renderScene();if(broadcast)send('scene',{scene:sceneState})}
function sceneStamp(){return Math.max(Date.now(),sceneState.ts+1)}
function documentDialog(old=null,display=true){
 if(!canPublishScene())return;
 openDialog(old?'資料を編集':'資料を作成','保存',()=>{
  const selectLabel=el('label','field','資料の種類'),select=el('select');select.setAttribute('aria-label','資料の種類');
  for(const [id,label] of Object.entries(HANDOUT_STYLES))select.append(new Option(label,id));
  select.value=old?.template||'paper';selectLabel.append(select);$('dialog-content').append(selectLabel);
  const title=field('題名（任意）',old?.title??'','text','例：中央駅');title.maxLength=80;
  const label=el('label','field','本文'),body=el('textarea');body.value=old?.body??'';body.maxLength=MAX_HANDOUT_BODY;body.placeholder='探索者に見せたい文章を入力';body.rows=5;label.append(body);$('dialog-content').append(label);
  const bookTools=el('div','book-tools');
  const insertBreak=button('改ページを挿入','compact',()=>{
   const pos=body.selectionEnd,separator='\n---\n';
   if(body.value.length+separator.length>body.maxLength){$('dialog-error').textContent='改ページを入れるには本文を少し短くしてください';return}
   body.setRangeText(separator,pos,pos,'end');body.focus();body.dispatchEvent(new Event('input'))
  });
  bookTools.append(el('span','hint','長文は自動で分割します。「---」だけの行で改ページできます。'),insertBreak);
  $('dialog-content').append(bookTools);
  const settings=el('div','led-settings'),motion=el('select'),speed=el('select');
  const selectField=(name,select,options,val)=>{const l=el('label','field',name);for(const [k,v] of options)select.append(new Option(v,k));select.value=val;l.append(select);settings.append(l)};
  selectField('表示アニメーション',motion,[['static','固定'],['left','左へスクロール'],['right','右へスクロール']],old?.motion??'static');
  selectField('スクロール速度',speed,[['slow','ゆっくり'],['normal','標準'],['fast','速い']],old?.speed??'normal');$('dialog-content').append(settings);
  const preview=el('div','dialog-handout-preview');preview.setAttribute('aria-label','資料のプレビュー');$('dialog-content').append(preview);
  const update=()=>{
   bookTools.hidden=select.value!=='book';
   $('dialog-error').textContent='';
   settings.hidden=select.value!=='led';speed.disabled=motion.value==='static';renderHandout(preview,{template:select.value,title:title.value,body:body.value||'ここに本文が表示されます。',motion:motion.value,speed:speed.value})};
  for(const input of [select,title,body,motion,speed])input.addEventListener('input',update);update();
  const show=showOption(display);
  return()=>{const scene={kind:'document',template:select.value,title:title.value,body:body.value,motion:motion.value,speed:speed.value,ts:sceneStamp()};if(!cleanScene(scene))throw Error('資料の本文を入力してください');editMaterial(old,scene,show.checked)};
 });
}
function drawingDialog(old=null,display=true){
 if(!canPublishScene())return;
 openDialog(old?'ベクター資料を編集':'ベクター資料を作成','保存',()=>{
  const title=field('題名（任意）',old?.title??'','text','例：駅の見取り図');title.maxLength=80;
  const get=createDrawingEditor($('dialog-content'),old?.drawing);
  const show=showOption(display);
  return()=>editMaterial(old,{kind:'drawing',title:title.value,drawing:get()},show.checked)
 });
 $('dialog').classList.add('drawing-dialog');
}
$('create-document').onclick=$('edit-document').onclick=()=>documentDialog();
$('create-drawing').onclick=$('edit-drawing').onclick=()=>drawingDialog();

function sceneImages(){
 if(sceneState.kind==='gallery')return sceneState.images;
 return sceneState.url?[{url:sceneState.url,name:sceneState.name}]:[]
}
function placeImages(images){
 const ts=sceneStamp();
 if(images.length>1)setScene({kind:'gallery',images,ts});
 else setScene({kind:'image',url:images[0]?.url??'',name:images[0]?.name??'',ts})
}
async function compressImage(f,limit){
 if(!/^image\/(jpeg|png|webp|gif)$/.test(f.type)||f.size>15e6)throw Error('PNG・JPEG・WebP・GIF、15MB以下の画像を選択してください');
 const bmp=await createImageBitmap(f);
 try{
  const canvas=el('canvas'),ctx=canvas.getContext('2d');let size=1280;
  for(let attempt=0;attempt<10;attempt++){
   const sc=Math.min(1,size/Math.max(bmp.width,bmp.height));
   canvas.width=Math.max(1,Math.round(bmp.width*sc));canvas.height=Math.max(1,Math.round(bmp.height*sc));
   ctx.fillStyle='#151515';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bmp,0,0,canvas.width,canvas.height);
   const data=canvas.toDataURL('image/jpeg',Math.max(.54,.82-attempt*.05));
   if(data.length<limit)return data;
   size*=.8
  }
  throw Error('画像を小さくしてください')
 }finally{bmp.close()}
}
let appendImages=false;
function pickImages(append){
 if(!canPublishScene())return;
 appendImages=append;$('image-file').click()
}
$('share-image').onclick=$('replace-image').onclick=()=>pickImages(false);
$('add-image').onclick=()=>pickImages(true);
$('image-file').onchange=async e=>{
 const files=[...e.target.files],original=sceneState;
 e.target.value='';
 if(!canPublishScene()||!files.length)return;
 const old=appendImages?sceneImages():[],count=old.length+files.length;
 if(count>6){toast('画像は合計6枚まで選べます');return}
 const limit=Math.min(340000,Math.floor(450000/count)),images=[];
 try{
  for(const item of old){
   if(item.url.length<limit)images.push(item);
   else{
    const blob=await (await fetch(item.url)).blob();
    images.push({url:await compressImage(blob,limit),name:item.name})
   }
  }
  for(const file of files)images.push({url:await compressImage(file,limit),name:file.name});
  if(original!==sceneState||!canPublishScene())return;
  placeImages(images);toast(images.length+'枚の画像を表示しました')
 }catch(err){toast(err.message)}
};
$('clear-image').onclick=()=>setScene({kind:'image',url:'',name:'',ts:sceneStamp()});function updateZoom(){$('zoom-value').textContent=Math.round(zoom*100)+'%';$('scene-image').style.transform=`scale(${zoom})`;const card=$('scene-document').firstElementChild;if(card?.classList.contains('image-grid')){card.style.width=card.style.height=(zoom*100)+'%'}else if(card?.classList.contains('book-reader'))card.style.setProperty('--book-zoom',zoom);else if(card)card.style.zoom=String(zoom)}$('zoom-out').onclick=()=>{zoom=clamp(zoom-.25,.5,3);updateZoom()};$('zoom-in').onclick=()=>{zoom=clamp(zoom+.25,.5,3);updateZoom()};$('fullscreen-scene').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await $('scene').requestFullscreen()}catch{toast('全画面表示に対応していません')}};
const pendingEdits=new Map(),handledEdits=new Set();
let keeperKeys=null,keeperPublic='',sheetSequence=0;
function editPlayerStats(id){
 if(!canEditPlayer(id))return;
 const p=peers.get(id),s=p.sheet,inputs=new Map();
 openDialog(s.name+' のステータス','変更を反映',()=>{
  const root=$('dialog-content');
  function addField(container,key,label){
   const wrap=el('label','',label),input=el('input');
   input.type='number';input.min=0;input.max=999;input.required=true;input.value=statValue(s,key);
   input.disabled=!writableStat(s,key);
   if(!input.disabled)inputs.set(key,input);
   wrap.append(input);container.append(wrap)
  }
  const vitals=el('div','kp-vitals'),stats=el('div','kp-abilities');
  for(const [k,label] of VITALS)addField(vitals,k,label+' 現在値');
  for(const [k,label] of VITALS)addField(vitals,k+'Max',label+' 最大値');
  for(const k of ABILITIES)addField(stats,k,k+'（'+statNames[k]+'）');
  root.append(vitals);
  if(s.autoComplete)root.append(el('p','hint','自動補完中の項目は、PLのキャラシで再計算されます。'));
  root.append(el('h3','','能力値'),stats);
  return async()=>{
   if(!canEditPlayer(id)||peers.get(id)!==p)throw Error('PLが退出しました');
   const changes=[];
   for(const [key,input] of inputs){
    const before=statValue(s,key),value=input.valueAsNumber;
    if(before!==value)changes.push({key,before,value})
   }
   if(!changes.length)return;
   const edit={from:self,to:id,editId:uid(),changes};
   if(keeperKeys)edit.signature=await signEdit(keeperKeys,edit);
   if(edit.from!==self||!canEditPlayer(id))throw Error('接続を確認してください');
   const timer=setTimeout(()=>{pendingEdits.delete(edit.editId);toast('PLからの返答がありません。値を確認してください')},12000);
   pendingEdits.set(edit.editId,{id,timer,name:s.name});
   send('stat-edit',edit);toast(s.name+' に変更を送信しました')
  }
 })
}
$('edit-player-stats').onclick=()=>editPlayerStats(view);
async function receivePlayerEdit(m){
 if(m.to!==self||role!=='player'||m.role!=='keeper'||typeof m.editId!=='string'||m.editId.length>80)return;
 const from=m.from,session=self,source=peers.get(from);
 if(!source||source.role!=='keeper'||!Array.isArray(m.changes)||m.changes.length>15)return;
 const reply=status=>send('stat-reply',{to:from,editId:m.editId,status});
 try{
  if(keeperPublic&&!(await verifyEdit(keeperPublic,m)))return;
  if(!room||suspended||session!==self||peers.get(from)!==source||role!=='player')return;
  if(handledEdits.has(m.editId))return;
  handledEdits.add(m.editId);
  const next=patchedSheet(sheet,m.changes);
  const summary=m.changes.map(x=>statLabel(x.key)+' '+x.before+' → '+x.value).join('、');
  if(!keeperPublic&&!confirm('KPの署名を確認できない招待です。次の変更をキャラシに反映しますか？\n'+summary)){reply('declined');return}
  if(!save('table-sheet-v1',next)){reply('storage');toast('保存容量不足のため変更を反映できませんでした');return}
  Object.assign(sheet,next);
  clearTimeout(sheetSendTimer);publishSheet();
  if(view==='self')renderSheet();else refreshRollDB();
  renderPortraitGallery();reply('saved');toast('KPが変更しました　'+summary)
 }catch{reply('conflict')}
}
function receiveStatReply(m){
 const pending=pendingEdits.get(m.editId);
 if(role!=='keeper'||m.to!==self||!pending||pending.id!==m.from)return;
 clearTimeout(pending.timer);pendingEdits.delete(m.editId);
 const messages={saved:'変更を反映しました',declined:'PLが変更をキャンセルしました',storage:'PL側で保存できませんでした',conflict:'変更が競合したか、入力値が範囲外です。開き直してください'};
 toast(pending.name+'　'+(messages[m.status]??'変更を確認できませんでした'))
}
function send(type,payload){if(!room||suspended||!maySend(role,type))return;roomSync.send({id:uid(),from:self,role,type,seat,playerKey,presence:1,...payload}).catch(()=>toast('共有データの送信に失敗しました'))}
function receive(m){
 if(!room||!m||m.from===self||typeof m.from!=='string'||m.from.length>90)return;
 const previous=peers.get(m.from);
 const key=previous?.playerKey||(m.role!=='keeper'&&validSeat(m.playerKey)?m.playerKey:'');
 const locked=forcedObserver(rules,key);
 const peerRole=locked?'spectator':previous?.playerKey&&m.role==='player'?'player':previous?.role;
 if(!maySend(m.role,m.type)||!maySend(peerRole,m.type))return;
 if(m.type==='table-rules'){void receiveRules(m);return}
 if(m.type==='stat-edit'){void receivePlayerEdit(m);return}
 if(m.type==='stat-reply'){receiveStatReply(m);return}
 const known=peers.has(m.from);
 const peer=presence.receive(m);if(!peer)return;
 if(validSeat(m.seat))peer.seat=m.seat;
 if(key){
  peer.playerKey=key;peer.forced=locked;
  peer.role=locked?'spectator':peerRole||m.role
 }
 if(!peer.role)peer.role=['keeper','player','spectator'].includes(m.role)?m.role:'player';
 if(m.type==='chat'||m.type==='chat-react'||m.type==='chat-history'){
  chat.receive(m);
  if(!known){renderMembers();send('request',{to:m.from})}
  return
 }
 if(m.type==='pulse'||m.type==='presence-check'){
  if(m.type==='presence-check'&&m.to===self)send('pulse',{});
  if(known&&peer.role==='keeper'&&m.boardRev>board.rev)send('materials-request',{to:m.from});
  if(!known){renderMembers();send('request',{to:m.from})}
  return
 }
 if(m.type==='sheet'){
  if(Number.isSafeInteger(m.sequence)){
   if(m.sequence<=(peer.sheetSequence??-1))return;
   peer.sheetSequence=m.sequence;
  }
  peer.sheet=cleanSheet(m.sheet,false);
  peer.sheet.autoComplete=m.sheet?.autoComplete===true;
  peer.canReceiveStats=m.statEdits===1;
  if(m.sheet?.portrait){peer.portrait=cleanPortrait(m.sheet.portrait)}
  if(Number.isSafeInteger(m.portraitRev)&&m.portraitRev>=0&&m.portraitRev!==(peer.portraitRev??0)&&Date.now()-(peer.portraitRequested??0)>5000){
   peer.portraitRequested=Date.now();send('portrait-request',{to:m.from});
  }
  if(view===m.from)renderSheet();refreshCharacterHandout(actorFor(m.from));
 }else if(m.type==='portrait'){
  if(Number.isSafeInteger(m.rev)&&m.rev>=0&&m.rev>=(peer.portraitRev??0)&&(m.portrait===''||cleanPortrait(m.portrait))){
   peer.portrait=cleanPortrait(m.portrait);peer.portraitRev=m.rev;if(view===m.from)renderPortraitEditor();refreshCharacterHandout(actorFor(m.from));
  }
 }else if(m.type==='portrait-request'&&m.to===self){
  send('portrait',{portrait:sheet.portrait,rev:sheet.portraitRev});
  }else if(m.type==='npc-list'&&peer.role==='keeper'&&Array.isArray(m.npcs)){
  if(Number.isSafeInteger(m.sequence)&&m.sequence<=(peer.npcSequence??-1))return;peer.npcSequence=m.sequence;const next=new Map();for(const raw of m.npcs.slice(0,24)){const n=cleanPublicNPC(raw);if(!n)continue;
   const cached=peer.npcPortraits?.get(n.id);if(n.portraitRev!==undefined&&cached?.rev===n.portraitRev)n.portrait=cached.portrait;next.set(n.id,n);
   if(n.portraitRev===undefined)peer.npcPortraits?.delete(n.id);else if(!n.portrait){peer.npcRequests??=new Map();if(Date.now()-(peer.npcRequests.get(n.id)??0)>5000){peer.npcRequests.set(n.id,Date.now());send('npc-portrait-request',{to:m.from,npcId:n.id})}}
  }
  peer.npcs=next;for(const id of peer.npcPortraits?.keys()??[])if(!next.has(id))peer.npcPortraits.delete(id);for(const id of peer.npcRequests?.keys()??[])if(!next.has(id))peer.npcRequests.delete(id);
  if(view.startsWith('ally:'+m.from+':')){if(!actorFor())view='self';renderSheet()}
 }else if(m.type==='npc-portrait-request'&&m.to===self&&role==='keeper'){
  const n=npcs.find(n=>n.id===m.npcId&&n.ally);const d=n&&projectNPC(n,true);if(d?.portrait)send('npc-portrait',{npcId:n.id,rev:d.portraitRev,portrait:d.portrait});
 }else if(m.type==='npc-portrait'&&peer.role==='keeper'){
  const data=cleanPortrait(m.portrait);if(data&&typeof m.npcId==='string'&&/^[a-zA-Z0-9_-]{1,70}$/.test(m.npcId)&&Number.isSafeInteger(m.rev)&&m.rev>=0){
   peer.npcPortraits??=new Map();if(peer.npcPortraits.size>=48&&!peer.npcPortraits.has(m.npcId))peer.npcPortraits.delete(peer.npcPortraits.keys().next().value);
   if((peer.npcPortraits.get(m.npcId)?.rev??-1)>m.rev)return;peer.npcPortraits.set(m.npcId,{rev:m.rev,portrait:data});const n=peer.npcs?.get(m.npcId);if(n&&n.portraitRev===m.rev){n.portrait=data;if(view==='ally:'+m.from+':'+m.npcId)renderPortraitEditor()}
  }
 }else if(m.type==='request'&&(!m.to||m.to===self)){
  if(watching()){send('pulse',{});renderMembers();return}
  chat.history(m.from);
  if(role==='keeper'){
   send('snapshot',{to:m.from,scene:sceneState});
   send('materials',{to:m.from,board})
  }
  publishSheet(true);publishNPCs(true);send('snapshot',{to:m.from,logs:shareableLogs(logs.filter(e=>!pendingReveal.has(e.id))),pending:shareableLogs(logs.filter(e=>pendingReveal.has(e.id)).reverse())});
 }else if(m.type==='snapshot'&&m.to===self){
  if(peer.role==='keeper'&&validScene(m.scene)&&m.scene.ts>sceneState.ts)setScene(m.scene,false);if(Array.isArray(m.logs))m.logs.filter(e=>!e?.private).slice(0,60).forEach(e=>addRoll(e,false));if(Array.isArray(m.pending))m.pending.filter(e=>!e?.private).slice(0,60).forEach(e=>addRoll(e,true));
 }else if(m.type==='materials-request'&&role==='keeper'&&m.to===self){
  send('materials',{to:m.from,board})
 }else if(m.type==='materials'&&peer.role==='keeper'&&(!m.to||m.to===self)){
  const next=cleanBoard(m.board);
  if(next&&next.rev>board.rev){board=next;renderScene()}
 }else if(m.type==='scene'){
  if(peer.role==='keeper'&&validScene(m.scene)&&m.scene.ts>=sceneState.ts)setScene(m.scene,false);
 }else if(m.type==='roll'||m.type==='table-clear'){
  if(peer.role==='player'&&blockedBy(rules,peer.seat||m.from))return;
  if(m.type==='table-clear')clearTable();
  else if(m.event?.who===m.from&&!m.event.private)addRoll(m.event,true)
 }
 renderMembers();
}
function roomURL(watch=watching()){return invitationURL(location.href,room,keeperPublic,watch)}
function uiRoom(keepConnection=false){
 showWatchReason();
 const active=!!room;
 document.body.classList.toggle('watching',watching());
 document.body.classList.toggle('in-room',active);
 $('watch-panel').hidden=!watching();
 $('copy-watch').hidden=!active||role==='player';
 $('dice-empty').querySelector('h3').textContent=watching()?'ロール待ち':'ダイスを振る';
 $('dice-empty').querySelector('p').textContent=watching()?'卓で振ったダイスがここに表示されます。':'技能名またはダイス式からロールできます。';
 $('create-room').hidden=active;$('join-room').hidden=active;$('copy-room').hidden=!active||watching();$('leave-room').hidden=!active;$('role-select').value=role;$('role-select').disabled=active;$('role-select').title=active?'ルーム作成者はKP、招待URLはPL、観戦URLは観戦':'オフラインでKP用NPCを準備できます';
 $('room-label').textContent=active?'ルーム：'+room.slice(0,8):'';if(!keepConnection){$('connection').lastChild.textContent=active?' 接続中':' オフライン';$('connection').classList.remove('online');$('connection').title='';$('connection').removeAttribute('aria-label')}renderMembers();renderSheet();renderScene()
}
function storeRoomRole(){try{sessionStorage.setItem('table-room-role',JSON.stringify({room,role,keeperKeys}))}catch{}}
async function joinInvitation(raw,restore=false,asObserver=false){
 const {secret,kp,watch}=invitation(raw,asObserver);
 if(kp&&!validPublicKey(kp))throw Error('招待URLを確認してください');
 let saved;
 if(restore)try{saved=JSON.parse(sessionStorage.getItem('table-room-role'))}catch{}
 const keeper=!watch&&saved?.room===secret&&saved.role==='keeper'&&(!kp||saved.keeperKeys?.publicKey===kp);
 return enter(secret,watch?'spectator':keeper?'keeper':'player',kp,keeper?saved.keeperKeys:null)
}
function stopSharing(){
 for(const item of pendingEdits.values())clearTimeout(item.timer);pendingEdits.clear();handledEdits.clear();
 clearInterval(heartbeat);clearInterval(pulseTimer);clearInterval(peerTimer);
 clearTimeout(npcTimer);clearTimeout(sheetSendTimer);
 roomSync.close();
}
async function startSharing(){
 const memberId=self=uid();
 if(watching()){$('watch-name').placeholder=self.slice(0,4);chat.identity()}
 await roomSync.open(room,memberId);
 if(!room||suspended||self!==memberId)return;
 send('request',{});publishSheet(true);publishNPCs(true);
 heartbeat=setInterval(()=>{publishSheet();publishNPCs();publishRules(true)},20000);
 pulseTimer=setInterval(()=>send('pulse',role==='keeper'?{boardRev:board.rev}:{}),PULSE_MS);
 peerTimer=setInterval(()=>presence.tick(),500);
}
async function enter(secret,newRole='player',kp='',savedKeys=null){
 if(!validSecret(secret))throw Error('招待URLまたは32桁の招待コードを確認してください');if(room)leave();
 keeperKeys=newRole==='keeper'?(savedKeys||await createKeeperKeys()):null;
 keeperPublic=keeperKeys?.publicKey||kp;
 role=newRole;$('watch-name').value='';$('secret-roll').checked=false;room=secret;restoreControls();storeRoomRole();
 localLosses.clear();chat.reset();presence.reset();view='self';logs=[];clearTable();sceneState={url:'',name:'',ts:0};board={rev:0,items:[]};focusedCard='';
 if(role==='keeper')board.rev=Date.now();
 history.replaceState(null,'',roomURL(newRole==='spectator'));uiRoom();await startSharing();
}
function leave(){
 stopSharing();room='';playerKey='';lockNames.clear();if(watching())role=load('table-role-offline','player')==='keeper'?'keeper':'player';keeperKeys=null;keeperPublic='';suspended=false;
 rules={rev:0,all:false,blocked:[],presets:[]};seat='';rulesKey='';
 try{sessionStorage.removeItem('table-room-role');sessionStorage.removeItem('table-controls')}catch{}
 localLosses.clear();chat.reset();presence.reset();view='self';logs=[];clearTable();sceneState={url:'',name:'',ts:0};board={rev:0,items:[]};focusedCard='';
 history.replaceState(null,'',location.pathname+location.search);uiRoom();toast('ルームから退出しました')
}
// Do not leave on visibilitychange: switching apps or tabs is not an exit.
window.addEventListener('pagehide',()=>{
 if(!room||suspended)return;
 suspended=true;stopSharing()
});
window.addEventListener('pageshow',()=>{
 if(!suspended||!room)return;
 suspended=false;presence.reset();view='self';
 if(playerKey){rules={...rules,rev:0};role='spectator'}
 uiRoom();
 startSharing().catch(err=>toast(err.message))
});
document.addEventListener('visibilitychange',()=>{
 if(room&&!suspended&&!document.hidden){send('pulse',{});publishSheet();publishNPCs()}
});
$('role-select').onchange=e=>{if(room)return;role=e.target.value==='keeper'?'keeper':'player';save('table-role-offline',role);$('secret-roll').checked=false;if(role==='player'&&view.startsWith('npc:'))view='self';renderMembers();renderSheet();renderScene()};

$('create-room').onclick=()=>{openDialog('ルームを作成','作成',()=>{$('dialog-content').append(el('p','notice','作成者はKPです。参加者には招待URL、観戦者には観戦URLを渡してください。KPは参加中のPLのHP・SAN・MPと能力値を編集できます。招待URLを知っている人が参加できます。2つの公開MQTTテストサーバーへ接続します。セッションは保存されず、接続が切れることがあります。個人情報を入れず、信頼できる人と使ってください。'));return()=>enter(newSecret(),'keeper')})};
$('join-room').onclick=()=>openDialog('ルームに参加','参加',()=>{
 const code=field('招待URLまたは招待コード','','text','https://…/#room=…');
 const label=el('label','watch-choice'),check=el('input');check.type='checkbox';
 label.append(check,' 観戦で参加する');
 const update=()=>{
  const watch=invitation(code.value.trim()).watch;
  if(watch)check.checked=true;
  check.disabled=watch;
  $('dialog-submit').textContent=check.checked?'観戦する':'参加'
 };
 code.oninput=check.onchange=update;
 $('dialog-content').append(label,el('p','notice','観戦中は公開情報の閲覧、チャット、リアクションができます。通常参加ではKPがPLのステータスを編集できます。URLは信頼できる人にだけ共有してください。'));
 return()=>joinInvitation(code.value.trim(),false,check.checked)
});
$('leave-room').onclick=leave;
async function copyInvitation(watch){
 const label=watch?'観戦URL':'招待URL',url=roomURL(watch);
 try{await navigator.clipboard.writeText(url);toast(label+'をコピーしました')}
 catch{openDialog(label,'閉じる',()=>{const i=field('このURLを共有',url);i.readOnly=true;i.select();return()=>{}})}
}
$('copy-room').onclick=()=>copyInvitation(watching());
$('copy-watch').onclick=()=>copyInvitation(true);
function joinFromLocation(){
 const {secret}=invitation(location.hash);
 if(room||!secret)return;
 if(!validSecret(secret)){toast('招待URLが不正です');return}
 joinInvitation(location.hash,true).catch(e=>toast(e.message))
}
// Reopening the invitation in a tab after leaving can change only its hash.
window.addEventListener('hashchange',joinFromLocation);
uiRoom();renderLog();joinFromLocation();
