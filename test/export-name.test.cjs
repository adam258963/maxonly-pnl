'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const names=require('../export-name.js');

test('exports are distinct even at the same clock time and sort by local date',()=>{
 const time=new Date(2026,1,7,9,3,5);
 for(const ext of ['png','mp4']){
  const name=names.create(ext,time,'acf01234');
  assert.equal(name,'MaxOnly-2026-02-07_09-03-05_acf01234.'+ext);
  assert.notEqual(name,names.create(ext,time,'abcd1234'));
  assert.notEqual(names.create(ext,time),names.create(ext,time));
  assert.equal(names.available(name,()=>false),name);
  const existing=new Set([name,name.slice(0,-4)+' (2).'+ext]);
  assert.equal(names.available(name,n=>existing.has(n)),name.slice(0,-4)+' (3).'+ext);
 }
});

test('the Windows suggestion also replaces legacy generic names',()=>{
 const generated=names.available('MaxOnly-1200x630.mp4',()=>false);
 assert.match(generated,/^MaxOnly-[0-9-]+_[0-9-]+_[a-f0-9]{8}\.mp4$/);
 assert.equal(names.available('other.txt',()=>false),'other.txt');
});
