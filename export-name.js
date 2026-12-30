'use strict';
(function(root){
 // Local wall time is easy to sort. The suffix distinguishes rapid saves
 // and exports made on different machines, without including trade details.
 function create(ext,date=new Date(),id=root.crypto.randomUUID()){
  if(!['mp4','png'].includes(ext))throw Error('Неизвестный формат экспорта.');
  const two=value=>String(value).padStart(2,'0');
  const day=[date.getFullYear(),two(date.getMonth()+1),two(date.getDate())].join('-');
  const time=[date.getHours(),date.getMinutes(),date.getSeconds()].map(two).join('-');
  return 'MaxOnly-'+day+'_'+time+'_'+id.slice(0,8)+'.'+ext;
 }
 // Re-saving a completed video from the player can reuse its original name.
 function available(name,exists){
  const ext=/\.(mp4|png)$/i.exec(name)?.[1]?.toLowerCase();
  if(!ext)return name;
  if(!/^MaxOnly-\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}_[a-f0-9]{8}\.(mp4|png)$/i.test(name))name=create(ext);
  const stem=name.slice(0,-4);
  let candidate=name;
  for(let n=2;exists(candidate);n++)candidate=stem+' ('+n+').'+ext;
  return candidate;
 }
 const api={create,available};
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.ExportName=api;
})(globalThis);
