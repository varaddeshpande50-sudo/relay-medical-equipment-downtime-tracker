'use strict';
const $ = selector => document.querySelector(selector);
const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[c]);
const paths = {
  pulse:'M2 13h5l3-8 4 15 3-9 2 2h3', overview:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  device:'M3 4h18v13H3z M8 21h8 M12 17v4 M6 11h3l2-4 3 7 2-3h2',
  clinic:'M4 21V7h5V3h6v4h5v14z M9 21v-5h6v5 M10 10h4 M12 8v4',
  history:'M3 10a9 9 0 1 1 1 8 M3 4v6h6 M12 7v5l3 2', calendar:'M3 5h18v16H3z M7 3v4 M17 3v4 M3 10h18',
  book:'M12 6Q7 2 2 5v14q5-3 10 1 5-4 10-1V5q-5-3-10 1z M12 6v14',
  clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M12 6v6l4 2',
  check:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M8 12l3 3 5-6',
  tool:'M14 7a5 5 0 0 1 6-5l-3 4 2 2 3-3a5 5 0 0 1-6 7l-8 9a2.2 2.2 0 0 1-3-3l9-8z',
  plus:'M12 5v14 M5 12h14', x:'M6 6l12 12 M18 6L6 18', arrow:'M4 12h15 M14 7l5 5-5 5',
  download:'M12 3v12 M7 10l5 5 5-5 M4 16v4h16v-4',
  box:'M3 7l9-4 9 4-9 4z M3 7v10l9 4 9-4V7 M12 11v10',
  layers:'M3 8l9-5 9 5-9 5z M3 12l9 5 9-5 M3 16l9 5 9-5',
  shield:'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z M12 8v5 M12 16h.01',
  alert:'M10.3 3.9L2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z M12 9v4 M12 17h.01'
};
const icon = name => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
document.querySelectorAll('[data-icon]').forEach(el => el.innerHTML = icon(el.dataset.icon));
const views = {
  signals4:['Live sensors','Monitoring centre','Review abnormal readings and verify suspected failures.'],
  standards4:['Evidence','Service & compliance','Track standby coverage, parts, laboratories and service interruptions.'],
  reports4:['Report delivery','Government reporting','Download period summaries or schedule delivery.'],
  builder4:['My dashboard','My dashboard','Build a personal view of this hospital.'],
  tech4:['Technician','Technician workspace','Scan equipment and update assigned repairs.'],
  campus:['3D campus','Hospital explorer','Explore live equipment status by building, floor and room.'],
  network:['Live network','Hospital network','Review demand, potential transfers and zonal stock.'],
  assurance3:['Safety & training','Safety & training','Quarantine, inspections, training and verification.'],
  treasury:['Financial review','Financial review','Review spending signals and five-year capital needs.'],
  quality:['Quality & loans','Quality & loans','Review repeat faults, audit equipment and manage emergency loans.'],
  fleet:['Saved views','Fleet views','Combine filters and save the current overview layout for this browser.'],
  desk:['Service desk','Service desk','Manage complaints, off-site repairs and replacement units.'],
  field:['Field tools','Mobile workspace','Capture field reports and manage offline sync.'],
  usage:['Utilisation','Usage and idle time','Log daily activity without patient information.'],
  procurement:['Procurement','Supply & renewals','Track equipment from order to receipt and review maintenance contracts.'],
  governance:['Approvals','Compliance & approvals','Review hospital grades and verify invoices.'],
  atlas:['Hospital map','Facility network','Locate enrolled hospitals and inspect their equipment.'],
  builder:['Report builder','Report builder','Choose measures and export a grouped report.'],
  command:['Command centre','Command centre','Track live availability and critical faults across hospitals.'],
  lifecycle:['Lifecycle','Equipment lifecycle','Plan demand, check installation sites and manage custody.'],
  assurance:['Contracts & audit','Contracts & audit','Monitor deadlines and review vendor performance.'],
  register:['Data table','Equipment data table','Filter, resize, save and export views.'],
  health:['Fleet health','Fleet health','Review failure patterns, device history and technician capacity.'],
  orders:['Work orders','Work orders','Issue work, coordinate vendors and review signed completions.'],
  budget:['Budgets','Department budgets','Track repair spending and forecasts for the current financial year.'],
  handover:['Handovers','Shift handovers','Pass unfinished repairs to the next technician and confirm receipt.'],
  inbox:['Inbox','Notification centre','Review mentions, assignments and reminders.'],
  purchasing:['Purchasing','Purchasing & forecasts','Compare quotes, approve requests and track deliveries.'],
  planner:['Planner','Weekly planner','Reserve equipment and schedule technician time.'],
  floor:['Floor plan','Floor plan','Find equipment by room or scan a label to record a move.'],
  insights:['Insights','Equipment insights','Review downtime, repair costs and department trends.'],
  supplies:['Spare parts','Spare parts','Monitor stock levels and supplies used for each repair.'],
  calibration:['Calibration','Calibration register','Track upcoming dates, completed calibrations and certificates.'],
  tasks:['Tasks','Repair tasks','Assign open faults, follow deadlines and record repair progress.'],
  costs:['Costs & coverage','Costs & coverage','Compare repair costs, recurring outages and upcoming renewals.'],
  overview:['Overview','Equipment overview','Monitor device availability, repairs, and lost working hours.'],
  equipment:['Equipment','Equipment register','Find a device, check its status, and review its fault history.'],
  maintenance:['Maintenance','Preventive maintenance','Review service dates, log completed work and schedule the next visit.'],
  events:['Event log','Event log','Review fault reports and repair updates across the clinic.'],
  recalls:['Recalls','Recalls & safety alerts','Find out if a recall affects your equipment.'],
  guide:['Project guide','Project guide','Follow a report from the browser to the downtime calculation.']
};
const types = {fault:['Fault reported','coral'], progress:['Repair update','amber'], restored:['Restored','green']};
const statusColor = {'Available':'green','In repair':'amber','Out of service':'coral','Retired':'grey'};
let data, devices, days=30, search='', filter='All', requestNumber=0, page=0;
const view = () => Object.hasOwn(views, location.hash.slice(1)) ? location.hash.slice(1) : 'overview';
const hours = n => Number((n/60).toFixed(2)).toLocaleString();
const timestamp = s => new Date(s).toLocaleString(undefined,{month:'short',day:'numeric',year:'numeric',hour:'2-digit',minute:'2-digit'});
const badge = (text,color) => `<span class="badge ${color}"><i></i>${esc(text)}</span>`;
const asset = d => `<span class="asset"><span class="asset-mark">${icon('device')}</span><span><strong>${esc(d.name)}</strong><small>${esc(d.asset_tag)}</small></span></span>`;
const button = (action,label,glyph,primary=true) => `<button class="${primary?'primary':'secondary'}" data-action="${action}">${icon(glyph)}${label}</button>`;
function period(){
  return `<label class="period">${icon('calendar')}<select id="period" aria-label="Downtime reporting period">${[7,30,90].map(n=>`<option value="${n}" ${days===n?'selected':''}>Last ${n} days</option>`).join('')}</select></label>`;
}
function reportControls(){
  return `<div class="report-controls">${period()}
    <a class="secondary" id="export-csv" href="${branchPath()}/api/downtime.csv?days=${days}"
       title="Download downtime for all equipment">${icon('download')}Export CSV</a></div>`;
}
function metric(label,value,caption,glyph,color){
  return `<article class="metric"><div class="metric-head"><span class="tile ${color}">${icon(glyph)}</span>${label}</div><div class="metric-value">${value}</div><p class="caption">${caption}</p></article>`;
}
function table(headers, rows, empty){
  return rows.length ? `<div class="table-scroll"><table><thead><tr>${headers.map(h=>`<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>` : `<p class="empty">${empty}</p>`;
}
function eventTable(events){
  return table(['Equipment','Event','Recorded at','Details'],events.map(e=>`<tr><td><button class="asset-button" data-detail="${e.device}">${asset(devices.get(e.device))}</button></td><td>${badge(...types[e.kind])} ${e.priority?priorityBadge(e.priority):''}</td><td class="date">${timestamp(e.stamp)}</td><td class="note">${esc(e.note)}</td></tr>`),'No events match this view.');
}
const weekdayNames = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
function schedule(){
  const groups = new Map();
  data.schedule.week.forEach((pair, day) => {
    if (!pair) return;
    const hours = pair.join('–');
    if (!groups.has(hours)) groups.set(hours, []);
    groups.get(hours).push(weekdayNames[day].slice(0,3));
  });
  return Array.from(groups, ([hours, names]) => {
    const days = names.join(', ') === 'Mon, Tue, Wed, Thu, Fri' ? 'Mon–Fri' : names.join(', ');
    return days + ' ' + hours;
  }).join(' · ') || 'Closed all week';
}
function listPage(){
  const equipment=view()==='equipment', options=equipment?Object.keys(statusColor):Object.values(types).map(t=>t[0]);
  const choices=['All',...options].map(v=>`<option ${v===filter?'selected':''}>${v}</option>`).join('');
  return `<div class="toolbar"><input id="search" aria-label="Search equipment" placeholder="Search name, asset tag, or location" value="${esc(search)}"><select id="filter" aria-label="${equipment?'Device status':'Event type'}">${choices}</select></div><div id="results"></div>`;
}
function updateResults(){
  const matches=d=>[d.name,d.location,d.asset_tag].some(s=>s.toLowerCase().includes(search.trim().toLowerCase()));
  const equipment=view()==='equipment';
  const all=equipment?(filter==='Retired'?data.retired:data.equipment).filter(d=>matches(d)&&(filter==='All'||d.status===filter)):
    data.events.filter(e=>matches(devices.get(e.device))&&(filter==='All'||types[e.kind][0]===filter));
  const count=all.length;
  page=Math.min(page,Math.max(0,Math.ceil(count/20)-1));
  const part=all.slice(page*20,page*20+20);
  const result=equipment?table(['Equipment','Location','Status',`Hours lost · ${days}d`,''],part.map(d=>`<tr><td><button class="asset-button" data-detail="${d.id}">${asset(d)}</button></td><td>${esc(d.location)}</td><td>${badge(d.status,statusColor[d.status])}</td><td>${hours(d.minutes)} h</td><td><button class="link-btn" data-detail="${d.id}">History ${icon('arrow')}</button> <button class="link-btn" data-label="${d.id}">QR label</button></td></tr>`),'No equipment matches this view.'):eventTable(part);
  $('#results').innerHTML=`<div class="panel">${result}${count>20?`<div class="pager"><button data-page="-1" ${page===0?'disabled':''}>Previous</button><span>${page*20+1}–${Math.min(count,(page+1)*20)} of ${count}</span><button data-page="1" ${(page+1)*20>=count?'disabled':''}>Next</button></div>`:''}</div>`;
}
function guide(){
  return `<div class="guide-sections">
    <article class="panel guide"><h2>Try a repair cycle</h2>
      <ol><li>Open <a href="#equipment">Equipment</a> and add a device with its own asset tag.</li>
      <li>Choose <strong>Report a problem</strong>. Enter the time the device went out of service. Set the priority. The device appears in the unavailable summary.</li>
      <li>Open the <a href="#events">Event log</a> and choose <strong>Update repair</strong>, or use <strong>Mark fixed</strong> on the alert. After the technician signs off in Tasks, an admin reviews each report. Mark fixed can approve all signed reports together.</li>
      <li>Open the device history. The device becomes available when all its faults are closed.</li></ol></article>
    <article class="panel guide"><h2>Count the shared hour</h2>
      <p>Two people report faults on the same monitor during a Monday shift. Each report lasts three hours. Move the second report to see how much time the monitor loses.</p>
      <label class="lesson-label" for="report-start">Second report starts at <output id="start-hour" for="report-start">11:00</output></label>
      <input id="report-start" type="range" min="9" max="14" value="11" aria-valuetext="11:00">
      <div class="lesson-chart"><div><span>Report A</span><div class="lesson-track"><b class="span-a">09–12</b></div></div>
      <div><span>Report B</span><div class="lesson-track"><b class="span-b" id="second-span">11–14</b></div></div>
      <div aria-hidden="true"><span></span><div class="lesson-axis"><span>09:00</span><span>13:00</span><span>17:00</span></div></div></div>
      <p class="lesson-result" id="lesson-result" aria-live="polite"></p></article>
    <article class="panel guide"><h2>Trace a fault through the code</h2>
      <p><strong>Submit.</strong> The form in <code>static/ui.js</code> sends the equipment ID, fault time, and note to Python as JSON.</p>
      <p><strong>Save.</strong> <code>app.py</code> checks the request and inserts a row in the SQLite faults table. Each repair points back to a fault through its ID.</p>
      <p><strong>Calculate.</strong> For each device, <code>downtime.py</code> merges its fault intervals and counts the minutes that fall inside ${schedule()}. Open faults use the current time as their end.</p>
      <p>Follow the example in <code>LEARN.md</code> to inspect the database, call the calculation yourself, and change a test.</p></article></div>`;
}

function updateLesson() {
  const slider = $('#report-start');
  const start = Number(slider.value);
  const overlap = Math.max(0, 12 - start);
  const clock = hour => String(hour).padStart(2, '0');
  const startLabel = clock(start) + ':00';
  $('#start-hour').value = startLabel;
  slider.setAttribute('aria-valuetext', startLabel);
  const bar = $('#second-span');
  bar.style.gridColumnStart = start - 9 + 1;
  bar.textContent = clock(start) + '–' + clock(start + 3);
  $('#lesson-result').textContent = `3 h + 3 h − ${overlap} h shared = ${6 - overlap} working hours lost`;
}

const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
const revealed = new Set();
let revealObserver;

function observeSections() {
  revealObserver?.disconnect();
  if (motionPreference.matches || !('IntersectionObserver' in window)) return;

  revealObserver = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const section = entry.target;
      revealed.add(section.dataset.reveal);
      section.classList.add('enter-view');
      revealObserver.unobserve(section);
    }
  });
  document.querySelectorAll('#view .metric, #view .panel').forEach((section, index) => {
    const key = view() + '-' + index;
    section.dataset.reveal = key;
    if (!revealed.has(key)) revealObserver.observe(section);
  });
}
function render(){
  const label=data?location.hash.match(/^#(?:asset|a)\/(.+)$/)?.[1]??null:null;
  if (label!==null) history.replaceState(null,'','#equipment');
  const name=view(), [tab,title,subtitle]=views[name];
  if(name!=='network')networkInitialized=false;
  document.body.dataset.view=name;

  $('#title').textContent=title; $('#subtitle').textContent=subtitle; $('#crumb').textContent=tab;
  if(data)initNav();
  document.title=`Relay · ${title}`;
  document.querySelectorAll('.rail a[href],#mobile-nav a').forEach(a=>{
    const active=a.getAttribute('href')===`#${name}`&&!a.classList.contains('brand');
    a.classList.toggle('active',active); if(active)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
  });
  if(!data) return;
  if(name==='overview'){
    const origins = {
      demo:'This workspace began with eight fictional devices and sample repair records.',
      empty:'This workspace began empty. Its equipment and repair records come from local entries.',
      unknown:'This older database has no saved origin label. It may include fictional starter records.'
    };
    $('#subtitle').textContent=(data.initial_records==='demo'?'Demo fleet':'Local workspace')+' · Updated '+data.as_of.slice(11);
    $('#subtitle').title=origins[data.initial_records] || origins.unknown;
  }
  if(name!=='overview') $('#subtitle').removeAttribute('title');
  $('#today').textContent=new Date(data.as_of).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'});
  $('#region-slot').innerHTML=regionSwitch();
  updateRecallBadge();
  const tasks = $('nav a[href="#tasks"]');
  tasks.querySelector('.nav-count')?.remove();
  const work = data.faults.filter(f=>!f.closed && (account.role==='Technician'?f.owner===account.id:f.overdue)).length;
  if(work)tasks.insertAdjacentHTML('beforeend',`<span class="nav-count" title="${account.role==='Technician'?'My tasks':'Overdue critical faults'}">${work}</span>`);
  const maintenance = $('nav a[href="#maintenance"]');
  maintenance.querySelector('.nav-count')?.remove();
  const count = data.equipment.filter(needsService).length;
  if (count) maintenance.insertAdjacentHTML('beforeend',`<span class="nav-count" title="Service reminders">${count}</span>`);
  renderLiveStatus();
  $('#actions').innerHTML=name==='overview'?reportControls()+button('fault','Report a problem','alert'):
    name==='insights'?period():name==='costs'?reportControls():name==='tasks'?button('fault','Report a problem','alert'):
    name==='equipment'?period()+hospitalAction('receipts','Verify inventory · '+data.equipment.filter(d=>!d.receipt.verified).length)+(isAdmin()?hospitalAction('equipment','Import Excel'):'')+'<button class="secondary" id="scan-label">Scan QR</button>'+button('equipment','Add equipment','plus'):
    name==='maintenance'?pdfButton()+button('equipment','Add equipment','plus'):
    name==='events'?button('repair','Update repair','tool',false)+button('fault','Report a problem','alert'):'';
  if(name==='recalls'){
    showRecalls($('#view'));
    return;
  }
  const extra={signals4:signalsPage4,standards4:standardsPage4,reports4:reportsPage4,builder4:builderPage4,tech4:technician4,campus:campusPage,network:networkPage,assurance3:safetyPage,treasury:treasuryPage,quality:qualityPage,fleet:fleetPanel,desk:serviceDesk,usage:usagePage,field:fieldTools,procurement:procurementPage,governance:governancePage,atlas:atlasPage,builder:reportPage,command:commandPage,lifecycle:lifecyclePage,assurance:assurancePage,register:sheetPage,health:intelligencePage,orders:ordersPage,budget:financePage,handover:handoverPage,planner:plannerPage,purchasing:purchasingPage,floor:floorPage,inbox:inboxPage};
  $('#view').innerHTML=extra[name]?extra[name]():name==='overview'?overview():name==='tasks'?taskViews():name==='supplies'?suppliesPage():name==='insights'?causeReport()+insightsPage():name==='calibration'?calibrationPage():name==='costs'?costsPage():name==='guide'?guide():name==='maintenance'?servicePage():listPage();
  if(name==='overview'){
    setDashboard();
    if($('#trend-day'))bindTrend(data.daily);
    bindBreakdown();
  }
  if(name==='network'&&isAdmin())loadNetwork();
  if(name==='fleet')bindFleet();
  if(name==='command')updateCommand();
  if(name==='governance')loadGovernment();
  if(name==='builder')drawReport();
  if(name==='atlas')fitAtlas();
  if($('#results')) updateResults();
  if($('#report-start')) updateLesson();
  observeSections();
  if (label!==null){
    const found = findLabel(label);
    if (found) detail(found.id);
    else modal('Unknown label','<p class="empty">This label does not belong to this workspace.</p>');
  }
}
async function refresh(quiet=false){
  const ticket=++requestNumber;
  try{
    const response=await relayFetch(`/api/dashboard?days=${days}`);
    if(!response.ok)throw Error('Could not load clinic records.');
    const latest=await response.json();
    if(ticket!==requestNumber)return;
    data=latest; devices=new Map([...data.equipment,...data.retired].map(d=>[d.id,d]));
    $('#error').hidden=true;
    if(preference('dense',false)===true)document.body.classList.add('dense');
    if(taskFilter==null){
      const saved=preference('queue',null);
      if(['all','late','free'].includes(saved)||(account.role==='Technician'&&saved==='mine'))taskFilter=saved;
      document.body.classList.toggle('compact',preference('compact',false)===true);
    }
    checkFieldAlerts();
    if($('#relay-screen')?.isConnected)paintScreen(0);
    if(quiet){renderLiveStatus();updateInbox();} else render();
    if(data.country&&!recallData&&!recallLoading)loadRecalls();
  }catch(e){if(ticket===requestNumber){$('#error').textContent=`${e.message} Refresh to try again.`;$('#error').hidden=false;}}
}
function modal(title,content){
  $('#dialog').classList.remove('drawer','wide-dialog');
  $('#dialog').scrollTop=0;
  $('#dialog-title').textContent=title;$('#dialog-content').innerHTML=content;
  if(!$('#dialog').open)$('#dialog').showModal();
}
const noteField = label=>`<label>${label}<textarea name="note" maxlength="500" required></textarea></label>`;
function scheduleForm(){
  const rows = data.schedule.week.map((pair, day) => {
    const name = weekdayNames[day];
    const disabled = pair ? '' : 'disabled';
    return `<div class="shift-row">
      <label><input type="checkbox" name="day-${day}" ${pair?'checked':''}>${name}</label>
      <input type="time" aria-label="${name} opens" name="start-${day}" value="${pair?.[0]||'09:00'}" required ${disabled}>
      <input type="time" aria-label="${name} closes" name="end-${day}" value="${pair?.[1]||'17:00'}" required ${disabled}></div>`;
  }).join('');
  modal('Clinic working hours', `<form class="form" data-form="schedule">
    <label>Effective from<input name="effective_on" type="date" required value="${data.as_of.slice(0,10)}"></label>
    <p>Earlier dates keep their hours. Saving replaces any schedule on this date until the next change. Backdating revises affected reports.</p>
    <details><summary>Schedule history and planned changes</summary>
    ${[{week:data.schedule.baseline},...data.schedule.versions].map(v=>`<p><b>${v.effective_on?day(v.effective_on):'Original hours'}</b><br>${v.week.map((pair,i)=>pair?weekdayNames[i].slice(0,3)+' '+pair.join('–'):'').filter(Boolean).join(' · ')||'Closed all week'}</p>`).join('')}</details>
    ${rows}<p class="error" role="alert"></p><button class="primary" type="submit">Save hours</button></form>`);
  const scheduleEditor=$('#dialog form');
  const saved=data.schedule;
  scheduleEditor.dataset.previous = JSON.stringify(saved.week);
  scheduleEditor.dataset.versions = JSON.stringify(saved.versions);
  scheduleEditor.elements.effective_on.onchange=event=>{
    const version=saved.versions.filter(v=>v.effective_on<=event.target.value).at(-1);
    (version?.week||saved.baseline).forEach((pair,i)=>{
      scheduleEditor.elements['day-'+i].checked=!!pair;
      ['start-','end-'].forEach((key,j)=>{
        const input=scheduleEditor.elements[key+i];
        input.disabled=!pair;
        input.value=pair?.[j]||['09:00','17:00'][j];
      });
    });
  };
}

