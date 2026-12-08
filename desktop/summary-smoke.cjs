'use strict';
async function summarySmoke(){
 const $=id=>document.getElementById(id),check=(ok,message)=>{if(!ok)throw Error(message);},wait=ms=>new Promise(r=>setTimeout(r,ms));
 async function until(fn){for(let n=0;n<150;n++){if(fn())return;await wait(100);}throw Error('Aggregate timeout: '+$('aggregate-status').textContent);}
 $('menu-toggle').click();document.querySelector('#app-menu [data-view="aggregate"]').click();
 check(!$('aggregate-screen').hidden&&$('shared-preview').parentElement.id==='aggregate-preview-mount'&&$('appearance-options').parentElement.id==='aggregate-appearance-mount','Aggregate screen did not receive shared controls');
 const pairs=['EUR/USD OTC','AUD/NZD','GBP/JPY OTC','NZD/JPY','USD/CAD','AUD/CHF','EUR/JPY','GBP/USD','USD/JPY','USD/CHF','EUR/GBP','AUD/USD'];
 $('aggregate-pair').value=pairs.join(', ');$('aggregate-pair').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
 check($('aggregate-pairs').children.length===12,'Bulk add lost pairs');
 $('aggregate-pair').value='EUR/CAD';$('aggregate-add').click();check($('aggregate-pairs').children.length===12&&$('aggregate-status').classList.contains('error'),'Pair limit should explain instead of truncate');$('aggregate-pair').value='';
 $('aggregate-stake').value='1000';$('aggregate-total').value='1920';$('aggregate-account').value='test';$('aggregate-form').requestSubmit();await until(()=>summaryCards.busy);await until(()=>!summaryCards.busy);
 check(selected?.source==='SUMMARY'&&selected.pairs.length===12&&selected.total===192000,'Aggregate amounts or all pairs not saved');
 const firstId=selected.id,rendered=[];
 for(const format of ['wide','story'])for(const title of [{titleMode:'pairs',pairs},{titleMode:'text',headline:'W'.repeat(120)}]){
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d'),calls=[],fill=ctx.fillText;
  ctx.fillText=function(text,x,y,...args){const m=this.measureText(text);calls.push({text,x,y,left:x-m.actualBoundingBoxLeft,right:x+m.actualBoundingBoxRight,top:y-m.actualBoundingBoxAscent,bottom:y+m.actualBoundingBoxDescent});return fill.call(this,text,x,y,...args);};
  PnlCard.render(canvas,{...selected,...title},{format,caption:'Мой план — мой результат. Дисциплина помогает сохранять спокойствие и двигаться к цели каждый день.',captionAnimation:'none'});
  check(calls.every(c=>c.left>=0&&c.right<=canvas.width&&c.top>=0&&c.bottom<=canvas.height),'Aggregate text outside canvas');
  if(title.titleMode==='pairs')for(const pair of pairs)check(calls.filter(c=>c.text===pair).length===1,'Pair missing or duplicated: '+pair);
  else check(calls.filter(c=>/^W+$/.test(c.text)).map(c=>c.text).join('')==='W'.repeat(120),'Long phrase was clipped');
  check(!calls.some(c=>/ВКЛЮЧАЯ|ИТОГ ДНЯ|ЗАКРЫТАЯ СДЕЛКА|ЭКСПИРАЦИЯ|TEST|DEMO|ВРУЧНУЮ/.test(c.text)),'Aggregate contains unwanted labels');
  const money=calls.filter(c=>c.text==='$1,000.00')[0],caption=calls.filter(c=>c.text.startsWith('Мой план'))[0];check(money.bottom<caption.top,'Caption overlaps total invested');
  if(title.titleMode==='pairs')rendered.push({format,png:canvas.toDataURL('image/png')});
 }
 check(!PnlStats.select(trades,{day:PnlStats.localDay(new Date()),period:'day',account:'test',currency:'USD',source:'manual'}).some(t=>t.id===firstId),'Aggregate counted as individual trade');
 $('aggregate-mode').value='text';$('aggregate-mode').dispatchEvent(new Event('change'));$('aggregate-headline').value='Несколько сделок — один результат 🚀';$('aggregate-total').value='0';$('aggregate-form').requestSubmit();await until(()=>summaryCards.busy);await until(()=>!summaryCards.busy);
 check(selected.titleMode==='text'&&selected.pair.includes('один результат')&&selected.total===0,'Custom phrase or zero payout failed');
 StudioUI.showView('editor');check($('appearance-options').parentElement.id==='editor-appearance-mount','Appearance did not return to editor');StudioUI.showView('aggregate');
 $('aggregate-saved').open=true;check($('aggregate-saved-list').children.length>=2,'Saved cards missing');$('aggregate-saved-list').children[1].click();
 check(selected.id===firstId&&$('aggregate-pairs').children.length===12,'Saved card did not restore all pairs');
 check(!$('show').disabled&&!$('download').disabled&&!$('download-video').disabled,'Aggregate export controls disabled');
 const obs=await request('/show',{method:'POST',data:{id:firstId}});check(obs.shown,'Aggregate replay failed');
 const mp4=await PnlVideo.exportCard({trade:selected,options:{theme:'orbit',format:'wide'},duration:'8'});
 const video=document.createElement('video');video.muted=true;video.preload='auto';
 try{await new Promise((resolve,reject)=>{video.onloadeddata=resolve;video.onerror=()=>reject(Error('Aggregate MP4 cannot decode'));video.src=mp4.url;});check(video.videoWidth===1200&&Math.abs(video.duration-8)<.1,'Wrong aggregate video');await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Aggregate MP4 cannot seek')),5000);video.onseeked=()=>{clearTimeout(timer);resolve();};video.currentTime=4;});}finally{video.removeAttribute('src');video.load();}
 check(document.documentElement.scrollWidth<=innerWidth,'Aggregate UI overflows window');
 return {rendered,allPairs:true,customPhrase:true,separateStats:true,saved:true,obs:true,mp4:true};
}
module.exports={summarySmoke};
