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
 // Each form owns its own draft. Only a successful creation consumes it.
 class ChartControl{
  constructor(el,onFrame=null){
   this.el=el;this.pending=null;this.loading=null;this.creating=false;
   this.motion=new ChartArt.Motion(onFrame||(()=>this.drawDraft()));
   el.innerHTML='<div class="chart-row">'+
    '<button class="chart-add" type="button"><svg aria-hidden="true" width="21" height="17" viewBox="0 0 21 17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M1 14 7 8 11 11 19 3M14 3H19V8"/></svg><span>Добавить график</span></button>'+
    '<input type="file" class="chart-file" hidden accept="image/png,image/jpeg,image/webp,image/bmp">'+
    '<span class="chart-side"></span><button type="button" class="chart-remove" hidden>Убрать</button></div>'+
    '<canvas class="chart-draft" width="488" height="180" aria-label="График для карточки" hidden></canvas>'+
    '<p class="chart-help"></p><p class="chart-status" role="status"></p>';
   el.tabIndex=0;el.setAttribute('role','group');el.setAttribute('aria-label','График из скриншота');
   for(const name of ['add','file','side','remove','help','status','draft'])this[name]=el.querySelector('.chart-'+name);
   this.example=!!onFrame;
   this.add.onclick=()=>this.file.click();
   this.file.onchange=()=>{const file=this.file.files[0];this.file.value='';if(file)this.change(file);};
   this.remove.onclick=()=>this.change(null);
   el.addEventListener('dragover',e=>{e.preventDefault();el.classList.add('over');});
   el.addEventListener('dragleave',()=>el.classList.remove('over'));
   el.addEventListener('drop',e=>{e.preventDefault();el.classList.remove('over');if(e.dataTransfer.files[0])this.change(e.dataTransfer.files[0]);});
   el.addEventListener('paste',e=>{
    const f=[...e.clipboardData.items].find(i=>i.type.startsWith('image/'))?.getAsFile();
    if(f){e.preventDefault();this.change(f);}
   });
   this.sync();
  }
  drawDraft(){
   const ctx=this.draft.getContext('2d'),{width,height}=this.draft;ctx.clearRect(0,0,width,height);
   if(this.pending)ChartArt.draw(ctx,this.pending,{x:0,y:0,width,height},this.motion.progress);
  }
  sync(){
   const chart=this.pending;
   this.add.querySelector('span').textContent=chart?'Заменить график':'Добавить график';
   this.remove.hidden=!chart;
   this.side.textContent=chart?(chart.direction==='long'?'● Long':'● Short'):'Необязательно';
   this.side.className='chart-side '+(chart?.direction||'');
   this.draft.hidden=this.example||!chart;
   for(const b of [this.add,this.file,this.remove])b.disabled=!!this.loading||this.creating;
   this.help.textContent=chart?(this.example?'График добавлен.':this.el.id==='po-chart'?'График добавится к выбранной сделке.':'График появится при создании этой карточки.'):'Перетащи скрин графика сюда или вставь через Ctrl + V.';
  }
  async change(file){
   if(this.loading||this.creating)return;
   this.status.textContent=file?'Читаю график…':'';
   this.loading=file?read(file):Promise.resolve(null);this.sync();
   try{
    this.pending=await this.loading;
    this.status.textContent='';this.motion.start(this.pending);
   }catch(e){this.status.textContent=e.message;}
   finally{this.loading=null;this.sync();}
  }
  async create(send){
   if(this.creating)throw Error('Карточка уже создаётся.');
   this.creating=true;this.sync();
   try{
    // A quick click on Create while the bitmap decodes must still include it.
    if(this.loading)await this.loading;
    const result=await send(this.pending);
    if(!result.duplicate){this.motion.stop();this.pending=null;this.status.textContent='';}
    return result;
   }finally{this.creating=false;this.sync();}
  }
 }
 root.ChartControl=ChartControl;
})(globalThis);
