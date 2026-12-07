'use strict';
(function(){
 class SummaryCards{
  constructor({request,onCreated,onSelect}){
   this.request=request;this.onCreated=onCreated;this.onSelect=onSelect;this.pairs=[];this.busy=false;
   this.$=id=>document.getElementById('aggregate-'+id);
   this.$('add').onclick=()=>this.add();
   this.$('pair').addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===','){e.preventDefault();this.add();}});
   this.$('mode').onchange=()=>this.mode();
   this.$('form').onsubmit=e=>{e.preventDefault();this.create();};
   this.mode();this.renderPairs();
  }
  message(text,error=false){this.$('status').textContent=text;this.$('status').classList.toggle('error',error);}
  mode(){const pairs=this.$('mode').value==='pairs';this.$('pairs-fields').hidden=!pairs;this.$('text-fields').hidden=pairs;this.$('headline').required=!pairs;}
  add(){
   const input=this.$('pair'),values=input.value.split(/[,;\n]+/).map(s=>s.trim().replace(/\s+/g,' ').toUpperCase()).filter(Boolean);
   if(!values.length)return true;
   if(this.pairs.length+values.length>12){this.message('На одной карточке помещается до 12 пар.',true);return false;}
   if(!values.every(s=>/^[A-Z0-9_./ -]{1,24}$/.test(s))){this.message('Пара: до 24 символов. Для произвольной фразы выбери «Свой текст».',true);return false;}
   this.pairs.push(...values);input.value='';this.renderPairs();this.message('Пары добавлены. Нажми «Создать общую карточку».');input.focus();return true;
  }
  renderPairs(){
   this.$('pairs').replaceChildren();this.pairs.forEach((value,i)=>{const chip=document.createElement('span'),remove=document.createElement('button');chip.className='aggregate-chip';chip.append(document.createTextNode(value));remove.type='button';remove.textContent='×';remove.setAttribute('aria-label','Убрать '+value);remove.onclick=()=>{this.pairs.splice(i,1);this.renderPairs();};chip.append(remove);this.$('pairs').append(chip);});
   this.$('pair-count').textContent=this.pairs.length?this.pairs.length+' / 12 пар · каждая появится на карточке':'Добавь пары по одной или вставь несколько через запятую.';
  }
  read(){
   const money=id=>{const value=this.$(id).value.replace(',','.');if(!/^\d+(?:\.\d{1,2})?$/.test(value))throw Error('Укажи обе суммы с точностью до копеек/центов.');const [whole,part='']=value.split('.');return Number(whole)*100+Number(part.padEnd(2,'0'));};
   const stake=money('stake'),total=money('total');
   return TradeData.validateTrade({id:'SUMMARY-'+crypto.randomUUID(),source:'SUMMARY',status:'closed',closedAt:new Date().toISOString(),account:this.$('account').value,currency:this.$('currency').value,titleMode:this.$('mode').value,pairs:[...this.pairs],headline:this.$('headline').value.replace(/\s+/g,' ').trim(),stake,total,profit:total-stake});
  }
  async create(){
   if(this.busy)return;
   try{
    if(this.$('mode').value==='pairs'&&!this.add())return;
    const trade=this.read();this.busy=true;this.$('fields').disabled=true;this.message('Создаю карточку…');
    const result=await this.request('/summary-card',{method:'POST',data:trade});await this.onCreated(result.trade);
    this.message('Готово. Можно скачать PNG, видео или показать карточку в OBS.');
   }catch(e){this.message(e.message,true);}finally{this.busy=false;this.$('fields').disabled=false;}
  }
  load(trade){
   this.pairs=[...trade.pairs];this.$('pair').value='';this.$('mode').value=trade.titleMode;this.$('headline').value=trade.headline;
   this.$('stake').value=(trade.stake/100).toFixed(2);this.$('total').value=(trade.total/100).toFixed(2);this.$('currency').value=trade.currency;this.$('account').value=trade.account;
   this.mode();this.renderPairs();this.message('Карточка открыта. Можно изменить данные и создать новый вариант.');
  }
  update(trades){
   const rows=trades.filter(t=>t.source==='SUMMARY').slice().reverse();this.$('saved').hidden=!rows.length;this.$('saved-list').replaceChildren();
   for(const trade of rows){const button=document.createElement('button'),title=document.createElement('strong'),meta=document.createElement('span');button.type='button';button.className='aggregate-saved-card';title.textContent=trade.pair;meta.textContent=PnlCard.money(trade.total,trade.currency)+' · '+new Date(trade.closedAt).toLocaleDateString('ru-RU');button.append(title,meta);button.onclick=()=>{this.load(trade);this.onSelect(trade);};this.$('saved-list').append(button);}
  }
 }
 window.SummaryCards=SummaryCards;
})();
