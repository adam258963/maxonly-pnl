'use strict';
(function(root){
class CaptionDrag{
 constructor(canvas,{getBounds,onStart=()=>{},onChange,onEnd=()=>{}}){
  Object.assign(this,{canvas,getBounds,onStart,onChange,onEnd});this.drag=null;
  canvas.addEventListener('pointerdown',e=>this.down(e));
  canvas.addEventListener('pointermove',e=>this.move(e));
  for(const name of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(name,e=>this.end(e));
  canvas.addEventListener('pointerleave',()=>{if(!this.drag)canvas.style.cursor='';});
  canvas.addEventListener('keydown',e=>this.key(e));
 }
 point(e){
  const c=this.canvas,r=c.getBoundingClientRect(),scale=Math.min(r.width/c.width,r.height/c.height);
  if(!scale)return null;
  // The vertical preview can be letterboxed by object-fit: contain.
  return {x:(e.clientX-r.left-(r.width-c.width*scale)/2)/scale,y:(e.clientY-r.top-(r.height-c.height*scale)/2)/scale};
 }
 hit(p,b){return p&&b&&p.x>=b.x-8&&p.x<=b.x+b.width+8&&p.y>=b.y-8&&p.y<=b.y+b.height+8;}
 update(){const exists=!!this.getBounds();this.canvas.classList.toggle('caption-movable',exists);if(!exists)this.cancel();}
 down(e){
  if(e.button!==0||e.isPrimary===false||this.drag)return;
  const p=this.point(e);if(!this.hit(p,this.getBounds()))return;
  e.preventDefault();this.onStart();const b=this.getBounds();if(!b)return;
  this.drag={id:e.pointerId,dx:p.x-b.x,dy:p.y-b.y,width:this.canvas.width,height:this.canvas.height};
  this.canvas.focus?.({preventScroll:true});this.canvas.style.cursor='grabbing';
  try{this.canvas.setPointerCapture(e.pointerId);}catch{}
 }
 place(x,y){
  const b=this.getBounds(),c=this.canvas;if(!b)return;
  const margin=b.margin??16;
  x=Math.max(margin,Math.min(c.width-margin-b.width,x));y=Math.max(margin,Math.min(c.height-margin-b.height,y));
  this.onChange({x:x/c.width,y:y/c.height});
 }
 move(e){
  const p=this.point(e);if(!p)return;
  if(!this.drag){this.canvas.style.cursor=this.hit(p,this.getBounds())?'grab':'';return;}
  if(e.pointerId!==this.drag.id)return;
  if(this.canvas.width!==this.drag.width||this.canvas.height!==this.drag.height){this.cancel();return;}
  e.preventDefault();this.place(p.x-this.drag.dx,p.y-this.drag.dy);
 }
 end(e){if(!this.drag||e.pointerId!==this.drag.id)return;this.cancel();this.onEnd();}
 cancel(){const id=this.drag?.id;this.drag=null;this.canvas.style.cursor='';if(id!==undefined)try{this.canvas.releasePointerCapture(id);}catch{}}
 key(e){
  const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
  if(!delta||e.ctrlKey||e.altKey||e.metaKey||!this.getBounds())return;
  e.preventDefault();this.onStart();const b=this.getBounds(),step=e.shiftKey?10:2;
  this.place(b.x+delta[0]*step,b.y+delta[1]*step);this.onEnd();
 }
}
if(typeof module!=='undefined'&&module.exports)module.exports={CaptionDrag};else root.CaptionDrag=CaptionDrag;
})(typeof globalThis!=='undefined'?globalThis:this);
