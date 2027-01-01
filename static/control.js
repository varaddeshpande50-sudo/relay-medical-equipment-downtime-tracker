'use strict';

const ctl=(action,label,id='')=>`<button type="button" class="secondary small" data-ctl="${action}" data-key="${id}">${label}</button>`;
const levels=['Hospital','Block','District','State'];
const logSteps=history=>`<ol class="case-log">${history.map(h=>`<li><strong>${esc(h.stage)}</strong>
  <small>${esc(h.stamp.replace('T',' '))} · ${esc(h.actor)}</small>${esc(h.note)}</li>`).join('')}</ol>`;

function reviewPanel(r){
  const level=r.role?.level||'Hospital';
  const canReview=c=>level===c.stage&&(r.role||data.hospital.id===c.hospital);
  const rows=r.cases.slice().sort((a,b)=>Number(!!b.overdue)-Number(!!a.overdue)||Number(!!canReview(b))-Number(!!canReview(a)));
  const queue=boxList(rows,c=>`<small>${esc(c.site)} · ${c.kind} ${c.id}</small>
    <h3>${esc(c.title)}</h3>${badge(c.stage,c.stage==='Approved'?'green':c.overdue||c.stage==='Rejected'?'coral':'amber')}
    ${c.due?`<p>Due ${timestamp(c.due)} ${c.overdue?badge('Overdue · '+c.attention+' attention','coral'):''}</p>`:''}
    <p>${esc(c.summary)}</p><details><summary>Decision history</summary>${logSteps(c.history)}</details>
    ${canReview(c)?ctl('review','Review case',c.id):''}`,'No signed repairs or disposal proposals in scope.');
  const escalated=rows.filter(c=>c.overdue&&c.attention===level).length;
  return (r.role||isAdmin()?panel('Regional reviews',r.role?'':ctl('limits','Review deadlines'),
    (escalated?badge(escalated+' escalated for your attention','coral'):'')+
    '<p>Escalation alerts the next level. Every required decision remains manual. After final approval, restore in Tasks or complete disposal in Lifecycle.</p>'+queue):'')+
    panel('District performance','',`<p>Within your scope · ${esc(r.month)} vs ${esc(r.ranks[0]?.month||'prior month')} · weighted by evaluated faults</p>`+
    table(['Rank','District','Met / evaluated','Within 48 h','Prior month','Change'],r.ranks.map(g=>
      `<tr><td>${g.rank??'—'}</td><td>${esc(g.district)}</td><td>${g.met} / ${g.total}</td><td>${g.rate===null?'—':g.rate+'%'}</td>
      <td>${g.previous===null?'—':g.previous+'%'}</td><td>${g.rate===null||g.previous===null?'—':(g.rate-g.previous).toFixed(1)+' pp'}</td></tr>`),'Enrol a hospital to compare districts.'));
}

