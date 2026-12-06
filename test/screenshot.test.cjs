'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm');
const {parseText,cents}=require('../screenshot-parser.cjs'),{createScreenshotOcr}=require('../screenshot-ocr.cjs'),{createApp}=require('../server.js'),{validateTrade}=require('../trade.js'),stats=require('../stats.js');
const fixtures=require('./screenshot-fixtures.json');
test('screenshot parser separates gross payout from signed profit, currencies, missing and conflicting fields',()=>{
 const d=parseText('NZD/JPY OTC +92% 18:17\n$200 $384 +$184')[0];
 assert.deepEqual([d.pair,d.stake,d.total,d.net,d.currency,d.account,d.expiration],['NZD/JPY OTC',20000,38400,18400,'USD',null,null]);
 for(const [raw,value] of [['1,234.56',123456],['1 234,56',123456],['1.234,56',123456],['0',0],['1,234',123400],['1.2.3',null]])assert.equal(cents(raw),value);
 const loss=parseText('GBP/JPY OTC\n$200 $0 -$200')[0];assert.equal(loss.total,0);assert.equal(loss.net,-20000);
 const refund=parseText('EUR/USD\n$100 $100 $0')[0];assert.equal(refund.total,null); // Three unsigned values need review, not a guess.
 const missing=parseText('EUR/USD OTC 92% 18:17\n+$184')[0];assert.equal(missing.stake,null);assert.equal(missing.total,null);
 assert.equal(parseText('EUR/USD OTC\n$100 192 руб.')[0].currency,null);
 assert.equal(parseText('EUR/USD OTC\n$100 192 руб.')[0].total,null);
 assert.equal(parseText('AUD/NZD OTC\nСумма сделки: 100 руб.\nВыплата: 192 руб.\nЭкспирация: 3 сек.\nDEMO')[0].expiration,'S3');
 const reordered=parseText('EUR/USD OTC\nPayout: $384\nInvestment: $200')[0];assert.equal(reordered.stake,20000);assert.equal(reordered.total,38400);
 const conflict=parseText('EUR/USD OTC\n$200 $384 +$190')[0];assert(conflict.warnings.some(w=>w.includes('не сходятся')));
 assert.equal(parseText('EUR/USD OTC\nREAL DEMO\n$100 $192')[0].account,null);
 const list=parseText('EUR/USD OTC\n$200 $384 +$184\nGBP/JPY OTC\n$100 $0 -$100');assert.equal(list.length,2);assert.equal(list[1].total,0);
 assert.equal(parseText('<script>alert(1)</script>')[0].pair,'');
});
async function finished(ocr,id){for(let n=0;n<200;n++){const result=ocr.get(id);if(result.state!=='running'){assert.equal(result.state,'done',result.error);return result;}await new Promise(r=>setTimeout(r,100));}throw Error('OCR timeout');}
test('offline OCR reads synthetic dark compact, light vertical Russian, and multi-trade images',async()=>{
 const ocr=createScreenshotOcr();
 try{
  for(const kind of ['compact','vertical','list']){
   const j=ocr.start(Buffer.from(fixtures[kind],'base64')),result=await finished(ocr,j.id),d=result.drafts;
   if(kind==='compact')assert.deepEqual([d[0].pair,d[0].stake,d[0].total,d[0].net],['NZD/JPY OTC',20000,38400,18400]);
   if(kind==='vertical')assert.deepEqual([d[0].pair,d[0].stake,d[0].total,d[0].currency,d[0].account,d[0].expiration],['AUD/NZD OTC',10000,19200,'RUB','demo','S3']);
   if(kind==='list'){assert.equal(d.length,2);assert.equal(d[1].pair,'GBP/JPY OTC');assert.equal(d[1].stake,10000);assert.equal(d[1].total,0);}
   await new Promise(r=>setTimeout(r,100));
  }
 }finally{ocr.dispose();}
});
test('screenshot HTTP flow has local authentication, no implicit import, explicit account, repeat generation and separate history',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pnl-screenshot-test-')),app=createApp({port:34189,dataDir:dir});await new Promise(r=>app.server.listen(34189,'127.0.0.1',r));
 try{
  const {token}=await(await fetch(app.origin+'/api/session')).json();
  const post=(route,data,type='application/json',auth=token)=>fetch(app.origin+route,{method:'POST',headers:{'X-Pnl-Token':auth,'Content-Type':type},body:type==='application/json'?JSON.stringify(data):data});
  const image=Buffer.from(fixtures.compact,'base64');
  assert.equal((await post('/screenshot/recognize',image,'image/png','wrong')).status,403);
  assert.equal((await post('/screenshot/recognize',Buffer.from('bad'),'image/png')).status,400);
  const huge=Buffer.from(image);huge.writeUInt32BE(20000,16);assert.equal((await post('/screenshot/recognize',huge,'image/png')).status,400);
  const j=await(await post('/screenshot/recognize',image,'image/png')).json();
  let r;for(let n=0;n<200;n++){r=await(await fetch(app.origin+'/screenshot/'+j.id)).json();if(r.state!=='running')break;await new Promise(resolve=>setTimeout(resolve,100));}assert.equal(r.state,'done',r.error);
  assert.equal((await(await fetch(app.origin+'/api/state')).json()).trades.length,0);
  const data={jobId:j.id,index:0,pair:'NZD/JPY OTC',stake:20000,total:38400,currency:'USD'};
  assert.equal((await post('/screenshot-trade',data)).status,400);
  const saved=await post('/screenshot-trade',{...data,account:'demo'});assert.equal(saved.status,201);const {trade}=await saved.json();
  assert.equal(trade.source,'SCREENSHOT');assert.equal(trade.profit,18400);assert.equal(trade.expiration,undefined);validateTrade(trade);
  const again=await post('/screenshot-trade',{...data,account:'demo'});assert.equal(again.status,201);const another=(await again.json()).trade;assert.notEqual(another.id,trade.id);assert.equal(another.total,38400);
  const changed=await post('/screenshot-trade',{...data,account:'demo',total:99900});assert.equal(changed.status,201);assert.equal((await changed.json()).trade.total,99900);
  const legacy={...trade,id:'SHOT-'+'a'.repeat(64)+'-0'};assert.equal(validateTrade(legacy).id,legacy.id);
  assert.equal((await post('/screenshot-trade',{...data,account:'demo',stake:0})).status,400);
  assert.equal((await post('/manual-trade',trade)).status,400);
  assert.equal((await post('/screenshot-trade',{...data,account:'demo',index:99})).status,400);
  assert.equal((await post('/show',{id:trade.id})).status,200);
  const options={day:stats.localDay(new Date(trade.closedAt)),period:'day',account:'demo',currency:'USD'};
  assert.equal(stats.select([trade],{...options,source:'screenshot'}).length,1);assert.equal(stats.select([trade],{...options,source:'manual'}).length,0);assert.equal(stats.select([trade],{...options,source:'history'}).length,0);
  const labels=[],ctx=new Proxy({measureText:s=>({width:s.length*5}),createRadialGradient:()=>({addColorStop(){}}),createLinearGradient:()=>({addColorStop(){}}),fillText:s=>labels.push(s)},{get:(o,k)=>k in o?o[k]:()=>{}}),canvas={getContext:()=>ctx,classList:{toggle(){}}};
  const sandbox={TradeData:{validateTrade}};sandbox.window=sandbox;vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../card.js'),'utf8'),sandbox);
  for(const format of ['wide','story']){labels.length=0;sandbox.PnlCard.render(canvas,trade,{format});assert(labels.includes('$384.00'));assert(labels.includes('$200.00'));assert(!labels.some(s=>/TEST|DEMO|СКРИНШОТ|ВРУЧНУЮ|ОТКРЫТИЕ|ЗАКРЫТИЕ|ЦЕНА/.test(s)));}
  const reopened=createApp({port:34190,dataDir:dir});reopened.close();assert.equal(JSON.parse(fs.readFileSync(path.join(dir,'state.json'))).trades[0].source,'SCREENSHOT');
  await new Promise(r=>setTimeout(r,100));const cancelled=await(await post('/screenshot/recognize',image,'image/png')).json();assert.equal((await(await post('/screenshot/'+cancelled.id+'/cancel',{})).json()).state,'cancelled');
 }finally{app.close();app.server.closeAllConnections();fs.rmSync(dir,{recursive:true,force:true});}
});
