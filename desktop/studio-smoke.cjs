'use strict';
// Exercise navigation with an existing card; switches must not lose the editor draft.
async function studioSmoke(){
 const $=id=>document.getElementById(id),check=(ok,message)=>{if(!ok)throw Error(message);};
 const visible=id=>!!$(id).getClientRects().length;
 check(visible('editor-screen')&&!visible('history-screen')&&!visible('settings-screen'),'Editor should be the only home screen');
 const label=$('selected-label').textContent,pair=$('manual-pair').value;
 $('source-screenshot').click();check(visible('screenshot-upload')&&!visible('manual-form'),'Screenshot tab did not switch');
 $('source-manual').click();check(visible('manual-form')&&$('manual-pair').value===pair,'Manual draft was lost');
 $('source-manual').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowLeft',bubbles:true}));
 check($('source-screenshot').getAttribute('aria-selected')==='true','Source tabs cannot be used with keyboard');
 $('menu-toggle').click();check(visible('app-menu'),'Left menu did not open');
 document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
 check(!visible('app-menu')&&document.activeElement===$('menu-toggle'),'Escape did not close the menu and restore focus');
 $('menu-toggle').click();document.querySelector('#app-menu [data-view="history"]').click();
 check(visible('history-screen')&&!visible('editor-screen')&&!visible('app-menu'),'History navigation failed');
 const currency=$('report-currency').value;
 $('report-currency').value=currency==='USD'?'RUB':'USD';$('report-currency').dispatchEvent(new Event('change'));
 check($('selected-label').textContent===label&&!$('card').hidden,'History filter erased the selected card');
 $('report-currency').value=currency;$('report-currency').dispatchEvent(new Event('change'));
 check(document.querySelector('#trades .row-select'),'History card missing');
 document.querySelector('#trades .row-select').click();
 check(visible('editor-screen')&&$('selected-label').textContent===label,'History row did not reopen its card');
 $('menu-toggle').click();document.querySelector('#app-menu [data-view="settings"]').click();
 check(visible('settings-screen')&&visible('obs-url')&&visible('pocket-open')&&visible('check-updates'),'Settings or update controls unreachable');
 check($('auto-show').form===$('settings-form'),'OBS preference is not associated with its form');
 document.querySelector('#settings-screen [data-view="editor"]').click();
 check(visible('editor-screen')&&!visible('settings-screen'),'Back to editor failed');
 $('menu-toggle').click();document.querySelector('.screen-heading').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));
 check(!visible('app-menu'),'Outside click did not close the menu');
 check(document.documentElement.scrollWidth<=innerWidth,'Studio exceeds window width');
 if(innerWidth>=900)check(document.querySelector('.editor-controls').getBoundingClientRect().left<document.querySelector('.editor-preview').getBoundingClientRect().left,'Preview displaced the inputs from the left column');
 return {menu:true,sourceTabs:true,draftPreserved:true,historySelection:true,settings:true};
}
module.exports={studioSmoke};
