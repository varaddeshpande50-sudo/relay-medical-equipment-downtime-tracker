'use strict';

const ent=(key,title,id='',cls='secondary small')=>`<button type="button" class="${cls}" data-enterprise="${key}" data-num="${id}">${title}</button>`;
const boxList=(rows,build,empty='No records yet')=>`<div class="brief-grid">${rows.map(r=>`<article class="brief">${build(r)}</article>`).join('')||emptyState(empty)}</div>`;
const listValues=items=>items.map(s=>`<option value="${esc(s)}">${esc(s)}</option>`).join('');
const deviceAnchor=id=>`<button class="link-btn" data-detail="${id}">${esc(devices.get(id)?.asset_tag||id)} · ${esc(devices.get(id)?.name||'')}</button>`;
const actionRow=body=>`<div class="tile-actions">${body}</div>`;

function otpControls(ids){
  if(!data.field.otp)return '';
  return `<div class="job"><p>Confirm with your administrator email.</p>
    <button type="button" class="secondary" data-otp="${ids.join(',')}">Send verification code</button>
    <small id="otp-info" role="status"></small>${inputField('Closure code','otp','text','','inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" required')}</div>`;
}
document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-otp]');if(!b)return;
  const status=$('#otp-info');
  b.disabled=true;
  try{
    const r=await post('closure-code',{fault_ids:b.dataset.otp.split(',').map(Number)});
    status.textContent=(r.sms?'Email and SMS sent':'Email sent')+' · 5 min';
  }catch(err){status.textContent=err.message;}
  finally{b.disabled=false;}
});

