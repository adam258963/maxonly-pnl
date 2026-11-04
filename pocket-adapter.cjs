'use strict';
// Protocol audit: BinaryOptionsTools-v2 cbe0c3c523279d8ffccccf445b2ed12b34f7e75f,
// pocketoption/types.rs Deal and modules/deals.rs. No outgoing requests or auth capture.
const {validateTrade}=require('./trade');
function cents(value){
 const s=String(value);if(!/^-?\d+(?:\.\d{1,2})?$/.test(s))throw Error('Сумма API не является точной суммой USD.');
 const n=Number(s)*100,r=Math.round(n);if(!Number.isSafeInteger(r))throw Error('Слишком большая сумма.');return r;
}
function timestamp(seconds,ms){
 if(typeof seconds!=='number'||!Number.isFinite(seconds)||seconds<946684800||seconds>4102444800)throw Error('Неизвестный формат времени API.');
 if(ms!=null&&(!Number.isInteger(ms)||ms<0||ms>999))throw Error('Неизвестный формат миллисекунд API.');
 // Fractional timestamps already include milliseconds; do not add twice.
 return new Date(Math.round(seconds*1000)+(Number.isInteger(seconds)?ms||0:0)).toISOString();
}
function normalize(d){
 if(!d||typeof d!=='object'||![0,1].includes(d.isDemo))throw Error('API не подтвердил тип счёта.');
 if(!['USD','RUB'].includes(d.currency))throw Error('Поддерживаются сделки в USD и RUB.');
 if(typeof d.id!=='string'||! /^[a-f0-9-]{36}$/i.test(d.id))throw Error('Неизвестный ID сделки.');
 if(typeof d.asset!=='string'||! /^[A-Za-z0-9_./ -]{1,48}$/.test(d.asset))throw Error('Неизвестный актив.');
 const stake=cents(d.amount),profit=cents(d.profit),account=d.isDemo?'demo':'real';
 const openedAt=timestamp(d.openTimestamp,d.openMs),closedAt=timestamp(d.closeTimestamp,d.closeMs);
 const price=v=>{const s=String(v);if(!/^\d+(?:\.\d{1,12})?$/.test(s)||Number(s)<=0)throw Error('API не передал цену закрытой сделки.');return s;};
 // Expiration is not inferred from actual elapsed time; delays can differ from the contract duration.
 return validateTrade({id:'PO-'+account+'-'+d.id,source:'POCKET',status:'closed',account,
 pair:d.asset.replace(/^([A-Z]{3})([A-Z]{3})(_otc)?$/,(_,a,b,otc)=>a+'/'+b+(otc?' OTC':'')),
 currency:d.currency,stake,profit,total:stake+profit,openedAt,closedAt,openPrice:price(d.openPrice),closePrice:price(d.closePrice),expiration:'—'});
}
class PocketFrames{
 constructor(onDeals,onError){this.pending=new Map();this.onDeals=onDeals;this.onError=onError;}
 clear(id){this.pending.delete(id);}
 receive(id,opcode,payload){
  if(typeof payload!=='string'||payload.length>4*1024*1024){this.clear(id);return;}
  try{
   let event,data;
   if(opcode===1){
    this.clear(id);
    const m=payload.match(/^(42|451-)(\[.*)$/s);if(!m)return;
    const parsed=JSON.parse(m[2]);if(!Array.isArray(parsed))return;[event,data]=parsed;
    if(!['updateClosedDeals','successcloseOrder'].includes(event))return;
    if(m[1]==='451-'&&data?._placeholder===true&&data.num===0){this.pending.set(id,event);return;}
   }else if(opcode===2){event=this.pending.get(id);this.clear(id);if(!event)return;data=JSON.parse(Buffer.from(payload,'base64').toString('utf8'));}
   else return;
   const rows=event==='successcloseOrder'&&!Array.isArray(data)?data?.deals:data;
   if(!Array.isArray(rows)||rows.length>5000)throw Error('Формат списка закрытых сделок изменился.');
   for(const row of rows){try{this.onDeals(normalize(row),event==='successcloseOrder');}catch(e){this.onError(e.message);}}
  }catch{this.onError('Не удалось прочитать событие закрытых сделок.');}
 }
}
module.exports={PocketFrames,normalize,cents,timestamp};
