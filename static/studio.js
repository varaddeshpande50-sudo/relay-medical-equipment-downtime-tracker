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
const downloadFile=(id,title)=>`<a class="link-btn" download href="/api/file?id=${id}">${title}</a>`;
const fileField=(name='file',label='Certificate')=>`<label>${label} · max 4 MiB<input name="${name}" type="file" accept="image/png,image/jpeg${name==='photo'?'':',application/pdf'}"></label>`;
const stockLow=p=>p.quantity<=p.minimum;
const calibrationDue=d=>d.calibrations[0]?.alert;

function operationalSummary(){
  const recalls=recallData?.summary?.attention??data.recall_summary?.attention??0;
  const open=data.faults.filter(f=>!f.closed), mine=open.filter(f=>f.owner===account.id).length;
  const rows=[
    [open.filter(f=>f.overdue).length,'critical repair§ overdue','tasks','tool','coral'],
    [recalls,'recall§ may affect your equipment','recalls','shield','coral'],
    account.role==='Technician'?[mine,'open task§ assigned to me','tasks','tool','green']:[isAdmin()?data.faults.filter(f=>f.stage==='Review').length:0,'repair§ waiting for approval','tasks','check','purple'],
    [repeatDevices().length,`device§ with repeat problems (${REPEAT_COUNT} or more reports in ${REPEAT_DAYS} days)`,'insights','history','coral'],
    [data.equipment.filter(calibrationDue).length,'calibration§ due or expired','calibration','calendar','amber'],
    [data.equipment.filter(expiring).length,'warranty or contract date§ due or expired','costs','layers','amber'],
    [data.shop.parts.filter(stockLow).length,'spare part§ low','supplies','box','amber'],
    [data.equipment.filter(d=>d.risk.score>=40).length,'device§ to review (score 40 or more)','insights','layers','purple']].filter(r=>r[0]);
  return `<section class="panel signals"><div class="panel-head"><div><h2>Needs attention</h2><p>${rows.length?'Most urgent first':'Checked against repairs, dates, stock and recalls'}</p></div></div>
    ${rows.map(([n,label,link,glyph,tone])=>`<a href="#${link}"><span class="tile ${tone}">${icon(glyph)}</span><strong>${n}</strong><span>${label.replace('§',n===1?'':'s')}</span>${icon('arrow')}</a>`).join('')||'<p class="empty">Nothing needs attention.</p>'}</section>`;
}
const widgetLabels={focus:'Role overview',metrics:'Fleet measures',signals:'Needs attention',service:'Service calendar',floor:'Equipment floor',board:'Status board',
  charts:'Daily downtime',analytics:'Downtime by equipment',events:'Recent activity'};
