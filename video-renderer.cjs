'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {randomUUID}=require('node:crypto'),{spawn}=require('node:child_process');
const {detect}=require('./background-store.cjs');
const ExportName=require('./export-name.js');
const SPEEDS=[0.5,1,1.5,2],MAX_SECONDS=600,MAX_BYTES=512*1024*1024;
function bad(message,status=400){return Object.assign(Error(message),{status});}
function ffmpegPath(){
 try{return require('ffmpeg-static').replace(/app\.asar([\\/])/,'app.asar.unpacked$1');}
 catch{return null;}
}
function png(value,width,height){
 if(typeof value!=='string'||value.length>12*1024*1024||!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(value))throw bad('Не удалось подготовить слои карточки.');
 const bytes=Buffer.from(value.slice(22),'base64');
 if(bytes.length<33||detect(bytes)!=='image/png'||bytes.toString('ascii',12,16)!=='IHDR'||bytes.readUInt32BE(16)!==width||bytes.readUInt32BE(20)!==height)throw bad('Размер слоёв карточки не совпадает.');
 return bytes;
}
function validate(input,dataDir){
 if(!input||![[1200,630],[1080,1920]].some(([w,h])=>input.width===w&&input.height===h)||!SPEEDS.includes(input.speed)||!Number.isFinite(input.seconds)||input.seconds<0.05||input.seconds>MAX_SECONDS||!['none','fade'].includes(input.captionAnimation))throw bad('Проверь размер, скорость и длительность ролика (до 10 минут).');
 if(input.keepAudio!==undefined&&typeof input.keepAudio!=='boolean')throw bad('Некорректная настройка звука.');
 const {width,height}=input,layers={foreground:png(input.foreground,width,height)};
 if(input.caption!==null)layers.caption=png(input.caption,width,height);
 let source=null;
 if(input.backgroundId!==null&&input.backgroundId!==undefined){
  if(typeof input.backgroundId!=='string'||! /^[a-f0-9]{64}$/.test(input.backgroundId))throw bad('Некорректный видеофон.');
  source=path.join(dataDir,'backgrounds',input.backgroundId);
  if(!fs.existsSync(source))throw bad('Видеофон не найден. Загрузи файл заново.');
  const head=Buffer.alloc(32),fd=fs.openSync(source,'r');try{fs.readSync(fd,head,0,32,0);}finally{fs.closeSync(fd);}
  if(!detect(head)?.startsWith('video/'))throw bad('Нужен сохранённый MP4 или WebM.');
 }else layers.background=png(input.background,width,height);
 const offset=Number(input.captionOffset??0);if(!Number.isFinite(offset)||offset<0||offset>20)throw bad('Некорректное положение подписи.');
 let chart=null;
 if(input.chart!=null){
  const {x,y,width:w,height:h,frames}=input.chart;
  if(![x,y,w,h].every(Number.isInteger)||x<0||y<0||w<1||h<1||w>1000||h>400||x+w>width||y+h>height||!Array.isArray(frames)||!frames.length||frames.length>67)throw bad('Некорректная анимация графика.');
  frames.forEach((frame,i)=>{layers['chart-'+String(i).padStart(3,'0')]=png(frame,w,h);});
  chart={x,y};
 }
 return {width,height,seconds:input.seconds,speed:input.speed,keepAudio:input.keepAudio??true,captionAnimation:input.captionAnimation,captionOffset:offset,layers,source,chart};
}
function argumentsFor(job,dir){
 const {width:w,height:h,speed,seconds,source,keepAudio,captionAnimation,captionOffset}=job;
 const workers=Math.max(1,Math.min(6,os.availableParallelism()-1));
 const args=['-hide_banner','-nostdin','-loglevel','error','-y','-filter_complex_threads',workers>2?'2':'1'];
 const still=name=>args.push('-framerate','30','-i',path.join(dir,name+'.png'));
 if(source)args.push('-stream_loop','-1','-protocol_whitelist','file,pipe','-i',source);
 else still('background');
 still('foreground');
 const caption=!!job.layers.caption;
 if(caption)still('caption');
 if(job.chart)args.push('-framerate','30','-start_number','0','-i',path.join(dir,'chart-%03d.png'));
 // Decode each still image once. Clone the composed base for static
 // backgrounds and let overlay hold completed animations until the end.
 const resize=`scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},setsar=1`;
 const video=speed>1?'fps=30,'+resize:resize;
 const filters=[source?`[0:v]setpts=(PTS-STARTPTS)/${speed},${video},drawbox=color=black@0.52:t=fill${speed>1?'':',fps=30'}[bg]`:'[0:v]setpts=PTS-STARTPTS,setsar=1[bg]'];
 const hold=':eof_action=repeat:repeatlast=1:format=auto';
 let base='[bg][1:v]overlay=0:0'+hold;
 if(!source){
  if(!job.chart&&!caption)base+=',format=yuv420p';
  base+=',tpad=stop_mode=clone:stop=-1,setpts=N/(30*TB)';
 }
 filters.push(base+'[base]');
 let layer='[base]';
 if(job.chart){
  filters.push(`[base][${caption?3:2}:v]overlay=${job.chart.x}:${job.chart.y}${hold}[traced]`);
  layer='[traced]';
 }
 if(caption&&captionAnimation==='fade'){
  // One extra fully visible frame after the 0.2 s delay and 1 s fade.
  filters.push('[2:v]format=rgba,tpad=stop_mode=clone:stop=37,setpts=N/(30*TB),fade=t=in:st=0.2:d=1:alpha=1[caption]');
  filters.push(`${layer}[caption]overlay=x=0:y='${captionOffset}*pow(1-clip(t-0.2,0,1),3)'${hold},format=yuv420p[out]`);
 }else if(caption)filters.push(layer+'[2:v]overlay=0:0'+hold+',format=yuv420p[out]');
 else filters.push(layer+'format=yuv420p[out]');
 args.push('-filter_complex',filters.join(';'),'-map','[out]');
 // Optional mapping keeps videos without audio valid. Pad timeline gaps before
 // tempo adjustment; the output -t bounds both audio and the looping video.
 if(source&&keepAudio)args.push('-map','0:a:0?','-af',`aresample=async=1:first_pts=0,atempo=${speed},apad`,'-c:a','aac','-b:a','192k','-ar','48000');
 else args.push('-an');
 args.push('-t',String(seconds),'-c:v','libx264','-preset','veryfast','-crf','20','-threads',String(workers),'-pix_fmt','yuv420p','-r','30','-g','30','-movflags','+faststart','-video_track_timescale','90000','-progress','pipe:1','-nostats',path.join(dir,'video.mp4'));
 return args;
}
function createVideoRenderer({dataDir,binary=ffmpegPath()}={}){
 const jobs=new Map();let active=null,disposed=false;
 const info=j=>({id:j.id,filename:j.filename,status:j.status,percent:j.percent,error:j.error,seconds:j.seconds,width:j.width,height:j.height,url:j.status==='done'?`/video-export/${j.id}/video.mp4`:null});
 function get(id){const j=jobs.get(id);if(!j)throw bad('Экспорт не найден. Создай видео заново.',404);return info(j);}
 function cancel(id){
  const j=jobs.get(id);if(!j)throw bad('Экспорт не найден.',404);
  if(j.cancellation)return j.cancellation;
  if(j.status!=='rendering')return Promise.resolve(info(j));
  j.status='cancelled';const child=j.child;if(!child)return Promise.resolve(info(j));
  // Keep the UI busy until the encoder has actually stopped. Some encoders
  // ignore a graceful termination while decoding; force a stop in that case.
  j.cancellation=new Promise(resolve=>{const timer=setTimeout(()=>child.kill('SIGKILL'),2000);timer.unref();child.once('close',()=>{clearTimeout(timer);resolve(info(j));});child.kill();});
  return j.cancellation;
 }
 function start(input){
  if(disposed)throw bad('Приложение закрывается.',503);
  if(active)throw bad('Дождись завершения текущего экспорта или отмени его.',409);
  if(!binary||!fs.existsSync(binary))throw bad('Видеомодуль не найден. Установи последнюю версию приложения.',503);
  const config=validate(input,dataDir),id=randomUUID(),dir=fs.mkdtempSync(path.join(os.tmpdir(),'maxonly-video-'));
  try{for(const [name,bytes] of Object.entries(config.layers))fs.writeFileSync(path.join(dir,name+'.png'),bytes);}catch(e){fs.rmSync(dir,{recursive:true,force:true});throw e;}
  const j={id,dir,filename:ExportName.create('mp4',new Date(),id),status:'rendering',percent:0,seconds:config.seconds,width:config.width,height:config.height,error:null,child:null};jobs.set(id,j);active=id;
  const child=spawn(binary,argumentsFor(config,dir),{windowsHide:true,stdio:['ignore','pipe','pipe']});j.child=child;
  let stderr='',stdout='',finished=false;
  const finish=(code,error)=>{
   if(finished)return;finished=true;clearTimeout(j.timeout);clearInterval(j.sizeGuard);j.child=null;if(active===id)active=null;
   if(j.status!=='cancelled'){
    if(!error&&code===0&&fs.existsSync(path.join(dir,'video.mp4'))&&fs.statSync(path.join(dir,'video.mp4')).size>100){j.status='done';j.percent=100;}
    else{j.status='failed';j.error=j.error||'Не удалось собрать MP4. Выбери другой видеофон или меньшую длительность.';console.error('Video export failed:',error?.message||stderr.slice(-2000));}
   }
   if(j.status!=='done')fs.rmSync(dir,{recursive:true,force:true,maxRetries:3});
   else for(const name of Object.keys(config.layers))fs.rmSync(path.join(dir,name+'.png'),{force:true});
   j.expiry=setTimeout(()=>{fs.rmSync(dir,{recursive:true,force:true,maxRetries:3});jobs.delete(id);},30*60*1000);j.expiry.unref();
   if(disposed){clearTimeout(j.expiry);fs.rmSync(dir,{recursive:true,force:true,maxRetries:3});jobs.delete(id);}
  };
  child.stdout.on('data',data=>{stdout+=data.toString();const lines=stdout.split('\n');stdout=lines.pop().slice(-1024);for(const line of lines){const m=/^out_time_us=(\d+)/.exec(line);if(m)j.percent=Math.max(j.percent,Math.min(99,Number(m[1])/1000000/config.seconds*100));}});
  child.stderr.on('data',data=>{stderr=(stderr+data.toString()).slice(-4000);});
  child.once('error',error=>finish(null,error));child.once('close',code=>finish(code));
  j.timeout=setTimeout(()=>{j.error='Экспорт занял слишком много времени. Выбери более короткий ролик.';child.kill();},Math.max(120000,config.seconds*10000));j.timeout.unref();
  j.sizeGuard=setInterval(()=>{try{if(fs.statSync(path.join(dir,'video.mp4')).size>MAX_BYTES){j.error='Видео больше 512 МБ. Выбери меньшую длительность.';child.kill();}}catch{}},1000);j.sizeGuard.unref();
  return info(j);
 }
 function serve(req,res,id){
  const j=jobs.get(id);if(!j||j.status!=='done')throw bad('Видео ещё не готово или уже удалено. Создай его заново.',404);
  const file=path.join(j.dir,'video.mp4'),size=fs.statSync(file).size;let start=0,end=size-1,status=200;
  if(req.headers.range){const m=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range);if(!m||(!m[1]&&!m[2])){res.writeHead(416,{'Content-Range':`bytes */${size}`});return res.end();}if(!m[1]){const n=Number(m[2]);start=n>0?Math.max(0,size-n):size;}else{start=Number(m[1]);if(m[2])end=Math.min(size-1,Number(m[2]));}if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>=size||start>end){res.writeHead(416,{'Content-Range':`bytes */${size}`});return res.end();}status=206;}
  const headers={'Content-Type':'video/mp4','Content-Length':end-start+1,'Accept-Ranges':'bytes','Cache-Control':'no-store','Content-Disposition':`inline; filename="${j.filename}"`};if(status===206)headers['Content-Range']=`bytes ${start}-${end}/${size}`;res.writeHead(status,headers);if(req.method==='HEAD')return res.end();
  const stream=fs.createReadStream(file,{start,end});stream.on('error',()=>res.destroy());res.on('close',()=>stream.destroy());stream.pipe(res);
 }
 function dispose(){disposed=true;for(const j of jobs.values()){clearTimeout(j.expiry);if(j.child)cancel(j.id);else{fs.rmSync(j.dir,{recursive:true,force:true,maxRetries:3});jobs.delete(j.id);}}}
 return {start,get,cancel,serve,dispose};
}
module.exports={createVideoRenderer,validate,argumentsFor,ffmpegPath,SPEEDS};
