'use strict';
// Enterprise 4 · Live monitoring and the technician workspace
const wrap4=body=>`<div class="hub3 station4">${body}</div>`;
const tick4=(key,title)=>`<label class="check-row"><input type="checkbox" name="${key}" required>${title}</label>`;
const at4=()=>inputField('Hospital date and time','timestamp','datetime-local',localMinute());
const proof4=key=>downloadFile(key,'View evidence');
const device4=id=>devices.has(id)?deviceAnchor(id):'Archived equipment #'+id;
const signalsFor=id=>data.station.live.channels.filter(c=>c.device===id);
const risky4=c=>!['Normal','Waiting'].includes(c.state);
const twin4=id=>signalsFor(id).map(c=>`<small>${esc(c.metric)} · ${c.value??'—'} · ${badge(c.state,risky4(c)?'coral':'green')}</small>`).join('');
function ring4(id,u,v){
  const cs=signalsFor(id);
  return cs.length?`<circle class="ring4" cx="${u}" cy="${v}" r="10" fill="none" stroke-width="2" stroke="${cs.some(risky4)?'#ff553d':'#00b5db'}"/>`:'';
}
function trend4(values){
  if(!values.length)return '<small>Waiting for first reading</small>';
  const min=Math.min(...values),max=Math.max(...values);
  const y=v=>max===min?28:51-46*(v-min)/(max-min);
  const path=values.length===1?'0,28 240,28':values.map((v,i)=>(240*i/(values.length-1))+','+y(v)).join(' ');
  return `<svg class="trend4" viewBox="0 0 240 56" role="img" aria-label="Last ${values.length} readings. Range ${min} to ${max}"><polygon points="0,56 ${path} 240,56" fill="currentColor" opacity=".08"/><polyline fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round" points="${path}"/></svg>`;
}
function liveCards4(){
  const {channels,events}=data.station.live;
  const open=events.filter(e=>!e.decision);
  return hubMetrics([['Channels',channels.length],['Normal',channels.filter(c=>c.state==='Normal').length],['Silent',channels.filter(c=>c.state==='Silent').length],['Awaiting review',open.length]])+
    panel('Suspected failures','<a href="#inbox">Inbox</a>',hubList(open,e=>`${device4(e.device)}<p>${badge(e.reason,'coral')} ${esc(e.channel)} · #${e.id}</p>
      <small>${esc(e.detected.replace('T',' '))}</small>${canWrite()?hubBtn('confirm4','Confirm downtime',e.id)+hubBtn('dismiss4','Dismiss',e.id):''}`,'No suspected failures awaiting review.'))+
    panel('Sensor readings',isAdmin()?hubBtn('channel4','Add channel'):'',hubList(channels,c=>`${device4(c.device)}
      <p>${badge(c.state,risky4(c)?'coral':'blue')} ${esc(c.channel)} · ${esc(c.origin||'No signal')}</p>
      <b class="signal4">${c.value??'—'} <small>${esc(c.metric)}</small></b>${trend4(c.history)}
      <small>Limits ${c.low} to ${c.high} · silent after ${c.silence} min</small>
      <small>${esc(c.seen||'Awaiting connection')}</small>${isAdmin()?hubBtn('limits4','Edit limits',c.id)+hubBtn('disable4','Disable',c.id):''}`,'Add a channel to connect an MQTT or HTTP sensor.'))+
    panel('Recent decisions','',hubList(events.filter(e=>e.decision),e=>`<b>${esc(e.channel)} · #${e.id}</b>
      ${e.fault?'Fault #'+e.fault:'Dismissed'} · ${esc(e.decided)}<p>${esc(e.note)}</p>`));
}
function signalsPage4(){
  return wrap4(`<header class="hero4"><div><small>TELEMETRY &nbsp; / &nbsp; <span id="sync4">Hospital feed</span></small>
    <h2>Equipment signals</h2>Only confirmed failures start downtime.</div><div class="tile-actions">
    <a class="secondary" href="#campus">3D digital twin</a>${hubBtn('simulate4','Run simulation')}</div></header><div id="live4">${liveCards4()}</div>`);
}
let polling4=false;
setInterval(async()=>{
  if(polling4||!data?.station||document.hidden||!['signals4','campus'].includes(view())||$('#dialog').open)return;
  polling4=true;
  const previous=data;
  try{
    const live=await readAPI('live');
    if(data!==previous)return;
    const changed=JSON.stringify(live)!==JSON.stringify(data.station.live);
    data.station.live=live;
    if($('#sync4'))$('#sync4').textContent='Updated '+new Date().toLocaleTimeString();
    if(changed&&$('#live4'))$('#live4').innerHTML=liveCards4();
    if(changed&&$('#geometry3')){
      redraw3();
      document.querySelectorAll('[data-twin4]').forEach(el=>el.innerHTML=twin4(+el.dataset.twin4));
    }
    if($('#twin-state4'))$('#twin-state4').textContent='Sensor feed · '+new Date().toLocaleTimeString();
  }catch{
    for(const id of ['#sync4','#twin-state4'])if($(id))$(id).textContent='Connection lost · readings may be stale';
  }finally{polling4=false;}
},5000);
function review4(id,decision){
  const e=data.station.live.events.find(x=>x.id===id);
  hubForm(decision==='Confirm'?'Confirm equipment failure':'Dismiss suspected failure',
    `<p>${device4(e.device)} · ${esc(e.channel)} · ${esc(e.reason)}</p>`+
    (decision==='Confirm'?at4()+tick4('checked','I verified the failure and its actual start time.'):'')+noteField('Inspection notes'),
    'detection',v=>({...v,id,decision}),decision==='Confirm'?'Start downtime':'Dismiss alert');
}
Object.assign(hubActions,{
  confirm4:id=>review4(id,'Confirm'),dismiss4:id=>review4(id,'Dismiss'),
  channel4:()=>hubForm('Add sensor channel',chooseDevice()+inputField('Unique channel code','channel')+inputField('Metric and unit','metric')+
    ['low','high'].map(k=>inputField(k==='low'?'Low limit':'High limit',k,'number','','required step="any"')).join('')+
    hubNum('Silence threshold (minutes)','silence',15,1,10080),'channel',
    v=>({...v,equipment_id:+v.equipment_id,low:+v.low,high:+v.high,silence:+v.silence})),
  limits4:id=>{
    const c=data.station.live.channels.find(x=>x.id===id);
    hubForm('Edit limits · '+c.channel,['low','high'].map(k=>inputField(k==='low'?'Low limit':'High limit',k,'number',c[k],'required step="any"')).join('')+
      hubNum('Silence threshold (minutes)','silence',c.silence,1,10080)+'<small>The current reading will be checked again. Existing reviews stay open.</small>',
      'channel',v=>({action:'limits',id,low:+v.low,high:+v.high,silence:+v.silence}));
  },
  disable4:id=>hubForm('Disable channel','<p>Stop collecting readings. The channel code stays reserved and any pending reviews remain open.</p>','channel',()=>({action:'disable',id}),'Disable'),
  simulate4:()=>{
    modal('Simulation only',`<div class="form"><p>Demo sensor · limits 20 to 80. This sandbox never sends readings, alerts or faults.</p>
      <label>Simulated reading<input type="range" min="0" max="100" value="50" id="demo4"></label><div id="trace4"></div></div>`);
    const values=[30,50,46,39,50],input=$('#demo4');
    input.oninput=()=>{
      const n=+input.value;
      values.push(n);
      $('#trace4').innerHTML=trend4(values.slice(-30))+badge(n+' · '+(n<20?'Low':n>80?'High':'Normal'),n<20||n>80?'coral':'green')+(n<20||n>80?' Would request manual review.':'');
    };
    input.oninput();
  }
});

