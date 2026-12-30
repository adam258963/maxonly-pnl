'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),zlib=require('node:zlib');
const {execFileSync}=require('node:child_process');
const {secondsFor}=require('../video-export');
const {createVideoRenderer,ffmpegPath}=require('../video-renderer.cjs');
const {createApp}=require('../server');
const backgrounds=require('../background-store.cjs');
function png(w,h,color){
 const crc=b=>{let n=0xffffffff;for(const value of b){n^=value;for(let i=0;i<8;i++)n=(n>>>1)^((n&1)?0xedb88320:0);}return (n^0xffffffff)>>>0;};
 const chunk=(type,data)=>{const b=Buffer.concat([Buffer.from(type),data]),n=Buffer.alloc(4),c=Buffer.alloc(4);n.writeUInt32BE(data.length);c.writeUInt32BE(crc(b));return Buffer.concat([n,b,c]);};
 const row=Buffer.alloc(1+w*4);for(let x=0;x<w;x++)for(let c=0;c<4;c++)row[1+x*4+c]=color[c];const raw=Buffer.concat(Array(h).fill(row)),ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(w);ihdr.writeUInt32BE(h,4);ihdr[8]=8;ihdr[9]=6;
 return 'data:image/png;base64,'+Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ihdr),chunk('IDAT',zlib.deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]).toString('base64');
}
function boxes(bytes,start=0,end=bytes.length){const out=[];for(let at=start;at+8<=end;){const size=bytes.readUInt32BE(at);assert(size>=8&&at+size<=end);out.push({type:bytes.toString('ascii',at+4,at+8),start:at,size});at+=size;}return out;}
const fixture=()=>({width:1200,height:630,seconds:1,speed:2,captionAnimation:'none',captionOffset:0,foreground:png(1200,630,[0,0,0,0]),caption:png(1200,630,[0,0,0,0]),background:png(1200,630,[80,30,20,255]),backgroundId:null});
async function finished(renderer,id){for(let n=0;n<400;n++){const state=renderer.get(id);if(state.status!=='rendering')return state;await new Promise(r=>setTimeout(r,50));}throw Error('Encoder timeout');}

test('speed changes full-source duration; fixed lengths stay fixed; invalid and unbounded durations fail',()=>{
 for(const speed of [0.5,1,1.5,2]){assert.equal(secondsFor('source',{duration:12},speed),12/speed);assert.equal(secondsFor('8',{duration:12},speed),8);}
 assert.equal(secondsFor('source',null,2),8);assert.throws(()=>secondsFor('source',{duration:Infinity},1));assert.throws(()=>secondsFor('source',{duration:10000},1));assert.throws(()=>secondsFor('8',null,3));
});

