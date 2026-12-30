'use strict';
(function(root){
 const SPEEDS=[0.5,1,1.5,2];
 function secondsFor(choice,video,speed=1){
  if(!SPEEDS.includes(speed))throw Error('Выбери скорость из списка.');
  const seconds=choice==='source'?(video?video.duration/speed:8):Number(choice);
  if(choice!=='source'&&![8,15,30].includes(seconds))throw Error('Выбери длительность видео из списка.');
  if(!Number.isFinite(seconds)||seconds<0.05||seconds>600)throw Error('Длина ролика должна быть от 0,05 секунды до 10 минут. Выбери 8, 15 или 30 секунд.');
  return seconds;
 }
 const aborted=()=>new DOMException('Экспорт отменён.','AbortError');
 async function request(url,{signal,token,data,method='GET'}={}){
  const response=await fetch(url,{method,signal,headers:data?{'Content-Type':'application/json','X-Pnl-Token':token}:{},body:data?JSON.stringify(data):undefined});
  const result=await response.json();if(!response.ok)throw Error(result.error||'Ошибка экспорта видео.');return result;
 }
 function pause(ms,signal){return new Promise((resolve,reject)=>{const done=()=>{signal?.removeEventListener('abort',cancel);resolve();},cancel=()=>{clearTimeout(timer);signal?.removeEventListener('abort',cancel);reject(aborted());};const timer=setTimeout(done,ms);signal?.addEventListener('abort',cancel,{once:true});if(signal?.aborted)cancel();});}
 // Only encode the small transparent chart region for the opening seconds.
 // FFmpeg holds its final frame for the rest of the clip.
 async function chartFrames(chart,box,seconds,signal){
  const {x,y,width,height}=box,canvas=document.createElement('canvas'),frames=[];
  canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext('2d'),last=Math.min(Math.round(ChartArt.duration*30),Math.floor(seconds*30*.8),Math.ceil(seconds*30)-1);
  for(let i=0;i<=last;i++){
   if(signal?.aborted)throw aborted();
   ctx.clearRect(0,0,width,height);
   ChartArt.draw(ctx,chart,{x:0,y:0,width,height},last?i/last:1);
   frames.push(canvas.toDataURL('image/png'));
   if(i%5===4)await pause(0,signal);
  }
  return {x,y,width,height,frames};
 }
 async function exportCard({trade,options,duration='source',speed=1,keepAudio=true,signal,onProgress=()=>{}}){
  if(signal?.aborted)throw aborted();
  if(location.protocol==='file:')throw Error('Для MP4 открой генератор через приложение или локальную панель.');
  const media=options.backgroundMedia,isVideo=options.theme==='custom'&&media?.tagName==='VIDEO';
  if(options.theme==='custom'&&!media)throw Error('Дождись загрузки своего фона.');
  const seconds=secondsFor(duration,isVideo?media:null,speed),canvas=document.createElement('canvas');
  const render=exportLayer=>{const {caption:box,chartBox}=root.PnlCard.render(canvas,trade,{...options,captionProgress:1,exportLayer});return {png:canvas.toDataURL('image/png'),box,chartBox};};
  const {png:foreground,chartBox}=render('foreground'),caption=options.caption?.trim()?render('caption'):{png:null,box:null};
  let backgroundId=null,background=null;
  if(isVideo){const url=new URL(media.currentSrc||media.src,location.href),m=/^\/background\/([a-f0-9]{64})$/.exec(url.pathname);if(url.origin!==location.origin||!m)throw Error('Сначала загрузи видеофон в приложение.');backgroundId=m[1];}
  else background=render('background').png;
  const width=canvas.width,height=canvas.height,captionOffset=caption.box?Math.max(0,Math.min(height>1000?20:8,height-16-caption.box.y-caption.box.height)):0;
  const payload={width,height,seconds,speed,keepAudio,foreground,caption:caption.png,backgroundId,background,captionAnimation:options.captionAnimation==='none'?'none':'fade',captionOffset};
  if(chartBox)payload.chart=await chartFrames(options.chart,chartBox,seconds,signal);
  let id=null,token=null,completed=false;
  try{
   ({token}=await request('/api/session',{signal}));
   if(signal?.aborted)throw aborted();
   // Receive the id even if the user cancels this POST, so the encoder can be stopped.
   let job=await request('/video-export',{method:'POST',token,data:payload});id=job.id;
   while(true){
    if(signal?.aborted)throw aborted();
    onProgress({percent:job.percent,seconds,elapsed:job.percent/100*seconds});
    if(job.status==='done'){completed=true;return {url:job.url,filename:job.filename,extension:'mp4',mimeType:'video/mp4',width,height,seconds,keepAudio:isVideo&&keepAudio};}
    if(job.status==='cancelled')throw aborted();if(job.status==='failed')throw Error(job.error);
    await pause(120,signal);job=await request('/video-export/'+id,{signal});
   }
  }finally{if(id&&!completed)await request('/video-export/'+id+'/cancel',{method:'POST',token,data:{}}).catch(()=>{});}
 }
 class VideoExportControl{
  constructor({getInput,available=true}){
   this.getInput=getInput;this.available=available;this.busy=false;this.controller=null;
   for(const [key,id] of Object.entries({button:'download-video',duration:'video-duration',speed:'video-speed',audio:'video-audio',cancel:'cancel-video',progress:'video-progress',status:'video-status',preview:'export-preview'}))this[key]=document.getElementById(id);
   this.button.addEventListener('click',()=>this.run());this.cancel.addEventListener('click',()=>this.controller?.abort());this.update();
  }
  setAvailable(value){this.available=value;this.update();}
  update(){this.button.disabled=this.busy||!this.available;this.duration.disabled=this.busy;this.speed.disabled=this.busy;this.audio.disabled=this.busy;this.cancel.hidden=!this.busy;}
  async run(){
   if(this.busy||!this.available)return;
   this.busy=true;this.controller=new AbortController();this.progress.hidden=false;this.progress.value=0;this.status.textContent='Подготавливаю MP4…';this.update();
   try{
    const output=await exportCard({...this.getInput(),duration:this.duration.value,speed:Number(this.speed.value),keepAudio:this.audio.checked,signal:this.controller.signal,onProgress:p=>{this.progress.value=p.percent;this.status.textContent=`Собираю MP4: ${Math.floor(p.percent)}% · длина ролика ${p.seconds.toFixed(1)} сек.`;}});
    const a=document.createElement('a');a.href=output.url;a.download=output.filename;a.click();
    this.preview.src=output.url;this.preview.hidden=false;this.preview.load();
    this.status.textContent=`MP4 готов · ${output.width} × ${output.height} · ${output.seconds.toFixed(1)} сек. ${output.keepAudio?'Звук добавлен, если он есть в исходнике.':'Без звука.'} Ниже можно посмотреть и перемотать.`;
   }catch(e){this.status.textContent=e.name==='AbortError'?'Экспорт отменён.':e.message;}
   finally{this.busy=false;this.controller=null;this.progress.hidden=true;this.update();}
  }
 }
 class BackgroundTransport{
  constructor(background){
   this.background=background;this.media=null;this.seeking=false;
   this.container=document.getElementById('background-transport');this.seek=document.getElementById('background-seek');this.time=document.getElementById('background-time');this.toggle=document.getElementById('background-toggle');this.speed=document.getElementById('video-speed');
   this.sync=event=>{this.update();if(event?.type==='seeked')background.onFrame();};this.speed.addEventListener('input',()=>{if(this.media)this.media.playbackRate=Number(this.speed.value);});
   this.toggle.addEventListener('click',async()=>{if(!this.media)return;if(this.media.paused){try{await background.play();}catch(e){this.time.textContent=e.message;}}else background.stop();this.update();});
   this.seek.addEventListener('input',()=>{if(this.media&&Number.isFinite(this.media.duration)){this.media.currentTime=Number(this.seek.value)/1000*this.media.duration;this.update();}});
   this.update();
  }
  update(){
   const next=this.background.element?.tagName==='VIDEO'?this.background.element:null;
   if(next!==this.media){if(this.media)for(const e of ['timeupdate','seeked','play','pause'])this.media.removeEventListener(e,this.sync);this.media=next;if(next){next.playbackRate=Number(this.speed.value);for(const e of ['timeupdate','seeked','play','pause'])next.addEventListener(e,this.sync);}}
   if(this.container.hidden!==!next)this.container.hidden=!next;
   if(!next)return;
   const label=next.paused?'Воспроизвести':'Пауза';
   if(this.toggle.textContent!==label)this.toggle.textContent=label;
   const disabled=!Number.isFinite(next.duration)||next.duration<=0;
   if(this.seek.disabled!==disabled)this.seek.disabled=disabled;
   const position=disabled?0:Math.round(next.currentTime/next.duration*1000);
   if(this.seek.valueAsNumber!==position)this.seek.value=position;
   const time=`${next.currentTime.toFixed(1)} / ${Number.isFinite(next.duration)?next.duration.toFixed(1):'—'} сек.`;
   if(this.time.textContent!==time)this.time.textContent=time;
  }
 }
 const api={exportCard,secondsFor};
 if(typeof module==='object'&&module.exports)module.exports=api;
 else{root.PnlVideo=api;root.VideoExportControl=VideoExportControl;root.BackgroundTransport=BackgroundTransport;}
})(typeof window==='object'?window:globalThis);