const slideTabs={Summary:['focus','metrics','signals','service'],Devices:['floor','board'],Downtime:['charts','analytics'],Activity:['events']};
let slide='Summary';
function layout(){
  const order=Object.keys(widgetLabels);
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
  return `<section class="focus-strip"><div><small>${title} · ${esc(account.name)}</small><h2>${detailText}</h2>
    ${tech?open.slice(0,3).map(f=>`<button class="link-btn" data-detail="${f.equipment_id}">#${f.id} ${esc(devices.get(f.equipment_id).name)} · ${f.priority}</button>`).join(' '):
      isAdmin()&&top?.risk.score?`<span>Highest review score · ${esc(top.name)} (${top.risk.score}/100)</span>`:''}</div>
    <div class="tile-actions">${command('widgets','Customize')}${command('wall','Full screen')}</div></section>`;
}
function setDashboard(){
  const v=$('#view');
  if(!v.children)return;
  v.insertAdjacentHTML('beforeend',focusBlock()+operationalSummary());
  const widgets={};
  for(const [key,selector] of Object.entries({focus:'.focus-strip',signals:'.signals',metrics:'.metrics',charts:'.trend',service:'.upcoming',floor:'.floor-panel',board:'.board',analytics:'.analytics',events:'.table-panel'})){
    widgets[key]=v.querySelector(selector);
    widgets[key]?.remove();
  }
  if(document.body.classList.contains('wall')){v.append(widgets.board);return;}
  const pref=layout();
  const shown=pref.order.filter(key=>widgets[key]&&(key==='focus'||!pref.hide.includes(key)));
  const names=Object.keys(slideTabs).filter(name=>slideTabs[name].some(key=>shown.includes(key)));
  if(!names.includes(slide)) slide=names[0];
  v.insertAdjacentHTML('beforeend',`<div class="slide-tabs" role="tablist" aria-label="Overview sections"><i aria-hidden="true"></i>${names.map(name=>
    `<button type="button" role="tab" id="tab-${name}" aria-controls="slide-${name}" data-slide="${name}">${name}</button>`).join('')}</div>
    <div class="slides">${names.map(name=>`<div class="slide" role="tabpanel" id="slide-${name}" aria-labelledby="tab-${name}"></div>`).join('')}</div>`);
  names.forEach(name=>$('#slide-'+name).append(...shown.filter(key=>slideTabs[name].includes(key)).map(key=>widgets[key])));
}
let slideSizes;
function bindSlides(){
  slideSizes?.disconnect();
  const box=$('.slides');
  if(!box)return;
  const tabs=[...document.querySelectorAll('[data-slide]')], panes=[...box.children], thumb=$('.slide-tabs i');
  const place=()=>{
    // The highlight follows the finger while the panels move.
    const at=Math.min(tabs.length-1,Math.max(0,box.scrollLeft/(box.clientWidth||1))), a=tabs[Math.floor(at)], b=tabs[Math.ceil(at)], part=at%1;
    const mix=key=>a[key]+(b[key]-a[key])*part;
    thumb.style.width=mix('offsetWidth')+'px';
    thumb.style.transform=`translateX(${mix('offsetLeft')}px)`;
    return Math.round(at);
  };
  const fit=()=>{box.style.height=panes[tabs.findIndex(t=>t.dataset.slide===slide)].offsetHeight+'px';};
  const choose=index=>{
    slide=tabs[index].dataset.slide;
    tabs.forEach((t,i)=>{t.setAttribute('aria-selected',String(i===index));t.tabIndex=i===index?0:-1;panes[i].inert=i!==index;});
    fit();
  };
  const go=(index,behavior)=>box.scrollTo({left:index*box.clientWidth,behavior});
  const first=tabs.findIndex(t=>t.dataset.slide===slide);
  choose(first); go(first,'instant'); place();
  let target=null;
  box.onscroll=()=>{
    const index=place();
    if(target===null&&tabs[index].dataset.slide!==slide) choose(index);
  };
  box.onscrollend=()=>{target=null;choose(place());};
  tabs.forEach((tab,index)=>{
    tab.onclick=()=>{
      if(tab.dataset.slide===slide)return;
      target=index; choose(index); go(index,motionPreference.matches?'instant':'smooth');
    };
    tab.onkeydown=event=>{
      const next={ArrowRight:index+1,ArrowLeft:index-1,Home:0,End:tabs.length-1}[event.key];
      if(next===undefined)return;
      event.preventDefault();
      const other=tabs[(next+tabs.length)%tabs.length];
      other.click(); other.focus();
    };
  });
  let width=box.clientWidth;
  slideSizes=new ResizeObserver(()=>{
    fit();
    if(box.clientWidth!==width){width=box.clientWidth;go(tabs.findIndex(t=>t.dataset.slide===slide),'instant');}
    place();   // Labels change size when the language changes.
  });
  [box,...panes,...tabs].forEach(item=>slideSizes.observe(item));
}
function editWidgets(){
  const settings=layout();
  modal('Customize overview',`<div class="details">${settings.order.map((key,i)=>`<div class="widget-edit">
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
    data.departments.map(g=>`<tr><td>${esc(g.name)}</td><td>${g.count}</td>${g.weekdays.map(n=>
      `<td class="heat" style="--intensity:${Math.round(n/max*75)}%">${hours(n)}</td>`).join('')}
      <td>${hours(g.current)} h</td><td>${hours(g.previous)} h</td><td>${g.current>g.previous?'+':''}${hours(g.current-g.previous)} h</td></tr>`),'No departments yet.');
  const sorted=data.equipment.slice().sort((a,b)=>b.risk.score-a.risk.score);
  return `<section class="panel work-panel"><h2>Department downtime</h2>
    <p class="muted">Working hours lost by weekday over ${data.days} days. Stronger colour means more hours. Monthly columns compare the same elapsed time in each month, capped at month end.</p>${heat}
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
    <p>${d.services.length} completed services · ${d.reliability.failures} failure${d.reliability.failures===1?'':'s'} over ${data.days} days</p>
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
  return `<section class="panel work-panel"><div class="work-head"><h2>${parts.filter(stockLow).length} part${parts.filter(stockLow).length===1?'':'s'} at or below minimum</h2>
    ${isAdmin()?command('new-part','Add part'):''}</div><p class="muted">Use parts from an open task to deduct stock and record usage.</p>
    ${table(['Part code','Description','On hand','Minimum','Status',''],parts.map(p=>`<tr><td>${esc(p.sku)}</td><td>${esc(p.name)}</td>
      <td>${p.quantity}</td><td>${p.minimum}</td><td>${stockLow(p)?badge('Reorder','amber'):badge('In stock','green')}</td>
      <td>${isAdmin()?command('receive','Receive stock',p.id):''}</td></tr>`),'No spare parts registered.')}</section>
    <section class="panel work-panel"><h2>Stock history</h2><p>Latest 100 movements</p>
    ${table(['Date','Part','Change','Task','Recorded by'],movements.map(m=>`<tr><td>${timestamp(m.stamp.replace(' ','T'))}</td><td>${esc(m.sku)}</td>
      <td>${m.delta>0?'+':''}${m.delta}</td><td>${m.fault_id?'#'+m.fault_id:'Received'}</td><td>${esc(m.operator)}</td></tr>`),'No movements yet.')}</section>`;
}
function stockForm(kind,id){
  const issue=kind==='issue', add=kind==='new-part';
  const parts=data.shop.parts.filter(p=>p.quantity);
  if(issue&&!parts.length){notify('No stock available. Ask an admin to receive parts.');return;}
  workflow(add?'New spare part':issue?'Use parts · #'+id:'Receive stock',
    (add?'<label>Part code<input name="sku" required maxlength="40"></label><label>Description<input name="name" required maxlength="160"></label><label>Minimum quantity<input type="number" name="minimum" min="0" value="2" required></label>':
    issue?`<label>Part<select name="part_id">${parts.map(p=>`<option value="${p.id}">${esc(p.sku+' · '+p.name)} · ${p.quantity} left</option>`).join('')}</select></label>`:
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
  const none=list.filter(d=>!d.calibrations.length).length;
  return `<section class="panel work-panel"><h2>${plural(list.filter(calibrationDue).length,'calibration')} due${none?` · ${plural(none,'device')} not scheduled`:''}</h2>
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
  return attachments+parts+reviewNotes(f)+(canWrite()&&!f.closed?`<div class="tile-actions">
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
  if(!approveReady(f))return notify('Technician sign-off and admin approval are required.');
  const review=pendingReview(f);
  workflow('Approve repair · #'+f.id,`<p>${esc(devices.get(f.equipment_id).name)} · ${esc(f.description)}</p>
    ${reviewNotes(f)}<label>Restored at<input name="timestamp" type="datetime-local" required value="${localMinute()}"></label>
    <label>Approval note<textarea required name="note" maxlength="500"></textarea></label>${costInput()}
    <label class="check-row"><input type="checkbox" required>I approve this repair. Other open faults will stay open.</label>`,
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
    <div>${priorityBadge(f.priority)} <small>#${f.id}</small></div>
    ${artButton(d)}<button class="tile-name" data-tool="inspect" data-id="${f.id}">${esc(d.name)}</button>
    <small>${esc(d.asset_tag)} · ${esc(d.location)}</small><p>${esc(f.description)}</p>
    <small>${esc(ownerName(f))} ${f.overdue?' · Overdue':''}${f.waiting_for?' · Waiting for '+f.waiting_for.toLowerCase():''}</small>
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
  return tab+head+`<div class="kanban">${lanes.map(stage=>{
    const items=selected.filter(f=>f.stage===stage);
    return `<div class="lane" data-lane="${stage}"><h3>${stage} · ${items.length}</h3>
      ${items.map(taskCard).join('')||'<small>No tasks</small>'}</div>`;
  }).join('')}</div></section>`;
}
function moveTask(f,stage){
  if(!f||f.closed||!canWrite())return;
  if(stage===f.stage)return;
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
  modal('Search Relay',`<div class="form"><input id="global-input" type="search" autocomplete="off" aria-label="Search" placeholder="Device, ward, part or page">
    <div id="global-results" aria-live="polite"></div></div>`);
  const input=$('#global-input');
  const line=(attributes,picture,title,note,side='',tag='button')=>`<${tag} ${tag==='button'?'type="button"':''} class="found" ${attributes}>${picture}<span><b>${esc(title)}</b><small>${esc(note)}</small></span>${side}</${tag}>`;
  const fleet=[...devices.values()].sort((a,b)=>Number(!!b.open)-Number(!!a.open)||a.name.localeCompare(b.name));
  const groups=[
    ['Devices',8,fleet.map(d=>[[d.name,d.location,d.asset_tag,d.profile.department,d.coverage.vendor,d.serial_number,d.manufacturer,d.model].join(' '),
      line(`data-detail="${d.id}"`,artMark(d),d.name,d.asset_tag+' · '+d.location,badge(d.status,statusColor[d.status]))])],
    ['Fault reports',6,data.faults.map(f=>['#'+f.id+' '+f.description+' '+ownerName(f)+' '+devices.get(f.equipment_id).name,
      line(`data-tool="inspect" data-id="${f.id}"`,'',f.description,`#${f.id} · ${devices.get(f.equipment_id).name}`,badge(f.closed?'Closed':'Open',f.closed?'grey':'coral'))])],
    ['Spare parts',6,data.shop.parts.map(p=>[p.sku+' '+p.name,line('href="#supplies"','',p.name,`${p.sku} · ${p.quantity} in stock`,'','a')])],
    ['Pages',12,['overview','tasks','equipment','maintenance','calibration','compliance','supplies','recalls','insights','costs','events','guide'].map(key=>[views[key].join(' '),line(`href="#${key}"`,'',views[key][0],'','','a')])]
  ];
  input.oninput=()=>{
    const words=input.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const shown=groups.filter(([name])=>words.length||name==='Devices'||name==='Pages').map(([name,limit,rows])=>{
      const hits=rows.filter(([text])=>words.every(w=>text.toLowerCase().includes(w)));
      const most=words.length?limit*3:name==='Devices'?5:limit;
      return hits.length?`<section class="${name==='Pages'?'found-pages':''}"><h3>${name}</h3>${hits.slice(0,most).map(r=>r[1]).join('')}</section>`:'';
    }).join('');
    $('#global-results').innerHTML=shown||'<p>Nothing found. Try a device name, asset tag or ward.</p>';
  };
  input.onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();$('#global-results .found')?.click();}};
  input.oninput();input.focus();
}
function wallMode(){
  document.body.classList.toggle('wall');
  if(document.body.classList.contains('wall')){
    if(location.hash!=='#overview')location.hash='#overview';
    document.documentElement.requestFullscreen?.().catch(()=>{});
  }else if(document.fullscreenElement)document.exitFullscreen();
  render();
}
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement&&document.body.classList.contains('wall')){document.body.classList.remove('wall');render();}});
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
    case 'collapse':toggleMenu();break;
    case 'search':searchAll();break;
    case 'more':openDrawer();break;
    case 'account':accountPanel();break;
    case 'wall':wallMode();break;
    case 'density': document.body.classList.toggle('dense');remember('dense',document.body.classList.contains('dense'));editWidgets();break;
    case 'widgets':editWidgets();break;
    case 'widget-reset':remember('widgets-'+account.role,null);render();editWidgets();break;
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