function decisionForm(id){
  const c=governmentData.cases.find(item=>item.id===id);
  const fields=`<h3>${esc(c.title)} · ${c.stage}</h3>${logSteps(c.history)}`+
    regionalSelect('Decision','decision',listValues(['Approve','Reject']))+inputField('Reason or committee reference','reason');
  const build=v=>({...v,id,stage:c.stage});
  if(!governmentData.role)return workflow('Regional review',fields,'Record decision','regional-review',build);
  $('#government-view').innerHTML=`<form class="panel form" id="case-form">${fields}
    <p role="alert" class="error"></p><div>${ent('book-refresh','Cancel')} <button class="primary">Record decision</button></div></form>`;
  bindReview($('#case-form'),'regional-review',build,loadGovernment);
}
function bindReview(form,route,build,after){
  form.onsubmit=async e=>{
    e.preventDefault();
    const b=form.querySelector('.primary');b.disabled=true;
    try{await post(route,build(Object.fromEntries(new FormData(form))));await after();}
    catch(err){form.querySelector('.error').textContent=err.message;b.disabled=false;}
  };
}
function penaltyUI(w,vendor){
  if(!w.penalty)return '';
  const a=w.appeal;
  return `<p>Original penalty · ${rupees(w.penalty)}</p>${a?
    `<p>${esc(a.claim)} · ${esc(a.submitted)}</p>${badge(a.decision||'Appeal pending','amber')}
     <p>${esc(a.reason||'')}</p>${!a.decision&&isAdmin()?ctl('ruling','Decide appeal',w.id):''}`:
    vendor?ctl('appeal','Dispute penalty',w.id):''}`;
}
const loanNext={Requested:['Approve','Reject'],Approved:['Dispatch','Cancel'],Dispatched:['Receive'],Received:['Send back'],Returning:['Confirm return']};
const caseFor=f=>data.quality.reviews?.find(c=>c.source===pendingReview(f)?.id);
const dueCases=()=>data.quality.reviews?.filter(c=>c.overdue)||[];
const dueLoans=()=>data.quality.loans?.filter(l=>l.reminder)||[];
function loanPanel(){
  const {names,loans}=data.quality;
  return panel('Emergency loans',ctl('borrow','Request equipment'),
    '<p>Scan the original label at each handoff. Return reminders start two days before the due date.</p>'+
    boxList(loans,r=>{
      const here=['Dispatched','Received'].includes(r.stage)?r.borrower:r.lender;
      return `<small>Loan ${r.id} · ${esc(names[r.lender])} → ${esc(names[r.borrower])}</small>
      <h3>${esc(r.asset||r.request)}</h3>${r.asset?`<p>${esc(r.request)}</p>`:''}
      ${badge(r.stage,'blue')} ${badge('Due '+r.due,r.reminder?'coral':'grey')}
      <details><summary>Custody history</summary>${logSteps(r.history)}</details>
      ${here===data.hospital.id?actionRow((loanNext[r.stage]||[]).map(a=>ctl('loan',a,r.id).replace('<button','<button data-loan="'+a+'"')).join('')):''}`;
    }));
}
function loanStep(id,action){
  if(action==='Approve')return workflow('Assign equipment',chooseDevice(),'Approve','loan',
    v=>({id,action,equipment_id:+v.equipment_id}));
  if(['Cancel','Reject'].includes(action))return workflow(action+' loan #'+id,batchCheck('Confirm this decision'),action,'loan',()=>({id,action}));
  scanForm(async code=>{
    if(!confirm(action+' · loan #'+id+'?'))return $('#dialog').close();
    try{await post('loan',{id,action,code});$('#dialog').close();await refresh();}
    catch(err){notify(err.message);}
  },true);
}

function auditPanel(){
  const {rounds,items}=data.quality;
  const active=rounds.find(r=>!r.closed);
  return panel('Annual inventory audit',!active&&isAdmin()?ctl('start','Start annual round'):'',
    rounds.map(r=>{
      const list=items.filter(i=>i.year===r.year);
      const missing=list.filter(i=>!i.checked).length;
      const moved=list.filter(i=>i.checked&&i.actual!==i.expected).length;
      return `<h3>${r.year} · ${list.length-missing} / ${list.length} scanned</h3>
        <p>${missing} unverified · ${moved} location differences · ${esc(r.report||'In progress')}</p>
        ${!r.closed&&isAdmin()?actionRow(ctl('audit','Scan QR',r.year)+ctl('close','Close audit',r.year)):''}
        <details><summary>Review audit sheet</summary>${table(['Device','Expected','Observed','Checked by'],list.map(i=>
        `<tr><td>${esc(i.asset_tag)} · ${esc(i.name)}</td><td>${esc(i.expected)}</td><td>${esc(i.actual||'Unverified')}</td>
        <td>${esc(i.operator||'—')} ${esc(i.checked||'')}</td></tr>`),'No assets')}</details>`;
    }).join('')||emptyState('Start a round to snapshot this hospital’s active equipment.'));
}

