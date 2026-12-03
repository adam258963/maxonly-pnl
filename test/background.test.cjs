const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm');
const {createApp}=require('../server'),{FIXTURES,validateTrade}=require('../trade');
const video=Buffer.from(require('./media-fixture.json').webm,'base64');
test('background upload, byte ranges, restart, source switching and local access control',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pnl-bg-')),app=createApp({port:34181,dataDir:dir});await new Promise(r=>app.server.listen(34181,'127.0.0.1',r));
 try{
 const {token}=await(await fetch(app.origin+'/api/session')).json();
 const post=(type,bytes,key=token)=>fetch(app.origin+'/background',{method:'POST',headers:{'X-Pnl-Token':key,'Content-Type':type},body:bytes});
 assert.equal((await post('video/webm',video,'wrong')).status,403);
 assert.equal((await post('image/svg+xml',Buffer.from('<svg/>'))).status,415);
 assert.equal((await post('video/mp4',video)).status,400);
 assert.equal((await post('image/png',Buffer.from('bad'))).status,400);
 const res=await post('video/webm',video);assert.equal(res.status,200);const settings=await res.json();assert.equal(settings.theme,'custom');assert.equal(settings.background.mime,'video/webm');
 const url=app.origin+'/background/'+settings.background.id;
 assert.deepEqual(Buffer.from(await(await fetch(url)).arrayBuffer()),video);
 const range=await fetch(url,{headers:{Range:'bytes=3-20'}});assert.equal(range.status,206);assert.equal(range.headers.get('content-range'),`bytes 3-20/${video.length}`);assert.deepEqual(Buffer.from(await range.arrayBuffer()),video.subarray(3,21));
 const suffix=await fetch(url,{headers:{Range:'bytes=-8'}});assert.deepEqual(Buffer.from(await suffix.arrayBuffer()),video.subarray(-8));
 assert.equal((await fetch(url,{headers:{Range:'bytes=999999999-'}})).status,416);
 assert.equal((await fetch(url,{headers:{Range:'bytes=0-1,4-5'}})).status,416);
 assert.equal((await fetch(url,{method:'HEAD'})).headers.get('content-length'),String(video.length));
 assert.equal((await fetch(app.origin+'/background/not-a-hash')).status,404);
 const html=await fetch(app.origin+'/');assert.match(html.headers.get('content-security-policy'),/media-src 'self' blob:/);
 assert.equal((await fetch(app.origin+'/background-media.js')).status,200);
 const reopened=createApp({port:34182,dataDir:dir});await new Promise(r=>reopened.server.listen(34182,'127.0.0.1',r));
 try{assert.deepEqual((await(await fetch(reopened.origin+'/api/state')).json()).settings.background,settings.background);assert.equal((await fetch(reopened.origin+'/background/'+settings.background.id)).status,200);}finally{reopened.close();reopened.server.closeAllConnections();}
 const switched=await fetch(app.origin+'/settings',{method:'POST',headers:{'X-Pnl-Token':token,'Content-Type':'application/json'},body:JSON.stringify({...settings,theme:'orbit',background:{id:'forged'}})});const next=await switched.json();assert.equal(next.theme,'orbit');assert.deepEqual(next.background,settings.background);
 }finally{app.close();app.server.closeAllConnections();fs.rmSync(dir,{recursive:true,force:true});}
});
test('custom image/video is cover-cropped and annotations remain in wide and story cards',()=>{
 const calls=[],labels=[],ctx=new Proxy({measureText:s=>({width:s.length*4}),drawImage:(...a)=>calls.push(a),fillText:s=>labels.push(s)},{get:(o,k)=>k in o?o[k]:()=>{}}),canvas={getContext:()=>ctx,classList:{toggle(){}}};const box={TradeData:{validateTrade}};box.window=box;vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../card.js'),'utf8'),box);
 for(const format of ['wide','story']){calls.length=labels.length=0;const media={videoWidth:1920,videoHeight:1080,readyState:2};box.PnlCard.render(canvas,FIXTURES.demo,{theme:'custom',format,backgroundMedia:media});assert.equal(calls.length,1);const [source,x,y,w,h,dx,dy,dw,dh]=calls[0];assert.equal(source,media);assert(w<=1920&&h<=1080&&x>=0&&y>=0);assert.equal(dx,0);assert.equal(dy,0);assert.equal(dw,canvas.width);assert.equal(dh,canvas.height);assert(labels.includes('TEST'));assert(labels.includes('DEMO'));assert(labels.includes('$192.00'));}
});