function expiry4(day){
  return badge(day<todayISO()?'Expired '+day:day<=addDays(todayISO(),30)?'Expires soon · '+day:'Valid to '+day,day<todayISO()?'coral':day<=addDays(todayISO(),30)?'amber':'green');
}
function standardsPage4(){
  const s=data.station;
  return wrap4(hubMetrics([['Open interruptions',s.gaps.filter(g=>!g.stop).length],['Verified standby',s.standby.filter(x=>x.confirmed&&!x.returned).length],['Parts without proof',s.origins.filter(o=>!o.proof).length],['Laboratories',s.labs.length]])+
    panel('Department service interruptions',canWrite()?hubBtn('gap4','Log interruption'):'',
      hubList(s.gaps,g=>`<b>${esc(g.department)} · fault #${g.fault}</b><p>${esc(g.impact)}</p><small>${g.start.replace('T',' ')} → ${g.stop?.replace('T',' ')||'Ongoing'}</small>
      ${g.stop?esc(g.recovery):canWrite()?hubBtn('end4','Service restored',g.id):''}`,'Department interruptions are tracked separately from device downtime.'))+
    panel('Standby compatibility','<a href="#desk">Manage custody</a>',hubList(s.standby,r=>`${device4(r.equipment_id)} · fault #${r.fault_id}
      <p>${esc(r.reference)} · ${r.returned?'Returned':'In service'}</p>${r.confirmed?`${badge('Verified','green')} ${esc(r.confirmed)}<p>${esc(r.note)} · ${proof4(r.proof)}</p>`:
      !r.returned&&isAdmin()?hubBtn('standby4','Verify compatibility',r.id):'Unverified'}`))+
    panel('OEM parts','<a href="#supplies">Parts inventory</a>',hubList(s.origins,o=>`<b>${esc(o.sku+' · '+o.name)}</b>× ${o.quantity} · fault #${o.fault_id}
      <small>${esc(o.stamp)}</small>${o.proof?`${esc([o.maker,o.batch,o.serial,o.reference].filter(Boolean).join(' · '))} ${proof4(o.proof)}`:canWrite()?hubBtn('origin4','Add traceability',o.id):'No proof'}`,'Issue parts to a repair to add their origin.'))+
    panel('Calibration laboratories',isAdmin()?hubBtn('lab4','Register laboratory'):'',hubList(s.labs,l=>`<b>${esc(l.name)}</b>${esc(l.accreditation)} ${expiry4(l.expires)}
       <p>Instrument · ${esc(l.instrument)} ${expiry4(l.valid_until)}</p>${proof4(l.proof)}`))+
    panel('Calibration traceability','<a href="#calibration">Calibration</a>',hubList(s.runs,r=>`${device4(r.equipment_id)}<p>${esc(r.completed)}</p>${r.lab?esc(s.labs.find(l=>l.id===r.lab).name):isAdmin()?hubBtn('run4','Link instrument',r.id):'Pending link'}`))+
    (isAdmin()?panel('Vendor compliance',hubBtn('credential4','Add credential'),hubList(s.credentials,c=>`<b>${esc(c.name)} · ${esc(c.category)}</b>${esc(c.reference)} ${expiry4(c.expires)}
      <p>${proof4(c.proof)}</p>${c.verdict?esc(c.verdict+' · '+c.reason):hubBtn('verdict4','Review',c.id)}`)):'')+
    (s.checks?panel('Field inspections','<a href="#assurance3">Inspection rounds</a>',hubList(s.checks,c=>`<b>Inspection #${c.inspection}</b>${esc(c.recorded)}
      <p>${c.latitude.toFixed(5)}, ${c.longitude.toFixed(5)} ± ${Math.round(c.accuracy)} m</p>${esc(c.acknowledgement)} · ${proof4(c.photo)}`)):''));
}
Object.assign(hubActions,{
  gap4:()=>hubForm('Service interruption',jobOptions()+inputField('Affected department','department')+at4()+noteField('Impact on services'),'service-gap',v=>({...v,fault_id:+v.fault_id})),
  end4:id=>hubForm('Service restored',at4()+noteField('How was service restored?'),'service-gap',v=>({...v,id,action:'close'})),
  standby4:id=>hubForm('Verify standby',tick4('compatible','I verified functional compatibility and handover.')+noteField('Checks and handover details')+fileField('file','Handover proof'),'standby-check',async v=>({...await hubAttach(v),compatible:!!v.compatible,id})),
  origin4:id=>hubForm('OEM part details',inputField('Manufacturer','maker')+inputField('Batch or lot','batch')+inputField('Serial, if available','serial','text','','')+inputField('Invoice reference','reference')+fileField('file','Source evidence'),'origin',async v=>({...await hubAttach(v),id})),
  lab4:()=>hubForm('Register laboratory',chooseDevice()+inputField('Laboratory','name')+inputField('Accreditation reference','accreditation')+dayInput('Accredited until','expires')+inputField('Reference instrument and serial','instrument')+dayInput('Instrument valid until','valid_until')+fileField(),'laboratory',hubAttach),
  run4:id=>hubForm('Link calibrated instrument',regionalSelect('Laboratory and instrument','lab',options(data.station.labs,l=>l.name+' · '+l.instrument)),'lab-run',v=>({id,lab:+v.lab})),
  credential4:()=>hubForm('Vendor evidence',regionalSelect('Vendor','vendor',options(data.hospital.vendors,v=>v.name))+chooseDevice()+hubChoice('Category','category',['Licence','Insurance','Accreditation','Contract obligation'])+inputField('Reference','reference')+dayInput('Expires','expires')+fileField('file','Proof'),'credential',async v=>({...await hubAttach(v),vendor:+v.vendor})),
  verdict4:id=>hubForm('Review credential',hubChoice('Decision','verdict',['Accept','Reject'])+noteField('Reason'),'credential',v=>({...v,id})),
  gps4:id=>hubForm('On-site inspection',noteField('Findings')+fileField('photo','On-site photo').replace('type="file"','type="file" capture="environment" required')+
    tick4('ack','I attest to these findings and agree to record my location, account and submission time.'),'round',async v=>{
      if(!navigator.geolocation)throw Error('Location requires a supported HTTPS browser.');
      const {coords}=await new Promise((resolve,reject)=>navigator.geolocation.getCurrentPosition(resolve,()=>reject(Error('Location unavailable. Check permissions and retry.')),{enableHighAccuracy:true,timeout:15000}));
      return {id,action:'inspect',field:true,note:v.note,acknowledge:!!v.ack,file:await encodeFile(v.photo),latitude:coords.latitude,longitude:coords.longitude,accuracy:coords.accuracy};
    },'Capture location and submit')
});