function qualityPage(){
  const {feedback,investigations}=data.quality;
  const reviews=feedback.length?(feedback.reduce((n,f)=>n+f.rating,0)/feedback.length).toFixed(1)+'/10':'—';
  return `<div class="stat-glass"><div>Open investigations<strong>${investigations.filter(i=>!i.stamp).length}</strong></div>
    <div>Department feedback<strong>${reviews}</strong></div><div>Loan reminders<strong>${dueLoans().length}</strong></div></div>`+
    panel('Repeat breakdowns',canWrite()?ctl('cost','Repair or replace?'):'',
      '<p>A new breakdown within 30 days of restoration opens an investigation.</p>'+
      boxList(investigations,i=>`<small>Previous report #${i.prior} → #${i.fault}</small>
        <h3>${deviceAnchor(jobById(i.fault).equipment_id)}</h3><p>${esc(jobById(i.fault).description)}</p>
        ${i.findings?esc(i.findings):canWrite()?ctl('investigate','Record findings',i.fault):'Pending'}`))+
    (isAdmin()?loanPanel():'')+auditPanel()+
    panel('Repair history & feedback','',boxList(data.faults,f=>{
      const rating=feedback.find(i=>i.fault===f.id);
      return `<small>#${f.id} · ${timestamp(f.started_at)}</small><h3>${deviceAnchor(f.equipment_id)}</h3>
        ${badge(f.stage,'blue')} <p>${esc(f.description)}</p>
        ${rating?`<p>${esc(rating.department)} · ${rating.rating}/10 · ${esc(rating.note)}</p>`:''}
        ${actionRow(ctl('timeline','Track repair',f.id)+(canWrite()&&f.closed&&!rating?ctl('feedback','Rate repair',f.id):''))}`;
    }));
}
function timeline(id){
  const f=jobById(id);
  const rows=[{stage:'Reported',stamp:f.started_at,note:f.description}];
  f.updates.forEach(u=>rows.push({stage:u.kind==='restored'?'Restored':'Repair update',stamp:u.occurred_at,note:u.note}));
  f.reviews.forEach(r=>{
    rows.push({stage:'Signed',stamp:r.submitted,note:r.summary,actor:r.signer});
    if(r.reviewed)rows.push({stage:r.decision,stamp:r.reviewed,note:r.reason,actor:r.approver});
  });
  for(const review of f.reviews){
    const item=data.quality.reviews?.find(c=>c.source===review.id);
    if(item)rows.push(...item.history.slice(1));
  }
  const info=data.quality.feedback.find(x=>x.fault===id);
  if(info)rows.push({stage:'Feedback · '+info.rating+'/10',stamp:info.stamp,note:info.note,actor:info.department});
  rows.sort((a,b)=>new Date(a.stamp)-new Date(b.stamp));
  modal('Repair #'+id,`<div class="details">${badge(f.stage,f.closed?'green':'amber')}${intakeInfo(f)}
    ${logSteps(rows.map(r=>({actor:'Relay',...r})))}${command('inspect','View repair',id)}</div>`);
}
function priceReview(){
  modal('Repair or replace?',`<form id="prices" class="form">${chooseDevice()+priceField('Repair quote (₹)','quote')+priceField('Replacement price (₹)','price')}
    <button class="primary">Compare locally</button><p class="error"></p><div id="forecast" aria-live="polite"></div></form>`);
  const form=$('#prices'),output=$('#forecast');
  const fill=()=>form.elements.price.value=(devices.get(+form.elements.equipment_id.value)?.profile.replacement||0)/100||'';
  fill();form.elements.equipment_id.onchange=fill;
  form.oninput=()=>output.replaceChildren();
  form.onsubmit=async e=>{
    e.preventDefault();
    const body={...Object.fromEntries(new FormData(form)),equipment_id:+form.elements.equipment_id.value,analysis:'replacement'};
    try{
      const {preview:p}=await post('summary',body);
      output.innerHTML=`<h3>${p.forecast_percent}% of replacement cost</h3>
       <p>${p.restored_last_year} restored faults in 365 days. Repeating ${rupees(p.repair_paise_last_year)} of recorded repairs plus this quote gives ${rupees(p.forecast_paise)}.</p>
       <p>${p.forecast_paise>=p.replacement_paise?'Review replacement':'Lower estimated cost for repair'}. Planning only. Missing costs, warranty and remaining life may change this comparison.</p>
       ${data.hospital.ai&&data.hospital.equipped?`<details><summary>Optional AI explanation</summary><p>Only these figures will go to OpenAI. Charges may apply.</p>
        <pre>${esc(JSON.stringify(p,null,2))}</pre>${ctl('explain','Send figures to OpenAI')}<p id="explanation"></p></details>`:''}`;
      const send=output.querySelector('button');
      if(send)send.onclick=async()=>{
        send.disabled=true;
        try{const res=await post('summary',{...body,confirm:true,preview:p});output.querySelector('#explanation').textContent=res.summary;}
        catch(err){notify(err.message);}
      };
    }catch(err){form.querySelector('.error').textContent=err.message;}
  };
}

