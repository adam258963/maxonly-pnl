'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const {createUpdates}=require('../desktop/updates.cjs');
function harness(responses=[]){
 const updater=new EventEmitter(),messages=[];let downloads=0,installs=0,checks=0;
 updater.checkForUpdates=async()=>{checks++;return {isUpdateAvailable:true,updateInfo:{version:'99.0.0'}};};
 updater.downloadUpdate=async()=>{downloads++;updater.emit('update-downloaded');};
 updater.quitAndInstall=(silent,restart)=>{assert.equal(silent,false);assert.equal(restart,true);installs++;};
 const controller=createUpdates({app:{},configured:true,updater,dialog:{showMessageBox:async options=>{messages.push(options);return {response:responses.shift()??1};}}});
 return {controller,updater,messages,get downloads(){return downloads;},get installs(){return installs;},get checks(){return checks;}};
}
test('update download and restart both require user acceptance, no silent install on quit',async()=>{
 const h=harness([0,0]);try{await h.controller.check();assert.equal(h.downloads,1);assert.equal(h.installs,1);assert.equal(h.updater.autoDownload,false);assert.equal(h.updater.autoInstallOnAppQuit,false);assert.equal(h.updater.allowDowngrade,false);}finally{h.controller.dispose();}
});
test('later keeps current app; downloaded update can be installed by next check without redownload',async()=>{
 const h=harness([0,1,0]);try{await h.controller.check();assert.equal(h.installs,0);await h.controller.check();assert.equal(h.downloads,1);assert.equal(h.checks,1);assert.equal(h.installs,1);}finally{h.controller.dispose();}
 const no=harness([1]);try{await no.controller.check();assert.equal(no.downloads,0);}finally{no.controller.dispose();}
});
test('network or integrity failure cannot install or exit application',async()=>{
 const h=harness([0]);h.updater.downloadUpdate=async()=>{throw Error('sha512 mismatch');};try{await h.controller.check();assert.equal(h.installs,0);assert.match(h.messages.at(-1).message,/Не удалось/);}finally{h.controller.dispose();}
});
test('source not configured: no network, no fabricated release location',async()=>{
 const messages=[];const c=createUpdates({app:{},configured:false,dialog:{showMessageBox:async o=>messages.push(o)}});await c.check();assert.match(messages[0].message,/ещё не подключён/);c.dispose();
});
test('simultaneous checks only request one release and closing suppresses prompts',async()=>{
 const h=harness();let resolve;h.updater.checkForUpdates=()=>new Promise(r=>resolve=r);
 const pending=h.controller.check();await h.controller.check();assert.equal(h.messages.length,1);h.controller.dispose();resolve({isUpdateAvailable:true,updateInfo:{version:'99.0.0'}});await pending;assert.equal(h.downloads,0);assert.equal(h.messages.length,1);
});
test('update status reports version, checking, progress, ready and failures',async()=>{
 const h=harness([0,1]);let resolve;
 h.updater.checkForUpdates=()=>new Promise(r=>resolve=r);
 const pending=h.controller.check();assert.equal(h.controller.status().phase,'checking');assert.equal(h.controller.status().busy,true);
 h.updater.downloadUpdate=async()=>{h.updater.emit('download-progress',{percent:42.3});assert.match(h.controller.status().message,/42%/);h.updater.emit('update-downloaded');};
 resolve({isUpdateAvailable:true,updateInfo:{version:'99.0.0'}});await pending;
 assert.equal(h.controller.status().phase,'ready');assert.equal(h.controller.status().busy,false);assert.equal(h.controller.status().enabled,true);assert.match(h.controller.status().version,/^\d+\.\d+\.\d+$/);h.controller.dispose();
 const bad=harness();bad.updater.checkForUpdates=async()=>{throw Error('network');};await bad.controller.check(false);assert.equal(bad.controller.status().phase,'error');assert.equal(bad.messages.length,0);bad.controller.dispose();
});
