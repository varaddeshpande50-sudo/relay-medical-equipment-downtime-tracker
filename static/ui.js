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
  overview:['Overview','Equipment overview','Monitor device availability, repairs, and lost working hours.'],
  equipment:['Equipment','Equipment register','Find a device, check its status, and review its fault history.'],
  maintenance:['Maintenance','Preventive maintenance','Review service dates, log completed work and schedule the next visit.'],
  events:['Event log','Event log','Review fault reports and repair updates across the clinic.'],
  recalls:['Recalls','Recalls & safety alerts','Find out if a recall affects your equipment.'],
  guide:['Project guide','Project guide','Follow a report from the browser to the downtime calculation.']
};
const types = {fault:['Fault reported','coral'], progress:['Repair update','amber'], restored:['Restored','green']};
const statusColor = {'Available':'green','In repair':'amber','Out of service':'coral'};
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
    <a class="secondary" id="export-csv" href="/api/downtime.csv?days=${days}"
       title="Download downtime for all equipment">${icon('download')}Export CSV</a></div>`;
}
function metric(label,value,caption,glyph,color){
  return `<article class="metric"><div class="metric-head"><span class="tile ${color}">${icon(glyph)}</span>${label}</div><div class="metric-value">${value}</div><p class="caption">${caption}</p></article>`;
}
function table(headers, rows, empty){
  return rows.length ? `<div class="table-scroll"><table><thead><tr>${headers.map(h=>`<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>` : `<p class="empty">${empty}</p>`;
}
function eventTable(events){
  return table(['Equipment','Event','Recorded at','Details'],events.map(e=>`<tr><td><button class="asset-button" data-detail="${e.device}">${asset(devices.get(e.device))}</button></td><td>${badge(...types[e.kind])}</td><td class="date">${timestamp(e.stamp)}</td><td class="note">${esc(e.note)}</td></tr>`),'No events match this view.');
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
function overview(){
  const list=data.equipment, total=list.length;
  const available=list.filter(d=>!d.open).length, repairing=list.filter(d=>d.status==='In repair').length;
  const lost=list.reduce((sum,d)=>sum+d.minutes,0);
  const sorted=[...list].filter(d=>d.minutes>0).sort((a,b)=>b.minutes-a.minutes||a.name.localeCompare(b.name)).slice(0,5);
  const percent=total?100*available/total:0, second=total?100*(available+repairing)/total:0;
  const gradient=total?`conic-gradient(#39a282 0 ${percent}%,#e7b256 ${percent}% ${second}%,#dd886e ${second}% 100%)`:'#e5e7ed';
  const alerts=recallData?.summary?.attention??data.recall_summary?.attention;
  return `${alerts?`<a class="callout recall-callout" href="#recalls"><span class="tile coral">${icon('tool')}</span><div><strong>${alerts} recall${alerts>1?'s':''} may affect your equipment</strong><p>Open Recalls to confirm whether your devices are included.</p></div><span class="link-btn">Review ${icon('arrow')}</span></a>`:''}
  ${!data.country?`<div class="callout"><span class="tile purple">${icon('clinic')}</span><div><strong>Turn on recall checks</strong><p>Choose your country so Relay can check your equipment against recalls and safety alerts.</p></div><a class="primary" href="#recalls">Set up</a></div>`:''}
  ${serviceReminder()}
  <div class="metrics">
    ${metric('Total equipment',total,'Registered devices','device','purple')}
    ${metric('Available',available,'Ready for service','check','green')}
    ${metric('Unavailable',total-available,`${data.faults.filter(f=>!f.closed).length} open fault reports`,'tool','amber')}
    ${metric('Working hours lost',hours(lost)+'<span class="unit">h</span>',`Last ${days} calendar days`,'clock','coral')}
  </div>${statusBoard()}<div class="analytics"><article class="panel"><div class="panel-head"><div><h2>Downtime by equipment</h2><p>Devices with the most lost working hours</p></div><span class="hours-label">Hours</span></div>
    ${sorted.length?`<div class="bars">${sorted.map(d=>`<div class="bar-row"><span class="bar-name" title="${esc(d.name+' · '+d.asset_tag)}">${esc(d.name)}</span><div class="track"><div class="fill" style="width:${100*d.minutes/sorted[0].minutes}%"></div></div><span class="bar-value">${hours(d.minutes)} h</span></div>`).join('')}</div>`:'<p class="empty">No working hours lost in this period.</p>'}
    <div class="chart-foot">${icon('clock')}<span>${schedule()}</span><button class="link-btn" data-action="schedule">Edit hours</button></div></article>
    <article class="panel status-panel"><div class="panel-head"><div><h2>Fleet availability</h2><p>Current device status</p></div></div><div class="status-body"><div class="donut-wrap"><div class="donut" style="background:${gradient}"><div class="hole"><b>${total?Math.round(percent)+'%':'—'}</b><small>available</small></div></div></div>
    <div class="legend">${[['Available',available,''],['In repair',repairing,'repair'],['Out of service',total-available-repairing,'down']].map(([s,n,c])=>`<div><i class="dot ${c}"></i>${s}<b>${n}</b></div>`).join('')}</div></div></article></div>
    <article class="panel table-panel"><div class="panel-head"><div><h2>Recent activity</h2><p>Latest fault reports and repair updates</p></div><a href="#events" class="link-btn">View event log ${icon('arrow')}</a></div>${eventTable(data.events.slice(0,5))}</article>`;
}
function listPage(){
  const equipment=view()==='equipment', options=equipment?Object.keys(statusColor):Object.values(types).map(t=>t[0]);
  const choices=['All',...options].map(v=>`<option ${v===filter?'selected':''}>${v}</option>`).join('');
  return `<div class="toolbar"><input id="search" aria-label="Search equipment" placeholder="Search name, asset tag, or location" value="${esc(search)}"><select id="filter" aria-label="${equipment?'Device status':'Event type'}">${choices}</select></div><div id="results"></div>`;
}
function updateResults(){
  const matches=d=>[d.name,d.location,d.asset_tag].some(s=>s.toLowerCase().includes(search.trim().toLowerCase()));
  const equipment=view()==='equipment';
  const all=equipment?data.equipment.filter(d=>matches(d)&&(filter==='All'||d.status===filter)):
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
      <li>Choose <strong>Report a problem</strong>. Enter the time the device went out of service. It now appears in red on the status bar and alert.</li>
      <li>Open the <a href="#events">Event log</a> and choose <strong>Update repair</strong>, or use <strong>Mark fixed</strong> on the alert. A progress update keeps a fault open. A restoration closes that report.</li>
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
  const label = data && location.hash.startsWith('#asset/') ? location.hash.slice(7) : null;
  if (label!==null) history.replaceState(null,'','#equipment');
  const name=view(), [tab,title,subtitle]=views[name];
  $('#title').textContent=title; $('#subtitle').textContent=subtitle; $('#crumb').textContent=tab;
  document.title=`Relay · ${title}`;
  document.querySelectorAll('.rail a[href]').forEach(a=>{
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
    $('#subtitle').textContent=origins[data.initial_records] || origins.unknown;
  }
  $('#today').textContent=new Date(data.as_of).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'});
  $('#region-slot').innerHTML=regionSwitch();
  updateRecallBadge();
  const maintenance = $('nav a[href="#maintenance"]');
  maintenance.querySelector('.nav-count')?.remove();
  const count = data.equipment.filter(needsService).length;
  if (count) maintenance.insertAdjacentHTML('beforeend',`<span class="nav-count" title="Service reminders">${count}</span>`);
  renderLiveStatus();
  $('#actions').innerHTML=name==='overview'?reportControls()+button('fault','Report a problem','alert'):
    name==='equipment'?period()+'<button class="secondary" id="scan-label">Scan QR</button>'+button('equipment','Add equipment','plus'):
    name==='maintenance'?button('equipment','Add equipment','plus'):
    name==='events'?button('repair','Update repair','tool',false)+button('fault','Report a problem','alert'):'';
  if(name==='recalls'){
    showRecalls($('#view'));
    return;
  }
  $('#view').innerHTML=name==='overview'?overview():name==='guide'?guide():name==='maintenance'?servicePage():listPage();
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
    const response=await fetch(`/api/dashboard?days=${days}`);
    if(!response.ok)throw Error('Could not load clinic records.');
    const latest=await response.json();
    if(ticket!==requestNumber)return;
    data=latest; devices=new Map(data.equipment.map(d=>[d.id,d]));
    $('#error').hidden=true;
    if(quiet)renderLiveStatus(); else render();
    if(data.country&&!recallData&&!recallLoading)loadRecalls();
  }catch(e){if(ticket===requestNumber){$('#error').textContent=`${e.message} Refresh to try again.`;$('#error').hidden=false;}}
}
function modal(title,content){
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
    <p>Set one daytime shift per open day. Saving recalculates every reporting period, including past dates.</p>
    ${rows}<p class="error" role="alert"></p><button class="primary" type="submit">Save hours</button></form>`);
  $('#dialog form').dataset.previous = JSON.stringify(data.schedule.week);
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
  const updates = fault.updates.map(r => `<p>${badge(...types[r.kind])} ${esc(r.note)}<br>
    <small>${timestamp(r.occurred_at)}</small> ${correctButton(r)}</p>`).join('');
  const changes = fault.corrections.map(c => {
    const event = c.repair_id ? types[fault.updates.find(r=>r.id===c.repair_id).kind][0] : 'Fault reported';
    return `<li><strong>${event}</strong> · ${timestamp(c.old_time)} → ${timestamp(c.new_time)}
      <br>${esc(c.reason)}<br><small>Changed ${timestamp(c.changed_at)}</small></li>`;
  }).join('');
  return `<article><small>Report #${fault.id} · ${fault.closed?'Closed':'Open'}</small>
    <h3>${esc(fault.description)}</h3><p>${timestamp(fault.started_at)} ${correctButton(null)}</p>${updates}
    ${changes?`<h4>Time corrections</h4><ul>${changes}</ul>`:''}
    ${fault.closed?'':`<button class="link-btn" data-action="repair" data-chosen="${fault.id}">Add repair update ${icon('arrow')}</button>`}</article>`;
}
function form(action, chosen){
  let fields,title;
  if(action==='equipment'){
    title='Add equipment';
    fields=[['name','Device name',80],['asset_tag','Unique asset tag',30],['location','Clinic location',80]].map(([n,l,m])=>`<label>${l}<input name="${n}" maxlength="${m}" required></label>`).join('')+
      `<p class="form-section">For recall checks <small>(from the device label, optional)</small></p><div class="two">`+
      [['manufacturer','Manufacturer','e.g. Philips'],['model','Model','e.g. MX450']].map(([n,l,p])=>`<label>${l}<input name="${n}" maxlength="80" placeholder="${p}" ${n==='manufacturer'?'list="makers"':''}></label>`).join('')+
      `</div><label>Serial number<input name="serial_number" maxlength="80" placeholder="Optional"></label><datalist id="makers">${MAKERS.map(m=>`<option value="${m}">`).join('')}</datalist>`;
  }else{
    const repair=action==='repair', items=repair?data.faults.filter(f=>!f.closed):data.equipment;
    title=repair?'Update repair':'Report a problem';
    if(!items.length){
      modal(title,`<div class="details"><p>${repair?'There are no open faults to update.':'Add your first device before recording a fault.'}</p>${repair?'':button('equipment','Add equipment','plus')}</div>`);return;
    }
    const opts=items.map(item=>{
      const d=repair?devices.get(item.equipment_id):item;
      return `<option value="${item.id}" ${item.id===chosen?'selected':''}>${esc(d.name)} · ${esc(d.asset_tag)}${repair?' · #'+item.id+' '+esc(item.description):''}</option>`;
    }).join('');
    const now=data.as_of;
    fields=`<label>${repair?'Open fault report':'Equipment'}<select name="${repair?'fault_id':'equipment_id'}">${opts}</select></label>`+
      (repair?'<label>Repair outcome<select name="kind"><option value="progress">In progress</option><option value="restored">Restored to service</option></select></label>':'')+
      `<label>${repair?'Update time':'Out of service since'} (clinic local time)<input type="datetime-local" name="timestamp" value="${now}" required></label>`+
      noteField(repair?'What was done?':'What is wrong with it?');
  }
  modal(title,`<form class="form" data-form="${action}">${fields}<p class="error" role="alert"></p><div class="form-actions"><button type="button" data-action="cancel" class="secondary">Cancel</button><button class="primary" type="submit">${{equipment:'Save device',fault:'Report problem',repair:'Save update'}[action]}</button></div></form>`);
}
function detail(id){
  const d=devices.get(id), faults=data.faults.filter(f=>f.equipment_id===id);
  const identity=[d.manufacturer,d.model].filter(Boolean).join(' ')+(d.serial_number?` · SN ${d.serial_number}`:'');
  const recallHits=recallData?.devices.find(x=>x.id===id)?.matches.filter(m=>!m.review&&m.level!=='type').length||0;
  modal(d.name,`<div class="details"><p>${esc(d.asset_tag)} · ${esc(d.location)} · ${badge(d.status,statusColor[d.status])}</p>
    <p class="muted">${identity?esc(identity):'Manufacturer and model not recorded, so recalls can\'t be checked.'} <button class="link-btn" data-r="edit-details" data-device="${id}">${identity?'Edit details':'Add details'}</button></p>
    ${recallHits?`<p><a class="link-btn" href="#recalls">${badge(recallHits+' recall'+(recallHits>1?'s':'')+' to review','coral')}</a></p>`:''}
    <div class="tile-actions"><button class="secondary" data-label="${id}">QR label</button>${button('fault','Report a problem','alert').replace('data-action=',`data-chosen="${id}" data-action=`)}</div>${serviceDetails(d)}<h3>Fault history</h3>${faults.length?faults.map(faultHistory).join(''):'<p>No faults recorded.</p>'}</div>`);
}
let toastTimer;
document.addEventListener('submit',async e=>{
  const f=e.target.closest('[data-form]');if(!f)return;e.preventDefault();
  const action=f.dataset.form, fields=new FormData(f);
  let payload=Object.fromEntries(fields);
  if(action==='schedule'){
    const week=weekdayNames.map((_, day) => fields.has('day-'+day)
      ? [fields.get('start-'+day), fields.get('end-'+day)] : null);
    payload={week,previous:JSON.parse(f.dataset.previous)};
  }
  for(const key of ['equipment_id','fault_id','repair_id']) if(key in payload)payload[key]=Number(payload[key]);
  const submit=f.querySelector('[type=submit]'); submit.disabled=true;
  try{
    const route={equipment:'equipment',fault:'faults',repair:'repairs',correction:'corrections',schedule:'schedule'}[action];
    const response=await fetch(`/api/${route}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
    const result=await response.json();if(!response.ok)throw Error(result.error);
    $('#dialog').close(); $('#toast').textContent={equipment:'Device added',fault:'Problem reported. Device marked as down.',repair:'Repair update saved',schedule:'Working hours saved',correction:'Time corrected'}[action];
    $('#toast').hidden=false; clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').hidden=true,2600);await refresh();
  }catch(error){f.querySelector('.error').textContent=error.message;}
  finally{submit.disabled=false;}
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
    if($('#export-csv')) $('#export-csv').href=`/api/downtime.csv?days=${days}`;
    refresh();
  }
  if(e.target.id==='filter'){filter=e.target.value;page=0;updateResults();}
});
document.addEventListener('input',e=>{
  if(e.target.id==='search'){search=e.target.value;page=0;updateResults();}
  if(e.target.id==='report-start') updateLesson();
});
window.addEventListener('hashchange',()=>{search='';filter='All';page=0;revealed.clear();window.scrollTo(0,0);render();});
refresh();
// Every 30 seconds: refresh device status so the ticker and alerts stay current for all staff.
// Pages with their own inputs only update the live status, so nothing being typed is lost.
setInterval(()=>{
  if(document.hidden)return;
  const busy=$('#dialog').open||['guide','recalls'].includes(view())||['search','filter','period','feed-search'].includes(document.activeElement?.id);
  refresh(busy);
},30000);
