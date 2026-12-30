'use strict';
const $=id=>document.getElementById(id);
let token='',trades=[],settings={theme:'orbit',format:'wide',nickname:'МаксOnly',avatarVersion:0},selected=null,avatar=null,visibleCount=100,avatarLoad=0,refreshRevision=0,captionDirty=false,captionPositions={wide:null,story:null},captionBounds=null;
const background=new BackgroundMedia({onFrame:renderPreview,onError:e=>status(e.message,true)});
const captionMotion=new CaptionMotion({onFrame:renderPreview});
const backgroundTransport=new BackgroundTransport(background);
let charts={};
const chartMotion=new ChartArt.Motion(renderPreview);
const chartInputs=new Map([
 ['/manual-trade',new ChartControl($('manual-chart'))],
 ['/summary-card',new ChartControl($('aggregate-chart'))],
 ['/po-screenshots/card',new ChartControl($('po-chart'))],
 ['/screenshot-trade',new ChartControl($('screenshot-chart'))]
]);
function cardRequest(route,options){
 const input=chartInputs.get(route);
 if(!input)return request(route,options);
 return input.create(async chart=>{
  const result=await request(route,chart?{...options,data:{...options.data,chart}}:options);
  // A concurrent SSE refresh can supersede the state request after this POST.
  if(chart&&!result.duplicate)charts[result.trade.id]=chart;
  return result;
 });
}
function captionOptions(){return {caption:$('caption').value,captionAnimation:$('caption-animation').value,captionPositions:{...captionPositions}};}
let startingMotion=false;
function renderPreview(){if(startingMotion)return;captionBounds=selected?PnlCard.render($('card'),selected,{...settings,...captionOptions(),chart:charts[selected.id],chartProgress:chartMotion.progress,captionProgress:captionMotion.progress,avatar,backgroundMedia:background.element}).caption:null;captionDrag.update();backgroundTransport.update();}
const captionDrag=new CaptionDrag($('card'),{getBounds:()=>captionBounds,onStart:()=>{captionMotion.stop();renderPreview();},onChange:position=>{captionPositions={...captionPositions,[settings.format==='story'?'story':'wide']:position};captionDirty=true;renderPreview();},onEnd:()=>status('Позиция текста изменена. Нажми «Применить оформление» для OBS.')});
$('caption-reset').addEventListener('click',()=>{captionDrag.cancel();captionPositions={...captionPositions,[settings.format==='story'?'story':'wide']:null};captionDirty=true;captionMotion.stop();renderPreview();status('Текст возвращён вниз. Нажми «Применить оформление».');});
for(const id of ['caption','caption-animation'])$(id).addEventListener('input',()=>{captionDirty=true;captionMotion.start(captionOptions());});
$('caption-preview').addEventListener('click',()=>captionMotion.start(captionOptions()));
async function loadBackground(){try{await background.load(settings);}catch(e){status(e.message,true);}}
let statusTimer;
function status(message,error=false){clearTimeout(statusTimer);$('status').textContent=message;$('status').classList.toggle('error',error);if(!error)statusTimer=setTimeout(()=>{$('status').textContent='';},7000);}
async function request(route,{method='GET',data,raw,type}={}){const headers={};if(method==='POST'){headers['X-Pnl-Token']=token;headers['Content-Type']=type||'application/json';}const res=await fetch(route,{method,headers,body:raw|| (data===undefined?undefined:JSON.stringify(data))});const result=await res.json();if(!res.ok)throw Error(result.error||`HTTP ${res.status}`);return result;}
const videoExport=new VideoExportControl({available:false,getInput:()=>{if(!selected)throw Error('Выбери сделку в истории.');return {trade:selected,options:{...settings,...captionOptions(),chart:charts[selected.id],avatar,backgroundMedia:background.element}};}});
function preview(){
 if(!selected)return;
 const hasChart=!!charts[selected.id];
 $('chart-replay').hidden=!hasChart;
 $('download-video').textContent=hasChart?'Скачать видео с анимацией':'Скачать видео';
 $('download').textContent=hasChart?'Скачать PNG без анимации':'Скачать PNG';
 $('card').hidden=false;$('empty-preview').hidden=true;renderPreview();$('dimensions').textContent=`${$('card').width} × ${$('card').height}`;$('selected-label').textContent=selected.pair+' · '+PnlCard.money(selected.total,selected.currency);$('show').disabled=$('download').disabled=false;videoExport.setAvailable(true);}
