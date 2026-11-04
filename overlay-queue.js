'use strict';
(function(root){
// Total on-screen time is 8000 ms, including the 350 ms entry/exit animations.
class OverlayQueue{
 constructor({render,show,hide,clear,onError=()=>{},schedule=(fn,ms)=>root.setTimeout(fn,ms)}){Object.assign(this,{render,show,hide,clear,onError,schedule});this.items=[];this.seen=new Set();this.busy=false;}
 push(event){if(!event||typeof event.id!=='string'||this.seen.has(event.id))return;this.seen.add(event.id);if(this.seen.size>2000)this.seen.delete(this.seen.values().next().value);this.items.push(event);this.next();}
 async next(){if(this.busy||!this.items.length)return;this.busy=true;const event=this.items.shift();try{await this.render(event);this.show();this.schedule(()=>this.hide(),7650);this.schedule(()=>{this.clear();this.busy=false;this.next();},8000);}catch(e){this.onError(e);this.clear();this.busy=false;this.next();}}
}
if(typeof module!=='undefined'&&module.exports)module.exports={OverlayQueue};else root.OverlayQueue=OverlayQueue;
})(typeof globalThis!=='undefined'?globalThis:this);
