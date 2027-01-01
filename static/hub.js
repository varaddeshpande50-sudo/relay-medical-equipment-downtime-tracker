'use strict';
// Shared UI for the hospital, district and local safety workflows.
const hubBtn=(action,title,id='')=>`<button type="button" class="secondary small" data-hub="${action}" data-hkey="${esc(id)}">${esc(title)}</button>`;
const hubList=(rows,draw,empty='No records yet.')=>`<div class="ledger3">${rows.map((r,i)=>`<article>${draw(r,i)}</article>`).join('')||emptyState(empty)}</div>`;
const hubMetrics=items=>`<div class="metrics3">${items.map(([label,num])=>`<div><span>${esc(label)}</span><b>${esc(num)}</b></div>`).join('')}</div>`;
const holdAlert=()=>'<p class="hold3">Safety quarantine · <a href="#assurance3">Inspect and clear before use</a></p>';
const safetyInput=()=>'<label class="check-row hold3"><input name="safety" type="checkbox">Critical safety flag · quarantine on submission. Keep out of use until cleared.</label>';
const byCode=(kind,id)=>data.hub.certificates.find(c=>c.kind===kind&&c.source===id);
function sealButton(kind,id){
  const cert=byCode(kind,id);
  if(!cert)return isAdmin()?hubBtn('seal'+kind,'Approve certificate',id):'Awaiting certificate';
  return hubBtn('verify',cert.revoked?'Revoked certificate':'View certificate',cert.code);
}
const dayInput=(label,key,iso=todayISO())=>inputField(label,key,'date',iso);
const hubActions={};
const hubAttach=async v=>({...v,file:await encodeFile(v.file),equipment_id:v.equipment_id?+v.equipment_id:undefined});
const hubForm=(title,body,route,build,label='Save')=>workflow(title,body,label,route,build);
document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-hub]');
  if(!b||!data||!account)return;
  try{await hubActions[b.dataset.hub](+b.dataset.hkey,b.dataset.hkey);}
  catch(err){notify(err.message);}
});
let boardFocus='All';
function boardMatch(f){
  return boardFocus==='All'||(boardFocus==='Quarantine'?!f.closed&&devices.get(f.equipment_id).quarantine:
    boardFocus==='Late'?f.overdue:boardFocus==='Unassigned'?!f.owner&&!f.closed:f.priority==='Critical'&&!f.closed);
}
function boardTools(){
  return `<div class="hubtabs3">${['All','Quarantine','Critical','Late','Unassigned'].map(k=>
    `<button class="secondary small" data-hub="focus" data-hkey="${k}" aria-pressed="${k===boardFocus}">${k}</button>`).join('')}</div>`;
}
hubActions.focus=(_,key)=>{boardFocus=key;render();};
function safetyPage(){
  const h=data.hub, open=h.flags.filter(f=>!f.cleared);
  const flags=panel('Safety quarantine',canWrite()?hubBtn('hold','Flag safety risk'):'',
    hubList(h.flags,r=>{
      const f=jobById(r.fault);
      return `<small>Fault #${r.fault} · ${esc(f.started_at)}</small>${deviceAnchor(f.equipment_id)}
        ${badge(r.cleared?'Hold cleared':r.inspected?'Awaiting admin':'Quarantined',r.cleared?'green':'coral')}
        <p>${esc(f.description)}</p>${r.inspection?`<p>Inspection · ${esc(r.inspection)} · ${esc(r.inspected)}</p>`:''}
        ${r.cleared?`<p>Admin · ${esc(r.decision)} · ${esc(r.cleared)}</p>${f.closed?'Restored':'<a href="#tasks">Complete the repair in Tasks</a>'}`:
          r.inspected?(isAdmin()?hubBtn('clear','Review clearance',r.fault):'Admin clearance required'):
          account.role==='Technician'?hubBtn('inspect','Record inspection',r.fault):'Technician inspection required'}`;
    },'No safety flags.'));
  if(!canWrite())return flags+panel('Certificates',hubBtn('scan','Verify code'),'Scan or type the certificate QR code.');
  return `<div class="hub3">${hubMetrics([['Quarantined devices',new Set(open.map(r=>jobById(r.fault).equipment_id)).size],
      ['Inspections due',h.inspections.filter(r=>!r.verified&&r.due<=todayISO()).length],
      ['Renewals due',h.training.filter(t=>t.renewal<=todayISO()).length],
      ['Callbacks due',h.calls.filter(c=>c.callback&&c.callback<=data.as_of&&!c.completed).length]])}
    ${flags}
    ${panel('Quarterly inspections',isAdmin()?hubBtn('schedule','Schedule inspection'):'',
      hubList(h.inspections,r=>`<small>${r.period} · Due ${r.due} · Technician #${r.lead}</small>
       ${deviceAnchor(r.device)} ${badge(r.verified?'Verified':r.due<todayISO()?'Overdue':'Open',r.verified?'green':'amber')}
       ${r.findings?`<p>${esc(r.findings)} · ${downloadFile(r.document,'Evidence')}</p>`:account.id===r.lead?hubBtn('findings','Submit findings',r.id)+hubBtn('gps4','Photo & location',r.id):''}
       ${r.remedy?`<p>Action · ${esc(r.remedy)}</p>`:r.findings?hubBtn('correct','Record corrective action',r.id):''}
       ${r.verified?`<p>Verified · ${esc(r.ruling)}</p>${sealButton('Inspection',r.id)}`:r.remedy&&isAdmin()?hubBtn('accept','Verify action',r.id):''}`))}
    ${panel('Practical training',(isAdmin()?hubBtn('scheduleClass','Schedule training'):'')+hubBtn('course','Log training')+hubBtn('scan','Verify certificate'),
      (h.classes.length?hubList(h.classes,t=>`<small>${esc(t.planned)} · Trainer #${t.lead}</small>
        ${deviceAnchor(t.device)}<p>${esc(t.course)}</p>${t.lead===account.id?hubBtn('attend','Log attendance',t.id):'Scheduled'}`):'')+
      hubList(h.training,t=>`<small>${t.held} · ${esc(t.course)}</small>${deviceAnchor(t.device)}
        <p>Attendance · ${esc(t.attendees)}</p>${badge('Renew '+t.renewal,t.renewal<=todayISO()?'amber':'green')}
        ${downloadFile(t.document,'Evidence')} ${sealButton('Training',t.id)}`))}
    ${panel('Call centre','<a href="#desk">Service desk</a>',hubList(h.calls,c=>`<small>Ticket #${c.id} · ${esc(c.channel)}</small>
       ${deviceAnchor(jobById(c.fault_id).equipment_id)} · ${esc(c.caller)}
       <p>${esc(c.completed?c.outcome:c.callback?'Call back '+c.callback:'No callback scheduled')}</p>
       ${c.completed?esc(c.completed):hubBtn('call','Schedule callback',c.id)+(c.callback?hubBtn('outcome','Log outcome',c.id):'')}`))}
    </div>`;
}
Object.assign(hubActions,{
  hold:()=>hubForm('Quarantine equipment',chooseDevice()+noteField('Critical safety risk')+batchCheck('Create a critical fault and block use immediately'),'faults',
          v=>({...v,safety:true,equipment_id:+v.equipment_id,timestamp:localMinute()}),'Quarantine'),
  inspect:id=>hubForm('Safety inspection',noteField('Checks, corrective work and results')+batchCheck('Inspection complete. Request hospital clearance.'),'safety',v=>({...v,id,action:'inspect'})),
  clear:id=>hubForm('Hospital clearance',noteField('Clearance reference and decision')+batchCheck('Clear the hold. Repair closure remains separate.'),'safety',v=>({...v,id,action:'clear'}),'Clear hold'),
  schedule:()=>hubForm('Quarterly inspection',chooseDevice()+dayInput('Due date','due')+
    regionalSelect('Technician','lead',options(data.technicians,t=>t.name)),'round',v=>({...v,action:'schedule',equipment_id:+v.equipment_id,lead:+v.lead})),
  findings:id=>hubForm('Inspection findings',noteField('Findings and required follow-up')+fileField('file','Evidence'),'round',
    async v=>({...await hubAttach(v),action:'inspect',id})),
  correct:id=>hubForm('Corrective action',noteField('Action taken or reason no action was required'),'round',v=>({...v,action:'correct',id})),
  accept:id=>hubForm('Verify inspection',noteField('Verification notes'),'round',v=>({...v,action:'verify',id})),
  scheduleClass:()=>hubForm('Schedule training',chooseDevice()+inputField('Course','course')+
    inputField('Starts at','planned','datetime-local')+regionalSelect('Trainer','lead',options(data.technicians,t=>t.name)),
    'course',v=>({...v,action:'schedule',equipment_id:+v.equipment_id,lead:+v.lead})),
  attend:id=>{
    const t=data.hub.classes.find(x=>x.id===id);
    hubForm('Log attendance',`<b>${esc(t.course)}</b>`+dayInput('Session date','held')+
      dayInput('Next training','renewal',addDays(todayISO(),365))+'<label>Staff attendance<textarea required name="attendees" maxlength="1000"></textarea></label>'+
      fileField('file','Signed attendance sheet or photo'),'course',async v=>({...await hubAttach(v),session:id,equipment_id:t.device,course:t.course}));
  },
  course:()=>hubForm('Practical training',chooseDevice()+inputField('Course','course')+dayInput('Session date','held')+
    dayInput('Next training','renewal',addDays(todayISO(),365))+'<label>Staff attendance<textarea required name="attendees" maxlength="1000"></textarea></label>'+
    fileField('file','Attendance sheet or photo'),'course',hubAttach),
  scan:()=>scanForm(code=>showCertificate(code).catch(e=>{document.querySelector('#scan-form .error').textContent=e.message;}),true,true),
  verify:(_,code)=>showCertificate(code),
  revoke:(_,code)=>hubForm('Revoke certificate',noteField('Reason'),'seal',v=>({...v,code,action:'revoke'}),'Revoke'),
  call:id=>hubForm('Schedule callback',inputField('Local time','callback','datetime-local'),'callback',v=>({...v,id,action:'schedule'})),
  outcome:id=>hubForm('Callback outcome',noteField('Outcome'),'callback',v=>({...v,id,action:'finish'}))
});
for(const kind of ['Training','Inspection'])hubActions['seal'+kind]=id=>hubForm('Issue certificate',
  batchCheck('I have reviewed the evidence for '+kind+' #'+id),'seal',()=>({kind,id,action:'issue'}),'Approve & issue');
