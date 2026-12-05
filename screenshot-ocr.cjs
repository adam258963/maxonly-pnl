'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {randomUUID,createHash}=require('node:crypto'),{Worker}=require('node:worker_threads');
const LIMIT=20*1024*1024;
function fail(status,message){return Object.assign(Error(message),{status});}
function validatePng(png){
 if(png.length<33||png.length>LIMIT||!png.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))||png.toString('ascii',12,16)!=='IHDR')throw fail(400,'Не удалось прочитать изображение. Выбери PNG, JPG, WebP или BMP.');
 const w=png.readUInt32BE(16),h=png.readUInt32BE(20);
 if(w<16||h<16||w>6000||h>6000||w*h>16000000)throw fail(400,'Слишком большой или маленький скриншот. Обрежь область со сделкой.');
}
function createScreenshotOcr(){
 const jobs=new Map();let active=null,disposed=false;
 function view(job){return {id:job.id,state:job.state,progress:job.progress,error:job.error,...(job.result||{})};}
 function get(id){const j=jobs.get(id);if(!j)throw fail(404,'Распознавание больше недоступно. Загрузи скриншот снова.');return j;}
 function cleanup(job){clearTimeout(job.timer);if(job.dir){fs.rmSync(job.dir,{recursive:true,force:true});job.dir=null;}if(active===job)active=null;}
 async function stop(job,state,error){if(job.state!=='running')return;job.state=state;job.error=error;await job.worker?.terminate();cleanup(job);}
 function start(png){
  if(disposed)throw fail(503,'Приложение закрывается.');
  validatePng(png);if(active)throw fail(409,'Дождись распознавания или нажми «Отменить».');
  for(const [id,j]of jobs)if(Date.now()-j.created>15*60000||jobs.size>=4)jobs.delete(id);
  const job={id:randomUUID(),hash:createHash('sha256').update(png).digest('hex'),state:'running',progress:5,created:Date.now(),dir:fs.mkdtempSync(path.join(os.tmpdir(),'maxonly-ocr-'))};
  jobs.set(job.id,job);active=job;
  try{
   for(const lang of ['eng','rus'])fs.copyFileSync(path.join(path.dirname(require.resolve('@tesseract.js-data/'+lang)),'4.0.0_best_int',lang+'.traineddata.gz'),path.join(job.dir,lang+'.traineddata.gz'));
   const filename=path.join(__dirname,'screenshot-worker.cjs').replace(/app\.asar([\\/])/,'app.asar.unpacked$1');
   job.worker=new Worker(filename,{workerData:{png,langDir:job.dir}});
   job.worker.on('message',m=>{if(job.state!=='running')return;if(m.error){void stop(job,'error','Не удалось распознать изображение. Попробуй более чёткий скриншот.');}else if(m.result){job.result=m.result;job.state='done';job.progress=100;}else if(m.progress)job.progress=Math.max(job.progress,m.progress);});
   job.worker.on('error',()=>{void stop(job,'error','Ошибка распознавания. Попробуй загрузить скриншот ещё раз.');});
   job.worker.on('exit',()=>{if(job.state==='running'){job.state='error';job.error='Распознавание прервалось. Загрузи скриншот снова.';}cleanup(job);});
   job.timer=setTimeout(()=>void stop(job,'error','Распознавание заняло слишком долго. Обрежь изображение до нужной сделки.'),90000);job.timer.unref();
  }catch(e){job.state='error';cleanup(job);throw fail(500,'Не удалось запустить распознавание. Переустанови последнюю версию приложения.');}
  return view(job);
 }
 return {start,get:id=>view(get(id)),completed(id){const j=get(id);if(j.state!=='done')throw fail(409,'Сначала дождись распознавания.');return j;},async cancel(id){const j=get(id);await stop(j,'cancelled');return view(j);},dispose(){disposed=true;for(const j of jobs.values())void stop(j,'cancelled');jobs.clear();}};
}
module.exports={createScreenshotOcr,validatePng,LIMIT};
