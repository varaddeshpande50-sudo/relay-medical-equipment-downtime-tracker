'use strict';

const op=(action,label,id='',style='secondary small')=>
  `<button type="button" class="${style}" data-op="${action}" data-key="${id}">${label}</button>`;
const options=(list,label,selected)=>list.map(r=>`<option value="${r.id}" ${r.id===selected?'selected':''}>${esc(label(r))}</option>`).join('');
const chooseDevice=(id,optional=false)=>`<label>Equipment<select name="equipment_id" ${optional?'':'required'}>
  ${optional?'<option value="">No device</option>':''}${options(data.equipment,d=>d.name+' · '+d.asset_tag,id)}</select></label>`;
const openJobs=()=>data.faults.filter(f=>!f.closed&&!pendingReview(f));
const jobOptions=(id,optional=false)=>`<label>Repair<select name="fault_id" ${optional?'':'required'}>
  ${optional?'<option value="">No repair link</option>':''}${options(openJobs(),f=>'#'+f.id+' · '+devices.get(f.equipment_id).asset_tag+' · '+f.description,id)}</select></label>`;
const jobById=id=>data.faults.find(f=>f.id===id);
const partById=id=>data.shop.parts.find(p=>p.id===id);
const inputField=(title,key,type='text',value='',props='required')=>`<label>${title}<input type="${type}" name="${key}" value="${esc(value)}" ${props}></label>`;
const qtyField=(value=1,minimum=1)=>inputField('Quantity','quantity','number',value,`min="${minimum}" max="1000000" required`);
const panel=(title,actions,content)=>`<section class="panel work-panel"><div class="work-head"><h2>${title}</h2>
  <div class="tile-actions">${actions}</div></div>${content}</section>`;
const emptyState=label=>`<p class="empty">${label}</p>`;
const todayISO=()=>data.as_of.slice(0,10);
function addDays(iso,n){
  const at=new Date(iso+'T12:00:00Z');
  at.setUTCDate(at.getUTCDate()+n);
  return at.toISOString().slice(0,10);
}
function monday(iso){return addDays(iso,-((new Date(iso+'T12:00Z').getUTCDay()+6)%7));}
const clockRange=s=>s.start.slice(11)+'–'+(s.end.slice(0,10)===s.start.slice(0,10)?'':day(s.end.slice(0,10))+' ')+s.end.slice(11);
const alertsNow=()=>data.plan.alerts.filter(a=>!a.wake||a.wake<=data.as_of);

