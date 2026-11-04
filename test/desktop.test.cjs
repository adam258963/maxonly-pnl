const {test}=require('node:test');const assert=require('node:assert/strict');const vm=require('node:vm');const fs=require('node:fs');const path=require('node:path');const {EventEmitter}=require('node:events');
async function launch({occupied=false,second=false}={}){
 const windows=[],errors=[];let stopped=0,quit=0,options;
 const app=new EventEmitter();Object.assign(app,{setName(){},getPath:()=>'/user/profile',requestSingleInstanceLock:()=>!second,whenReady:()=>Promise.resolve(),quit(){quit++;app.emit('before-quit');}});
 class Window extends EventEmitter{constructor(config){super();this.config=config;this.webContents=new EventEmitter();this.webContents.session={setPermissionRequestHandler(){},on(){}};this.webContents.setWindowOpenHandler=fn=>this.open=fn;this.visible=false;windows.push(this);}loadURL(url){this.url=url;return Promise.resolve();}show(){this.visible=true;}hide(){this.visible=false;}focus(){}isMinimized(){return false;}}
 class Tray extends EventEmitter{setToolTip(){}setContextMenu(){}}
 const server=new EventEmitter();server.listen=(_port,host,cb)=>{assert.equal(host,'127.0.0.1');if(occupied)server.emit('error',Object.assign(Error('busy'),{code:'EADDRINUSE'}));else cb();};
 const electron={app,BrowserWindow:Window,Tray,Menu:{buildFromTemplate:v=>v,setApplicationMenu(){}},nativeImage:{createFromPath(){}},dialog:{showErrorBox:(...v)=>errors.push(v)},shell:{openPath(){}}};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../desktop/main.cjs'),'utf8'),{require:n=>n==='./updates.cjs'?{createUpdates:()=>({check(){},dispose(){}})}:n==='./pocket.cjs'?{createPocket:()=>({disconnect(){}})}:n==='electron'?electron:n==='../server.js'?{createApp:o=>{options=o;return {server,setPocketController(){},setUpdateController(c){assert.equal(typeof c.check,"function");},close(){stopped++;}};}}:require(n),__dirname:path.join(__dirname,'../desktop'),URL});
 await new Promise(r=>setImmediate(r));return {app,windows,errors,get stopped(){return stopped;},get quit(){return quit;},options};
}
test('desktop starts server before panel; hides to tray; stops server on quit; blocks external navigation',async()=>{
 const r=await launch();assert.equal(r.options.dataDir,path.join('/user/profile','data'));assert.equal(r.windows.length,1);const w=r.windows[0];assert.equal(w.url,'http://127.0.0.1:3210');assert.equal(w.config.webPreferences.nodeIntegration,false);assert.equal(w.config.webPreferences.sandbox,true);
 let prevented=false;w.emit('close',{preventDefault(){prevented=true;}});assert(prevented);assert.equal(r.stopped,0);
 let blocked=false;w.webContents.emit('will-navigate',{preventDefault(){blocked=true;}},'https://foreign.invalid');assert(blocked);assert.equal(w.open({url:'https://foreign.invalid'}).action,'deny');assert.equal(r.windows.length,1);
 r.app.emit('second-instance');assert(w.visible);r.app.quit();assert.equal(r.stopped,1);
});
test('occupied port produces actionable error instead of empty window',async()=>{const r=await launch({occupied:true});assert.equal(r.windows.length,0);assert.match(r.errors[0][1],/start.bat/);assert.equal(r.stopped,1);});
test('second process does not launch another server',async()=>{const r=await launch({second:true});assert.equal(r.windows.length,0);assert.equal(r.options,undefined);assert.equal(r.quit,1);});
