'use strict';
// Encode in the installed app, then seek through the completed MP4 before playback.
async function videoSmoke(){
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 async function until(fn){for(let n=0;n<400;n++){if(fn())return;await wait(100);}throw Error('Video UI timeout: '+document.getElementById('video-status').textContent);}
 const $=id=>document.getElementById(id),downloads=[],originalClick=HTMLAnchorElement.prototype.click;
 HTMLAnchorElement.prototype.click=function(){if(this.download.startsWith('MaxOnly-')){downloads.push({url:this.href,name:this.download});return;}return originalClick.call(this);};
 const results=[];
 try{
  $('background-toggle').click();if(!background.element.paused)throw Error('Background pause failed');
  $('background-seek').value='750';$('background-seek').dispatchEvent(new Event('input'));await until(()=>!background.element.seeking);
  if(Math.abs(background.element.currentTime-background.element.duration*.75)>.1)throw Error('Background scrubber failed');
  $('background-toggle').click();await until(()=>!background.element.paused);
  $('video-duration').value='30';$('download-video').click();await wait(300);$('cancel-video').click();await until(()=>!videoExport.busy);await wait(300);
  if(downloads.length||!$('video-status').textContent.includes('отменён'))throw Error('Cancelled export produced a download');
  for(const [format,speed] of [['story',1],['wide',2],['wide',0.5]]){
   if(settings.format!==format){$('format').value=format;$('settings-form').requestSubmit();await until(()=>settings.format===format&&$('card').height===(format==='story'?1920:630));}
   $('video-speed').value=String(speed);$('video-speed').dispatchEvent(new Event('input'));
   if(background.element.playbackRate!==speed)throw Error('Preview speed did not change');
   const snapshot={...settings,...captionOptions(),avatar,backgroundMedia:background.element};
   $('video-duration').value='source';const started=performance.now();$('download-video').click();await until(()=>!videoExport.busy);
   const saved=downloads.at(-1);if(downloads.length!==results.length+1||!saved)throw Error('No MP4 download: '+$('video-status').textContent);
   const response=await fetch(saved.url);
   if(response.headers.get('content-disposition')!=='inline; filename="'+saved.name+'"')throw Error('Server overrode the MP4 download name');
   if(downloads.slice(0,-1).some(d=>d.name===saved.name))throw Error('Duplicate MP4 export name');
   const bytes=new Uint8Array(await response.arrayBuffer());
   if(String.fromCharCode(...bytes.slice(4,8))!=='ftyp'||bytes.length<10000||!saved.name.endsWith('.mp4'))throw Error('Not an MP4 file');
   const boxes=[];for(let at=0;at+8<=bytes.length;){const size=new DataView(bytes.buffer).getUint32(at);if(size<8)throw Error('Invalid MP4 box');boxes.push(String.fromCharCode(...bytes.slice(at+4,at+8)));at+=size;}
   if(boxes.includes('moof')||boxes.indexOf('moov')>boxes.indexOf('mdat'))throw Error('MP4 is fragmented or lacks fast-start index');
   if($('export-preview').hidden||!$('export-preview').controls)throw Error('Finished video player missing');
   const decoded=document.createElement('video');decoded.muted=true;decoded.playsInline=true;
   try{
    await new Promise((resolve,reject)=>{decoded.onloadeddata=resolve;decoded.onerror=()=>reject(Error('Exported MP4 cannot be decoded'));decoded.src=saved.url;});
    const w=format==='story'?1080:1200,h=format==='story'?1920:630,expected=2/speed;
    if(decoded.videoWidth!==w||decoded.videoHeight!==h)throw Error('Wrong MP4 size');
    if(!Number.isFinite(decoded.duration)||Math.abs(decoded.duration-expected)>.1)throw Error('MP4 duration is not known before playback or speed is wrong: '+decoded.duration);
    async function seek(time){await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('MP4 is not seekable')),5000);decoded.onseeked=()=>{clearTimeout(timer);resolve();};decoded.currentTime=time;});if(Math.abs(decoded.currentTime-time)>.05)throw Error('Seek position differs');}
    const sample=document.createElement('canvas');sample.width=w;sample.height=h;const ctx=sample.getContext('2d');
    const pixels=()=>{ctx.drawImage(decoded,0,0);return ctx.getImageData(w-50,Math.round(h/2),32,32).data;};
    await seek(expected*.1);const first=pixels();await seek(expected*.7);const second=pixels();
    const change=first.reduce((n,value,i)=>n+Math.abs(value-second[i]),0);if(change<1000)throw Error('Seeked frames are frozen: '+change);
    const profit=ctx.getImageData(format==='story'?90:70,format==='story'?780:290,1,1).data;
    if(profit[1]<180||profit[0]<100||profit[2]>160)throw Error('Profit card not composited');
    const reference=document.createElement('canvas'),box=PnlCard.render(reference,selected,snapshot).caption;
    const caption=ctx.getImageData(Math.floor(box.x),Math.floor(box.y),Math.ceil(box.width),Math.ceil(box.height)).data;
    let white=0;for(let i=0;i<caption.length;i+=4)if(caption[i]>190&&caption[i+1]>190&&caption[i+2]>190)white++;if(white<30)throw Error('Moved caption missing');
    await seek(expected*.15);await decoded.play();await until(()=>decoded.ended);
    results.push({format,speed,duration:decoded.duration,bytes:bytes.length,seekForward:true,seekBack:true,movingPixels:change,elapsedMs:Math.round(performance.now()-started)});
   }finally{decoded.pause();decoded.removeAttribute('src');decoded.load();}
  }
  const names=[];
  for(let i=0;i<2;i++){
   const before=downloads.length;
   $('download').click();await until(()=>downloads.length===before+1);
   names.push(downloads.at(-1).name);
  }
  if(names[0]===names[1]||names.some(n=>!n.endsWith('.png')))throw Error('Expected two distinct PNG filenames');
  return results;
 }finally{HTMLAnchorElement.prototype.click=originalClick;}
}
module.exports={videoSmoke};
