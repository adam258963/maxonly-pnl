'use strict';
// Executed inside the packaged renderer with synthetic media, never account data.
async function mediaSmoke(fixture){
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 async function until(fn){for(let n=0;n<100;n++){if(fn())return;await wait(100);}throw Error('Media UI timeout: '+document.getElementById('background-status').textContent);}
 async function upload(file){const input=document.getElementById('background-file'),transfer=new DataTransfer();transfer.items.add(file);input.files=transfer.files;input.dispatchEvent(new Event('change'));await until(()=>!input.disabled);if(!document.getElementById('background-status').textContent.includes('сохранён'))throw Error(document.getElementById('background-status').textContent);}
 const pngCanvas=document.createElement('canvas');pngCanvas.width=320;pngCanvas.height=180;const pc=pngCanvas.getContext('2d');pc.fillStyle='#ff0000';pc.fillRect(0,0,320,180);const blob=await new Promise(r=>pngCanvas.toBlob(r));
 await upload(new File([blob],'test-background.png',{type:'image/png'}));
 const card=document.getElementById('card');const pixel=card.getContext('2d').getImageData(1180,350,1,1).data;if(pixel[0]<=pixel[1]*2)throw Error('Image did not reach card background');
 const caption=document.getElementById('caption');caption.value='Мой план — мой результат';caption.dispatchEvent(new Event('input'));
 if(captionMotion.progress!==0)throw Error('Caption animation did not start');
 const pixels=c=>c.getContext('2d').getImageData(0,500,1200,110).data;
 const difference=(a,b)=>a.reduce((sum,value,i)=>sum+Math.abs(value-b[i]),0);
 const hiddenCaption=pixels(card),png=document.createElement('canvas');PnlCard.render(png,selected,{...settings,...captionOptions(),avatar,backgroundMedia:background.element});const exportedCaption=pixels(png),signal=difference(hiddenCaption,exportedCaption);
 if(signal<10000)throw Error('PNG must include full caption during fade');
 await until(()=>captionMotion.progress===1);const error=difference(pixels(card),exportedCaption);
 // Reused and fresh Chromium canvases can rasterize text differently after GPU readback.
 // Compare the caption pixels with a narrow tolerance, not encoded PNG bytes.
 if(error>signal*0.1)throw Error('Caption preview and full PNG differ: '+error+' / '+signal);
 document.getElementById('settings-form').requestSubmit();await until(()=>!captionDirty);
 if((await(await fetch('/api/state')).json()).settings.caption!==caption.value)throw Error('Caption was not saved');
 document.getElementById('caption-preview').click();if(captionMotion.progress!==0)throw Error('Caption replay failed');await until(()=>captionMotion.progress===1);
 document.getElementById('caption-animation').value='none';document.getElementById('caption-animation').dispatchEvent(new Event('input'));if(captionMotion.frame!==null||captionMotion.progress!==1)throw Error('Static caption should not animate');
 const bytes=Uint8Array.from(atob(fixture.webm),c=>c.charCodeAt(0));await upload(new File([bytes],'test-background.webm',{type:'video/webm'}));
 if(!background.element?.muted||!background.element.loop)throw Error('Video must be muted and looped');
 const first=card.toDataURL();await wait(650);const second=card.toDataURL();if(first===second)throw Error('Video card is not animated');
 await wait(1800);if(background.element.paused||background.element.ended)throw Error('Video stopped at end instead of looping');
 const snapshot=await new Promise(r=>card.toBlob(r));if(!snapshot||snapshot.size<1000)throw Error('Video PNG snapshot missing');
 const savedSettings=(await(await fetch('/api/state')).json()).settings;if(savedSettings.theme!=='custom'||savedSettings.background.mime!=='video/webm')throw Error('Video settings not saved');
 document.getElementById('format').value='story';document.getElementById('settings-form').requestSubmit();await until(()=>card.height===1920);if(card.toDataURL().length<1000)throw Error('Vertical card export failed');
 document.getElementById('theme').value='orbit';document.getElementById('settings-form').requestSubmit();await until(()=>background.element===null);
 document.getElementById('theme').value='custom';document.getElementById('settings-form').requestSubmit();await until(()=>background.element?.readyState>=2);
 return {id:savedSettings.background.id,png:card.toDataURL('image/png')};
}
module.exports={mediaSmoke};
