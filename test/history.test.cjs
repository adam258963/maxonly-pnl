'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),os=require('node:os'),fs=require('node:fs'),path=require('node:path');
const {normalizeHistory,amount}=require('../pocket-history.cjs'),stats=require('../stats');
// Synthetic TEST fixtures matching the observed markup; never seeded as account history.
const fields={'Сделка':'00000000-0000-4000-8000-000000000001','Экспирация':'S3','Актив':'EUR/USD OTC','Время открытия':'2025-01-10 10:00:00.489','Время закрытия':'2025-01-10 10:00:03.000','Цена открытия':'1.10000','Цена закрытия':'1.10010','Размер сделки':'100 ₽','Прибыль':'192 ₽ (92%)'};
test('supplied history preserves RUB payout, S3, prices and literal platform milliseconds',()=>{
 const t=normalizeHistory(fields,'real');assert.equal(t.total,19200);assert.equal(t.stake,10000);assert.equal(t.currency,'RUB');assert.equal(t.profit,9200);assert.equal(t.expiration,'S3');assert.equal(t.closedAt,fields['Время закрытия']);assert.equal(t.openPrice,'1.10000');assert.equal(t.account,'real');
 assert.equal(normalizeHistory(fields,'demo').account,'demo');assert.throws(()=>normalizeHistory(fields,'unknown'));
 assert.deepEqual(amount('$480 (92%)'),{value:48000,currency:'USD'});assert.deepEqual(amount('1 234,56 ₽'),{value:123456,currency:'RUB'});
 for(const value of ['-100 ₽','192','192 €','NaN ₽','100.001 ₽'])assert.throws(()=>amount(value));
 assert.throws(()=>normalizeHistory({...fields,'Время закрытия':'2026-02-30 10:00:03.000'},'real'));
 assert.throws(()=>normalizeHistory({...fields,'Прибыль':'$192'},'real'));
});
test('history statistics use literal platform days and never add USD to RUB or API duplicates',()=>{
 const t=normalizeHistory(fields,'real'),usd=normalizeHistory({...fields,'Сделка':'00000000-0000-4000-8000-000000000002','Размер сделки':'$100','Прибыль':'$192'},'real');
 const options={day:'2025-01-10',period:'day',account:'real',source:'history',currency:'RUB'};
 assert.deepEqual(stats.select([t,usd,{...t,source:'POCKET'}],options),[t]);assert.equal(stats.select([t],{...options,day:'2025-01-11'}).length,0);assert.throws(()=>stats.summarize([t,usd]));
});
test('history import persists once, rejects changed IDs and survives restart',()=>{
 const {createApp}=require('../server'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'pnl-history-'));const app=createApp({port:34176,dataDir:dir});
 try{const t=normalizeHistory(fields,'real');assert.equal(app.ingestHistory([t]),1);assert.equal(app.ingestHistory([t,t]),0);const newTrade={...t,id:t.id.slice(0,-1)+'f'};assert.throws(()=>app.ingestHistory([newTrade,{...t,total:20000,profit:10000}]));assert.equal(JSON.parse(fs.readFileSync(path.join(dir,'state.json'))).trades.length,1);assert.throws(()=>app.ingestPocket({...t,total:20000,profit:10000}));const restarted=createApp({port:34177,dataDir:dir});restarted.close();assert.equal(JSON.parse(fs.readFileSync(path.join(dir,'state.json'))).trades[0].currency,'RUB');}finally{app.close();fs.rmSync(dir,{recursive:true,force:true});}
});
