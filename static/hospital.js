'use strict';

const branchPath=()=>/^\/b\d+\/$/.test(location.pathname)?location.pathname.slice(0,-1):'';
const hospitalLink=id=>id?'/b'+id+'/':'/';
const hospitalAction=(key,title,id='',cls='secondary small')=>`<button type="button" class="${cls}" data-hospital="${key}" data-ref="${id}">${title}</button>`;
const workNumber=id=>'WO-'+String(id).padStart(5,'0');
function hospitalMenu(){
  const h=data.hospital;
  modal('Hospital workspace',`<div class="details"><small>${account.central?'Super Admin':account.role} · ${esc(h.name)}</small>
    ${h.directory?h.directory.map(b=>`<a class="secondary" href="${hospitalLink(b.id)}">${icon('clinic')}${esc(b.name)} ${b.id===h.id?' • Current':''}</a>
      <small>${esc(location.origin+hospitalLink(b.id))}</small>`).join(''):''}
    ${account.central&&!h.id?hospitalAction('branch','Add hospital')+ '<p>Send each team its hospital URL and add its users from that workspace.</p>':''}
    ${hospitalAction('preferences','Personalise Relay')+command('account','My account')}</div>`);
}

function workCard(w,vendor=false){
  const canComment=(vendor||canWrite())&&['Approved','Signed'].includes(w.state);
  const sign=w.state==='Approved'&&(!w.sla||w.sla.steps[1].done)&&(vendor||(!w.vendor&&account.role==='Technician'));
  return `<article class="brief order-card"><div class="work-head"><b>${workNumber(w.id)}</b>${badge(w.state,w.state==='Closed'?'green':w.state==='Draft'?'amber':'blue')}</div>
    <h3>${esc(w.device)} · ${esc(w.asset_tag)}</h3><small>${esc(w.supplier||'Internal team')} · ${esc(w.created)}</small>
    <p>${esc(w.scope)}</p>${deadlinePanel(w,vendor)}
    ${vendor?'':'<small>Fault #'+w.fault_id+'</small> '+command('inspect','View repair',w.fault_id)+'<p>Requested by '+esc(w.requested)+'</p>'}
    ${w.approved_at?`<p>Approved ${vendor?'':'by '+esc(w.approver)} · ${esc(w.approved_at)}</p>`:''}
    ${w.notes.map(n=>`<div class="work-note"><small>${esc(n.name)} · ${esc(n.stamp)}</small><p>${esc(n.note)}</p></div>`).join('')}
    ${w.returns.map(r=>`<details class="work-note"><summary>Returned for correction · ${esc(r.returned_at)}</summary>
       <p>${esc(r.reason)}</p><small>Previous signature · ${esc(r.signer)} · ${esc(r.signed_at)}</small><p>${esc(r.completion)}</p></details>`).join('')}
    ${w.rating?badge('Quality · '+w.rating+'/10','blue'):''}
    ${w.signed_at?`<p>Signed by ${esc(w.signer)} · ${esc(w.signed_at)}</p><p>${esc(w.completion)}</p>`:''}
    ${w.closed_at?`<p>${esc(w.state)} ${vendor?'':'by '+esc(w.reviewer)} · ${esc(w.closed_at)}</p>`:''}
    <div class="tile-actions">
    ${isAdmin()&&w.state==='Draft'?hospitalAction('approve','Approve & release',w.id,'primary small'):''}
    ${canComment?hospitalAction('note','Add update',w.id):''}
    ${sign?hospitalAction('sign','Sign completion',w.id):''}
    ${isAdmin()&&w.state==='Signed'?hospitalAction('close','Review & close',w.id)+hospitalAction('return','Return for correction',w.id):''}
    ${isAdmin()&&['Draft','Approved'].includes(w.state)?hospitalAction('cancel','Cancel order',w.id):''}
    ${vendor?'':hospitalAction('print-order','Print',w.id)}</div></article>`;
}
async function vendorPortal(){
  const {orders}=await readAPI('vendor');
  $('#gate').innerHTML=`<section class="vendor-area"><div class="work-head"><div><small>Relay · ${esc(authOptions.hospital)}</small>
    <h1>Supplier workspace</h1><p>${esc(account.name)} · Orders shared with you</p></div>
    <div class="tile-actions">${hospitalAction('vendor-refresh','Refresh')+hospitalAction('vendor-logout','Sign out')}</div></div>
    <div class="brief-grid">${orders.map(w=>workCard(w,true)).join('')||emptyState('No released orders.')}</div>
    <div id="vendor-form"></div></section>`;
}
function ordersPage(){
  const orders=data.hospital.orders;
  return panel(orders.filter(w=>!w.closed_at).length+' open orders',
    (canWrite()?hospitalAction('new-work','New work order'):'')+(isAdmin()?command('account','Manage access'):''),
    `<p>Use Manage users to create a Vendor account. Vendors can see only the equipment name, tag and order information you release to them. Closing an order leaves repair approval separate.</p>
    <div class="brief-grid">${orders.map(w=>workCard(w)).join('')||emptyState('Create an order from an open repair.')}</div>`);
}
function workForm(id){
  if(!openJobs().length)return modal('Work orders',emptyState('An open repair is required.'));
  workflow('New work order',jobOptions(id)+`<label>Assigned to<select name="vendor"><option value="">Internal technicians</option>
    ${options(data.hospital.vendors,v=>v.name+' · #'+v.id)}</select></label>
    <label>Work scope<textarea name="scope" required maxlength="800"></textarea></label>
    <small>Approved external orders share this text with the selected vendor. Omit patient information.</small>`,
    'Save draft','work',v=>({...v,action:'create',fault_id:+v.fault_id,vendor:+v.vendor||null}),()=>location.hash='#orders');
}
function workDecision(action,id){
  const title={acknowledge:'Acknowledge',attend:'Record attendance',approve:'Approve & release',sign:'Sign completion',close:'Review & close',return:'Return for correction',cancel:'Cancel order',note:'Add update'}[action];
  const fields=action==='approve'?contractPicker(id):action==='return'?'<label>Reason shared with the signer<textarea required name="reason" maxlength="500"></textarea></label>':
    action==='close'?inputField('Repair quality out of 10 (optional)','rating','number','','min="1" max="10" step="1"'):
    action==='sign'||action==='note'?`<label>${action==='sign'?'Completion summary':'Shared update'}<textarea name="${action==='sign'?'completion':'note'}" required maxlength="${action==='sign'?800:500}"></textarea></label>`:'';
  const body=`<p>${esc(account.name)} · ${workNumber(id)}</p>${fields}
    <label class="check-row"><input type="checkbox" required>I confirm this action under my account.</label>`;
  if(account.role!=='Vendor')return workflow(title,body,title,'work',v=>({...v,id,action,contract_id:+v.contract_id||null,rating:v.rating?+v.rating:null}));
  $('#vendor-form').innerHTML=`<form class="form panel"><h2>${title}</h2>${body}<p class="error"></p>
    <div class="tile-actions">${hospitalAction('vendor-refresh','Cancel')}<button class="primary">${title}</button></div></form>`;
  const form=$('#vendor-form form');
  form.scrollIntoView({block:'center'});
  form.onsubmit=async e=>{
    e.preventDefault();
    form.querySelector('.primary').disabled=true;
    try{await post('work',{...Object.fromEntries(new FormData(form)),id,action});await vendorPortal();}
    catch(err){form.querySelector('.error').textContent=err.message;form.querySelector('.primary').disabled=false;}
  };
}