function handoverPage(){
  const cards=data.plan.handovers.slice().sort((a,b)=>Number(!!a.acknowledged)-Number(!!b.acknowledged));
  const pending=cards.filter(h=>!h.acknowledged&&h.recipient===account.id).length;
  return panel('Shift log · '+pending+' to acknowledge',canWrite()?op('handover','Hand over repair'):'',
    `<p class="muted">New handovers transfer ownership. Acknowledging a handover confirms receipt.</p>
    <div class="brief-grid">${cards.map(h=>{
      const f=jobById(h.fault_id);
      return `<article class="brief">
        <small>${esc(h.stamp)} · ${esc(h.sent_by)} → ${esc(h.sent_to)}</small>
        <h3>${command('inspect','#'+f.id+' · '+esc(devices.get(f.equipment_id).asset_tag),f.id)} ${priorityBadge(f.priority)}</h3>
        <p>${esc(f.description)}</p><small>Blocker</small><p>${esc(h.blocker||'None')}</p><small>Next action</small><p>${esc(h.next_step)}</p>
        ${h.acknowledged?badge('Received · '+h.acknowledged,'green'):h.recipient===account.id?op('ack','Acknowledge',h.id,'primary small'):badge('Awaiting receipt','amber')}
        ${f.closed?badge('Closed','green'):''}</article>`;
    }).join('')||emptyState('No handovers recorded.')}</div>`)+
    panel('Unfinished work','',openJobs().map(f=>`<div class="log-row">${command('inspect','#'+f.id+' · '+esc(devices.get(f.equipment_id).name),f.id)}
      <span>${esc(ownerName(f))} · ${f.stage}</span>${canWrite()?op('handover','Hand over',f.id):''}</div>`).join('')||emptyState('No work awaiting handover.'));
}
function handoverForm(id){
  const staff=data.technicians.filter(t=>t.id!==account.id);
  if(!openJobs().length||!staff.length)return modal('Shift handover','<p class="empty">An open repair and a different active technician are required.</p>');
  const originals=new Map(openJobs().map(f=>[f.id,f.owner]));
  workflow('Hand over repair',jobOptions(id)+`<label>Next technician<select name="recipient">${options(staff,t=>t.name+' · #'+t.id)}</select></label>
    <label>Blocker (optional)<textarea name="blocker" maxlength="300"></textarea></label>
    <label>Next action<textarea name="next_step" maxlength="500" required></textarea></label>`,
    'Transfer & notify','handover',v=>({...v,previous:originals.get(+v.fault_id),fault_id:+v.fault_id,recipient:+v.recipient}));
}
function mentionForm(id){
  const staff=data.plan.people.filter(t=>t.id!==account.id);
  if(!staff.length)return modal('Mention a colleague','<p class="empty">Add another user to send a mention.</p>');
  workflow('Mention a colleague',`<label>Notify<select name="recipient">${options(staff,t=>t.name+' · '+t.role+' #'+t.id)}</select></label>
    <label>Message<textarea name="message" required maxlength="500"></textarea></label>`,
    'Send in Relay','mention',v=>({...v,recipient:+v.recipient,fault_id:id||null}));
}
function inboxPage(){
  const visible=alertsNow();
  const list=visible.concat(data.plan.alerts.filter(a=>a.wake&&a.wake>data.as_of));
  const reminders=[
    ...dueCases().map(c=>`<a class="secondary small" href="#governance">Review ${c.id} · ${c.attention} attention</a>`),
    ...dueLoans().map(r=>`<a href="#quality" class="secondary small">Loan ${r.id} · ${r.due<todayISO()?'Overdue':'Return due'} ${r.due}</a>`),
    ...data.field.expiring.map(r=>`<a href="#procurement" class="secondary small">${esc(devices.get(r.equipment_id).asset_tag)} · Renewal · ${esc(r.contract_end)}</a>`),
    ...data.field.custody.filter(r=>!r.returned&&r.due<todayISO()).map(r=>`<a href="#desk" class="secondary small">${esc(r.kind)} #${r.id} · Overdue</a>`),
    ...data.hospital.orders.filter(w=>w.sla?.active).map(w=>`<a href="#assurance" class="secondary small"><span>SLA breach</span> · ${workNumber(w.id)} · ${esc(w.asset_tag)}</a>`),
    ...data.faults.filter(f=>f.overdue).map(f=>command('inspect','Critical report #'+f.id+' overdue',f.id)),
    ...data.equipment.filter(d=>calibrationDue(d)||needsService(d)).map(d=>`<button class="secondary small" data-detail="${d.id}">${esc(d.asset_tag)} · ${[calibrationDue(d)?'Calibration':'',needsService(d)?'Service':''].filter(Boolean).join(' & ')}</button>`),
    ...data.shop.parts.filter(stockLow).map(p=>`<a href="#supplies" class="secondary small">${esc(p.sku)} · low stock</a>`)
  ];
  const overdue=data.equipment.filter(d=>!d.receipt.verified&&d.receipt.late).length;
  if(overdue)reminders.push(hospitalAction('receipts',overdue+' overdue inventory checks'));
  return panel(visible.filter(a=>!a.seen).length+' unread',canWrite()?op('mention','Mention someone'):'',
    list.map(a=>`<article class="brief ${!a.seen&&visible.includes(a)?'unread':''}"><small>${esc(a.stamp)}
      ${visible.includes(a)?(a.seen?' · Read':' · New'):' · Snoozed until '+timestamp(a.wake)}</small>
      <p>${esc(a.message)}</p><div class="tile-actions"><a class="link-btn" href="#${a.page}">Open ${esc(views[a.page][0])}</a>
      ${op(a.seen||!visible.includes(a)?'unread':'read',a.seen||!visible.includes(a)?'Mark unread':'Mark read',a.id)}
      ${visible.includes(a)?op('snooze','Snooze 1 hour',a.id):''}</div></article>`).join('')||emptyState('No personal notifications.'))+
    panel('Live reminders','',`<div class="tile-actions">${reminders.join('')||'All caught up.'}</div>`);
}