async function showCertificate(input){
  const code=input.trim().replace(/^RELAY3-/i,'').toLowerCase();
  const c=await readAPI('check?code='+encodeURIComponent(code)), r=c.record;
  modal(c.kind+' certificate',`<section class="print-order cert3">
    <h2>${esc(data.hospital.name)} · ${c.kind} #${c.source}</h2>
    ${badge(c.status,c.valid?'green':'coral')} ${esc(c.reason||'')}
    ${r?`<h3>${esc(r.asset_tag+' · '+r.name)}</h3>
     ${c.kind==='Training'?`<p>${esc(r.course)} · ${r.held} · Trainer #${r.trainer}</p><p>${esc(r.attendees)}</p><p>Renew ${r.renewal}</p>`:
      `<p>${r.period} · Technician #${r.lead} · ${esc(r.findings)}</p><p>${esc(r.remedy)}</p><p>Reviewed by #${r.reviewer} · ${esc(r.ruling)}</p>`}
      <small>Evidence SHA-256 · ${r.file_sha256}</small>`:''}
    <p>Issued ${esc(c.issued)} · Admin #${c.approver}</p>
    <img width="155" alt="Verification QR" src="${branchPath()}/api/seal.svg?code=${code}">
    <p>RELAY3-${code}</p><small>Scan in Safety & training at the issuing hospital to verify this record.</small>
    <div>${c.valid?ent('print','Print / PDF'):''} ${isAdmin()&&c.status!=='Revoked'?hubBtn('revoke','Revoke',code):''}</div></section>`);
}

