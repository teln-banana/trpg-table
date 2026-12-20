import {test} from 'node:test';
import assert from 'node:assert/strict';
import {invitation,invitationURL,maySend,observerName} from './watch.mjs';
import {cleanBoard,cleanLibrary,withMaterial,materialLabel,MAX_SHOWN} from './materials.mjs';
import {projectNPC} from './npc.mjs';

const paper={id:'p1',kind:'document',title:'手紙',template:'paper',body:'明日',ts:1};
const notice={...paper,id:'p2',template:'led',motion:'left',speed:'fast'};
const plan={id:'map',kind:'drawing',title:'略図',ts:3,drawing:{bg:'#cccccc',shapes:[
 {type:'line',points:[[10,20],[50,60]],color:'#222222',width:4}]}};

test('spectator link never auto-enters as a player and supports manual joining',()=>{
 const secret='d'.repeat(32),kp='test-key',url='https://example.org/table/?v=2#room=old';
 const watch=invitationURL(url,secret,kp,true);
 assert.equal(new URLSearchParams(new URL(watch).hash.slice(1)).has('room'),false);
 assert.deepEqual(invitation(watch),{secret,kp,watch:true});
 assert.deepEqual(invitation(secret,true),{secret,kp:'',watch:true});
 const player=invitationURL(watch,secret,kp,false);
 assert.deepEqual(invitation(player),{secret,kp,watch:false});
 assert.deepEqual(invitation(player,true),invitation(watch));
 assert.equal(invitation('#watch='+secret+'&room=other').secret,secret)
});
test('spectators can chat, react and fetch data but never publish character or table state',()=>{
 for(const type of ['request','pulse','leave','link-down','presence-check','chat','chat-react','materials-request','portrait-request','npc-portrait-request'])
  assert.ok(maySend('spectator',type),type);
 for(const type of ['sheet','portrait','roll','table-clear','scene','snapshot','chat-history','materials','stat-edit','stat-reply','table-rules','npc-list','npc-portrait','unknown']){
  assert.equal(maySend('spectator',type),false,type);
  assert.ok(maySend('keeper',type))
 }
 assert.equal(observerName(' あお ','abcd-efgh'),'観戦 · あお');
 assert.equal(observerName('','abcd-efgh'),'観戦 · abcd')
});
test('public materials are independent from saved drafts and preserve display order',()=>{
 const draft={...paper,id:'hidden',body:'非公開メモ'};
 const saved=cleanLibrary([paper,notice,plan,draft]);
 assert.deepEqual(saved,[paper,notice,plan,draft]);
 const first=withMaterial([paper],plan);
 const changed=withMaterial(first,{...paper,body:'今日'});
 const board=cleanBoard({items:changed,rev:3,drafts:saved});
 assert.equal(board.items[0].body,'今日');
 assert.equal(board.items[1].drawing.shapes.length,1);
 assert.equal(JSON.stringify(board).includes('非公開メモ'),false);
 assert.deepEqual(withMaterial(changed,paper,false),[plan]);
 assert.deepEqual(saved,[paper,notice,plan,draft]);
 assert.deepEqual(cleanBoard({items:[],rev:4}),{items:[],rev:4});
 assert.equal(materialLabel(plan),'略図')
});
test('mixed cards only contain the public projection of a character',()=>{
 const npc=projectNPC({id:'npc1',visibility:{hp:true},sheet:{name:'車掌',edition:'6',hp:8,hpMax:9,san:61,stats:{STR:13}}});
 const card={kind:'npc',npc,id:'card-npc1',ts:8,privateNotes:'secret'};
 const board=cleanBoard({items:[notice,card,plan],rev:10});
 assert.equal(board.items[1].npc.hp,8);
 assert.ok(!('san' in board.items[1].npc));
 assert.equal(JSON.stringify(board).includes('secret'),false);
 assert.deepEqual(cleanLibrary([card,notice,notice]),[notice])
});
test('invalid or oversized material sets are rejected as a whole',()=>{
 for(const items of [[paper,paper],[null],[{...paper,body:''}],[{...plan,drawing:{shapes:[{}]}}],
  [{...paper,id:'card-reserved'}],[{...paper,kind:'image'}],
  Array.from({length:MAX_SHOWN+1},(_,i)=>({...paper,id:String(i)})),
  Array.from({length:4},(_,i)=>({kind:'npc',ts:1,id:'card-'+i,npc:{id:String(i),portrait:'data:image/png;base64,'+'A'.repeat(160000)}}))]){
  assert.equal(cleanBoard({items,rev:1}),null)
 }
});
