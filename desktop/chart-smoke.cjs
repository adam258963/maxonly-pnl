'use strict';
// Exercise the real screenshot controls and decode the exported animation in
// the packaged app. Synthetic inputs keep user screenshots out of the repo.
async function chartSmoke(){
 const $=id=>document.getElementById(id),check=(ok,message)=>{if(!ok)throw Error(message);};
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 async function until(fn){for(let i=0;i<240;i++){if(fn())return;await wait(30);}throw Error('Timed out waiting for chart: '+$('status').textContent);}
 async function sample(side){
  const canvas=document.createElement('canvas');canvas.width=400;canvas.height=148;
  const c=canvas.getContext('2d');c.fillStyle='#1b1f2f';c.fillRect(0,0,400,148);
  if(side){
   const pts=[[6,32],[30,68],[64,48],[115,90],[131,58],[175,112],[215,104],[271,124],[316,74],[357,91],[393,side==='long'?19:98]];
   c.beginPath();for(const [x,y] of pts)c.lineTo(x,y);c.strokeStyle='#4a76a8';c.lineWidth=2.5;c.stroke();
   c.fillStyle=side==='long'?'#49a744':'#fc380a';c.fillRect(64,47,318,2);
   c.beginPath();c.arc(64,48,4,0,2*Math.PI);c.fill();
   c.fillStyle='#344052';c.fillRect(61,56,35,18);c.fillStyle='white';c.fillText('$200',64,69);
  }
  return new File([await new Promise(r=>canvas.toBlob(r))],'chart.png',{type:'image/png'});
 }
 const previous=selected.id,base=$('card').toDataURL(),control=chartInputs.get('/manual-trade');
 StudioUI.source('manual');
 for(const [view,id] of [['po','po-chart'],['aggregate','aggregate-chart'],['editor','manual-chart']]){
  StudioUI.showView(view);check($(id).getClientRects().length&&!$('shared-preview').contains($(id)),'Missing chart control in '+view);
 }
 for(const prefix of ['manual','screenshot','aggregate']){
  const form=$(prefix+'-form'),picker=$(prefix+'-chart');
  check(form.contains(picker)&&!!(picker.compareDocumentPosition(form.querySelector('button[type="submit"]'))&Node.DOCUMENT_POSITION_FOLLOWING),'Chart must precede submission in '+prefix);
 }
 const dt=new DataTransfer();dt.items.add(await sample('short'));control.file.files=dt.files;control.file.dispatchEvent(new Event('change'));
 await until(()=>!control.loading);
 const chart=control.pending;
 check(chart?.direction==='short','Could not trace red entry: '+control.status.textContent);
 check(Math.abs(chart.points[chart.entry][0]-1500)<110&&chart.points.at(-1)[1]>6000,'Wrong entry or last price');
 await control.change(await sample(null));
 check(control.status.textContent&&control.pending===chart,'Unreadable screenshot replaced an existing chart');
 try{await control.create(async()=>{throw Error('Rejected');});}catch(e){check(e.message==='Rejected','Unexpected draft error');}
 check(control.pending===chart&&$('card').toDataURL()===base,'Draft lost on failure or previous card changed');
 const other=chartInputs.get('/summary-card');
 await other.change(await sample('short'));
 const clipboard=new DataTransfer();clipboard.items.add(await sample('long'));
 control.el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:clipboard,bubbles:true,cancelable:true}));
 // Submit immediately, without waiting for image decoding.
 $('manual-form').requestSubmit();
 await until(()=>selected.id!==previous);
 const id=selected.id,started=chartMotion.progress;
 check(!control.pending&&other.pending?.direction==='short'&&started<.3&&!$('chart-replay').hidden,'Draft isolation or automatic animation failed');
 other.remove.click();await until(()=>!other.loading);
 check(!other.pending,'Removing a draft failed');
 const saved=await request('/api/state');
 check(saved.charts[id]?.direction==='long'&&!saved.charts[previous]&&!saved.settings.chart,'Chart attached to wrong card');
 const input=videoExport.getInput(),canvas=document.createElement('canvas');
 const {chartBox}=PnlCard.render(canvas,input.trade,input.options);
 check(chartBox.x>664&&chartBox.y+chartBox.height<383,'Chart overlaps wide card data');
 function blues(ctx){
  const {x,y,width,height}=chartBox,p=ctx.getImageData(x,y,width,height).data;
  let count=0;for(let i=0;i<p.length;i+=4)if(p[i+2]>165&&p[i+2]-p[i]>55)count++;
  return count;
 }
 check(blues(canvas.getContext('2d'))>600,'PNG did not include complete price trace');
 const preview=$('card').getContext('2d');
 await until(()=>chartMotion.progress>=.38);const partial=blues(preview);
 await until(()=>chartMotion.progress===1);const complete=blues(preview);
 $('chart-replay').click();const initial=blues(preview);
 check(chartMotion.progress===0&&initial<partial&&partial<complete&&complete>600,'Preview did not draw gradually: '+[initial,partial,complete]);
 const video=document.createElement('video');video.muted=true;
 try{
  const result=await PnlVideo.exportCard({...input,duration:'8'});
  await new Promise((resolve,reject)=>{video.onloadeddata=resolve;video.onerror=()=>reject(Error('Chart MP4 did not load'));video.src=result.url;});
  const counts=[];
  for(const time of [.1,1.1,3,7.5]){
   await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Chart MP4 seek failed')),5000);video.onseeked=()=>{clearTimeout(timer);resolve();};video.currentTime=time;});
   const ctx=canvas.getContext('2d');ctx.drawImage(video,0,0);counts.push(blues(ctx));
  }
  check(counts[0]<counts[1]&&counts[1]<counts[2]&&counts[2]>500&&counts[3]>counts[2]*.8,'MP4 reveal or hold failed: '+counts);
 }finally{video.removeAttribute('src');video.load();}
 $('manual-form').requestSubmit();await until(()=>selected.id!==id);
 const after=await request('/api/state');
 check(!after.charts[selected.id]&&after.charts[id]?.direction==='long'&&$('chart-replay').hidden&&$('card').toDataURL()===base,'Optional chart leaked to the next card');
 return {short:true,long:true,paste:true,replay:true,preview:[initial,partial,complete],mp4:true,removal:true};
}
module.exports={chartSmoke};
