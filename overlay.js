'use strict';
const frame=document.getElementById('frame'),canvas=document.getElementById('card');
let cachedVersion=-1,cachedAvatar=null;
function avatar(version){if(cachedVersion===version)return Promise.resolve(cachedAvatar);return new Promise(resolve=>{const img=new Image();let done=false;const finish=value=>{if(done)return;done=true;clearTimeout(timer);cachedVersion=version;cachedAvatar=value;resolve(value);};const timer=setTimeout(()=>finish(null),2500);img.onload=()=>finish(img);img.onerror=()=>finish(null);img.src='/avatar.png?v='+version;});}
const queue=new OverlayQueue({render:async event=>{TradeData.validateTrade(event.trade);const img=await avatar(event.settings.avatarVersion);PnlCard.render(canvas,event.trade,{...event.settings,avatar:img});frame.classList.remove('reset');void frame.offsetWidth;},show:()=>frame.classList.add('visible'),hide:()=>frame.classList.remove('visible'),clear:()=>{frame.classList.add('reset');frame.classList.remove('visible');canvas.getContext('2d').clearRect(0,0,canvas.width,canvas.height);},onError:e=>{console.error('Карточка отклонена:',e.message);PnlDiagnostic.error('Ошибка отрисовки: '+e.message);}});
if(new URLSearchParams(location.search).get('test')==='1'){
 try{PnlCard.render(canvas,TradeData.FIXTURES.win,{theme:'orbit',format:'wide',nickname:'МаксOnly'});frame.classList.add('visible');PnlDiagnostic.status('TEST: постоянная карточка. Проверка графики, без отправки сделки.');}catch(e){PnlDiagnostic.error(e.message);}
}else{
const stream=new EventSource('/events?role=overlay');
stream.addEventListener('ready',()=>PnlDiagnostic.status('Подключено. Жду закрытую сделку или ручной показ.'));
stream.addEventListener('trade',e=>{try{PnlDiagnostic.status('Событие получено. Показываю карточку.');queue.push(JSON.parse(e.data));}catch(err){console.error(err.message);PnlDiagnostic.error('Ошибка события: '+err.message);}});stream.addEventListener('reset',()=>console.warn('Пропущенные события не восстановлены. Повторный показ доступен в панели.'));stream.onerror=()=>{console.warn('Оверлей переподключается к серверу.');PnlDiagnostic.status('Нет соединения. Проверьте, что приложение запущено.');};

}
