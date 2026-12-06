'use strict';
// OCR is a draft, never an authenticated platform record. No financial values
// are filled from payout percentages, balances, or an assumed exchange rate.
const codes='AUD CAD CHF EUR GBP JPY NZD USD RUB BRL MXN CNY CNH ZAR TRY NOK SEK SGD HKD INR PLN AED BHD KWD SAR OMR QAR THB VND MYR IDR PHP PKR BDT ARS CLP COP PEN NGN EGP BTC ETH LTC'.split(' ');
const pairRe=new RegExp('\\b('+codes.join('|')+')\\s*[/／]\\s*('+codes.join('|')+')(?:\\s*\\(?\\s*(OTC|ОТС)\\s*\\)?)?','gi');
const normalized=text=>String(text).replace(/[\u00a0\u202f]/g,' ').replace(/[−–]/g,'-').replace(/\r/g,'');
function cents(raw){
 let v=raw.replace(/\s/g,'');
 if(!/^\d[\d.,]*$/.test(v))return null;
 const last=Math.max(v.lastIndexOf('.'),v.lastIndexOf(',')),digits=last<0?0:v.length-last-1;
 let whole=v,fraction='';
 if(last>=0&&digits<=2){whole=v.slice(0,last);fraction=v.slice(last+1);}
 if(!/^\d+(?:[.,]\d{3})*$/.test(whole))return null;
 const result=Number(whole.replace(/[.,]/g,''))*100+Number(fraction.padEnd(2,'0'));
 return Number.isSafeInteger(result)&&result<=100000000000?result:null;
}
function moneyTokens(text){
 const marker='(?:\\$|(?<![A-Z/])USD(?![A-Z/])|₽|(?<![A-Z/])RUB(?![A-Z/])|руб\\.?)',number='(?:\\d{1,3}(?:[ \\t]\\d{3})+(?:[.,]\\d{1,2})?|\\d+(?:[.,]\\d+)*)';
 const suffixMarker=marker.replace('\\$', '\\$(?![ \\t]*[+-]?[ \\t]*\\d)');
 const re=new RegExp('(?<![\\d:.,])(?:([+-]?)[ \\t]*('+marker+')[ \\t]*([+-]?)[ \\t]*('+number+')|([+-]?)[ \\t]*('+number+')[ \\t]*('+suffixMarker+'))','gi');
 const tokens=[];
 for(const m of text.matchAll(re)){
  const amount=cents(m[4]||m[6]);if(amount===null)continue;
  const sign=m[1]||m[3]||m[5]||'',unit=m[2]||m[7];
  tokens.push({value:sign==='-'?-amount:amount,currency:/\$|USD/i.test(unit)?'USD':'RUB',signed:!!sign,index:m.index,end:m.index+m[0].length,raw:m[0].trim()});
 }
 return tokens;
}
function accountFrom(text){
 const demo=/(?:\bDEMO\b|ДЕМО)/i.test(text),real=/(?:\bREAL\b|РЕАЛЬН)/i.test(text),test=/\bTEST\b/i.test(text);
 return Number(demo)+Number(real)+Number(test)===1?(demo?'demo':real?'real':'test'):null;
}
function expiryFrom(text){
 const short=/(?:^|\s)([SMHD])\s*([1-9]\d{0,5})(?=\s|$)/i.exec(text);
 if(short)return short[1].toUpperCase()+short[2];
 const label=/(?:экспираци[яи]|expiration|expiry|duration)\s*[:\-]?\s*(\d{1,6})\s*(сек\.?|с\b|sec(?:onds?)?|мин\.?|min(?:utes?)?|час\w*|hours?)/i.exec(text);
 return label&&Number(label[1])>0?(/^с|sec/i.test(label[2])?'S':/^м|min/i.test(label[2])?'M':'H')+Number(label[1]):null;
}
function parseGroup(text,pair,account){
 // In the cabinet table OTC can wrap below the pair, with other columns
 // appearing between them in the OCR reading order.
 if(pair&&!pair.endsWith(' OTC')&&/(?:^|\s)(?:OTC|ОТС)(?=\s|$)/i.test(text))pair+=' OTC';
 const tokens=moneyTokens(text),warnings=[],units=[...text.matchAll(/\$|₽|(?<![A-Z/])(?:USD|RUB)(?![A-Z/])|руб\.?/gi)],currencies=[...new Set(units.map(m=>/\$|USD/i.test(m[0])?'USD':'RUB'))];
 let stake=null,total=null,net=null;
 function labeled(re){
  const values=[];
  for(const m of text.matchAll(new RegExp(re,'gi'))){
   const next=tokens.find(t=>t.index>=m.index+m[0].length);
   if(next&&next.index-(m.index+m[0].length)<24&&/^[\s:·=\-]*$/.test(text.slice(m.index+m[0].length,next.index)))values.push(next.value);
  }
  return values.length===1?values[0]:null;
 }
 stake=labeled('сумма сделки|размер сделки|ставка|investment|trade amount|amount|stake');
 total=labeled('итог(?:овая выплата)?|выплата|payout|return|total');
 net=labeled('чист(?:ая|ый) (?:прибыль|профит)|net profit');
 const unsigned=tokens.filter(t=>!t.signed),signed=tokens.filter(t=>t.signed);
 if(net===null&&signed.length===1)net=signed[0].value;
 // Compact Pocket history: investment, payout, signed net. The signed value
 // is never substituted for the full payout requested on the card.
 if(stake===null&&total===null&&unsigned.length===2){stake=unsigned[0].value;total=unsigned[1].value;warnings.push('Проверь порядок сумм: сумма сделки → полная выплата.');}
 else if(stake!==null&&total===null){
  const other=unsigned.filter(t=>t.value!==stake);
  if(other.length===1)total=other[0].value;
 }
 else if(total!==null&&stake===null){const other=unsigned.filter(t=>t.value!==total);if(other.length===1)stake=other[0].value;}
 if(net!==null&&stake!==null&&total!==null&&total-stake!==net)warnings.push('Суммы не сходятся с чистой прибылью на скриншоте. Проверь распознавание.');
 if(currencies.length>1){stake=null;total=null;warnings.push('На изображении разные валюты. Укажи суммы нужной сделки.');}
 if(!pair)warnings.push('Пара не распознана — впиши её.');
 if(stake===null||total===null)warnings.push('Не удалось однозначно определить обе суммы. Заполни пропущенные поля.');
 return {pair:pair||'',stake,total,net,currency:currencies.length===1?currencies[0]:null,account:accountFrom(text)||account,expiration:expiryFrom(text),warnings,text:text.trim().slice(0,4000)};
}
function parseText(raw){
 const text=normalized(raw).slice(0,30000),matches=[...text.matchAll(pairRe)].slice(0,100),account=accountFrom(text);
 if(!matches.length)return [parseGroup(text,'',account)];
 const starts=matches.map((m,i)=>{
  if(matches.length===1)return 0;
  const line=text.lastIndexOf('\n',m.index-1)+1;
  // Keep the row's ID/expiration before its asset, but never take amounts
  // or a previous asset from the same line as another trade.
  return line>(matches[i-1]?.index??-1)&&!moneyTokens(text.slice(line,m.index)).length?line:m.index;
 });
 return matches.map((m,i)=>{
  // Labels may precede the pair in a vertical card. Keep them for a single
  // trade; for a list start each candidate at its own pair and stop at next.
  const start=starts[i],end=starts[i+1]??text.length;
  return parseGroup(text.slice(start,end),m[1].toUpperCase()+'/'+m[2].toUpperCase()+(m[3]?' OTC':''),account);
 });
}
function readingOrder(data){
 const words=(data.blocks||[]).flatMap(b=>(b.paragraphs||[]).flatMap(p=>(p.lines||[]).flatMap(l=>l.words||[]))).filter(w=>w.text?.trim()&&w.bbox);
 if(!words.length)return data.text||'';
 const rows=[];
 for(const w of words.sort((a,b)=>(a.bbox.y0+a.bbox.y1)-(b.bbox.y0+b.bbox.y1))){
  const y=(w.bbox.y0+w.bbox.y1)/2,h=w.bbox.y1-w.bbox.y0;
  let row=rows.find(r=>Math.abs(r.y-y)<=Math.max(3,Math.min(r.h,h)*.45));
  if(!row){row={y,h,words:[]};rows.push(row);}row.words.push(w);
 }
 return rows.sort((a,b)=>a.y-b.y).map(r=>r.words.sort((a,b)=>a.bbox.x0-b.bbox.x0).map(w=>w.text).join(' ')).join('\n');
}
module.exports={parseText,readingOrder,cents,moneyTokens};