function financePage(){
  const {year,items}=data.hospital.budget;
  const total=k=>items.reduce((sum,r)=>sum+r[k],0);
  return panel('April '+year+' – March '+(year+1),isAdmin()?hospitalAction('budget','Set budget'):'',
    `<div class="financial-totals">${[['Budget','allocated'],['Spent','spent'],['Projected','projected']].map(([label,k])=>
      `<div class="brief"><small>${label}</small><h3>${rupees(total(k))}</h3></div>`).join('')}</div>
    <p>Repair charges by current department, with location as a fallback. Forecasts use average daily spending so far this financial year.</p>`+
    table(['Department','Budget','Spent','Remaining','Projected','Status',''],items.map((b,i)=>
      `<tr><td>${esc(b.department)}</td><td>${rupees(b.allocated)}</td><td>${rupees(b.spent)}</td>
      <td>${rupees(b.allocated-b.spent)}</td><td>${rupees(b.projected)}</td><td>${!b.allocated?badge('Unset','grey'):
        b.spent>b.allocated?badge('Over budget','coral'):b.projected>b.allocated?badge('At risk','amber'):badge('On track','green')}</td>
      <td>${isAdmin()?hospitalAction('budget','Edit',i):''}</td></tr>`),'Set a department budget to begin.'));
}
function budgetForm(index){
  const {items,year}=data.hospital.budget, b=items[index];
  workflow('Annual repair budget',inputField('Department','department','text',b?.department||'','list="departments" maxlength="80" required')+
    `<datalist id="departments">${items.map(r=>`<option value="${esc(r.department)}"></option>`).join('')}</datalist>`+
    inputField('Annual allocation (₹)','amount','number',b?b.allocated/100:'','min="0" step="0.01" required'),
    'Save budget','budget',v=>({...v,year}));
}
function importForm(kind){
  const parts=kind==='parts';
  modal('Bulk import · '+(parts?'Spare parts':'Equipment'),`<form class="form" id="bulk-upload">
    <p>First worksheet or UTF-8 CSV · 500 rows maximum · 4 MiB. Use values only. Headers in order</p>
    <code>${parts?'sku,name,quantity,minimum':'asset_tag,name,location'}</code>
    <input type="file" accept=".xlsx,.csv" required name="book"><div id="preview-rows"></div>
    <p class="error" role="alert"></p><button class="primary" type="submit">Preview</button></form>`);
  const form=$('#bulk-upload'), submit=form.querySelector('[type=submit]');
  let ready=false,file;
  form.elements.book.onchange=()=>{ready=false;submit.textContent='Preview';$('#preview-rows').innerHTML='';};
  form.onsubmit=async e=>{
    e.preventDefault();
    submit.disabled=true;form.elements.book.disabled=true;
    const error=form.querySelector('.error');error.textContent='';
    try{
      if(!ready)file=await encodeFile(form.elements.book.files[0]);
      const result=await post('import',{kind,file,commit:ready});
      if(ready){
        recallData=null;$('#dialog').close();await refresh();notify(result.count+' records imported');return;
      }
      form.querySelector('#preview-rows').innerHTML=`<b>${result.count} rows · ${result.errors} errors</b>`+
        result.rows.map(r=>`<p class="${r.error?'error':''}">${r.line} · ${esc(Object.values(r.values).join(' · '))} ${esc(r.error)}</p>`).join('');
      ready=!result.errors;
      submit.textContent=ready?'Import '+result.count+' records':'Check again';
    }catch(err){error.textContent=err.message;ready=false;submit.textContent='Preview';}
    finally{submit.disabled=false;form.elements.book.disabled=false;}
  };
}