function voicePanel(){
  if(!(window.SpeechRecognition||window.webkitSpeechRecognition))return '<small>Voice recognition unavailable here. Use your keyboard or device dictation.</small>';
  return `<div class="voice-box"><label>Dictation language<select data-speech><option value="hi-IN">हिन्दी</option>
    <option value="en-IN">English (India)</option></select></label>${ctl('voice','Dictate issue')}
    <small role="status">Your browser may send audio to its provider. Avoid patient information. Check the transcript before saving.</small></div>`;
}
function dictate(button){
  const box=button.closest('.voice-box'),hint=box.querySelector('small');
  const target=button.form.elements.note;
  if(button.recognizer){button.recognizer.stop();return;}
  if(!confirm('Allow browser voice recognition? Audio may leave this device. Exclude patient details.'))return;
  const mic=new (window.SpeechRecognition||window.webkitSpeechRecognition)();
  mic.lang=box.querySelector('select').value;
  const reset=()=>{button.recognizer=null;button.textContent='Dictate issue';};
  mic.onresult=e=>{
    const phrase=e.results[0][0].transcript;
    const combined=[target.value,phrase].filter(Boolean).join(' ');
    if(combined.length>target.maxLength){hint.textContent='Transcript too long. Try a shorter phrase.';return;}
    target.value=combined;hint.textContent='Review the transcript before saving.';
  };
  mic.onerror=()=>{hint.textContent='Speech unavailable. Type your report instead.';};
  const close=()=>mic.abort();
  const watcher=new MutationObserver(()=>{if(!button.isConnected)close();});
  mic.onend=()=>{reset();watcher.disconnect();$('#dialog').removeEventListener('close',close);};
  mic.start();button.recognizer=mic;button.textContent='Stop listening';
  watcher.observe($('#dialog-content'),{childList:true});
  $('#dialog').addEventListener('close',close,{once:true});
}
function controlAction(button){
  const key=button.dataset.ctl,id=+button.dataset.key,year=Number(data?.as_of?.slice(0,4));
  switch(key){
    case 'certificate':{
      const d=devices.get(id);
      const events=regionEvents(id).filter(e=>['Proposed','Committee approval','Auction','Disposed'].includes(e.stage))
        .reverse().map(e=>({...e,actor:e.author}));
      const history=events.slice(Math.max(0,events.map(e=>e.stage).lastIndexOf('Proposed')));
      const district=data.quality.disposals?.find(r=>r.equipment===id&&r.stage==='Approved');
      if(district)history.splice(history.findIndex(e=>e.stage==='Committee approval')+1,0,...district.history.slice(1));
      modal('Disposal certificate',`<div class="details print-order"><h2>Disposal certificate</h2>
        <h3>${esc(data.hospital.name)} · ${esc(d.name)}</h3>
        <p>${esc(d.asset_tag)} · ${esc(d.serial_number||'No serial recorded')}</p>
        ${logSteps(history)}
        ${ent('print','Print or save PDF')}</div>`);
      return;
    }
    case 'voice':return dictate(button);
    case 'review':return decisionForm(id);
    case 'limits':return workflow('Review deadlines',
      '<p>Hours per level for new cases at this hospital. Enrol the hospital and add regional officers first. Saving makes technician sign-off mandatory here, including in solo mode.</p>'+
      levels.map(k=>inputField(k,k,'number',data.quality.limits[k],'min="1" max="720" required')).join(''),
      'Save','review-clock',v=>Object.fromEntries(levels.map(k=>[k,+v[k]])));
    case 'appeal':{
      $('#vendor-form').innerHTML=`<form class="panel form" id="appeal"><h3>Dispute · ${workNumber(id)}</h3>
        ${noteField('Explain the dispute and cite supporting records')}<p class="error"></p>
        <button class="primary">Submit dispute</button></form>`;
      $('#appeal').scrollIntoView();bindReview($('#appeal'),'appeal',v=>({...v,id}),vendorPortal);return;
    }
    case 'ruling':return workflow('Decide penalty appeal',
      regionalSelect('Decision','decision',listValues(['Uphold','Reverse']))+noteField('Decision notes'),
      'Save','ruling',v=>({...v,id}));
    case 'borrow':{
      const sites=Object.entries(data.quality.names).filter(([n])=>+n!==data.hospital.id);
      if(!sites.length)return notify('Create another hospital first.');
      return workflow('Emergency request',regionalSelect('Lending hospital','lender',options(sites.map(([id,name])=>({id,name})),h=>h.name))+
        inputField('Equipment needed and reason','request')+inputField('Return by','due','date',addDays(todayISO(),3)),
        'Request','loan',v=>({...v,lender:+v.lender,action:'Request'}));
    }
    case 'loan':return loanStep(id,button.dataset.loan);
    case 'start':return workflow('Annual inventory · '+year,batchCheck('Snapshot all active devices and their expected locations'),
      'Start','stocktake',()=>({action:'Start',year}));
    case 'audit':return scanForm(d=>workflow('Confirm '+esc(d.asset_tag),inputField('Observed location','location'),
      'Record scan','stocktake',v=>({...v,action:'Scan',year:id,code:d.label_code})));
    case 'close':{
      const missing=data.quality.items.filter(i=>i.year===id&&!i.checked).length;
      return workflow('Close audit',inputField('Findings and corrective actions','report')+batchCheck('Finish with '+missing+' unverified. This locks the round.'),
        'Close','stocktake',v=>({...v,action:'Close',missing,year:id}));
    }
    case 'feedback':return workflow('Department feedback',inputField('Department','department','text',departmentOf(devices.get(jobById(id).equipment_id)))+
      inputField('Repair quality · 1 to 10','rating','number','','required min="1" max="10"')+noteField('Department comments'),
      'Rate repair','feedback',v=>({...v,rating:+v.rating,id}));
    case 'investigate':return workflow('Repeat failure #'+id,noteField('Root cause, corrective action and follow-up'),
      'Complete investigation','investigate',v=>({...v,id}));
    case 'timeline':return timeline(id);
    case 'cost':return priceReview();
    case 'move':return relocate(id);
    case 'view-save':return saveFleetView();
    case 'tv':return startScreen();
    case 'exit-tv':return stopScreen();
    case 'next-tv':return paintScreen(1);
    case 'pause-tv':screenPaused=!screenPaused;return paintScreen(0);
  }
}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-ctl]');
  if(b)try{controlAction(b);}catch(err){notify(err.message);}
});

