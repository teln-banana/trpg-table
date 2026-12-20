import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseSheet} from './iachara.mjs';
import {playerRole,cleanRules,blockedBy} from './table-rules.mjs';
import {createKeeperKeys,signRules,verifyRules} from './player-stats.mjs';
import {activateSkillPoints} from './skill-points.mjs';

const stats={STR:9,DEX:12,CON:11,POW:13,APP:18,SIZ:13,INT:15,EDU:16};
const rules={rev:100,all:false,blocked:['tab1'],locks:['user1'],presets:[]};
test('forced observation follows room identity, independently of tab roll limits',()=>{
 assert.equal(playerRole({...rules,rev:0},'user2'),'spectator');
 assert.equal(playerRole(cleanRules(rules),'user1'),'spectator');
 assert.equal(playerRole(cleanRules(rules),'user2'),'player');
 const released=cleanRules({...rules,rev:101,locks:[]});
 assert.equal(playerRole(released,'user1'),'player');
 assert(blockedBy(released,'tab1'));
 assert.equal(cleanRules({...rules,locks:['']}),null);
 assert.equal(cleanRules({...rules,locks:Array(257).fill('x')}),null);
 assert.equal(cleanRules({...rules,locks:'user1'}),null)
});
test('keeper signature covers observer list',async()=>{
 const keys=await createKeeperKeys(),m={from:'kp',rules};
 m.signature=await signRules(keys,m);
 assert(await verifyRules(keys.publicKey,m));
 assert(!await verifyRules(keys.publicKey,{...m,rules:{...rules,locks:[]}}))
});
const text=`いあきゃらテキスト 6版 v2.0.1
【基本情報】
名前: 山田 太郎 (やまだ たろう)
タグ: テスト
【アイコン】
【能力値】
  現在値   能力値   増加分   一時的
${Object.entries(stats).map(([k,v])=>k+'       '+v+'       9       0       0').join('\n')}
HP      15      12    3   0
MP      13      13    0   0
正気度      65      65    0   0
幸運        60      65   -5   0
正気度 47 / 91
DB 0
【技能値】
職業ポイント: 200 / 320
興味ポイント: 150 / 150
『戦闘技能』
技能名    合計   初期値    職業P    興味P    成長分    その他
こぶし（パンチ）     70     50    20    0    0    0
『探索技能』
目星      76     25   20   26   5    0
聞き耳     35     25    0   10   0   0
『知識技能』
クトゥルフ神話 8 0 0 0 8 0
【武器】
刀 34 4 3 0 0 0
【メモ】
秘密 10 20 0 0 0 0`;
test('TXT uses effective values, current SAN, skill totals, no private notes',()=>{
 const {sheet:s}=parseSheet('\ufeff'+text.replaceAll('\n','\r\n'));
 assert.equal(s.name,'山田 太郎');assert.equal(s.edition,'6');
 assert.deepEqual(s.stats,{...stats,LUCK:60});
 assert.deepEqual([s.hp,s.hpMax,s.mp,s.mpMax,s.san,s.sanStart,s.sanMax],[15,15,13,13,47,47,91]);
 assert.deepEqual(s.skills.map(x=>x.name),['こぶし','目星','聞き耳','クトゥルフ神話']);
 activateSkillPoints(s);
 assert.deepEqual(s.skills.map(x=>x.value),[70,76,35,8]);assert.equal(s.skills[1].interest,26);
 assert.ok(!JSON.stringify(s).includes('秘密'))
});
test('7th ed. TXT respects header, zero, and combat names',()=>{
 const {sheet:s}=parseSheet(text.replace('6版','7版').replace('47 / 91','0 / 91').replace('こぶし（パンチ）','近接戦闘(格闘)'));
 assert.equal(s.edition,'7');assert.equal(s.san,0);assert.equal(s.skills[0].name,'近接戦闘')
});
test('piece reads only numbers and skill rolls, never imports remote content',()=>{
 const data={name:'旅人',params:Object.entries(stats).map(([label,v])=>({label,value:String(v*5)})).concat({label:'BLD',value:'0'}),
 status:[{label:'SAN',value:40,max:40},{label:'HP',value:2,max:11},{label:'幸運',value:72,max:75}],
 commands:'CC<={SAN} 【正気度ロール】\nCC<=72 【目星】\nCC<=60 【DEX】\nCC<=60 【アイデア】\nCC<=3 【クトゥルフ神話】\nCC<=72 【目星】\n1d6 【ダメージ判定】',iconUrl:'https://example.org/private'};
 const {sheet:s}=parseSheet(JSON.stringify({kind:'character',data}));
 assert.equal(s.edition,'7');assert.deepEqual([s.hp,s.hpMax,s.mp,s.san,s.sanMax,s.stats.LUCK],[2,11,13,40,96,72]);
 assert.deepEqual(s.skills,[{name:'目星',value:72},{name:'クトゥルフ神話',value:3}]);
 assert(!JSON.stringify(s).includes('private'));
 const {sheet:legacy}=parseSheet(JSON.stringify({kind:'character',data:{name:'六版',params:Object.entries(stats).map(([label,value])=>({label,value})),commands:'CCB<=70 【幸運】\n1d100<=34 【キック】'}}));
 assert.equal(legacy.edition,'6');assert.equal(legacy.stats.LUCK,70);assert.equal(legacy.skills[0].value,34)
});
test('native sheets round-trip, unrelated files cannot overwrite a character',()=>{
 const sheet=parseSheet(text).sheet;
 assert.deepEqual(parseSheet(JSON.stringify(sheet)).sheet,sheet);
 for(const bad of ['{}','[]','abc','{"kind":"character"}','【基本情報】\n名前: Test','{',''])assert.throws(()=>parseSheet(bad))
})