function recommendation(f){
  const s=f.suggestion,t=data.technicians.find(t=>t.id===s?.id);
  if(!t||f.closed||pendingReview(f))return '';
  return `<div class="suggestion"><small>${f.level?'Escalated · Level '+f.level+' · ':''}Suggested technician</small>
    <p><b>${esc(t.name)}</b> · ${t.load} open · ${t.booked} h booked in 7 days</p>
    <small>${esc(s.matched.join(', ')||'Based on workload')}</small>
    ${canWrite()&&t.id!==f.owner?hospitalAction('suggest','Review assignment',f.id,'link-btn'):''}</div>`;
}
function healthMeter(d){
  const score=d.health.score;
  return `<span class="score-ring" style="--score:${score}%" aria-label="Health ${score} out of 100"><b>${score}</b></span>`;
}
function outlook(d){
  const h=d.health;
  if(d.open)return 'Repair open';
  if(!h.estimate)return 'Needs 3 separate outages';
  return (h.estimate<=todayISO()?'Review due · ':'Estimate · ')+day(h.estimate);
}
function healthPanel(d){
  const h=d.health,b=d.brief;
  return `<section class="brief"><div class="work-head">${healthMeter(d)}<div><strong>Equipment health</strong><p>${outlook(d)}</p></div></div>
    <small>${Object.entries(h.deductions).map(([k,v])=>esc(k)+' −'+v).join(' · ')||'No current deductions'} · Planning indicator only</small>
    <h3>Repair summary</h3><p>${b.reports} reports · ${b.closed} restored · ${b.reports-b.closed} open</p>
    ${b.top.length?`<p>Leading causes · ${b.top.map(([c,n])=>esc(c)+' × '+n).join(', ')}</p>`:''}
    ${b.latest?`<small>Last update · ${timestamp(b.when)}</small><p>${esc(b.latest)}</p>`:''}
    <details><summary>Related service records · ${d.services.length}</summary>${d.services.slice(0,5).map(s=>`<p>${day(s.completed_on)} · ${esc(s.note)}</p>`).join('')}</details>
    ${data.hospital.ai&&canWrite()?hospitalAction('summary','Preview OpenAI summary request',d.id):''}</section>`;
}
function intelligencePage(){
  const list=data.equipment.slice().sort((a,b)=>a.health.score-b.health.score);
  return panel('Maintenance outlook',isAdmin()?hospitalAction('ai-settings','OpenAI · '+(data.hospital.ai?'On':'Off')):'',
    `<p>We estimate the next outage from the median of up to six recent gaps between restoration and the next failure. Select a device for its summary. These estimates support maintenance planning only.</p>
    <details><summary>How health scores work</summary><p>Start at 100. Subtract 10 per outage starting in the last 90 days (up to 35), 35 for current downtime, 15 for overdue service and 15 for overdue calibration. Missing records may inflate scores. A score never clears a device for use.</p></details>`+
    table(['Equipment','Health','Outages · 90d','Next outage estimate','Intervals'],list.map(d=>
      `<tr><td><button class="asset-button" data-detail="${d.id}">${asset(d)}</button></td><td>${healthMeter(d)}</td><td>${d.health.recent}</td><td>${outlook(d)}</td><td>${d.health.gaps}</td></tr>`),'No active devices.'))+
    panel('Team capacity',isAdmin()?hospitalAction('ladder','Escalation rules'):'',
      `<p>Recommendations weigh two hours per open repair plus booked hours over the next seven days. Each matching skill offsets six hours, up to three skills. Review before assigning.</p>`+
      data.technicians.map(t=>`<div class="log-row"><b>${esc(t.name)}</b><span>${esc(t.skills||'No skills recorded')}</span><span>${t.load} open · ${t.booked} h booked</span>
      ${isAdmin()?hospitalAction('skills','Edit skills',t.id):''}</div>`).join(''));
}
async function aiPreview(id){
  const {preview}=await post('summary',{equipment_id:id});
  modal('Review AI request',`<div class="details"><p>Only these totals and standard cause categories will be sent to OpenAI. The API may incur charges.</p>
    <pre>${esc(JSON.stringify(preview,null,2))}</pre><button id="ask-model" class="primary">Send counts & summarise</button><p id="ai-response" role="status"></p></div>`);
  $('#ask-model').onclick=async e=>{
    const output=$('#ai-response');
    e.target.disabled=true;output.textContent='Summarising…';
    try{
      const response=await post('summary',{equipment_id:id,preview,confirm:true});
      output.textContent=response.summary+' · AI generated. Verify against the history.';
    }catch(err){output.textContent=err.message;e.target.disabled=false;}
  };
}
function ladderForm(){
  const admins=data.plan.people.filter(p=>p.role==='Admin');
  workflow('Critical escalation levels',`<p>Level 1 alerts the owner at the deadline, or all admins if unassigned. Additional alerts go to the selected admins in Relay. Delays run from the original deadline and must increase.</p>`+
    [2,3].map(level=>{
      const r=data.hospital.ladder.find(x=>x.level===level);
      return `<label>Level ${level} admin<select name="user${level}" required>${options(admins,a=>a.name+' #'+a.id,r?.recipient)}</select></label>`+
        inputField('Hours after deadline','hours'+level,'number',r?.hours??(level===2?2:8),'required min="1" max="720"');
    }).join(''),'Save rules','ladder',v=>Object.fromEntries(Object.entries(v).map(([k,val])=>[k,+val])));
}