function mappedRoom(room){
  return `<section class="room-cell zone" data-zone="${esc(room.name)}" style="${room.x?'grid-area:'+room.y+'/'+room.x:''}">
    <button class="link-btn" data-room="${esc(room.name)}" aria-pressed="${roomChoice===room.name}">${esc(room.name)}</button>
    ${inRoom(room.name).map(d=>`<div class="floor-unit" draggable="${canWrite()&&!d.loan}" data-unit-key="${d.id}">
      <button class="link-btn" data-detail="${d.id}" title="${esc(d.name)}">${esc(d.asset_tag)}</button>
      ${badge(d.loan?'On loan':d.status,d.loan?'amber':statusColor[d.status])}
      ${canWrite()&&!d.loan?ctl('move','Move',d.id):''}</div>`).join('')||'<small>Empty</small>'}</section>`;
}
function relocate(id,destination){
  const d=devices.get(id);
  if(!canWrite()||!d||d.loan)return;
  const rooms=data.plan.rooms.filter(r=>normalized(r.name)!==normalized(d.location));
  if(!rooms.length)return notify('Map another room first.');
  workflow('Move '+esc(d.asset_tag),`<p>Current location · ${esc(d.location)}</p>`+
    regionalSelect('Destination','destination',rooms.map(r=>`<option value="${esc(r.name)}" ${r.name===destination?'selected':''}>${esc(r.floor)} · ${esc(r.name)}</option>`).join(''))+
    batchCheck('Confirm the device has moved. This updates the register.'),'Confirm move','transfer',
    v=>({...v,kind:'Transfer',code:d.label_code,equipment_id:id,origin:d.location,custodian:'',previous:d.transfers[0]?.id??null}));
}
document.addEventListener('dragstart',e=>{
  const unit=e.target.closest('.floor-unit[draggable=true]');
  if(unit)e.dataTransfer.setData('application/x-relay-device',unit.dataset.unitKey);
});
document.addEventListener('dragover',e=>{if(e.target.closest('[data-zone]'))e.preventDefault();});
document.addEventListener('drop',e=>{
  const target=e.target.closest('[data-zone]');
  if(!target)return;
  e.preventDefault();
  const id=+e.dataTransfer.getData('application/x-relay-device');
  if(id&&devices.get(id)?.location!==target.dataset.zone)relocate(id,target.dataset.zone);
});

