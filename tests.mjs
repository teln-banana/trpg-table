import {test} from 'node:test';import assert from 'node:assert/strict';import {evaluate,rollFormula,damageBonus,level} from './dice.mjs';import {geometry} from './render-dice.mjs';
test('dice expressions and variables',()=>{const r=evaluate('2D6+DB*2',{DB:'1D4'},()=>3);assert.equal(r.total,12);assert.deepEqual(r.rolls.map(x=>x.value),[3,3,3]);assert.equal(evaluate('(STR+CON)/2',{STR:50,CON:60}).total,55);assert.throws(()=>evaluate('alert(1)'));assert.throws(()=>evaluate('1/0'));assert.throws(()=>evaluate('100D6+1D6'));assert.throws(()=>evaluate('A',{A:'A'}))});test('skill levels',()=>{const r=rollFormula('1D100<=目星',{'目星':75},()=>24);assert.equal(r.success,true);assert.equal(level(r,'7'),'ハード成功');assert.equal(level(rollFormula('1D100<=49',{},()=>96),'7'),'ファンブル');assert.equal(level(rollFormula('1D100<=75',{},()=>1),'7'),'クリティカル')});test('damage bonus',()=>{assert.equal(damageBonus('6',10,13),'0');assert.equal(damageBonus('6',20,20),'1D6');assert.equal(damageBonus('6',20,21),'2D6');assert.equal(damageBonus('7',100,104),'1D6');assert.equal(damageBonus('7',100,105),'2D6')});test('polyhedra',()=>{for(const n of [4,6,8,10,12,20])assert.equal(geometry(n).faces.length,n)});
import {faceLabel,faceFontSize,visualDice} from './render-dice.mjs';
test('face lettering is oriented in its polygon plane and fits inside it',()=>{for(const n of [4,6,8,10,12,20])for(const [i,f] of geometry(n).faces.entries()){for(const v of [f.right,f.up,f.n])assert(Math.abs(Math.hypot(...v)-1)<1e-5);assert(Math.abs(f.right.reduce((sum,x,j)=>sum+x*f.up[j],0))<1e-5);assert(f.sides.every(s=>s.distance>0));const label=faceLabel({sides:n},i),font=faceFontSize(f,label,80);assert(font>0);assert(f.sides.every(e=>font*(e.right*.34*label.length+e.up*.47)<=80*e.distance+1e-5))}});
test('percentile dice labels match every result from 1 to 100',()=>{for(let value=1;value<=100;value++){const pair=visualDice([{sides:100,value}]);assert.equal(pair.reduce((sum,x)=>sum+Number(faceLabel(x,x.value-1)),0)||100,value)}});
import {cleanScene,cleanPortrait,HANDOUT_STYLES,MAX_HANDOUT_BODY,MAX_PORTRAIT} from './handouts.mjs';
test('all handout styles preserve literal multline text without executable markup',()=>{for(const template of Object.keys(HANDOUT_STYLES)){const x={kind:'document',template,title:'古い資料',body:'1行目\n2行目\n<script>not executable</script>',ts:100};assert.deepEqual(cleanScene(x),template==='led'?{...x,motion:'static',speed:'normal'}:x)}assert.equal(cleanScene({kind:'document',template:'__proto__',title:'',body:'text',ts:1}),null);assert.equal(cleanScene({kind:'document',template:'paper',title:'',body:' ',ts:1}),null);assert.equal(cleanScene({kind:'document',template:'paper',title:'',body:'x'.repeat(MAX_HANDOUT_BODY+1),ts:1}),null)});
test('legacy scenes and portrait payload bounds',()=>{const img='data:image/png;base64,AAAA';assert.deepEqual(cleanScene({url:img,name:'old',ts:1}),{kind:'image',url:img,name:'old',ts:1});assert.equal(cleanPortrait(img),img);assert.equal(cleanPortrait('data:image/svg+xml;base64,AAAA'),'');assert.equal(cleanPortrait('https://example.com/x.png'),'');assert.equal(cleanPortrait('data:image/png;base64,'+'A'.repeat(MAX_PORTRAIT)),'');assert.equal(cleanScene({url:'javascript:alert(1)',ts:1}),null)});

