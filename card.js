'use strict';
(function(){
const decimals={minimumFractionDigits:2,maximumFractionDigits:2};
const dollars=new Intl.NumberFormat('en-US',decimals),rubles=new Intl.NumberFormat('ru-RU',decimals);
const money=(n,currency='USD')=>(n<0?'−':'')+(currency==='RUB'?'':'$')+(currency==='RUB'?rubles:dollars).format(Math.abs(n)/100)+(currency==='RUB'?' ₽':'');
const signed=(n,currency='USD')=>(n>0?'+':'')+money(n,currency);
const percent=t=>(t.profit>0?'+':t.profit<0?'−':'')+(Math.abs(t.profit/t.stake)*100).toFixed(2)+'%';
// Keep just the latest title and caption per canvas. Animation, video frames
// and dragging change the paint position, but not the measured line breaks.
const layouts=new WeakMap();
const segmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter(undefined,{granularity:'grapheme'}):null;
function fitLines(ctx,kind,value,maxWidth,initialSize,maxHeight=Infinity){
 let cache=layouts.get(ctx);
 if(!cache){cache={};layouts.set(ctx,cache);}
 const last=cache[kind];
 if(last&&last.value===value&&last.maxWidth===maxWidth&&last.initialSize===initialSize&&last.maxHeight===maxHeight)return last;
 const title=kind==='title',minSize=title?16:12,maxLines=title?3:2;
 const chars=segmenter?Array.from(segmenter.segment(value),part=>part.segment):Array.from(value);
 for(let size=initialSize;size>=minSize;size--){
  ctx.font=(title?'700 ':'600 ')+size+'px Arial, sans-serif';
  const lines=[];
  let row='';
  for(const char of chars){
   if(row&&ctx.measureText(row+char).width>maxWidth){
    const space=row.lastIndexOf(' ');
    if(space>0){lines.push(row.slice(0,space));row=row.slice(space+1)+char;}
    else{lines.push(row);row=char;}
   }else row+=char;
  }
  if(row)lines.push(row.trim());
  if(size>minSize&&(lines.length>maxLines||lines.length*Math.ceil(size*1.2)>maxHeight))continue;
  const width=title?null:Math.max(...lines.map(line=>ctx.measureText(line).width));
  return cache[kind]={value,maxWidth,initialSize,maxHeight,size,lines,width};
 }
}
function renderCard(canvas,trade,options={}){const t=TradeData.validateTrade(trade),ctx=canvas.getContext('2d'),theme=options.theme||'orbit',avatar=options.avatar||null;
function box(x,y,w,h,r,fill){ctx.fillStyle=fill;ctx.beginPath();if(typeof ctx.roundRect==='function')ctx.roundRect(x,y,w,h,r);else{r=Math.min(r,w/2,h/2);ctx.moveTo(x+r,y);ctx.lineTo(x+w-r,y);ctx.quadraticCurveTo(x+w,y,x+w,y+r);ctx.lineTo(x+w,y+h-r);ctx.quadraticCurveTo(x+w,y+h,x+w-r,y+h);ctx.lineTo(x+r,y+h);ctx.quadraticCurveTo(x,y+h,x,y+h-r);ctx.lineTo(x,y+r);ctx.quadraticCurveTo(x,y,x+r,y);ctx.closePath();}ctx.fill();}
function text(s,x,y,size,color='#eef6ef',weight=400,max=Infinity){ctx.font=`${weight} ${size}px Arial, sans-serif`;while(size>10&&max!==Infinity&&ctx.measureText(s).width>max){size--;ctx.font=`${weight} ${size}px Arial, sans-serif`;}ctx.fillStyle=color;ctx.fillText(s,x,y);}
function line(points,color,width=1){ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();}
function background(w,h,v){
 const media=options.backgroundMedia,iw=media?.videoWidth||media?.naturalWidth||media?.width,ih=media?.videoHeight||media?.naturalHeight||media?.height;
 if(theme==='custom'&&iw&&ih&&(media.readyState===undefined||media.readyState>=2)){const scale=Math.max(w/iw,h/ih),sw=w/scale,sh=h/scale;ctx.fillStyle='#07100f';ctx.fillRect(0,0,w,h);ctx.drawImage(media,(iw-sw)/2,(ih-sh)/2,sw,sh,0,0,w,h);ctx.fillStyle='rgba(0,0,0,0.52)';ctx.fillRect(0,0,w,h);return;}
ctx.fillStyle='#07100f';ctx.fillRect(0,0,w,h);let cx=v?w*.62:w*.82,cy=v?h*.33:h*.52;const glow=ctx.createRadialGradient(cx,cy,0,cx,cy,w*.7);glow.addColorStop(0,theme==='prism'?'#164657':theme==='grid'?'#232942':'#15442f');glow.addColorStop(1,'#07100f');ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
 if(options.chart){ctx.save();ctx.globalAlpha=.16;}
 if(theme==='orbit'){ctx.save();ctx.translate(cx,cy);ctx.rotate(-.5);for(let i=9;i>=0;i--){ctx.beginPath();ctx.ellipse(i*3,i*5,w*.24,w*.15,0,0,Math.PI*2);ctx.strokeStyle=i===0?'#bbff92':`rgba(71,177,100,${.08+i*.045})`;ctx.lineWidth=i===0?3:11;ctx.stroke();}ctx.restore();}
 if(theme==='prism'){for(let i=0;i<4;i++){let x=cx-190+i*95,y=cy+20-i*35;let a=[[x,y-160],[x+130,y-90],[x+130,y+110],[x,y+180],[x-130,y+100],[x-130,y-90],[x,y-160]];ctx.fillStyle='#112e3866';ctx.beginPath();a.forEach(([px,py],j)=>j?ctx.lineTo(px,py):ctx.moveTo(px,py));ctx.fill();line(a,i===3?'#a5fae7':'#3d6b70',2);line([[x,y-160],[x,y+30],[x+130,y+110]],'#6bcabb',2);line([[x,y+30],[x-130,y+100]],'#3e7778',2);}}
 if(theme==='grid'){const horizon=v?h*.24:h*.32;for(let i=-10;i<15;i++)line([[cx+i*25,horizon],[cx+i*160,h]],'#40584866');for(let i=0;i<15;i++){let y=horizon+Math.pow(i/14,2)*(h-horizon);line([[0,y],[w,y]],'#5b7e6855');}for(let i=0;i<6;i++){let x=cx-130+i*58,hh=75+i*22;box(x,horizon+150-hh,27,hh,3,i%2?'#9bfa93':'#448776');}}
 if(options.chart)ctx.restore();
 const shade=ctx.createLinearGradient(0,0,v?0:w,v?h:0);shade.addColorStop(0,'#040b09aa');shade.addColorStop(.65,'#040b0922');shade.addColorStop(1,'#040b0944');ctx.fillStyle=shade;ctx.fillRect(0,0,w,h);
 for(let i=0;i<45;i++){let x=((i*197+47)%1200)/1200*w,y=((i*109+11)%630)/630*h;ctx.fillStyle='#c6ffd322';ctx.fillRect(x,y,2,2);}}

// Account and source are retained in history; card artwork has no mode badges.
const aggregate=t.source==='SUMMARY';
let chartBox=null;
const v=options.format==='story',w=v?1080:1200,h=v?1920:630;if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;canvas.classList.toggle('story',v);const layer=options.exportLayer,p=v?72:54;if(layer==='foreground'||layer==='caption')ctx.clearRect(0,0,w,h);if(layer!=='foreground'&&layer!=='caption')background(w,h,v);if(layer==='background')return {caption:null};
 if(layer!=='caption'){
 box(p,p,54,54,27,'#24382a');if(avatar){ctx.save();ctx.beginPath();ctx.arc(p+27,p+27,27,0,Math.PI*2);ctx.clip();const aw=avatar.naturalWidth||avatar.width,ah=avatar.naturalHeight||avatar.height;let s=Math.min(aw,ah);ctx.drawImage(avatar,(aw-s)/2,(ah-s)/2,s,s,p,p,54,54);ctx.restore();}else text('М',p+13,p+37,27,'#b0fa69',700);
 text((options.nickname||'МаксOnly').trim().slice(0,24)||'МаксOnly',p+70,p+23,23,'#ecf5ee',700,v?600:580);text(aggregate?'TRADE JOURNAL':'TRADE JOURNAL / CLOSED POSITION',p+70,p+45,10,'#91a799',500);
 if(aggregate){
  const top=v?580:140,available=w-2*p;
  let contentBottom=top;
  if(t.titleMode==='pairs'){
   const columns=Math.min(t.pairs.length,v?3:4),gap=v?14:10,chipWidth=(available-gap*(columns-1))/columns,chipHeight=v?76:38;
   t.pairs.forEach((pair,i)=>{const x=p+(i%columns)*(chipWidth+gap),y=top+Math.floor(i/columns)*(chipHeight+gap);
    box(x,y,chipWidth,chipHeight,v?16:12,'#152c22ee');box(x,y,4,chipHeight,2,'#b0fa69');
    text(pair,x+(v?20:16),y+(v?49:26),v?29:21,'#e5f8dc',700,chipWidth-(v?40:32));
    contentBottom=Math.max(contentBottom,y+chipHeight);
   });
  }else{
   const {size,lines}=fitLines(ctx,'title',t.headline,available,v?64:44,v?340:134);
   const height=Math.ceil(size*1.2);lines.forEach((value,i)=>text(value,p,top+size+i*height,size,'#f0f8f1',700,available));
   contentBottom=top+lines.length*height;
  }
  const py=Math.max(top+(v?150:80),contentBottom+(v?38:20)),pw=v?available:690,ph=v?245:120;
  if(options.chart)chartBox=ChartArt.bounds(v,true,py);
  box(p,py,pw,ph,18,t.total>0?'#b0fa69':'#bed0c5');text('СУММАРНЫЙ ПРОФИТ',p+25,py+(v?38:27),v?22:13,'#304423',700);
  text(money(t.total,t.currency),p+22,py+(v?139:84),v?92:65,'#102308',800,pw-45);
  const sy=py+ph+(v?78:45);line([[p,sy-22],[w-p,sy-22]],'#b7e3bb30');
  text('ВСЕГО ВЛОЖЕНО',p,sy,v?21:12,'#97ac9e',600);text(money(t.stake,t.currency),p,sy+(v?55:33),v?42:28,'#e7f2e8',600,available);
 }else{
 const top=v?640:155;text('ЗАКРЫТАЯ СДЕЛКА · '+(t.currency||'USD'),p,top,13,'#9bb2a4',600);text(t.pair,p,top+55,v?55:44,'#f0f8f1',700,options.chart&&!v?610:w-2*p);
 if(options.chart)chartBox=ChartArt.bounds(v,false);
 const py=top+80,pw=v?w-2*p:610,ph=v?245:120;box(p,py,pw,ph,18,t.total>0?'#b0fa69':'#bed0c5');text('ПРОФИТ',p+25,py+27,13,'#304423',700);
 text(money(t.total,t.currency),p+22,py+(v?139:84),v?92:65,'#102308',800,pw-45);
 const sy=v?1040:405;line([[p,sy-22],[w-p,sy-22]],'#b7e3bb30');
 function field(label,value,x,y,max){text(label,x,y, v?19:11,'#97ac9e',600);text(value,x,y+(v?45:30),v?34:21,'#e7f2e8',500,max);}
 const gap=v?150:65,col=v?480:555;
 field('СУММА СДЕЛКИ',money(t.stake,t.currency),p,sy,col-30);
 const expiry=t.expiration&&/^([SMHD])(\d+)$/.exec(t.expiration);
 field('ЭКСПИРАЦИЯ',expiry?expiry[2]+' '+({S:'сек.',M:'мин.',H:'ч.',D:'дн.'}[expiry[1]]):'—',p+col,sy,col-30);
 if(!['MANUAL','SCREENSHOT'].includes(t.source)){
 field(t.source==='POCKET_HISTORY'?'ОТКРЫТИЕ · POCKET':'ОТКРЫТИЕ · UTC',t.openedAt?t.openedAt.replace('T','  ').replace('Z',''):'—',p,sy+gap,col-30);
 field(t.source==='POCKET_HISTORY'?'ЗАКРЫТИЕ · POCKET':'ЗАКРЫТИЕ · UTC',t.closedAt.replace('T','  ').replace('Z',''),p+col,sy+gap,col-30);
 const pricesY=v?sy+gap*2:sy+gap+61;
 field('ЦЕНА ОТКРЫТИЯ → ЗАКРЫТИЯ',(t.openPrice||'—')+' → '+(t.closePrice||'—'),p,pricesY,w-2*p);
 }
 }
 }
 if(chartBox&&!layer)ChartArt.draw(ctx,options.chart,chartBox,options.chartProgress);
 let captionBounds=null;
 const caption=typeof options.caption==='string'?options.caption.trim().replace(/\s+/g,' ').slice(0,120):'';
 if(caption&&layer!=='foreground'){
  const progress=options.captionAnimation==='none'||!Number.isFinite(options.captionProgress)?1:Math.max(0,Math.min(1,options.captionProgress));
   const max=w-2*p,size=v?38:['MANUAL','SCREENSHOT','SUMMARY'].includes(t.source)?27:20,height=Math.round(size*1.25);
   const {size:fontSize,lines,width}=fitLines(ctx,'caption',caption,max,size);
   const bottom=v?h-180:['MANUAL','SCREENSHOT','SUMMARY'].includes(t.source)?h-65:h-14,top=bottom-(lines.length-1)*height;
   const blockHeight=(lines.length-1)*height+fontSize*1.3,margin=16;
   const position=options.captionPositions?.[v?'story':'wide'];
   const x=Math.max(margin,Math.min(w-margin-width,Number.isFinite(position?.x)?position.x*w:p));
   const y=Math.max(margin,Math.min(h-margin-blockHeight,Number.isFinite(position?.y)?position.y*h:top-fontSize));
   const offset=Math.min((1-progress)*(v?20:8),h-margin-blockHeight-y);
   captionBounds={x,y:y+offset,width,height:blockHeight,margin};
  if(progress>0){
   ctx.save();ctx.globalAlpha=progress;ctx.shadowColor='rgba(0,0,0,0.9)';ctx.shadowBlur=v?12:6;ctx.shadowOffsetY=2;
   lines.forEach((value,i)=>text(value,x,y+fontSize+i*height+offset,fontSize,'#f0f8f1',600,max));ctx.restore();
  }
 }
 return {caption:captionBounds,chartBox};
}
window.PnlCard={render:renderCard,money,signed,percent};
})();
