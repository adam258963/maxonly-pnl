'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {PocketFrames,normalize}=require('../pocket-adapter.cjs');
// Synthetic protocol fixtures for tests only; never shipped as user history.
const raw={id:'00000000-0000-4000-8000-000000000001',asset:'AUDCHF_otc',isDemo:0,currency:'USD',amount:250,profit:230,openTimestamp:1793574490,closeTimestamp:1793574493,openMs:562,closeMs:63,openPrice:0.60758,closePrice:0.60761};
test('strict closed-deal normalization: real/demo, exact USD, payout and original prices, no invented expiration',()=>{
 const t=normalize(raw);assert.equal(t.total,48000);assert.equal(t.profit,23000);assert.equal(t.account,'real');assert.equal(t.openPrice,'0.60758');assert.equal(t.expiration,'—');assert(t.openedAt.endsWith('.562Z'));assert.equal(normalize({...raw,isDemo:1}).account,'demo');
 assert.equal(normalize({...raw,profit:-250}).total,0);assert.equal(normalize({...raw,profit:0}).total,25000);
 for(const changes of [{currency:'EUR'},{isDemo:undefined},{profit:0.001},{closeTimestamp:0},{closeTimestamp:raw.openTimestamp-1},{closePrice:0},{profit:-251}])assert.throws(()=>normalize({...raw,...changes}));
});
test('only incoming known closed events; binary association per socket; ignore auth/open events; reject malformed',()=>{
 const rows=[],errors=[],p=new PocketFrames((t,live)=>rows.push({t,live}),e=>errors.push(e));
 p.receive('a',1,'42'+JSON.stringify(['auth',{session:'SECRET'}]));p.receive('a',1,'42'+JSON.stringify(['updateOpenedDeals',[raw]]));assert.equal(rows.length,0);
 p.receive('a',1,'451-'+JSON.stringify(['updateClosedDeals',{_placeholder:true,num:0}]));
 p.receive('b',2,Buffer.from(JSON.stringify([raw])).toString('base64'));assert.equal(rows.length,0);
 p.receive('a',2,Buffer.from(JSON.stringify([raw])).toString('base64'));assert.equal(rows.length,1);assert.equal(rows[0].live,false);
 p.receive('a',1,'42'+JSON.stringify(['successcloseOrder',{deals:[{...raw,isDemo:1}]}]));assert.equal(rows[1].live,true);assert.equal(rows[1].t.account,'demo');
 p.receive('a',1,'42'+JSON.stringify(['successcloseOrder',{deals:[{...raw,currency:'EUR'}]}]));assert.equal(errors.length,1);assert.equal(rows.length,2);
});
test('internal import persists, deduplicates; public POST cannot forge live source; account stats separated',async()=>{
 const {createApp}=require('../server'),stats=require('../stats'),{FIXTURES}=require('../trade');const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pocket-'));const app=createApp({port:34174,dataDir:dir});await new Promise(r=>app.server.listen(34174,'127.0.0.1',r));
 try{const t=normalize(raw);assert(app.ingestPocket(t,{live:false}));assert.equal(app.ingestPocket(t,{live:true}),false);assert.throws(()=>app.ingestPocket({...t,total:49000,profit:24000}));
 const {token}=await(await fetch(app.origin+'/api/session')).json();assert.equal((await fetch(app.origin+'/trade',{method:'POST',headers:{'Content-Type':'application/json','X-Pnl-Token':token},body:JSON.stringify(t)})).status,400);
 const all=[t,normalize({...raw,isDemo:1}),{...FIXTURES.demo,closedAt:t.closedAt}];const day=stats.localDay(new Date(t.closedAt));assert.equal(stats.select(all,{day,period:'day',account:'demo'}).length,1);assert.equal(stats.select(all,{day,period:'day',account:'test-demo'}).length,1);assert.equal(stats.select(all,{day,period:'day',account:'real'}).length,1);
 const reopen=createApp({port:34175,dataDir:dir});reopen.close();assert.equal(JSON.parse(fs.readFileSync(path.join(dir,'state.json'))).trades.length,1);
 }finally{app.close();app.server.closeAllConnections();fs.rmSync(dir,{recursive:true,force:true});}
});
test('Pocket window is isolated, observes incoming frames only, does not send orders, and disconnects',async()=>{
 const {EventEmitter}=require('node:events');let w;const commands=[],imports=[];
 class Window extends EventEmitter{constructor(config){super();this.config=config;this.webContents=new EventEmitter();this.webContents.session={setPermissionRequestHandler(){},clearStorageData:async()=>{}};this.webContents.setWindowOpenHandler=fn=>this.popup=fn;this.webContents.debugger=new EventEmitter();this.webContents.debugger.attach=()=>{};this.webContents.debugger.sendCommand=async name=>commands.push(name);w=this;}async loadURL(u){this.url=u;}isDestroyed(){return !!this.dead;}destroy(){this.dead=true;this.emit('closed');}show(){}focus(){}}
 const {createPocket}=require('../desktop/pocket.cjs'),p=createPocket({BrowserWindow:Window,service:{ingestPocket:(t,o)=>{imports.push([t,o]);return true;}}});
 await p.open();assert(w.url.startsWith('https://pocketoption.com/'));assert.equal(w.config.webPreferences.nodeIntegration,false);assert.equal(w.config.webPreferences.sandbox,true);assert(!w.config.webPreferences.partition.startsWith('persist:'));assert.deepEqual(commands,['Network.enable']);
 let blocked=false;w.webContents.emit('will-navigate',{preventDefault(){blocked=true;}},'https://evil.invalid/');assert(blocked);
 const send=(method,params)=>w.webContents.debugger.emit('message',null,method,params);send('Network.webSocketCreated',{requestId:'a',url:'wss://example.invalid/socket'});
 const frame={requestId:'a',response:{opcode:1,payloadData:'42'+JSON.stringify(['successcloseOrder',{deals:[raw]}])}};
 send('Network.webSocketFrameSent',frame);assert.equal(imports.length,0);send('Network.webSocketFrameReceived',frame);assert.equal(imports.length,1);assert(p.status().lastReceived);
 p.disconnect();assert.equal(p.status().opened,false);send('Network.webSocketFrameReceived',frame);assert.equal(imports.length,1);
});
test('stalled observer cannot block navigation; current redirect API and visible load failures',async()=>{
 const {EventEmitter}=require('node:events');let w;
 class Window extends EventEmitter{
  constructor(){super();w=this;this.urls=[];this.webContents=new EventEmitter();this.webContents.session={setPermissionRequestHandler(){},clearStorageData:async()=>{}};this.webContents.setWindowOpenHandler=()=>{};this.webContents.debugger=new EventEmitter();this.webContents.debugger.attach=()=>{};this.webContents.debugger.sendCommand=()=>new Promise(()=>{});}
  async loadURL(url){this.urls.push(url);}isDestroyed(){return !!this.dead;}destroy(){this.dead=true;this.emit('closed');}show(){}focus(){}
 }
 const p=require('../desktop/pocket.cjs').createPocket({BrowserWindow:Window,service:{}});
 await p.open();assert.equal(w.urls[0],'https://pocketoption.com/ru/login/');
 let blocked=false;
 w.webContents.emit('will-redirect',{url:'https://embedded.invalid/widget',isMainFrame:false,preventDefault(){blocked=true;}});assert.equal(blocked,false);assert.equal(p.status().error,null);
 w.webContents.emit('will-redirect',{},'https://embedded.invalid/widget',false,false);assert.equal(p.status().error,null);
 w.webContents.emit('will-redirect',{url:'https://pocketoption.com/ru/login/',preventDefault(){blocked=true;}});assert.equal(blocked,false);
 w.webContents.emit('did-fail-load',{},-105,'ERR_NAME_NOT_RESOLVED','https://pocketoption.com/',true);
 assert.match(decodeURIComponent(w.urls.at(-1)),/ERR_NAME_NOT_RESOLVED/);assert.match(decodeURIComponent(w.urls.at(-1)),/Повторить загрузку/);
 w.webContents.emit('will-navigate',{url:'https://pocketoption.com/ru/login/',preventDefault(){blocked=true;}});
 assert.equal(w.urls.at(-1),'https://pocketoption.com/ru/login/');
 blocked=false;w.webContents.emit('will-redirect',{url:'https://external.invalid/secret?token=private',isMainFrame:true,preventDefault(){blocked=true;}});assert(blocked);assert.match(p.status().error,/https:\/\/external.invalid/);assert(!p.status().error.includes('secret'));
 p.disconnect();
});
test('desktop Chromium compatibility and blank-document detection do not claim login success',async()=>{
 const {EventEmitter}=require('node:events');let w;const dialogs=[];
 class Window extends EventEmitter{
  constructor(){super();w=this;this.webContents=new EventEmitter();this.webContents.session={setPermissionRequestHandler(){},clearStorageData:async()=>{}};this.webContents.setWindowOpenHandler=()=>{};this.webContents.debugger=new EventEmitter();this.webContents.debugger.attach=()=>{};this.webContents.debugger.sendCommand=async()=>{};this.webContents.getUserAgent=()=> 'Mozilla/5.0 Chrome/156.0.0.0 Electron/45.2.2 pocket-pnl-card/0.7.1';this.webContents.setUserAgent=u=>this.ua=u;this.webContents.getURL=()=>this.url;this.webContents.executeJavaScriptInIsolatedWorld=async()=>this.visible;}
  async loadURL(url){this.url=url;}isDestroyed(){return !!this.dead;}destroy(){this.dead=true;this.emit('closed');}show(){}focus(){}
 }
 const p=require('../desktop/pocket.cjs').createPocket({BrowserWindow:Window,service:{},dialog:{showMessageBox:async(_w,o)=>dialogs.push(o)}});
 await p.open();assert(!w.ua.includes('Electron'));assert(w.ua.includes('Chrome/156.0.0.0'));assert.equal(w.url,'https://pocketoption.com/ru/login/');
 w.visible=false;w.webContents.emit('did-finish-load');await new Promise(r=>setImmediate(r));assert.equal(p.status().pageReady,false);
 w.visible=true;w.webContents.emit('did-finish-load');await new Promise(r=>setImmediate(r));assert.equal(p.status().pageReady,true);
 w.webContents.emit('did-fail-load',{},-105,'ERR_NAME_NOT_RESOLVED',w.url,true);assert.equal(p.status().pageReady,false);assert.equal(dialogs.length,1);assert.match(dialogs[0].message,/ERR_NAME_NOT_RESOLVED/);
 p.disconnect();
});
