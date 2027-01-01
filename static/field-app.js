'use strict';

let installPrompt;
const fieldKey=()=> 'relay-field:'+location.pathname;
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;});
if(window.isSecureContext&&'serviceWorker' in navigator){
  navigator.serviceWorker.register('/worker.js',{scope:'/'}).catch(()=>{});
}
function fieldTools(){
  const tasks=data.faults.filter(f=>!f.closed&&(isAdmin()||f.owner===account.id));
  return panel('Field tools',ent('install','Install Relay')+(canWrite()?'<a class="secondary" href="#tech4">Technician workspace</a>':''),
    `<div class="field-controls">${command('scan','Scan QR label')+ (canWrite()?button('fault','Report a problem','alert')+button('repair','Update repair','tool',false)+ent('usage','Log usage'):'')}
    ${ent('permission','Notifications')}${canWrite()?ent('field-offline','Offline setup'):''}</div>
    <p id="field-state">${navigator.onLine?'Online':'Offline'} · <span>Sync with Relay open</span></p>
    <p>Use a private phone. Offline setup enables draft entry after reopening without a connection. Sign in online to send drafts.</p>`)+
    panel('My repairs','<a href="#tasks">Tasks</a>',boxList(tasks,f=>`${deviceAnchor(f.equipment_id)} ${priorityBadge(f.priority)}
      <p>${esc(f.description)}</p>${command('inspect','View repair',f.id)}`,'No assigned repairs'));
}
async function fieldPreference(key){
  if(!window.isSecureContext||!('serviceWorker' in navigator))return notify('Use HTTPS or localhost in a supported browser.');
  if(key==='install'){
    if(!installPrompt)return modal('Install Relay','<p>Open the browser menu and select Install app or Add to Home Screen. On iPhone, use Share → Add to Home Screen.</p>');
    await installPrompt.prompt();installPrompt=null;return;
  }
  if(key==='permission'){
    if(!('Notification' in window))return notify('Notifications unavailable on this device.');
    if(preference('alerts-enabled',false)){
      remember('alerts-enabled',false);return notify('Notifications off');
    }
    const ok=await Notification.requestPermission()==='granted';
    remember('alerts-enabled',ok);notify(ok?'Notifications on':'Notifications unavailable');
    if(ok)await showFieldNotice('Relay notifications enabled');
    return;
  }
  const keyName=fieldKey(),ready=await navigator.serviceWorker.getRegistration('/');
  if(!ready?.active)return notify('Wait for installation, then retry.');
  const enabled=JSON.parse(localStorage.getItem(keyName)||'null');
  if(enabled?.actor===account.id&&enabled.workspace===data.workspace){
    localStorage.removeItem(packKey4());localStorage.removeItem(keyName);return notify('Offline entry disabled');
  }
  if(!confirm('Allow offline drafts on this private device? Anyone using this browser can add drafts. Review them before sync.'))return;
  localStorage.setItem(keyName,JSON.stringify({actor:account.id,workspace:data.workspace}));
  notify('Offline entry enabled');
}
async function showFieldNotice(body){
  try{
    const sw=await navigator.serviceWorker.getRegistration('/');
    await sw?.showNotification('Relay',{body,tag:'relay-'+data.workspace,icon:'/relay-icon.svg',data:{path:location.pathname}});
  }catch{}
}
function checkFieldAlerts(){
  if(!('Notification' in window)||Notification.permission!=='granted'||!preference('alerts-enabled',false))return;
  const notices=data.plan.alerts.filter(a=>!a.seen&&(!a.wake||a.wake<=data.as_of)).map(a=>'a'+a.id)
    .concat(dueLoans().map(l=>'loan'+l.id),dueCases().map(c=>'review'+c.id+c.attention),data.hospital.orders.filter(w=>w.sla?.active).map(w=>'w'+w.id),
      data.faults.filter(f=>!f.closed&&f.priority==='Critical'&&(isAdmin()||f.owner===account.id)).map(f=>'c'+f.id));
  const prior=preference('last-notices',[]);
  if(notices.some(key=>!prior.includes(key)))showFieldNotice('New assignments or urgent alerts. Open Relay to review.');
  remember('last-notices',notices);
}
function clearFieldSetup(){
  try{localStorage.removeItem(packKey4());localStorage.removeItem(fieldKey());}catch{}
}
window.addEventListener('online',()=>{if($('#field-state'))$('#field-state').textContent='Online · Sync with Relay open';});