const periods4=['Daily','Weekly','Monthly'];
function reportsPage4(){
  if(!isAdmin())return emptyState('Report delivery requires an administrator.');
  const m=data.station.mail;
  return wrap4(panel('Government reports',hubBtn('mail4','Schedule email'),`<p>Previous complete day, Monday–Sunday week or calendar month. Hours include nights and holidays. Service gaps are measured per department.</p>
    <div class="date-controls">${hubChoice('Area','area4',m.areas)}${hubChoice('Period','period4',periods4)}${hubBtn('pdf4','Download PDF')}${hubBtn('excel4','Download Excel')}</div>`)+
    panel('Email schedules',badge(m.smtp?'SMTP configured':'SMTP not configured',m.smtp?'green':'amber'),hubList(m.plans,p=>`<b>${esc(p.area)} · ${p.cadence} at ${p.clock}</b>${esc(p.name)}
      <p>${p.enabled?'Next · '+esc(p.next_run.replace('T',' ')):'Stopped'}</p>${esc(p.error||'')}${p.enabled?hubBtn('stop4','Stop emails',p.id):''}`))+
    panel('Recent delivery attempts','',hubList(m.history,h=>`<b>Schedule #${h.plan} · ${h.status}</b>${esc(h.period)}<small>${esc(h.stamp)}</small>`)));
}
async function publication4(format){
  const q=new URLSearchParams({area:$('[name=area4]').value,cadence:$('[name=period4]').value,format});
  const res=await relayFetch('/api/publication?'+q);
  if(!res.ok)throw Error((await res.json()).error);
  const a=document.createElement('a');
  a.href=URL.createObjectURL(await res.blob());
  a.download='Relay-'+q.get('cadence')+'-'+todayISO()+'.'+format;
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
}
Object.assign(hubActions,{
  mail4:()=>{
    const m=data.station.mail;
    hubForm('Schedule government reports',hubChoice('Coverage','area',m.areas)+hubChoice('Frequency','cadence',periods4)+
      inputField('Hospital local time','clock','time','08:00')+
      regionalSelect('Administrator','recipient',options(m.recipients,r=>r.name+' · '+r.email,account.id))+
      '<small>PDF and Excel. Weekly on Monday and monthly on day 1. Only the Super Admin can receive network figures.</small>'+
      tick4('allow','I approve recurring delivery to this address.'),'mail-plan',v=>({...v,recipient:+v.recipient}),'Schedule');
  },
  stop4:id=>hubForm('Stop delivery','<p>Cancel future emails for this schedule?</p>','mail-plan',()=>({action:'stop',id}),'Stop'),
  pdf4:()=>publication4('pdf'),excel4:()=>publication4('xlsx')
});
function rates4(){
  return `<details><summary>Asset-value penalties</summary><p>Vendor orders only. Uses the recorded purchase price and existing cap. These daily rates replace the hourly rate.</p>
    <label class="check-row"><input name="asset_rates" type="checkbox">Enable asset-value terms</label>
    ${[['Purchase threshold (₹)','threshold'],['Per started day up to threshold (₹)','standard'],['Per started day above threshold (₹)','premium']].map(([l,k])=>priceField(l,k).replace('required','')).join('')}
    ${hubNum('Verified standby deduction (%)','deduction',50,0,100)}</details>`;
}
function quote4(q){
  return q?`<small>Asset ${rupees(q.basis)} · ${rupees(q.daily)} per day<br>Gross ${rupees(q.gross)} − standby ${rupees(q.credit)} (${(q.seconds/3600).toFixed(1)} h) = ${rupees(q.net)}</small>`:'';
}
function terms4(id){
  const r=data.station.rates?.find(a=>a.contract===id);
  return r?`<small>Daily ${rupees(r.standard)} up to ${rupees(r.threshold)} · ${rupees(r.premium)} above · ${r.deduction}% standby credit, prorated</small>`:'';
}

