import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bookPages,bookRange} from './book.mjs';
import {cleanBoard,cleanLibrary,materialType} from './materials.mjs';
import {cleanScene} from './handouts.mjs';

test('book text, including manual breaks, survives storage and room sync',()=>{
 const book={id:'journal',kind:'document',template:'book',title:'記録',body:'一日目\n---\n二日目',ts:1};
 assert.equal(materialType(book),'本');
 assert.deepEqual(cleanLibrary([book]),[book]);
 assert.deepEqual(cleanBoard({rev:1,items:[book]}).items,[book]);
 assert.equal(cleanScene({...book,body:'a'.repeat(2501)}),null);
});
test('page breaks use a line of their own and can cross platforms',()=>{
 assert.deepEqual(bookPages('A---B\r\n ---　\r\nC\nD'),['A---B','C\nD']);
 assert.deepEqual(bookPages('夜\n---\n---\n朝\n---\n'),['夜','朝']);
 assert.deepEqual(bookPages('<em>日記</em>'),['<em>日記</em>']);
});
test('automatic pagination keeps text and graphemes intact',()=>{
 const body='記録。'.repeat(24)+'あ'.repeat(95)+'📕'+'結末'.repeat(81);
 const pages=bookPages(body);
 assert.equal(pages.join(''),body);
 assert.equal(pages[0].at(-1),'。');
 assert.ok(pages.every(p=>p.isWellFormed()));
 assert.equal(bookPages('日記\n'.repeat(10)).length,2);
});
test('page ranges include the last odd page and adapt to the reading width',()=>{
 assert.deepEqual(bookRange(3,1,1),{first:1,end:2});
 assert.deepEqual(bookRange(3,1,2),{first:0,end:2});
 assert.deepEqual(bookRange(3,3,2),{first:2,end:3});
 assert.deepEqual(bookRange(1,0,2),{first:0,end:1});
});