function loadAvatar(){const revision=++avatarLoad,img=new Image();img.onload=()=>{if(revision===avatarLoad){avatar=img;preview();}};img.onerror=()=>{if(revision===avatarLoad){avatar=null;preview();}};img.src='/avatar.png?v='+settings.avatarVersion;}
function replay(){
 if(!selected)return;
 const chart=charts[selected.id];
 // Both motions request an immediate first frame. Paint it once with
 // both progress values initialized, then let the animations run.
 startingMotion=true;
 try{chartMotion.start(chart);captionMotion.start(captionOptions());}
 finally{startingMotion=false;}
 preview();
 if(chart){
  $('card').scrollIntoView({block:'nearest',behavior:'instant'});
  if(background.element?.tagName==='VIDEO')background.play(true).catch(e=>status(e.message,true));
 }
}
$('chart-replay').addEventListener('click',replay);
function choose(t,{view=t?.source==='SUMMARY'?'aggregate':'editor'}={}){
 if(!t)return;
 StudioUI.showView(view);selected=t;
 replay();
 for(const row of $('trades').rows)row.classList.toggle('selected',row.dataset.id===t.id);
}
async function download(t){await background.load(settings);TradeData.validateTrade(t);const c=document.createElement('canvas');PnlCard.render(c,t,{...settings,...captionOptions(),chart:charts[t.id],avatar,backgroundMedia:background.element});c.toBlob(blob=>{if(!blob)return status('Не удалось создать PNG.',true);const a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download=ExportName.create('png');a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);status('PNG подготовлен.');},'image/png');}
$('report-date').value=PnlStats.localDay(new Date());
function filtered(){return PnlStats.select(trades,{day:$('report-date').value,period:$('period').value,account:'real',currency:$('report-currency').value,source:$('report-source').value});}
function clearSelection(){videoExport.setAvailable(false);captionMotion.stop();captionDrag.cancel();selected=null;chartMotion.stop();$('chart-replay').hidden=true;captionBounds=null;captionDrag.update();$('card').hidden=true;$('empty-preview').hidden=false;$('show').disabled=$('download').disabled=true;$('selected-label').textContent='Выбери сделку в истории';}
function reports(rows){const r=PnlStats.range($('report-date').value,$('period').value),last=new Date(r.end);last.setDate(last.getDate()-1);$('report-range').textContent=PnlStats.localDay(r.start)+' — '+PnlStats.localDay(last)+' · '+($('report-source').value==='history'?'время истории Pocket':Intl.DateTimeFormat().resolvedOptions().timeZone)+' · неделя с понедельника';const v=PnlStats.summarize(rows);$('summary').replaceChildren();for(const [label,value] of [['Сделок',v.count],['Чистый профит',PnlCard.signed(v.profit,$('report-currency').value)],['Сумма сделок',PnlCard.money(v.stake,$('report-currency').value)],['Выплаты',PnlCard.money(v.total,$('report-currency').value)],['Побед / убытков / возвратов',v.wins+' / '+v.losses+' / '+v.refunds],['Процент побед',v.winRate===null?'—':v.winRate.toFixed(1)+'%'],['Доходность сделок',v.roi===null?'—':v.roi.toFixed(2)+'%']]){const box=document.createElement('div'),caption=document.createElement('small'),number=document.createElement('strong');caption.textContent=label;number.textContent=String(value);box.append(caption,number);$('summary').append(box);}}
function renderHistory(){const rows=filtered();reports(rows);$('trades').replaceChildren();$('empty-history').hidden=rows.length>0;$('empty-history').textContent='За выбранный период сделок нет.';$('more').hidden=rows.length<=visibleCount;for(const t of rows.slice(0,visibleCount)){const row=document.createElement('tr');row.dataset.id=t.id;if(t.source==='SCREENSHOT')row.title='Дата импорта скриншота, не время закрытия сделки';row.classList.toggle('selected',selected?.id===t.id);const values=[t.source==='POCKET_HISTORY'?t.closedAt:new Date(t.closedAt).toLocaleString('ru-RU'),t.pair,t.source==='SCREENSHOT'?'Скриншот':t.source==='MANUAL'?'Вручную':'Pocket Option',PnlCard.money(t.stake,t.currency),PnlCard.signed(t.profit,t.currency)];values.forEach((value,i)=>{const td=document.createElement('td');if(i===1){const b=document.createElement('button');b.className='row-select';b.textContent=value;b.addEventListener('click',e=>{e.stopPropagation();choose(t);});td.append(b);}else td.textContent=value;if(i===2)td.className='pill';if(i===4)td.className=t.profit<0?'negative':'positive';row.append(td);});const td=document.createElement('td'),b=document.createElement('button');b.className='row-download';b.textContent='PNG ↓';b.setAttribute('aria-label','Скачать '+t.pair);b.addEventListener('click',e=>{e.stopPropagation();download(t).catch(e=>status(e.message,true));});td.append(b);row.append(td);row.addEventListener('click',()=>choose(t));$('trades').append(row);}}
// All saved trades send 'history', even when OBS auto-show is off.
// A local submit immediately refreshes the same state. Collapse notifications
// from the stream into one read, cancelled by that explicit refresh.
let historyTimer=null;
function onHistory(){
 if(historyTimer!==null)return;
 historyTimer=setTimeout(()=>refresh().catch(e=>status(e.message,true)),80);
}
async function refresh(){
 clearTimeout(historyTimer);historyTimer=null;
 const revision=++refreshRevision,s=await request('/api/state');if(revision!==refreshRevision)return;s.trades.forEach(TradeData.validateTrade);const changed=settings.avatarVersion!==s.settings.avatarVersion;trades=s.trades;settings=s.settings;['theme','format','nickname'].forEach(k=>$(k).value=settings[k]);if(!captionDirty){$('caption').value=settings.caption||'';$('caption-animation').value=settings.captionAnimation||'fade';captionPositions={wide:null,story:null,...settings.captionPositions};}if(selected)selected=trades.find(t=>t.id===selected.id)||null;charts=s.charts||{};$('auto-show').checked=settings.autoShow!==false;if(changed)loadAvatar();await loadBackground();preview();renderHistory();summaryCards.update(trades);}
