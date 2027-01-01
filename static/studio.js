'use strict';

// Layout and filters are private to the current account on this browser.
function preference(key, fallback){
  try { return JSON.parse(localStorage.getItem('relay.'+data.workspace+'.'+account.id+'.'+key)) ?? fallback; }
  catch { return fallback; }
}
function remember(key,value){
  try{localStorage.setItem('relay.'+data.workspace+'.'+account.id+'.'+key,JSON.stringify(value));}
  catch{notify('Browser storage is unavailable.');}
}
const command=(key,label,id='')=>`<button type="button" class="secondary small" data-tool="${key}" data-id="${id}">${label}</button>`;
const pendingReview=f=>f.reviews.find(r=>!r.decision);
const approveReady=f=>isAdmin()&&(!data.shop.strict||pendingReview(f));
const downloadFile=(id,title)=>`<a class="link-btn" download href="${branchPath()}/api/file?id=${id}">${title}</a>`;
const fileField=(name='file',label='Certificate')=>`<label>${label} · max 4 MiB<input name="${name}" type="file" accept="image/png,image/jpeg${name==='photo'?'':',application/pdf'}"></label>`;
const stockLow=p=>(p.free??p.quantity)<=p.minimum;
const calibrationDue=d=>d.calibrations[0]?.alert;

function operationalSummary(){
  const low=data.shop.parts.filter(stockLow).length, due=data.equipment.filter(calibrationDue).length;
  const queue=data.faults.filter(f=>!f.closed).length;
  const flagged=data.equipment.filter(d=>d.risk.score>=40).length;
  const mine=data.faults.filter(f=>f.owner===account.id&&!f.closed);
  const lead=isAdmin()?['Open faults',queue,'tasks']:account.role==='Technician'?
    ['My open tasks',mine.length,'tasks']:['Working devices',data.counts.available,'equipment'];
  return `<div class="signals">${[lead,['Low stock',low,'supplies'],['Calibration due',due,'calibration'],['Review score ≥ 40',flagged,'insights']].map(([title,n,link])=>
    `<a href="#${link}"><strong>${n}</strong> ${title} ${icon('arrow')}</a>`).join('')}</div>`;
}
const widgetLabels={metrics:'Fleet measures',signals:'Action summary',links:'Tasks and expenses',charts:'Downtime and service dates',
  board:'Status board',analytics:'Fleet breakdown',events:'Recent activity',focus:'Role overview'};