function movable4(s){
  return canWrite()&&s.start>localMinute()&&(isAdmin()||[s.creator,s.technician].includes(account.id));
}
function move4(id,date){
  const s=data.plan.slots.find(r=>r.id===id);
  if(!s||!movable4(s))return;
  hubForm('Move appointment',`<p>${esc(s.title)} · ${esc(s.start.replace('T',' '))}. The duration stays the same. A conflict keeps the original booking.</p>`+
    inputField('New start','start','datetime-local',date?date+s.start.slice(10):s.start),'reschedule',v=>({id,start:v.start}),'Confirm move');
}
document.addEventListener('dragstart',e=>{
  const slot=e.target.closest('[data-slot4]');
  if(slot)e.dataTransfer.setData('application/relay-slot',slot.dataset.slot4);
});
document.addEventListener('dragover',e=>{
  if(e.target.closest('[data-day4]')&&e.dataTransfer.types.includes('application/relay-slot'))e.preventDefault();
});
document.addEventListener('drop',e=>{
  const day=e.target.closest('[data-day4]'),id=+e.dataTransfer.getData('application/relay-slot');
  if(day&&id){e.preventDefault();move4(id,day.dataset.day4);}
});
hubActions.move4=id=>move4(id);
hubActions.suggest4=()=>{
  modal('Plan preventive maintenance',`<div class="form">${chooseDevice()}<button class="primary" id="rank4">Suggest times</button><div id="slots4" role="status"></div></div>`);
  const target=$('#slots4'),pick=$('#dialog [name=equipment_id]');
  pick.onchange=()=>target.replaceChildren();
  $('#rank4').onclick=async()=>{
    const id=+pick.value;
    try{
      const options=await readAPI('suggestions?equipment_id='+id);
      if(id!==+pick.value)return;
      target.innerHTML=`<small>Local ranking uses workload, prior faults, observed use and time to service. Nothing is booked until approved.</small>`+
        hubList(options,(r,i)=>`<b>${esc(r.start.replace('T',' '))} · 1 hour</b>${esc(r.name)} · ${r.load} bookings
        <p>Due ${r.due} · ${r.history} faults in 12 months · ${r.use===null?'Usage unknown':r.use+'% typical use'}</p>
        ${isAdmin()?`<button class="secondary" data-option4="${i}">Review</button>`:'Administrator approval required'}`,'No available hours. Check clinic hours and the team calendar.');
      target.querySelectorAll('[data-option4]').forEach(b=>b.onclick=()=>{
        const r=options[+b.dataset.option4];
        hubForm('Approve maintenance',`${deviceAnchor(id)}<p>${esc(r.name)} · ${r.start.replace('T',' ')} to ${r.end.slice(-5)}</p>`,
          'plan-visit',()=>({equipment_id:id,technician:r.technician,start:r.start}),'Approve booking');
      });
    }catch(e){target.textContent=e.message;}
  };
};

