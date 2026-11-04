'use strict';
const fs=require('node:fs');
const path=require('node:path');
// Only app-update.yml in the release build defines the publisher. HTTP can request
// a check, never set a feed, download path or bypass native install confirmation.
function createUpdates({app,dialog,getWindow,updater=null,configured,resourcesPath=process.resourcesPath}){
 const enabled=configured??(app.isPackaged&&fs.existsSync(path.join(resourcesPath||'', 'app-update.yml')));
 let busy=false,prompt=false,ready=false,disposed=false,timer,interval;
 let state={phase:enabled?'idle':'disabled',message:enabled?'Автообновления включены.':'В этой сборке источник обновлений ещё не подключён. Установи актуальную версию приложения.'};
 const status=()=>({enabled,version:app.getVersion?.()||require('../package.json').version,busy:busy||prompt,...state});
 const setState=(phase,message)=>{state={phase,message};};
 function parent(){return getWindow?.();}
 async function message(options){const w=parent();return w&&!w.isDestroyed()?dialog.showMessageBox(w,options):dialog.showMessageBox(options);}
 async function notice(text){if(!disposed)await message({type:'info',title:'Обновления МаксOnly',message:text});}
 if(!enabled)return {status,check:()=>notice(state.message),dispose(){disposed=true;}};
 updater ||= require('electron-updater').autoUpdater;
 updater.autoDownload=false;
 updater.autoInstallOnAppQuit=false;
 updater.allowPrerelease=false;
 updater.allowDowngrade=false;
 async function installPrompt(){
  if(disposed||prompt||!ready)return;
  prompt=true;
  try{const r=await message({type:'info',title:'Обновление готово',message:'Установить обновление и перезапустить МаксOnly?',detail:'История и настройки сохранятся. На время перезапуска оверлей OBS отключится; в Pocket потребуется войти снова.',buttons:['Обновить и перезапустить','Позже'],defaultId:0,cancelId:1});
   if(r.response===0&&!disposed){setState('installing','Устанавливаю обновление и перезапускаю приложение…');updater.quitAndInstall(false,true);}
  }finally{prompt=false;}
 }
 updater.on('update-downloaded',()=>{ready=true;setState('ready','Обновление скачано. Нажми «Установить обновление».');});
 updater.on('download-progress',p=>{if(!ready&&Number.isFinite(p.percent))setState('downloading','Загружаю обновление: '+Math.max(0,Math.min(100,Math.round(p.percent)))+'%.');});
 // EventEmitter requires an error listener. The awaited operation reports once.
 updater.on('error',()=>{});
 async function check(manual=true){
  if(disposed)return;
  if(ready)return installPrompt();
  if(busy||prompt){if(manual)await notice('Проверка или загрузка уже выполняется.');return;}
  busy=true;setState('checking','Проверяю наличие новой версии…');
  try{
   const result=await updater.checkForUpdates();
   if(disposed)return;
   if(!result||!result.isUpdateAvailable){setState('current','Установлена последняя доступная версия.');if(manual)await notice(state.message);return;}
   setState('available','Доступна новая версия: '+result.updateInfo.version+'.');
   prompt=true;
   const r=await message({type:'info',title:'Доступно обновление',message:'Новая версия МаксOnly: '+result.updateInfo.version,detail:'Скачать обновление? Сделки и настройки останутся на компьютере.',buttons:['Скачать обновление','Позже'],defaultId:0,cancelId:1});
   prompt=false;
   if(r.response===0&&!disposed){setState('downloading','Загружаю обновление…');await updater.downloadUpdate();if(ready)await installPrompt();}
  }catch{if(!disposed){setState('error','Не удалось проверить или скачать обновление. Проверь подключение и нажми «Проверить обновления» ещё раз.');if(manual)await notice(state.message);}}
  finally{busy=false;prompt=false;}
 }
 timer=setTimeout(()=>{void check(false).catch(()=>{});},10000);timer.unref?.();
 interval=setInterval(()=>{if(!busy&&!prompt&&!ready)void check(false).catch(()=>{});},4*60*60*1000);interval.unref?.();
 return {status,check,dispose(){disposed=true;clearTimeout(timer);clearInterval(interval);}};
}
module.exports={createUpdates};
