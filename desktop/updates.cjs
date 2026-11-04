'use strict';
const fs=require('node:fs');
const path=require('node:path');
// Only a publisher baked into app-update.yml by the release build is trusted.
// The local HTTP server and Pocket pages cannot set an update URL or install code.
function createUpdates({app,dialog,getWindow,updater=null,configured,resourcesPath=process.resourcesPath}){
 const enabled=configured??(app.isPackaged&&fs.existsSync(path.join(resourcesPath||'', 'app-update.yml')));
 let busy=false,prompt=false,ready=false,disposed=false,timer;
 function parent(){return getWindow?.();}
 async function message(options){const w=parent();return w&&!w.isDestroyed()?dialog.showMessageBox(w,options):dialog.showMessageBox(options);}
 async function notice(text){if(!disposed)await message({type:'info',title:'Обновления МаксOnly',message:text});}
 if(!enabled)return {check:()=>notice('В этой сборке источник обновлений ещё не подключён. Нужна первая установка версии с автообновлением.'),dispose(){disposed=true;}};
 updater ||= require('electron-updater').autoUpdater;
 updater.autoDownload=false;
 updater.autoInstallOnAppQuit=false;
 updater.allowPrerelease=false;
 updater.allowDowngrade=false;
 async function installPrompt(){
  if(disposed||prompt||!ready)return;
  prompt=true;
  try{const r=await message({type:'info',title:'Обновление готово',message:'Установить обновление и перезапустить МаксOnly?',detail:'История и настройки сохранятся. На время перезапуска оверлей OBS отключится; в Pocket потребуется войти снова.',buttons:['Обновить и перезапустить','Позже'],defaultId:0,cancelId:1});
   if(r.response===0&&!disposed){updater.quitAndInstall(false,true);}
  }finally{prompt=false;}
 }
 updater.on('update-downloaded',()=>{ready=true;});
 // EventEmitter requires an error listener. Report via the awaited operation once.
 updater.on('error',()=>{});
 async function check(manual=true){
  if(disposed)return;
  if(ready)return installPrompt();
  if(busy||prompt){if(manual)await notice('Проверка или загрузка уже выполняется.');return;}
  busy=true;
  try{
   const result=await updater.checkForUpdates();
   if(disposed)return;
   if(!result||!result.isUpdateAvailable){if(manual)await notice('Установлена последняя доступная версия.');return;}
   prompt=true;
   const r=await message({type:'info',title:'Доступно обновление',message:'Новая версия МаксOnly: '+result.updateInfo.version,detail:'Скачать обновление? Сделки и настройки останутся на компьютере.',buttons:['Скачать обновление','Позже'],defaultId:0,cancelId:1});
   prompt=false;
   if(r.response===0&&!disposed){await updater.downloadUpdate();if(ready)await installPrompt();}
  }catch{if(!disposed)await notice('Не удалось проверить или скачать обновление. Приложение продолжит работать. Повтори через «Студия → Проверить обновления».');}
  finally{busy=false;prompt=false;}
 }
 // Delay until the studio is available; errors never prevent app startup.
 timer=setTimeout(()=>{void check(false).catch(()=>{});},10000);timer.unref?.();
 return {check,dispose(){disposed=true;clearTimeout(timer);}};
}
module.exports={createUpdates};
