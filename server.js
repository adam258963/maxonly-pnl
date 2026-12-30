'use strict';
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const {randomBytes,randomUUID}=require('node:crypto');
const {validateTrade}=require('./trade.js');
const ChartTrace=require('./chart-trace.js');
function readChart(input){
 if(input===null||input===undefined)return null;
 try{return ChartTrace.validate(input);}catch(e){throw new ApiError(400,e.message);}
}
const backgroundStore=require('./background-store.cjs');
const {createVideoRenderer}=require('./video-renderer.cjs');
const {createScreenshotOcr,LIMIT:SCREENSHOT_LIMIT}=require('./screenshot-ocr.cjs');
const {createPoScreenshotStore}=require('./po-screenshot-store.cjs');
const DEFAULT_SETTINGS={theme:'orbit',format:'wide',nickname:'МаксOnly',avatarVersion:0,autoShow:true,caption:'',captionAnimation:'fade',captionPositions:{wide:null,story:null}};
class ApiError extends Error{constructor(status,message){super(message);this.status=status;}}
function settingsFor(input,previous=DEFAULT_SETTINGS){
 if(!input||!['orbit','prism','grid','custom'].includes(input.theme)||!['wide','story'].includes(input.format)||typeof input.nickname!=='string'||input.nickname.trim().length<1||input.nickname.length>24||/[\x00-\x1f]/.test(input.nickname))throw new ApiError(400,'Некорректные настройки оформления.');
 if(input.autoShow!==undefined&&typeof input.autoShow!=='boolean')throw new ApiError(400,'Некорректный режим показа.');
 const caption=input.caption===undefined?(previous.caption??''):input.caption,captionAnimation=input.captionAnimation===undefined?(previous.captionAnimation??'fade'):input.captionAnimation;
 if(typeof caption!=='string'||caption.length>120||/[\x00-\x1f\x7f]/.test(caption)||!['none','fade'].includes(captionAnimation))throw new ApiError(400,'Текст: до 120 символов. Выбери появление текста из списка.');
 const positions=input.captionPositions===undefined?(previous.captionPositions??DEFAULT_SETTINGS.captionPositions):input.captionPositions,captionPositions={};
 if(!positions||typeof positions!=='object'||Array.isArray(positions))throw new ApiError(400,'Некорректная позиция текста.');
 for(const format of ['wide','story']){const p=positions[format];if(p===null||p===undefined){captionPositions[format]=null;continue;}if(typeof p!=='object'||Array.isArray(p)||![p.x,p.y].every(n=>Number.isFinite(n)&&n>=0&&n<=1))throw new ApiError(400,'Некорректная позиция текста.');captionPositions[format]={x:p.x,y:p.y};}
 const background=backgroundStore.metadata(previous.background);if(input.theme==='custom'&&!background)throw new ApiError(400,'Сначала загрузи свой фон.');
 return {background,caption:caption.trim(),captionAnimation,captionPositions,autoShow:input.autoShow??previous.autoShow??true,theme:input.theme,format:input.format,nickname:input.nickname.trim(),avatarVersion:previous.avatarVersion};
}
function createApp({port=3210,dataDir=path.join(__dirname,'data'),videoBinary}={}){
 if(!Number.isInteger(port)||port<1024||port>65535)throw Error('PORT должен быть целым числом 1024–65535.');
 const origin=`http://127.0.0.1:${port}`,token=randomBytes(32).toString('hex'),file=path.join(dataDir,'state.json');
 fs.mkdirSync(dataDir,{recursive:true});
 let state={version:1,settings:{...DEFAULT_SETTINGS},trades:[],charts:{}};
 if(fs.existsSync(file)){
  const disk=JSON.parse(fs.readFileSync(file,'utf8'));
  if(disk.version!==1||!Array.isArray(disk.trades)||disk.trades.length>5000)throw Error('Некорректный state.json. Сделайте резервную копию и проверьте файл.');
  const ids=new Set();const trades=disk.trades.map(t=>{const clean=validateTrade(t);if(ids.has(clean.id))throw Error('Повтор ID в state.json');ids.add(clean.id);return clean;});
  if(!Number.isSafeInteger(disk.settings.avatarVersion)||disk.settings.avatarVersion<0)throw Error('Некорректная версия аватара');
  const charts={};
  for(const [id,chart] of Object.entries(disk.charts||{}))if(ids.has(id))charts[id]=readChart(chart);
  state={version:1,settings:settingsFor(disk.settings,disk.settings),trades,charts};
 }
 function commit(next){const tmp=file+'.tmp';fs.writeFileSync(tmp,JSON.stringify(next),{mode:0o600});fs.renameSync(tmp,file);state=next;}
 const videos=createVideoRenderer({dataDir,...(videoBinary?{binary:videoBinary}:{})});
 const screenshots=createScreenshotOcr(),poScreenshots=createPoScreenshotStore(dataDir);
 let pocket=null,updates=null;
 const clients=new Set(),events=[];let sequence=0;const instance=randomBytes(8).toString('hex');
 function emit(trade){const event={id:`${instance}:${++sequence}`,trade,settings:{...state.settings,chart:state.charts[trade.id]||null}};events.push(event);if(events.length>500)events.shift();const wire=`id: ${event.id}\nevent: trade\ndata: ${JSON.stringify(event)}\n\n`;for(const res of clients){if(!res.write(wire)){res.end();clients.delete(res);}}return event;}
 const heartbeat=setInterval(()=>{for(const res of clients)res.write(': heartbeat\n\n');},15000);heartbeat.unref();
 function json(res,status,body){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(body));}
 async function body(req,limit=16384){const chunks=[];let size=0;for await(const b of req){size+=b.length;if(size>limit)throw new ApiError(413,'Слишком большой запрос.');chunks.push(b);}return Buffer.concat(chunks);}
 async function jsonBody(req,limit){if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))throw new ApiError(415,'Нужен Content-Type: application/json');try{return JSON.parse((await body(req,limit)).toString('utf8'));}catch(e){if(e instanceof ApiError)throw e;throw new ApiError(400,'Некорректный JSON.');}}
 const assets={'/export-name.js':'export-name.js','/chart-art.js':'chart-art.js','/chart-trace.js':'chart-trace.js','/chart-control.js':'chart-control.js','/chart.css':'chart.css','/summary-cards.js':'summary-cards.js','/po-screenshots.js':'po-screenshots.js','/studio-ui.js':'studio-ui.js','/screenshot-import.js':'screenshot-import.js','/video-export.js':'video-export.js','/caption-drag.js':'caption-drag.js','/caption-motion.js':'caption-motion.js','/background-media.js':'background-media.js','/updates-ui.js':'updates-ui.js','/stats.js':'stats.js','/overlay-diagnostic.js':'overlay-diagnostic.js','/':'panel.html','/panel.html':'panel.html','/panel.js':'panel.js','/panel.css':'panel.css','/overlay.html':'overlay.html','/overlay.js':'overlay.js','/overlay.css':'overlay.css','/overlay-queue.js':'overlay-queue.js','/index.html':'index.html','/app.js':'app.js','/style.css':'style.css','/card.js':'card.js','/trade.js':'trade.js'};
 async function handler(req,res){try{
  res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Cross-Origin-Resource-Policy','same-origin');
  if(req.headers.host!==`127.0.0.1:${port}`)throw new ApiError(403,'Открывайте сервер через '+origin);
  if(req.headers.origin&&req.headers.origin!==origin)throw new ApiError(403,'Чужой Origin запрещён.');
  if(req.headers['sec-fetch-site']==='cross-site')throw new ApiError(403,'Чужой сайт запрещён.');
  const url=new URL(req.url,origin),route=url.pathname;
  const screenshotRoute=/^\/screenshot\/([a-f0-9-]{36})(?:\/(cancel))?$/.exec(route);
  if(req.method==='GET'&&screenshotRoute&&!screenshotRoute[2])return json(res,200,screenshots.get(screenshotRoute[1]));
  if(['GET','HEAD'].includes(req.method)&&route.startsWith('/background/')){if(backgroundStore.serve(req,res,dataDir,route.slice(12)))return;throw new ApiError(404,'Фон не найден.');}
  const videoRoute=/^\/video-export\/([a-f0-9-]{36})(?:\/(video\.mp4|cancel))?$/.exec(route);
  if(videoRoute&&['GET','HEAD'].includes(req.method)){if(videoRoute[2]==='video.mp4')return videos.serve(req,res,videoRoute[1]);if(!videoRoute[2]&&req.method==='GET')return json(res,200,videos.get(videoRoute[1]));}
  if(req.method==='GET'&&route==='/api/session')return json(res,200,{token,origin,stage:2});
  if(req.method==='GET'&&route==='/api/health')return json(res,200,{version:'0.14.2',overlays:[...clients].filter(r=>r.isOverlay).length,pocketConnected:!!pocket?.status().opened,pocket:pocket?.status()||{available:false,message:'Подключение доступно в Windows-приложении.'}});
  if(req.method==='GET'&&route==='/api/updates')return json(res,200,updates?.status()||{enabled:false,version:require('./package.json').version,busy:false,phase:'disabled',message:'Обновления доступны в установленном Windows-приложении. Открой его через меню «Пуск».'});
  if(req.method==='GET'&&route==='/api/po-screenshots')return json(res,200,poScreenshots.get());
  if(req.method==='GET'&&route==='/api/state')return json(res,200,{settings:state.settings,trades:state.trades,charts:state.charts});
  if(req.method==='GET'&&route==='/events'){
   res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache, no-transform','Connection':'keep-alive'});res.write('retry: 1500\n\n');
   const last=req.headers['last-event-id'];if(last){const at=events.findIndex(e=>e.id===last);if(at>=0){for(const event of events.slice(at+1))res.write(`id: ${event.id}\nevent: trade\ndata: ${JSON.stringify(event)}\n\n`);}else res.write('event: reset\ndata: {}\n\n');}
   res.write('event: ready\ndata: {}\n\n');res.isOverlay=url.searchParams.get('role')==='overlay';clients.add(res);res.on('close',()=>clients.delete(res));return;
  }
  if(req.method==='POST'){
   if(req.headers['x-pnl-token']!==token)throw new ApiError(403,'Нет локального ключа. Обновите панель после перезапуска сервера.');
   if(route==='/screenshot/recognize'){
    if(req.headers['content-type']!=='image/png')throw new ApiError(415,'Нужно изображение PNG.');
    return json(res,202,screenshots.start(await body(req,SCREENSHOT_LIMIT)));
   }
   if(screenshotRoute?.[2]==='cancel')return json(res,200,await screenshots.cancel(screenshotRoute[1]));
   if(route==='/screenshot-trade'){
    const input=await jsonBody(req),job=screenshots.completed(input?.jobId);
    if(!Number.isInteger(input.index)||input.index<0||input.index>=job.result.drafts.length)throw new ApiError(400,'Выбери распознанную сделку.');
    const trade=screenshotTrade(input);saveCard(trade,readChart(input.chart));return json(res,201,{duplicate:false,trade});
   }
   if(route==='/po-screenshots'){
    const input=await jsonBody(req),job=screenshots.completed(input?.jobId);
    return json(res,201,{batch:poScreenshots.stage(job,input.filename,input.account)});
   }
   if(route==='/po-screenshots/card'){
    const input=await jsonBody(req),row=poScreenshots.row(input.batchId,input.rowId);
    const fields=input.fields===undefined?row:input.fields;
    if(!fields||typeof fields!=='object'||Array.isArray(fields))throw new ApiError(400,'Проверь поля сделки.');
    const trade=screenshotTrade({...fields,account:input.account,expiration:fields.expiration||undefined});
    if(state.trades.length>=5000)throw new ApiError(409,'История заполнена: лимит 5000 сделок.');
    const chart=readChart(input.chart),batch=poScreenshots.remember(input.batchId,input.rowId,trade);
    saveCard(trade,chart);return json(res,201,{trade,batch});
   }
   if(route==='/video-export')return json(res,202,videos.start(await jsonBody(req,32*1024*1024)));
   if(videoRoute?.[2]==='cancel')return json(res,200,await videos.cancel(videoRoute[1]));
   if(route==='/updates/check'){if(!updates)throw new ApiError(409,'Открой установленное Windows-приложение.');await jsonBody(req);Promise.resolve(updates.check()).catch(()=>{});return json(res,202,updates.status());}
   if(route==='/pocket/open'){if(!pocket)throw new ApiError(409,'Запусти Windows-приложение.');await pocket.open();return json(res,200,pocket.status());}
   if(route==='/pocket/history'){if(!pocket)throw new ApiError(409,'Запусти приложение.');try{return json(res,200,await pocket.history(await jsonBody(req)));}catch(e){throw new ApiError(400,e.message);}}
   if(route==='/pocket/read-history'){if(!pocket)throw new ApiError(409,'Запусти приложение.');try{return json(res,200,await pocket.readHistory());}catch(e){throw new ApiError(400,e.message);}}
   if(route==='/pocket/disconnect'){pocket?.disconnect();return json(res,200,{disconnected:true});}
   if(route==='/trade'||route==='/manual-trade'||route==='/summary-card'){
    const input=await jsonBody(req);let trade;try{if(input?.source!==(route==='/summary-card'?'SUMMARY':route==='/manual-trade'?'MANUAL':'TEST'))throw new ApiError(400,'Реальные сделки принимаются только из окна Pocket.');trade=validateTrade(input);}catch(e){throw e instanceof ApiError?e:new ApiError(400,e.message);}
    const old=state.trades.find(t=>t.id===trade.id);if(old){if(JSON.stringify(old)!==JSON.stringify(trade))throw new ApiError(409,'Этот ID уже принадлежит другой сделке.');return json(res,200,{duplicate:true,trade:old});}
    saveCard(trade,readChart(input.chart));return json(res,201,{duplicate:false,trade});
   }
   if(route==='/card-chart'){
    const input=await jsonBody(req),id=input?.id;
    if(!state.trades.some(t=>t.id===id))throw new ApiError(404,'Карточка не найдена.');
    if(input.chart===undefined)throw new ApiError(400,'Не передан график.');
    const chart=readChart(input.chart),charts={...state.charts};
    if(chart)charts[id]=chart;else delete charts[id];
    commit({...state,charts});
    for(const client of clients)client.write('event: history\ndata: {}\n\n');
    return json(res,200,{id,chart});
   }
   if(route==='/show'){const input=await jsonBody(req),trade=state.trades.find(t=>t.id===input?.id);if(!trade)throw new ApiError(404,'Сделка не найдена.');emit(trade);return json(res,200,{shown:true});}
   if(route==='/settings'){const input=await jsonBody(req);commit({...state,settings:settingsFor(input,state.settings)});return json(res,200,state.settings);}
   if(route==='/background'){
    const mime=req.headers['content-type'];if(!['image/png','image/jpeg','image/webp','video/mp4','video/webm'].includes(mime))throw new ApiError(415,'Неподдерживаемый тип фона.');
    if(Number(req.headers['content-length'])>backgroundStore.LIMIT)throw new ApiError(413,'Файл больше 100 МБ.');
    const bytes=await body(req,backgroundStore.LIMIT);let background;try{background=backgroundStore.save(dataDir,bytes,mime);}catch(e){throw new ApiError(400,e.message);}
    commit({...state,settings:{...state.settings,theme:'custom',background}});for(const client of clients)client.write('event: history\ndata: {}\n\n');return json(res,200,state.settings);
   }
   if(route==='/avatar'){
    if(req.headers['content-type']!=='image/png')throw new ApiError(415,'Для общего аватара нужен PNG.');
    const png=await body(req,3*1024*1024);if(png.length<33||!png.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))||png.toString('ascii',12,16)!=='IHDR'||png.readUInt32BE(16)<1||png.readUInt32BE(20)<1||png.readUInt32BE(16)>4096||png.readUInt32BE(20)>4096)throw new ApiError(400,'Нужен PNG до 4096 × 4096 и 3 МБ.');
    fs.writeFileSync(path.join(dataDir,'avatar.png.tmp'),png);fs.renameSync(path.join(dataDir,'avatar.png.tmp'),path.join(dataDir,'avatar.png'));
    commit({...state,settings:{...state.settings,avatarVersion:state.settings.avatarVersion+1}});return json(res,200,state.settings);
   }
   throw new ApiError(404,'Маршрут не найден.');
  }
  if(req.method==='GET'&&(assets[route]||route==='/avatar.png')){
   const filename=route==='/avatar.png'?(fs.existsSync(path.join(dataDir,'avatar.png'))?path.join(dataDir,'avatar.png'):path.join(__dirname,'avatar.png')):path.join(__dirname,assets[route]);
   if(!fs.existsSync(filename))throw new ApiError(404,'Файл не найден.');
   const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png'};
   res.writeHead(200,{'Content-Type':types[path.extname(filename)],'Cache-Control':'no-store','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' blob: data:; media-src 'self' blob:; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'"});return res.end(fs.readFileSync(filename));
  }
  throw new ApiError(req.method==='GET'?404:405,'Маршрут или метод не поддерживается.');
 }catch(e){if(!res.headersSent)json(res,e.status||500,{error:e.status?e.message:'Ошибка сервера. Проверьте доступ к папке data.'});else res.end();if(!e.status)console.error(e.message);}}
 function screenshotTrade(input){
  try{return validateTrade({id:'SHOT-'+randomUUID(),source:'SCREENSHOT',status:'closed',closedAt:new Date().toISOString(),account:input.account,pair:input.pair,currency:input.currency,stake:input.stake,total:input.total,profit:input.total-input.stake,...(input.expiration===undefined?{}:{expiration:input.expiration})});}catch(e){throw new ApiError(400,e.message);}
 }
 function saveCard(trade,chart){
  if(state.trades.length>=5000)throw new ApiError(409,'История заполнена: лимит 5000 сделок.');
  const charts=chart?{...state.charts,[trade.id]:chart}:state.charts;
  commit({...state,charts,trades:[...state.trades,trade]});if(state.settings.autoShow)emit(trade);for(const client of clients)client.write('event: history\ndata: {}\n\n');
 }
 const server=http.createServer(handler);server.requestTimeout=120000;server.headersTimeout=10000;
 function close(){videos.dispose();screenshots.dispose();clearInterval(heartbeat);for(const res of clients)res.end();clients.clear();server.close();}
 function ingestPocket(input,{live=false}={}){
  if(!['POCKET','POCKET_HISTORY'].includes(input.source))throw Error('Ожидалась сделка Pocket.');
  const trade=validateTrade(input),old=state.trades.find(t=>t.id===trade.id);
  if(old){if(JSON.stringify(old)!==JSON.stringify(trade))throw Error('Pocket передал изменённую сделку с тем же ID.');return false;}
  if(state.trades.length>=5000)throw Error('История заполнена: лимит 5000 сделок.');
  commit({...state,trades:[...state.trades,trade]});
  // History snapshots never flood OBS. Only newly closed live events are shown.
  if(live&&trade.source==='POCKET'&&state.settings.autoShow)emit(trade);
  for(const client of clients)client.write('event: history\ndata: {}\n\n');
  return true;
 }
 function ingestHistory(inputs){
  const staged=new Map(state.trades.map(t=>[t.id,t]));let added=0;
  for(const input of inputs){if(input.source!=='POCKET_HISTORY')throw Error('Ожидалась история Pocket.');const trade=validateTrade(input),old=staged.get(trade.id);if(old){if(JSON.stringify(old)!==JSON.stringify(trade))throw Error('История содержит изменённую сделку с тем же ID.');}else{staged.set(trade.id,trade);added++;}}
  if(staged.size>5000)throw Error('История заполнена: лимит 5000 сделок.');
  if(added){commit({...state,trades:[...staged.values()]});for(const client of clients)client.write('event: history\ndata: {}\n\n');}
  return added;
 }
 return {server,handler,close,origin,ingestPocket,ingestHistory,setPocketController(controller){pocket=controller;},setUpdateController(controller){updates=controller;}};
}
if(require.main===module){try{const app=createApp({port:Number(process.env.PORT||3210)});app.server.on('error',e=>{console.error('Не удалось запустить сервер:',e.message);process.exitCode=1;app.close();});app.server.listen(Number(process.env.PORT||3210),'127.0.0.1',()=>console.log(`Панель: ${app.origin}\nOBS: ${app.origin}/overlay.html\nРежим TEST. Для остановки нажмите Ctrl+C.`));process.on('SIGINT',()=>app.close());process.on('SIGTERM',()=>app.close());}catch(e){console.error(e.message);process.exitCode=1;}}
module.exports={createApp};