import {projectNPC,cleanPublicNPC,publicNPCVars,npcRollIsPrivate,shareableLogs,defaultVisibility} from './npc.mjs';
import {cleanDrawing} from './drawing.mjs';
const testNPC={id:'npc-1',ally:true,sheet:{name:'駅員',edition:'7',stats:{STR:50,CON:89,SIZ:65,INT:78},hp:12,hpMax:15,san:40,sanMax:99,mp:10,mpMax:12,skills:[{name:'秘密技能',value:93}],portrait:'data:image/png;base64,AAAA',portraitRev:7,custom:[{name:'secret'}]},visibility:{STR:true,hp:true,portrait:true}};
test('public projection has only selected stats and no custom or concealed skill fields',()=>{const p=projectNPC(testNPC,false);assert.deepEqual(p,{id:'npc-1',name:'駅員',edition:'7',stats:{STR:50},hp:12,hpMax:15,portraitRev:7});assert.deepEqual(publicNPCVars(p),{STR:50,HP:12});assert.deepEqual(cleanPublicNPC({...p,privateNotes:'secret'}),p);const scene=cleanScene({kind:'npc',npc:projectNPC(testNPC,true),ts:1});assert.equal(scene.npc.portrait,testNPC.sheet.portrait);assert.equal(JSON.stringify(scene).includes('秘密技能'),false);assert.equal(scene.npc.stats.INT,undefined);assert.equal(projectNPC({...testNPC,visibility:{}},true).portrait,undefined)});
test('hidden NPC values, hidden skills, unrevealed NPC and numeric manual targets stay local',()=>{assert.equal(npcRollIsPrivate(testNPC,'1D100<=STR'),false);assert.equal(npcRollIsPrivate(testNPC,'1D6+DB'),true);assert.equal(npcRollIsPrivate(testNPC,'1D100<=93',{skill:true}),true);assert.equal(npcRollIsPrivate(testNPC,'1D100<=93'),true);assert.equal(npcRollIsPrivate({...testNPC,ally:false},'1D6'),true);assert.equal(npcRollIsPrivate(testNPC,'1D100+HP'),false);assert.deepEqual(shareableLogs([{id:'p',private:true,total:93},{id:'q',actorId:'npc:1',effect:'secret',total:1}]),[{id:'q',total:1}])});
test('LED animation values, valid vectors and rejection of arbitrary markup',()=>{const x={kind:'document',template:'led',title:'',body:'Next',ts:2,motion:'right',speed:'fast'};assert.deepEqual(cleanScene(x),x);assert.equal(cleanScene({...x,motion:'bad'}).motion,'static');const drawing={bg:'#ffeeaa',shapes:[{type:'rect',points:[[2,3],[20,40]],color:'#000000',width:4}]};assert.deepEqual(cleanDrawing(drawing),drawing);assert.deepEqual(cleanScene({kind:'drawing',drawing,ts:2}),{kind:'drawing',drawing,ts:2});assert.equal(cleanDrawing({...drawing,shapes:[{...drawing.shapes[0],type:'script'}]}),null);assert.equal(cleanDrawing({...drawing,shapes:[{...drawing.shapes[0],color:'url(https://x)'}]}),null)});

import {projectPlayer,publicCharacterFields} from './npc.mjs?v=character2';
test('character handouts show every explicitly public status and never fill private values',()=>{
 const p=projectNPC(testNPC,true),f=publicCharacterFields(p);
 assert.deepEqual(f.vitals,[{key:'hp',label:'HP',value:12,max:15}]);
 assert.deepEqual(f.stats,[{key:'STR',value:50}]);assert.equal(f.skills,null);
 const zero=publicCharacterFields({...p,hp:0,stats:{STR:0},skills:[]});
 assert.deepEqual(zero.vitals,[{key:'hp',label:'HP',value:0,max:15}]);assert.deepEqual(zero.stats,[{key:'STR',value:0}]);assert.deepEqual(zero.skills,[]);
 const player=projectPlayer('actor-1',testNPC.sheet);assert.equal(player.characterType,'player');assert.equal(player.stats.CON,89);assert.equal(player.skills[0].name,'秘密技能');assert.equal(Object.hasOwn(player,'custom'),false);
 const shared=cleanScene({kind:'npc',npc:player,ts:10});assert.equal(shared.npc.characterType,'player');assert.equal(shared.npc.stats.INT,78);
});

