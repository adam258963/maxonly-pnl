const {test}=require('node:test'),assert=require('node:assert/strict');const stats=require('../stats');
process.env.TZ='Europe/Prague';
test('local calendar periods include start, exclude end, separate demo and TEST',()=>{
 const common={status:'closed',source:'TEST',account:'test',stake:10000,total:19200,profit:9200};
 const rows=[{...common,id:'start',closedAt:'2026-11-03T23:00:00Z'},{...common,id:'end',closedAt:'2026-11-04T23:00:00Z'},{...common,id:'demo',account:'demo',closedAt:'2026-11-04T10:00:00Z'},{...common,id:'live',source:'LIVE',closedAt:'2026-11-04T10:00:00Z'}];
 assert.deepEqual(stats.select(rows,{day:'2026-11-04',period:'day',account:'test'}).map(t=>t.id),['start']);
 const w=stats.range('2026-11-04','week');assert.equal(stats.localDay(w.start),'2026-11-02');assert.equal(stats.localDay(w.end),'2026-11-09');
 const m=stats.range('2026-12-19','month');assert.equal(stats.localDay(m.end),'2027-01-01');
 const dst=stats.range('2026-03-29','day');assert.equal((dst.end-dst.start)/3600000,23);
 assert.throws(()=>stats.range('2026-02-30','day'));
});
test('statistics count losses and refunds, calculate net money and weighted ROI',()=>{
 const s=stats.summarize([{stake:10000,total:19200,profit:9200},{stake:5000,total:0,profit:-5000},{stake:2000,total:2000,profit:0}]);
 assert.equal(s.count,3);assert.equal(s.profit,4200);assert.equal(s.stake,17000);assert.equal(s.total,21200);assert.equal(s.winRate,50);assert.equal(s.refunds,1);assert.equal(s.roi,4200/17000*100);
 assert.equal(stats.summarize([]).winRate,null);assert.equal(stats.summarize([]).roi,null);
});
