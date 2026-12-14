'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {createApp}=require('../server'),{FIXTURES}=require('../trade');
const chart={direction:'short',entry:1,end:9600,aspect:2600,points:[[0,0],[1500,2400],[5800,10000],[10000,7400]]};
test('charts are saved per card, never change trade data and are snapshotted for auto-show and replay',async()=>{
 const dataDir=fs.mkdtempSync(path.join(os.tmpdir(),'pnl-trace-')),abort=new AbortController();
 let app,token;
 async function open(){
  app=createApp({port:34201,dataDir});await new Promise(r=>app.server.listen(34201,'127.0.0.1',r));
  token=(await(await fetch(app.origin+'/api/session',{headers:{Connection:'close'}})).json()).token;
 }
 async function close(){await new Promise(r=>{app.server.once('close',r);app.close();app.server.closeAllConnections();});}
 const post=(route,data)=>fetch(app.origin+route,{method:'POST',headers:{Connection:'close','Content-Type':'application/json','X-Pnl-Token':token},body:JSON.stringify(data)});
 const state=async()=>await(await fetch(app.origin+'/api/state',{headers:{Connection:'close'}})).json();
 try{
  await open();const {id}=FIXTURES.win;
  const stream=await fetch(app.origin+'/events?role=overlay',{signal:abort.signal}),reader=stream.body.getReader(),decoder=new TextDecoder();
  let wire='';
  async function next(){
   const timeout=setTimeout(()=>abort.abort(),4000);
   try{
    while(!wire.includes('event: trade\ndata: ')||!wire.slice(wire.indexOf('event: trade')).includes('\n\n')){
     const chunk=await reader.read();if(chunk.done)throw Error('Missing chart event');wire+=decoder.decode(chunk.value,{stream:true});
    }
    const event=wire.split('event: trade\ndata: ')[1].split('\n\n')[0];wire=wire.slice(wire.indexOf(event)+event.length);
    return JSON.parse(event);
   }finally{clearTimeout(timeout);}
  }
  assert.equal((await post('/trade',{...FIXTURES.win,chart:{...chart,entry:8}})).status,400);
  assert.equal((await state()).trades.length,0);
  assert.equal((await post('/trade',{...FIXTURES.win,chart:{...chart,unneeded:'ignored'}})).status,201);
  const first=await next();assert.deepEqual(first.trade,FIXTURES.win);assert.deepEqual(first.settings.chart,chart);
  await post('/trade',FIXTURES.demo);assert.equal((await next()).settings.chart,null);
  assert.equal((await post('/card-chart',{id:'missing',chart})).status,404);
  for(const bad of [{direction:'blue'},{entry:1.2},{end:1400},{aspect:-5},{points:[[0,100],[0,2],[10000,0]]},{points:[[0,20],[1500,-1],[10000,2]]},{points:Array(321).fill([0,5])}]){
   assert.equal((await post('/card-chart',{id,chart:{...chart,...bad}})).status,400);
  }
  const replacement={...chart,direction:'long'};
  assert.equal((await post('/card-chart',{id,chart:replacement})).status,200);
  await post('/show',{id});const replay=await next();assert.deepEqual(replay.settings.chart,replacement);assert.deepEqual(first.settings.chart,chart);
  abort.abort();await close();await open();
  const saved=await state();assert.deepEqual(saved.charts,{[id]:replacement});assert.deepEqual(saved.trades,[FIXTURES.win,FIXTURES.demo]);
  assert.equal((await post('/card-chart',{id,chart:null})).status,200);assert.deepEqual((await state()).charts,{});
 }finally{abort.abort();await close();fs.rmSync(dataDir,{recursive:true,force:true});}
});

test('chart starts empty, survives a slow paint, and cancels earlier frames on replay',()=>{
 const frames=new Map(),painted=[];let next=0;
 const window={
  requestAnimationFrame(fn){frames.set(++next,fn);return next;},
  cancelAnimationFrame(id){frames.delete(id);}
 };
 require('node:vm').runInNewContext(fs.readFileSync(require.resolve('../chart-art.js'),'utf8'),window);
 const motion=new window.ChartArt.Motion(()=>painted.push(motion.progress));
 function tick(now){
  assert.equal(frames.size,1);
  const [[id,fn]]=[...frames];frames.delete(id);fn(now);
 }
 motion.start(chart);
 assert.deepEqual(painted,[0]);
 tick(5000);tick(10000);
 assert.ok(motion.progress>0&&motion.progress<.1);
 motion.start(chart);assert.equal(painted.at(-1),0);
 tick(11000);
 for(let i=1;i<=25;i++)tick(11000+40*i);
 assert.ok(motion.progress>.4&&motion.progress<.5);
 for(let i=26;frames.size&&i<=60;i++)tick(11000+40*i);
 assert.equal(motion.progress,1);assert.equal(frames.size,0);
 motion.start(chart);motion.start(null);
 assert.equal(frames.size,0);assert.equal(motion.progress,1);
});
