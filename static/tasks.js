'use strict';

const rupees = paise => (paise/100).toLocaleString('en-IN',{style:'currency',currency:'INR'});
const costInput = () => `<label>Additional repair cost (₹, optional)
  <input name="cost" type="number" min="0" max="999999999.99" step="0.01" placeholder="0.00"></label>
  <small>Enter only new costs. This amount is counted once for this update.</small>`;
const ownerName = f => data.technicians.find(t=>t.id===f.owner)?.name || 'Unassigned';
function ownerField(owner){
  return `<label>Technician<select name="owner"><option value="">Unassigned</option>
    ${data.technicians.map(t=>`<option value="${t.id}" ${t.id===owner?'selected':''}>${esc(t.name)} · #${t.id}</option>`).join('')}</select></label>
    ${!data.technicians.length?'<small>An admin can add technicians under Account → Manage users.</small>':''}`;
}
function workInfo(f){
  return waitingInfo(f)+`<p>${esc(ownerName(f))} ${f.overdue?badge('Overdue','coral'):''}
    ${f.deadline?'<br><small>Critical deadline · '+timestamp(f.deadline)+'</small>':''}</p>
    ${canWrite()&&!pendingReview(f)?`<button class="link-btn" data-assign="${f.id}">${f.owner?'Reassign':'Assign technician'}</button>`:''}`;
}
let taskFilter;
function tasksPage(mode='list'){
  const open=data.faults.filter(f=>!f.closed||mode==='board');
  const priority=['Critical','High','Normal','Low'];
  const filters={all:['All tasks',()=>true], free:['Unassigned',f=>!f.owner], late:['Overdue',f=>f.overdue]};
  if(account.role==='Technician') filters.mine=['My tasks',f=>f.owner===account.id];
  taskFilter ??= filters.mine?'mine':'all';
  const items=open.filter(filters[taskFilter][1]).sort((a,b)=>
    priority.indexOf(a.priority)-priority.indexOf(b.priority)||a.started_at.localeCompare(b.started_at));
  const head=`<section class="panel work-panel"><div class="work-head">
    <div class="work-tabs">${Object.entries(filters).map(([key,[label,test]])=>
      `<button class="secondary small" data-queue="${key}" aria-pressed="${key===taskFilter}">${label} · ${open.filter(test).length}</button>`).join('')}</div>
    ${isAdmin()?'<button class="link-btn" id="policy">Critical alert settings</button>':''}</div>
    <p class="muted">Critical faults are overdue after ${data.escalation.hours} elapsed hours. ${mode==='list'?'Highest priority appears first.':'Open a card for details.'}</p>`;
  if(mode!=='list')return head;
  return head+`${items.map(f=>{
      const d=devices.get(f.equipment_id);
      return `<article class="work-row"><div><button class="tile-name" data-detail="${d.id}">${esc(d.name)}</button>
        <small>${esc(d.asset_tag)} · ${esc(d.location)}</small></div>
        <div>${priorityBadge(f.priority)} <b>#${f.id}</b><p>${esc(f.description)}</p><small>Opened ${timestamp(f.started_at)}</small></div>
        <div>${workInfo(f)}${taskExtras(f)}</div>
        ${canWrite()&&!pendingReview(f)?`<button class="secondary small" data-action="repair" data-chosen="${f.id}">Update repair</button>`:''}</article>`;
    }).join('')||'<p class="empty">No open faults in this group.</p>'}</section>`;
}

function editPolicy(){
  workflow('Critical alert settings',`
    <label>Hours from the fault start time<input name="hours" type="number" min="1" max="168" required value="${data.escalation.hours}"></label>
    <p>Applies to current and new critical faults, including nights and holidays. Dashboard alerts are always active.</p>
    <label class="check-row"><input name="email" type="checkbox" ${data.escalation.email?'checked':''}>
    Email the assigned technician and active admins once per overdue fault</label>
    <small>${data.smtp_configured?'SMTP settings detected. Emails include the report number and deadline.':'Email delivery needs SMTP environment settings. See the README.'}
    ${data.mail_pending?data.mail_pending+' deliveries pending.':''}</small>`,
    'Save settings','escalation',v=>({hours:Number(v.hours),email:v.email==='on'}));
}

function renewal(c,key){
  const n=c[key+'_days'];
  if(n==null)return '—';
  const status=n<0?'Expired':n===0?'Due today':n+' days left';
  return `${day(c[key])}<br>${n<=30?badge(status,n<0?'coral':'amber'):'<small>'+status+'</small>'}`;
}
const expiring = d => ['warranty_end_days','contract_end_days'].some(k=>d.coverage[k]<=30);
function coverageDetails(d){
  const c=d.coverage;
  return `<section class="coverage-box"><h3>Costs &amp; coverage</h3>
    <p><b>${rupees(d.cost_paise)}</b> in ${data.days} days · ${rupees(d.lifetime_paise)} lifetime</p>
    <p>Vendor · ${esc(c.vendor||'—')}<br>Contact · ${esc(c.contact||'—')}<br>Contract · ${esc(c.contract||'—')}</p>
    <div class="renewals"><div>Warranty<br>${renewal(c,'warranty_end')}</div><div>Service contract<br>${renewal(c,'contract_end')}</div></div>
    ${canWrite()&&!d.retired_at?`<button class="link-btn" data-coverage="${d.id}">Edit coverage</button>`:''}</section>`;
}
function coverageForm(d){
  const c=d.coverage;
  const fields=[['vendor','Vendor'],['contact','Service contact or phone'],['contract','Service contract number'],['warranty_end','Warranty ends'],['contract_end','Service contract ends']];
  workflow('Edit coverage',`<b>${esc(d.name)} · ${esc(d.asset_tag)}</b>`+fields.map(([key,label])=>
    `<label>${label}<input name="${key}" type="${key.endsWith('_end')?'date':'text'}" maxlength="160" value="${esc(c[key]||'')}"></label>`).join('')+
    '<small>Leave a field blank to clear it. Renewals are highlighted 30 days in advance.</small>',
    'Save coverage','coverage',values=>({...values,equipment_id:d.id}));
}

let costFilter='all';
function costsPage(){
  const fleet=data.equipment;
  const groups={all:['All devices',()=>true],repeat:['Repeat failures',d=>d.reliability.failures>=2],renew:['Expired or due in 30 days',expiring]};
  const rows=fleet.filter(groups[costFilter][1]).sort((a,b)=>b.cost_paise-a.cost_paise||b.reliability.failures-a.reliability.failures);
  return `<section class="panel work-panel">
    <h2>${rupees(rows.reduce((sum,d)=>sum+d.cost_paise,0))} in repairs</h2>
    <p class="muted">Selected devices · last ${data.days} days · highest spend first. Repeat failures are two or more separate outages.</p>
    <div class="work-tabs">${Object.entries(groups).map(([key,[label,test]])=>
      `<button class="secondary small" data-cost-filter="${key}" aria-pressed="${key===costFilter}">${label} · ${fleet.filter(test).length}</button>`).join('')}</div>
    ${table(['Equipment','Repair cost','Failures','Vendor & contact','Warranty ends','Service contract',''],
      rows.map(d=>`<tr><td><button class="asset-button" data-detail="${d.id}">${asset(d)}</button></td>
        <td><b>${rupees(d.cost_paise)}</b></td><td>${d.reliability.failures}</td>
        <td>${esc(d.coverage.vendor||'—')}<br><small>${esc(d.coverage.contact||'')}</small></td>
        <td>${renewal(d.coverage,'warranty_end')}</td><td>${esc(d.coverage.contract||'')}<br>${renewal(d.coverage,'contract_end')}</td>
        <td>${canWrite()?`<button class="link-btn" data-coverage="${d.id}">Edit</button>`:''}</td></tr>`),'No equipment in this group.')}
    <small>CSV exports include the full active fleet. Add expenses when saving repair updates or restoring a device.</small></section>`;
}

async function backupsPanel(name){
  try{
    const info=await readAPI('backups'+(name?'?name='+encodeURIComponent(name):''));
    modal('Database backups',`<div class="details">
      <p>Relay takes one daily snapshot while running. Use the server’s --backup-dir option to choose another folder.</p>
      <small>${esc(info.folder)}</small><p class="error" role="alert">${esc(info.error||'')}</p>
      <button id="snapshot" class="primary">Back up now</button>
      ${info.files.length?`<div class="form"><label>Restore preview<select id="preview">${info.files.map(f=>`<option ${f===info.selected?'selected':''}>${esc(f)}</option>`).join('')}</select></label></div>
      ${info.invalid?'<p class="error">Integrity check failed. Choose a different file.</p>':
        `<p>Integrity check passed · ${Math.ceil(info.size/1024)} KB</p>
        <p>${info.counts.equipment} devices · ${info.counts.faults} faults · ${info.counts.repairs} repair entries · ${info.counts.users} accounts</p>
        <h3>Recover to a new database</h3>
        <p>In the Relay folder, use the command below with the full snapshot path. The original database stays intact. Sign in again after recovery.</p>
        <code>python app.py --restore "&lt;full snapshot path&gt;" --db data/recovered.sqlite3</code>
        <p>Snapshot file · ${esc(info.selected)}</p>`}`:'<p>No snapshots yet.</p>'}
      <small>Snapshots contain private records and account data. Store them in a protected folder on another drive.</small></div>`);
    if(info.files.length) $('#preview').onchange=e=>backupsPanel(e.target.value);
    $('#snapshot').onclick=async event=>{
      event.target.disabled=true;
      try{const {file}=await post('backups',{}); await backupsPanel(file); }
      catch(e){$('#dialog .error').textContent=e.message;event.target.disabled=false;}
    };
  }catch(e){notify(e.message);}
}

document.addEventListener('click',event=>{
  const b=event.target.closest('button');
  if(!b)return;
  if(b.dataset.queue){taskFilter=b.dataset.queue;render();}
  if(b.dataset.costFilter){costFilter=b.dataset.costFilter;render();}
  if(b.dataset.coverage)coverageForm(devices.get(+b.dataset.coverage));
  if(b.dataset.costId){
    const f=data.faults.find(f=>f.id===+b.dataset.fid);
    const r=f.updates.find(r=>r.id===+b.dataset.costId);
    workflow('Repair cost',`<p>${timestamp(r.occurred_at)} · ${esc(r.note)}</p>
      <label>Total for this update (₹)<input name="cost" type="number" required step="0.01" min="0" max="999999999.99"
        value="${r.paise==null?'':(r.paise/100).toFixed(2)}"></label>
      <small>This replaces the previous amount on the repair date. For a shared repair, enter the invoice on one update only.</small>`,
      'Save cost','cost',v=>({...v,repair_id:r.id,previous_paise:r.paise}),()=>detail(f.equipment_id));
  }
  if(b.dataset.assign){
    const fault=data.faults.find(f=>f.id===+b.dataset.assign);
    workflow('Assign technician',`<p>#${fault.id} · ${esc(fault.description)}</p>`+ownerField(fault.owner),
      'Save assignment','assign',v=>({fault_id:fault.id,previous:fault.owner,owner:v.owner?Number(v.owner):null}));
  }
  if(b.id==='policy')editPolicy();
  if(b.id==='backups'||b.id==='backup-warning')backupsPanel();
});