function feedHTML(entries){
  return entries.map(r=>`<div class="feed-row"><span>${icon('history')}</span><div><b>${esc(r.action)}</b><small>${esc(r.name)}</small></div><small>${timestamp(r.stamp.replace(' ','T'))}</small></div>`).join('')||emptyState('No recent changes.');
}
let pollingFeed=false;
setInterval(async()=>{
  const target=$('#hospital-feed');
  if(!data||!account||!target||document.hidden||pollingFeed)return;
  pollingFeed=true;
  try{
    const {feed}=await readAPI('activity');
    if(!target.isConnected)return;
    if(data.hospital.feed[0]?.id!==feed[0]?.id){
      target.innerHTML=feedHTML(feed);
      data.hospital.feed=feed;
    }
    $('#live-state').textContent='Live';
  }catch(e){if(target.isConnected)$('#live-state').textContent='Reconnecting';}
  finally{pollingFeed=false;}
},6000);

function bindBreakdown(){
  const ring=$('.donut');
  if(!ring||!data.equipment.length)return;
  ring.title='Select a segment to see equipment';
  ring.onclick=e=>{
    const rect=ring.getBoundingClientRect();
    const x=e.clientX-rect.left-rect.width/2,y=e.clientY-rect.top-rect.height/2;
    if(Math.hypot(x,y)<rect.width*0.31)return;
    const share=(Math.atan2(x,-y)/(2*Math.PI)+1)%1;
    const index=share*data.equipment.length;
    statusDrill(index<data.counts.available?'Available':index<data.counts.available+data.counts.repair?'In repair':'Out of service');
  };
}
function statusDrill(status){
  const list=data.equipment.filter(d=>d.status===status);
  modal(status,`<div class="details">${list.map(d=>`<button class="asset-button" data-detail="${d.id}">${asset(d)}</button>`).join('')||emptyState('No devices.')}</div>`);
}
function dayDrill(){
  const date=data.daily[$('#trend-day').valueAsNumber].date;
  const list=data.faults.filter(f=>!devices.get(f.equipment_id).retired_at&&f.started_at.slice(0,10)<=date&&
    (!f.closed||f.updates.some(u=>u.kind==='restored'&&u.occurred_at.slice(0,10)>=date)));
  modal(day(date),`<div class="details"><p>Reports active on this date, including outside working hours</p>
    ${list.map(f=>command('inspect',esc('#'+f.id+' · '+devices.get(f.equipment_id).asset_tag+' · '+f.description),f.id)).join('')||emptyState('No reports.')}</div>`);
}

