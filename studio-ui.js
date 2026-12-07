'use strict';
(function(){
 const menu=document.getElementById('app-menu'),toggle=document.getElementById('menu-toggle');
 const labels={editor:'Создать карточку',po:'Сделки с PO',aggregate:'Общая карточка',history:'История и статистика',settings:'Настройки и подключения'};
 function closeMenu(){menu.hidden=true;toggle.setAttribute('aria-expanded','false');}
 function showView(name,{focus=false}={}){
  if(!labels[name])return;
  document.querySelectorAll('.screen').forEach(el=>{el.hidden=el.id!==name+'-screen';});
  if(['editor','po','aggregate'].includes(name))document.getElementById(name+'-preview-mount').append(document.getElementById('shared-preview'));
  if(name==='editor'||name==='aggregate')document.getElementById(name+'-appearance-mount').append(document.getElementById('appearance-options'));
  document.getElementById('view-label').textContent=labels[name];closeMenu();
  document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-current',b.dataset.view===name?'page':'false'));
  window.scrollTo({top:0,behavior:'instant'});
  if(focus){const title=document.getElementById(name+'-title');title.setAttribute('tabindex','-1');title.focus({preventScroll:true});}
 }
 function source(name,{focus=false}={}){
  if(!['manual','screenshot'].includes(name))return;
  for(const key of ['manual','screenshot']){const active=key===name,b=document.getElementById('source-'+key);b.setAttribute('aria-selected',String(active));b.tabIndex=active?0:-1;document.getElementById('source-'+key+'-panel').hidden=!active;}
  if(focus)document.getElementById('source-'+name).focus();
 }
 toggle.onclick=()=>{menu.hidden=!menu.hidden;toggle.setAttribute('aria-expanded',String(!menu.hidden));if(!menu.hidden)menu.querySelector('button').focus();};
 document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>showView(b.dataset.view,{focus:true})));
 document.querySelectorAll('[data-source]').forEach(b=>{b.addEventListener('click',()=>source(b.dataset.source));b.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();source(e.key==='Home'?'screenshot':e.key==='End'?'manual':b.dataset.source==='manual'?'screenshot':'manual',{focus:true});}});});
 document.addEventListener('pointerdown',e=>{if(!menu.contains(e.target)&&!toggle.contains(e.target))closeMenu();});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!menu.hidden){closeMenu();toggle.focus();}});
 window.StudioUI={showView,source};showView('editor');source('screenshot');
})();
