'use strict';
(function(root){
// A finite animation independent of the background: images animate too,
// video keeps playing, and an idle overlay does not keep a frame loop alive.
class CaptionMotion{
 constructor({onFrame=()=>{},now=()=>root.performance.now(),schedule=fn=>root.requestAnimationFrame(fn),cancel=id=>root.cancelAnimationFrame(id)}={}){Object.assign(this,{onFrame,now,schedule,cancel});this.progress=1;this.frame=null;}
 stop(){if(this.frame!==null)this.cancel(this.frame);this.frame=null;this.progress=1;}
 start(settings={}){
  this.stop();
  if(!settings.caption?.trim()||settings.captionAnimation==='none'){this.onFrame();return;}
  this.progress=0;const started=this.now();this.onFrame();
  const tick=()=>{this.frame=null;const elapsed=Math.max(0,Math.min(1,(this.now()-started-200)/1000));this.progress=1-Math.pow(1-elapsed,3);this.onFrame();if(elapsed<1)this.frame=this.schedule(tick);};
  this.frame=this.schedule(tick);
 }
}
if(typeof module!=='undefined'&&module.exports)module.exports={CaptionMotion};else root.CaptionMotion=CaptionMotion;
})(typeof globalThis!=='undefined'?globalThis:this);