let weekStart='', staffFilter=0;
function plannerPage(){
  weekStart=weekStart||monday(todayISO());
  const next=addDays(weekStart,7);
  const slots=data.plan.slots.filter(s=>s.start<next+'T00:00'&&s.end>weekStart+'T00:00'&&(!staffFilter||s.technician===staffFilter));
  const days=Array.from({length:7},(_,i)=>addDays(weekStart,i));
  const workload=data.technicians.map(t=>{
    const jobs=slots.filter(s=>s.technician===t.id);
    const hrs=jobs.reduce((sum,s)=>sum+(Date.parse((s.end<next?s.end:next+'T00:00')+'Z')-
      Date.parse((s.start>weekStart?s.start:weekStart+'T00:00')+'Z'))/3600000,0);
    return !staffFilter||staffFilter===t.id?badge(t.name+' · '+Number(hrs.toFixed(1))+' h','blue'):'';
  });
  return panel(shortDate(weekStart)+' – '+day(days[6]),op('week-back','‹')+op('week-today','Today')+op('week-forward','›')+
    (canWrite()?op('book','Book equipment')+op('schedule','Plan work')+hubBtn('suggest4','Suggest times'):''),
    `<div class="date-controls"><label>Week of <input id="week-date" type="date" value="${weekStart}"></label>
      <label>Technician <select id="staff-filter"><option value="0">Everyone</option>${options(data.technicians,t=>t.name,staffFilter)}</select></label></div>
    <div class="tile-actions">${workload.join('')}</div>
    <div class="planner">${days.map((date,i)=>`<section data-day4="${date}" class="day-col ${date===todayISO()?'current-day':''}">
      <b>${['Mon','Tue','Wed','Thu','Fri','Sat','Sun'][i]} · ${date.slice(-2)}</b>
      ${slots.filter(s=>s.start<addDays(date,1)+'T00:00'&&s.end>date+'T00:00').map(s=>`<article ${movable4(s)?`draggable="true" data-slot4="${s.id}"`:''} class="slot ${s.technician?'staff-slot':''}">
        <small>${clockRange(s)}</small><h4>${esc(s.title)}</h4><p>${esc(s.staff||s.booked_by)}</p>
        ${s.equipment_id?`<button class="link-btn" data-detail="${s.equipment_id}">${esc(devices.get(s.equipment_id).asset_tag)}</button>`:''}
        ${s.fault_id?command('inspect','#'+s.fault_id,s.fault_id):''}
        ${movable4(s)?hubBtn('move4','Move',s.id):''}${isAdmin()||[s.creator,s.technician].includes(account.id)&&canWrite()?op('cancel-slot','Cancel',s.id,'link-btn'):''}</article>`).join('')||'<small>Available</small>'}
      ${canWrite()?op('day-book','+ Book',date,'link-btn'):''}</section>`).join('')}</div>
      <small>Clinic local time · overlapping slots for a device or technician are blocked.</small>`);
}
function bookingForm(device,staff=false,date='',fid=null){
  const first=date||((weekStart&&weekStart>todayISO())?weekStart:addDays(todayISO(),1));
  const f=jobById(fid);
  workflow(staff?'Schedule technician':'Book equipment',
    inputField('Purpose','title','text',f?'Repair #'+fid:'','required maxlength="120"')+
    (f?`<b>${esc(devices.get(f.equipment_id).name)}</b>`:chooseDevice(device,staff))+
    (staff?`<label>Technician<select name="technician" required><option value="">Choose technician</option>
      ${options(data.technicians,t=>t.name,f?.owner||staffFilter)}</select></label>`:'')+
    inputField('Starts','start','datetime-local',first+'T09:00')+inputField('Ends','end','datetime-local',first+'T10:00'),
    'Save slot','book',v=>({...v,equipment_id:+v.equipment_id||null,technician:+v.technician||null,fault_id:fid}),
    ()=>{weekStart=monday(lastBookingDate);staffFilter=0;location.hash='#planner';render();});
  lastBookingDate=first;
  $('#workflow').elements.start.onchange=e=>lastBookingDate=e.target.value.slice(0,10)||first;
}
let lastBookingDate;

