'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const sandbox={TradeData:require('../trade')};
sandbox.window=sandbox;
vm.runInNewContext(fs.readFileSync(require.resolve('../card.js'),'utf8'),sandbox);
const {render,money,signed}=sandbox.PnlCard;

test('money keeps separators, signs and two decimals when alternating currencies',()=>{
 assert.equal(money(123456),'$1,234.56');
 assert.equal(signed(-123400,'RUB'),'−1\u00a0234,00 ₽');
 assert.equal(signed(5,'USD'),'+$0.05');
 assert.equal(signed(0,'RUB'),'0,00 ₽');
});

test('animation reuses text layouts while edits, card format and a new canvas remeasure',()=>{
 const trade={...sandbox.TradeData.FIXTURES.win,id:'SUMMARY-00000000-0000-4000-8000-000000000001',
  source:'SUMMARY',currency:'USD',titleMode:'text',headline:'W'.repeat(120),closedAt:'2026-01-01T00:00:00.000Z'};
 const options={format:'story',caption:'Ж'.repeat(120)};
 let measures=0;
 function canvas(){
  const ctx=new Proxy({
   measureText(s){measures++;return {width:s.length*parseInt(this.font.split(' ')[1])*.6};},
   createRadialGradient:()=>({addColorStop(){}}),createLinearGradient:()=>({addColorStop(){}})
  },{get:(o,k)=>k in o?o[k]:()=>{}});
  return {getContext:()=>ctx,classList:{toggle(){}}};
 }
 const card=canvas();
 function frame(target=card){
  measures=0;
  return render(target,trade,options).caption;
 }
 const start=frame();
 assert(measures>200);
 options.captionProgress=.5;
 const moved=frame();
 assert(measures<20);
 assert.equal(moved.width,start.width);
 assert(moved.y>start.y);
 trade.headline='Z'.repeat(120);frame();assert(measures>100);
 options.caption='Текст';assert(frame().width<start.width);
 options.format='wide';frame();assert(measures>100);
 frame();assert(measures<20);
 frame(canvas());assert(measures>100);
});
