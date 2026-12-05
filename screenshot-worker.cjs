'use strict';
const {parentPort,workerData}=require('node:worker_threads');
const {createWorker}=require('tesseract.js');
const {parseText,readingOrder}=require('./screenshot-parser.cjs');
(async()=>{
 let worker;
 try{
  worker=await createWorker('eng+rus',1,{langPath:workerData.langDir,cacheMethod:'none',errorHandler:e=>{parentPort.postMessage({error:String(e)});},logger:m=>{
   if(m.status==='recognizing text')parentPort.postMessage({progress:Math.round(20+m.progress*75)});
  }});
  await worker.setParameters({tessedit_pageseg_mode:'11',preserve_interword_spaces:'1'});
  const {data}=await worker.recognize(Buffer.from(workerData.png),{}, {text:true,blocks:true});
  const text=readingOrder(data),drafts=parseText(text);
  if(data.confidence<65)for(const d of drafts)d.warnings.unshift('Текст распознан неуверенно. Особенно внимательно сверь цифры.');
  parentPort.postMessage({result:{text:text.slice(0,15000),drafts,confidence:data.confidence}});
 }catch(e){parentPort.postMessage({error:e.message||String(e)});}
 finally{await worker?.terminate();parentPort.close();}
})();
