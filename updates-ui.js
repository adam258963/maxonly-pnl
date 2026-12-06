'use strict';
(function(){
 const button=document.getElementById('check-updates'),label=document.getElementById('update-status'),version=document.getElementById('app-version');
 const feedback=document.getElementById('update-feedback');
 document.getElementById('close-update-feedback')?.addEventListener('click',()=>{feedback.hidden=true;});
 let pending=false;
 async function refresh(){
  try{const response=await fetch('/api/updates');if(!response.ok)throw Error();const s=await response.json();
   version.textContent='МаксOnly · v'+s.version;
   label.textContent=s.message+(s.enabled?' Проверка автоматически при запуске и каждые 4 часа.':'');
   button.disabled=pending||s.busy||!s.enabled;
   button.textContent=s.phase==='ready'?'Установить обновление':s.phase==='available'?'Скачать обновление':'Проверить обновления';
  }catch{label.textContent='Нет связи с приложением. Запусти МаксOnly через меню «Пуск».';button.disabled=true;}
 }
 button.addEventListener('click',async()=>{
  pending=true;button.disabled=true;if(feedback)feedback.hidden=false;label.textContent='Проверяю обновления…';
  try{
   const sessionResponse=await fetch('/api/session');if(!sessionResponse.ok)throw Error('Перезапусти приложение.');
   const {token}=await sessionResponse.json();
   const response=await fetch('/updates/check',{method:'POST',headers:{'Content-Type':'application/json','X-Pnl-Token':token},body:'{}'});
   const result=await response.json();if(!response.ok)throw Error(result.error||'Не удалось проверить обновления.');
  }catch(e){label.textContent=e.message;}
  finally{pending=false;await refresh();}
 });
 void refresh();setInterval(refresh,2000);
})();