function purchasingPage(){
  const list=data.plan.purchases;
  return panel('Reorder suggestions',canWrite()?op('buy','Request parts'):'',
    `<p class="muted">Estimated usage during supplier lead time plus minimum stock, less free units and approved deliveries. Based on the previous 90 days.</p>`+
    table(['Part','Free / held','Used in 90 days','Lead time','Forecast','Inbound','Suggested',''],data.shop.parts.map(p=>`<tr>
      <td>${esc(p.sku)}<br>${esc(p.name)}</td><td>${p.free} / ${p.reserved}</td><td>${p.used}</td>
      <td>${p.lead} days ${isAdmin()?op('lead','Edit',p.id,'link-btn'):''}</td><td>${p.forecast}</td>
      <td>${p.incoming}</td><td>${badge(String(p.reorder),p.reorder?'amber':'green')}</td>
      <td>${canWrite()?op('buy','Request',p.id):''}</td></tr>`),'Register spare parts first.'))+
    panel('Purchase requests','',`<p class="muted">Internal tracking only. Approval does not contact a supplier.</p><div class="brief-grid">${list.map(r=>{
      const active=r.state==='Requested';
      return `<article class="brief"><small>#${r.id} · ${esc(r.requester)} · ${esc(r.stamp)}</small>
        <h3>${r.quantity} × ${esc(r.sku)} ${badge(r.state,active?'amber':'blue')}</h3>
        ${r.fault_id?command('inspect','Repair #'+r.fault_id,r.fault_id):''}
        ${r.quotes.map(q=>`<div class="log-row"><span>${esc(q.supplier)} · ${rupees(q.paise)} · ${q.lead} days</span>
          ${r.selected===q.id?badge('Selected','green'):isAdmin()&&active?op('order','Approve',q.id):''}</div>`).join('')}
        ${r.approver_name?`<p>Decision by ${esc(r.approver_name)}</p>`:''}
        ${r.eta?`<p>Expected ${day(r.eta)} ${r.eta<todayISO()&&!r.received?badge('Late','coral'):''}</p>`:''}
        ${r.received?`<p>Received ${esc(r.received)}</p>`:''}
        <div class="tile-actions">${active&&canWrite()?op('quote','Add quote',r.id):''}
        ${active&&isAdmin()?op('decline','Reject',r.id):''}
        ${isAdmin()&&r.state==='Approved'?op('receive-order','Receive into stock',r.id):''}</div></article>`;
    }).join('')||emptyState('No purchase requests.')}</div>`);
}
function partsForm(partId,fid,reserve){
  if(!data.shop.parts.length)return modal('No parts','<p class="empty">Ask an admin to register a spare part first.</p>');
  const p=partById(partId)||data.shop.parts[0];
  workflow(reserve?'Reserve for repair':'Request parts',`<label>Part<select name="part_id">${options(data.shop.parts,x=>x.sku+' · '+x.name+' · '+x.free+' free',p.id)}</select></label>`+
    (fid?`<p>Report #${fid}</p>`:jobOptions(null,true))+qtyField(reserve?1:p.reorder||1,reserve?0:1)+
    (reserve?'<small>Replaces the quantity held for this report. Enter zero to release it.</small>':''),
    reserve?'Save reservation':'Submit request',reserve?'reserve':'purchase',v=>({quantity:+v.quantity,part_id:+v.part_id,fault_id:fid||+v.fault_id||null}));
  const form=$('#workflow');
  form.elements.part_id.onchange=()=>{
    const pid=+form.elements.part_id.value;
    form.elements.quantity.value=reserve?data.plan.holds.find(h=>h.fault_id===fid&&h.part_id===pid)?.quantity||1:partById(pid).reorder||1;
  };
  form.elements.part_id.onchange();
}
function orderAction(opName,id){
  if(opName==='lead')return workflow('Supplier lead time',inputField('Days','days','number',partById(id).lead,'required min="1" max="365"'),
    'Save','lead',v=>({part_id:id,days:+v.days}));
  if(opName==='quote')return workflow('Quote for request #'+id,inputField('Supplier','supplier')+
    inputField('Total price (₹)','amount','number','','required min="0.01" step="0.01"')+
    inputField('Delivery lead time (days)','lead','number',7,'min="1" max="365" required'),'Add quote','quote',v=>({...v,id}));
  if(opName==='order'){
    const request=data.plan.purchases.find(r=>r.quotes.some(q=>q.id===id));
    const q=request.quotes.find(q=>q.id===id);
    return workflow('Approve purchase',`<p>${esc(q.supplier)} · ${rupees(q.paise)} · ${request.quantity} × ${esc(request.sku)}</p>`+
      inputField('Expected delivery','eta','date',addDays(todayISO(),q.lead)),'Approve internally','order',
      v=>({...v,id:request.id,quote_id:id,decision:'approve'}));
  }
  const receive=opName==='receive-order';
  workflow(receive?'Receive stock':'Reject request',`<p>Confirm ${receive?'receipt of all parts':'rejection'} for request #${id}.</p>`,
    'Confirm',receive?'receive':'order',()=>receive?{id}:{id,decision:'reject'});
}

