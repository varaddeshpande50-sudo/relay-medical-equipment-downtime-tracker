'use strict';

const issueButton=(key,title,id='')=>`<button type="button" class="secondary small" data-issue="${key}" data-unit="${id}">${title}</button>`;
function googleIssueURL(d){
  const template=data.intake.url;
  if(!template)return '';
  const url=new URL(template);
  if(url.origin!=='https://docs.google.com')return '';
  const tokens={RELAY_LABEL:d.label_code,RELAY_TAG:d.asset_tag,RELAY_DEVICE:d.name,RELAY_HOSPITAL:data.hospital.name};
  for(const [k,v] of [...url.searchParams])if(/^entry\.\d+$/.test(k)&&Object.hasOwn(tokens,v))url.searchParams.set(k,tokens[v]);
  return url.href;
}
function intakeButtons(d){
  if(!canWrite())return '';
  const url=googleIssueURL(d);
  return actionRow(issueButton('native','Detailed issue',d.id)+(url?
    `<a class="secondary small" data-google-issue href="${esc(url)}" rel="noopener noreferrer" target="_blank">Report via Google Form ↗</a>`:
    issueButton('settings','Google Forms setup')));
}
function intakeInfo(job){
  const t=data.field.helpdesk.find(x=>x.fault_id===job.id),extra=t&&data.intake.details.find(r=>r.ticket===t.id);
  if(!extra)return '';
  const late=!job.closed&&extra.required_by<data.as_of;
  return `<div class="issue-facts"><small>TK-${t.id} · ${esc(t.channel)} · ${esc(extra.impact)}</small>
    <p><b>Downtime started</b> ${esc(job.started_at.replace('T',' '))}<br>
    <b>Fix requested by</b> ${esc(extra.required_by.replace('T',' '))} ${late?badge('Overdue','coral'):''}<br>
    <b>Estimated repair time</b> ${extra.estimate?extra.estimate+' min':'—'}</p>
    ${extra.checks?`<p><b>Checks already tried</b> <span translate="no">${esc(extra.checks)}</span></p>`:''}</div>`;
}
function detailedIssue(d){
  const now=localMinute();
  workflow('Report device downtime',`<div class="issue-target"><b>${esc(d.name)} · ${esc(d.asset_tag)}</b>
    <small>${esc(data.hospital.name)} · ${esc(d.location)}</small></div>
    <p>Use hospital local time. Do not include patient details. Saving here records an outage immediately.</p>`+
    inputField('Reported by','caller','text',account.name,'maxlength="100" required')+
    noteField('Issue details')+voicePanel()+'<small>Describe symptoms, alarms, error codes and what stopped working.</small>'+
    priorityField()+regionalSelect('Service impact','impact',listValues(data.intake.impacts))+
    inputField('Downtime started','timestamp','datetime-local',now,`required max="${now}"`)+
    inputField('Fix requested by','required_by','datetime-local')+
    inputField('Estimated repair minutes','estimate','number','','min="1" max="999999" placeholder="Optional"')+
    '<label>Checks already tried<textarea name="checks" maxlength="500"></textarea></label>'+
    '<small>The requested fix time is independent of the contractual SLA.</small>',
    'Report downtime','device-issue',v=>({...v,equipment_id:d.id,estimate:v.estimate?+v.estimate:null}),()=>detail(d.id));
}
function setupGoogle(){
  if(!isAdmin())return modal('Google Forms setup','<p>Ask your administrator to link a Google Form. You can also report an issue directly in Relay.</p>');
  workflow('Google Forms setup',`<ol class="setup-list">
   <li><a href="/RelayForm.gs" download="RelayForm.gs">Download RelayForm.gs</a> or <button class="link-btn" type="button" data-issue="copy">Copy script</button>.</li>
   <li>Open <a href="https://script.google.com/home/projects/create" target="_blank" rel="noopener noreferrer">Google Apps Script</a> with the hospital account. Replace the starter code and run <b>createRelayForm</b>.</li>
   <li>Open the editor link in the execution log. Review access, restrict respondents and publish the form.</li>
   <li>Paste the second link from the log here. Keep all four RELAY placeholders intact.</li>
   </ol><p>Device name, hospital, tag and QR label code are shared with Google only when a staff member opens the link. Clear the field to disconnect.</p>`+
   inputField('Google Forms template URL','url','url',data.intake.url,'maxlength="4096" placeholder="https://docs.google.com/forms/…"')+
   '<p>Export responses to CSV from Google Forms. Open Review CSV in Service desk to approve individual tickets. A Google submission alone does not change availability.</p>',
   'Save','form-settings',v=>v,()=>{location.hash='#desk';});
}
function reviewGoogle(){
  modal('Review CSV',`<div class="form"><p>Download the responses CSV from Google Forms. Verify the device, staff reference, times and description before accepting each report. Prefilled answers can be edited.</p>
    <label>Responses CSV<input id="issue-csv" type="file" accept=".csv,text/csv"></label>
    <p class="error" id="issue-error" role="alert"></p><div id="issue-preview"></div></div>`);
  const input=$('#issue-csv'),preview=$('#issue-preview'),error=$('#issue-error');
  let csv='';
  async function read(){
    const result=await post('responses',{csv});
    preview.innerHTML=result.rows.map(r=>r.error?`<p>${r.line} · ${esc(r.error)}</p>`:
      `<article class="job"><b>${esc(r.asset_tag)} · ${esc(devices.get(r.equipment_id)?.name)}</b>
      ${priorityBadge(r.priority)} <p>${esc(r.caller)} · ${esc(r.impact)}</p>
      <p translate="no">${esc(r.note)}</p><small>${esc(r.checks)}</small>
      <p>${esc(r.timestamp.replace('T',' '))} → ${esc(r.required_by.replace('T',' '))} · ${r.estimate?r.estimate+' min':'—'}</p>
      <button type="button" class="primary small" data-import-issue="${r.key}">Accept and mark down</button></article>`).join('')||emptyState('No records yet');
  }
  input.onchange=async()=>{
    error.textContent='';preview.innerHTML='';
    const file=input.files[0];if(!file)return;
    try{
      if(file.size>1000000)throw Error('Choose a CSV of up to 1 MB.');
      input.disabled=true;csv=await file.text();await read();
    }catch(err){error.textContent=err.message;}
    finally{input.disabled=false;}
  };
  preview.onclick=async e=>{
    const b=e.target.closest('[data-import-issue]');
    if(!b||!confirm('Create a fault and mark this device unavailable?'))return;
    b.disabled=true;input.disabled=true;error.textContent='';
    try{
      const result=await post('responses',{csv,key:b.dataset.importIssue});
      await refresh();await read();notify('Created TK-'+result.id);
    }catch(err){error.textContent=err.message;b.disabled=false;}
    finally{input.disabled=false;}
  };
}
document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-issue]');if(!b)return;
  switch(b.dataset.issue){
    case 'settings':return setupGoogle();
    case 'native':return detailedIssue(devices.get(+b.dataset.unit));
    case 'responses':return reviewGoogle();
    case 'choose':
      modal('Device issue',`<div class="form">${chooseDevice()}<div id="intake-actions"></div></div>`);
      const picker=$('#dialog select');
      picker.onchange=()=>$('#intake-actions').innerHTML=picker.value?intakeButtons(devices.get(+picker.value)):emptyState('Add equipment');
      return picker.onchange();
    case 'copy':
      try{const r=await fetch('/RelayForm.gs');if(!r.ok)throw Error();await navigator.clipboard.writeText(await r.text());b.textContent='Copied';}
      catch{b.textContent='Use Download instead';}
  }
});
