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
 const child=spawn(path.join(root,'MaxOnly-PnL.exe'),[],{stdio:'ignore'});
 let childError;child.on('error',e=>childError=e);
 try{
  let ok=false;
  for(let n=0;n<40;n++){
   if(childError)throw childError;
   if(child.exitCode!==null)throw Error('Packaged app exited before becoming ready');
   try{
    const h=await(await fetch('http://127.0.0.1:3210/api/health',{signal:AbortSignal.timeout(1000)})).json();
    if(h.version!==require('../package.json').version)throw Error('Wrong app version');
    for(const page of ['/','/panel.js','/card.js','/overlay.html','/overlay.js']){
     const r=await fetch('http://127.0.0.1:3210'+page);if(!r.ok)throw Error('Missing '+page);
    }
    ok=true;break;
   }catch{}
   await new Promise(r=>setTimeout(r,500));
  }
  if(!ok)throw Error('Packaged app did not serve its panel');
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