function serviceDesk(){
  const f=data.field,live=f.custody.filter(r=>!r.returned);
  return panel('Complaint desk',(canWrite()?ent('ticket','Log complaint','','primary small')+issueButton('choose','Device issue'):'')+(isAdmin()?issueButton('settings','Google Forms setup')+issueButton('responses','Review CSV'):''),
    '<div class="sheet-tools"><input id="ticket-filter" type="search" placeholder="Ticket, unit or equipment" aria-label="Filter complaints"></div>'+
    boxList(f.helpdesk,t=>{
      const job=jobById(t.fault_id);
      return `<small>TK-${t.id} · ${esc(t.channel)} · ${esc(t.stamp)}</small>
      <h3>${deviceAnchor(job.equipment_id)}</h3>${badge(job.stage,job.closed?'green':'amber')} ${priorityBadge(job.priority)}
      <p>${esc(t.caller)} · ${esc(job.description)}</p>${intakeInfo(job)}${ctl('timeline','Track repair',job.id)}${command('inspect','View repair',job.id)}`;
    }))+
    panel('Gate passes & standby units',isAdmin()?ent('gate','Issue gate pass')+ent('standby','Add standby'):'',
      `<p>${live.length} outstanding · ${live.filter(r=>r.due<todayISO()).length} overdue</p>`+
      boxList([...live,...f.custody.filter(r=>r.returned)],r=>`<small>${esc(r.kind)} #${r.id} · ${deviceAnchor(r.equipment_id)}</small>
      <h3>${esc(r.reference)}</h3><p>${esc(r.vendor)} · ${esc(r.stamp)}</p>
      ${badge(r.returned?'Returned · '+r.returned:'Due · '+r.due,r.returned?'green':r.due<todayISO()?'coral':'amber')}
      <p>${esc(r.receipt||'')}</p>${actionRow(ent('printpass','Print pass',r.id)+(!r.returned&&isAdmin()?ent('return','Verify return',r.id):''))}`));
}
document.addEventListener('input',e=>{
  if(e.target.id!=='ticket-filter')return;
  const term=e.target.value.toLowerCase().trim();
  e.target.closest('.work-panel').querySelectorAll('.brief').forEach(card=>{
    card.hidden=!card.textContent.toLowerCase().includes(term);
  });
});
function usagePage(){
  const list=data.field.utilisation;
  return panel('Daily utilisation',canWrite()?ent('usage','Log usage','','primary small'):'',
    `<div class="sheet-tools"><input aria-label="Usage month" id="usage-month" type="month" value="${todayISO().slice(0,7)}"></div><div id="usage-grid">${usageGrid(list,todayISO().slice(0,7))}</div>`);
}
function usageGrid(list,month){
  const records=list.filter(r=>r.day.startsWith(month));
  const sum=k=>records.reduce((s,r)=>s+r[k],0);
  const used=sum('minutes'),capacity=sum('capacity');
  return `<div class="stat-glass">${[['Usage',capacity?Math.round(100*used/capacity)+'%':'—'],['Idle hours',((capacity-used)/60).toFixed(1)],['Cases',sum('cases')]].map(([k,v])=>`<div><span>${k}</span><strong>${v}</strong></div>`).join('')}</div>
    <p>Idle time is scheduled capacity less recorded use. Missing days are excluded.</p>`+
    table(['Day','Equipment','Cases','Used / capacity (min)','Idle (min)','Usage','Notes'],records.map(r=>`<tr><td>${esc(r.day)}</td><td>${deviceAnchor(r.equipment_id)}</td>
      <td>${r.cases}</td><td>${r.minutes} / ${r.capacity}</td><td>${r.capacity-r.minutes}</td><td>${Math.round(100*r.minutes/r.capacity)}%<div class="meter"><i style="width:${100*r.minutes/r.capacity}%"></i></div></td><td>${esc(r.note)}</td></tr>`),'No records yet');
}
document.addEventListener('change',e=>{
  if(e.target.id==='usage-month')$('#usage-grid').innerHTML=usageGrid(data.field.utilisation,e.target.value);
});
function procurementPage(){
  const f=data.field;
  return panel('Equipment supply orders',isAdmin()?ent('supply','New supply order','','primary small'):'',
    boxList(f.supplies,r=>{
      const stock=f.deliveries.filter(x=>x.supply===r.id);
      const step={Draft:'issue',Issued:'ship',Shipped:'receive',Partial:'receive'}[r.stage];
      return `<small>${esc(r.reference)} · ${esc(r.supplier)}</small><h3>${esc(r.name)} · ${rupees(r.cost)}</h3>
      ${badge(r.stage,r.stage==='Received'?'green':'blue')}<p>${stock.length} / ${r.qty} · ${esc(r.due)}</p>
      <div class="meter"><i style="width:${100*stock.length/r.qty}%"></i></div>
      ${stock.map(x=>deviceAnchor(x.equipment_id)).join(' ')}
      ${isAdmin()&&step?actionRow(ent('supply-'+step,{issue:'Issue order',ship:'Mark shipped',receive:'Receive device'}[step],r.id)+
        (['Draft','Issued'].includes(r.stage)?ent('supply-cancel','Cancel order',r.id):'')):''}`;
    }))+
    panel('AMC & CMC renewals','<a href="#costs">Costs & coverage</a>',
      '<p>Coverage ending within 60 days or already expired appears here automatically.</p>'+
      boxList(f.expiring,r=>`${deviceAnchor(r.equipment_id)}<p>${esc(r.vendor)} · ${esc(r.contract_end)}</p>${canWrite()?ent('renew','Request renewal',r.equipment_id):''}`,'No upcoming renewals')+
      boxList(f.renewals,r=>`${deviceAnchor(r.equipment_id)}<p>${esc(r.kind)} · ${esc(r.contract)} · ${rupees(r.cost)}</p>
      <p>${esc(r.previous)} → ${esc(r.until_day)}</p>${r.decision?badge(r.decision,r.decision==='Approve'?'green':'coral'):isAdmin()?ent('renew-review','Review renewal',r.id):badge('Pending','amber')}`));
}