const hubNum=(label,name,value,min,max)=>inputField(label,name,'number',value,`required min="${min}" max="${max}"`);
const hubChoice=(title,name,values)=>regionalSelect(title,name,values.map(v=>`<option>${esc(v)}</option>`).join(''));
const hubDecision=()=>hubChoice('Decision','decision',['Approve','Reject']);
function forecastYears(){
  const h=data.hub;
  return Array.from({length:5},(_,i)=>{
    const year=h.fy+i, plans=h.capital.filter(a=>a.decision!=='Reject'&&(a.year??a.suggested)===year);
    return {year,est:plans.reduce((s,r)=>s+(r.price||0),0),approved:plans.reduce((s,r)=>s+(r.decision==='Approve'?r.cost:0),0)};
  });
}
function treasuryPage(){
  if(!isAdmin())return emptyState('Hospital admin access required.');
  const h=data.hub,years=forecastYears(),max=Math.max(...years.map(y=>y.est),1);
  const vendor=id=>data.hospital.vendors.find(v=>v.id===id)?.name||'Vendor #'+id;
  return `<div class="hub3">${hubMetrics([['Open signals',h.anomalies.filter(a=>!a.review).length],
    ['Missing year or cost',h.capital.filter(r=>!r.price||!(r.year||r.suggested)).length],
    ['Approved over five years',rupees(years.reduce((s,r)=>s+r.approved,0))]])}
    ${panel('Five-year capital plan','<a href="#budget">Operating budget</a>',`<p>April–March · estimates use seven years from purchase and the latest replacement or purchase price. Confirm dates and prices before approval.</p>
    <div class="bars3">${years.map(r=>`<div><b>FY ${r.year}–${String(r.year+1).slice(2)}</b>
      <progress value="${r.est}" max="${max}"></progress><span>${rupees(r.est)} · ${rupees(r.approved)} approved</span></div>`).join('')}</div>
    ${table(['Asset','Proposed year','Cost','Review'],h.capital.map(a=>`<tr><td>${deviceAnchor(a.id)}</td>
      <td>${a.year||a.suggested||'Unknown'}</td><td>${a.price?rupees(a.price):'Unknown'}</td>
      <td>${a.year?badge(a.decision||'Pending',a.decision==='Approve'?'green':'amber'):''}
      ${a.year&&!a.decision?hubBtn('capitalReview','Review',a.id):a.decision==='Approve'?esc(a.rationale):hubBtn('plan','Plan',a.id)}</td></tr>`),'Add equipment first.')}`)}
    ${panel('Purchasing signals','<a href="#governance">Invoices</a>','<p>Check source documents before deciding. A signal alone does not establish misconduct.</p>'+
      hubList(h.anomalies,(a,i)=>`<b>${esc(a.rule)}</b><p>${esc(a.details)}</p>${a.review?badge(a.review.verdict,'blue')+' '+esc(a.review.reason):hubBtn('signal','Review signal',i)}`,'No matching signals.'))}
    ${panel('Quarterly incentives',hubBtn('reward','Calculate rebate'),hubList(h.rewards,r=>{
       const s=r.snapshot;
       return `<b>${esc(vendor(s.vendor))} · ${s.quarter}</b> ${badge(s.eligible?'Eligible':'Below target',s.eligible?'green':'amber')}
        <p>${s.met} of ${s.total} closed orders within ${s.speed}% of allowed time · Target ${s.target}%</p>
        <p>${rupees(s.penalties)} confirmed penalties · ${s.rebate}% rebate · <b>${rupees(s.rebate_paise)}</b></p>
        <small>Orders ${s.orders.join(', ')}</small>
        ${r.decision?esc(r.decision+' · '+r.note):hubBtn('rule','Record decision',r.id)}`;
    },'Calculate a review for a completed calendar quarter.'))}</div>`;
}
Object.assign(hubActions,{
  plan:id=>{
    const h=data.hub,a=h.capital.find(x=>x.id===id);
    hubForm('Plan replacement',hubNum('Financial year starting April','year',Math.min(h.fy+4,Math.max(h.fy,a.year||a.suggested||h.fy)),h.fy,h.fy+4)+
      inputField('Estimated cost (₹)','cost','number',a.price?a.price/100:'','min="0.01" step=".01" required')+noteField('Rationale'),'capital',
      v=>({...v,action:'plan',equipment_id:id,year:+v.year}),'Submit plan');
  },
  capitalReview:id=>{
    const a=data.hub.capital.find(x=>x.id===id);
    hubForm('Review capital plan',`<p>${esc(devices.get(id).asset_tag)} · ${a.year} · ${rupees(a.cost)}</p><p>${esc(a.rationale)}</p>`+hubDecision(),
      'capital',v=>({...v,equipment_id:id,year:a.year,price:a.cost,rationale:a.rationale}),'Record decision');
  },
  signal:i=>{
    const a=data.hub.anomalies[i];
    hubForm('Review purchasing signal',`<p>${esc(a.details)}</p>`+hubChoice('Decision','decision',['Escalate','Explained'])+noteField('Reason and follow-up'),
      'anomaly',v=>({...v,fingerprint:a.id}));
  },
  reward:()=>{
    if(!data.hospital.vendors.length)return notify('Add a vendor first.');
    const t=new Date(todayISO()+'T12:00'),q=Math.floor(t.getMonth()/3);
    hubForm('Calculate vendor incentive',regionalSelect('Vendor','vendor',options(data.hospital.vendors,v=>v.name))+
      inputField('Completed quarter','quarter','text',(t.getFullYear()-(q?0:1))+'-Q'+(q||4))+
      hubNum('Required share of orders (%)','target',98,1,100)+hubNum('Maximum share of resolution time (%)','speed',50,1,100)+
      hubNum('Rebate on confirmed penalties (%)','rebate',20,1,100),'reward',
      v=>({...v,action:'propose',target:+v.target,vendor:+v.vendor,rebate:+v.rebate,speed:+v.speed}),'Calculate');
  },
  rule:id=>hubForm('Review incentive','<p>Record a decision only. No funds will move.</p>'+hubDecision()+noteField('Reason'),'reward',v=>({...v,id}))
});

