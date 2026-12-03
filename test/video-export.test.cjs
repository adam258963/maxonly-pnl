'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const {recordingType,extension,secondsFor}=require('../video-export');

test('video selects an available container and never labels WebM as MP4',()=>{
 const mp4=recordingType({isTypeSupported:m=>m.startsWith('video/mp4')});assert.equal(extension(mp4),'mp4');
 const webm=recordingType({isTypeSupported:m=>m==='video/webm;codecs=vp8'});assert.equal(extension(webm),'webm');
 assert.throws(()=>recordingType({isTypeSupported:()=>false}));assert.throws(()=>extension('image/png'));
 assert.equal(secondsFor('source',{duration:2.5}),2.5);assert.equal(secondsFor('source',null),8);
 assert.equal(secondsFor('15',{duration:Infinity}),15);assert.throws(()=>secondsFor('source',{duration:Infinity}));assert.throws(()=>secondsFor('0',null));
});

function harness(){
 let clock=0,stoppedTracks=0,recorder,paint=[];
 const intervals=new Map(),timeouts=new Map();let sequence=0;
 const document=new EventTarget();document.hidden=false;
 document.createElement=tag=>{assert.equal(tag,'canvas');return {width:0,height:0,captureStream:()=>({getTracks:()=>[{stop(){stoppedTracks++;}}]})};};
 class Recorder{
  static isTypeSupported(mime){return mime.startsWith('video/webm');}
  constructor(_stream,options){recorder=this;this.mimeType=options.mimeType;this.state='inactive';}
  start(){this.state='recording';}
  stop(){this.state='inactive';queueMicrotask(()=>{this.ondataavailable?.({data:new Blob(['encoded-video'],{type:this.mimeType})});this.onstop?.();});}
 }
 const sandbox={document,MediaRecorder:Recorder,Blob,DOMException,performance:{now:()=>clock},setInterval:fn=>{intervals.set(++sequence,fn);return sequence;},clearInterval:id=>intervals.delete(id),setTimeout:(fn,delay)=>{timeouts.set(++sequence,{fn,at:clock+delay});return sequence;},clearTimeout:id=>timeouts.delete(id),PnlCard:{render(c,t,o){c.width=1200;c.height=630;paint.push(JSON.parse(JSON.stringify({t,o})));}}};sandbox.window=sandbox;
 vm.runInNewContext(fs.readFileSync(require.resolve('../video-export'),'utf8'),sandbox);
 return {api:sandbox.PnlVideo,document,paint,intervals,timeouts,get recorder(){return recorder;},get stoppedTracks(){return stoppedTracks;},advance(ms){clock+=ms;for(const fn of [...intervals.values()])fn();for(const [id,t] of [...timeouts])if(t.at<=clock){timeouts.delete(id);t.fn();}}};
}
test('recording freezes trade and caption, finishes as video and releases capture resources',async()=>{
 const h=harness(),trade={pair:'EUR/USD',total:19200},options={theme:'orbit',caption:'Мой текст',captionPositions:{wide:{x:.2,y:.4}}};
 const recording=h.api.exportCard({trade,options,duration:'8'});
 trade.total=0;options.caption='Changed';options.captionPositions.wide.x=.9;
 h.advance(400);assert(h.paint.at(-1).o.captionProgress>0);h.advance(7600);h.advance(100);
 const result=await recording;assert.equal(result.extension,'webm');assert.equal(result.blob.type,'video/webm;codecs=vp9');assert(result.blob.size>0);
 assert.equal(h.paint.at(-1).t.total,19200);assert.equal(h.paint.at(-1).o.caption,'Мой текст');assert.equal(h.paint.at(-1).o.captionPositions.wide.x,.2);
 assert.equal(h.stoppedTracks,1);assert.equal(h.intervals.size,0);assert.equal(h.timeouts.size,0);
});
test('cancel, hidden window and encoder failure reject without leaving a recording running',async()=>{
 for(const scenario of ['cancel','hidden','codec']){
  const h=harness(),abort=new AbortController(),recording=h.api.exportCard({trade:{},options:{theme:'orbit'},duration:'8',signal:abort.signal});
  if(scenario==='cancel')abort.abort();
  if(scenario==='hidden'){h.document.hidden=true;h.document.dispatchEvent(new Event('visibilitychange'));}
  if(scenario==='codec')h.recorder.onerror();
  await assert.rejects(recording,scenario==='cancel'?{name:'AbortError'}:/окно|Кодек/);
  assert.equal(h.stoppedTracks,1);assert.equal(h.intervals.size,0);assert.equal(h.timeouts.size,0);assert.equal(h.recorder.state,'inactive');
 }
});