function action(fn){return async event=>{event?.preventDefault();try{await fn();}catch(e){status(e.message,true);}};}
let backgroundBusy=false;
function lockBackground(busy){backgroundBusy=busy;for(const id of ['theme','background-file','background-photo','background-video'])$(id).disabled=busy;document.querySelectorAll('#settings-form button[type="submit"],button[form="settings-form"]').forEach(button=>button.disabled=busy);$('background-controls').setAttribute('aria-busy',String(busy));}
function backgroundMessage(message,error=false){$('background-status').textContent=message;$('background-status').classList.toggle('error',error);}
$('settings-form').addEventListener('submit',action(async()=>{
 if(backgroundBusy)return;lockBackground(true);
 try{const caption=captionOptions();settings=await request('/settings',{method:'POST',data:{theme:$('theme').value,format:$('format').value,nickname:$('nickname').value,autoShow:$('auto-show').checked,...caption}});if(JSON.stringify(caption)===JSON.stringify(captionOptions()))captionDirty=false;await loadBackground();captionMotion.start(captionOptions());preview();status(settings.autoShow?'Настройки сохранены. Автопоказ включён.':'Настройки сохранены. Показывай выбранные сделки вручную.');}
 finally{lockBackground(false);}
}));
for(const [id,accept] of [['background-photo','image/png,image/jpeg,image/webp'],['background-video','video/mp4,video/webm']])$(id).addEventListener('click',()=>{if(backgroundBusy)return;$('background-file').accept=accept;$('background-file').click();});
$('theme').addEventListener('change',action(async()=>{
 if(backgroundBusy)return;const theme=$('theme').value;lockBackground(true);backgroundMessage('Применяю фон…');
 try{settings=await request('/settings',{method:'POST',data:{...settings,theme}});await background.load(settings);preview();backgroundMessage('Фон сохранён и применяется ко всем карточкам.');}
 catch(e){$('theme').value=settings.theme;backgroundMessage(e.message,true);throw e;}
 finally{lockBackground(false);}
}));
$('manual-form').addEventListener('submit',action(async()=>{
 const button=$('manual-form').querySelector('button[type="submit"]');button.disabled=true;
 try{
  const cents=id=>{const raw=$(id).value;if(!/^\d+(?:\.\d{1,2})?$/.test(raw))throw Error('Укажи сумму с точностью до копеек/центов.');const [whole,part='']=raw.split('.');const value=Number(whole)*100+Number(part.padEnd(2,'0'));if(!Number.isSafeInteger(value))throw Error('Слишком большая сумма.');return value;};
  const stake=cents('manual-stake'),total=cents('manual-total'),trade={id:'MANUAL-'+crypto.randomUUID(),source:'MANUAL',status:'closed',account:'real',pair:$('manual-pair').value.trim().toUpperCase(),currency:$('manual-currency').value,expiration:$('manual-expiration-unit').value+$('manual-expiration').value,stake,total,profit:total-stake,closedAt:new Date().toISOString()};
  await cardRequest('/manual-trade',{method:'POST',data:trade});
  $('report-date').value=PnlStats.localDay(new Date());$('report-source').value='manual';$('report-currency').value=trade.currency;
  await refresh();choose(trade);status('Карточка создана. Можно скачать картинку или видео.');
 }finally{button.disabled=false;}
}));
$('background-file').addEventListener('change',action(async()=>{
 const input=$('background-file'),file=input.files[0];if(!file||backgroundBusy)return;lockBackground(true);backgroundMessage('Проверяю файл…');
 try{await validateBackgroundFile(file);backgroundMessage('Сохраняю фон…');settings=await request('/background',{method:'POST',raw:file,type:file.type});$('theme').value='custom';await background.load(settings);preview();backgroundMessage((file.type.startsWith('video/')?'Видеофон':'Фотофон')+' сохранён. Для ролика нажми «Скачать видео», для картинки — «Скачать PNG».');}
 catch(e){backgroundMessage(e.message,true);throw e;}
 finally{lockBackground(false);input.value='';}
}));
$('show').addEventListener('click',action(async()=>{if(selected){await request('/show',{method:'POST',data:{id:selected.id}});status('Карточка отправлена в очередь подключённого OBS.');}}));
$('download').addEventListener('click',action(async()=>{if(selected)await download(selected);}));
$('refresh').addEventListener('click',action(refresh));$('more').addEventListener('click',()=>{visibleCount+=100;renderHistory();});
$('avatar-file').addEventListener('change',action(async()=>{const f=$('avatar-file').files[0];if(!f)return;if(f.type!=='image/png'||f.size>3*1024*1024)throw Error('Выберите PNG до 3 МБ.');const img=await createImageBitmap(f);const invalid=img.width>4096||img.height>4096;img.close();if(invalid)throw Error('Размер аватара: не более 4096 × 4096.');settings=await request('/avatar',{method:'POST',raw:f,type:'image/png'});loadAvatar();status('Общий аватар сохранён.');}));
$('copy-url').addEventListener('click',action(async()=>{try{await navigator.clipboard.writeText($('obs-url').value);status('URL для OBS скопирован.');}catch{$('obs-url').select();status('Нажмите Ctrl+C, чтобы скопировать выделенный URL.');}}));
async function boot(){const session=await request('/api/session');token=session.token;$('obs-url').value=session.origin+'/overlay.html';await refresh();loadAvatar();const source=new EventSource('/events');source.addEventListener('ready',()=>{$('connection').textContent='СЕРВЕР ПОДКЛЮЧЁН';request('/api/session').then(s=>{token=s.token;return refresh();}).catch(e=>status(e.message,true));});source.addEventListener('history',onHistory);source.addEventListener('reset',()=>status('Сервер перезапущен или пропущено много событий. История доступна, повторный показ через кнопку OBS.'));source.onerror=()=>{$('connection').textContent='ПЕРЕПОДКЛЮЧЕНИЕ';};}
boot().catch(e=>status(e.message,true));