import {derivedStats,applyDerived} from './sheet-stats.mjs';
test('rolled DB is included exactly once in visible calculations',()=>{
 let values=[4,2];const r=rollFormula('1D6+DB',{DB:'1D4'},()=>values.shift());
 assert.equal(r.total,6);assert.equal(r.calculation,'4 + 2');assert.deepEqual(r.rolls.map(x=>x.value),[4,2]);
 values=[4,2];const negative=rollFormula('1D6+DB',{DB:'-1D4'},()=>values.shift());
 assert.equal(negative.total,2);assert.equal(negative.calculation,'4 - 2');
 assert.equal(rollFormula('1D6+DB',{DB:'-2'},()=>4).calculation,'4 - 2');
 assert.equal(rollFormula('2D6+DB*2',{DB:'1D4'},()=>3).calculation,'6 + 3 * 2');
});
test('nested private follow-ups never appear in public roll messages or snapshots',()=>{
 const main={id:'a',total:15,followup:{id:'b',private:true,formula:'1D6+DB',total:8,calculation:'4 + 4'}};
 assert.deepEqual(shareableLogs([main]),[{id:'a',total:15}]);
 assert.deepEqual(shareableLogs([{...main,followup:{...main.followup,private:false,actorId:'npc:1'}}]),[{id:'a',total:15,followup:{id:'b',formula:'1D6+DB',total:8,calculation:'4 + 4'}}]);
 assert.deepEqual(shareableLogs([{...main,private:true}]),[]);
});
test('derived stats follow rule edition and preserve depleted current values',()=>{
 const s={edition:'6',stats:{CON:11,SIZ:14,POW:13,LUCK:0},skills:[{name:'クトゥルフ神話',value:8}],hp:6,hpMax:10,mp:4,mpMax:10,san:42,sanMax:99};
 assert.deepEqual(derivedStats(s),{hpMax:13,mpMax:13,sanMax:91,initialSAN:65,luck:65});
 applyDerived(s);assert.equal(s.hp,6);assert.equal(s.mp,4);assert.equal(s.san,42);assert.equal(s.stats.LUCK,65);
 applyDerived(s,{initial:true});assert.deepEqual([s.hp,s.mp,s.san],[13,13,65]);
 const prev=derivedStats(s);s.edition='7';s.stats={CON:55,SIZ:70,POW:70,LUCK:30};applyDerived(s,{previous:prev});
 assert.deepEqual([s.hp,s.hpMax,s.mp,s.mpMax,s.san,s.sanMax,s.stats.LUCK],[12,12,14,14,70,91,30]);
});

import {initialSkillValue,skillBudget,activateSkillPoints,setSkillAllocation,recalcSkillPoints,effectiveSkillValue,publicSkills,cleanSkillModifier} from './skill-points.mjs';
test('separate occupation and interest budgets for both editions',()=>{
 const s={edition:'6',stats:{EDU:14,INT:15,DEX:12},skills:[],occupationStat:'EDU'};
 assert.deepEqual([skillBudget(s).occupation,skillBudget(s).interest],[280,150]);assert.equal(initialSkillValue(s,'回避'),24);assert.equal(initialSkillValue(s,'聞き耳'),25);
 s.edition='7';s.stats={EDU:70,INT:75,DEX:60};assert.deepEqual([skillBudget(s).occupation,skillBudget(s).interest],[280,150]);
 s.occupationStat='DEX';assert.equal(skillBudget(s).occupation,260);assert.equal(initialSkillValue(s,'回避'),30);assert.equal(initialSkillValue(s,'聞き耳'),20);assert.equal(initialSkillValue(s,'心理学'),10);
});
test('point mode converts existing skill values without resetting them and limits spending',()=>{
 const s={edition:'7',stats:{EDU:10,INT:10,DEX:40},skills:[{name:'目星',value:60},{name:'回避',value:30},{name:'独自技能',value:17}]};
 activateSkillPoints(s);assert.deepEqual(s.skills.map(x=>x.value),[60,30,17]);
 assert.deepEqual([s.skills[0].base,s.skills[0].occupation,s.skills[0].interest],[25,35,0]);
 assert.deepEqual([skillBudget(s).occupationLeft,skillBudget(s).interestLeft],[0,15]);
 assert.equal(setSkillAllocation(s,s.skills[0],'occupation',45),35);
 assert.equal(setSkillAllocation(s,s.skills[0],'interest',50),15);
 assert.equal(s.skills[0].value,75);assert.equal(skillBudget(s).interestLeft,0);
 s.stats.DEX=50;recalcSkillPoints(s);assert.equal(s.skills[1].base,25);assert.equal(s.skills[1].value,35);
});
test('skill temporary modifiers do not spend points and public NPC projections use effective value',()=>{
 const sheet={edition:'7',stats:{EDU:70,INT:50},skills:[{name:'目星',value:70,base:25,occupation:30,interest:15,modifier:-20}],skillPointMode:true};
 const budget=skillBudget(sheet);assert.equal(effectiveSkillValue(sheet.skills[0]),50);
 assert.deepEqual(publicSkills(sheet.skills),[{name:'目星',value:50}]);
 assert.equal(projectNPC({id:'npc-test',sheet,visibility:{skills:true}}).skills[0].value,50);
 sheet.skills[0].modifier=100;assert.equal(effectiveSkillValue(sheet.skills[0]),100);assert.deepEqual(skillBudget(sheet),budget);
 assert.equal(cleanSkillModifier(-200),-100);
});

