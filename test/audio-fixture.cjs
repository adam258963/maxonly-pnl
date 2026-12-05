'use strict';
// Synthetic moving image + timed tone, with silence at both ends. No user media.
const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
function makeAudioFixture(binary,dir){
 const rate=48000,frames=rate*2,pcm=Buffer.alloc(frames*2);
 for(let i=0;i<frames;i++){const t=i/rate;pcm.writeInt16LE(t>=.5&&t<1.5?Math.round(Math.sin(2*Math.PI*440*t)*12000):0,i*2);}
 const wav=Buffer.alloc(44);wav.write('RIFF',0);wav.writeUInt32LE(36+pcm.length,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(rate,24);wav.writeUInt32LE(rate*2,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(pcm.length,40);
 const video=path.join(dir,'source.webm'),audio=path.join(dir,'tone.wav'),result=path.join(dir,'source-audio.mp4');
 fs.writeFileSync(video,Buffer.from(require('./media-fixture.json').webm,'base64'));fs.writeFileSync(audio,Buffer.concat([wav,pcm]));
 execFileSync(binary,['-v','error','-y','-i',video,'-i',audio,'-map','0:v:0','-map','1:a:0','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-b:a','128k','-t','2','-movflags','+faststart',result],{stdio:'pipe'});
 return fs.readFileSync(result);
}
function boxes(bytes,start=0,end=bytes.length){const rows=[];for(let at=start;at+8<=end;){const size=bytes.readUInt32BE(at);if(size<8||at+size>end)throw Error('Malformed MP4 box');rows.push({type:bytes.toString('ascii',at+4,at+8),start:at,size});at+=size;}return rows;}
function hasAudio(bytes){const moov=boxes(bytes).find(b=>b.type==='moov');if(!moov)throw Error('Missing MP4 metadata');for(const trak of boxes(bytes,moov.start+8,moov.start+moov.size).filter(b=>b.type==='trak')){const mdia=boxes(bytes,trak.start+8,trak.start+trak.size).find(b=>b.type==='mdia');if(!mdia)continue;const handler=boxes(bytes,mdia.start+8,mdia.start+mdia.size).find(b=>b.type==='hdlr');if(handler&&bytes.toString('ascii',handler.start+16,handler.start+20)==='soun')return true;}return false;}
function decodeAudio(binary,file){return execFileSync(binary,['-v','error','-i',file,'-map','0:a:0','-ac','1','-ar','8000','-f','s16le','pipe:1'],{maxBuffer:4*1024*1024});}
function rms(pcm,at,seconds=.08){const start=Math.floor(at*8000)*2,end=Math.min(pcm.length,start+Math.floor(seconds*8000)*2);let sum=0,count=0;for(let i=start;i<end;i+=2){sum+=pcm.readInt16LE(i)**2;count++;}if(!count)throw Error('Audio window outside output');return Math.sqrt(sum/count);}
module.exports={makeAudioFixture,hasAudio,decodeAudio,rms};