function progressRail(d){
  const records=regionEvents(d.id);
  const stages=['Registered','Ready','Installed','Inspected','Accepted','Disposed'];
  return `<div class="life-steps">${stages.map((s,i)=>{
    const event=records.find(r=>r.stage===s);
    return `<div class="${event||!i?'complete':''}"><i>${event||!i?'✓':i+1}</i><span>${s}</span><small>${esc(event?.stamp.slice(0,10)||'')}</small></div>`;
  }).join('')}</div>`;
}
function fieldActions(key,id){
  const proof=batchCheck('I confirm this action');
  if(key==='ticket'){
    if(!data.equipment.length)return notify('Add equipment first');
    return workflow('Log complaint',chooseDevice()+regionalSelect('Channel','channel',listValues(['Telephone','IVRS','Email','Walk-in']))+
      inputField('Reporting unit or staff reference','caller')+priorityField()+ownerField()+
      inputField('Reported at','timestamp','datetime-local',localMinute())+noteField('Fault details')+'<small>Do not enter patient information.</small>',
      'Create ticket','ticket',v=>({...v,equipment_id:+v.equipment_id,owner:+v.owner||null}));
  }
  if(key==='usage')return workflow('Log usage',chooseDevice()+inputField('Day','day','date',todayISO())+numbered('Capacity in minutes','capacity',480)+
    numbered('Used minutes','minutes',0,0)+numbered('Cases','cases',0,0)+inputField('Notes','note','text','','maxlength="200"'),
    'Save','usage',v=>({...v,equipment_id:+v.equipment_id,capacity:+v.capacity,minutes:+v.minutes,cases:+v.cases}));
  if(['gate','standby'].includes(key)){
    if(!openJobs().length)return notify('An open repair is required.');
    const gate=key==='gate';
    return workflow(gate?'Issue gate pass':'Add standby',jobOptions()+inputField('Vendor','vendor')+
      inputField(gate?'Dispatch reference':'Replacement serial number','reference')+inputField('Expected return','due','date')+proof,
      'Save','custody',v=>({...v,fault_id:+v.fault_id,kind:gate?'Gate pass':'Standby'}));
  }
  if(key==='return')return workflow('Verify return',inputField('Return receipt and condition','receipt')+proof,'Save','custody',v=>({...v,id,action:'return'}));
  if(key==='printpass'){
    const r=data.field.custody.find(x=>x.id===id),d=devices.get(r.equipment_id);
    modal(r.kind,`<div class="print-order"><h2>${esc(data.hospital.name)} · ${esc(r.kind)} #${id}</h2><p>${esc(d.asset_tag)} · ${esc(d.name)} · ${esc(d.serial_number)}</p>
      <p>${esc(r.vendor)} · ${esc(r.reference)}</p><p>${esc(r.stamp)} → ${esc(r.due)}</p><p>${esc(r.returned||'Outstanding')} ${esc(r.receipt||'')}</p>
      <p>Issued by #${r.actor} · Fault #${r.fault_id}</p><hr><p>Hospital signature __________________</p><p>Vendor signature __________________</p></div>${ent('print','Print')}`);return;
  }
  if(key==='print')return window.print();
  if(key==='supply')return workflow('New supply order',inputField('Order number','reference')+inputField('Equipment','name')+inputField('Supplier','supplier')+
    numbered('Quantity','qty',1)+priceField('Order total (₹)','cost')+inputField('Expected delivery','due','date'),'Save draft','supply',v=>({...v,qty:+v.qty,action:'create'}));
  if(key.startsWith('supply-')){
    const action=key.slice(7),r=data.field.supplies.find(s=>s.id===id);
    return workflow('Supply order',`<p>${esc(r.reference)} · ${esc(r.supplier)} · ${rupees(r.cost)}</p>`+
      (action==='receive'?inputField('Asset tag','asset_tag')+inputField('Location','location')+inputField('Serial number','serial_number'):proof),
      {issue:'Issue order',ship:'Mark shipped',receive:'Receive device',cancel:'Cancel order'}[action],'supply',v=>({...v,id,action}));
  }
  if(key==='renew')return workflow('Request renewal',regionalSelect('Coverage','kind',listValues(['AMC','CMC']))+inputField('Contract number','contract')+
    priceField('Renewal amount (₹)','cost')+inputField('New end date','until_day','date'),'Submit','renewal',v=>({...v,equipment_id:id,action:'request'}));
  if(key==='renew-review')return workflow('Review renewal',regionalSelect('Decision','decision',listValues(['Approve','Reject']))+proof,'Confirm','renewal',v=>({...v,id,action:'review'}));
}

