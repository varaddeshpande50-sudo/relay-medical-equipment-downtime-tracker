'use strict';

function workflow(title,body,submit,route,build,after){
  modal(title,`<form class="form" id="workflow">${body}<p class="error" role="alert"></p>
    <div class="form-actions"><button type="button" class="secondary" data-action="cancel">Cancel</button>
    <button type="submit" class="primary">${submit}</button></div></form>`);
  $('#workflow').onsubmit=async event=>{
    event.preventDefault();
    const form=event.currentTarget, button=form.querySelector('[type=submit]');
    button.disabled=true;
    try {
      await post(route,await build(Object.fromEntries(new FormData(form))));
      if (form.isConnected) $('#dialog').close();
      if (['equipment/edit','retire'].includes(route)) recallData=null;
      await refresh();
      notify('Changes saved');
      if (after) after();
    } catch(e){form.querySelector('.error').textContent=e.message;button.disabled=false;}
  };
}

function priorityField(value='Normal'){
  return `<label>Priority<select name="priority">${['Critical','High','Normal','Low'].map(p=>
    `<option ${p===value?'selected':''}>${p}</option>`).join('')}</select></label>`;
}
function priorityBadge(priority){
  return badge(priority,({Critical:'coral',High:'amber',Normal:'blue',Low:'grey'})[priority]);
}

function restoreForm(deviceId){
  const d=devices.get(deviceId);
  if(d.quarantine)return modal('Safety quarantine',holdAlert());
  const open=data.faults.filter(f=>f.equipment_id===deviceId&&!f.closed);
  if (!open.length) { notify('This device has no open faults.'); return; }
  if(!open.every(approveReady)){
    modal('Review open reports',`<div class="details"><p>Each repair needs technician sign-off and admin approval. Only an admin can restore this device.</p>
      ${open.map(f=>`<article><b>#${f.id} · ${esc(f.description)}</b>${taskExtras(f)}</article>`).join('')}</div>`);return;
  }
  const review_ids=Object.fromEntries(open.map(f=>[f.id,pendingReview(f)?.id]));
  workflow('Mark device as fixed',`<p><strong>${esc(d.name)} · ${esc(d.asset_tag)}</strong></p>
    <div class="restore-list">${open.map(f=>`<article>${priorityBadge(f.priority)} <b>#${f.id}</b>
      <p>${esc(f.description)}</p><small>${timestamp(f.started_at)}</small>${reviewNotes(f)}</article>`).join('')}</div>
    <p>To approve one report, open it in Tasks.</p>
    <label>Restored at<input type="datetime-local" name="timestamp" required value="${localMinute()}"></label>
    ${costInput()}
    ${otpControls(open.map(f=>f.id))}<label>What was fixed?<textarea name="note" required maxlength="500"></textarea></label>
    <label class="check-row"><input type="checkbox" required> I confirm all ${open.length} listed reports are resolved.</label>`,
    'Restore device','restore',values=>({...values,equipment_id:d.id,review_ids,fault_ids:open.map(f=>f.id)}));
}

function reliabilityBlock(d){
  const r=d.reliability;
  const value=(n,unit)=>n==null?'—':n+unit;
  return `<section class="reliability"><h3>Reliability · ${data.days} days</h3>
    <div>${[['Availability',value(r.availability,'%')],['Avg. repair',value(r.mttr,' h')],['MTBF',value(r.mtbf,' h')]].map(([l,v])=>`<span><b>${v}</b><small>${l}</small></span>`).join('')}</div>
    <small>${r.failures} failures · MTBF is working uptime divided by failures. A dash means insufficient data.</small></section>`;
}

function registerActions(d){
  if(d.retired_at) return `<p>Retired ${timestamp(d.retired_at)}</p>`;
  return `<div class="tile-actions">
    ${canWrite()?`<button class="secondary small" data-edit-device="${d.id}">Edit equipment</button>`:''}
    ${isAdmin()?`<button class="link-btn danger" data-retire="${d.id}">Retire</button>`:''}</div>`;
}

function holidayPanel(){
  modal('Clinic holidays',`<div class="details"><p>Full-day closures exclude scheduled hours from all reports. Device status stays unchanged.</p>
    ${isAdmin()?'<button class="primary" id="add-holiday">Add holiday</button>':''}
    ${data.holidays.map(h=>`<article><strong>${day(h.day)} · ${esc(h.name)}</strong>
      ${isAdmin()?`<button class="link-btn danger" data-remove-day="${h.day}">Remove</button>`:''}</article>`).join('')||'<p>No holidays recorded.</p>'}</div>`);
  if(isAdmin()) $('#add-holiday').onclick=()=>workflow('Add holiday',
    '<label>Date<input type="date" required name="day"></label><label>Name<input name="name" maxlength="80" required></label><p>Saving replaces any holiday on this date.</p>',
    'Save holiday','holidays',values=>({...values,action:'save'}),holidayPanel);
}

document.addEventListener('click',event=>{
  const b=event.target.closest('button');
  if(!b) return;
  if(b.id==='holidays') holidayPanel();
  if(b.dataset.removeDay) workflow('Remove holiday',`<p>Restore scheduled hours on ${day(b.dataset.removeDay)}?</p>`,
    'Remove','holidays',()=>({action:'remove',day:b.dataset.removeDay}),holidayPanel);
  if(b.dataset.editDevice){
    const d=devices.get(+b.dataset.editDevice);
    workflow('Edit equipment',[['name','Name',80],['asset_tag','Asset tag',30],['location','Location',80]].map(([key,label,max])=>
      `<label>${label}<input name="${key}" value="${esc(d[key])}" maxlength="${max}" required></label>`).join(''),
      'Save equipment','equipment/edit',v=>({...v,equipment_id:d.id}));
  }
  if(b.dataset.retire){
    const d=devices.get(+b.dataset.retire);
    workflow('Retire equipment',`<p>Retire <strong>${esc(d.name)} · ${esc(d.asset_tag)}</strong>? This ends reminders and removes it from the active fleet. Find its history under Equipment → Retired.</p>
      <label class="check-row"><input type="checkbox" required> Confirm permanent retirement</label>`,
      'Retire device','retire',()=>({equipment_id:d.id}));
  }
  if(b.dataset.priority){
    const f=data.faults.find(f=>f.id===+b.dataset.priority);
    workflow('Change priority',`<p>${esc(f.description)}</p>${priorityField(f.priority)}`,
      'Save priority','priority',v=>({...v,fault_id:f.id}));
  }
  if (b.dataset.phone){
    b.disabled=true;
    post('mobile-pass',{label:b.dataset.phone}).then(({pin})=>{
      if(b.isConnected) b.nextElementSibling.textContent='PIN '+pin+' · One use within 5 minutes';
    }).catch(e=>notify(e.message)).finally(()=>b.disabled=false);
  }
});
