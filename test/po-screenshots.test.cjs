'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {createApp}=require('../server.js'),{parseText}=require('../screenshot-parser.cjs');
test('PO screenshot list keeps repeated pairs as separate trades',()=>{
 const rows=parseText('EUR/USD OTC $100 $192 +$92\nEUR/USD OTC $200 $0 -$200\nEUR/USD OTC $50 $50 +$0');
 assert.deepEqual(rows.map(r=>[r.pair,r.stake,r.total]),[['EUR/USD OTC',10000,19200],['EUR/USD OTC',20000,0],['EUR/USD OTC',5000,5000]]);
 const table=parseText('Сделка Экспирация Актив Время открытия Время закрытия Цена Размер сделки Прибыль\nabc S3 AUD/NZD 2026-11-04 2026-11-04 1.06599 1.06621 100 ₽ 192 ₽ (92%)\nOTC 23:27:00.489 23:27:03.000\ndef M1 EUR/USD 2026-11-04 2026-11-04 1.06599 1.06621 $200 $0\nOTC 23:30:00.000 23:31:00.000');
 assert.deepEqual(table.map(r=>[r.pair,r.stake,r.total,r.expiration]),[['AUD/NZD OTC',10000,19200,'S3'],['EUR/USD OTC',20000,0,'M1']]);
 const many=parseText(Array.from({length:35},()=> 'EUR/USD OTC $100 $192 +$92').join('\n'));assert.equal(many.length,35);
});
test('PO list persists without saving trades; plus selects exactly one row, allows repeats and survives OCR disposal',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pnl-po-list-'));let app,token;
 async function open(){app=createApp({port:34192,dataDir:dir});await new Promise(r=>app.server.listen(34192,'127.0.0.1',r));token=(await(await fetch(app.origin+'/api/session')).json()).token;}
 const get=route=>fetch(app.origin+route).then(r=>r.json());
 const post=(route,data,type='application/json',key=token)=>fetch(app.origin+route,{method:'POST',headers:{'Content-Type':type,'X-Pnl-Token':key},body:type==='application/json'?JSON.stringify(data):data});
 async function close(){await new Promise(resolve=>{app.server.once('close',resolve);app.close();app.server.closeAllConnections();});}
 try{
  await open();assert.equal((await get('/api/po-screenshots')).batch,null);
  const image=Buffer.from(require('./screenshot-fixtures.json').list,'base64'),job=await(await post('/screenshot/recognize',image,'image/png')).json();let ocr;
  for(let n=0;n<200;n++){ocr=await get('/screenshot/'+job.id);if(ocr.state!=='running')break;await new Promise(r=>setTimeout(r,100));}assert.equal(ocr.state,'done');
  assert.equal((await post('/po-screenshots',{jobId:job.id,filename:'history.png',account:'demo'},'application/json','wrong')).status,403);
  let batch=(await(await post('/po-screenshots',{jobId:job.id,filename:'history.png',account:'demo'})).json()).batch;
  assert.equal(batch.rows.length,2);assert.equal(batch.rows[1].total,0);assert.equal((await get('/api/state')).trades.length,0);
  const batchId=batch.id,win=batch.rows[0].id,loss=batch.rows[1].id;
  // Restart removes the OCR job while retaining the user's list.
  await new Promise(r=>setTimeout(r,150));await close();await open();
  batch=(await get('/api/po-screenshots')).batch;assert.equal(batch.id,batchId);
  const payload={batchId,rowId:loss,account:'demo'};
  assert.equal((await post('/po-screenshots/card',payload,'application/json','wrong')).status,403);
  assert.equal((await post('/po-screenshots/card',{...payload,rowId:win+'x'})).status,400);
  assert.equal((await post('/po-screenshots/card',{...payload,fields:{...batch.rows[1],stake:0}})).status,400);
  const response=await post('/po-screenshots/card',payload);assert.equal(response.status,201);const first=(await response.json()).trade;
  assert.equal(first.pair,'GBP/JPY OTC');assert.equal(first.total,0);assert.equal(first.stake,10000);assert.equal(first.source,'SCREENSHOT');assert.equal(first.account,'demo');
  const second=(await(await post('/po-screenshots/card',payload)).json()).trade;assert.notEqual(first.id,second.id);
  const corrected=(await(await post('/po-screenshots/card',{...payload,rowId:win,fields:{pair:'EUR/USD OTC',stake:20000,total:40000,currency:'USD',expiration:'M1'}})).json()).trade;
  assert.equal(corrected.total,40000);assert.equal(corrected.expiration,'M1');
  const persisted=(await get('/api/po-screenshots')).batch;assert.equal(persisted.rows.find(r=>r.id===win).total,40000);assert.equal(persisted.rows.find(r=>r.id===loss).total,0);
  const history=(await get('/api/state')).trades;assert.equal(history.length,3);assert.equal(history.find(t=>t.id===first.id).total,0);
 }finally{if(app?.server.listening)await close();fs.rmSync(dir,{recursive:true,force:true});}
});
