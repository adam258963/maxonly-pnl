'use strict';
(function(){
class PoScreenshotList{
 constructor({request,onCreated}){
  this.request=request;this.onCreated=onCreated;this.batch=null;this.busy=null;this.generation=0;this.job=null;this.imageURL=null;this.editing=null;
  this.el=id=>document.getElementById('po-'+id);
  this.el('upload').onclick=()=>this.el('file').click();
  this.el('file').onchange=()=>{const file=this.el('file').files[0];this.el('file').value='';if(file)void this.load(file);};
  const drop=this.el('drop');
  drop.addEventListener('dragover',e=>{e.preventDefault();drop.classList.add('dragover');});
  drop.addEventListener('dragleave',()=>drop.classList.remove('dragover'));
  drop.addEventListener('drop',e=>{e.preventDefault();drop.classList.remove('dragover');if(e.dataTransfer.files[0])void this.load(e.dataTransfer.files[0]);});
  drop.addEventListener('paste',e=>{const file=[...e.clipboardData.items].find(i=>i.type.startsWith('image/'))?.getAsFile();if(file){e.preventDefault();void this.load(file);}});
  this.el('cancel').onclick=()=>void this.cancel();
  this.el('edit-close').onclick=()=>this.el('edit').close();
  this.el('edit').addEventListener('cancel',e=>{if(this.busy)e.preventDefault();});
  this.el('edit-form').onsubmit=e=>{e.preventDefault();void this.submitEdit();};
  void this.restore();
 }
 message(text,error=false){this.el('status').textContent=text;this.el('status').classList.toggle('error',error);}
 setBusy(value){
  this.busy=value;
  for(const id of ['upload','file','account','edit-save','edit-close'])this.el(id).disabled=!!value;
  this.el('cancel').hidden=value!=='reading';this.el('progress').hidden=value!=='reading';
  this.el('rows').querySelectorAll('button').forEach(b=>b.disabled=!!value);
 }
 async restore(){
  const generation=this.generation;
  try{const result=await this.request('/api/po-screenshots');if(generation!==this.generation)return;this.batch=result.batch;if(this.batch)this.el('account').value=this.batch.account;this.render();if(result.error)this.message(result.error,true);}catch(e){this.message(e.message,true);}
 }
 render(){
  const body=this.el('rows');body.replaceChildren();this.el('empty').hidden=!!this.batch;this.el('list').hidden=!this.batch;
  if(!this.batch)return;
  this.el('list-caption').textContent=this.batch.filename+' · сделок: '+this.batch.rows.length;
  for(const row of this.batch.rows){
   const tr=document.createElement('tr');tr.dataset.id=row.id;
   const pair=document.createElement('td'),edit=document.createElement('button');edit.type='button';edit.className='po-pair';edit.textContent=(row.pair||'Указать пару')+' ✎';edit.setAttribute('aria-label','Изменить сделку '+(row.pair||''));edit.onclick=()=>this.openRow(row.id);pair.append(edit);
   const stake=document.createElement('small');stake.textContent=row.stake!==null&&row.currency?'Сумма сделки '+PnlCard.money(row.stake,row.currency):'Нужно уточнить сумму сделки';pair.append(stake);
   const total=document.createElement('td');total.className='po-payout';total.textContent=row.total!==null&&row.currency?PnlCard.money(row.total,row.currency):'Уточнить';
   const action=document.createElement('td'),plus=document.createElement('button');plus.type='button';plus.className='po-plus';plus.textContent='+';plus.title='Создать и показать карточку';plus.setAttribute('aria-label','Создать карточку '+(row.pair||'сделки'));plus.onclick=()=>void this.create(row.id);action.append(plus);
   tr.append(pair,total,action);body.append(tr);
  }
  this.setBusy(this.busy);
 }
 async load(file){
  if(this.busy)return;const generation=++this.generation;this.job=null;this.setBusy('reading');this.el('progress').value=0;this.message('Читаю сделки со скриншота…');let bitmap;
  try{
   if(!['image/png','image/jpeg','image/webp','image/bmp'].includes(file.type)||file.size>20*1024*1024)throw Error('Выбери PNG, JPG, WebP или BMP до 20 МБ.');
   bitmap=await createImageBitmap(file);if(generation!==this.generation)return;
   if(bitmap.width<16||bitmap.height<16||bitmap.width*bitmap.height>40000000)throw Error('Изображение слишком большое или маленькое. Обрежь область истории сделок.');
   const scale=Math.min(2,3000/bitmap.width,4000/bitmap.height,Math.sqrt(10000000/(bitmap.width*bitmap.height))),canvas=document.createElement('canvas');canvas.width=Math.max(16,Math.round(bitmap.width*scale));canvas.height=Math.max(16,Math.round(bitmap.height*scale));
   const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
   const png=await new Promise(r=>canvas.toBlob(r,'image/png'));if(!png)throw Error('Не удалось прочитать изображение.');if(generation!==this.generation)return;
   let job=await this.request('/screenshot/recognize',{method:'POST',raw:png,type:'image/png'});
   if(generation!==this.generation){await this.request('/screenshot/'+job.id+'/cancel',{method:'POST',data:{}});return;}
   this.job=job.id;
   while(job.state==='running'){
    this.el('progress').value=job.progress;await new Promise(r=>setTimeout(r,300));if(generation!==this.generation)return;job=await this.request('/screenshot/'+job.id);
   }
   if(generation!==this.generation)return;if(job.state!=='done')throw Error(job.error||'Распознавание отменено.');
   // Keep the parsed list on disk; creating a card later does not depend on the OCR job's lifetime.
   this.setBusy('saving');
   const result=await this.request('/po-screenshots',{method:'POST',data:{jobId:job.id,filename:file.name.slice(0,160),account:this.el('account').value}});
   this.batch=result.batch;this.el('account').value=this.batch.account;
   if(this.imageURL)URL.revokeObjectURL(this.imageURL);this.imageURL=URL.createObjectURL(file);this.el('image').src=this.imageURL;this.el('original').hidden=false;
   this.render();this.message('Сделок в списке: '+this.batch.rows.length+'. Нажми + у нужной сделки. Пару и суммы можно исправить нажатием на название.');
  }catch(e){if(generation===this.generation)this.message(e.message,true);}
  finally{bitmap?.close();if(generation===this.generation){this.job=null;this.setBusy(null);}}
 }
 async cancel(){
  if(this.busy!=='reading')return;++this.generation;const job=this.job;this.job=null;this.setBusy('saving');
  try{if(job)await this.request('/screenshot/'+job+'/cancel',{method:'POST',data:{}});}catch{}
  finally{this.setBusy(null);this.message('Распознавание отменено. Предыдущий список сохранён.');}
 }
 openRow(id){
  if(this.busy)return;const row=this.batch?.rows.find(r=>r.id===id);if(!row)return;this.editing=id;
  const expiry=/^([SMHD])(\d+)$/.exec(row.expiration||'');
  for(const [key,value]of Object.entries({pair:row.pair,currency:row.currency||'',stake:row.stake===null?'':(row.stake/100).toFixed(2),total:row.total===null?'':(row.total/100).toFixed(2),expiration:expiry?.[2]||'',unit:expiry?.[1]||'S'}))this.el('edit-'+key).value=value;
  this.el('edit-message').textContent=row.warnings.join(' ');this.el('edit').showModal();
 }
 complete(row){return row.pair.trim()&&row.currency&&Number.isSafeInteger(row.stake)&&row.stake>0&&Number.isSafeInteger(row.total)&&row.total>=0;}
 async submitEdit(){
  try{
   const cents=key=>{const s=this.el('edit-'+key).value;if(!/^\d+(?:\.\d{1,2})?$/.test(s))throw Error('Укажи суммы с точностью до копеек/центов.');const [whole,fraction='']=s.split('.');return Number(whole)*100+Number(fraction.padEnd(2,'0'));};
   const expiration=this.el('edit-expiration').value;
   await this.create(this.editing,{pair:this.el('edit-pair').value.trim().toUpperCase(),currency:this.el('edit-currency').value,stake:cents('stake'),total:cents('total'),expiration:expiration?this.el('edit-unit').value+expiration:null});
  }catch(e){this.el('edit-message').textContent=e.message;}
 }
 async create(id,fields){
  if(this.busy)return;const row=this.batch?.rows.find(r=>r.id===id);if(!row)return;
  if(!fields&&!this.complete(row)){this.openRow(id);return;}
  this.setBusy('creating');this.message('Создаю карточку…');
  try{
   const result=await this.request('/po-screenshots/card',{method:'POST',data:{batchId:this.batch.id,rowId:id,account:this.el('account').value,...(fields?{fields}:{})}});
   this.batch=result.batch;this.render();if(this.el('edit').open)this.el('edit').close();
   await this.onCreated(result.trade);this.el('rows').querySelectorAll('tr').forEach(tr=>tr.classList.toggle('selected',tr.dataset.id===id));
   this.message('Карточка готова. Можно скачать PNG или видео.');
  }catch(e){this.message(e.message,true);if(this.el('edit').open)this.el('edit-message').textContent=e.message;}
  finally{this.setBusy(null);}
 }
}
window.PoScreenshotList=PoScreenshotList;
})();
