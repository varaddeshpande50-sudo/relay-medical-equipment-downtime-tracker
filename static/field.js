'use strict';

async function encodeFile(file){
  if(!file?.size)return '';
  if(file.size>4194304)throw Error('Choose a file of 4 MiB or less.');
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onerror=()=>reject(Error('Cannot read this file.'));
    reader.onload=()=>resolve(reader.result);
    reader.readAsDataURL(file);
  });
}
const localMinute=()=>{
  const current=new Date();
  return new Date(current.getTime()-current.getTimezoneOffset()*60000).toISOString().slice(0,16);
};
async function photoData(file){
  if(!file?.size)return '';
  if(!['image/png','image/jpeg'].includes(file.type))throw Error('Select a JPEG or PNG photo.');
  if(!window.createImageBitmap)return encodeFile(file);
  const bitmap=await createImageBitmap(file);
  const canvas=document.createElement('canvas');
  const ratio=Math.min(1,1600/Math.max(bitmap.width,bitmap.height));
  canvas.width=Math.max(1,Math.floor(bitmap.width*ratio));canvas.height=Math.max(1,Math.floor(bitmap.height*ratio));
  canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg',0.84);
}
// Keep only unsent work locally. Do not cache authenticated pages, cookies or fetched records.
function drafts(action,key){
  return new Promise((resolve,reject)=>{
    if(!window.indexedDB)return reject(Error('Offline storage is unavailable on this browser.'));
    const open=indexedDB.open('relay-drafts',1);
    open.onupgradeneeded=()=>open.result.createObjectStore('reports',{keyPath:'reference'});
    open.onerror=()=>reject(Error('Cannot open draft storage.'));
    open.onsuccess=()=>{
      const db=open.result,tx=db.transaction('reports',action==='getAll'?'readonly':'readwrite');
      const store=tx.objectStore('reports');
      const request=action==='getAll'?store.getAll():store[action](key);
      tx.oncomplete=()=>{db.close();resolve(request.result);};
      tx.onabort=()=>{db.close();reject(Error('Draft storage is full or blocked.'));};
    };
  });
}
async function myDrafts(){
  const entries=await drafts('getAll');
  return entries.filter(r=>r.actor===account?.id&&r.workspace===data?.workspace).sort((a,b)=>a.saved-b.saved);
}
let syncing=false;
async function syncQueue(){
  if(syncing||!canWrite()||!data||!window.indexedDB)return;
  syncing=true;
  let sent=0;
  try{
    const list=await myDrafts();
    for(const item of list){
      if(!navigator.onLine||account?.id!==item.actor)break;
      try{
        if(item.label)continue;
        await post(item.route,item.payload);
        await drafts('delete',item.reference);
        sent++;
      }catch(e){
        item.error=e.message;
        await drafts('put',item);
        if(!account||e instanceof TypeError)break;
      }
    }
    $('#outbox').textContent='Outbox · '+(list.length-sent);
    if(sent){notify('Synced '+sent+' reports');await refresh();}
  }catch(e){notify(e.message);}
  finally{syncing=false;}
}
async function sendField(route,payload,saveOffline){
  const reference=crypto.randomUUID();
  const item={route,reference,workspace:data.workspace,actor:account.id,saved:Date.now()};
  item.payload={...payload,reference,actor:item.actor,workspace:item.workspace};
  if(!saveOffline&&navigator.onLine){
    try{await post(route,item.payload);return true;}
    catch(e){if(!(e instanceof TypeError))throw e;}
  }
  await drafts('put',item);
  $('#outbox').textContent='Outbox · '+(await myDrafts()).length;
  return false;
}
async function outbox(){
  try{
    const items=await myDrafts();
    modal('Offline outbox',`<div class="details"><p>Unsent drafts stay in this browser until they sync or you delete them. Only this account can submit them. Return online with Relay open to sync.</p>
      ${items.map(i=>`<article><b>${i.route==='faults'?'Fault':'Progress'} · ${timestamp(i.payload.timestamp)}</b>
      ${i.label?`<p>${esc(i.label)} · ${esc(data.equipment.find(d=>d.label_code===i.label)?.name||'Unknown label')}</p>
      <button class="secondary" data-review-draft="${esc(i.reference)}">Confirm and sync</button>`:''}
      <p>${esc(i.payload.note)} ${i.payload.photo?' · Photo attached':''}</p>
      <p class="error">${esc(i.error||'')}</p><button class="secondary" data-discard="${esc(i.reference)}">Delete draft</button></article>`).join('')||'No drafts waiting.'}
      <button id="sync-now" class="primary">Sync now</button></div>`);
    document.querySelectorAll('[data-review-draft]').forEach(b=>b.onclick=async()=>{
      const item=items.find(i=>i.reference===b.dataset.reviewDraft);
      const device=data.equipment.find(d=>d.label_code===item.label);
      if(!device)return notify('Unknown device in this hospital.');
      if(!confirm('Report this fault for '+device.asset_tag+' · '+device.name+'?'))return;
      item.payload.equipment_id=device.id;delete item.label;await drafts('put',item);await syncQueue();outbox();
    });
    $('#sync-now').onclick=async()=>{await syncQueue();outbox();};
    document.querySelectorAll('[data-discard]').forEach(b=>b.onclick=async()=>{
      if(confirm('Delete this unsent draft?')){await drafts('delete',b.dataset.discard);$('#outbox').textContent='Outbox · '+(items.length-1);outbox();}
    });
  }catch(e){notify(e.message);}
}
window.addEventListener('online',syncQueue);
window.addEventListener('offline',()=>notify('Offline · fault and progress reports will be queued.'));
document.addEventListener('click',e=>{if(e.target.closest('#outbox'))outbox();});
