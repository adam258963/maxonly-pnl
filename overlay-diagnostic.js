'use strict';
(function(){
 var enabled=/(?:\?|&)(?:test|debug)=1(?:&|$)/.test(location.search),el=document.getElementById('diagnostic');
 var status='Загружаю оверлей…',problem='';
 function paint(){if(!enabled)return;el.hidden=false;el.className=problem?'error':'';el.textContent='v0.10.0 · '+status+(problem?' | '+problem:'');}
 window.PnlDiagnostic={status:function(message){status=message;paint();},error:function(message){problem='ОШИБКА: '+message;paint();}};
 window.addEventListener('error',function(e){
  var target=e.target;
  if(e.message){window.PnlDiagnostic.error(e.message+(e.filename?' ('+e.filename+':'+e.lineno+')':''));return;}
  // Resource errors are not JavaScript exceptions. Optional avatar failures
  // already have a fallback; EventSource has its own connection handler.
  if(target&&target.tagName==='SCRIPT'&&target.src){window.PnlDiagnostic.error('Не загружен файл '+target.src);}
  else if(target&&target.tagName==='LINK'&&target.href){window.PnlDiagnostic.error('Не загружены стили '+target.href);}
  else {console.warn('Дополнительный ресурс не загрузился:',target);}
 },true);
 window.addEventListener('unhandledrejection',function(e){window.PnlDiagnostic.error(String(e.reason&&e.reason.message||e.reason));});
 window.addEventListener('securitypolicyviolation',function(e){
  console.warn('CSP:',e.violatedDirective,e.blockedURI);
  if(e.blockedURI==='inline')return; // OBS may inject its own inline resources.
  window.PnlDiagnostic.error('Заблокирован ресурс: '+e.blockedURI+' ('+e.violatedDirective+')');
 });
 paint();
})();
