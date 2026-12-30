'use strict';
const {app,BrowserWindow,Menu,Tray,nativeImage,dialog,shell}=require('electron');
const path=require('node:path'),fs=require('node:fs');
const ExportName=require('../export-name.js');
const {createApp}=require('../server.js');
app.setName('MaxOnly PnL Studio');
const PORT=3210,origin=`http://127.0.0.1:${PORT}`;
let pocket,updates,service,mainWindow,tray,quitting=false;
function showWindow(){if(!mainWindow)return;if(mainWindow.isMinimized())mainWindow.restore();mainWindow.show();mainWindow.focus();}
function safeLocal(url){try{return new URL(url).origin===origin;}catch{return false;}}
function windowFor(url,title){
 const win=new BrowserWindow({width:1380,height:940,minWidth:900,minHeight:650,title,backgroundColor:'#0b100d',icon:path.join(__dirname,'icon.png'),show:false,webPreferences:{nodeIntegration:false,contextIsolation:true,sandbox:true}});
 win.webContents.on('will-navigate',(event,target)=>{if(!safeLocal(target))event.preventDefault();});
 win.webContents.setWindowOpenHandler(({url:target})=>{if(safeLocal(target))windowFor(target,'МаксOnly · Предпросмотр');return {action:'deny'};});
 win.webContents.session.setPermissionRequestHandler((_wc,_permission,callback)=>callback(false));
 win.once('ready-to-show',()=>win.show());
 win.loadURL(url).catch(error=>dialog.showErrorBox('Не удалось открыть панель',error.message));
 return win;
}
async function start(){
 const dataDir=path.join(app.getPath('userData'),'data');
 service=createApp({port:PORT,dataDir});
 await new Promise((resolve,reject)=>{service.server.once('error',reject);service.server.listen(PORT,'127.0.0.1',resolve);});
 service.server.on('error',e=>dialog.showErrorBox('Ошибка локального сервера',e.message));
 pocket=require('./pocket.cjs').createPocket({BrowserWindow,service,dialog});
 service.setPocketController(pocket);
 mainWindow=windowFor(origin,'МаксOnly · PnL Studio');
 updates=require('./updates.cjs').createUpdates({app,dialog,getWindow:()=>mainWindow});
 service.setUpdateController({status:()=>updates.status(),check:()=>{showWindow();return updates.check();}});
 mainWindow.webContents.session.on('will-download',(_event,item)=>{
  const dir=app.getPath('downloads');
  const name=ExportName.available(path.basename(item.getFilename()),file=>fs.existsSync(path.join(dir,file)));
  item.setSaveDialogOptions({title:/\.(mp4|webm)$/i.test(name)?'Сохранить видео карточки':'Сохранить карточку PNG',defaultPath:path.join(dir,name)});
 });
 mainWindow.on('close',event=>{if(!quitting){event.preventDefault();mainWindow.hide();}});
 const menu=[{label:'Студия',submenu:[{label:'Проверить обновления',click:()=>updates.check()},{type:'separator'},{label:'Подключить Pocket',click:()=>pocket.open()},{label:'Отключить Pocket',click:()=>pocket.disconnect()},{label:'Открыть панель',click:()=>{mainWindow.loadURL(origin);showWindow();}},{label:'Проверить графику OBS',click:()=>windowFor(origin+'/overlay.html?test=1','TEST · Проверка графики')},{label:'Диагностика оверлея',click:()=>windowFor(origin+'/overlay.html?debug=1','OBS · Диагностика')},{label:'Открыть папку истории',click:()=>shell.openPath(dataDir)},{type:'separator'},{label:'Выйти и остановить оверлей',click:()=>app.quit()}]},{label:'Вид',submenu:[{role:'reload',label:'Обновить панель'},{role:'resetZoom',label:'Масштаб 100%'},{role:'zoomIn',label:'Увеличить'},{role:'zoomOut',label:'Уменьшить'},{role:'toggleDevTools',label:'Диагностика приложения'}]}];
 Menu.setApplicationMenu(Menu.buildFromTemplate(menu));
 tray=new Tray(nativeImage.createFromPath(path.join(__dirname,'icon.png')));
 tray.setToolTip('МаксOnly · PnL Studio — сервер работает');
 tray.setContextMenu(Menu.buildFromTemplate([{label:'Открыть МаксOnly',click:showWindow},{label:'Выйти',click:()=>app.quit()}]));
 tray.on('double-click',showWindow);
}
if(!app.requestSingleInstanceLock()){app.quit();}else{
 app.on('second-instance',showWindow);
 app.on('before-quit',()=>{quitting=true;updates?.dispose();pocket?.disconnect();if(service){service.close();service=undefined;}});
 app.on('activate',showWindow);
 app.whenReady().then(start).catch(error=>{
  const message=error.code==='EADDRINUSE'?'Порт 3210 занят. Закрой старое чёрное окно start.bat и запусти приложение снова.':error.message;
  dialog.showErrorBox('МаксOnly — не удалось запустить',message);app.quit();
 });
}
