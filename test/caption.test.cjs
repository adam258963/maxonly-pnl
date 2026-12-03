const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),vm=require('node:vm');
const {CaptionMotion}=require('../caption-motion'),{createApp}=require('../server'),{FIXTURES,validateTrade}=require('../trade');

test('caption animation finishes, restarts for another card and stops without a video background',()=>{
 let clock=0,id=0;const frames=new Map(),paint=[];
 const motion=new CaptionMotion({now:()=>clock,schedule:fn=>{frames.set(++id,fn);return id;},cancel:id=>frames.delete(id),onFrame:()=>paint.push(motion.progress)});
 const step=time=>{clock=time;const [id,fn]=frames.entries().next().value;frames.delete(id);fn();};
 motion.start({caption:'Моя подпись',captionAnimation:'fade'});assert.equal(paint.at(-1),0);
 step(200);assert.equal(motion.progress,0);step(700);assert(motion.progress>0&&motion.progress<1);step(1200);assert.equal(motion.progress,1);assert.equal(frames.size,0);
 motion.start({caption:'Другая сделка',captionAnimation:'fade'});assert.equal(motion.progress,0);assert.equal(frames.size,1);
 motion.stop();assert.equal(frames.size,0);
 motion.start({caption:'Постоянно',captionAnimation:'none'});assert.equal(motion.progress,1);assert.equal(frames.size,0);
 motion.start({caption:'  ',captionAnimation:'fade'});assert.equal(motion.progress,1);assert.equal(frames.size,0);
});

test('caption stays inside both card sizes, clears cleanly, and PNG rendering includes full text during a fade',()=>{
 const drawn=[],saved=[],ctx=new Proxy({font:'',globalAlpha:1,measureText(s){return {width:Array.from(s).length*parseInt(this.font.split(' ')[1])*0.6};},fillText(s,x,y){drawn.push({s,x,y,alpha:this.globalAlpha,size:parseInt(this.font.split(' ')[1])});},save(){saved.push(this.globalAlpha);},restore(){this.globalAlpha=saved.pop();},createRadialGradient:()=>({addColorStop(){}}),createLinearGradient:()=>({addColorStop(){}})},{get:(o,k)=>k in o?o[k]:()=>{}});
 const canvas={getContext:()=>ctx,classList:{toggle(){}}},sandbox={TradeData:{validateTrade}};sandbox.window=sandbox;vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../card.js'),'utf8'),sandbox);
 const manual={source:'MANUAL',id:'MANUAL-00000000-0000-4000-8000-000000000001',account:'test',status:'closed',pair:'EUR/USD OTC',currency:'USD',stake:10000,total:19200,profit:9200,closedAt:'2025-01-10T12:00:00.000Z',expiration:'M3'};
 for(const format of ['wide','story'])for(const trade of [manual,FIXTURES.demo]){
  const options={format,caption:'Мой план — мой результат',captionAnimation:'fade'};
  drawn.length=0;sandbox.PnlCard.render(canvas,trade,{...options,captionProgress:0});assert(!drawn.some(x=>x.s===options.caption));
  drawn.length=0;sandbox.PnlCard.render(canvas,trade,{...options,captionProgress:0.5});assert.equal(drawn.find(x=>x.s===options.caption).alpha,0.5);assert.equal(ctx.globalAlpha,1);
  drawn.length=0;sandbox.PnlCard.render(canvas,trade,options);assert.equal(drawn.find(x=>x.s===options.caption).alpha,1);
  drawn.length=0;sandbox.PnlCard.render(canvas,trade,{...options,caption:'Ж'.repeat(120)});const caption=drawn.filter(x=>/^Ж+$/.test(x.s));assert(caption.length<=2);assert.equal(caption.map(x=>x.s).join(''),'Ж'.repeat(120));for(const row of caption){assert(row.y<canvas.height);assert(row.y-row.size>(format==='story'?1374:trade.source==='MANUAL'?435:561));assert(row.x+row.s.length*row.size*0.6<=canvas.width-54);}
  const positions={wide:{x:0.3,y:0.2},story:{x:0.1,y:0.4}};
  drawn.length=0;const moved=sandbox.PnlCard.render(canvas,trade,{...options,captionPositions:positions}).caption;assert.equal(moved.x,canvas.width*positions[format].x);assert.equal(moved.y,canvas.height*positions[format].y);assert.equal(drawn.find(x=>x.s===options.caption).x,moved.x);
  for(const corner of [{x:0,y:0},{x:1,y:1}]){const edge=sandbox.PnlCard.render(canvas,trade,{...options,captionPositions:{[format]:corner}}).caption;assert(edge.x>=16&&edge.y>=16);assert(edge.x+edge.width<=canvas.width-16);assert(edge.y+edge.height<=canvas.height-16);}
  drawn.length=0;sandbox.PnlCard.render(canvas,trade,{...options,caption:''});assert(!drawn.some(x=>x.s===options.caption));
 }
});

