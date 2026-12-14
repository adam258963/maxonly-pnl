const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');
test('persistent TEST mode renders without roundRect and without events or timers',()=>{
 const calls=[],ctx={createRadialGradient:()=>({addColorStop(){}}),createLinearGradient:()=>({addColorStop(){}}),measureText:s=>({width:s.length*8})};for(const m of ['beginPath','moveTo','lineTo','quadraticCurveTo','closePath','fill','fillText','stroke','fillRect','save','translate','rotate','ellipse','restore'])ctx[m]=(...args)=>calls.push([m,...args]);
 const classes=new Set(),card={getContext:()=>ctx,classList:{toggle(){}}},frame={classList:{add:c=>classes.add(c),remove:c=>classes.delete(c)}},diagnostic={hidden:true};const elements={card,frame,diagnostic};let messages=[];
 const sandbox={document:{getElementById:id=>elements[id]},location:{search:'?test=1'},URLSearchParams,console,setTimeout(){throw Error('TEST mode should not expire');},clearTimeout(){},Image:class{},EventSource:class{constructor(){throw Error('TEST mode must not depend on events');}},addEventListener(){}};sandbox.window=sandbox;
 const context=vm.createContext(sandbox);for(const file of ['trade.js','chart-art.js','card.js','caption-motion.js','overlay-queue.js','overlay-diagnostic.js','background-media.js','overlay.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),context,{filename:file});
 assert(classes.has('visible'));assert.equal(card.width,1200);assert.equal(card.height,630);assert(calls.some(c=>c[0]==='quadraticCurveTo'));assert(!calls.some(c=>c[0]==='fillText'&&/TEST|DEMO|ВРУЧНУЮ/.test(String(c[1]))));assert(calls.some(c=>c[0]==='fillText'&&c[1]==='$192.00'));assert.match(diagnostic.textContent,/постоянная карточка/);assert(!calls.some(c=>c[0]==='fillText'&&String(c[1]).includes('%')));assert(!calls.some(c=>c[0]==='fillText'&&String(c[1]).includes('TEST-001')));
});
test('diagnostics distinguish script failure, optional image and connection status',()=>{
 const handlers={},el={},sandbox={location:{search:'?debug=1'},document:{getElementById:()=>el},console,addEventListener:(name,fn)=>handlers[name]=fn};sandbox.window=sandbox;
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../overlay-diagnostic.js'),'utf8'),sandbox);
 sandbox.PnlDiagnostic.status('Подключено');
 handlers.error({target:{tagName:'IMG',src:'/avatar.png'}});
 assert.equal(el.className,'');assert.match(el.textContent,/Подключено/);
 handlers.error({target:{tagName:'SCRIPT',src:'/card.js'}});
 assert.match(el.textContent,/card.js/);
 sandbox.PnlDiagnostic.status('Нет соединения');
 assert.match(el.textContent,/Нет соединения/);assert.match(el.textContent,/card.js/);
 handlers.error({message:'ReferenceError: missing',filename:'overlay.js',lineno:4});
 assert.match(el.textContent,/overlay.js:4/);
});
