'use strict';
(function(root){
 const MAX_BYTES=512*1024*1024;
 function recordingType(Recorder){
  if(!Recorder?.isTypeSupported)throw Error('Экспорт видео недоступен. Обнови приложение или открой панель в Chrome.');
  for(const mime of ['video/mp4;codecs=avc1.42002a','video/mp4','video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm']){
   if(Recorder.isTypeSupported(mime))return mime;
  }
  throw Error('В этой версии браузера нет подходящего кодека для записи видео.');
 }
 function extension(mime){
  if(/^video\/mp4(?:;|$)/i.test(mime))return 'mp4';
  if(/^video\/webm(?:;|$)/i.test(mime))return 'webm';
  throw Error('Неизвестный формат записанного видео.');
 }
 function secondsFor(choice,video){
  if(choice==='source'){
   if(!video)return 8;
   if(!Number.isFinite(video.duration)||video.duration<=0)throw Error('Не удалось определить длину фона. Выбери 8, 15 или 30 секунд.');
   return video.duration;
  }
  const seconds=Number(choice);
  if(![8,15,30].includes(seconds))throw Error('Выбери длительность видео из списка.');
  return seconds;
 }
 const aborted=()=>new DOMException('Экспорт отменён.','AbortError');
 function copyImage(element){
  if(!element)return null;
  const c=document.createElement('canvas');c.width=element.naturalWidth||element.width;c.height=element.naturalHeight||element.height;
  c.getContext('2d').drawImage(element,0,0);return c;
 }
 function loadVideo(video,url,signal){
  return new Promise((resolve,reject)=>{
   const cleanup=()=>{clearTimeout(timer);video.removeEventListener('loadeddata',loaded);video.removeEventListener('error',failed);signal?.removeEventListener('abort',cancel);};
   const loaded=()=>{cleanup();resolve();},failed=()=>{cleanup();reject(Error('Не удалось загрузить видеофон для экспорта. Выбери файл заново.'));},cancel=()=>{cleanup();reject(aborted());};
   const timer=setTimeout(failed,15000);
   video.addEventListener('loadeddata',loaded,{once:true});video.addEventListener('error',failed,{once:true});signal?.addEventListener('abort',cancel,{once:true});
   if(signal?.aborted)return cancel();video.src=url;video.load();
  });
 }
 async function exportCard({trade,options,duration='source',signal,onProgress=()=>{}}){
  if(signal?.aborted)throw aborted();
  const mime=recordingType(root.MediaRecorder),canvas=document.createElement('canvas');
  if(!canvas.captureStream)throw Error('В этой версии браузера нет записи карточки в видео.');
  if(document.hidden)throw Error('Открой окно приложения для экспорта видео.');
  // Freeze both data and media at the click; editing the preview cannot alter this clip.
  const {avatar,backgroundMedia,...style}=options;
  const frozen={...JSON.parse(JSON.stringify(style)),avatar:copyImage(avatar)},closedTrade=JSON.parse(JSON.stringify(trade));
  let video=null,stream=null,recorder=null;
  try{
   if(style.theme==='custom'){
    if(!backgroundMedia)throw Error('Дождись загрузки своего фона и повтори экспорт.');
    if(backgroundMedia.tagName==='VIDEO'){
     video=document.createElement('video');video.muted=true;video.defaultMuted=true;video.playsInline=true;video.preload='auto';video.loop=duration!=='source';
     await loadVideo(video,backgroundMedia.currentSrc||backgroundMedia.src,signal);frozen.backgroundMedia=video;
    }else frozen.backgroundMedia=copyImage(backgroundMedia);
   }
   if(signal?.aborted)throw aborted();
   if(document.hidden)throw Error('Открой окно приложения и повтори экспорт видео.');
   const seconds=secondsFor(duration,video);
   const render=elapsed=>{const fraction=Math.max(0,Math.min(1,(elapsed-0.2)));root.PnlCard.render(canvas,closedTrade,{...frozen,captionProgress:1-Math.pow(1-fraction,3)});};
   render(0);stream=canvas.captureStream(30);
   recorder=new root.MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:canvas.height>1000?10000000:6000000});
   const actualMime=recorder.mimeType||mime,ext=extension(actualMime);
   const blob=await new Promise((resolve,reject)=>{
    let timer=null,watchdog=null,finishTimer=null,playTimer=null,stopping=false,settled=false,error=null,bytes=0,start=0,lastVideoTime=-1,lastAdvance=0;
    const chunks=[];
    const cleanup=()=>{clearInterval(timer);clearTimeout(watchdog);clearTimeout(finishTimer);clearTimeout(playTimer);signal?.removeEventListener('abort',cancel);document.removeEventListener('visibilitychange',visibility);if(video){video.onended=null;video.onerror=null;}};
    const settle=()=>{if(settled)return;settled=true;cleanup();if(error)return reject(error);if(!bytes)return reject(Error('Видео получилось пустым. Повтори экспорт.'));resolve(new Blob(chunks,{type:actualMime}));};
    const stop=failure=>{
     if(settled)return;
     if(failure)error=failure;
     if(stopping)return;stopping=true;clearInterval(timer);video?.pause();
     watchdog=setTimeout(()=>{error=error||Error('Не удалось завершить запись видео. Повтори экспорт.');settle();},10000);
     try{if(recorder.state!=='inactive')recorder.stop();else settle();}catch(e){error=e;settle();}
    };
    const cancel=()=>stop(aborted());
    const visibility=()=>{if(document.hidden)stop(Error('Экспорт остановлен: окно приложения было скрыто. Оставь его открытым до завершения.'));};
    const complete=()=>{if(stopping||finishTimer)return;render(seconds);finishTimer=setTimeout(()=>stop(),80);};
    recorder.ondataavailable=event=>{if(settled||!event.data.size)return;chunks.push(event.data);bytes+=event.data.size;if(bytes>MAX_BYTES)stop(Error('Ролик превышает 512 МБ. Выбери более короткую длительность.'));};
    recorder.onerror=()=>stop(Error('Кодек не смог записать видео. Попробуй горизонтальный размер или более короткий ролик.'));
    recorder.onstop=settle;
    signal?.addEventListener('abort',cancel,{once:true});document.addEventListener('visibilitychange',visibility);
    if(video){video.onended=complete;video.onerror=()=>stop(Error('Видеофон перестал воспроизводиться. Экспорт отменён.'));}
    if(signal?.aborted)return cancel();
    (async()=>{
     try{
      recorder.start(1000);if(video){playTimer=setTimeout(()=>stop(Error('Видеофон не начал воспроизведение. Выбери файл заново.')),10000);await video.play();clearTimeout(playTimer);}if(stopping)return;
      start=performance.now();lastAdvance=start;onProgress({elapsed:0,seconds,percent:0});
      timer=setInterval(()=>{
       try{
        const now=performance.now(),elapsed=(now-start)/1000;
        if(video){if(video.currentTime!==lastVideoTime){lastVideoTime=video.currentTime;lastAdvance=now;}else if(now-lastAdvance>10000)throw Error('Видеофон завис. Экспорт отменён; выбери файл заново.');}
        render(Math.min(elapsed,seconds));onProgress({elapsed:Math.min(elapsed,seconds),seconds,percent:Math.min(99,elapsed/seconds*100)});
        if((!video||duration!=='source')&&elapsed>=seconds)complete();
        if(video&&duration==='source'&&elapsed>seconds+15)throw Error('Видеофон не завершился вовремя. Выбери фиксированную длину ролика.');
       }catch(e){stop(e);}
      },1000/30);
     }catch(e){stop(e);}
    })();
   });
   onProgress({elapsed:seconds,seconds,percent:100});
   return {blob,extension:ext,mimeType:actualMime,width:canvas.width,height:canvas.height,seconds};
  }finally{
   if(recorder){recorder.ondataavailable=recorder.onstop=recorder.onerror=null;if(recorder.state!=='inactive')try{recorder.stop();}catch{}}
   stream?.getTracks().forEach(track=>track.stop());
   if(video){video.pause();video.removeAttribute('src');video.load();}
  }
 }
 class VideoExportControl{
  constructor({getInput,available=true}){
   this.getInput=getInput;this.available=available;this.busy=false;this.controller=null;
   this.button=document.getElementById('download-video');this.duration=document.getElementById('video-duration');this.cancel=document.getElementById('cancel-video');this.progress=document.getElementById('video-progress');this.status=document.getElementById('video-status');
   this.button.addEventListener('click',()=>this.run());this.cancel.addEventListener('click',()=>this.controller?.abort());this.update();
  }
  setAvailable(value){this.available=value;this.update();}
  update(){this.button.disabled=this.busy||!this.available;this.duration.disabled=this.busy;this.cancel.hidden=!this.busy;}
  async run(){
   if(this.busy||!this.available)return;
   this.busy=true;this.controller=new AbortController();this.progress.hidden=false;this.progress.value=0;this.status.textContent='Подготавливаю видео…';this.update();
   try{
    const input=this.getInput();
    const output=await exportCard({...input,duration:this.duration.value,signal:this.controller.signal,onProgress:p=>{this.progress.value=p.percent;this.status.textContent=`Записываю видео: ${Math.floor(p.percent)}% · ${Math.floor(p.elapsed)} / ${Math.ceil(p.seconds)} сек. Оставь окно открытым.`;}});
    const url=URL.createObjectURL(output.blob),a=document.createElement('a');a.href=url;a.download=`MaxOnly-${output.width}x${output.height}-${Date.now()}.${output.extension}`;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
    this.status.textContent=`Видео ${output.extension.toUpperCase()} подготовлено · ${output.width} × ${output.height} · без звука.`;
   }catch(e){this.status.textContent=e.name==='AbortError'?'Экспорт отменён.':e.message;}
   finally{this.busy=false;this.controller=null;this.progress.hidden=true;this.update();}
  }
 }
 const api={exportCard,recordingType,extension,secondsFor};
 if(typeof module==='object'&&module.exports)module.exports=api;
 else{root.PnlVideo=api;root.VideoExportControl=VideoExportControl;}
})(typeof window==='object'?window:globalThis);