test('caption settings migrate, validate, persist and travel with an OBS event snapshot',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pnl-caption-'));
 const old={theme:'orbit',format:'wide',nickname:'МаксOnly',avatarVersion:0,autoShow:false};
 fs.writeFileSync(path.join(dir,'state.json'),JSON.stringify({version:1,settings:old,trades:[FIXTURES.win]}));
 const app=createApp({port:34183,dataDir:dir});await new Promise(r=>app.server.listen(34183,'127.0.0.1',r));const abort=new AbortController();
 try{
  const state=await(await fetch(app.origin+'/api/state')).json();assert.equal(state.settings.caption,'');assert.equal(state.settings.captionAnimation,'fade');assert.deepEqual(state.settings.captionPositions,{wide:null,story:null});
  assert.equal((await fetch(app.origin+'/caption-motion.js')).status,200);
  const {token}=await(await fetch(app.origin+'/api/session')).json();const post=(route,data)=>fetch(app.origin+route,{method:'POST',headers:{'Content-Type':'application/json','X-Pnl-Token':token},body:JSON.stringify(data)});
  const settings={...old,caption:'  Мой текст ❤️  ',captionAnimation:'fade',captionPositions:{wide:{x:0.3,y:0.2},story:{x:0.1,y:0.4}}};
  assert.equal((await post('/settings',settings)).status,200);
  for(const bad of [{caption:123},{caption:null},{caption:'x'.repeat(121)},{caption:'one\ntwo'},{captionAnimation:'script'}])assert.equal((await post('/settings',{...settings,...bad})).status,400);
  for(const captionPositions of [null,[],{wide:{x:-1,y:0.2}},{story:{x:0.3,y:2}},{wide:{x:'0.3',y:0.5}},{wide:{x:0.2}}])assert.equal((await post('/settings',{...settings,captionPositions})).status,400);
  const stream=await fetch(app.origin+'/events?role=overlay',{signal:abort.signal}),reader=stream.body.getReader();let wire='';
  const timeout=setTimeout(()=>abort.abort(),3000);
  try{await post('/show',{id:FIXTURES.win.id});while(!wire.includes('event: trade'))wire+=Buffer.from((await reader.read()).value).toString();}finally{clearTimeout(timeout);}
  const event=JSON.parse(wire.split('event: trade\ndata: ')[1].split('\n')[0]);assert.equal(event.settings.caption,'Мой текст ❤️');assert.equal(event.settings.captionAnimation,'fade');assert.deepEqual(event.settings.captionPositions,settings.captionPositions);
  assert.equal((await post('/settings',old)).status,200);assert.equal((await(await fetch(app.origin+'/api/state')).json()).settings.caption,'Мой текст ❤️');
  const reopened=createApp({port:34184,dataDir:dir});await new Promise(r=>reopened.server.listen(34184,'127.0.0.1',r));
  try{const saved=(await(await fetch(reopened.origin+'/api/state')).json()).settings;assert.equal(saved.caption,'Мой текст ❤️');assert.deepEqual(saved.captionPositions,settings.captionPositions);}finally{reopened.close();reopened.server.closeAllConnections();}
  assert.equal((await post('/settings',{...old,caption:'',captionAnimation:'none'})).status,200);assert.equal((await(await fetch(app.origin+'/api/state')).json()).settings.caption,'');assert.equal(event.settings.caption,'Мой текст ❤️');
 }finally{abort.abort();app.close();app.server.closeAllConnections();fs.rmSync(dir,{recursive:true,force:true});}
});
