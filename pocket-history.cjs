'use strict';
const {validateTrade}=require('./trade');
// The selectors and labels below are grounded in HTML supplied by the user.
// This function runs in an isolated browser world and returns only table fields.
function readHistoryPage(){
 const fail=error=>({error});
 const route=location.pathname.match(/^\/ru\/cabinet\/(demo-)?trading-history\/$/);
 if(location.hostname!=='pocketoption.com'||location.protocol!=='https:'||!route)return fail('Открой историю торговли Pocket в окне приложения.');
 const active=[...document.querySelectorAll('.live-demo-buttons__in > a.active')];
 if(active.length!==1)return fail('Не удалось однозначно определить тип счёта.');
 const label=active[0].textContent.trim().replace(/\s+/g,' ');
 const account=label==='Реальный'?'real':label==='Демо'?'demo':null;
 if(!account||(account==='demo')!==!!route[1])return fail('Тип счёта и адрес истории не совпадают. Чтение остановлено.');
 const tables=document.querySelectorAll('.trading-history table.table-adaptive-results');
 if(tables.length!==1)return fail('Таблица истории не найдена. Дождись загрузки страницы.');
 const rows=[];
 for(const tr of tables[0].querySelectorAll('tbody > tr')){
  const fields={};
  for(const cell of tr.querySelectorAll(':scope > td')){
   const labels=cell.querySelectorAll('.adaptive-label');if(labels.length!==1)continue;
   const name=labels[0].textContent.trim();if(Object.hasOwn(fields,name))return fail('В строке истории повторяются названия полей.');
   const copy=cell.cloneNode(true);for(const node of copy.querySelectorAll('.adaptive-label,svg,.mob'))node.remove();
   fields[name]=copy.textContent.trim().replace(/\s+/g,' ');
  }
  if(Object.keys(fields).length)rows.push(fields);
 }
 return {account,rows};
}
function amount(text){
 if(typeof text!=='string')throw Error('Отсутствует сумма в истории.');
 const value=text.replace(/[\s\u00a0\u202f]/g,'').replace(/\(\d+(?:[.,]\d+)?%\)$/,'');
 const m=value.match(/^(?:\$(\d+(?:[.,]\d{1,2})?)|(\d+(?:[.,]\d{1,2})?)₽)$/);
 if(!m)throw Error('Неизвестный формат валюты. Поддерживаются $ и ₽ без пересчёта.');
 const [whole,fraction='']= (m[1]||m[2]).replace(',','.').split('.'),minor=Number(whole)*100+Number(fraction.padEnd(2,'0'));
 if(!Number.isSafeInteger(minor))throw Error('Слишком большая сумма.');
 return {value:minor,currency:m[1]?'USD':'RUB'};
}
function normalizeHistory(fields,account){
 const stake=amount(fields['Размер сделки']),total=amount(fields['Прибыль']);
 if(stake.currency!==total.currency)throw Error('Валюты суммы сделки и выплаты отличаются.');
 return validateTrade({id:'POH-'+account+'-'+fields['Сделка'],source:'POCKET_HISTORY',account,status:'closed',currency:stake.currency,
 pair:fields['Актив'],stake:stake.value,total:total.value,profit:total.value-stake.value,
 openedAt:fields['Время открытия'],closedAt:fields['Время закрытия'],expiration:fields['Экспирация'],openPrice:fields['Цена открытия'],closePrice:fields['Цена закрытия']});
}
module.exports={readHistoryPage,normalizeHistory,amount};