function applyAppearance(){
  const prefs=preference('appearance',{});
  document.body.dataset.accent=prefs.accent||'teal';
  document.body.dataset.type=prefs.type||'normal';
  document.body.dataset.motion=prefs.motion||'system';
}
function personalise(){
  const v=preference('appearance',{});
  const select=(title,key,items)=>`<label>${title}<select name="${key}">${items.map(([value,label])=>`<option value="${value}" ${v[key]===value?'selected':''}>${label}</option>`).join('')}</select></label>`;
  modal('Personalise Relay',`<form id="preferences" class="form">
    ${select('Accent colour','accent',[['teal','Clinical teal'],['blue','Ocean blue'],['plum','Plum']])}
    ${select('Text size','type',[['normal','Standard'],['large','Large'],['larger','Extra large']])}
    ${select('Animation','motion',[['system','Follow system'],['reduce','Reduce motion']])}
    <small>Use the top bar for Light, Dark or System. Choose Customize on Overview to arrange widgets.</small>
    <button class="primary">Save preferences</button></form>`);
  $('#preferences').onsubmit=e=>{
    e.preventDefault();remember('appearance',Object.fromEntries(new FormData(e.target)));applyAppearance();$('#dialog').close();
  };
}
let editGrid=false;
function gridWidget(widget,key){
  widget.dataset.widget=key;
  const size=preference('widths',{})[key]||'full';
  widget.dataset.width=size;
  if(!editGrid)return;
  widget.insertAdjacentHTML('afterbegin',`<div class="grid-tools"><button class="link-btn" draggable="true" data-drag="${key}" title="Drag to move">⠿ ${widgetLabels[key]}</button>
    ${hospitalAction('width',size==='full'?'Half width':'Full width',key,'link-btn')}</div>`);
}
document.addEventListener('dragstart',e=>{
  const handle=e.target.closest('[data-drag]');
  if(handle)e.dataTransfer.setData('application/x-relay-widget',handle.dataset.drag);
});
document.addEventListener('dragover',e=>{
  if(editGrid&&e.target.closest('[data-widget]'))e.preventDefault();
});
document.addEventListener('drop',e=>{
  const target=e.target.closest('[data-widget]');
  if(!editGrid||!target)return;
  e.preventDefault();
  const settings=layout(), list=settings.order;
  const i=list.indexOf(e.dataTransfer.getData('application/x-relay-widget')), j=list.indexOf(target.dataset.widget);
  if(i<0||j<0||i===j)return;
  list.splice(j,0,list.splice(i,1)[0]);remember('widgets-'+account.role,settings);render();
});