test('native video is a finite H.264 MP4 with front-loaded index, correct accelerated duration and seekable changing frames',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pnl-video-test-')),app=createApp({port:34186,dataDir:dir});await new Promise(r=>app.server.listen(34186,'127.0.0.1',r));
 try{
  const {token}=await(await fetch(app.origin+'/api/session')).json();const post=(url,data,key=token)=>fetch(app.origin+url,{method:'POST',headers:{'Content-Type':'application/json','X-Pnl-Token':key},body:JSON.stringify(data)});
  const input=fixture(),bg=backgrounds.save(dir,Buffer.from(require('./media-fixture.json').webm,'base64'),'video/webm');input.backgroundId=bg.id;input.background=null;
  assert.equal((await post('/video-export',input,'wrong')).status,403);
  for(const extra of [{backgroundId:'../../secret'},{speed:100},{seconds:Infinity},{foreground:png(1,1,[0,0,0,0])}])assert.equal((await post('/video-export',{...input,...extra})).status,400);
  const response=await post('/video-export',input);assert.equal(response.status,202);const job=await response.json();
  let done;for(let n=0;n<400;n++){done=await(await fetch(app.origin+'/video-export/'+job.id)).json();if(done.status!=='rendering')break;await new Promise(r=>setTimeout(r,50));}
  assert.equal(done.status,'done',done.error);const download=await fetch(app.origin+done.url);assert.equal(download.headers.get('content-type'),'video/mp4');const bytes=Buffer.from(await download.arrayBuffer());
  assert.match(done.filename,/^MaxOnly-\d{4}-\d\d-\d\d_\d\d-\d\d-\d\d_[0-9a-f]{8}\.mp4$/);
  const disposition='inline; filename="'+done.filename+'"';
  assert.equal(download.headers.get('content-disposition'),disposition);
  assert.equal((await fetch(app.origin+done.url,{method:'HEAD'})).headers.get('content-disposition'),disposition);
  const top=boxes(bytes),moov=top.find(b=>b.type==='moov'),mdat=top.find(b=>b.type==='mdat');assert(moov.start<mdat.start);assert(!top.some(b=>b.type==='moof'));assert(bytes.includes(Buffer.from('avc1')));
  const mvhd=boxes(bytes,moov.start+8,moov.start+moov.size).find(b=>b.type==='mvhd');assert.equal(bytes[mvhd.start+8],0);const duration=bytes.readUInt32BE(mvhd.start+24)/bytes.readUInt32BE(mvhd.start+20);assert(Math.abs(duration-1)<0.05,duration);
  const range=await fetch(app.origin+done.url,{headers:{Range:'bytes=0-31'}});assert.equal(range.status,206);assert.equal(range.headers.get('content-disposition'),disposition);assert.equal((await range.arrayBuffer()).byteLength,32);
  const output=path.join(dir,'check.mp4');fs.writeFileSync(output,bytes);
  const frame=time=>execFileSync(ffmpegPath(),['-v','error','-ss',String(time),'-i',output,'-frames:v','1','-f','md5','-'],{encoding:'utf8'}).trim();assert.notEqual(frame(0.1),frame(0.8));
  const long=await(await post('/video-export',{...input,seconds:30})).json();assert.notEqual(long.filename,done.filename);assert.equal((await post('/video-export',input)).status,409);await post('/video-export/'+long.id+'/cancel',{});
  let cancelled;for(let n=0;n<100;n++){cancelled=await(await fetch(app.origin+'/video-export/'+long.id)).json();if(cancelled.status==='cancelled')break;await new Promise(r=>setTimeout(r,50));}assert.equal(cancelled.status,'cancelled');assert.equal((await fetch(app.origin+'/video-export/'+long.id+'/video.mp4')).status,404);
 }finally{app.close();fs.rmSync(dir,{recursive:true,force:true});}
});

test('native static background and caption fade encode, and cancellation permits a retry',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pnl-video-layers-')),renderer=createVideoRenderer({dataDir:dir});
 try{
  const input={...fixture(),seconds:2,speed:1,captionAnimation:'fade',captionOffset:8,caption:png(1200,630,[255,255,255,128])};
  const cancelled=renderer.start({...input,seconds:30});await renderer.cancel(cancelled.id);await finished(renderer,cancelled.id);
  const job=renderer.start(input),done=await finished(renderer,job.id);assert.equal(done.status,'done',done.error);assert.equal(done.percent,100);
 }finally{renderer.dispose();fs.rmSync(dir,{recursive:true,force:true});}
});

