'use strict';
// Run on an isolated Windows CI runner after packaging. No Pocket login or trade import.
const {spawn,execFileSync}=require('node:child_process');
const fs=require('node:fs'),path=require('node:path');
(async()=>{
 if(process.platform!=='win32')throw Error('Windows runner required');
 const root=path.resolve('dist/win-unpacked');
 const config=fs.readFileSync(path.join(root,'resources/app-update.yml'),'utf8');
 const [owner,repo]=process.env.PNL_RELEASE_REPOSITORY.split('/');
 if(!config.includes('owner: '+owner)||!config.includes('repo: '+repo))throw Error('Incorrect update publisher');
 const child=spawn(path.join(root,'MaxOnly-PnL.exe'),['--remote-debugging-port=9223'],{stdio:'ignore'});
 let childError;child.on('error',e=>childError=e);
 try{
  let ok=false;
  for(let n=0;n<40;n++){
   if(childError)throw childError;
   if(child.exitCode!==null)throw Error('Packaged app exited before becoming ready');
   try{
    const h=await(await fetch('http://127.0.0.1:3210/api/health',{signal:AbortSignal.timeout(1000)})).json();
    if(h.version!==require('../package.json').version)throw Error('Wrong app version');
    for(const page of ['/','/panel.js','/card.js','/overlay.html','/overlay.js','/updates-ui.js','/background-media.js','/caption-motion.js','/caption-drag.js','/video-export.js','/screenshot-import.js','/studio-ui.js','/po-screenshots.js','/summary-cards.js','/chart-art.js','/chart-control.js','/chart-trace.js','/chart.css']){
     const r=await fetch('http://127.0.0.1:3210'+page);if(!r.ok)throw Error('Missing '+page);
    }
    ok=true;break;
   }catch{}
   await new Promise(r=>setTimeout(r,500));
  }
  if(!ok)throw Error('Packaged app did not serve its panel');
  const updateState=await(await fetch('http://127.0.0.1:3210/api/updates')).json();
  if(!updateState.enabled||updateState.version!==require('../package.json').version)throw Error('Packaged update controller unavailable');
  const targets=await(await fetch('http://127.0.0.1:9223/json/list')).json();
  const target=targets.find(t=>t.type==='page'&&t.url.startsWith('http://127.0.0.1:3210'));
  if(!target)throw Error('Studio browser target missing');
  const ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true});});
  let rpcId=0;
  function evaluate(expression,timeoutMs=10000){return new Promise((resolve,reject)=>{const id=++rpcId,timer=setTimeout(()=>{ws.removeEventListener('message',receive);reject(Error('UI evaluation timeout'));},timeoutMs);
   function receive(event){const msg=JSON.parse(event.data);if(msg.id!==id)return;clearTimeout(timer);ws.removeEventListener('message',receive);if(msg.error||msg.result.exceptionDetails)reject(Error(JSON.stringify(msg.error||msg.result.exceptionDetails)));else resolve(msg.result.result.value);}
   ws.addEventListener('message',receive);ws.send(JSON.stringify({id,method:'Runtime.evaluate',params:{expression,awaitPromise:true,returnByValue:true}}));});}
  try{
   let loaded=false;
   for(let n=0;n<40;n++){
    try{loaded=await evaluate("Boolean(document.readyState==='complete'&&document.getElementById('connection')?.textContent==='СЕРВЕР ПОДКЛЮЧЁН')");}catch{}
    if(loaded)break;await new Promise(r=>setTimeout(r,250));
   }
   if(!loaded)throw Error('Studio renderer did not finish loading');
   const ui=await evaluate(`(async()=>{
    const wait=ms=>new Promise(r=>setTimeout(r,ms));
    for(let n=0;n<40&&document.getElementById('connection')?.textContent!=='СЕРВЕР ПОДКЛЮЧЁН';n++)await wait(100);
    const button=document.getElementById('check-updates');
    if(!button||!button.getClientRects().length)throw Error('Visible updater button missing');
    StudioUI.source('manual');
    if(document.querySelector('select[id$="-account"]'))throw Error('Unexpected account picker');
    document.getElementById('manual-pair').value='EUR/USD OTC';
    document.getElementById('manual-stake').value='100';
    document.getElementById('manual-total').value='192';
    document.getElementById('manual-expiration').value='3';
    document.getElementById('manual-expiration-unit').value='S';
    document.getElementById('manual-form').requestSubmit();
    for(let n=0;n<40&&!document.getElementById('selected-label').textContent.includes('EUR/USD');n++)await wait(100);
    const canvas=document.getElementById('card');
    if(selected?.account!=='real'||canvas.hidden)throw Error('Manual card not rendered: '+document.getElementById('status').textContent);
    const rows=document.querySelectorAll('#trades tr');if(rows.length!==1)throw Error('Manual history entry missing');
    return {png:canvas.toDataURL('image/png'),width:canvas.width,height:canvas.height,version:document.getElementById('app-version').textContent};
   })()`);
   if(ui.width!==1200||ui.height!==630||!ui.version.includes(require('../package.json').version))throw Error('Wrong UI version or card size');
   fs.writeFileSync(path.join('dist','manual-smoke.png'),Buffer.from(ui.png.split(',')[1],'base64'));
   console.log('Studio navigation verified: '+JSON.stringify(await evaluate('('+require('./studio-smoke.cjs').studioSmoke.toString()+')()')));
   console.log('Chart import and animation verified: '+JSON.stringify(await evaluate('('+require('./chart-smoke.cjs').chartSmoke.toString()+')()',90000)));
   console.log('Background picker in every tab verified: '+JSON.stringify(await evaluate('('+require('./background-tabs-smoke.cjs').backgroundTabsSmoke.toString()+')('+JSON.stringify(require('../test/media-fixture.json'))+')',60000)));
   const media=await evaluate('('+require('./media-smoke.cjs').mediaSmoke.toString()+')('+JSON.stringify(require('../test/media-fixture.json'))+')',30000);
   fs.writeFileSync(path.join('dist','media-smoke.png'),Buffer.from(media.png.split(',')[1],'base64'));
   console.log('Custom background image, silent looping video, caption fade/replay/static mode, drag/reset, full-caption PNG, separate saved positions, story size and switching verified.');
   const videos=await evaluate('('+require('./video-smoke.cjs').videoSmoke.toString()+')()',60000);
   console.log('Video export verified: '+JSON.stringify(videos));
   const audioHelpers=require('../test/audio-fixture.cjs'),audioDir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'pnl-audio-smoke-'));
   try{
    const binary=path.join(root,'resources/app.asar.unpacked/node_modules/ffmpeg-static/ffmpeg.exe');
    const fixture=audioHelpers.makeAudioFixture(binary,audioDir);
    const exports=await evaluate('('+require('./audio-smoke.cjs').audioSmoke.toString()+')('+JSON.stringify(fixture.toString('base64'))+')',60000);
    const sound=Buffer.from(await(await fetch(new URL(exports.withAudio,'http://127.0.0.1:3210'))).arrayBuffer());
    const muted=Buffer.from(await(await fetch(new URL(exports.muted,'http://127.0.0.1:3210'))).arrayBuffer());
    if(!audioHelpers.hasAudio(sound)||audioHelpers.hasAudio(muted))throw Error('Audio checkbox did not control the exported track');
    const file=path.join(audioDir,'export.mp4');fs.writeFileSync(file,sound);const pcm=audioHelpers.decodeAudio(binary,file);
    const peak=audioHelpers.rms(pcm,.45);if(peak<3000||audioHelpers.rms(pcm,.1)>200||Math.abs(pcm.length/16000-1)>.1)throw Error('Exported audio is silent, out of sync, or has wrong duration');
    console.log('Audio export verified: enabled by default, AAC audio decodes, 2x tempo stays aligned, mute removes audio, MP4 player has sound controls. RMS='+peak.toFixed(1));
   }finally{fs.rmSync(audioDir,{recursive:true,force:true});}
   const screenshots=await evaluate('('+require('./screenshot-smoke.cjs').screenshotSmoke.toString()+')('+JSON.stringify(require('../test/screenshot-fixtures.json'))+')',90000);
   fs.writeFileSync(path.join('dist','screenshot-smoke.png'),Buffer.from(screenshots.png.split(',')[1],'base64'));
   console.log('Screenshot import verified: offline bundled OCR, compact PNG, Russian vertical JPEG, gross payout, multiple trades, crop, repeat generation including changed amounts, automatic account selection, selected card and separate history.');
   const poList=await evaluate('('+require('./po-screenshots-smoke.cjs').poScreenshotsSmoke.toString()+')('+JSON.stringify(require('../test/screenshot-fixtures.json'))+')',90000);
   fs.writeFileSync(path.join('dist','po-list-smoke.png'),Buffer.from(poList.png.split(',')[1],'base64'));
   console.log('PO screenshot list verified: multiple rows, zero payout, one-click selected card, corrections, persistent list and shared preview.');
   const aggregate=await evaluate('('+require('./summary-smoke.cjs').summarySmoke.toString()+')()',90000);
   for(const render of aggregate.rendered)fs.writeFileSync(path.join('dist','aggregate-'+render.format+'-smoke.png'),Buffer.from(render.png.split(',')[1],'base64'));
   console.log('Aggregate cards verified: all 12 pairs, Unicode phrase, bounds in both formats, saved cards, separate statistics, OBS replay and seekable MP4.');
   console.log('Windows renderer: visible update button, manual form, expiration, saved history and PNG verified.');
  }finally{ws.close();}
  const {token}=await(await fetch('http://127.0.0.1:3210/api/session')).json();
  const open=fetch('http://127.0.0.1:3210/pocket/open',{method:'POST',headers:{'Content-Type':'application/json','X-Pnl-Token':token},body:'{}'}).catch(()=>null);
  let pocketReady=false,last;
  for(let n=0;n<70;n++){
   const h=await(await fetch('http://127.0.0.1:3210/api/health')).json();last=h.pocket;
   if(last?.pageReady){pocketReady=true;break;}
   await new Promise(r=>setTimeout(r,500));
  }
  if(!pocketReady)throw Error('Pocket login page not visible: '+(last?.error||last?.message||'unknown'));
  await open;
  console.log('Windows app, publisher and visible public Pocket login page verified. No account login or trade access tested.');
 }finally{if(child.pid)try{execFileSync('taskkill',['/PID',String(child.pid),'/T','/F'],{stdio:'ignore'});}catch{}}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
