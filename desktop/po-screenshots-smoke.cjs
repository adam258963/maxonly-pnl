'use strict';
async function poScreenshotsSmoke(fixtures){
 const $=id=>document.getElementById('po-'+id),wait=ms=>new Promise(r=>setTimeout(r,ms)),check=(ok,message)=>{if(!ok)throw Error(message);};
 async function until(fn){for(let n=0;n<300;n++){if(fn())return;await wait(100);}throw Error('PO screenshot timeout: '+$('status').textContent);}
 document.getElementById('menu-toggle').click();document.querySelector('#app-menu [data-view="po"]').click();
 check(!$('screen').hidden&&document.getElementById('shared-preview').parentElement===$('preview-mount'),'PO screen or shared preview missing');
 const old=await(await fetch('/api/state')).json(),transfer=new DataTransfer();transfer.items.add(new File([Uint8Array.from(atob(fixtures.list),c=>c.charCodeAt(0))],'two-trades.png',{type:'image/png'}));
 $('file').files=transfer.files;$('file').dispatchEvent(new Event('change'));await until(()=>!!poScreenshotList.busy);await until(()=>!poScreenshotList.busy);
 check($('rows').children.length===2,'List should contain both screenshot trades');
 check($('rows').children[0].textContent.includes('$384.00')&&$('rows').children[1].textContent.includes('$0.00'),'PO list uses the wrong gross payout');
 check((await(await fetch('/api/state')).json()).trades.length===old.trades.length,'Uploading a list must not save every trade');
 $('rows').children[1].querySelector('.po-plus').click();await until(()=>poScreenshotList.busy==='creating');await until(()=>!poScreenshotList.busy);
 let state=await(await fetch('/api/state')).json();check(state.trades.length===old.trades.length+1&&state.trades.at(-1).account==='real'&&state.trades.at(-1).pair==='GBP/JPY OTC'&&state.trades.at(-1).total===0,'Plus picked another row or dropped zero payout');
 check(!$('screen').hidden&&document.getElementById('selected-label').textContent.includes('GBP/JPY OTC'),'Plus left the list instead of showing the selected card beside it');
 $('rows').children[0].querySelector('.po-plus').click();await until(()=>!!poScreenshotList.busy);await until(()=>!poScreenshotList.busy);
 check(document.getElementById('selected-label').textContent.includes('EUR/USD OTC'),'Second plus did not change the preview');
 $('rows').children[0].querySelector('.po-pair').click();check($('edit').open&&$('edit-form').contains($('chart')),'Row editor did not open');
 $('edit-total').value='400.00';$('edit-form').requestSubmit();await until(()=>!!poScreenshotList.busy);await until(()=>!poScreenshotList.busy);
 check(!$('edit').open&&$('rows').children[0].textContent.includes('$400.00'),'Correction did not update only its row');
 check($('rows').children[1].textContent.includes('$0.00'),'Editing one row changed another');
 const batch=poScreenshotList.batch;poScreenshotList.batch=null;await poScreenshotList.restore();
 check(poScreenshotList.batch.id===batch.id&&$('rows').children.length===2,'Saved list was not restored');
 StudioUI.showView('editor');check(document.getElementById('shared-preview').parentElement.id==='editor-preview-mount','Preview did not return to editor');
 StudioUI.showView('po');check($('rows').children.length===2&&document.getElementById('selected-label').textContent.includes('$400.00'),'Navigation lost the list or preview');
 const png=document.getElementById('card').toDataURL('image/png');check(png.length>10000,'Card PNG missing');
 StudioUI.showView('editor');
 return {rows:2,zeroPayout:true,correctRow:true,editable:true,persisted:true,sharedPreview:true,png};
}
module.exports={poScreenshotsSmoke};
