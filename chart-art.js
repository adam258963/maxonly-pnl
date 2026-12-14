'use strict';
(function(root){
 const duration=2.2;
 function bounds(story,summary,profitY){
  if(story)return {x:54,y:166,width:972,height:376};
  if(summary)return {x:754,y:profitY-16,width:408,height:152};
  return {x:680,y:116,width:488,height:246};
 }
 // The full-size canvas, OBS and the cropped MP4 layer use identical paths.
 // No screenshot pixels, axes, numbers or background fill are painted here.
 function draw(ctx,chart,area,progress=1){
  if(!chart||progress<=0)return;
  const {width:w,height:h}=area,k=w/488,scale=Math.max(.88,k);
  const inset=24*k,span=w-2*inset,range=Math.min(h-inset*2,span*chart.aspect/10000);
  const posX=u=>inset+span*u/10000,posY=v=>(h-range)/2+range*v/10000;
  const {points,entry,direction}=chart,[ex,ey]=points[entry],cx=posX(ex),cy=posY(ey);
  const t=Math.min(1,progress),u=t-.065*Math.sin(t*Math.PI*2),head=u*10000;
  const color=direction==='long'?'#53f895':'#ff5747';
  ctx.save();ctx.translate(area.x,area.y);ctx.lineJoin='round';ctx.lineCap='round';
  function stroke(paint,width,shadow,blur){
   ctx.strokeStyle=paint;ctx.lineWidth=width*scale;ctx.shadowColor=shadow;ctx.shadowBlur=blur*scale;ctx.stroke();
  }
  function dot(x,y,r,fill,blur=0){
   ctx.beginPath();ctx.arc(x,y,r*scale,0,Math.PI*2);ctx.fillStyle=fill;ctx.shadowColor=fill;ctx.shadowBlur=blur*scale;ctx.fill();
  }
  if(head>=ex){
   const level=Math.min(1,(head-ex)/Math.max(1,(chart.end-ex)*.65));
   const end=posX(ex+(chart.end-ex)*(1-(1-level)**2));
   ctx.beginPath();ctx.moveTo(cx,cy);ctx.lineTo(end,cy);
   stroke('rgba(3,10,19,.58)',4,'#00121a',3);
   stroke(color,2.1,color,6);
  }
  ctx.beginPath();
  let x=inset,y=posY(points[0][1]);ctx.moveTo(x,y);
  for(let i=1;i<points.length;i++){
   const [a,b]=points[i-1],[nextX,nextY]=points[i],f=Math.min(1,(head-a)/(nextX-a));
   x=posX(a+f*(nextX-a));y=posY(b+f*(nextY-b));ctx.lineTo(x,y);
   if(head<=nextX)break;
  }
  const gradient=ctx.createLinearGradient(inset,0,w-inset,0);
  gradient.addColorStop(0,'#83bdff');gradient.addColorStop(.52,'#63b5ff');gradient.addColorStop(1,'#a4e5ff');
  stroke('rgba(2,13,28,.8)',5.7,'#061322',5);
  stroke(gradient,3.15,'#299dff',9);
  if(t<1){
   ctx.globalAlpha=Math.min(1,(1-t)*12);dot(x,y,3.4,'#c7f5ff',10);ctx.globalAlpha=1;
  }
  if(head>=ex){
   const age=Math.min(1,(head-ex)/2400);
   if(age<1){
    ctx.globalAlpha=(1-age)**2;ctx.beginPath();ctx.arc(cx,cy,(7+age*14)*scale,0,2*Math.PI);stroke(color,2,color,5);ctx.globalAlpha=1;
   }
   dot(cx,cy,9.3,'#081822',3);dot(cx,cy,7.2,color,9);dot(cx,cy,2.8,'#f3ffff');
  }
  ctx.restore();
 }
 class Motion{
  constructor(onFrame){this.onFrame=onFrame;this.progress=1;this.frame=null;}
  stop(){if(this.frame!==null)root.cancelAnimationFrame(this.frame);this.frame=null;this.progress=1;}
  start(chart){
   this.stop();
   if(!chart){this.onFrame();return;}
   // The first paint is empty, even if rendering or loading media blocks
   // the UI thread. Cap long gaps so a stalled tab cannot skip the reveal.
   this.progress=0;this.onFrame();
   let last=null;
   const tick=now=>{
    this.frame=null;
    if(last!==null){
     this.progress=Math.min(1,this.progress+Math.max(0,Math.min(80,now-last))/(duration*1000));
     this.onFrame();
    }
    last=now;
    if(this.progress<1)this.frame=root.requestAnimationFrame(tick);
   };
   this.frame=root.requestAnimationFrame(tick);
  }
 }
 root.ChartArt={draw,bounds,duration,Motion};
})(globalThis);
