'use strict';

const regionButton=(key,title,id='',cls='secondary small')=>`<button type="button" class="${cls}" data-region="${key}" data-key="${id}">${title}</button>`;
const departmentOf=d=>d.profile.department||d.location;
const regionEvents=id=>data.region.events.filter(e=>e.equipment_id===id);
function phaseOf(id){
  const list=regionEvents(id).filter(e=>e.stage!=='Department');
  for(let i=0;i<list.length;i++){
    if(['Rejected','Cancelled'].includes(list[i].stage)){i++;if(list[i]?.stage==='Committee approval')i++;}
    else return list[i].stage;
  }
  return 'Registered';
}
const batchCheck=label=>`<label class="check-row"><input type="checkbox" required>${label}</label>`;
const regionalSelect=(title,key,items)=>`<label>${title}<select name="${key}" required>${items}</select></label>`;
const numbered=(title,key,value,min=1)=>inputField(title,key,'number',value,`min="${min}" required`);
const priceField=(label,key)=>inputField(label,key,'number','','min="0" step=".01" required');

function assetPassport(d){
  const events=regionEvents(d.id).filter(e=>e.document);
  return `<div class="passport"><small>Digital passport</small><h3>${esc(data.hospital.name)} · ${esc(departmentOf(d))}</h3>
    <p>${esc(data.region.district)} · ${esc(d.asset_tag)} · ${badge(phaseOf(d.id),'green')}</p>
    <p><span>Purchase cost</span> ${d.profile.paid==null?'—':rupees(d.profile.paid)} · <span>Lifetime repairs</span> ${rupees(d.lifetime_paise)}</p>
    ${!d.retired_at?stageButtons(d)+intakeButtons(d):phaseOf(d.id)==='Disposed'?ctl('certificate','Disposal certificate',d.id):''}</div>${progressRail(d)}
    ${events.length?'<h3>Lifecycle documents</h3>'+events.map(r=>downloadFile(r.document,esc(r.stage+' · '+r.stamp))).join('<br>'):''}`;
}
function eventRow(r){
  return `<div class="work-note"><b>${esc(r.stage)}</b> · ${esc(r.author)} · ${esc(r.stamp)}<p>${esc(r.note)}</p>
    ${r.document?downloadFile(r.document,'Certificate'):''}</div>`;
}
const nextStage={Ready:'Installed',Installed:'Inspected',Inspected:'Accepted',Proposed:'Committee approval','Committee approval':'Auction',Auction:'Disposed'};
const stageLabels={Checklist:'Site readiness',Installed:'Record installation',Inspected:'Pass inspection',Accepted:'Accept commissioning',Proposed:'Propose condemnation',
  'Committee approval':'Approve with committee record',Rejected:'Reject proposal',Auction:'Record auction',Disposed:'Certify disposal'};
