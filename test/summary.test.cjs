'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {validateTrade}=require('../trade'),stats=require('../stats'),{createApp}=require('../server');
const input={id:'SUMMARY-00000000-0000-4000-8000-000000000001',source:'SUMMARY',status:'closed',closedAt:'2026-12-07T12:00:00.000Z',account:'real',currency:'USD',stake:100000,total:192000,profit:92000,titleMode:'pairs',pairs:['EUR/USD OTC','aud/nzd']};
test('aggregate titles preserve every pair or Unicode phrase and reject invalid amounts and oversized input',()=>{
 const clean=validateTrade(input);assert.deepEqual(clean.pairs,['EUR/USD OTC','AUD/NZD']);assert.equal(clean.pair,'EUR/USD OTC · AUD/NZD');
 assert.equal(validateTrade({...input,titleMode:'text',headline:'Мой результат 🚀',pairs:['ignored']}).pair,'Мой результат 🚀');
 for(const change of [{pairs:[]},{pairs:Array(13).fill('EUR/USD')},{pairs:['X'.repeat(25)]},{titleMode:'text',headline:' '},{titleMode:'text',headline:'Я'.repeat(121)},{titleMode:'text',headline:'a\u0000b'},{stake:-1},{total:-1},{total:1},{profit:Number.MAX_SAFE_INTEGER+1},{currency:'EUR'}])assert.throws(()=>validateTrade({...input,...change}));
 assert.equal(validateTrade({...input,stake:0,total:0,profit:0}).total,0);
 const ordinary={...clean,source:'MANUAL',id:'MANUAL-00000000-0000-4000-8000-000000000001',pair:'EUR/USD'};
 assert.equal(stats.summarize([ordinary,clean]).count,1);assert.equal(stats.summarize([ordinary,clean]).stake,ordinary.stake);assert.equal(stats.summarize([clean]).count,0);
 assert.equal(stats.select([ordinary,clean],{day:'2026-12-07',period:'month',account:'real',currency:'USD',source:'manual'}).length,1);
 assert.throws(()=>validateTrade({...ordinary,pair:'Моя фраза'}));
});
test('aggregate endpoint validates, persists, reopens and replays without accepting broker records',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pnl-summary-'));let app,token;
 async function open(){app=createApp({port:34194,dataDir:dir});await new Promise(r=>app.server.listen(34194,'127.0.0.1',r));token=(await(await fetch(app.origin+'/api/session',{headers:{Connection:'close'}})).json()).token;}
 const post=(route,data,key=token)=>fetch(app.origin+route,{method:'POST',headers:{Connection:'close','Content-Type':'application/json','X-Pnl-Token':key},body:JSON.stringify(data)});
 async function close(){await new Promise(r=>{app.server.once('close',r);app.close();app.server.closeAllConnections();});}
 try{
  await open();assert.equal((await post('/summary-card',input,'wrong')).status,403);
  assert.equal((await post('/summary-card',{...input,source:'POCKET'})).status,400);
  assert.equal((await post('/manual-trade',input)).status,400);
  assert.equal((await post('/summary-card',{...input,total:-1})).status,400);
  const saved=await post('/summary-card',input);assert.equal(saved.status,201);const trade=(await saved.json()).trade;
  assert.deepEqual(trade,validateTrade(input));assert.equal((await(await post('/summary-card',input)).json()).duplicate,true);
  assert.equal((await post('/summary-card',{...input,pairs:['GBP/USD']})).status,409);
  await close();await open();const state=await(await fetch(app.origin+'/api/state',{headers:{Connection:'close'}})).json();assert.deepEqual(state.trades,[trade]);
  assert.equal((await post('/show',{id:trade.id})).status,200);
 }finally{if(app)await close();fs.rmSync(dir,{recursive:true,force:true});}
});