let floorChoice='', roomChoice='';
const normalized=value=>value.toLowerCase().trim();
const inRoom=name=>data.equipment.filter(d=>normalized(d.location)===normalized(name));
function floorPage(){
  const mapped=data.plan.rooms;
  const names=new Set(mapped.map(r=>normalized(r.name)));
  const unmapped=[...new Set(data.equipment.map(d=>d.location).filter(n=>!names.has(normalized(n))))];
  const floors=[...new Set(mapped.map(r=>r.floor))];
  if(unmapped.length||!floors.length)floors.push('Unmapped');
  if(!floors.includes(floorChoice))floorChoice=floors[0];
  const rooms=floorChoice==='Unmapped'?unmapped.map(name=>({name})):mapped.filter(r=>r.floor===floorChoice);
  if(!rooms.some(r=>r.name===roomChoice))roomChoice=rooms[0]?.name||'';
  const selected=rooms.find(r=>r.name===roomChoice);
  return panel('Equipment locations',(canWrite()?op('scan-move','Scan to move'):'')+(isAdmin()?op('room','Map a room'):''),
    `<p class="muted">Drag devices between mapped rooms or choose Move. Confirm each physical move. Status refreshes every 30 seconds.</p>
    <div class="work-tabs">${floors.map(n=>`<button class="secondary small" data-floor="${esc(n)}" aria-pressed="${floorChoice===n}">${esc(n)}</button>`).join('')}</div>
    <div class="floor-scroll"><div class="floor-map ${floorChoice==='Unmapped'?'auto':''}">${rooms.map(mappedRoom).join('')||'<p>No rooms yet.</p>'}</div></div>`)+
    (selected?panel(esc(roomChoice),isAdmin()?op('map-selection',selected.id?'Reposition':'Place on floor'):'',
      inRoom(roomChoice).map(d=>`<div class="log-row"><button class="asset-button" data-detail="${d.id}">${asset(d)}</button>
        <span>${esc(d.transfers[0]?.custodian||'No custodian recorded')}</span>${badge(d.status,statusColor[d.status])}</div>`).join('')||emptyState('This room is empty.')):'');
}
function roomForm(name=''){
  const r=data.plan.rooms.find(r=>r.name===name)||{};
  workflow('Place room',inputField('Room name (match equipment location)','name','text',name,'required maxlength="80" list="locations"')+
    roomList()+inputField('Floor','floor','text',r.floor||'Ground','required maxlength="60"')+
    inputField('Column (1–6)','x','number',r.x||1,'min="1" max="6" required')+
    inputField('Row (1–6)','y','number',r.y||1,'min="1" max="6" required'),
    'Place room','room',v=>{floorChoice=v.floor;roomChoice=v.name;return {...v,x:+v.x,y:+v.y};});
}
function roomList(){
  return `<datalist id="locations">${[...new Set([...data.equipment.map(d=>d.location),...data.plan.rooms.map(r=>r.name)])].map(n=>`<option value="${esc(n)}"></option>`).join('')}</datalist>`;
}
function transferForm(d){
  if(d.retired_at||!canWrite())return detail(d.id);
  const latest=d.transfers[0], out=latest?.kind==='Checkout';
  workflow(out?'Return equipment':'Check out or transfer',`<b>${esc(d.asset_tag+' · '+d.name)}</b>
    <p>Current room · ${esc(d.location)}</p>`+(out?`<p>Return from ${esc(latest.custodian)} to ${esc(latest.origin)}?</p>`:
    `<label>Action<select name="kind"><option>Checkout</option><option>Transfer</option></select></label>${roomList()}
    ${inputField('Destination room','destination','text','','required list="locations" maxlength="80"')}${inputField('Custodian','custodian','text','','required maxlength="80"')}`),
    out?'Confirm return':'Save movement','transfer',v=>({...v,kind:out?'Return':v.kind,
      previous:latest?.id??null,code:d.label_code,equipment_id:d.id,origin:d.location}),()=>detail(d.id));
}
function causeField(value=''){
  return `<label>Root cause<input list="cause-choices" name="cause" maxlength="80" value="${esc(value==='Unclassified'?'':value)}" placeholder="Unclassified"></label>
    <datalist id="cause-choices">${[...new Set(['Electrical','Mechanical','Software','Battery','Accessory','Environment',...data.plan.causes.map(c=>c.cause)])].map(c=>`<option value="${esc(c)}"></option>`).join('')}</datalist>`;
}
function causeReport(){
  const groups=data.plan.causes, high=Math.max(1,...groups.map(g=>g.minutes));
  return panel('Root causes · '+data.days+' days',op('compare-pair','Compare devices'),
    `<p class="muted">Reports opened in this window and working time lost. Repeats start within 30 days of restoration on the same device for the same classified cause.</p>
    ${groups.map((g,i)=>`<button class="cause-row" data-op="cause-list" data-key="${i}">
      <b>${esc(g.cause)}</b><span class="meter"><i style="width:${100*g.minutes/high}%"></i></span>
      <strong>${hours(g.minutes)} h</strong><span>${g.reports} reports · ${g.repeats} repeats</span></button>`).join('')||emptyState('No faults in this period.')}
    <small>Overlaps within a cause count once per asset. Different causes may share downtime, so their totals cannot be added.</small>`);
}
function causeDetails(index){
  const cause=data.plan.causes[index].cause;
  const list=data.faults.filter(f=>normalized(f.cause)===normalized(cause)&&f.started_at<=data.as_of&&
    (!f.closed||f.updates.some(u=>u.kind==='restored'&&u.occurred_at>=data.beginning)));
  modal(cause,`<div class="details">${list.map(f=>`<article>${command('inspect','#'+f.id+' · '+esc(devices.get(f.equipment_id).asset_tag),f.id)}
    <p>${esc(f.description)}</p><small>${timestamp(f.started_at)} ${f.repeat?' · Repeat':''}</small></article>`).join('')}</div>`);
}

