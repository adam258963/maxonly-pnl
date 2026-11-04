const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createApp}=require('../server');
test('visible update controls on both pages; local key required, no feed or install arguments accepted',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pnl-update-')),app=createApp({port:34180,dataDir:dir});let checks=0;
 await new Promise(r=>app.server.listen(34180,'127.0.0.1',r));
 try{
 assert.equal((await (await fetch(app.origin+'/api/updates')).json()).enabled,false);
 const {token}=await (await fetch(app.origin+'/api/session')).json();
 app.setUpdateController({status:()=>({enabled:true,version:'0.7.3',busy:false,phase:'current',message:'OK'}),check:(...args)=>{assert.equal(args.length,0);checks++;}});
 for(const page of ['/','/index.html']){const html=await(await fetch(app.origin+page)).text();assert.match(html,/id="check-updates"/);assert.match(html,/src="updates-ui.js"/);}
 assert.equal((await fetch(app.origin+'/updates-ui.js')).status,200);
 const post=(key,origin=app.origin)=>fetch(app.origin+'/updates/check',{method:'POST',headers:{'Content-Type':'application/json','X-Pnl-Token':key,Origin:origin},body:JSON.stringify({feed:'https://invalid.example',install:true})});
 assert.equal((await post('wrong')).status,403);assert.equal((await post(token,'https://invalid.example')).status,403);assert.equal(checks,0);
 assert.equal((await post(token)).status,202);assert.equal(checks,1);
 }finally{app.close();app.server.closeAllConnections();fs.rmSync(dir,{recursive:true,force:true});}
});