function correctionForm(faultId, repairId){
  const fault = data.faults.find(f => f.id === faultId);
  const repair = fault.updates.find(r => r.id === repairId);
  const old = repair ? repair.occurred_at : fault.started_at;
  const event = repair ? types[repair.kind][0] : 'Fault reported';
  modal('Correct event time', `<form class="form" data-form="correction">
    <p>${esc(devices.get(fault.equipment_id).name)} · Report #${faultId} · ${event}</p>
    <input name="fault_id" type="hidden" value="${faultId}"><input name="previous" type="hidden" value="${old}">
    ${repair?`<input name="repair_id" type="hidden" value="${repairId}">`:''}
    <label>Corrected time (clinic local time)<input name="timestamp" type="datetime-local" value="${old}" required></label>
    <label>Reason for correction<textarea name="reason" maxlength="500" required></textarea></label>
    <p class="error" role="alert"></p><button class="primary" type="submit">Save correction</button></form>`);
}

function faultHistory(fault){
  const correctButton = repair => `<button class="link-btn" data-correct="${fault.id}" ${repair?`data-repair="${repair.id}"`:''}>Correct time</button>`;
  const updates = fault.updates.map(r => `<p>${badge(...types[r.kind])} ${esc(r.note)} ${r.paise==null?'':' · '+rupees(r.paise)}
    ${canWrite()&&!devices.get(fault.equipment_id).retired_at?`<button class="link-btn" data-cost-id="${r.id}" data-fid="${fault.id}">${r.paise==null?'Add cost':'Edit cost'}</button>`:''}<br>
    <small>${timestamp(r.occurred_at)}</small> ${correctButton(r)}</p>`).join('');
  const changes = fault.corrections.map(c => {
    const event = c.repair_id ? types[fault.updates.find(r=>r.id===c.repair_id).kind][0] : 'Fault reported';
    return `<li><strong>${event}</strong> · ${timestamp(c.old_time)} → ${timestamp(c.new_time)}
      <br>${esc(c.reason)}<br><small>Changed ${timestamp(c.changed_at)}</small></li>`;
  }).join('');
  return `<article><small>Report #${fault.id} · ${fault.closed?'Closed':'Open'}</small> ${priorityBadge(fault.priority)}
    ${!fault.closed&&canWrite()?`<button class="link-btn" data-priority="${fault.id}">Change priority</button>`:''}
    <h3>${esc(fault.description)}</h3>${intakeInfo(fault)}${fault.closed?'':workInfo(fault)}<p>${timestamp(fault.started_at)} ${correctButton(null)}</p>${updates}
    ${changes?`<h4>Time corrections</h4><ul>${changes}</ul>`:''}
    ${taskExtras(fault)}${fault.closed||pendingReview(fault)?'':`<button class="link-btn" data-action="repair" data-chosen="${fault.id}">Add repair update ${icon('arrow')}</button>`}</article>`;
}
function form(action, chosen){
  let fields,title;
  if(action==='equipment'){
    title='Add equipment';
    fields=[['name','Device name',80],['asset_tag','Unique asset tag',30],['location','Clinic location',80]].map(([n,l,m])=>`<label>${l}<input name="${n}" maxlength="${m}" required></label>`).join('')+
      inputField('Receipt date (leave blank if unknown)','received','date','','max="'+todayISO()+'"')+
      `<p class="form-section">For recall checks <small>(from the device label, optional)</small></p><div class="two">`+
      [['manufacturer','Manufacturer','e.g. Philips'],['model','Model','e.g. MX450']].map(([n,l,p])=>`<label>${l}<input name="${n}" maxlength="80" placeholder="${p}" ${n==='manufacturer'?'list="makers"':''}></label>`).join('')+
      `</div><label>Serial number<input name="serial_number" maxlength="80" placeholder="Optional"></label><datalist id="makers">${MAKERS.map(m=>`<option value="${m}">`).join('')}</datalist>`;
  }else{
    const repair=action==='repair', items=repair?data.faults.filter(f=>!f.closed&&!pendingReview(f)):data.equipment;
    title=repair?'Update repair':'Report a problem';
    if(!items.length){
      modal(title,`<div class="details"><p>${repair?'There are no open faults to update.':'Add your first device before recording a fault.'}</p>${repair?'':button('equipment','Add equipment','plus')}</div>`);return;
    }
    const opts=items.map(item=>{
      const d=repair?devices.get(item.equipment_id):item;
      return `<option value="${item.id}" ${item.id===chosen?'selected':''}>${esc(d.name)} · ${esc(d.asset_tag)}${repair?' · '+item.priority+' #'+item.id+' '+esc(item.description):''}</option>`;
    }).join('');
    const now=localMinute();
    fields=`<label>${repair?'Open fault report':'Equipment'}<select name="${repair?'fault_id':'equipment_id'}">${opts}</select></label>`+
      (repair?'<input type="hidden" name="kind" value="progress"><small>Record progress here. To finish, open Tasks and sign off or review the repair.</small>':'')+
      `<label>${repair?'Update time':'Out of service since'} (clinic local time)<input type="datetime-local" name="timestamp" value="${now}" required></label>`+
      (repair?costInput():priorityField()+ownerField()+causeField())+noteField(repair?'What was done?':'What is wrong with it?')+(repair?'':voicePanel()+safetyInput())+
      fileField('photo','Equipment photo (optional)')+'<small>Exclude people and patient information. Offline drafts are stored on this device.</small>';
  }
  modal(title,`<form class="form" data-form="${action}">${fields}<p class="error" role="alert"></p><div class="form-actions"><button type="button" data-action="cancel" class="secondary">Cancel</button><button class="primary" type="submit">${{equipment:'Save device',fault:'Report problem',repair:'Save update'}[action]}</button>${action==='equipment'?'':'<button class="secondary" type="submit" value="draft">Save offline</button>'}</div></form>`);
}
function detail(id){
  const d=devices.get(id), faults=data.faults.filter(f=>f.equipment_id===id);
  const identity=[d.manufacturer,d.model].filter(Boolean).join(' ')+(d.serial_number?` · SN ${d.serial_number}`:'');
  const recallHits=recallData?.devices.find(x=>x.id===id)?.matches.filter(m=>!m.review&&m.level!=='type').length||0;
  modal(d.name,`<div class="details ${d.retired_at?'retired':''}"><p>${esc(d.asset_tag)} · ${esc(d.location)} · ${badge(d.status,statusColor[d.status])} ${d.loan?badge('On loan #'+d.loan,'amber'):''}</p>
    <p class="muted">${identity?esc(identity):'Manufacturer and model not recorded, so recalls can\'t be checked.'} <button class="link-btn" data-r="edit-details" data-device="${id}">${identity?'Edit details':'Add details'}</button></p>
    ${recallHits?`<p><a class="link-btn" href="#recalls">${badge(recallHits+' recall'+(recallHits>1?'s':'')+' to review','coral')}</a></p>`:''}
    ${d.quarantine?holdAlert():''}${assetPassport(d)}${registerActions(d)}${d.retired_at?"":receiptRow(d)}${healthPanel(d)}${historyBlock(d)}${reliabilityBlock(d)}
    <div class="tile-actions"><button class="secondary" data-label="${id}">QR label</button>${pdfButton(d.id)}${button('fault','Report a problem','alert').replace('data-action=',`data-chosen="${id}" data-action=`)}</div>${assetExtras(d)}${coverageDetails(d)}${serviceDetails(d)}<h3>Fault history</h3>${faults.length?faults.map(faultHistory).join(''):'<p>No faults recorded.</p>'}</div>`);
  $('#dialog').dataset.asset=id;
  $('#dialog').classList.add('drawer');
}
let toastTimer;
document.addEventListener('submit',async e=>{
  const f=e.target.closest('[data-form]');if(!f)return;e.preventDefault();
  const action=f.dataset.form, fields=new FormData(f);
  let payload=Object.fromEntries(fields);
  if(action==='schedule'){
    const week=weekdayNames.map((_, day) => fields.has('day-'+day)
      ? [fields.get('start-'+day), fields.get('end-'+day)] : null);
    payload={week,previous:JSON.parse(f.dataset.previous),versions:JSON.parse(f.dataset.versions),effective_on:fields.get('effective_on')};
  }
  if('owner' in payload)payload.owner=payload.owner?Number(payload.owner):null;
  for(const key of ['equipment_id','fault_id','repair_id']) if(key in payload)payload[key]=Number(payload[key]);
  const actions=[...f.querySelectorAll('[type=submit]')]; actions.forEach(b=>b.disabled=true);
  try{
    const route={equipment:'equipment',fault:'faults',repair:'repairs',correction:'corrections',schedule:'schedule'}[action];
    if(action==='fault'||action==='repair'){
      if(action==='fault')payload.safety=fields.has('safety');
      payload.photo=await photoData(payload.photo);
      if(!await sendField(route,payload,e.submitter?.value==='draft')){
        $('#dialog').close();notify(payload.safety?'Offline draft only. Quarantine takes effect after sync.':'Saved on this device. Sync from the Outbox or on reconnect.');return;
      }
    }else await post(route,payload);
    if(action==='equipment') recallData=null;
    $('#dialog').close(); $('#toast').textContent={equipment:'Device added',fault:'Problem reported. Device marked as down.',repair:'Repair update saved',schedule:'Working hours saved',correction:'Time corrected'}[action];
    $('#toast').hidden=false; clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').hidden=true,2600);await refresh();
  }catch(error){f.querySelector('.error').textContent=error.message;}
  finally{actions.forEach(b=>b.disabled=false);}
});
document.addEventListener('click',e=>{
  const b=e.target.closest('button'); if(!b)return;
  if(b.id==='dismiss'||b.dataset.action==='cancel')$('#dialog').close();
  else if(b.dataset.action==='schedule')scheduleForm();
  else if(b.dataset.correct)correctionForm(Number(b.dataset.correct),Number(b.dataset.repair));
  else if(b.dataset.action)form(b.dataset.action,Number(b.dataset.chosen));
  else if(b.dataset.detail)detail(Number(b.dataset.detail));
  else if(b.dataset.page){page+=Number(b.dataset.page);updateResults();}
});
document.addEventListener('change',e=>{
  if(e.target.matches('.shift-row input[type=checkbox]')){
    e.target.closest('.shift-row').querySelectorAll('input[type=time]').forEach(input=>input.disabled=!e.target.checked);
  }
  if(e.target.id==='period'){
    days=Number(e.target.value);
    // Keep the download aligned with the selector while the dashboard reloads.
    if($('#export-csv')) $('#export-csv').href=`${branchPath()}/api/downtime.csv?days=${days}`;
    refresh();
  }
  if(e.target.id==='filter'){filter=e.target.value;page=0;updateResults();}
});
document.addEventListener('input',e=>{
  if(e.target.id==='search'){search=e.target.value;page=0;updateResults();}
  if(e.target.id==='report-start') updateLesson();
});
window.addEventListener('hashchange',()=>{search='';filter='All';page=0;revealed.clear();window.scrollTo(0,0);render();});
startRelay();
// Every 30 seconds: refresh device status so the summary stays current for all staff.
// Pages with their own inputs only update the live status, so nothing being typed is lost.
setInterval(()=>{
  if(!account||['Vendor','Officer'].includes(account.role)||!navigator.onLine)return;
  if(document.hidden&&!preference('alerts-enabled',false))return;
  const busy=document.activeElement?.matches('.campus3 input, .hub3 select')||document.hidden||editGrid||$('#dialog').open||['reports4','fleet','guide','recalls','command','register','builder','atlas','usage','governance','desk'].includes(view())||['search','filter','period','feed-search','trend-day'].includes(document.activeElement?.id);
  refresh(busy);
},30000);
