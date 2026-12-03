'use strict';
// Real encoder + decoder in packaged Windows Chromium. Synthetic TEST data only.
async function videoSmoke(){
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 async function until(fn){for(let n=0;n<200;n++){if(fn())return;await wait(100);}throw Error('Video UI timeout: '+document.getElementById('video-status').textContent);}
 const $=id=>document.getElementById(id),downloads=[],blobs=new Map();
 // connect-src deliberately excludes blob:. Retain the actual generated Blob
 // instead of weakening app CSP just to fetch it from the test harness.
 const originalCreateURL=URL.createObjectURL;
 URL.createObjectURL=function(blob){const url=originalCreateURL.call(URL,blob);blobs.set(url,blob);return url;};
 const originalClick=HTMLAnchorElement.prototype.click;
 HTMLAnchorElement.prototype.click=function(){if(this.download.startsWith('MaxOnly-')){downloads.push({url:this.href,name:this.download});return;}return originalClick.call(this);};
 const results=[];
 try{
  // Cancel through the actual button, then retry with a complete portrait video.
  $('video-duration').value='30';$('download-video').click();await wait(300);$('cancel-video').click();await until(()=>!videoExport.busy);
  if(downloads.length||!$('video-status').textContent.includes('отменён'))throw Error('Cancelled export produced a download');
  for(const format of ['story','wide']){
   if(settings.format!==format){$('format').value=format;$('settings-form').requestSubmit();await until(()=>settings.format===format&&$('card').height===(format==='story'?1920:630));}
   const snapshot={...settings,...captionOptions(),avatar,backgroundMedia:background.element};
   $('video-duration').value='source';$('download-video').click();await until(()=>!videoExport.busy);
   const saved=downloads.at(-1);if(downloads.length!==results.length+1||!saved)throw Error('No video download: '+$('video-status').textContent);
   const blob=blobs.get(saved.url),head=new Uint8Array(await blob.slice(0,16).arrayBuffer());
   const mp4=String.fromCharCode(...head.slice(4,8))==='ftyp',webm=head[0]===0x1a&&head[1]===0x45&&head[2]===0xdf&&head[3]===0xa3;
   if(!mp4&&!webm||blob.size<10000||!saved.name.endsWith(mp4?'.mp4':'.webm'))throw Error('Downloaded file is not a correctly named encoded video');
   const decoded=document.createElement('video');decoded.muted=true;decoded.playsInline=true;
   try{
    await new Promise((resolve,reject)=>{decoded.onloadeddata=resolve;decoded.onerror=()=>reject(Error('Exported video cannot be decoded'));decoded.src=saved.url;});
    const w=format==='story'?1080:1200,h=format==='story'?1920:630;if(decoded.videoWidth!==w||decoded.videoHeight!==h)throw Error('Video dimensions differ from selected card');
    const sample=document.createElement('canvas');sample.width=w;sample.height=h;const ctx=sample.getContext('2d');
    const backgroundPixels=()=>{ctx.drawImage(decoded,0,0);return ctx.getImageData(w-50,Math.round(h/2),32,32).data;};
    await decoded.play();await wait(200);const first=backgroundPixels();await wait(650);const second=backgroundPixels();
    const change=first.reduce((n,value,i)=>n+Math.abs(value-second[i]),0);if(change<1000)throw Error('Exported video contains a frozen background: '+change);
    const profit=ctx.getImageData(format==='story'?90:70,format==='story'?780:290,1,1).data;
    if(profit[1]<180||profit[0]<100||profit[2]>160)throw Error('Profit card was not composited over the video');
    const reference=document.createElement('canvas'),box=PnlCard.render(reference,selected,snapshot).caption;
    const pixels=ctx.getImageData(Math.floor(box.x),Math.floor(box.y),Math.ceil(box.width),Math.ceil(box.height)).data;
    let white=0;for(let i=0;i<pixels.length;i+=4)if(pixels[i]>190&&pixels[i+1]>190&&pixels[i+2]>190)white++;
    if(white<30)throw Error('Moved caption missing from exported video');
    await until(()=>decoded.ended);if(decoded.currentTime<1||decoded.currentTime>4)throw Error('Video did not preserve source length: '+decoded.currentTime);
    results.push({format,container:mp4?'MP4':'WebM',bytes:blob.size,width:w,height:h,duration:decoded.currentTime,movingPixels:change});
   }finally{decoded.pause();decoded.removeAttribute('src');decoded.load();}
  }
  return results;
 }finally{HTMLAnchorElement.prototype.click=originalClick;URL.createObjectURL=originalCreateURL;}
}
module.exports={videoSmoke};