function layout(){
  const first={Admin:['focus','metrics','signals','charts'],Technician:['focus','signals','links','board'],Viewer:['focus','board','metrics']}[account.role];
  if(account.role!=='Technician'&&window.matchMedia('(max-width:650px)').matches)first.unshift('metrics');
  const order=[...new Set([...first,...Object.keys(widgetLabels)])];
  const saved=preference('widgets-'+account.role,{order,hide:[]});
  return {order:[...new Set([...saved.order.filter(k=>order.includes(k)),...order])],hide:saved.hide};
}
function focusBlock(){
  const tech=account.role==='Technician', viewer=account.role==='Viewer';
  const open=data.faults.filter(f=>!f.closed&&(!tech||f.owner===account.id))
    .sort((a,b)=>Number(b.overdue)-Number(a.overdue)||a.started_at.localeCompare(b.started_at));
  const top=data.equipment.slice().sort((a,b)=>b.risk.score-a.risk.score)[0];
  const title=viewer?'Live fleet status':tech?'My work today':'Fleet overview';
  const detailText=viewer?`${data.counts.available} working · ${data.counts.unavailable} unavailable`:
    tech?`${open.length} assigned · ${open.filter(f=>f.overdue).length} overdue`:
    `${data.departments.length} departments · ${hours(data.departments.reduce((s,g)=>s+g.current,0))} h lost this month`;
  return `<section class="focus-strip"><relay-signal aria-hidden="true"></relay-signal>
    <div class="focus-copy"><small>${title} · ${esc(account.name)}</small><h2>${detailText}</h2>
    ${tech?open.slice(0,3).map(f=>`<button class="link-btn" data-detail="${f.equipment_id}">#${f.id} ${esc(devices.get(f.equipment_id).name)} · ${f.priority}</button>`).join(' '):
      isAdmin()&&top?.risk.score?`<button class="link-btn" data-detail="${top.id}">Highest review score · ${esc(top.name)} (${top.risk.score}/100) ${icon('arrow')}</button>`:''}</div>
    <div class="tile-actions">${editGrid?hospitalAction('grid','Finish layout'):command('widgets','Customize')}<a class="secondary small" href="#builder4">My dashboard</a>${hubBtn('assistant','Ask Relay')}${hubBtn('brief','Executive slides')}${ctl('tv','TV mode')}${command('wall','Full screen')}</div>${roleFocus()}</section>`;
}
function setDashboard(){
  const v=$('#view');
  if(!v.children)return;
  const widgets={};
  v.classList.toggle('grid-edit',editGrid);
  for(const [key,selector] of Object.entries({metrics:'.metrics',links:'.queue-links',charts:'.insights',board:'.board',analytics:'.analytics',events:'.table-panel'})){
    widgets[key]=v.querySelector(selector);
  }
  const pref=layout();
  v.insertAdjacentHTML('afterbegin',focusBlock()+operationalSummary());
  widgets.focus=v.querySelector('.focus-strip');widgets.signals=v.querySelector('.signals');
  pref.order.forEach(key=>{
    const widget=widgets[key];
    if(!widget)return;
    if(pref.hide.includes(key)&&key!=='focus'&&!(key==='board'&&document.body.classList.contains('wall'))) widget.remove();
    else {gridWidget(widget,key);v.append(widget);}
  });
}
function editWidgets(){
  const settings=layout();
  modal('Customize overview',`<div class="details">
    <div class="tile-actions">${hospitalAction('grid','Drag & resize')+hospitalAction('preferences','Personalise')}</div>
    ${settings.order.map((key,i)=>`<div class="widget-edit">
    <label><input type="checkbox" data-show="${key}" ${key==='focus'?'checked disabled':settings.hide.includes(key)?'':'checked'}> ${widgetLabels[key]}</label>
    <div><button class="secondary small" aria-label="Move up" data-shift="-1" data-at="${i}">↑</button>
    <button class="secondary small" aria-label="Move down" data-shift="1" data-at="${i}">↓</button></div></div>`).join('')}
    <small>Changes are saved in this browser for your account.</small>${command('density',document.body.classList.contains('dense')?'Use spacious layout':'Use compact layout')}${command('widget-reset','Restore default layout')}</div>`);
  const save=()=>{remember('widgets-'+account.role,settings);render();editWidgets();};
  document.querySelectorAll('[data-shift]').forEach(b=>b.onclick=()=>{
    const i=+b.dataset.at, j=i+Number(b.dataset.shift);
    if(j<0||j>=settings.order.length)return;
    [settings.order[i],settings.order[j]]=[settings.order[j],settings.order[i]];save();
  });
  document.querySelectorAll('[data-show]').forEach(b=>b.onchange=()=>{
    settings.hide=settings.hide.filter(k=>k!==b.dataset.show);
    if(!b.checked)settings.hide.push(b.dataset.show);
    save();
  });
}

function insightsPage(){
  const max=Math.max(1,...data.departments.flatMap(g=>g.weekdays));
  const heat=table(['Department','Devices','Mon','Tue','Wed','Thu','Fri','Sat','Sun','Month to date','Prior month','Change'],
    data.departments.map((g,i)=>`<tr><td>${esc(g.name)}</td><td>${g.count}</td>${g.weekdays.map((n,j)=>
      `<td class="heat" style="--intensity:${Math.round(n/max*75)}%">${hospitalAction('weekday',hours(n),i+'-'+j,'link-btn')}</td>`).join('')}
      <td>${hours(g.current)} h</td><td>${hours(g.previous)} h</td><td>${g.current>g.previous?'+':''}${hours(g.current-g.previous)} h</td></tr>`),'No departments yet.');
  const sorted=data.equipment.slice().sort((a,b)=>b.risk.score-a.risk.score);
  return `<section class="panel work-panel"><h2>Department downtime</h2>
    <p class="muted">Working hours lost by weekday over ${data.days} days. Darker cells mean more hours. Monthly columns compare the same elapsed time in each month, capped at month end.</p>${heat}
    <small>Uses current departments and active equipment. Location fills in for missing departments.</small></section>
    <section class="panel work-panel"><h2>Equipment review</h2>
    <p class="muted">A higher score suggests a closer look at maintenance history. This is not a failure probability or clearance for use.</p>
    <details><summary>How scores are calculated</summary><p>Two or more outages earn 10 points each, up to 40. More downtime than the preceding equal period adds 30. Each ₹1,000 of repair costs, rounded up, adds one point, capped at 30.</p></details>
    ${table(['Device','Review score','Reasons','Repair vs replacement'],sorted.map(d=>`<tr>
      <td><button class="asset-button" data-detail="${d.id}">${asset(d)}</button></td><td>
      <strong>${d.risk.score} / 100</strong><progress max="100" value="${d.risk.score}"></progress></td>
      <td>${d.risk.reasons.map(esc).join('<br>')||'No signals in this period'}</td>
      <td>${comparison(d)} ${command('compare','Compare',d.id)}</td></tr>`),'No active equipment.')}</section>`;
}
function comparison(d){
  const p=d.profile;
  return p.replacement?`${(d.lifetime_paise*100/p.replacement).toFixed(1)}% of replacement cost spent on repairs`:'Enter a replacement estimate';
}
function compareDevice(d){
  const p=d.profile;
  const age=p.purchased?Math.max(0,(Date.parse(data.as_of.slice(0,10))-Date.parse(p.purchased))/31557600000):null;
  modal('Repair or replace',`<div class="details"><h3>${esc(d.name)} · ${esc(d.asset_tag)}</h3>
    <p>Purchase · ${p.paid==null?'Unknown':rupees(p.paid)} · ${age==null?'Unknown age':age.toFixed(1)+' years old'}</p>
    <p>${d.services.length} completed services · ${d.reliability.failures} failures over ${data.days} days</p>
    <p>Lifetime repairs · ${rupees(d.lifetime_paise)}<br>Replacement estimate · ${p.replacement?rupees(p.replacement):'Unknown'}</p>
    <strong>${comparison(d)}</strong>
    <label>New repair quote (₹) <input id="quote" type="number" min="0" step=".01" value="0"></label><output id="difference"></output>
    <small>Compares upfront quotes only. Past spending is shown separately. Consider service life and local review requirements.</small>
    ${canWrite()?command('profile','Edit device profile',d.id):''}</div>`);
  const input=$('#quote');
  input.oninput=()=>{
    const delta=p.replacement-Math.round(input.valueAsNumber*100);
    $('#difference').textContent=!p.replacement?'Add a replacement estimate first.':!input.validity.valid||!Number.isFinite(delta)?'Enter a valid quote.':
      delta===0?'The upfront amounts are equal.':`${delta>0?'Repair':'Replacement'} costs ${rupees(Math.abs(delta))} less upfront.`;
  };
  input.oninput();
}
function profileForm(d){
  const p=d.profile;
  workflow('Equipment profile',`<label>Department<input name="department" maxlength="80" value="${esc(p.department||d.location)}"></label>
    <label>Purchased<input type="date" name="purchased" value="${p.purchased||''}"></label>
    ${[['paid','Purchase price'],['replacement','Replacement estimate']].map(([k,t])=>`<label>${t} (₹)<input type="number" min="0" step=".01" name="${k}" value="${p[k]==null?'':(p[k]/100).toFixed(2)}"></label>`).join('')}
    <label>Troubleshooting notes<textarea name="guide" maxlength="2000">${esc(p.guide||'')}</textarea></label>`,
    'Save profile','profile',v=>({...v,equipment_id:d.id}),()=>detail(d.id));
}
function suppliesPage(){
  const {parts,movements}=data.shop;
  return `<section class="panel work-panel"><div class="work-head"><h2>${parts.filter(stockLow).length} parts at or below minimum</h2>
    ${isAdmin()?hospitalAction('parts','Import Excel')+command('new-part','Add part'):''}</div><p class="muted"><a class="link-btn" href="#purchasing">Purchasing & forecasts →</a> · Using parts on a repair consumes its reservation first.</p>
    ${table(['Part code','Description','On hand','Free / held','Minimum','Status',''],parts.map(p=>`<tr><td>${esc(p.sku)}</td><td>${esc(p.name)}</td>
      <td>${p.quantity}</td><td>${p.free} / ${p.reserved}</td><td>${p.minimum}</td><td>${stockLow(p)?badge('Reorder','amber'):badge('In stock','green')}</td>
      <td>${isAdmin()?command('receive','Receive stock',p.id):''}</td></tr>`),'No spare parts registered.')}</section>
    <section class="panel work-panel"><h2>Stock history</h2><p>Latest 100 movements</p>
    ${table(['Date','Part','Change','Task','Recorded by'],movements.map(m=>`<tr><td>${esc(m.stamp)}</td><td>${esc(m.sku)}</td>
      <td>${m.delta>0?'+':''}${m.delta}</td><td>${m.fault_id?'#'+m.fault_id:'Received'}</td><td>${esc(m.operator)}</td></tr>`),'No movements yet.')}</section>`;
}
function stockForm(kind,id){
  const issue=kind==='issue', add=kind==='new-part';
  const parts=data.shop.parts.filter(p=>p.quantity);
  if(issue&&!parts.length){notify('No stock available. Ask an admin to receive parts.');return;}
  workflow(add?'New spare part':issue?'Use parts · #'+id:'Receive stock',
    (add?'<label>Part code<input name="sku" required maxlength="40"></label><label>Description<input name="name" required maxlength="160"></label><label>Minimum quantity<input type="number" name="minimum" min="0" value="2" required></label>':
    issue?`<label>Part<select name="part_id">${parts.map(p=>`<option value="${p.id}">${esc(p.sku+' · '+p.name)} · ${p.free} free · ${data.plan.holds.find(h=>h.part_id===p.id&&h.fault_id===id)?.quantity||0} held for this task</option>`).join('')}</select></label>`:
    esc(data.shop.parts.find(p=>p.id===id).name))+
    `<label>Quantity<input name="quantity" type="number" min="${add?0:1}" required></label>`,
    'Save stock',add?'parts':'stock',v=>add?{...v,quantity:+v.quantity,minimum:+v.minimum}:
      {part_id:issue?+v.part_id:id,fault_id:issue?id:null,quantity:+v.quantity});
}
function calibrationRow(c){
  return `${day(c.due)} ${badge(c.days<0?'Expired':c.alert?'Due soon':'Scheduled',c.days<0?'coral':c.alert?'amber':'green')}
    ${c.certificate?downloadFile(c.certificate,'Certificate'):''}`;
}
function calibrationPage(){
  const list=data.equipment.slice().sort((a,b)=>(a.calibrations[0]?.days??Infinity)-(b.calibrations[0]?.days??Infinity));
  return `<section class="panel work-panel"><h2>${list.filter(calibrationDue).length} calibrations need attention</h2>
    <p class="muted">The latest entry sets the next due date. Older certificates stay in device history.</p>
    ${table(['Equipment','Last recorded','Next due',''],list.map(d=>{
      const c=d.calibrations[0];
      return `<tr><td><button class="asset-button" data-detail="${d.id}">${asset(d)}</button></td><td>${day(d.calibrations.find(c=>c.completed)?.completed)||'—'}</td>
        <td>${c?calibrationRow(c):'No schedule'}</td><td>${canWrite()?command('calibrate',c?'Log or reschedule':'Schedule',d.id):''}</td></tr>`;
    }),'No devices yet.')}</section>`;
}
function calibrationForm(d){
  workflow('Calibration · '+d.asset_tag,`<label>Completed on (optional)<input type="date" name="completed" max="${data.as_of.slice(0,10)}"></label>
    <label>Next due / certificate expiry<input type="date" name="due" required></label>
    <label>Reminder days<input name="reminder" type="number" min="0" max="365" required value="${d.calibrations[0]?.reminder??30}"></label>
    ${fileField()}<label>Reference or notes<textarea name="note" maxlength="400"></textarea></label>`,
    'Save calibration','calibration',async v=>({...v,equipment_id:d.id,reminder:+v.reminder,file:await encodeFile(v.file)}));
}
function assetExtras(d){
  const write=canWrite()&&!d.retired_at;
  return `<section class="coverage-box"><h3>${esc(d.profile.department||d.location)} · Device resources</h3>
    <p>${esc(d.profile.guide||'No troubleshooting notes yet.')}</p>
    ${d.manuals.map(m=>downloadFile(m.id,'Manual · '+m.stamp)).join('<br>')}
    <div class="tile-actions">${write?command('profile','Edit profile',d.id)+command('manual','Upload manual',d.id):''}
    ${!d.retired_at?command('compare','Compare costs',d.id):''}</div>
    <h3>Calibration history</h3>
    ${d.calibrations.map((c,i)=>`<p>${day(c.completed)||'Schedule'} · ${i?'Due '+day(c.due)+(c.certificate?' '+downloadFile(c.certificate,'Certificate'):''):calibrationRow(c)}
       <br>${esc(c.note)}</p>`).join('')||'<p>No calibrations recorded.</p>'}
    ${write?command('calibrate','Record calibration',d.id):''}</section>`;
}

const lanes=['New','In progress','Waiting for parts','Review','Resolved'];
function reviewNotes(f){
  return f.reviews.map(r=>`<article><b>${esc(r.signer)} · ${esc(r.decision||'Awaiting admin')}</b>
    <p>✓ Work complete · ✓ Required checks recorded · ✓ Records updated</p>
    <small>${esc(r.submitted)}</small><p>${esc(r.summary)}</p>
    ${r.decision?`<p>${esc(r.approver)} · ${esc(r.reviewed)}<br>${esc(r.reason)}</p>`:''}</article>`).join('');
}
function taskExtras(f){
  const ready=pendingReview(f);
  const attachments=f.photos.map(p=>downloadFile(p.id,'Photo · '+p.stamp)).join(' ');
  const parts=f.parts.map(p=>`<p>${-p.delta} × ${esc(p.sku+' · '+p.name)} · ${esc(p.operator)}</p>`).join('');
  const c=caseFor(f);
  return ctl('timeline','Track repair',f.id)+(c?badge('Regional review · '+c.stage,c.stage==='Approved'?'green':'amber'):'')+recommendation(f)+(canWrite()&&!f.closed&&!pendingReview(f)?hospitalAction('new-work','New work order',f.id):'')+repairActions(f)+attachments+parts+reviewNotes(f)+(canWrite()&&!f.closed?`<div class="tile-actions">
    ${ready?(isAdmin()?command('approve','Review & approve',f.id)+command('reject','Return',f.id):'Awaiting admin approval'):
    command('move','Move',f.id)+command('issue','Use parts',f.id)+
    (isAdmin()?data.shop.strict?'':command('approve','Restore',f.id):command('sign','Sign off',f.id))}</div>`:'');
}
function signForm(f){
  if(account.role!=='Technician')return notify('A technician must sign the checklist.');
  workflow('Technician sign-off · #'+f.id,`<p>${esc(f.description)}</p>
    ${[['work','The repair work is complete.'],['checks','I recorded the checks required by local procedure.'],['records','Parts and repair records are up to date.']].map(([k,l])=>
      `<label class="check-row"><input type="checkbox" required name="${k}">${l}</label>`).join('')}
    <label>Work summary and check references<textarea required name="summary" maxlength="500"></textarea></label>
    <small>Signed by ${esc(account.name)}. The device stays unavailable until an admin approves.</small>`,
    'Submit for review','signoff',v=>({fault_id:f.id,summary:v.summary,work:!!v.work,checks:!!v.checks,records:!!v.records}));
}
function approveForm(f){
  if(devices.get(f.equipment_id)?.quarantine)return modal('Safety quarantine',holdAlert());
  const c=caseFor(f);
  if(c&&c.stage!=='Approved')return notify(c.stage==='Rejected'?'Return this repair for correction.':'Complete regional review in Approvals first.');
  if(!approveReady(f))return notify('Technician sign-off and admin approval are required.');
  const review=pendingReview(f);
  workflow('Approve repair · #'+f.id,`<p>${esc(devices.get(f.equipment_id).name)} · ${esc(f.description)}</p>
    ${reviewNotes(f)}<label>Restored at<input name="timestamp" type="datetime-local" required value="${localMinute()}"></label>
    <label>Approval note<textarea required name="note" maxlength="500"></textarea></label>${costInput()}
    ${otpControls([f.id])}<label class="check-row"><input type="checkbox" required>I approve this repair. Other open faults will stay open.</label>`,
    'Approve & restore','repairs',v=>({...v,kind:'restored',fault_id:f.id,review_ids:{[f.id]:review?.id}}));
}
function policyForm(){
  workflow('Approval policy',`<p>In team mode, a technician signs each checklist and a different admin approves the repair.</p>
    <label>Restoration policy<select name="mode"><option value="team">Team approval</option>
    <option value="solo" ${data.shop.strict?'':'selected'}>Solo demo · direct admin restoration</option></select></label>
    <small>Solo mode allows an admin to restore unsigned reports. Policy changes appear in the activity log.</small>`,
    'Save policy','approval-policy',v=>({solo:v.mode==='solo'}));
}
function taskCard(f){
  const d=devices.get(f.equipment_id);
  return `<article class="job" data-card="${f.id}" draggable="${!!canWrite()&&!f.closed}">
    <div>${priorityBadge(f.priority)} ${d.quarantine?badge('Quarantined','coral'):''} <small>#${f.id}</small></div>
    <button class="tile-name" data-tool="inspect" data-id="${f.id}">${esc(d.name)}</button>
    <small>${esc(d.asset_tag)} · ${esc(d.location)}</small><p>${esc(f.description)}</p>
    <small>${esc(ownerName(f))} ${f.overdue?' · Overdue':''}</small>
    ${!f.closed&&canWrite()?command('move','Move',f.id):''}</article>`;
}
let selectedTask=null;
function taskPanel(f){
  const d=devices.get(f.equipment_id);
  return `<div class="details"><button class="tile-name" data-detail="${d.id}">${esc(d.name)} · ${esc(d.asset_tag)}</button>${faultHistory(f)}</div>`;
}
function taskViews(){
  const mode=preference('taskView','board');
  const list=tasksPage(mode);
  const selected=data.faults.filter(f=>(!f.closed||mode==='board')&&(taskFilter==='all'||(taskFilter==='late'&&f.overdue)||
    (taskFilter==='mine'&&f.owner===account.id)||(taskFilter==='free'&&!f.owner)));
  const tab=`<section class="panel work-panel view-choices"><div class="work-tabs">
    ${['board','list','split'].map(k=>`<button class="secondary small" data-mode-task="${k}" aria-pressed="${k===mode}">${{board:'Board',list:'List',split:'Split view'}[k]}</button>`).join('')}</div>
    <div class="tile-actions">${canWrite()?command('bulk','Bulk assign'):''}${isAdmin()?command('approval-policy','Approval policy'):''}</div></section>`;
  if(mode==='list')return tab+list;
  const head=list;
  if(mode==='split'){
    const cur=selected.find(f=>f.id===selectedTask)||selected[0];
    return tab+head+`<div class="split"><div>${selected.map(taskCard).join('')||'No matching tasks'}</div>
      <div>${cur?taskPanel(cur):''}</div></div></section>`;
  }
  return tab+head+boardTools()+`<div class="kanban">${lanes.map(stage=>{
    const items=selected.filter(f=>f.stage===stage&&boardMatch(f)).sort((a,b)=>Number(devices.get(b.equipment_id).quarantine)-Number(devices.get(a.equipment_id).quarantine));
    return `<div class="lane" data-lane="${stage}"><h3>${stage} · ${items.length}</h3>
      ${items.map(taskCard).join('')||'<small>No tasks</small>'}</div>`;
  }).join('')}</div></section>`;
}
function moveTask(f,stage){
  if(!f||f.closed||!canWrite())return;
  if(stage===f.stage)return;
  if(stage==='Resolved'&&devices.get(f.equipment_id)?.quarantine)return notify('Open Safety & training for inspection and clearance first.');
  if(stage==='Resolved')return approveForm(f);
  if(pendingReview(f)){
    if(!isAdmin())return notify('Waiting for administrator review.');
    workflow('Return repair · #'+f.id,'<label>Reason<textarea name="reason" required maxlength="500"></textarea></label>',
      'Return to technician','reject',v=>({...v,fault_id:f.id,review_id:pendingReview(f).id}));return;
  }
  if(stage==='Review')return signForm(f);
  if(!stage){
    modal('Move report #'+f.id,`<div class="details">${lanes.filter(s=>s!==f.stage&&(s!=='Review'||!isAdmin())&&(s!=='Resolved'||approveReady(f))).map(s=>
      `<button class="secondary" data-destination="${s}" data-id="${f.id}">${s}</button>`).join('')}</div>`);return;
  }
  post('stage',{fault_id:f.id,stage,previous:f.stage}).then(()=>{if($('#dialog').open)$('#dialog').close();refresh();}).catch(e=>notify(e.message));
}
function bulkForm(){
  const items=data.faults.filter(f=>!f.closed&&!pendingReview(f));
  workflow('Assign multiple tasks',ownerField()+items.map(f=>`<label class="check-row"><input name="task-${f.id}" type="checkbox">
    #${f.id} · ${esc(devices.get(f.equipment_id).name)} · ${esc(f.description)}</label>`).join(''),
    'Assign selected','bulk-assign',v=>({owner:+v.owner||null,items:items.filter(f=>v['task-'+f.id]).map(f=>({id:f.id,owner:f.owner}))}));
}
function searchAll(){
  modal('Search & commands',`<div class="form"><input id="global-input" aria-label="Search" placeholder="Try down equipment in ICU or open critical faults…">
    <div class="details" id="global-results"></div></div>`);
  const input=$('#global-input');
  const rows=[...paletteActions(),...Object.entries(views).filter(([k])=>isAdmin()||!['treasury','network','reports4'].includes(k)&&(k!=='tech4'||canWrite())).map(([id,[title]])=>[title,`<a class="secondary" href="#${id}">${title}</a>`]),
    ...[...devices.values()].map(d=>[[d.name,d.location,d.asset_tag,d.profile.department,d.coverage.vendor,d.serial_number,d.model].join(' '),
      `<button class="tile-name" data-detail="${d.id}">${esc(d.name+' · '+d.asset_tag)}</button>`]),
    ...data.faults.map(f=>['#'+f.id+' '+f.description+' '+ownerName(f),command('inspect','#'+f.id+' '+esc(f.description),f.id)]),
    ...(isAdmin()?data.shop.parts.map(p=>['receive stock '+p.sku+' '+p.name,command('receive','Receive stock · '+esc(p.sku),p.id)]):[]),
    ...data.shop.parts.map(p=>[p.sku+' '+p.name,`<a href="#supplies">${esc(p.sku+' · '+p.name)}</a>`])];
  input.oninput=()=>$('#global-results').innerHTML=search4(rows,input.value).slice(0,40).map(r=>r[1]).join('')||'No matches';
  paletteKeys(input);input.oninput();input.focus();
}
function morePages(){
  modal('Workspace',`<div class="details">${Object.entries(views).filter(([k])=>isAdmin()||!['treasury','network','reports4'].includes(k)&&(k!=='tech4'||canWrite())).map(([key,[label]])=>`<a class="secondary" href="#${key}">${label}</a>`).join('')}
    ${command('account','Account')}${command('search','Search')}</div>`);
}
function wallMode(){
  document.body.classList.toggle('wall');
  if(document.body.classList.contains('wall')){
    if(location.hash!=='#overview')location.hash='#overview';
    document.documentElement.requestFullscreen?.().catch(()=>{});
  }else if(document.fullscreenElement)document.exitFullscreen();
  render();
}
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement)document.body.classList.remove('wall');});
document.addEventListener('keydown',e=>{
  if(!account||!data)return;
  if(e.key==='Escape'&&document.body.classList.contains('wall'))wallMode();
  if(e.key==='k'&&(e.ctrlKey||e.metaKey)){e.preventDefault();searchAll();return;}
  if($('#dialog').open||e.ctrlKey||e.metaKey||e.altKey||/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return;
  if(e.key==='/'){e.preventDefault();searchAll();}
  if(e.key==='t')location.hash='#tasks';
  if(e.key==='n'&&canWrite())form('fault');
});
document.addEventListener('dragstart',e=>{
  const el=e.target.closest('[data-card]');
  if(el)e.dataTransfer.setData('application/x-relay',el.dataset.card);
});
document.addEventListener('dragover',e=>{if(e.target.closest('[data-lane]'))e.preventDefault();});
document.addEventListener('drop',e=>{
  const lane=e.target.closest('[data-lane]');
  if(lane){e.preventDefault();moveTask(data.faults.find(f=>f.id===+e.dataTransfer.getData('application/x-relay')),lane.dataset.lane);}
});
document.addEventListener('click',e=>{
  if(e.target.closest('#dialog a[href^="#"]'))$('#dialog').close();
  const b=e.target.closest('button');
  if(!b||!data)return;
  if(b.dataset.queue)remember('queue',b.dataset.queue);
  if(b.dataset.modeTask){remember('taskView',b.dataset.modeTask);render();}
  const id=Number(b.dataset.id), d=devices.get(id), f=data.faults.find(f=>f.id===id);
  if(b.dataset.destination)return moveTask(f,b.dataset.destination);
  switch(b.dataset.tool){
    case 'collapse':toggleRail();break;
    case 'search':searchAll();break;
    case 'more':morePages();break;
    case 'account':accountPanel();break;
    case 'wall':wallMode();break;
    case 'density': document.body.classList.toggle('dense');remember('dense',document.body.classList.contains('dense'));editWidgets();break;
    case 'widgets':editWidgets();break;
    case 'widget-reset':remember('widths',{});remember('widgets-'+account.role,null);render();editWidgets();break;
    case 'new-part':case 'issue':case 'receive':stockForm(b.dataset.tool,id);break;
    case 'calibrate':calibrationForm(d);break;
    case 'manual':workflow('Add device manual',fileField('file','Manual'),'Upload','document',
      async v=>({equipment_id:id,file:await encodeFile(v.file)}),()=>detail(id));break;
    case 'profile':profileForm(d);break;
    case 'compare':compareDevice(d);break;
    case 'move':moveTask(f);break;
    case 'sign':signForm(f);break;
    case 'approve':approveForm(f);break;
    case 'reject':moveTask(f,'In progress');break;
    case 'approval-policy':policyForm();break;
    case 'bulk':bulkForm();break;
    case 'inspect':
      if(view()==='tasks'&&preference('taskView','board')==='split'&&!$('#dialog').open){selectedTask=id;render();}
      else modal('Report #'+id,taskPanel(f));
      break;
  }
});
