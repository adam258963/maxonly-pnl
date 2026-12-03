'use strict';
(function(root){
 class BackgroundMedia{
  constructor({onFrame=()=>{},onError=()=>{}}={}){this.onFrame=onFrame;this.onError=onError;this.element=null;this.key='';this.generation=0;this.raf=0;this.ready=Promise.resolve();}
  stop(){cancelAnimationFrame(this.raf);this.raf=0;this.element?.pause?.();}
  dispose(){this.generation++;this.cancel?.();this.cancel=null;this.stop();const el=this.element;this.element=null;this.key='';if(el){el.onerror=null;if(el.tagName==='VIDEO'){el.removeAttribute('src');el.load();}}}
  animate(){cancelAnimationFrame(this.raf);let last=0;const tick=now=>{if(now-last>=33){last=now;this.onFrame();}this.raf=requestAnimationFrame(tick);};this.raf=requestAnimationFrame(tick);}
  async play(restart=false){const el=this.element;if(el?.tagName==='VIDEO'){if(restart)el.currentTime=0;await el.play();this.animate();}}
  load(settings){const bg=settings.theme==='custom'?settings.background:null;return this.loadSource(bg?'/background/'+bg.id:'',bg?.mime||'');}
  loadSource(url,mime){
   const key=url+'|'+mime;if(key===this.key)return this.ready;
   this.dispose();this.key=key;if(!url){this.onFrame();return this.ready=Promise.resolve();}
   const generation=this.generation,video=mime.startsWith('video/'),el=video?document.createElement('video'):new Image();this.element=el;
   if(video){el.muted=true;el.defaultMuted=true;el.loop=true;el.playsInline=true;el.preload='auto';}
   this.ready=new Promise((resolve,reject)=>{
    const event=video?'loadeddata':'load';let settled=false;
    const cleanup=()=>{clearTimeout(timer);el.removeEventListener(event,loaded);el.removeEventListener('error',failed);this.cancel=null;};
    const failed=()=>{if(settled)return;settled=true;cleanup();this.stop();if(video){el.removeAttribute('src');el.load();}this.element=null;this.key='';reject(Error('Фон не удалось прочитать. Для видео используй MP4 (H.264) или WebM.'));};
    const loaded=async()=>{if(settled)return;const w=video?el.videoWidth:el.naturalWidth,h=video?el.videoHeight:el.naturalHeight;
     if(!w||!h||w>4096||h>4096){failed();return;}
     try{if(video)await el.play();if(generation!==this.generation)return;settled=true;cleanup();el.onerror=()=>{this.stop();this.element=null;this.key='';this.onError(Error('Воспроизведение фона прервалось. Выбери другой файл.'));};if(video)this.animate();this.onFrame();resolve();}catch{failed();}
    };
    const timer=setTimeout(failed,15000);this.cancel=()=>{if(!settled){settled=true;cleanup();resolve();}};
    el.addEventListener(event,loaded);el.addEventListener('error',failed);el.src=url;
   });return this.ready;
  }
 }
 async function validateFile(file){
  if(!['image/png','image/jpeg','image/webp','video/mp4','video/webm'].includes(file.type)||file.size===0||file.size>100*1024*1024)throw Error('Выбери PNG, JPG, WebP, MP4 или WebM до 100 МБ.');
  const probe=new BackgroundMedia(),url=URL.createObjectURL(file);try{await probe.loadSource(url,file.type);}finally{probe.dispose();URL.revokeObjectURL(url);}
 }
 root.BackgroundMedia=BackgroundMedia;root.validateBackgroundFile=validateFile;
})(window);