function stageButtons(d){
  if(!canWrite())return '';
  const state=phaseOf(d.id), next=nextStage[state], admin=isAdmin();
  const steps=[];
  const enrolled=data.field.sites.some(s=>s.hospital===data.hospital.id);
  if(state==='Committee approval'&&enrolled){
    const review=data.quality.disposals?.find(c=>c.equipment===d.id);
    if(review?.stage==='Rejected'&&admin)return regionButton('Rejected','Acknowledge district rejection',d.id);
    if(review?.stage!=='Approved')return '<a class="link-btn" href="#governance">District review · Approvals</a>';
  }
  if(['Proposed','Committee approval','Auction'].includes(state)){
    if(admin)steps.push(next);
    if(admin&&state==='Proposed')steps.push('Rejected');
  }else if(state!=='Transfer requested'){
    if(next&&(next!=='Accepted'||admin))steps.push(next);
    if(!['Accepted','Inspected','Installed'].includes(state))steps.push('Checklist');
    if(!enrolled||account.role==='Technician')steps.push('Proposed');
    if(account.central&&data.hospital.directory?.length>1)steps.push('request');
  }
  return '<div class="tile-actions">'+steps.map(s=>regionButton(s,stageLabels[s]||'Transfer to hospital',d.id)).join('')+'</div>';
}
function recordStage(stage,id){
  const checks=['Power','Space','Infrastructure','Trained operator'];
  const proof=['Installed','Accepted','Committee approval','Disposed'].includes(stage);
  workflow(stageLabels[stage],`<b>${esc(devices.get(id).asset_tag)} · ${esc(devices.get(id).name)}</b>`+
    (stage==='Checklist'?checks.map((s,i)=>`<label class="check-row"><input name="check${i}" type="checkbox">${s}</label>`).join('')+
      '<small>All four checks are required before installation.</small>':'')+
    (stage==='Auction'?priceField('Auction proceeds (₹)','cost'):'')+
    inputField('Record reference and notes','note')+(proof?fileField().replace('type="file"','type="file" required'):'')+
    (stage==='Disposed'?batchCheck('Retire this device and retain its history'):''),
    'Save','lifecycle',async v=>({equipment_id:id,stage,note:v.note,cost:v.cost,file:await encodeFile(v.file),checks:checks.filter((s,i)=>v['check'+i])}),
    ()=>detail(id));
}
function lifecyclePage(){
  const r=data.region;
  return panel('Demand planning',canWrite()?regionButton('forecast','New forecast'):'',
    '<p>Monthly workload ÷ capacity per device, adjusted for growth. Stock matches equipment name or model in the department.</p>'+
    `<div class="brief-grid">${r.forecasts.map(f=>`<article class="brief"><h3>${esc(f.kind)} · ${esc(f.department)}</h3>
    <p>${f.volume} ÷ ${f.capacity} · +${f.growth}%</p><span>Required</span> ${f.required} · <span>Available</span> ${f.ready}/${f.stock}
    ${badge('Gap · '+f.gap,f.gap?'amber':'green')}<small> ${esc(f.stamp)}</small></article>`).join('')}</div>`)+
    (isAdmin()?panel('Hospital transfers','',r.moves.map(m=>`<div class="job"><b>${esc(m.asset.asset_tag)} · ${esc(m.asset.name)}</b>
      <p>${esc(m.source)} → ${esc(m.target)} · ${esc(m.reference)}</p>${badge(m.state,'blue')}
      ${m.state==='Requested'?regionButton('dispatch','Approve & dispatch',m.id)+regionButton('cancel','Cancel transfer',m.id):
        m.destination===data.hospital.id&&m.state==='Dispatched'?regionButton('receive','Confirm receipt',m.id):''}</div>`).join('')||
      '<p>The Super Admin starts transfers from a device passport.</p>'):'')+
    panel('Commissioning & disposal','',`<div class="brief-grid">${data.equipment.map(d=>`<article class="brief">
      <button class="link-btn" data-detail="${d.id}">${esc(d.asset_tag)} · ${esc(d.name)}</button><p>${esc(departmentOf(d))}</p>
      ${badge(phaseOf(d.id),'blue')}${stageButtons(d)}</article>`).join('')||emptyState('Add equipment')}</div>`);
}
function shipmentForm(action,id){
  const move=data.region.moves.find(r=>r.id===id);
  const body=action==='request'?regionalSelect('Destination hospital','destination',options(data.hospital.directory.filter(h=>h.id!==data.hospital.id),h=>h.name))+inputField('Transfer reference','reference'):
    action==='receive'?inputField('Asset tag','asset_tag','text',move.asset.asset_tag)+inputField('Location','location'):
    `<p>${esc(move.asset.asset_tag)} → ${esc(move.target)}</p>`+batchCheck(action==='cancel'?'Cancel transfer':'Remove from active stock and release to destination');
  workflow('Hospital transfers',body,'Confirm','shipment',v=>action==='request'?{...v,action,equipment_id:id,destination:+v.destination}:{...v,id,action},()=>{location.hash='#lifecycle';});
}

