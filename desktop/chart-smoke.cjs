'use strict';
// Exercise the real screenshot controls and decode the exported animation in
// the packaged app. Synthetic inputs keep user screenshots out of the repo.
async function chartSmoke(){
 const $=id=>document.getElementById(id),check=(ok,message)=>{if(!ok)throw Error(message);};
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 async function settled(){for(let i=0;i<100;i++){if(!chartControl.busy)return;await wait(50);}throw Error('Chart control is locked');}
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
 const id=selected.id,base=$('card').toDataURL();
 for(const view of ['editor','po','aggregate','editor']){
  StudioUI.showView(view);check($('chart-add').getClientRects().length&&document.querySelectorAll('#chart-file').length===1,'Missing chart control in '+view);
 }
 const dt=new DataTransfer();dt.items.add(await sample('short'));$('chart-file').files=dt.files;$('chart-file').dispatchEvent(new Event('change'));
 await settled();
 check(chartControl.active()?.direction==='short','Could not trace red entry: '+$('chart-status').textContent);
 const chart=chartControl.active();
 check(Math.abs(chart.points[chart.entry][0]-1500)<110&&chart.points.at(-1)[1]>6000,'Wrong entry or last price');
 await chartControl.change(await sample(null));
 check($('chart-status').textContent&&chartControl.active()?.direction==='short','Unreadable screenshot replaced an existing chart');
 const clipboard=new DataTransfer();clipboard.items.add(await sample('long'));
 $('chart-controls').dispatchEvent(new ClipboardEvent('paste',{clipboardData:clipboard,bubbles:true,cancelable:true}));
 await settled();check(chartControl.active()?.direction==='long','Clipboard replacement did not switch direction');
 const saved=await request('/api/state');check(saved.charts[id]?.direction==='long'&&!saved.settings.chart,'Chart must be attached to a single card');
 $('chart-replay').click();check(chartControl.motion.progress<.1,'Replay did not restart');
 const input=videoExport.getInput(),canvas=document.createElement('canvas');
 const {chartBox}=PnlCard.render(canvas,input.trade,input.options);
 check(chartBox.x>664&&chartBox.y+chartBox.height<383,'Chart overlaps wide card data');
 function blues(ctx){
  const {x,y,width,height}=chartBox,p=ctx.getImageData(x,y,width,height).data;
  let count=0;for(let i=0;i<p.length;i+=4)if(p[i+2]>165&&p[i+2]-p[i]>55)count++;
  return count;
 }
 check(blues(canvas.getContext('2d'))>600,'PNG did not include complete price trace');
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
 $('chart-remove').click();await settled();
 check(!chartControl.active()&&!(await request('/api/state')).charts[id]&&$('card').toDataURL()===base,'Removing the chart did not restore the card');
 return {short:true,long:true,paste:true,replay:true,mp4:true,removal:true};
}
module.exports={chartSmoke};