let liveBook=null,networkInitialized=false;
function networkPage(){
  return isAdmin()?'<div class="hub3" id="network3" aria-live="polite">Reading hospital capacity…</div>':emptyState('Admin access required.');
}
function networkPin(group){
  const sites=liveBook.sites.filter(s=>group.ids.includes(s.id)),n=sites.reduce((s,h)=>s+h.down,0);
  return `<span class="${n?'marker-alert':''}">${n}↓${sites.some(s=>s.gap)?'!':''}</span>`;
}
function networkSite(id){
  const site=liveBook.sites.find(s=>s.id===id);
  if(!site)return '<p>Site unavailable</p>';
  return `<p>${site.down} down · ${site.gap} short · ${site.fleet.filter(d=>d.eligible).length} eligible for transfer</p>
    ${site.demand.filter(d=>d.gap).map(d=>badge(esc(d.department+' · '+d.kind+' · '+d.gap+' short'),'amber')).join(' ')}
    ${site.fleet.filter(d=>d.down).map(d=>`<p>${esc(d.asset_tag+' · '+d.name)} ${hubBtn('alternatives','Find alternatives',id+'-'+d.id)}</p>`).join('')}`;
}
async function loadNetwork(){
  const el=$('#network3');
  try{
    const book=await readAPI('network');
    if(!el?.isConnected)return;
    liveBook=book;
    const central=account.central&&!data.hospital.id;
    el.innerHTML=hubMetrics([['Hospitals reporting',book.sites.length],['Devices down',book.sites.reduce((s,h)=>s+h.down,0)],
      ['Forecast shortage',book.sites.reduce((s,h)=>s+h.gap,0)],['Suggested moves',book.suggestions.length]])+
      `<p>Updated ${esc(book.updated)} · ↓ down · ! shortage · Refresh every 30 seconds ${hubBtn('assistant','Ask Relay')}</p>`+
      (book.missing.length?`<p role="alert">Unavailable · ${esc(book.missing.join(', '))}</p>`:'')+atlasPage()+
      book.sites.filter(s=>s.latitude==null).map(s=>panel(esc(s.name)+' · Unmapped','',networkSite(s.id))).join('')+
      panel('Redistribution suggestions','<a href="#lifecycle">Demand & transfers</a>',
       '<p>Compares local forecasts, free stock, 30-day utilisation and straight-line distance. Confirm suitability and reserve before requesting a move.</p>'+
       hubList(book.suggestions,(s,i)=>`<b>${esc(siteName(s.origin))} → ${esc(siteName(s.destination))}</b>
          <p>${esc(s.asset.name+' · '+s.asset.asset_tag)} · ${esc(s.department)} needs ${s.gap}</p>
          <small>${s.asset.usage===null?'Use unknown':s.asset.usage+'% use'} · ${s.km===null?'Distance unknown':s.km+' km'}</small>
          ${s.origin===data.hospital.id?hubBtn('suggest','Review transfer',i):`<a href="${hospitalLink(s.origin)}#network">Open sending hospital</a>`}`,
          'No eligible transfers. Add a demand forecast or check available stock.'))+
      (account.central?panel('Zonal warehouses',central?hubBtn('stock','Receive stock'):'<a href="/#network">Manage from primary</a>',
        '<p>Suggested reorder covers the last 90 days of issues plus the reserve.</p>'+
        hubList(book.depots,r=>`<small>${esc(r.zone+' · '+r.sku)}</small><b>${esc(r.name)}</b>
          <p>${r.balance} on hand · ${r.issued} issued · ${r.minimum} reserve</p>${badge('Reorder '+r.shortfall,r.shortfall?'amber':'green')}
          ${central&&r.balance?hubBtn('ship','Send stock',r.id):''}`)):'')+
      panel('Stock movements','<a href="#supplies">Hospital store</a>',hubList(book.logs,r=>
         `<small>${esc(r.reference+' · '+r.sent)}</small>${esc(r.zone+' · '+r.name)} × ${r.qty}
         <p>${r.destination===null?'Warehouse receipt':esc(siteName(r.destination))+' · '+(r.received?'Received '+esc(r.received):'In transit')}</p>
         ${r.destination===data.hospital.id&&!r.received?hubBtn('receive','Confirm receipt',r.id):''}`));
    if(!networkInitialized){fitAtlas();networkInitialized=true;}else drawAtlas();
  }catch(e){if(el?.isConnected)el.textContent=e.message;}
}
function siteDistance(a,b){
  if(a.latitude==null||b.latitude==null)return null;
  const rad=Math.PI/180;
  return Math.round(12742*Math.asin(Math.sqrt(Math.min(1,Math.sin((a.latitude-b.latitude)*rad/2)**2+
    Math.cos(a.latitude*rad)*Math.cos(b.latitude*rad)*Math.sin((a.longitude-b.longitude)*rad/2)**2))));
}
Object.assign(hubActions,{
  alternatives:(_,key)=>{
    const [h,id]=key.split('-').map(Number),a=liveBook.sites.find(s=>s.id===h),asset=a.fleet.find(d=>d.id===id);
    const matches=liveBook.sites.map(b=>({name:b.name,km:siteDistance(a,b),stock:b.fleet.filter(d=>d.eligible&&
      (d.name.toLowerCase()===asset.name.toLowerCase()||asset.model&&asset.model===d.model))}))
      .filter(s=>s.stock.length).sort((a,b)=>(a.km??Infinity)-(b.km??Infinity));
    modal('Potential alternatives',`<div class="details"><p>${esc(asset.name)} · Check suitability and availability with each hospital.</p>
      ${hubList(matches,s=>`<b>${esc(s.name)}</b> · ${s.km===null?'Unmapped':s.km+' km'}<p>${esc(s.stock.map(d=>d.asset_tag).join(', '))}</p>`,'No matching eligible units in scope.')}
      <a href="#quality">Request a loan</a></div>`);
  },
  suggest:i=>{
    const r=liveBook.suggestions[i];
    hubForm('Request redistribution',`<p>${esc(r.asset.asset_tag)} → ${esc(siteName(r.destination))}</p>`+
      inputField('Reference','reference')+batchCheck('I checked the receiving need and sending reserve.'),'shipment',
       v=>({...v,action:'request',equipment_id:r.asset.id,destination:r.destination}),'Request for approval');
  },
  stock:()=>hubForm('Receive zonal stock',inputField('Zone','zone')+inputField('SKU','sku')+inputField('Part name','name')+
      qtyField()+hubNum('Minimum reserve','minimum',0,0,1000000)+inputField('Receipt reference','reference'),'depot',
      v=>({...v,action:'stock',quantity:+v.quantity,minimum:+v.minimum})),
  ship:id=>hubForm('Dispatch to hospital',regionalSelect('Destination','destination',options(data.hospital.directory,d=>d.name))+
      qtyField()+inputField('Dispatch reference','reference'),'depot',v=>({...v,action:'dispatch',id,quantity:+v.quantity,destination:+v.destination}),'Dispatch'),
  receive:id=>hubForm('Receive into hospital store',batchCheck('I checked the SKU and quantity.'),'depot',()=>({action:'receive',id}),'Receive')
});

