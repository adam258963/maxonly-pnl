'use strict';
// Executed inside the real renderer, including against the packaged Windows app.
async function screenshotSmoke(fixtures){
 const $=id=>document.getElementById('screenshot-'+id),wait=ms=>new Promise(r=>setTimeout(r,ms));
 async function until(fn){for(let n=0;n<200;n++){if(fn())return;await wait(100);}throw Error('Screenshot UI timeout: '+$('status').textContent);}
 async function upload(base64,name='trade.png',type='image/png'){
  const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0)),dt=new DataTransfer();dt.items.add(new File([bytes],name,{type}));$('file').files=dt.files;$('file').dispatchEvent(new Event('change'));
  await until(()=>$('upload').disabled);await until(()=>!$('upload').disabled);
  if($('review').hidden)throw Error('Screenshot review missing: '+$('status').textContent);
 }
 function check(condition,message){if(!condition)throw Error(message);}
 StudioUI.showView('editor');StudioUI.source('screenshot');
 check($('upload')?.getClientRects().length,'Upload screenshot button missing');
 const before=await(await fetch('/api/state')).json();
 await upload(fixtures.compact);
 check($('pair').value==='NZD/JPY OTC'&&$('stake').value==='200.00'&&$('total').value==='384.00','Compact screenshot amounts incorrectly filled');
 check($('account').value===''&&$('expiration').value==='','Missing mode/expiration was invented');
 check((await(await fetch('/api/state')).json()).trades.length===before.trades.length,'OCR implicitly saved a trade');
 $('account').value='test';$('form').requestSubmit();
 await until(()=>$('save').disabled);await until(()=>!$('save').disabled);
 check($('status').textContent.includes('Карточка создана'),'Import did not create card: '+$('status').textContent);
 let state=await(await fetch('/api/state')).json();const first=state.trades.find(t=>t.source==='SCREENSHOT'&&t.pair==='NZD/JPY OTC');
 check(first&&first.account==='test'&&first.total===38400&&first.profit===18400,'Screenshot provenance or gross payout wrong');
 check(!document.getElementById('card').hidden&&document.getElementById('report-source').value==='screenshot','Imported card/history not selected');
 $('form').requestSubmit();await until(()=>$('save').disabled);await until(()=>!$('save').disabled);
 check((await(await fetch('/api/state')).json()).trades.length===state.trades.length+1,'Repeat generation was blocked');
 $('total').value='400.00';$('form').requestSubmit();await until(()=>$('save').disabled);await until(()=>!$('save').disabled);
 const amended=(await(await fetch('/api/state')).json()).trades;check(amended.length===state.trades.length+2&&amended.at(-1).total===40000,'Changed screenshot amounts were blocked');
 check(amended.find(t=>t.id===first.id).total===38400,'Repeat generation overwrote earlier card');
 // Confirm JPEG conversion, Russian text, and non-horizontal layout.
 const blob=new Blob([Uint8Array.from(atob(fixtures.vertical),c=>c.charCodeAt(0))],{type:'image/png'}),image=await createImageBitmap(blob),canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;canvas.getContext('2d').drawImage(image,0,0);image.close();
 await upload(canvas.toDataURL('image/jpeg',.95).split(',')[1],'vertical.jpg','image/jpeg');
 check($('pair').value==='AUD/NZD OTC'&&$('stake').value==='100.00'&&$('total').value==='192.00'&&$('currency').value==='RUB'&&$('account').value==='demo'&&$('expiration').value==='3','Vertical Russian/JPEG fields wrong');
 await upload(fixtures.list);
 check($('candidate').options.length===2,'Trade list was not separated');$('candidate').value='1';$('candidate').dispatchEvent(new Event('change'));
 check($('pair').value==='GBP/JPY OTC'&&$('stake').value==='100.00'&&$('total').value==='0.00','Selected loss was not filled');
 // Crop the first row in canvas coordinates; check real pointer mapping.
 const c=$('image');
 screenshotImport.crop={x:0,y:0,width:c.width,height:c.height*.47};screenshotImport.draw();$('recognize').click();
 await until(()=>$('upload').disabled);await until(()=>!$('upload').disabled);
 check($('candidate').options.length===1&&$('pair').value==='EUR/USD OTC','Crop OCR did not isolate first trade');
 $('reset-crop').click();check(screenshotImport.crop===null,'Reset crop failed');
 return {compact:true,jpegRussian:true,multiple:true,crop:true,source:first.source,stake:first.stake,total:first.total,png:document.getElementById('card').toDataURL('image/png')};
}
module.exports={screenshotSmoke};
