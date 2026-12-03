const {test}=require('node:test'),assert=require('node:assert/strict');
const {CaptionDrag}=require('../caption-drag');
function fixture({width=1200,height=630,rect={left:10,top:20,width:600,height:315}}={}){
 const handlers={},positions=[],captures=[],classes=new Set();let bounds={x:54,y:538,width:320,height:36,margin:16},starts=0,ends=0;
 const canvas={width,height,style:{},classList:{toggle:(c,on)=>on?classes.add(c):classes.delete(c)},addEventListener:(name,fn)=>handlers[name]=fn,getBoundingClientRect:()=>rect,focus(){},setPointerCapture:id=>captures.push(id),releasePointerCapture(){}};
 const drag=new CaptionDrag(canvas,{getBounds:()=>bounds,onStart:()=>starts++,onChange:p=>{positions.push(p);bounds={...bounds,x:p.x*width,y:p.y*height};},onEnd:()=>ends++});
 const send=(name,props={})=>{const e={button:0,isPrimary:true,pointerId:1,preventDefault(){this.prevented=true;},...props};handlers[name](e);return e;};
 const point=(x,y)=>{const scale=Math.min(rect.width/width,rect.height/height);return {clientX:rect.left+(rect.width-width*scale)/2+x*scale,clientY:rect.top+(rect.height-height*scale)/2+y*scale};};
 return {canvas,drag,send,point,positions,captures,classes,bounds:()=>bounds,setBounds:b=>bounds=b,starts:()=>starts,ends:()=>ends};
}
test('drag caption at preview scale, keep grab offset, clamp to edges and ignore other pointers',()=>{
 const f=fixture();f.drag.update();assert(f.classes.has('caption-movable'));
 f.send('pointerdown',f.point(500,100));assert.equal(f.starts(),0);
 f.send('pointermove',f.point(64,548));assert.equal(f.canvas.style.cursor,'grab');
 assert(f.send('pointerdown',f.point(64,548)).prevented);assert.deepEqual(f.captures,[1]);assert.equal(f.starts(),1);
 f.send('pointermove',{...f.point(364,398),pointerId:2});assert.equal(f.positions.length,0);
 f.send('pointermove',f.point(364,398));assert.equal(f.bounds().x,354);assert.equal(f.bounds().y,388);
 f.send('pointermove',f.point(5000,5000));assert.equal(f.bounds().x,864);assert.equal(f.bounds().y,578);
 f.send('pointerup');assert.equal(f.ends(),1);assert.equal(f.drag.drag,null);
 f.send('pointerdown',f.point(874,588));f.send('pointermove',f.point(-200,-200));assert.equal(f.bounds().x,16);assert.equal(f.bounds().y,16);
 f.send('pointercancel');assert.equal(f.ends(),2);assert.equal(f.canvas.style.cursor,'');
});
test('vertical letterboxing, keyboard precision, reset and resize cancellation',()=>{
 const f=fixture({width:1080,height:1920,rect:{left:30,top:40,width:250,height:640}});f.setBounds({x:72,y:1702,width:500,height:49,margin:16});
 f.send('pointerdown',f.point(82,1712));f.send('pointermove',f.point(282,1412));assert(Math.abs(f.bounds().x-272)<1e-8);assert(Math.abs(f.bounds().y-1402)<1e-8);f.send('pointerup');
 const x=f.bounds().x;assert(f.send('keydown',{key:'ArrowRight'}).prevented);assert.equal(f.bounds().x,x+2);
 f.send('keydown',{key:'ArrowUp',shiftKey:true});assert(Math.abs(f.bounds().y-1392)<1e-8);
 f.send('pointerdown',f.point(f.bounds().x+10,f.bounds().y+10));f.canvas.width=1200;f.send('pointermove',f.point(500,500));assert.equal(f.drag.drag,null);
 f.setBounds(null);f.drag.update();assert(!f.classes.has('caption-movable'));assert(!f.send('keydown',{key:'ArrowLeft'}).prevented);
});
