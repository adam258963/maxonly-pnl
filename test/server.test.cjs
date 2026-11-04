const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const os=require('node:os');const path=require('node:path');const http=require('node:http');
const {createApp}=require('../server');const {FIXTURES,validateTrade}=require('../trade');
test('HTTP API, SSE, validation, deduplication, settings and persistence',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pnl-test-'));const port=34171,app=createApp({port,dataDir:dir});await new Promise((resolve,reject)=>{app.server.once('error',reject);app.server.listen(port,'127.0.0.1',resolve);});const base=app.origin;
 try{
 const session=await (await fetch(base+'/api/session')).json();assert.equal(session.stage,2);
 const req=(route,data,extra={})=>fetch(base+route,{method:'POST',headers:{'Content-Type':'application/json','X-Pnl-Token':session.token,...extra},body:JSON.stringify(data)});
 assert.equal((await fetch(base+'/')).status,200);assert.equal((await fetch(base+'/overlay.html')).status,200);assert.equal((await fetch(base+'/server.js')).status,404);assert.equal((await fetch(base+'/data/state.json')).status,404);
 assert.equal((await req('/trade',FIXTURES.win,{'X-Pnl-Token':'wrong'})).status,403);assert.equal((await req('/trade',FIXTURES.win,{Origin:'https://example.com'})).status,403);
 const wrongHost=await new Promise(resolve=>{const r=http.request(base+'/api/state',{headers:{Host:'evil.example'}},s=>{s.resume();resolve(s.statusCode);});r.end();});assert.equal(wrongHost,403);
 for(const change of [{source:'LIVE'},{account:'real'},{account:'unknown'},{status:'open'},{profit:9300},{stake:100.1},{id:'bad'},{closedAt:'2026-02-30T00:00:00Z'},{pair:'<script>'}])assert.equal((await req('/trade',{...FIXTURES.win,...change})).status,400);
 assert.equal((await req('/trade',{...FIXTURES.win,x:'x'.repeat(17000)})).status,413);
 const abort=new AbortController(),stream=await fetch(base+'/events?role=overlay',{signal:abort.signal}),reader=stream.body.getReader();let output='';
 async function until(pattern){const timer=setTimeout(()=>abort.abort(),3000);try{while(!output.includes(pattern)){const r=await reader.read();if(r.done)throw Error('SSE ended');output+=Buffer.from(r.value).toString();}}finally{clearTimeout(timer);}}
 await until('event: ready');
 const health=await (await fetch(base+'/api/health')).json();assert.equal(health.overlays,1);assert.equal(health.pocketConnected,false);
 const first=await req('/trade',FIXTURES.win);assert.equal(first.status,201);await until('TEST-001');assert.match(output,/event: trade/);
 assert.equal((await (await req('/trade',FIXTURES.win)).json()).duplicate,true);
 assert.equal((await req('/trade',{...FIXTURES.win,closedAt:'2026-11-03T19:00:00Z'})).status,409);
 const s={theme:'prism',format:'story',nickname:'МаксOnly'};assert.equal((await req('/settings',s)).status,200);assert.equal((await req('/settings',{...s,theme:'bad'})).status,400);
 for(const t of [FIXTURES.demo,FIXTURES.loss,FIXTURES.refund])assert.equal((await req('/trade',t)).status,201);
 assert.equal((await req('/show',{id:FIXTURES.demo.id})).status,200);assert.equal((await req('/show',{id:'missing'})).status,404);
 await until('TEST-004');abort.abort();
 const state=await (await fetch(base+'/api/state')).json();assert.equal(state.trades.length,4);assert.equal(state.settings.theme,'prism');assert.equal(state.trades[1].account,'demo');
 const reopened=createApp({port:34172,dataDir:dir});reopened.close();const disk=JSON.parse(fs.readFileSync(path.join(dir,'state.json')));assert.equal(disk.trades.length,4);assert.equal(disk.settings.format,'story');
 }finally{app.close();app.server.closeAllConnections();fs.rmSync(dir,{recursive:true,force:true});}
});
test('unknown or forged data fails shared validator',()=>{assert.throws(()=>validateTrade(null));assert.throws(()=>validateTrade({...FIXTURES.win,total:20000,profit:10000}));assert.deepEqual(validateTrade(FIXTURES.demo),FIXTURES.demo);});
test('manual mode saves trades without displaying them; selected show still emits and preference persists',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pnl-manual-')),app=createApp({port:34173,dataDir:dir});await new Promise(r=>app.server.listen(34173,'127.0.0.1',r));const abort=new AbortController();
 try{
 const {token}=await (await fetch(app.origin+'/api/session')).json();const post=(route,data)=>fetch(app.origin+route,{method:'POST',headers:{'Content-Type':'application/json','X-Pnl-Token':token},body:JSON.stringify(data)});
 const settings={theme:'orbit',format:'wide',nickname:'МаксOnly',autoShow:false};assert.equal((await post('/settings',settings)).status,200);
 assert.equal((await post('/settings',{...settings,autoShow:'false'})).status,400);
 const stream=await fetch(app.origin+'/events?role=overlay',{signal:abort.signal}),reader=stream.body.getReader();let output='';
 async function until(marker){const timeout=setTimeout(()=>abort.abort(),3000);try{while(!output.includes(marker)){const r=await reader.read();if(r.done)throw Error('ended');output+=Buffer.from(r.value).toString();}}finally{clearTimeout(timeout);}}
 await until('event: ready');output='';await post('/trade',FIXTURES.win);await until('event: history');assert(!output.includes('event: trade'));
 assert.equal((await (await fetch(app.origin+'/api/state')).json()).trades.length,1);
 await post('/show',{id:FIXTURES.win.id});await until('event: trade');assert(output.includes(FIXTURES.win.id));
 assert.equal(JSON.parse(fs.readFileSync(path.join(dir,'state.json'))).settings.autoShow,false);
 }finally{abort.abort();app.close();app.server.closeAllConnections();fs.rmSync(dir,{recursive:true,force:true});}
});