const viewKey='fleet-views-v2';
function fleetPanel(){
  const names=preference(viewKey,[]).map((v,i)=>({id:i,name:v.name}));
  const filters=[['Department','dept',data.equipment.map(departmentOf)],['Location','location',data.equipment.map(d=>d.location)],
    ['Status','status',['Available','In repair','Out of service','On loan']],['Priority','priority',['Critical','High','Normal','Low']]];
  return panel('Saved fleet views',ctl('view-save','Save current view')+'<button class="secondary small" id="apply-fleet">Apply saved layout</button><button class="secondary small" id="delete-fleet">Remove view</button>',
    `<form class="fleet-filters form" id="fleet-query"><label>View<select name="saved"><option value="">New view</option>${options(names,n=>n.name)}</select></label>
    ${filters.map(([label,key,list])=>`<label>${label}<select name="${key}"><option value="">All</option>${listValues([...new Set(list)].sort())}</select></label>`).join('')}
    <label>Minimum hours lost<input name="min" type="number" step="0.1" min="0" value="0"></label></form>
    <div id="fleet-result"></div>`);
}
function saveFleetView(){
  const fields=Object.fromEntries(new FormData($('#fleet-query')));
  const name=prompt('Name this view. An existing name updates the saved view.');
  if(!name?.trim())return;
  const label=name.trim().slice(0,64);
  remember(viewKey,[...preference(viewKey,[]).filter(v=>v.name!==label),{name:label,fields,layout:layout(),widths:preference('widths',{})}]);
  remember('selected-fleet',label);render();
}
function bindFleet(){
  const form=$('#fleet-query');
  if(!form)return;
  const saved=preference(viewKey,[]);
  const active=saved.findIndex(v=>v.name===preference('selected-fleet',''));
  const show=()=>{
    const q=Object.fromEntries(new FormData(form));
    const rows=data.equipment.filter(d=>(!q.dept||departmentOf(d)===q.dept)&&(!q.location||d.location===q.location)
      &&(!q.status||(d.loan?'On loan':d.status)===q.status)&&d.minutes>=60*Number(q.min)
      &&(!q.priority||data.faults.some(f=>!f.closed&&f.equipment_id===d.id&&f.priority===q.priority)));
    $('#fleet-result').innerHTML=`<p>${rows.length} matching devices · ${days} days</p>`+
      table(['Equipment','Department','Location','State','Hours lost'],rows.map(d=>`<tr><td>${deviceAnchor(d.id)}</td>
      <td>${esc(departmentOf(d))}</td><td>${esc(d.location)}</td><td>${esc(d.loan?'On loan':d.status)}</td><td>${hours(d.minutes)}</td></tr>`),'No matching equipment');
  };
  const restore=i=>{
    form.reset();
    if(i>=0){
      for(const k of ['dept','location','priority','status','min'])form.elements[k].value=saved[i].fields[k];
      form.elements.saved.value=String(i);
    }
    show();
  };
  restore(active);
  form.onsubmit=e=>e.preventDefault();
  form.oninput=show;
  form.elements.saved.onchange=e=>{
    const v=e.target.value,choice=v===''?null:saved[+v];
    remember('selected-fleet',choice?.name||'');
    restore(choice?+v:-1);
  };
  $('#apply-fleet').onclick=()=>{
    const i=form.elements.saved.value;
    if(!saved[i])return notify('Choose a saved view.');
    remember('widgets-'+account.role,saved[i].layout);remember('widths',saved[i].widths);location.hash='#overview';
  };
  $('#delete-fleet').onclick=()=>{
    const i=form.elements.saved.value;
    if(saved[i]&&confirm('Remove this saved view?')){
      remember(viewKey,saved.filter((v,j)=>j!==+i));remember('selected-fleet','');render();
    }
  };
}

