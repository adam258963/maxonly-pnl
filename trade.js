'use strict';
(function(root){
const FIXTURES = Object.freeze({
  win: Object.freeze({id:'TEST-001',pair:'EUR/USD OTC',stake:10000,total:19200,profit:9200,closedAt:'2026-11-03T18:42:07Z',account:'test',status:'closed',source:'TEST'}),
  demo: Object.freeze({id:'TEST-002',pair:'EUR/USD OTC',stake:10000,total:19200,profit:9200,closedAt:'2026-11-03T18:42:07Z',account:'demo',status:'closed',source:'TEST'}),
  loss: Object.freeze({id:'TEST-003',pair:'GBP/JPY OTC',stake:10000,total:0,profit:-10000,closedAt:'2026-11-03T18:43:12Z',account:'test',status:'closed',source:'TEST'}),
  refund: Object.freeze({id:'TEST-004',pair:'AUD/CAD OTC',stake:10000,total:10000,profit:0,closedAt:'2026-11-03T18:44:30Z',account:'test',status:'closed',source:'TEST'})
});
function validateTrade(t){
 if(!t || typeof t!=='object' || Array.isArray(t)) throw Error('Ожидается объект сделки.');
 if(t.source==='SUMMARY')return validateSummary(t);
 if(t.source==='MANUAL'||t.source==='SCREENSHOT')return validateManual(t);
 if(t.source==='POCKET_HISTORY')return validateHistory(t);
 if(t.source==='POCKET')return validatePocket(t);
 if(t.source!=='TEST') throw Error('Этап 2 принимает только TEST. Адаптер платформы ещё не подключён.');
 if(t.status!=='closed') throw Error('Принимаются только закрытые сделки.');
 if(!['test','demo'].includes(t.account)) throw Error('Неизвестный тип счёта.');
 if(typeof t.id!=='string'||!/^TEST-[a-zA-Z0-9_-]{1,80}$/.test(t.id)) throw Error('Нужен идентификатор TEST-…');
 if(typeof t.closedAt!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(t.closedAt)||!Number.isFinite(Date.parse(t.closedAt))||new Date(t.closedAt).toISOString().slice(0,19)+'Z'!==t.closedAt) throw Error('Нужна корректная дата UTC.');
 if(![t.stake,t.total,t.profit].every(Number.isSafeInteger)||t.stake<=0||t.total<0||t.total-t.stake!==t.profit) throw Error('Некорректные суммы в центах.');
 if(!Object.values(FIXTURES).some(f=>['pair','stake','total','profit','account'].every(k=>f[k]===t[k]))) throw Error('Разрешены только фиксированные TEST-сценарии.');
 return Object.fromEntries(['id','pair','stake','total','profit','closedAt','account','status','source'].map(k=>[k,t[k]]));
}
function validateSummary(t){
 if(t.status!=='closed'||!['real','demo','test'].includes(t.account)||typeof t.id!=='string'||!/^SUMMARY-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(t.id))throw Error('Некорректная общая карточка.');
 if(!['USD','RUB'].includes(t.currency))throw Error('Выбери валюту.');
 if(![t.stake,t.total,t.profit].every(Number.isSafeInteger)||t.stake<0||t.total<0||t.total-t.stake!==t.profit)throw Error('Проверь общую сумму вложений и профит.');
 if(typeof t.closedAt!=='string'||!Number.isFinite(Date.parse(t.closedAt))||new Date(t.closedAt).toISOString()!==t.closedAt)throw Error('Некорректная дата.');
 let pairs=[],headline='';
 if(t.titleMode==='pairs'){
  if(!Array.isArray(t.pairs)||t.pairs.length<1||t.pairs.length>12||!t.pairs.every(p=>typeof p==='string'&&/^[A-Za-z0-9_./ -]{1,24}$/.test(p)&&p.trim()))throw Error('Добавь от 1 до 12 пар, до 24 символов каждая.');
  pairs=t.pairs.map(p=>p.trim().replace(/\s+/g,' ').toUpperCase());
 }else if(t.titleMode==='text'){
  if(typeof t.headline!=='string'||!t.headline.trim()||Array.from(t.headline).length>120||/[\x00-\x1f\x7f]/.test(t.headline))throw Error('Напиши свою фразу: до 120 символов.');
  headline=t.headline.trim().replace(/\s+/g,' ');
 }else throw Error('Выбери несколько пар или свою фразу.');
 return {...Object.fromEntries(['id','stake','total','profit','closedAt','account','status','source','currency','titleMode'].map(k=>[k,t[k]])),pairs,headline,pair:t.titleMode==='pairs'?pairs.join(' · '):headline};
}
function validateManual(t){
 if(t.status!=='closed'||!['real','demo','test'].includes(t.account)||typeof t.id!=='string'||!(t.source==='SCREENSHOT'?/^SHOT-(?:[a-f0-9]{64}-\d{1,2}|[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/:/^MANUAL-[a-f0-9-]{36}$/i).test(t.id))throw Error('Некорректная ручная запись.');
 if(typeof t.pair!=='string'||! /^[A-Za-z0-9_./ -]{1,48}$/.test(t.pair))throw Error('Укажи валютную пару.');
 if(!['USD','RUB'].includes(t.currency))throw Error('Выбери валюту.');
 if(![t.stake,t.total,t.profit].every(Number.isSafeInteger)||t.stake<=0||t.total<0||t.total-t.stake!==t.profit)throw Error('Некорректные суммы.');
 if(typeof t.closedAt!=='string'||!Number.isFinite(Date.parse(t.closedAt))||new Date(t.closedAt).toISOString()!==t.closedAt)throw Error('Некорректная дата.');
 if(t.expiration!==undefined&&(typeof t.expiration!=='string'||! /^[SMHD][1-9]\d{0,5}$/.test(t.expiration)))throw Error('Укажи время экспирации.');
 return Object.fromEntries(['id','pair','stake','total','profit','closedAt','account','status','source','currency',...(t.expiration===undefined?[]:['expiration'])].map(k=>[k,t[k]]));
}
function validatePocket(t){
 t={...t,currency:t.currency||'USD'};if(!['USD','RUB'].includes(t.currency))throw Error('Неизвестная валюта API.');
 if(t.status!=='closed'||!['real','demo'].includes(t.account)||!new RegExp('^PO-'+t.account+'-[a-f0-9-]{36}$','i').test(t.id))throw Error('Некорректная закрытая сделка Pocket.');
 if(typeof t.pair!=='string'||! /^[A-Za-z0-9_./ -]{1,48}$/.test(t.pair))throw Error('Некорректный актив.');
 for(const key of ['openedAt','closedAt'])if(typeof t[key]!=='string'||! /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(t[key])||!Number.isFinite(Date.parse(t[key]))||new Date(t[key]).toISOString()!==t[key])throw Error('Некорректное время Pocket.');
 if(Date.parse(t.closedAt)<=Date.parse(t.openedAt))throw Error('Сделка ещё не закрыта.');
 if(![t.stake,t.profit,t.total].every(Number.isSafeInteger)||t.stake<=0||t.total<0||t.total-t.stake!==t.profit)throw Error('Некорректные суммы Pocket.');
 for(const k of ['openPrice','closePrice'])if(typeof t[k]!=='string'||! /^\d+(?:\.\d{1,12})?$/.test(t[k])||Number(t[k])<=0)throw Error('Отсутствует цена сделки.');
 if(t.expiration!=='—')throw Error('Неподтверждённая экспирация.');
 return Object.fromEntries(['id','pair','stake','total','profit','closedAt','account','status','source','openedAt','openPrice','closePrice','expiration','currency'].map(k=>[k,t[k]]));
}
function validateHistory(t){
 if(t.status!=='closed'||!['real','demo'].includes(t.account)||typeof t.id!=='string'||!new RegExp('^POH-'+t.account+'-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$','i').test(t.id))throw Error('Некорректная сделка истории Pocket.');
 if(!['USD','RUB'].includes(t.currency))throw Error('Неизвестная валюта истории.');
 if(typeof t.pair!=='string'||! /^[A-Za-z0-9_./ -]{1,48}$/.test(t.pair))throw Error('Неизвестный актив.');
 for(const key of ['openedAt','closedAt']){
  const v=t[key];
  if(typeof v!=='string'||! /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d{3}$/.test(v))throw Error('Неизвестный формат времени истории.');
  // UTC is used solely for calendar validity, not as an assertion of platform timezone.
  const check=v.replace(' ','T')+'Z';
  if(!Number.isFinite(Date.parse(check))||new Date(check).toISOString()!==check)throw Error('Некорректная дата истории.');
 }
 if(t.closedAt<=t.openedAt)throw Error('Нет подтверждённого времени закрытия.');
 if(![t.stake,t.total,t.profit].every(Number.isSafeInteger)||t.stake<=0||t.total<0||t.total-t.stake!==t.profit)throw Error('Некорректные суммы истории.');
 for(const key of ['openPrice','closePrice'])if(typeof t[key]!=='string'||! /^\d+(?:\.\d{1,12})?$/.test(t[key])||Number(t[key])<=0)throw Error('Некорректная цена истории.');
 if(typeof t.expiration!=='string'||! /^[SMHD][1-9]\d{0,5}$/.test(t.expiration))throw Error('Неизвестный формат экспирации.');
 return Object.fromEntries(['id','pair','stake','total','profit','closedAt','account','status','source','openedAt','openPrice','closePrice','expiration','currency'].map(k=>[k,t[k]]));
}
const api={FIXTURES,validateTrade};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.TradeData=api;
})(typeof globalThis!=='undefined'?globalThis:this);
