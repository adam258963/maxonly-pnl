const {test}=require('node:test');const assert=require('node:assert/strict');const {OverlayQueue}=require('../overlay-queue');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
test('8-second FIFO lifecycle and duplicate SSE suppression',async()=>{let clock=0;const timers=[],log=[];const q=new OverlayQueue({render:async e=>log.push('render:'+e.id),show:()=>log.push('show'),hide:()=>log.push('hide'),clear:()=>log.push('clear'),schedule:(fn,ms)=>timers.push({at:clock+ms,fn})});q.push({id:'1'});q.push({id:'1'});q.push({id:'2'});await tick();assert.deepEqual(log,['render:1','show']);assert.deepEqual(timers.map(t=>t.at),[7650,8000]);clock=7650;timers.shift().fn();assert.equal(log.at(-1),'hide');clock=8000;timers.shift().fn();await tick();assert.deepEqual(log,['render:1','show','hide','clear','render:2','show']);assert.deepEqual(timers.map(t=>t.at),[15650,16000]);clock=15650;timers.shift().fn();clock=16000;timers.shift().fn();assert.equal(q.busy,false);assert.equal(q.items.length,0);});
test('bad card does not block later cards',async()=>{const shown=[],errors=[];const q=new OverlayQueue({render:async e=>{if(e.id==='bad')throw Error('invalid');shown.push(e.id);},show(){},hide(){},clear(){},schedule(){},onError:e=>errors.push(e.message)});q.push({id:'bad'});q.push({id:'good'});await tick();assert.deepEqual(shown,['good']);assert.deepEqual(errors,['invalid']);});
test('browser timers are invoked with the window receiver, and card stays visible until timeout',async()=>{
 const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
 const timers=[],errors=[],log=[];
 const sandbox={recordTimer:(fn,delay)=>timers.push({fn,delay})};
 const context=vm.createContext(sandbox);
 vm.runInContext("globalThis.setTimeout=function(fn,delay){if(this!==globalThis)throw new TypeError('Illegal invocation');recordTimer(fn,delay);}",context);
 // Browser Web IDL methods reject an arbitrary instance as their receiver.
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../overlay-queue.js'),'utf8'),context);
 const q=new sandbox.OverlayQueue({render:async()=>log.push('render'),show:()=>log.push('show'),hide:()=>log.push('hide'),clear:()=>log.push('clear'),onError:e=>errors.push(e.message)});
 q.push({id:'browser-1'});await tick();
 assert.deepEqual(errors,[]);assert.deepEqual(log,['render','show']);
 assert.deepEqual(timers.map(t=>t.delay),[7650,8000]);timers[0].fn();timers[1].fn();
 assert.deepEqual(log,['render','show','hide','clear']);assert.equal(q.busy,false);
});
