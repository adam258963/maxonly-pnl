'use strict';
const fs=require('node:fs'),path=require('node:path'),{createHash,randomBytes}=require('node:crypto');
const LIMIT=100*1024*1024;
function detect(b){
 if(b.length>=24&&b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return 'image/png';
 if(b.length>=4&&b[0]===255&&b[1]===216&&b[2]===255)return 'image/jpeg';
 if(b.length>=12&&b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP')return 'image/webp';
 if(b.length>=12&&b.toString('ascii',4,8)==='ftyp')return 'video/mp4';
 if(b.length>=4&&b.subarray(0,4).equals(Buffer.from([26,69,223,163])))return 'video/webm';
 return null;
}
function metadata(v){if(v==null)return null;if(!v||! /^[a-f0-9]{64}$/.test(v.id)||!['image/png','image/jpeg','image/webp','video/mp4','video/webm'].includes(v.mime)||!Number.isSafeInteger(v.size)||v.size<=0||v.size>LIMIT)throw Error('Некорректные данные фона.');return {id:v.id,mime:v.mime,size:v.size};}
function save(dataDir,bytes,mime){if(bytes.length===0||bytes.length>LIMIT||detect(bytes)!==mime)throw Error('Нужен PNG, JPG, WebP, MP4 или WebM до 100 МБ.');const id=createHash('sha256').update(bytes).digest('hex'),dir=path.join(dataDir,'backgrounds');fs.mkdirSync(dir,{recursive:true});const filename=path.join(dir,id);if(!fs.existsSync(filename)){const tmp=filename+'.'+randomBytes(8).toString('hex')+'.tmp';try{fs.writeFileSync(tmp,bytes,{mode:0o600});fs.renameSync(tmp,filename);}finally{fs.rmSync(tmp,{force:true});}}return {id,mime,size:bytes.length};}
function serve(req,res,dataDir,id){
 if(!/^[a-f0-9]{64}$/.test(id))return false;
 const filename=path.join(dataDir,'backgrounds',id);if(!fs.existsSync(filename))return false;
 const size=fs.statSync(filename).size,head=Buffer.alloc(32),fd=fs.openSync(filename,'r');try{fs.readSync(fd,head,0,32,0);}finally{fs.closeSync(fd);}const mime=detect(head);if(!mime)return false;
 let start=0,end=size-1,status=200;
 if(req.headers.range){const m=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range);if(!m||(!m[1]&&!m[2])){res.writeHead(416,{'Content-Range':`bytes */${size}`});res.end();return true;}
  if(!m[1]){const n=Number(m[2]);start=Math.max(0,size-n);if(n<=0)start=size;}else{start=Number(m[1]);if(m[2])end=Math.min(Number(m[2]),size-1);}
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>=size||start>end){res.writeHead(416,{'Content-Range':`bytes */${size}`});res.end();return true;}status=206;
 }
 const headers={'Content-Type':mime,'Content-Length':end-start+1,'Accept-Ranges':'bytes','Cache-Control':'private, max-age=31536000, immutable'};if(status===206)headers['Content-Range']=`bytes ${start}-${end}/${size}`;res.writeHead(status,headers);
 if(req.method==='HEAD'){res.end();return true;}
 const stream=fs.createReadStream(filename,{start,end});stream.on('error',()=>res.destroy());res.on('close',()=>stream.destroy());stream.pipe(res);return true;
}
module.exports={LIMIT,detect,metadata,save,serve};
