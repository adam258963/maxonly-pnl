'use strict';
// Exercise the audio checkbox and export through the packaged app UI.
async function audioSmoke(base64){
 const $=id=>document.getElementById(id),wait=ms=>new Promise(r=>setTimeout(r,ms));
 async function until(fn){for(let n=0;n<300;n++){if(fn())return;await wait(100);}throw Error('Audio UI timeout: '+$('video-status').textContent);}
 if(!$('video-audio').checked)throw Error('Audio preservation must be enabled by default');
 const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0)),transfer=new DataTransfer();transfer.items.add(new File([bytes],'synthetic-tone.mp4',{type:'video/mp4'}));
 const upload=$('background-file');upload.files=transfer.files;upload.dispatchEvent(new Event('change'));await until(()=>!upload.disabled);
 if(!$('background-status').textContent.includes('сохранён'))throw Error('Audio source upload failed');
 const originalClick=HTMLAnchorElement.prototype.click,downloads=[];
 HTMLAnchorElement.prototype.click=function(){if(this.download.startsWith('MaxOnly-')){downloads.push(this.href);return;}return originalClick.call(this);};
 try{
  $('video-duration').value='source';$('video-speed').value='2';$('video-speed').dispatchEvent(new Event('input'));
  for(const enabled of [true,false]){
   $('video-audio').checked=enabled;$('download-video').click();if(!$('video-audio').disabled)throw Error('Audio option changed during export');await until(()=>!videoExport.busy);
   if(downloads.length!==(enabled?1:2))throw Error('Audio export failed: '+$('video-status').textContent);
   const player=$('export-preview');await until(()=>player.readyState>=1);
   if(player.muted||!player.controls||Math.abs(player.duration-1)>.1)throw Error('Finished MP4 player must allow audio and keep the correct duration');
  }
  return {withAudio:downloads[0],muted:downloads[1]};
 }finally{HTMLAnchorElement.prototype.click=originalClick;$('video-audio').checked=true;}
}
module.exports={audioSmoke};