function contractPicker(id){
  const order=data.hospital.orders.find(w=>w.id===id), all=data.region.contracts;
  const exact=all.filter(c=>c.vendor&&c.vendor===order.vendor);
  const matches=exact.length?exact:all.filter(c=>!c.vendor);
  return matches.length?regionalSelect('Contract','contract_id',options(matches,c=>c.title+' · '+[c.ack,c.attend,c.resolve].join('/')+' h')):'';
}
function clockText(seconds){
  const n=Math.abs(seconds);
  return (seconds<0?'−':'')+[Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(i=>String(i).padStart(2,'0')).join(':');
}
function deadlinePanel(w,vendor){
  if(!w.sla)return '';
  const t=w.sla;
  const canAct=w.state==='Approved'&&(vendor||(!w.vendor&&account.role==='Technician'));
  const action=!t.steps[0].done?'acknowledge':!t.steps[1].done?'attend':'';
  const labels={ack:'Acknowledge',attend:'Attend',resolve:'Resolve'};
  return `<div class="deadline"><b>${esc(t.title)}</b>
    ${t.steps.map(s=>`<p><span><span>${labels[s.key]}</span><br><small>${esc(s.due.replace('T',' '))}</small></span>
      <strong class="${s.seconds<0?'breached':''}" ${!s.done?'data-until="'+(Date.now()+1000*s.seconds)+'"':''}>${s.done?esc(s.done)+(s.seconds<0?' !':' ✓'):clockText(s.seconds)}</strong></p>`).join('')}
    ${t.breach?badge(t.active?'SLA breach':'Late milestone','coral'):''}
    ${canAct&&action?hospitalAction(action,action==='attend'?'Record attendance':'Acknowledge',w.id):''}
    ${!vendor?quote4(t.asset_quote):''}${penaltyUI(w,vendor)}
    ${t.proposed?`<p>${badge(t.decision||'Proposed penalty','amber')} ${rupees(t.amount??t.proposed)}</p>${esc(t.reason||'')}`:''}
    ${isAdmin()&&t.closed&&t.proposed&&!t.decision?regionButton('assess','Review penalty',w.id):''}</div>`;
}
setInterval(()=>document.querySelectorAll('[data-until]').forEach(el=>{
  const left=Math.ceil((+el.dataset.until-Date.now())/1000);
  el.textContent=clockText(left);el.classList.toggle('breached',left<0);
}),1000);

function scorecards(){
  const groups=new Map();
  for(const w of data.hospital.orders.filter(w=>w.vendor&&w.state==='Closed')){
    if(!groups.has(w.vendor))groups.set(w.vendor,[]);
    groups.get(w.vendor).push(w);
  }
  const rows=[...groups.values()].map(list=>{
    const timed=list.filter(w=>w.sla), rated=list.filter(w=>w.rating);
    const mean=list.reduce((s,w)=>s+(Date.parse(w.signed_at.replace(' ','T')+'Z')-Date.parse(w.approved_at.replace(' ','T')+'Z')),0)/list.length/36e5;
    return {supplier:list[0].supplier,count:list.length,mean,quality:rated.length?rated.reduce((s,w)=>s+w.rating,0)/rated.length:null,
      compliance:timed.length?100*timed.filter(w=>!w.sla.breach).length/timed.length:null};
  });
  rows.sort((a,b)=>(b.compliance??-1)-(a.compliance??-1)||(b.quality??-1)-(a.quality??-1)||a.mean-b.mean);
  return table(['Vendor','Closed','SLA %','Quality / 10','Mean hours'],rows.map((r,i)=>`<tr><td>${i+1}. ${esc(r.supplier)}</td><td>${r.count}</td>
    <td>${r.compliance?.toFixed(1)??'—'}</td><td>${r.quality?.toFixed(1)??'—'}</td><td>${r.mean.toFixed(1)}</td></tr>`),'No closed vendor orders.');
}
function assurancePage(){
  const orders=data.hospital.orders.filter(w=>w.sla);
  return panel('Service agreements',isAdmin()?regionButton('contract','Set terms'):'',
    '<p>Hours from release to acknowledgement, attendance and signed completion. Vendor proposals use the longest delay per order, rounded up to whole hours. No automatic deductions.</p>'+
    data.region.contracts.map(c=>`<div class="job"><b>${esc(c.supplier||'Hospital default')} · ${esc(c.title)}</b><p>${c.ack} / ${c.attend} / ${c.resolve} h · ${rupees(c.rate)}/h · <span>Cap</span> ${rupees(c.cap)}</p>${terms4(c.id)}</div>`).join(''))+
    panel('Vendor scorecards','',scorecards())+
    panel('Deadlines & reviews','<a href="#orders">Work orders</a>',`<div class="brief-grid">${orders.sort((a,b)=>Number(b.sla.active)-Number(a.sla.active)).map(w=>`<article class="brief">
      <b>${workNumber(w.id)} · ${esc(w.asset_tag)} · ${esc(w.supplier||'Internal team')}</b>${deadlinePanel(w,false)}</article>`).join('')}</div>`)+
    panel('Evidence centre',isAdmin()?`<a class="secondary" href="${branchPath()}/api/evidence" download>Download inspection ZIP</a>`:'',
    '<p>Inspection records, approvals and supporting files for this hospital. Keep exports private.</p>'+
    data.region.events.map(e=>`<button class="link-btn" data-detail="${e.equipment_id}">${esc(devices.get(e.equipment_id).asset_tag)}</button>`+eventRow(e)).join(''));
}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-region]');
  if(!b)return;
  const key=b.dataset.region,id=+b.dataset.key;
  if(Object.hasOwn(stageLabels,key))return recordStage(key,id);
  if(['request','dispatch','cancel','receive'].includes(key))return shipmentForm(key,id);
  if(key==='forecast')workflow('New forecast',inputField('Department','department')+inputField('Equipment name or model','kind')+
    numbered('Monthly workload','volume','',0)+numbered('Monthly capacity per device','capacity','')+numbered('Growth %','growth',0,0),
    'Save','forecast',v=>({...v,volume:+v.volume,capacity:+v.capacity,growth:+v.growth}));
  if(key==='district')workflow('Set district',regionalSelect(esc(data.hospital.name),'name','<option value="">—</option>'+data.region.districts.map(s=>`<option value="${s}" ${s===data.region.district?'selected':''}>${s}</option>`).join('')),
    'Save','district',v=>v);
  if(key==='contract')workflow('Set terms',regionalSelect('Scope','vendor','<option value="">Hospital default</option>'+options(data.hospital.vendors,v=>v.name))+
    inputField('Contract name','name')+numbered('Acknowledge (h)','ack',2)+numbered('Attend (h)','attend',8)+numbered('Resolve (h)','resolve',24)+
    priceField('Penalty per started hour (₹)','rate')+priceField('Maximum per order (₹)','cap')+rates4()+
    '<small>Saving the same vendor and contract name replaces future terms only. One default per hospital.</small>',
    'Save','contract',v=>({...v,vendor:+v.vendor||null,ack:+v.ack,attend:+v.attend,resolve:+v.resolve,asset_rates:!!v.asset_rates,deduction:+v.deduction}));
  if(key==='assess')workflow('Review penalty',regionalSelect('Decision','decision','<option value="Waive">Waive</option><option value="Confirm">Confirm</option>')+
    inputField('Reason','reason')+batchCheck('Record a final decision'),'Save','assessment',v=>({...v,id,expected:data.hospital.orders.find(w=>w.id===id).sla.proposed}));
});