import {portraitVitals,patchedSheet,writableStat,createKeeperKeys,signEdit,verifyEdit} from './player-stats.mjs';
test('portraits display zero and only publicly shared vitals',()=>{
 const npc=projectNPC(testNPC,true);
 assert.deepEqual(portraitVitals({...npc,hp:0}),[{key:'hp',label:'HP',value:0,max:15}]);
 assert.deepEqual(portraitVitals({san:33}),[]);
 assert.deepEqual(portraitVitals(),[]);
 assert.deepEqual(portraitVitals(testNPC.sheet).map(x=>x.label),['HP','SAN','MP']);
});
const plFixture={...testNPC.sheet,edition:'6',autoComplete:true,stats:{CON:12,SIZ:12,POW:12,LUCK:60},hp:8,hpMax:12,mp:12,mpMax:12};
test('keeper changes recalculate derived stats and retain spent points and private sheet data',()=>{
 const next=patchedSheet(plFixture,[{key:'CON',before:12,value:16},{key:'POW',before:12,value:13},{key:'san',before:40,value:0}]);
 assert.deepEqual([next.hp,next.hpMax,next.san,next.mp,next.stats.LUCK],[8,14,0,13,65]);
 assert.equal(next.portrait,plFixture.portrait);
 assert.deepEqual(next.skills,plFixture.skills);
 assert.equal(plFixture.stats.CON,12);
 assert.equal(plFixture.san,40);
 assert.equal(patchedSheet({...plFixture,autoComplete:false},[{key:'hpMax',before:12,value:17}]).hpMax,17);
});
test('reject stale, non-stat, duplicate, invalid and computed edits atomically',()=>{
 const hp={key:'hp',before:8,value:3};
 for(const invalid of [{key:'name',before:'駅員',value:10},{...hp,before:7},{...hp,value:13},{...hp,value:-1},{...hp,value:0.2},{key:'hpMax',before:12,value:17},{key:'LUCK',before:60,value:99}]){
  assert.throws(()=>patchedSheet(plFixture,[{key:'mp',before:12,value:2},invalid]));
  assert.equal(plFixture.mp,12);
 }
 assert.throws(()=>patchedSheet(plFixture,[hp,hp]));
 assert.equal(writableStat({...plFixture,edition:'7'},'LUCK'),true);
});
test('keeper edit signature binds the room creator, recipient, edit ID and changes',async()=>{
 const kp=await createKeeperKeys(),other=await createKeeperKeys();
 const edit={from:'keeper',to:'player',editId:'one',changes:[{key:'hp',before:8,value:0}]};
 edit.signature=await signEdit(JSON.parse(JSON.stringify(kp)),edit);
 assert.equal(await verifyEdit(kp.publicKey,edit),true);
 assert.equal(await verifyEdit(other.publicKey,edit),false);
 for(const change of [{from:'other'},{to:'other'},{editId:'two'},{changes:[]},{signature:''}]){
  assert.equal(await verifyEdit(kp.publicKey,{...edit,...change}),false);
 }
});

import {damageBonusToggle} from './dice.mjs';
test('DB button preserves weapon dice and flat modifiers across saves and toggles',()=>{
 for(const base of ['1D8+2','1D6','2D4-1','(1D6+1)*2','STR','DB技能']){
  const on=damageBonusToggle(base);
  assert.deepEqual(on,{active:false,next:base+'+DB'});
  assert.deepEqual(damageBonusToggle(on.next),{active:true,next:base});
 }
 assert.equal(damageBonusToggle('1D6 ＋ ｄｂ').next,'1D6');
 assert.equal(damageBonusToggle('db').next,'');
});
test('DB button leaves comparisons and complex manual DB expressions unchanged',()=>{
 for(const f of ['1D100<=近接戦闘','1D100＜＝80','1D6==4','1D6+DB/2','db+1D6','1D6-(DB)','', '1'.repeat(178)]){
  const state=damageBonusToggle(f);
  assert.equal(state.next,undefined);assert.ok(state.reason);
 }
 assert.equal(damageBonusToggle('1D6+DB/2').active,true);
});
test('same weapon formula uses current actor DB exactly once including zero and negative DB',()=>{
 const weapon=damageBonusToggle('1D8+2').next;
 for(const [ed,str,siz,total,count] of [['7',75,65,8,2],['7',50,65,5,1],['7',20,25,3,1],['6',6,7,2,2]]){
  const r=rollFormula(weapon,{DB:damageBonus(ed,str,siz)},()=>3);
  assert.equal(r.total,total);assert.equal(r.rolls.length,count);
 }
 assert.throws(()=>rollFormula(weapon,publicNPCVars(projectNPC(testNPC,false)),()=>1),/未登録/);
});