function logItems(d){
  const items=[];
  const put=(at,type,label,fid)=>items.push({at:at.replace(' ','T'),type,label,fid});
  for(const f of data.faults.filter(f=>f.equipment_id===d.id)){
    put(f.started_at,'Fault #'+f.id,f.cause+' · '+f.description,f.id);
    f.updates.forEach(u=>put(u.occurred_at,u.kind==='restored'?'Restored':'Progress',u.note,f.id));
    f.reviews.forEach(r=>{put(r.submitted,'Signed by '+r.signer,r.summary,f.id);
      if(r.reviewed)put(r.reviewed,r.decision+' · '+r.approver,r.reason,f.id);});
    f.parts.forEach(m=>put(m.stamp,'Part used',-m.delta+' × '+m.sku,f.id));
    data.plan.handovers.filter(h=>h.fault_id===f.id).forEach(h=>put(h.stamp,'Handover to '+h.sent_to,h.next_step,f.id));
  }
  regionEvents(d.id).forEach(r=>put(r.stamp,'Lifecycle · '+r.stage,r.author+' · '+r.note));
  d.services.forEach(s=>put(s.completed_on,'Service',s.note));
  d.calibrations.filter(c=>c.completed).forEach(c=>put(c.completed,'Calibration',c.note||'Next due '+c.due));
  d.transfers.forEach(t=>put(t.stamp,t.kind,t.origin+' → '+t.destination+' · '+(t.custodian||(t.kind==='Return'?'Returned':'Location edit'))+' · '+t.operator));
  return items.sort((a,b)=>b.at.localeCompare(a.at));
}
const entryHTML=e=>`<article class="log-event"><small>${e.at.length===10?day(e.at):timestamp(e.at)}</small>
  <b>${esc(e.type)}</b><p>${esc(e.label)}</p>${e.fid?command('inspect','Open #'+e.fid,e.fid):''}</article>`;