// Local intent search. Preserve exact matches, then rank combinations of filters and names.
function search4(rows,raw){
  const q=raw.trim().toLowerCase();
  if(!q)return rows;
  const fold=v=>v.toLowerCase().replace(/out of service|broken|offline|unavailable/g,'down')
    .replace(/\b(urgent|emergency)\b/g,'critical').replace(/overdue|past due/g,'late')
    .replace(/\b(issues?|failures?|faults?|breakdowns?)\b/g,'fault').replace(/\b(vendors?|suppliers?)\b/g,'vendor')
    .replace(/\b(certificates?|proofs?|documents?)\b/g,'document').replace(/\b(devices?|machines?|assets?)\b/g,'equipment');
  const terms=fold(q).split(/\s+/).filter(t=>!['show','me','find','with','all','in','the','my','at','for','are','which','is','on','of','and'].includes(t));
  const describe=d=>d?['equipment',d.name,d.asset_tag,d.location,d.profile.department,d.open?'down':'',d.status,d.quarantine?'quarantined':''].join(' '):'';
  const extra=[
    ...data.equipment.map(d=>[describe(d),`<button class="tile-name" data-detail="${d.id}">${esc(d.name+' · '+d.asset_tag)}</button>`]),
    ...data.faults.map(f=>[[describe(devices.get(f.equipment_id)),'fault',f.description,f.priority,f.closed?'closed':'open',f.overdue?'late':'',ownerName(f)].join(' '),command('inspect','#'+f.id+' '+esc(f.description),f.id)]),
    ...(data.station.documents||[]).map(r=>['document '+r.category+' '+r.stamp+' '+describe(devices.get(r.equipment_id)),downloadFile(r.id,esc(r.category+' · '+(devices.get(r.equipment_id)?.asset_tag||'#'+r.id)))]),
    ...(data.hospital.vendors||[]).map(v=>['vendor '+v.name,`<a class="secondary" href="#orders">${esc(v.name)} · Work orders</a>`])
  ];
  const ranked=new Map();
  for(const [label,html] of rows.concat(extra)){
    const v=fold(label);
    const score=label.toLowerCase().includes(q)?100:terms.length&&terms.every(t=>v.includes(t))?50+terms.filter(t=>v.split(' ').includes(t)).length:0;
    if(score)ranked.set(html,Math.max(score,ranked.get(html)||0));
  }
  return [...ranked].sort((a,b)=>b[1]-a[1]).map(([html])=>['',html]);
}

