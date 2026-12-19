import {test} from 'node:test';
import assert from 'node:assert/strict';
import {MAX_VARIANTS,cleanPortraitSet,editPortraitSet,sheetForSharing} from './portraits.mjs';
import {projectNPC,projectPlayer,defaultVisibility} from './npc.mjs?v=character2';
const normal='data:image/png;base64,AAAA',happy='data:image/png;base64,BBBB',other='data:image/png;base64,CCCC';
const legacy={portrait:normal,portraitRev:10};
test('legacy single portrait migrates to a named active variant and preserves data',()=>{
 const p=cleanPortraitSet(legacy);assert.deepEqual(p,{portraitVariants:[{id:'original',name:'通常',data:normal}],portraitSelected:'original',portrait:normal});
 assert.deepEqual(cleanPortraitSet(p),p);
});
test('add, rename, replace, select and remove variants with monotonic revision and fallback',()=>{
 let s=editPortraitSet(legacy,{type:'add',id:'happy',data:happy},11);
 assert.equal(s.portraitSelected,'happy');assert.equal(s.portrait, happy);assert.equal(s.portraitVariants.length,2);assert.equal(s.portraitRev,11);
 s=editPortraitSet(s,{type:'rename',name:'笑顔'},12);assert.equal(s.portraitVariants[1].name,'笑顔');assert.equal(s.portraitRev,11);
 s=editPortraitSet(s,{type:'select',id:'original'},12);assert.equal(s.portrait,normal);assert.equal(s.portraitRev,12);
 s=editPortraitSet(s,{type:'replace',data:other},12);assert.equal(s.portrait,other);assert.equal(s.portraitRev,13);assert.equal(s.portraitVariants[1].data,happy);
 s=editPortraitSet(s,{type:'remove'},13);assert.equal(s.portraitSelected,'happy');assert.equal(s.portrait,happy);assert.equal(s.portraitRev,14);
 s=editPortraitSet(s,{type:'remove'},14);assert.equal(s.portrait,'');assert.equal(s.portraitVariants.length,0);assert.equal(s.portraitRev,15);
});
test('invalid images and excessive variants cannot be accepted',()=>{
 assert.throws(()=>editPortraitSet({}, {type:'add',id:'a',data:'data:image/svg+xml;base64,AAAA'}));
 const full={portraitVariants:Array.from({length:MAX_VARIANTS},(_,i)=>({id:'p'+i,name:'p'+i,data:normal})),portraitSelected:'p0'};
 assert.throws(()=>editPortraitSet(full,{type:'add',id:'extra',data:happy}));
 const p=cleanPortraitSet({portraitVariants:[{id:'a',name:'x',data:normal},{id:'a',data:happy},{id:'b',data:'javascript:x'}],portraitSelected:'missing'});
 assert.equal(p.portraitSelected,'a');assert.equal(p.portraitVariants.length,1);
});
test('network sheet, player handout and NPC projection do not leak unused variants or names',()=>{
 const s={...editPortraitSet(legacy,{type:'add',id:'happy',name:'secret name',data:happy},11),name:'NPC',edition:'7',stats:{STR:50,SIZ:60},hp:5,hpMax:10,skills:[]};
 const packet=JSON.stringify(sheetForSharing(s));assert.ok(!packet.includes(normal));assert.ok(!packet.includes(happy));assert.ok(!packet.includes('secret name'));assert.ok(!packet.includes('portraitVariants'));
 const npc={id:'npc1',sheet:s,visibility:{portrait:true}};
 const publicNPC=projectNPC(npc,true),publicPlayer=projectPlayer('player1',s);
 for(const projected of [publicNPC,publicPlayer]){assert.equal(projected.portrait,happy);assert.ok(!JSON.stringify(projected).includes(normal));assert.ok(!JSON.stringify(projected).includes('secret name'))}
 assert.equal(projectNPC({...npc,visibility:{}},true).portrait,undefined);
});
