'use strict';
const {readHistoryPage,normalizeHistory}=require('../pocket-history.cjs');
const {PocketFrames}=require('../pocket-adapter.cjs');
function createPocket({BrowserWindow,service}){
 let win=null,generation=0;
 const state={available:true,opened:false,received:0,rejected:0,lastReceived:null,error:null,message:'Pocket не открыт. Нажми «Подключить Pocket».'};
 function allowed(url){try{const u=new URL(url);return u.protocol==='https:'&&(u.hostname==='pocketoption.com'||u.hostname.endsWith('.pocketoption.com'));}catch{return false;}}
 async function open(){
  if(win&&!win.isDestroyed()){win.show();win.focus();return;}
  const current=++generation;
  win=new BrowserWindow({width:1280,height:900,backgroundColor:'#0c1511',title:'Pocket Option · подключение сделок',webPreferences:{partition:'pocket-session-'+current,nodeIntegration:false,contextIsolation:true,sandbox:true}});
  const target=win;state.opened=true;state.error=null;state.message='Загружаем сайт Pocket…';
  let timer=null,failed=false;
  const home='https://pocketoption.com/ru/cabinet/';
  const active=()=>current===generation&&!target.isDestroyed();
  function fail(message){
   if(!active()||failed)return;
   failed=true;clearTimeout(timer);state.error=message;state.message='Сайт Pocket не загрузился.';
   const safe=message.replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]));
   const html='<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'"><style>body{background:#0c1511;color:#e6f2e9;font:20px system-ui;padding:60px;line-height:1.6}a{display:inline-block;background:#b5fa65;color:#15200d;padding:12px 24px;border-radius:12px;text-decoration:none}p{max-width:850px}</style><h1>Не удалось открыть Pocket</h1><p>'+safe+'</p><p>Сделки не подключены. Можно повторить загрузку. Если ошибка повторится, пришли снимок этого окна.</p><a href="'+home+'">Повторить загрузку</a>';
   target.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(html)).catch(()=>{});
  }
  function arm(){clearTimeout(timer);timer=setTimeout(()=>fail('Загрузка сайта заняла больше 30 секунд.'),30000);timer.unref?.();}
  function navigate(url){
   failed=false;state.message='Загружаем сайт Pocket…';arm();
   return target.loadURL(url).catch(e=>{if(e.code!=='ERR_ABORTED')fail('Ошибка загрузки: '+(String(e.code||'UNKNOWN').replace(/[^A-Z0-9_-]/g,'').slice(0,60)));});
  }
  target.webContents.on('did-fail-load',(_e,code,description,_url,main)=>{if(main&&code!==-3)fail('Ошибка загрузки: '+String(description).replace(/[^A-Z0-9_-]/g,'').slice(0,60)+' ('+code+').');});
  target.webContents.on('did-finish-load',()=>{
   if(!active()||failed)return;clearTimeout(timer);
   state.message='Страница Pocket загружена. Войди на сайте или открой историю сделок.';
  });
  target.webContents.on('render-process-gone',()=>fail('Окно сайта завершило работу. Повтори загрузку.'));
  target.on('closed',()=>clearTimeout(timer));
  target.webContents.session.setPermissionRequestHandler((_wc,_p,cb)=>cb(false));
  target.webContents.setWindowOpenHandler(({url})=>{if(allowed(url))navigate(url);return {action:'deny'};});
  for(const name of ['will-navigate','will-redirect'])target.webContents.on(name,(event,legacyURL)=>{const url=event.url||legacyURL;if(failed&&url===home){event.preventDefault();void navigate(home);return;}if(!allowed(url)){event.preventDefault();fail('Переход за пределы официального сайта остановлен.');}});
  const frames=new PocketFrames((trade,live)=>{
   if(service.ingestPocket(trade,{live}))state.received++;state.lastReceived=new Date().toISOString();state.error=null;state.message='Закрытые сделки получены. История содержит только переданные сайтом сделки.';
  },message=>{state.rejected++;state.error=message;});
  const sockets=new Set();
  target.webContents.debugger.on('message',(_event,method,p)=>{
   if(current!==generation)return;
   if(method==='Network.webSocketCreated'){if(p.url.startsWith('wss://'))sockets.add(p.requestId);}
   if(method==='Network.webSocketFrameReceived'&&sockets.has(p.requestId))frames.receive(p.requestId,p.response.opcode,p.response.payloadData);
   if(method==='Network.webSocketClosed'){sockets.delete(p.requestId);frames.clear(p.requestId);}
  });
  target.webContents.debugger.on('detach',()=>{if(current===generation&&state.opened){state.error='Чтение API отключилось. Закрой окно Pocket и подключи заново.';}});
  target.on('closed',()=>{if(current!==generation)return;win=null;state.opened=false;state.message='Окно Pocket закрыто. Новые сделки не поступают.';});
  // Network observation must never gate navigation: a stalled command used to leave about:blank.
  try{
   target.webContents.debugger.attach('1.3');
   const networkTimer=setTimeout(()=>{if(active())state.error='Автоматическое чтение сделок не включилось. Можно импортировать открытую историю.';},5000);networkTimer.unref?.();
   Promise.resolve(target.webContents.debugger.sendCommand('Network.enable')).catch(()=>{if(active())state.error='Автоматическое чтение недоступно. Можно импортировать открытую историю.';}).finally(()=>clearTimeout(networkTimer));
  }catch{state.error='Автоматическое чтение недоступно. Можно импортировать открытую историю.';}
  await navigate(home);
 }
 async function history({account='real',from,to}={}){
  if(!['real','demo'].includes(account)||![from,to].every(v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v))||from>to)throw Error('Выбери счёт и период истории.');
  await open();
  if(!win||win.isDestroyed())throw Error('Окно Pocket закрыто.');
  const url=new URL('https://pocketoption.com/ru/cabinet/'+(account==='demo'?'demo-trading-history/':'trading-history/'));
  url.search=new URLSearchParams({currency:'',date_from:from,date_to:to,asset:'',ticket:''}).toString();
  await win.loadURL(url.href);win.show();
  state.message='Открыта история. Дождись таблицы и нажми «Прочитать открытую историю» в панели.';
  return {opened:true};
 }
 async function readHistory(){
  if(!win||win.isDestroyed())throw Error('Сначала открой историю Pocket.');
  const target=win,current=generation,before=target.webContents.getURL();
  if(!allowed(before))throw Error('Ожидается официальный сайт Pocket.');
  const result=await target.webContents.executeJavaScriptInIsolatedWorld(1001,[{code:'('+readHistoryPage.toString()+')()'}]);
  if(current!==generation||target.isDestroyed()||target.webContents.getURL()!==before)throw Error('Страница изменилась. Повтори чтение.');
  if(result?.error){state.error=result.error;throw Error(result.error);}
  if(!result||!Array.isArray(result.rows)||result.rows.length>5000)throw Error('Некорректная таблица истории.');
  // Validate the entire visible page before any writes. Unknown values are never invented.
  const trades=result.rows.map(row=>normalizeHistory(row,result.account));
  const imported=service.ingestHistory(trades);
  state.received+=imported;state.error=null;state.message='История: прочитано '+trades.length+', добавлено '+imported+'. Импортирована только открытая страница таблицы.';
  return {imported,read:trades.length,account:result.account,currencies:[...new Set(trades.map(t=>t.currency))]};
 }
 function disconnect(){generation++;const target=win;win=null;state.opened=false;state.message='Отключено. Для нового подключения войди на сайте снова.';if(target&&!target.isDestroyed()){const session=target.webContents.session;target.destroy();session.clearStorageData().catch(()=>{});}}
 return {open,history,readHistory,disconnect,status:()=>({...state})};
}
module.exports={createPocket};