let screenTimer,screenIndex=0,screenPaused=false;
function startScreen(){
  if($('#relay-screen'))return;
  document.body.insertAdjacentHTML('beforeend','<section id="relay-screen" role="dialog" aria-modal="true" aria-label="Control room"></section>');
  screenIndex=0;screenPaused=false;paintScreen(0);
  $('#relay-screen button').focus();
  screenTimer=setInterval(()=>{if(!screenPaused&&!document.hidden)paintScreen(1);},12000);
  document.documentElement.requestFullscreen?.().catch(()=>{});
}
function stopScreen(){
  executiveMode=false;clearInterval(screenTimer);$('#relay-screen')?.remove();
  if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
}
function paintScreen(step){
  const el=$('#relay-screen');if(!el)return;
  if(executiveMode)return executiveSlides(el,step);
  screenIndex=(screenIndex+step)%3;
  const selected=[data.equipment,data.equipment.filter(d=>d.open),data.equipment.filter(needsService)][screenIndex];
  const title=['Fleet by department','Out of service or in repair','Maintenance due'][screenIndex];
  const groups=new Map();
  for(const d of selected)groups.set(departmentOf(d),(groups.get(departmentOf(d))||0)+1);
  el.innerHTML=`<div class="tv-bar"><b>Relay · ${esc(data.hospital.name)}</b><div>${ctl('pause-tv',screenPaused?'Resume':'Pause')} ${ctl('next-tv','Next')} ${ctl('exit-tv','Exit')}</div></div>
    <small>${screenIndex+1} / 3 · Updated ${esc(data.as_of)} ${!navigator.onLine||!$('#error').hidden?'· Connection lost':''}</small>
    <h1>${title}</h1><strong>${selected.length}</strong> devices
    <div class="tv-grid">${[...groups].sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<article>${esc(k)}<b>${v}</b>
      <progress value="${v}" max="${selected.length}"></progress></article>`).join('')||'No outstanding items'}</div>`;
}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('#relay-screen'))stopScreen();});
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement&&$('#relay-screen'))stopScreen();});