function historyBlock(d){
  const list=logItems(d);
  return `<div class="device-tools"><div class="tile-actions">${op('compare-pair','Compare devices',d.id)}
    ${canWrite()&&!d.retired_at?op('book','Book',d.id)+op('transfer',d.transfers[0]?.kind==='Checkout'?'Return':'Move device',d.id):''}</div>
    ${d.transfers[0]?.custodian?`<p>Custodian · ${esc(d.transfers[0].custodian)}</p>`:''}
    <details class="history-log" open><summary>Device timeline · ${list.length}</summary>
    <select id="history-kind" aria-label="Filter timeline"><option value="">All activity</option><option>Fault</option><option>Progress</option><option>Restored</option><option>Service</option><option>Calibration</option><option>Movement</option><option value="Lifecycle">Lifecycle</option><option>Handover</option><option>Part used</option></select>
    <div id="time-items">${list.map(entryHTML).join('')||emptyState('No activity yet.')}</div></details></div>`;
}
function pairDialog(first){
  const list=[...devices.values()];
  if(list.length<2)return modal('Device comparison',emptyState('Add a second device to compare histories.'));
  const left=devices.get(first)||list[0],right=list.find(d=>d.id!==left.id);
  modal('Compare equipment',`<div class="pair-pickers">${[left,right].map((d,i)=>`<label>Device ${i+1}
    <select id="pair-${i}">${options(list,v=>v.name+' · '+v.asset_tag,d.id)}</select></label>`).join('')}</div>
    <div id="paired"></div>`);
  $('#dialog').classList.add('wide-dialog');
  function refreshPair(){
    const pair=[0,1].map(i=>devices.get(+$('#pair-'+i).value));
    if(pair[0]===pair[1]){$('#paired').innerHTML=emptyState('Select two different devices.');return;}
    const rows=pair.map(d=>logItems(d)), dates=[...new Set(rows.flat().map(e=>e.at.slice(0,10)))].sort().reverse();
    $('#paired').innerHTML=`<div class="pair-pickers">${pair.map(d=>`<div class="brief"><strong>${esc(d.asset_tag)} · ${data.days} days</strong>
      <p>${hours(d.minutes)} h lost · ${d.reliability.failures} failures</p><p>${d.reliability.availability??'—'}% availability</p><p>${rupees(d.cost_paise)} in repairs</p></div>`).join('')}</div>
      <h3>All activity by date</h3>${dates.map(date=>`<h4>${day(date)}</h4><div class="pair-pickers">${rows.map(items=>`<div>${items.filter(e=>e.at.startsWith(date)).map(entryHTML).join('')||'—'}</div>`).join('')}</div>`).join('')||emptyState('No events yet.') }`;
  }
  $('#pair-0').onchange=refreshPair;$('#pair-1').onchange=refreshPair;refreshPair();
}
function repairActions(f){
  const editable=canWrite()&&!devices.get(f.equipment_id).retired_at;
  return `<p>Cause · ${esc(f.cause)} ${f.repeat?badge('Repeat','amber'):''} ${editable?op('cause','Edit cause',f.id,'link-btn'):''}</p>
    ${data.plan.holds.filter(h=>h.fault_id===f.id).map(h=>`<p>Reserved · ${h.quantity} × ${esc(h.sku)}</p>`).join('')}
    ${editable&&!f.closed&&!pendingReview(f)?`<div class="tile-actions">${op('handover','Hand over',f.id)+op('plan-job','Schedule',f.id)+op('reserve','Reserve parts',f.id)+op('buy-job','Request parts',f.id)+op('mention','Mention',f.id)}</div>`:''}`;
}
document.addEventListener('change',e=>{
  const el=e.target;
  if(el.id==='week-date'&&el.value){weekStart=monday(el.value);render();}
  if(el.id==='staff-filter'){staffFilter=+el.value;render();}
  if(el.id==='history-kind'){
    const items=logItems(devices.get(+$('#dialog').dataset.asset)).filter(item=>el.value==='Movement'?
      ['Checkout','Transfer','Return'].includes(item.type):item.type.startsWith(el.value));
    $('#time-items').innerHTML=items.map(entryHTML).join('')||emptyState('No matching activity.');
  }
});
document.addEventListener('click',async e=>{
  const b=e.target.closest('button');
  if(!b||!data)return;
  if(b.dataset.floor){floorChoice=b.dataset.floor;roomChoice='';render();}
  if(b.dataset.room){roomChoice=b.dataset.room;render();}
  const id=Number(b.dataset.key), act=b.dataset.op;
  try{
    switch(act){
      case 'handover':handoverForm(id);break;
      case 'mention':mentionForm(id);break;
      case 'ack':await post('ack',{id});await refresh();break;
      case 'read':case 'unread':case 'snooze':await post('alert',{action:act,id});await refresh();break;
      case 'week-back':case 'week-forward':weekStart=addDays(weekStart,act==='week-back'?-7:7);render();break;
      case 'week-today':weekStart=monday(todayISO());render();break;
      case 'schedule':bookingForm(null,true);break;
      case 'plan-job':bookingForm(null,true,'',id);break;
      case 'book':case 'day-book':bookingForm(id,false,act==='day-book'?b.dataset.key:'');break;
      case 'cancel-slot':workflow('Cancel slot','<p>Cancel this booking and free the scheduled time?</p>','Cancel booking','cancel-slot',()=>({id}));break;
      case 'buy':partsForm(id,null,false);break;
      case 'buy-job':partsForm(null,id,false);break;
      case 'reserve':partsForm(null,id,true);break;
      case 'lead':case 'quote':case 'order':case 'decline':case 'receive-order':orderAction(act,id);break;
      case 'scan-move':scanForm(transferForm);break;
      case 'transfer':transferForm(devices.get(id));break;
      case 'room':roomForm();break;
      case 'map-selection':roomForm(roomChoice);break;
      case 'cause':workflow('Classify report #'+id,causeField(jobById(id).cause),'Save cause','cause',v=>({...v,cause:v.cause||'Unclassified',fault_id:id}));break;
      case 'cause-list':causeDetails(id);break;
      case 'compare-pair':pairDialog(id);break;
    }
  }catch(ex){notify(ex.message);}
});