document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-hospital]');
  if(!b||!account)return;
  const act=b.dataset.hospital,key=b.dataset.ref,id=Number(key);
  try{
    if(['acknowledge','attend','note','approve','cancel','sign','close','return'].includes(act))return workDecision(act,id);
    switch(act){
      case 'vendor-refresh':await vendorPortal();break;
      case 'vendor-logout':await post('logout',{});location.reload();break;
      case 'print-order':{
        const w=data.hospital.orders.find(w=>w.id===id);
        modal('Service work order',`<div class="print-order"><h3>${esc(data.hospital.name)}</h3>${workCard(w)}</div><button class="primary" id="print-work">Print / Save PDF</button>`);
        $('#print-work').onclick=()=>window.print();break;
      }
      case 'new-work':workForm(id);break;
      case 'receipts':receiptsDialog();break;
      case 'receipt':case 'verify':receiptForm(devices.get(id),act);break;
      case 'hospital':hospitalMenu();break;
      case 'branch':workflow('Add hospital',inputField('Hospital name','name','text','','required maxlength="64"'),
        'Create branch','branch',v=>v,hospitalMenu);break;
      case 'budget':budgetForm(key);break;
      case 'equipment':case 'parts':importForm(act);break;
      case 'skills':workflow('Technician expertise',inputField('Comma-separated skills or device types','skills','text',
        data.technicians.find(t=>t.id===id).skills,'maxlength="300" placeholder="Monitor, Battery, Software"'),
        'Save','skills',v=>({...v,technician:id}));break;
      case 'ladder':ladderForm();break;
      case 'weekday':{
        const [group,weekday]=key.split('-').map(Number);
        const dept=data.departments[group].name;
        const list=data.equipment.filter(d=>d.department===dept&&d.weekdays[weekday]>0);
        modal(dept+' · '+['Mon','Tue','Wed','Thu','Fri','Sat','Sun'][weekday],`<div class="details">
          ${list.map(d=>`<button class="asset-button" data-detail="${d.id}">${asset(d)} · ${hours(d.weekdays[weekday])} h</button>`).join('')||emptyState('No lost hours.')}</div>`);
        break;
      }
      case 'suggest':{
        const f=jobById(id);
        workflow('Review suggestion',`<p>Report #${id} · ${esc(f.description)}</p>`+ownerField(f.suggestion.id),
          'Save assignment','assign',v=>({fault_id:id,previous:f.owner,owner:+v.owner||null}));break;
      }
      case 'summary':await aiPreview(id);break;
      case 'ai-settings':
        workflow('Optional OpenAI summaries',`<p>Local analysis always runs in Relay. Enable optional summaries to let staff preview and send aggregate counts.</p>
          <small>${data.hospital.equipped?'Server key configured':'Set OPENAI_API_KEY on the server, then restart Relay.'}</small>
          <label class="check-row"><input name="enabled" type="checkbox" ${data.hospital.ai?'checked':''} ${data.hospital.equipped?'':'disabled'}>Allow summaries at this hospital</label>`,
          'Save settings','ai-settings',v=>({enabled:!!v.enabled}));break;
      case 'preferences':personalise();break;
      case 'status':statusDrill(key);break;
      case 'day':dayDrill();break;
      case 'grid':editGrid=!editGrid;$('#dialog').close();render();break;
      case 'width':{
        const map=preference('widths',{});
        map[key]=map[key]==='half'?'full':'half';remember('widths',map);render();break;
      }
    }
  }catch(err){notify(err.message);}
});