import {sanityBand,shockFormula,sanityCheck} from './checks.mjs';
import {signRules,verifyRules} from './player-stats.mjs';
import {blockedBy,cleanRules} from './table-rules.mjs';
test('shock checks use the character edition and CON',()=>{
 for(const [edition,CON] of [['6',12],['7',60]]){
  assert.equal(rollFormula(shockFormula(edition),{CON},()=>60).success,true);
  assert.equal(rollFormula(shockFormula(edition),{CON},()=>61).success,false);
 }
});
test('SANc selects one loss expression only, including zero, and leaves division alone',()=>{
 const p=sanityCheck('０／１ｄ６ SANc');
 assert.deepEqual(p,sanityCheck('SANチェック 0/1D6'));
 for(const [n,expected] of [[35,0],[36,4]]){
  const r=rollFormula(p.formula,{SAN:35},()=>n);
  assert.equal(rollFormula(r.success?p.success:p.failure,{},()=>4).total,expected)
 }
 assert.equal(sanityCheck('SANC 1D3/1D6+1').failure,'1D6+1');
 assert.equal(sanityCheck('SAN/2'),null);
 for(const bad of ['0/DB SANc','SANC 1/','SANC 0/1D0','SANC 0/1/2'])assert.throws(()=>sanityCheck(bad))
});
test('sanity band follows fixed baseline and respects NPC visibility',()=>{
 assert.deepEqual(sanityBand({san:54,sanStart:67}),{threshold:53,remaining:1,reached:false});
 assert.equal(sanityBand({san:53,sanStart:67}).reached,true);
 assert.equal(sanityBand({san:50,sanStart:50}).remaining,10);
 const npc={...testNPC,sheet:{...testNPC.sheet,sanStart:65}};
 assert.equal(projectNPC(npc).sanStart,undefined);
 assert.equal(sanityBand(projectNPC({...npc,visibility:{san:true}})).threshold,52);
});
test('gallery accepts bounded raster images and rejects invalid items and oversized groups',()=>{
 const item={url:'data:image/png;base64,AAAA',name:'地図'};
 const g={kind:'gallery',images:[item,item],ts:2};
 assert.deepEqual(cleanScene(g),g);
 for(const images of [[item],[item,{url:'https://example.org'}],[item,{url:'data:image/svg+xml;base64,AAAA'}],Array(7).fill(item),Array(3).fill({...item,url:item.url+'A'.repeat(160000)})]){
  assert.equal(cleanScene({...g,images}),null);
 }
});
test('KP rules authenticate both shared presets and roll restrictions',async()=>{
 const keys=await createKeeperKeys(),other=await createKeeperKeys();
 const rules={rev:1,blocked:['a'],all:false,presets:[{id:'x',name:'行動',formula:'1D100<=目星',success:'1D6',failure:'0'}]};
 const packet={from:'keeper',rules};
 packet.signature=await signRules(keys,packet);
 assert.equal(await verifyRules(keys.publicKey,packet),true);
 assert.equal(await verifyRules(other.publicKey,packet),false);
 assert.equal(await verifyRules(keys.publicKey,{...packet,rules:{...rules,blocked:[]}}),false);
 assert.equal(await verifyRules(keys.publicKey,{...packet,rules:{...rules,presets:[]}}),false);
 assert.deepEqual(cleanRules(rules),rules);
 assert.equal(blockedBy(rules,'a'),true);assert.equal(blockedBy(rules,'b'),false);
 assert.equal(blockedBy({...rules,all:true},'b'),true);
 assert.equal(cleanRules({...rules,presets:[null]}),null);
 assert.equal(cleanRules({...rules,blocked:[{}]}),null);
});
