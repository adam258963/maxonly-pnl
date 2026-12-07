'use strict';
(function(root){
 function localDay(date){return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');}
 function range(day,period){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day))throw Error('Выбери дату.');
  const [y,m,d]=day.split('-').map(Number),start=new Date(y,m-1,d);if(localDay(start)!==day)throw Error('Некорректная дата.');
  if(period==='week')start.setDate(start.getDate()-(start.getDay()+6)%7);
  else if(period==='month')start.setDate(1);
  else if(period!=='day')throw Error('Неизвестный период.');
  const end=new Date(start);if(period==='month')end.setMonth(end.getMonth()+1);else end.setDate(end.getDate()+(period==='week'?7:1));
  return {start,end};
 }
 function select(trades,{day,period,account,currency,source='api'}){
  const {start,end}=range(day,period),first=localDay(start),last=localDay(end);
  return trades.filter(t=>{
   const test=account==='test'||account==='test-demo';
   const correct=source==='manual'||source==='screenshot'?t.source===(source==='screenshot'?'SCREENSHOT':'MANUAL')&&t.account===(account==='test-demo'?'demo':account):test?t.source==='TEST'&&t.account===(account==='test-demo'?'demo':'test'):t.account===account&&t.source===(source==='history'?'POCKET_HISTORY':'POCKET');
   if(!correct||t.status!=='closed'||currency&&(t.currency||'USD')!==currency)return false;
   if(t.source==='POCKET_HISTORY')return t.closedAt.slice(0,10)>=first&&t.closedAt.slice(0,10)<last;
   return new Date(t.closedAt)>=start&&new Date(t.closedAt)<end;
  }).sort((a,b)=>b.closedAt.localeCompare(a.closedAt));
 }
 function summarize(trades){trades=trades.filter(t=>t.source!=='SUMMARY');if(new Set(trades.map(t=>t.currency||'USD')).size>1)throw Error('Нельзя суммировать разные валюты.');let stake=0,total=0,profit=0,wins=0,losses=0,refunds=0;for(const t of trades){stake+=t.stake;total+=t.total;profit+=t.profit;if(t.profit>0)wins++;else if(t.profit<0)losses++;else refunds++;}return {count:trades.length,stake,total,profit,wins,losses,refunds,winRate:wins+losses?wins/(wins+losses)*100:null,roi:stake?profit/stake*100:null};}
 const api={localDay,range,select,summarize};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.PnlStats=api;
})(typeof globalThis!=='undefined'?globalThis:this);
