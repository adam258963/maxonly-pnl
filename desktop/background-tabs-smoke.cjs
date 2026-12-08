'use strict';
// Test the real shared picker from every tab, without opening native file dialogs.
async function backgroundTabsSmoke(fixture){
 const $=id=>document.getElementById(id),wait=ms=>new Promise(r=>setTimeout(r,ms)),check=(ok,message)=>{if(!ok)throw Error(message);};
 async function until(fn){for(let n=0;n<150;n++){if(fn())return;await wait(100);}throw Error('Background tabs timeout: '+$('background-status').textContent);}
 const visible=id=>!!$(id).getClientRects().length;
 const initial=(await(await fetch('/api/state')).json()).settings,cardId=selected.id;
 for(const view of ['editor','po','aggregate','history','settings']){
  StudioUI.showView(view);
  for(const id of ['background-controls','theme','background-photo','background-video'])check(visible(id)&&!$(id).disabled,'Background picker missing in '+view+': '+id);
  check(document.querySelectorAll('#background-file').length===1&&$('theme').form===$('settings-form'),'Duplicate picker or lost form ownership');
  const nativeClick=$('background-file').click;let clicks=0;$('background-file').click=()=>clicks++;
  try{$('background-photo').click();check($('background-file').accept==='image/png,image/jpeg,image/webp','Photo chooser has wrong filter');$('background-video').click();check($('background-file').accept==='video/mp4,video/webm'&&clicks===2,'Video chooser did not open');}finally{$('background-file').click=nativeClick;}
 }
 async function upload(file){const transfer=new DataTransfer();transfer.items.add(file);$('background-file').files=transfer.files;$('background-file').dispatchEvent(new Event('change'));check(backgroundBusy,'Upload did not lock controls');await until(()=>!backgroundBusy);}
 StudioUI.showView('po');
 const image=document.createElement('canvas');image.width=320;image.height=180;const ctx=image.getContext('2d');ctx.fillStyle='#ff0000';ctx.fillRect(0,0,320,180);
 await upload(new File([await new Promise(r=>image.toBlob(r))],'background.png',{type:'image/png'}));
 check(!$('po-screen').hidden&&selected.id===cardId&&settings.theme==='custom','Photo changed the tab or selected trade');
 const pixel=$('card').getContext('2d').getImageData(1180,350,1,1).data;check(pixel[0]>pixel[1]*2,'PO preview did not use the uploaded photo');
 // Changing a preset must save immediately without submitting hidden editor fields.
 $('caption').value='Несохранённая подпись';$('caption').dispatchEvent(new Event('input'));
 for(const [view,theme] of [['po','prism'],['aggregate','grid'],['history','orbit'],['settings','custom']]){
  StudioUI.showView(view);$('theme').value=theme;$('theme').dispatchEvent(new Event('change'));await until(()=>!backgroundBusy);
  const saved=(await(await fetch('/api/state')).json()).settings;
  check(saved.theme===theme&&settings.theme===theme,'Preset was not saved from '+view);
  check(saved.caption===initial.caption&&$('caption').value==='Несохранённая подпись','Changing background overwrote the caption draft');
  check(!$(view+'-screen').hidden&&selected.id===cardId,'Preset changed active view or selected card');
 }
 const imageId=settings.background.id;
 await upload(new File(['broken'],'broken.mp4',{type:'video/mp4'}));
 check($('background-status').classList.contains('error')&&settings.background.id===imageId&&!$('background-video').disabled,'Invalid file replaced the good background or left controls locked');
 StudioUI.showView('po');
 const video=new File([Uint8Array.from(atob(fixture.webm),c=>c.charCodeAt(0))],'background.webm',{type:'video/webm'});
 const pending=upload(video);StudioUI.showView('aggregate');await pending;
 check(!$('aggregate-screen').hidden&&settings.background.mime==='video/webm'&&background.element?.tagName==='VIDEO','Video was lost when changing tabs during upload');
 const videoId=settings.background.id;
 for(const view of ['editor','po','aggregate','history','settings']){StudioUI.showView(view);check(settings.background.id===videoId&&$('theme').value==='custom'&&visible('background-video'),'Navigation lost video or picker in '+view);}
 await refresh();check(settings.background.id===videoId,'Refresh lost saved video');
 check(document.documentElement.scrollWidth<=innerWidth,'Background toolbar overflows the window');
 // Leave the original caption and a normal editor for the following checks.
 $('caption').value=initial.caption||'';$('caption').dispatchEvent(new Event('input'));captionDirty=false;StudioUI.showView('editor');
 return {allTabs:true,photo:true,presetsSaveImmediately:true,video:true,draftPreserved:true,failedUploadPreservesBackground:true};
}
module.exports={backgroundTabsSmoke};