const orbit3={building:'',floor:'',room:'',yaw:-34,tilt:38,zoom:1};
function campusRooms(){
  const rooms=data.plan.rooms.map(r=>{
    const info=data.hub.buildings.find(b=>normalized(b.floor)===normalized(r.floor));
    return {...r,building:info?.building||'Main building',level:info?.level||0};
  });
  const rest=[...new Set(data.equipment.map(d=>d.location))].filter(n=>!rooms.some(r=>normalized(n)===normalized(r.name)));
  return rooms.concat(rest.map((name,i)=>({name,building:'Unmapped',floor:'Preview '+(Math.floor(i/16)+1),x:i%4+1,y:Math.floor(i%16/4)+1,level:Math.floor(i/16)})));
}
function campusPage(){
  const c=orbit3,rooms=campusRooms(),blocks=[...new Set(rooms.map(r=>r.building))];
  if(!blocks.includes(c.building))c.building=blocks[0]||'';
  const here=rooms.filter(r=>r.building===c.building).sort((a,b)=>a.level-b.level||a.floor.localeCompare(b.floor));
  const floors=[...new Set(here.map(r=>r.floor))];
  if(!floors.includes(c.floor))c.floor='';
  const shown=here.filter(r=>!c.floor||r.floor===c.floor);
  if(!shown.some(r=>r.name===c.room))c.room=shown[0]?.name||'';
  const actions=hubBtn('assistant','Ask Relay')+hubBtn('brief','Executive slides')+
    (isAdmin()?op('room','Map a room')+(data.plan.rooms.length?hubBtn('building','Assign floor'):''):'');
  if(!shown.length)return panel('Buildings',actions,'<p>Map a room or add equipment to begin.</p>');
  const units=shown.flatMap(r=>inRoom(r.name));
  const pick=(key,values,current)=>`<select aria-label="${key}" data-campus="${key}">${values.map(n=>
    `<option value="${esc(n)}" ${current===n?'selected':''}>${esc(n||'All floors')}</option>`).join('')}</select>`;
  return `<div class="hub3">${hubMetrics([['Rooms',shown.length],['Equipment',units.length],['Unavailable',units.filter(u=>u.open).length],
      ['Quarantined',units.filter(u=>u.quarantine).length]])}
    ${panel(esc(data.hospital.name),actions,`<div class="campus3">
      <div class="scene3"><div class="cam3">${pick('building',blocks,c.building)}${pick('floor',['',...floors],c.floor)}
       ${hubBtn('reset','Reset view')}</div>
       <div id="geometry3">${geometry(shown)}</div>
       <div class="cam3">${['yaw','tilt','zoom'].map((key,i)=>`<label>${['Rotate','Tilt','Zoom'][i]}
          <input type="range" data-orbit="${key}" min="${[-180,18,.6][i]}" max="${[180,70,2][i]}" step="${[1,1,.05][i]}" value="${c[key]}"></label>`).join('')}</div>
       <small>${c.building==='Unmapped'?'Preview only · map rooms to set actual floors':'Schematic · drag to orbit'} · refreshed ${esc(data.as_of.slice(11))}</small>
      </div><aside><a href="#signals4">Live sensors</a><small id="twin-state4">Blue rings · connected channels<br>Red rings · check reading</small><small>Room directory</small>
      ${pick('room',shown.map(r=>r.name),c.room)}
      ${hubList(inRoom(c.room),d=>`<button class="link-btn" data-detail="${d.id}">${esc(d.asset_tag+' · '+d.name)}</button>
        ${badge(d.quarantine?'Quarantined':d.loan?'On loan':d.status,d.open?'coral':d.loan?'amber':'green')}<div data-twin4="${d.id}">${twin4(d.id)}</div>`,'No devices in this room.')}
      ${isAdmin()?hubBtn('position','Edit room'):''}
      <p><a href="#floor">Open 2D floor plan</a></p>
      <small>Green · available<br>Amber · loan or repair<br>Red · down or quarantined</small></aside>
    </div>`)}</div>`;
}
// Orthographic camera. Sort faces by depth and keep labels upright while orbiting.
function geometry(rooms){
  const c=orbit3, a=c.yaw*Math.PI/180,b=c.tilt*Math.PI/180;
  const floors=[...new Set(rooms.map(r=>r.floor))];
  const project=(x,y,z)=>[(x*Math.cos(a)-y*Math.sin(a)),(x*Math.sin(a)+y*Math.cos(a))*Math.sin(b)-z*Math.cos(b)];
  const polygon=(points,fill,stroke='#c1fff0')=>`<polygon points="${points.map(p=>p.join(',')).join(' ')}" fill="${fill}" stroke="${stroke}" stroke-width="1.4"/>`;
  const bounds=[];
  const draw=rooms.map(r=>({...r,z:floors.indexOf(r.floor)*195,depth:r.x*Math.sin(a)+r.y*Math.cos(a)}))
    .sort((r,s)=>r.z-s.z||r.depth-s.depth).map(r=>{
      const x=r.x*138,y=r.y*112,z=r.z,active=r.name===c.room;
      const p=(dx,dy,dz=0)=>project(x+dx,y+dy,z+dz);
      const corners=[[-65,-52],[65,-52],[65,52],[-65,52]];
      const top=corners.map(v=>p(...v)),low=corners.map(v=>p(...v,-24));
      bounds.push(...top,...low);
      const [sx,sy]=p(0,0);
      const devicesHere=inRoom(r.name);
      const title=`<title>${esc(r.floor+' · '+r.name)} · ${devicesHere.length}</title>`;
      const faces=top.map((pt,i)=>{
        const j=(i+1)%4;
        return pt[1]+top[j][1]>=2*sy?polygon([pt,top[j],low[j],low[i]],i%2?'#10776f':'#0b4d54','#498c8b'):'';
      }).join('');
      const markers=devicesHere.slice(0,8).map((d,i)=>{
        const [u,v]=p((i%4-Math.min(3,devicesHere.length-1)/2)*21,-14+Math.floor(i/4)*24,10);
        const color=d.quarantine?'#c0324e':d.loan||d.status==='In repair'?'#ed9b21':d.open?'#eb5159':'#047762';
        return `<g data-hub="unit" data-hkey="${d.id}"><title>${esc(d.asset_tag+' · '+d.status)}</title>
          ${ring4(d.id,u,v)}<path stroke="#174c50" stroke-width="2" d="M${u} ${v}v12"/><circle cx="${u}" cy="${v}" r="7" fill="${color}" stroke="white" stroke-width="2"/></g>`;
      }).join('');
      const label=r.name.length>14?r.name.slice(0,13)+'…':r.name;
      return `<g data-hub="room3" data-hkey="${esc(r.name)}">${title}${faces}${polygon(top,active?'#90f5d8':'#def6f3',active?'#39ffcc':'#fff')}
        <text x="${sx}" y="${sy+21}" text-anchor="middle">${esc(label)}${devicesHere.length>8?' +'+(devicesHere.length-8):''}</text>${markers}</g>`;
  }).join('');
  const range=i=>{const xs=bounds.map(p=>p[i]);return [Math.min(...xs),Math.max(...xs)];};
  const [x0,x1]=range(0),[y0,y1]=range(1),w=(x1-x0+65)/c.zoom,h=(y1-y0+90)/c.zoom;
  return `<svg role="img" aria-label="Rotatable hospital with selectable devices" viewBox="${(x0+x1-w)/2} ${(y0+y1-h)/2} ${w} ${h}">${draw}</svg>`;
}
function redraw3(){
  $('#geometry3').innerHTML=geometry(campusRooms().filter(r=>r.building===orbit3.building&&(!orbit3.floor||r.floor===orbit3.floor)).sort((a,b)=>a.level-b.level||a.floor.localeCompare(b.floor)));
}
document.addEventListener('change',e=>{
  const key=e.target.dataset.campus;
  if(key){orbit3[key]=e.target.value;render();}
});
document.addEventListener('input',e=>{
  const key=e.target.dataset.orbit;
  if(key){orbit3[key]=+e.target.value;redraw3();}
});
document.addEventListener('pointerdown',e=>{
  const el=e.target.closest('#geometry3');if(!el)return;
  const yaw=orbit3.yaw;
  el.onpointermove=ev=>{
    if(!ev.buttons||Math.abs(ev.clientX-e.clientX)<4)return;
    el.setPointerCapture(ev.pointerId);
    orbit3.yaw=Math.round(((yaw+(ev.clientX-e.clientX)*.6+540)%360)-180);
    $('[data-orbit=yaw]').value=orbit3.yaw;
    redraw3();
  };
  el.onpointerup=el.onpointercancel=()=>{el.onpointermove=null;};
});
Object.assign(hubActions,{
  unit:id=>detail(id),
  room3:(_,name)=>{orbit3.room=name;render();},
  position:()=>roomForm(orbit3.room),
  reset:()=>{Object.assign(orbit3,{yaw:-34,tilt:38,zoom:1,floor:''});render();},
  building:()=>hubForm('Assign a floor',hubChoice('Mapped floor','floor',[...new Set(data.plan.rooms.map(r=>r.floor))])+
      inputField('Building name','building')+hubNum('Level','level',0,-10,200),'building',v=>{
        if(v.building.trim()==='Unmapped')throw Error('Use another building name.');
        orbit3.building=v.building;orbit3.floor=v.floor;return {...v,level:+v.level};
      })
});

