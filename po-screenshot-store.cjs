'use strict';
const fs=require('node:fs'),path=require('node:path'),{randomUUID}=require('node:crypto');
const uuid=/^[a-f0-9-]{36}$/;
const fail=message=>Object.assign(Error(message),{status:400});
function cleanRow(row){
 if(!row||!uuid.test(row.id)||typeof row.pair!=='string'||row.pair.length>48||![row.stake,row.total].every(v=>v===null||(Number.isSafeInteger(v)&&v>=0))||![null,'USD','RUB'].includes(row.currency)||!(row.expiration===null||/^[SMHD][1-9]\d{0,5}$/.test(row.expiration)))throw fail('Не удалось прочитать список. Загрузи скриншот снова.');
 return {id:row.id,pair:row.pair,stake:row.stake,total:row.total,currency:row.currency,expiration:row.expiration,warnings:Array.isArray(row.warnings)?row.warnings.filter(v=>typeof v==='string').slice(0,10).map(v=>v.slice(0,300)):[]};
}
function createPoScreenshotStore(dataDir){
 const file=path.join(dataDir,'po-screenshot-list.json');let batch=null,error=null;
 function clean(value){
  if(!value||value.version!==1||!uuid.test(value.id)||!['real','demo','test'].includes(value.account)||typeof value.filename!=='string'||value.filename.length>160||!Array.isArray(value.rows)||value.rows.length<1||value.rows.length>100)throw fail('Не удалось прочитать список. Загрузи скриншот снова.');
  const rows=value.rows.map(cleanRow);if(new Set(rows.map(r=>r.id)).size!==rows.length)throw fail('В списке повторяются строки. Загрузи скриншот снова.');
  return {version:1,id:value.id,account:value.account,filename:value.filename,rows};
 }
 if(fs.existsSync(file))try{batch=clean(JSON.parse(fs.readFileSync(file,'utf8')));}catch{error='Не удалось открыть сохранённый список. Загрузи скриншот истории снова.';}
 function save(value){const next=clean(value),tmp=file+'.tmp';fs.writeFileSync(tmp,JSON.stringify(next),{mode:0o600});fs.renameSync(tmp,file);batch=next;error=null;return structuredClone(batch);}
 function locate(batchId,rowId){if(!batch||batch.id!==batchId)throw fail('Список обновился. Открой «Сделки с PO» заново.');const row=batch.rows.find(r=>r.id===rowId);if(!row)throw fail('Сделка не найдена в списке.');return row;}
 return {
  get:()=>({batch:batch?structuredClone(batch):null,error}),
  stage(job,filename,account){
   if(typeof filename!=='string'||filename.length>160||!['real','demo','test'].includes(account))throw fail('Выбери скриншот и счёт.');
   const accounts=[...new Set(job.result.drafts.map(d=>d.account).filter(Boolean))];
   return save({version:1,id:randomUUID(),filename,account:accounts.length===1?accounts[0]:account,rows:job.result.drafts.map(d=>({id:randomUUID(),pair:d.pair,stake:d.stake,total:d.total,currency:d.currency,expiration:d.expiration,warnings:d.warnings}))});
  },
  row:(batchId,rowId)=>structuredClone(locate(batchId,rowId)),
  remember(batchId,rowId,trade){locate(batchId,rowId);return save({...batch,account:trade.account,rows:batch.rows.map(r=>r.id===rowId?{...r,pair:trade.pair,stake:trade.stake,total:trade.total,currency:trade.currency,expiration:trade.expiration||null,warnings:[]}:r)});}
 };
}
module.exports={createPoScreenshotStore};
