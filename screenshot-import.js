'use strict';
(function(){
class ScreenshotImport{
 constructor({request,onSaved}){
  this.request=request;this.onSaved=onSaved;this.generation=0;this.job=null;this.drafts=[];this.index=0;this.crop=null;this.bitmap=null;
  this.el=id=>document.getElementById('screenshot-'+id);
  this.el('upload').onclick=()=>this.el('file').click();
  this.el('file').onchange=()=>{const file=this.el('file').files[0];if(file)this.load(file);this.el('file').value='';};
  const drop=this.el('drop');
  drop.addEventListener('dragover',e=>{e.preventDefault();drop.classList.add('dragover');});
  drop.addEventListener('dragleave',()=>drop.classList.remove('dragover'));
  drop.addEventListener('drop',e=>{e.preventDefault();drop.classList.remove('dragover');if(!this.busy&&e.dataTransfer.files[0])this.load(e.dataTransfer.files[0]);});
  drop.addEventListener('paste',e=>{const file=[...e.clipboardData.items].find(i=>i.type.startsWith('image/'))?.getAsFile();if(file&&!this.busy){e.preventDefault();this.load(file);}});
  this.el('cancel').onclick=()=>this.cancel();
  this.el('recognize').onclick=()=>this.recognize();
  this.el('reset-crop').onclick=()=>{this.crop=null;this.draw();};
  this.el('candidate').onchange=()=>{this.remember();this.index=Number(this.el('candidate').value);this.fill();};
  this.el('form').onsubmit=e=>{e.preventDefault();this.save();};
  const canvas=this.el('image');let start=null;
  const point=e=>{const r=canvas.getBoundingClientRect();return {x:Math.max(0,Math.min(canvas.width,(e.clientX-r.left)*canvas.width/r.width)),y:Math.max(0,Math.min(canvas.height,(e.clientY-r.top)*canvas.height/r.height))};};
  canvas.onpointerdown=e=>{if(this.busy||!this.bitmap||e.button!==0)return;e.preventDefault();start=point(e);canvas.setPointerCapture(e.pointerId);};
  canvas.onpointermove=e=>{if(!start)return;const p=point(e);this.crop={x:Math.min(start.x,p.x),y:Math.min(start.y,p.y),width:Math.abs(p.x-start.x),height:Math.abs(p.y-start.y)};this.draw();};
  const end=()=>{if(!start)return;start=null;if(!this.crop||this.crop.width<16||this.crop.height<16)this.crop=null;this.draw();};
  canvas.onpointerup=end;canvas.onpointercancel=end;canvas.onlostpointercapture=end;
 }
 message(text,error=false){this.el('status').textContent=text;this.el('status').classList.toggle('error',error);}
 setBusy(value){this.busy=value;for(const id of ['upload','file','recognize','reset-crop'])this.el(id).disabled=value;this.el('cancel').hidden=!value;this.el('progress').hidden=!value;}
 draw(){
  if(!this.bitmap)return;const c=this.el('image'),ctx=c.getContext('2d');ctx.clearRect(0,0,c.width,c.height);ctx.drawImage(this.bitmap,0,0,c.width,c.height);
  if(this.crop){const r=this.crop;ctx.fillStyle='rgba(0,0,0,.5)';ctx.beginPath();ctx.rect(0,0,c.width,c.height);ctx.rect(r.x,r.y,r.width,r.height);ctx.fill('evenodd');ctx.strokeStyle='#b0fa69';ctx.lineWidth=Math.max(2,c.width/400);ctx.strokeRect(r.x,r.y,r.width,r.height);}
  this.el('recognize').textContent=this.crop?'Распознать область':'Распознать заново';this.el('reset-crop').hidden=!this.crop;
 }
 async load(file){
  if(this.busy)return;this.setBusy(true);this.el('review').hidden=true;this.message('Открываю скриншот…');const generation=++this.generation;
  try{
   if(!['image/png','image/jpeg','image/webp','image/bmp'].includes(file.type)||file.size>20*1024*1024)throw Error('Выбери PNG, JPG, WebP или BMP до 20 МБ.');
   const bitmap=await createImageBitmap(file);if(generation!==this.generation){bitmap.close();return;}
   if(bitmap.width<16||bitmap.height<16||bitmap.width*bitmap.height>40000000){bitmap.close();throw Error('Изображение слишком большое или маленькое. Обрежь область со сделкой.');}
   this.bitmap?.close();this.bitmap=bitmap;this.crop=null;
   const c=this.el('image'),scale=Math.min(1,2400/bitmap.width,4000/bitmap.height);c.width=Math.round(bitmap.width*scale);c.height=Math.round(bitmap.height*scale);
   this.draw();this.el('workspace').hidden=false;this.el('review').hidden=true;this.el('filename').textContent=file.name;
   this.setBusy(false);await this.recognize();
  }catch(e){if(generation===this.generation){this.setBusy(false);this.message(e.message,true);}}
 }
 async cancel(){++this.generation;const id=this.job;this.job=null;this.setBusy(false);this.message('Распознавание отменено.');if(id)try{await this.request('/screenshot/'+id+'/cancel',{method:'POST',data:{}});}catch{} }
 async recognize(){
  if(this.busy||!this.bitmap)return;const generation=++this.generation;this.setBusy(true);this.el('review').hidden=true;this.el('progress').value=0;this.message('Распознаю текст на этом компьютере…');
  try{
   const preview=this.el('image'),r=this.crop||{x:0,y:0,width:preview.width,height:preview.height};
   const ratio=this.bitmap.width/preview.width,sw=r.width*ratio,sh=r.height*ratio;
   const scale=Math.min(2,3000/sw,4000/sh,Math.sqrt(10000000/(sw*sh))),c=document.createElement('canvas');c.width=Math.max(16,Math.round(sw*scale));c.height=Math.max(16,Math.round(sh*scale));
   const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(this.bitmap,r.x*ratio,r.y*ratio,sw,sh,0,0,c.width,c.height);
   const png=await new Promise(resolve=>c.toBlob(resolve,'image/png'));if(!png)throw Error('Не удалось прочитать скриншот.');if(generation!==this.generation)return;
   let job=await this.request('/screenshot/recognize',{method:'POST',raw:png,type:'image/png'});
   if(generation!==this.generation){await this.request('/screenshot/'+job.id+'/cancel',{method:'POST',data:{}});return;}
   this.job=job.id;
   while(job.state==='running'){
    this.el('progress').value=job.progress;await new Promise(resolve=>setTimeout(resolve,300));if(generation!==this.generation)return;
    job=await this.request('/screenshot/'+job.id);
   }
   if(generation!==this.generation)return;
   if(job.state!=='done')throw Error(job.error||'Распознавание отменено.');
   this.drafts=job.drafts;this.index=0;this.el('candidate').replaceChildren();
   this.drafts.forEach((d,i)=>{const option=document.createElement('option');option.value=i;option.textContent=(i+1)+'. '+(d.pair||'Пара не определена')+(d.total!==null?' · выплата '+(d.total/100).toFixed(2)+' '+(d.currency||''):'');this.el('candidate').append(option);});
   this.el('candidate-label').hidden=this.drafts.length<2;this.el('raw').textContent=job.text||'Текст не найден.';this.el('review').hidden=false;this.fill();this.message('Готово. Проверь поля и нажми «Создать карточку».');
  }catch(e){if(generation===this.generation)this.message(e.message,true);}
  finally{if(generation===this.generation)this.setBusy(false);}
 }
 remember(){const d=this.drafts[this.index];if(!d)return;d.edited=Object.fromEntries(['pair','stake','total','account','currency','expiration','unit'].map(k=>[k,this.el(k).value]));}
 fill(){
  const d=this.drafts[this.index],expiry=/^([SMHD])(\d+)$/.exec(d.expiration||'');
  const values=d.edited||{pair:d.pair,stake:d.stake===null?'':(d.stake/100).toFixed(2),total:d.total===null?'':(d.total/100).toFixed(2),account:d.account||'',currency:d.currency||'',expiration:expiry?.[2]||'',unit:expiry?.[1]||'S'};
  for(const [k,v]of Object.entries(values))this.el(k).value=v;
  this.el('warnings').textContent=d.warnings.join(' ');this.el('net').textContent=d.net===null?'':'Чистая прибыль на скриншоте: '+(d.net/100).toFixed(2)+' '+(d.currency||'')+'. На карточке крупно будет полная выплата.';
 }
 async save(){
  const button=this.el('save');button.disabled=true;
  try{
   const cents=id=>{const value=this.el(id).value;if(!/^\d+(?:\.\d{1,2})?$/.test(value))throw Error('Введи суммы с точностью до копеек/центов.');const [whole,fraction='']=value.split('.');return Number(whole)*100+Number(fraction.padEnd(2,'0'));};
   const data={jobId:this.job,index:this.index,account:this.el('account').value,pair:this.el('pair').value.trim().toUpperCase(),currency:this.el('currency').value,stake:cents('stake'),total:cents('total')};
   if(this.el('expiration').value)data.expiration=this.el('unit').value+this.el('expiration').value;
   const result=await this.request('/screenshot-trade',{method:'POST',data});await this.onSaved(result.trade);
   this.message(result.duplicate?'Эта сделка уже есть в истории. Открыта её карточка.':'Карточка создана. Можно скачать PNG, видео или показать в OBS.');
  }catch(e){this.message(e.message,true);}finally{button.disabled=false;}
 }
}
window.ScreenshotImport=ScreenshotImport;
})();
