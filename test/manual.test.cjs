const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {validateTrade}=require('../trade'),stats=require('../stats'),{createApp}=require('../server');
const trade={source:'MANUAL',id:'MANUAL-00000000-0000-4000-8000-000000000001',account:'real',status:'closed',pair:'EUR/USD OTC',currency:'USD',stake:10000,total:19200,profit:9200,closedAt:'2025-01-10T12:00:00.000Z'};
test('manual cards keep provenance and TEST/DEMO badges with no detailed fields in both sizes',()=>{
 const labels=[],ctx=new Proxy({measureText:s=>({width:s.length*5}),createRadialGradient:()=>({addColorStop(){}}),createLinearGradient:()=>({addColorStop(){}}),fillText:s=>labels.push(s)},{get:(o,k)=>k in o?o[k]:()=>{}}),canvas={getContext:()=>ctx,classList:{toggle(){}}};
 const sandbox={TradeData:{validateTrade}};sandbox.window=sandbox;vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../card.js'),'utf8'),sandbox);
 for(const account of ['real','test','demo'])for(const format of ['wide','story']){
  labels.length=0;sandbox.PnlCard.render(canvas,{...trade,account,expiration:'S3'},{format});
  assert(labels.includes('$192.00'));assert(labels.includes('3 сек.'));assert(labels.includes('СУММА СДЕЛКИ'));assert(labels.includes('ВКЛЮЧАЯ СУММУ СДЕЛКИ'));assert(!labels.some(s=>s.includes('СТАВК')));assert(labels.some(s=>s.includes('ВВЕДЕНО ВРУЧНУЮ')));
  assert(!labels.some(s=>/ОТКРЫТИЕ|ЗАКРЫТИЕ|ЦЕНА|РЕАЛЬНЫЙ СЧЁТ/.test(s)));
  if(account!=='real')assert(labels.includes(account.toUpperCase()));
 }
 const options={day:'2025-01-10',period:'day',account:'real',currency:'USD'};
 assert.equal(stats.select([trade],{...options,source:'history'}).length,0);
 assert.equal(stats.select([trade],{...options,source:'manual'}).length,1);
 assert.throws(()=>validateTrade({...trade,total:19201}));
 for(const expiration of ['S0','M-1','H1.5','D1000000','S3<script>',42])assert.throws(()=>validateTrade({...trade,expiration}));
 assert.equal(validateTrade({...trade,expiration:'M5'}).expiration,'M5');assert.equal(validateTrade(trade).expiration,undefined);
});
test('manual endpoint validates, persists and supports OBS replay without impersonating Pocket',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pnl-entry-')),app=createApp({port:34178,dataDir:dir});await new Promise(r=>app.server.listen(34178,'127.0.0.1',r));
 try{
 const {token}=await (await fetch(app.origin+'/api/session')).json();
 const post=(route,data)=>fetch(app.origin+route,{method:'POST',headers:{'Content-Type':'application/json','X-Pnl-Token':token},body:JSON.stringify(data)});
 assert.equal((await post('/manual-trade',{...trade,source:'POCKET'})).status,400);
 assert.equal((await post('/manual-trade',{...trade,stake:0})).status,400);
 assert.equal((await post('/manual-trade',trade)).status,201);
 assert.equal((await post('/manual-trade',{...trade,id:trade.id.replace(/1$/,'2'),expiration:'M5'})).status,201);
 assert.equal((await post('/show',{id:trade.id})).status,200);
 assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir,'state.json'))).trades,[trade,{...trade,id:trade.id.replace(/1$/,'2'),expiration:'M5'}]);
 const reopened=createApp({port:34179,dataDir:dir});reopened.close();
 }finally{app.close();app.server.closeAllConnections();fs.rmSync(dir,{recursive:true,force:true});}
});