function receiptRow(d){
  const r=d.receipt;
  const status=r.verified?'Verified':!r.received?'Missing receipt date':r.late?r.late+' days overdue':'Due in '+(7-r.age)+' days';
  return `<article class="brief"><div class="work-head"><b>${esc(d.asset_tag+' · '+d.name)}</b>${badge(status,r.verified?'green':r.late?'coral':'amber')}</div>
    ${r.received?`<p>Received ${day(r.received)} · Recorded by ${esc(r.recorded)}</p>`:''}
    ${r.verified?`<small>Checked by ${esc(r.checked)} · ${esc(r.verified)}${r.late?' · '+r.late+' days late':''}</small>`:
    `<div class="tile-actions">${canWrite()&&(!r.received||isAdmin())?hospitalAction('receipt',r.received?'Correct receipt':'Record receipt',d.id):''}
    ${r.received&&isAdmin()?hospitalAction('verify','Verify inventory',d.id):''}</div>`}</article>`;
}
function receiptsDialog(){
  const list=data.equipment.filter(d=>!d.receipt.verified).sort((a,b)=>(b.receipt.age??-1)-(a.receipt.age??-1));
  modal('Inventory verification',`<div class="details"><p>Review within seven calendar days of receipt. Unknown receipt dates are listed separately from overdue items.</p>
    <b>${list.filter(d=>d.receipt.late).length} overdue · ${list.filter(d=>!d.receipt.received).length} missing dates</b>
    ${list.map(receiptRow).join('')||emptyState('All active equipment verified.')}
    <details><summary>Verified equipment</summary>${data.equipment.filter(d=>d.receipt.verified).map(receiptRow).join('')}</details></div>`);
}
function receiptForm(d,action){
  const verify=action==='verify',previous=d.receipt.received||null;
  workflow(verify?'Confirm inventory':'Equipment receipt',`<p>${esc(d.asset_tag+' · '+d.name+' · '+d.location)}</p>`+
    (verify?`<p>Received ${day(previous)}</p><label class="check-row"><input name="confirmed" type="checkbox" required>I checked the physical asset against this inventory record. This check does not release it for use.</label>`:
      inputField('Received on','received','date',previous||'','required max="'+todayISO()+'"')),
    verify?'Verify':'Save receipt','inventory',v=>({...v,confirmed:!!v.confirmed,action,previous,equipment_id:d.id}),receiptsDialog);
}