$('pocket-history').addEventListener('click',action(async()=>{const account='real';const r=PnlStats.range($('report-date').value,$('period').value),last=new Date(r.end);last.setDate(last.getDate()-1);await request('/pocket/history',{method:'POST',data:{account,from:PnlStats.localDay(r.start),to:PnlStats.localDay(last)}});await health();}));
$('pocket-read').addEventListener('click',action(async()=>{const r=await request('/pocket/read-history',{method:'POST',data:{}});$('report-source').value='history';if(r.currencies?.length===1)$('report-currency').value=r.currencies[0];await refresh();await health();StudioUI.showView('history');status('Прочитано '+r.read+' сделок. Новых: '+r.imported+'. Выбери валюту и дату для просмотра.');}));
$('pocket-open').addEventListener('click',action(async()=>{await request('/pocket/open',{method:'POST',data:{}});await health();}));
$('pocket-stop').addEventListener('click',action(async()=>{await request('/pocket/disconnect',{method:'POST',data:{}});await health();}));
async function health(){try{const h=await request('/api/health');$('health').textContent=h.overlays?'OBS подключён ('+h.overlays+').':'OBS не подключён. Добавь ссылку ниже в источник «Браузер».';const p=h.pocket||{};$('pocket-open').disabled=!p.available;$('pocket-status').textContent=(p.message||'')+(p.error?' Ошибка: '+p.error:'')+(p.received?' Получено: '+p.received+'.':'');}catch{$('health').textContent='Нет связи с локальным сервером.';}}
health();setInterval(health,3000);

for(const id of ['period','report-date','report-currency','report-source'])$(id).addEventListener('change',action(()=>{if(!$('report-date').value)return;visibleCount=100;renderHistory();}));

const screenshotImport=new ScreenshotImport({request:cardRequest,onSaved:async trade=>{const date=new Date(trade.closedAt);$('report-date').value=PnlStats.localDay(date);$('report-source').value='screenshot';$('report-currency').value=trade.currency;await refresh();choose(trade);}});

const poScreenshotList=new PoScreenshotList({request:cardRequest,onCreated:async trade=>{const date=new Date(trade.closedAt);$('report-date').value=PnlStats.localDay(date);$('report-source').value='screenshot';$('report-currency').value=trade.currency;await refresh();choose(trade,{view:'po'});}});

const summaryCards=new SummaryCards({request:cardRequest,onCreated:async trade=>{await refresh();choose(trade);},onSelect:trade=>choose(trade)});