test('cancellation waits for a stubborn encoder to exit before allowing a retry',async()=>{
 const vm=require('node:vm'),{EventEmitter}=require('node:events'),children=[],module={exports:{}};
 const localRequire=require('node:module').createRequire(require.resolve('../video-renderer.cjs'));
 const fakeSpawn=()=>{const child=new EventEmitter();child.stdout=new EventEmitter();child.stderr=new EventEmitter();child.signals=[];child.kill=signal=>{child.signals.push(signal||'SIGTERM');if(signal==='SIGKILL')setImmediate(()=>child.emit('close',null,signal));return true;};children.push(child);return child;};
 vm.runInNewContext(fs.readFileSync(require.resolve('../video-renderer.cjs'),'utf8'),{module,require:name=>name==='node:child_process'?{spawn:fakeSpawn}:localRequire(name),Buffer,console,setTimeout,clearTimeout,setInterval,clearInterval});
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pnl-video-cancel-')),renderer=module.exports.createVideoRenderer({dataDir:dir,binary:process.execPath});
 // The fake child has no OS process handle to keep Node alive like a real encoder.
 const childHandle=setInterval(()=>{},1000);
 try{
  const input=fixture(),job=renderer.start(input),cancel=renderer.cancel(job.id);
  assert.equal(renderer.cancel(job.id),cancel);assert.throws(()=>renderer.start(input),/текущего экспорта/);
  await cancel;assert.deepEqual(children[0].signals,['SIGTERM','SIGKILL']);
  const retry=renderer.start(input);children[1].emit('close',1);assert.equal(renderer.get(retry.id).status,'failed');
 }finally{clearInterval(childHandle);renderer.dispose();fs.rmSync(dir,{recursive:true,force:true});}
});

test('export preserves timed audio at every speed, repeats it with the background, and supports muting',async()=>{
 const {makeAudioFixture,hasAudio,decodeAudio,rms}=require('./audio-fixture.cjs');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pnl-video-audio-')),app=createApp({port:34187,dataDir:dir});await new Promise(r=>app.server.listen(34187,'127.0.0.1',r));
 try{
  const {token}=await(await fetch(app.origin+'/api/session')).json(),bg=backgrounds.save(dir,makeAudioFixture(ffmpegPath(),dir),'video/mp4');
  const post=data=>fetch(app.origin+'/video-export',{method:'POST',headers:{'Content-Type':'application/json','X-Pnl-Token':token},body:JSON.stringify(data)});
  const input={...fixture(),backgroundId:bg.id,background:null};
  for(const keepAudio of [null,'false',1,{}])assert.equal((await post({...input,keepAudio})).status,400);
  async function render(extra){
   const response=await post({...input,...extra});assert.equal(response.status,202);const job=await response.json();let state;
   for(let n=0;n<400;n++){state=await(await fetch(app.origin+'/video-export/'+job.id)).json();if(state.status!=='rendering')break;await new Promise(r=>setTimeout(r,50));}
   assert.equal(state.status,'done',state.error);return Buffer.from(await(await fetch(app.origin+state.url)).arrayBuffer());
  }
  for(const speed of [0.5,1,1.5,2]){
   const bytes=await render({speed,seconds:2/speed}),out=path.join(dir,'speed-'+speed+'.mp4');assert(hasAudio(bytes),'Audio should be retained by default');fs.writeFileSync(out,bytes);
   const samples=decodeAudio(ffmpegPath(),out);assert(Math.abs(samples.length/16000-2/speed)<.1,'Audio duration follows video');
   assert(rms(samples,.2/speed)<200,'Leading silence retained');assert(rms(samples,.9/speed)>3000,'Tone remains aligned at speed '+speed);assert(rms(samples,1.8/speed)<200,'Trailing silence retained');
  }
  const looped=await render({speed:1,seconds:3.5,keepAudio:true}),loopFile=path.join(dir,'loop.mp4');fs.writeFileSync(loopFile,looped);const samples=decodeAudio(ffmpegPath(),loopFile);
  assert(rms(samples,.9)>3000);assert(rms(samples,2.9)>3000,'Sound repeats with the video loop');assert(rms(samples,2.2)<200,'Loop gap stays silent');
  assert(!hasAudio(await render({speed:1,seconds:2,keepAudio:false})),'Unchecked option removes the audio track');
 }finally{app.close();fs.rmSync(dir,{recursive:true,force:true});}
});
