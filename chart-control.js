'use strict';
(function(root){
 async function read(file){
  if(!file||!['image/png','image/jpeg','image/webp','image/bmp'].includes(file.type)||file.size>20*1024*1024)throw Error('Выбери скриншот PNG, JPG, WebP или BMP до 20 МБ.');
  let bitmap;
  try{bitmap=await createImageBitmap(file);}catch{throw Error('Не удалось открыть скриншот. Попробуй PNG или JPG.');}
  try{
   const c=document.createElement('canvas'),s=Math.min(1,1800/Math.max(bitmap.width,bitmap.height));
   c.width=Math.max(1,Math.round(bitmap.width*s));c.height=Math.max(1,Math.round(bitmap.height*s));
   const ctx=c.getContext('2d');ctx.drawImage(bitmap,0,0,c.width,c.height);
   return ChartTrace.trace(ctx.getImageData(0,0,c.width,c.height));
  }finally{bitmap.close();}
 }
 class ChartControl{
  constructor({getId,onFrame,save}){
   this.getId=getId;this.save=save;this.charts={};this.pending=null;this.busy=false;this.creating=false;
   this.motion=new ChartArt.Motion(()=>{if(this.target())onFrame();else this.drawDraft();});
   this.el=document.getElementById('chart-controls');
   this.el.innerHTML='<div class="chart-row">'+
    '<button id="chart-add" type="button"><svg aria-hidden="true" width="21" height="17" viewBox="0 0 21 17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M1 14 7 8 11 11 19 3M14 3H19V8"/></svg><span>Добавить график</span></button>'+
    '<input type="file" id="chart-file" hidden accept="image/png,image/jpeg,image/webp,image/bmp">'+
    '<select id="chart-target" aria-label="К какой карточке прикрепить график"><option value="current">Эта карточка</option><option value="next">Следующая карточка</option></select>'+
    '<span id="chart-side" hidden></span><button type="button" id="chart-replay" hidden>↻ Повторить</button><button type="button" id="chart-remove" hidden>Убрать</button></div>'+
    '<canvas id="chart-draft" width="488" height="208" aria-label="График для следующей карточки" hidden></canvas>'+
    '<p id="chart-help"></p><p id="chart-status" role="status"></p>';
   this.el.tabIndex=0;this.el.setAttribute('role','group');this.el.setAttribute('aria-label','График из скриншота');
   const el=id=>this.el.querySelector('#chart-'+id);
   for(const name of ['add','file','side','replay','remove','help','status','draft'])this[name]=el(name);
   this.select=el('target');this.select.hidden=!save;
   this.add.onclick=()=>this.file.click();
   this.file.onchange=()=>{const file=this.file.files[0];this.file.value='';if(file)this.change(file);};
   this.remove.onclick=()=>this.change(null);
   this.replay.onclick=()=>this.motion.start(this.active());
   this.select.onchange=()=>{this.status.textContent='';this.motion.stop();this.sync();onFrame();};
   this.el.addEventListener('dragover',e=>{e.preventDefault();this.el.classList.add('over');});
   this.el.addEventListener('dragleave',()=>this.el.classList.remove('over'));
   this.el.addEventListener('drop',e=>{e.preventDefault();this.el.classList.remove('over');if(e.dataTransfer.files[0])this.change(e.dataTransfer.files[0]);});
   this.el.addEventListener('paste',e=>{
    const f=[...e.clipboardData.items].find(i=>i.type.startsWith('image/'))?.getAsFile();
    if(f){e.preventDefault();this.change(f);}
   });
   this.sync();
  }
  target(){return this.select.value==='next'?null:this.getId();}
  active(){const id=this.target();return id?this.charts[id]:this.pending;}
  options(id){return {chart:this.charts[id]||null,chartProgress:this.target()===id?this.motion.progress:1};}
  drawDraft(){
   const ctx=this.draft.getContext('2d');ctx.clearRect(0,0,488,208);
   if(this.pending)ChartArt.draw(ctx,this.pending,{x:0,y:0,width:488,height:208},this.motion.progress);
  }
  sync(){
   const id=this.getId();
   if(!id)this.select.value='next';
   this.select.disabled=!id||this.busy||this.creating;
   const chart=this.active(),next=!this.target();
   this.add.querySelector('span').textContent=chart?'Заменить график':'Добавить график';
   this.side.hidden=this.replay.hidden=this.remove.hidden=!chart;
   this.side.textContent=chart?.direction==='long'?'● Long':'● Short';
   this.side.className=chart?.direction||'';
   this.draft.hidden=!next||!chart;
   if(!this.draft.hidden)this.drawDraft();
   for(const b of [this.add,this.file,this.replay,this.remove])b.disabled=this.busy||this.creating;
   this.help.textContent=chart?(next?'График добавится один раз при создании следующей карточки.':'В видео и OBS линия рисуется плавно. В PNG видна целиком.'):'Перетащи скрин графика сюда или нажми здесь и вставь через Ctrl + V.';
   if(!next&&this.pending)this.help.textContent+=' Для следующей карточки уже выбран график.';
  }
  open(){
   this.select.value=this.getId()?'current':'next';this.status.textContent='';
   this.sync();this.motion.start(this.active());
  }
  async change(file){
   if(this.busy||this.creating)return;
   const id=this.target();this.busy=true;this.sync();this.status.textContent=file?'Читаю график…':'';
   try{
    const chart=file?await read(file):null;
    if(id!==this.target())return;
    if(id){
     if(this.save)await this.save(id,chart);
     if(chart)this.charts[id]=chart;else delete this.charts[id];
    }else this.pending=chart;
    this.status.textContent='';
    if(this.target()===id)this.motion.start(chart);
   }catch(e){this.status.textContent=e.message;}
   finally{this.busy=false;this.sync();}
  }
  async create(send){
   if(this.busy||this.creating)throw Error('Дождись сохранения графика или карточки.');
   this.creating=true;this.sync();
   try{
    const result=await send(this.pending);
    if(!result.duplicate)this.pending=null;
    return result;
   }finally{this.creating=false;this.sync();}
  }
 }
 root.ChartControl=ChartControl;
})(globalThis);