const sources4=['Equipment status','Fault priority','Department outages','Sensor health','Daily downtime','Service continuity'];
const widgets4=()=>preference('cards4',[{source:sources4[0],size:6},{source:sources4[1],size:6},{source:sources4[4],size:12}]);
function chart4(w){
  const open=data.faults.filter(f=>!f.closed);
  const groups=new Map();
  const add=k=>groups.set(k,(groups.get(k)||0)+1);
  switch(w.source){
    case 'Equipment status':data.equipment.forEach(d=>add(d.status));break;
    case 'Fault priority':open.forEach(f=>add(f.priority));break;
    case 'Department outages':data.equipment.filter(d=>d.open).forEach(d=>add(d.profile.department||d.location));break;
    case 'Sensor health':data.station.live.channels.forEach(c=>add(c.state));break;
    case 'Daily downtime':return trend4(data.daily.map(d=>d.minutes))+`<small>Clinic minutes · ${data.daily.length} days</small>`;
    case 'Service continuity':data.station.gaps.forEach(g=>add(g.stop?'Restored':'Ongoing'));break;
  }
  const max=Math.max(...groups.values(),1);
  return [...groups].map(([k,v])=>`<div class="bar4"><span>${esc(k)}</span><i style="width:${100*v/max}%"></i><b>${v}</b></div>`).join('')||emptyState('No matching records.');
}
function builderPage4(){
  const widgets=widgets4();
  return wrap4(panel('My dashboard',hubBtn('add4','Add chart')+hubBtn('reset4','Reset'),`<p>Saved for your account on this browser. Resize or reorder each chart.</p><div class="grid4">${widgets.map((w,i)=>`<article style="grid-column:span ${w.size}"><h3>${esc(w.source)}</h3>
      ${chart4(w)}<div class="tile-actions">${hubBtn('size4',w.size===12?'Compact':w.size===6?'Small':'Full width',i)}${i?hubBtn('left4','Move earlier',i):''}${hubBtn('del4','Remove',i)}</div></article>`).join('')}</div>`));
}
function update4(fn){
  const w=widgets4();fn(w);remember('cards4',w);render();
}
Object.assign(hubActions,{
  add4:()=>{
    modal('Add chart',`<div class="form">${hubChoice('Data source','source4',sources4)}<button class="primary" id="insert4">Add to dashboard</button></div>`);
    $('#insert4').onclick=()=>{const source=$('[name=source4]').value;$('#dialog').close();update4(w=>w.push({source,size:6}));};
  },
  del4:i=>update4(w=>w.splice(i,1)),left4:i=>update4(w=>w.splice(i-1,0,...w.splice(i,1))),
  size4:i=>update4(w=>w[i].size=({4:12,6:4,12:6})[w[i].size]),
  reset4:()=>{remember('cards4',null);render();}
});
const packKey4=()=>'relay-pack4:'+location.pathname;
const assignments4=()=>data.faults.filter(f=>!f.closed&&!pendingReview(f)&&(isAdmin()||f.owner===account.id));
function technician4(){
  if(!canWrite())return emptyState('Technician access required.');
  const tasks=assignments4();
  return wrap4(`<header class="hero4"><div><small>FIELD WORKSPACE</small><h2>${tasks.length} open repairs</h2>${esc(data.hospital.name)}</div>
    <button type="button" class="secondary" data-hub="scan4">Scan QR & report</button></header>
    <div class="thumb4">${button('fault','New fault','alert')+hubBtn('pack4','Save offline tasks')+hubBtn('clear4','Remove offline tasks')}<a class="secondary" href="#field">Field settings</a></div>`+
    panel('Repair queue','<a href="#signals4">Sensor reviews</a>',hubList(tasks,f=>`${priorityBadge(f.priority)} ${device4(f.equipment_id)}
      <p>${esc(f.description)}</p>${hubBtn('progress4','Record progress',f.id)}${command('inspect','Details',f.id)}`)));
}
Object.assign(hubActions,{
  scan4:()=>{scanForm(d=>form('fault',d.id));$('#scan-form [type=submit]').textContent='Report a fault';if(!$('#scan-camera').hidden)$('#scan-camera').click();},
  progress4:id=>form('repair',id),
  pack4:async()=>{
    if(!('serviceWorker' in navigator)||!(await navigator.serviceWorker.getRegistration('/'))?.active)throw Error('Use HTTPS and install offline support in Field settings.');
    if(!confirm('On this private device, enable offline drafts and save fault numbers and asset tags for 24 hours? Anyone using this browser can see them and add progress notes that sync on reconnect.'))return;
    const owner={actor:account.id,workspace:data.workspace};
    localStorage.setItem(fieldKey(),JSON.stringify(owner));
    localStorage.setItem(packKey4(),JSON.stringify({...owner,expires:Date.now()+86400000,tasks:assignments4().map(f=>({id:f.id,tag:devices.get(f.equipment_id).asset_tag}))}));
    notify('Offline assignments saved for 24 hours.');
  },
  clear4:()=>{localStorage.removeItem(packKey4());notify('Offline assignments removed.');}
});