// Build a live aggregate using a private, reorderable selection of measures.
const measures=['Devices','Available','Open faults','Hours lost','Repair cost (₹)','Usage %','Idle hours','Cases'];
let reportLayout=null;
function reportPage(){
  reportLayout=preference('report-layout',{by:'Department',items:[0,1,2,3,4,5]});
  return panel('Custom report',ent('save-columns','Save layout')+ent('export-report','Export CSV')+ent('print','Print'),
    `<div class="sheet-tools"><select id="report-group" aria-label="Group report">${['Department','Location','Model','Equipment'].map(s=>`<option value="${s}" ${s===reportLayout.by?'selected':''}>${s}</option>`).join('')}</select>${period()}</div>
    <p>Drag measures into order or use the arrows. Uncheck any columns to hide them. Availability and open faults reflect current status.</p>
    <div id="report-measures"></div><div id="report-output"></div>`);
}
function buildReport(){
  const groups=new Map(),usage=new Map();
  for(const u of data.field.utilisation){
    if(u.day<data.beginning||u.day>todayISO())continue;
    const agg=usage.get(u.equipment_id)||[0,0,0];
    agg[0]+=u.minutes;agg[1]+=u.capacity;agg[2]+=u.cases;usage.set(u.equipment_id,agg);
  }
  for(const d of data.equipment){
    const label=({Department:departmentOf(d),Location:d.location,Model:d.model,Equipment:d.asset_tag})[reportLayout.by]||'—';
    const row=groups.get(label)||Array(8).fill(0);
    const [used,cap,cases]=usage.get(d.id)||[0,0,0];
    [1,+!d.open,d.open,d.minutes,d.cost_paise,used,cap,cases].forEach((n,i)=>row[i]+=n);
    groups.set(label,row);
  }
  const columns=reportLayout.items;
  const header=[reportLayout.by,...columns.map(i=>measures[i])];
  const rows=[...groups].map(([k,r])=>{
    const vals=[...r.slice(0,3),(r[3]/60).toFixed(2),(r[4]/100).toFixed(2),r[6]?(100*r[5]/r[6]).toFixed(1):'—',((r[6]-r[5])/60).toFixed(2),r[7]];
    return [k,...columns.map(i=>vals[i])];
  });
  return {header,rows};
}
function drawReport(){
  const cols=reportLayout.items;
  const order=[...cols,...measures.map((_,i)=>i).filter(i=>!cols.includes(i))];
  $('#report-measures').innerHTML=order.map(i=>`<div draggable="${cols.includes(i)}" data-field-index="${i}"><label><input type="checkbox" data-measure="${i}" ${cols.includes(i)?'checked':''}>${measures[i]}</label>
    ${cols.includes(i)?ent('left','←',i)+ent('right','→',i):''}</div>`).join('');
  const {header,rows}=buildReport();
  const peak=Math.max(1,...rows.map(r=>Number(r[1])||0));
  $('#report-output').innerHTML=`<h3>${esc(header[1])}</h3>`+rows.slice().sort((a,b)=>Number(b[1])-Number(a[1])).slice(0,8).map(r=>
    `<div class="report-bar"><span>${esc(r[0])}</span><div class="meter"><i style="width:${100*(Number(r[1])||0)/peak}%"></i></div><b>${esc(r[1])}</b></div>`).join('')+
    table(header,rows.map(row=>'<tr>'+row.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>'),'No records yet');
  document.querySelectorAll('[data-field-index]').forEach(chip=>{
    chip.ondragstart=e=>e.dataTransfer.setData('text/plain',chip.dataset.fieldIndex);
    chip.ondragover=e=>e.preventDefault();
    chip.ondrop=e=>{e.preventDefault();moveMeasure(+e.dataTransfer.getData('text/plain'),cols.indexOf(+chip.dataset.fieldIndex));};
  });
}
function moveMeasure(id,to){
  const items=reportLayout.items,from=items.indexOf(id);
  if(from<0||to<0||to>=items.length)return;
  items.splice(to,0,...items.splice(from,1));drawReport();
}
document.addEventListener('change',e=>{
  const t=e.target;
  if(t.id==='report-group'){reportLayout.by=t.value;drawReport();}
  if(t.dataset.measure!==undefined){
    const i=+t.dataset.measure,cols=reportLayout.items;
    if(t.checked)cols.push(i);else if(cols.length>1)cols.splice(cols.indexOf(i),1);
    drawReport();
  }
});
function roleFocus(){
  const tech=account.role==='Technician',admin=isAdmin();
  const cards=tech?[['My repairs',data.faults.filter(f=>!f.closed&&f.owner===account.id).length,'tasks'],
    ['Service reminders',data.equipment.filter(needsService).length,'maintenance'],['Field tools','→','field']]:
    admin?[['Awaiting approval',data.faults.filter(f=>pendingReview(f)).length,'tasks'],['Renewals',data.field.expiring.length,'procurement'],
      ['Hospital network','→','governance']]:[['Available',data.counts.available,'equipment'],['Unavailable',data.counts.unavailable,'tasks'],['Hospital map','→','atlas']];
  return `<div class="stat-glass role-links">${cards.map(([label,val,key])=>`<a href="#${key}"><span>${label}</span><strong>${val}</strong></a>`).join('')}</div>`;
}
document.addEventListener('click',async e=>{
  const button=e.target.closest('[data-enterprise]');if(!button)return;
  const key=button.dataset.enterprise,id=+button.dataset.num;
  try{
    if(key==='save-columns'){remember('report-layout',reportLayout);return notify('Changes saved');}
    if(key==='export-report'){const {header,rows}=buildReport();return downloadRows(header,rows,'Relay-'+days+'d');}
    if(['left','right'].includes(key))return moveMeasure(id,reportLayout.items.indexOf(id)+(key==='left'?-1:1));
    if(['invoice','decision','site','officer','officer-exit','book-refresh','month-csv'].includes(key))return await governanceAction(key,id);
    if(['install','permission','field-offline'].includes(key))return await fieldPreference(key);
    fieldActions(key,id);
  }catch(err){notify(err.message);}
});