hubActions.assistant=()=>{
  modal('Ask Relay',`<form id="ask3" class="form"><small>Local analysis · ${account.central?'Hospital network':'Current hospital'} · Read only</small>
    <label>Equipment question<input name="question" required maxlength="200" placeholder="Which ventilators are down over 24 hours?"></label>
    <div class="hubtabs3">${['Devices down over 24 hours','Which hospitals have shortages?','Safety quarantine','Available devices'].map(q=>hubBtn('sample',q,q)).join('')}</div>
    <button type="submit" class="primary">Ask locally</button><div aria-live="polite" id="reply3"></div></form>`);
  const f=$('#ask3'),reply=$('#reply3');
  let seq=0;
  f.onsubmit=async e=>{
    e.preventDefault();
    const question=f.elements.question.value,n=++seq;
    reply.textContent='Reading live records…';
    try{
      const r=await post('ask',{question});
      if(n!==seq)return;
      reply.innerHTML=`<div class="reply3"><strong>${r.total} · ${esc(r.intent)}${r.hours?' ≥ '+r.hours+' h':''}</strong>
        <p>${r.matched.length?'Matching terms · '+esc(r.matched.join(', ')):'All equipment types · no matching model or name filter'} · ${r.sites} hospitals in scope</p>
        ${r.missing.length?'Unavailable · '+esc(r.missing.join(', ')):''}
        ${r.results.map(x=>`<div><b>${esc(x.name)}</b> · ${x.count}</div>`).join('')}
        <small>Availability excludes ineligible transfers. Results use registered devices and forecasts.</small></div>`+
        (data.hospital.ai&&data.hospital.equipped?`<details><summary>Optional OpenAI explanation</summary>
          <p>Only these totals will be sent. Charges may apply.</p><code>${esc(JSON.stringify(r.preview))}</code>
          <button type="button" id="cloud3" class="secondary">Send totals</button><p id="explain3"></p></details>`:'');
      const b=reply.querySelector('#cloud3');
      if(b)b.onclick=async()=>{
        b.disabled=true;
        const out=reply.querySelector('#explain3');
        try{out.textContent=(await post('ask',{question,preview:r.preview,confirm:true})).summary;}
        catch(err){out.textContent=err.message;b.disabled=false;}
      };
    }catch(err){if(n===seq)reply.textContent=err.message;}
  };
};
hubActions.sample=(_,q)=>{const f=$('#ask3');f.elements.question.value=q;f.requestSubmit();};
let executiveMode=false;
hubActions.brief=()=>{executiveMode=true;startScreen();};
function executiveSlides(el,step){
  const group=items=>{
    const tally=new Map();
    for(const key of items)tally.set(key,(tally.get(key)||0)+1);
    return [...tally].sort((a,b)=>b[1]-a[1]);
  };
  const slides=[
    ['Readiness',group(data.equipment.map(d=>d.quarantine?'Quarantined':d.loan?'On loan':d.status))],
    ['Open repairs by priority',group(data.faults.filter(f=>!f.closed).map(f=>f.priority))],
    ['Working hours lost',data.equipment.filter(d=>d.minutes).sort((a,b)=>b.minutes-a.minutes).map(d=>[d.asset_tag,+(d.minutes/60).toFixed(1)])],
    ['Demand gaps',data.region.forecasts.filter(f=>f.gap).map(f=>[f.department+' · '+f.kind,f.gap])]];
  if(isAdmin())slides.push(['Capital plan · indicative',forecastYears().map(y=>['FY '+y.year,y.est]),true]);
  screenIndex=(screenIndex+step+slides.length)%slides.length;
  const [title,rows,money]=slides[screenIndex],max=Math.max(1,...rows.map(r=>r[1]));
  el.innerHTML=`<div class="tv-bar"><b>${esc(data.hospital.name)} · Executive review</b><div>
    ${hubBtn('prev','Back')}${ctl('pause-tv',screenPaused?'Resume':'Pause')}${ctl('next-tv','Next')}${ctl('exit-tv','Exit')}</div></div>
    <small>${screenIndex+1} / ${slides.length} · ${data.days} day reporting window · ${esc(data.as_of)} ${!navigator.onLine||!$('#error').hidden?'· Connection lost':''}</small>
    <h1>${esc(title)}</h1><div class="tv-grid">${rows.slice(0,9).map(([label,value])=>`<article>${esc(label)}<b>${money?rupees(value):value}</b>
       <progress value="${value}" max="${max}"></progress></article>`).join('')||'No outstanding items'}</div>
    ${rows.length>9?'<p>Showing 9 of '+rows.length+'</p>':''}`;
}
hubActions.prev=()=>paintScreen(-1);
