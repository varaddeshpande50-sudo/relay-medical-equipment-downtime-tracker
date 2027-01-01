'use strict';
// Compliance page: everything overdue in one list, plus record checks, idle devices,
// repair targets and bulk import. ui.js and studio.js supply the shared helpers.
const IDLE_REASONS=['Spare parts','Trained staff','No demand','Space or power','Other'];
const WAITING_FOR=['Spare parts','Vendor visit','Trained staff','Approval or budget'];
const VERIFY_DAYS=7, CONTRACT_DAYS=60;
const plural=(n,word)=>`${n} ${word}${n===1?'':'s'}`;
const choices=(list,chosen)=>list.map(v=>`<option ${v===chosen?'selected':''}>${v}</option>`).join('');
const daysTo=iso=>Math.round((new Date(iso+'T00:00')-new Date(data.as_of.slice(0,10)+'T00:00'))/86400000);
const relative=n=>n<0?`overdue by ${plural(-n,'day')}`:n?`due in ${plural(n,'day')}`:'due today';
const lateText=f=>`Past target by ${f.late_hours<24?plural(Math.max(1,f.late_hours),'hour'):plural(Math.floor(f.late_hours/24),'day')}`;
const compliance=(key,label,id)=>`<button type="button" class="secondary small" data-check="${key}" data-id="${id}">${label}</button>`;

function actionList(){
  const list=[], write=canWrite();
  const add=(d,type,text,late,sort,action)=>list.push({d,type,text,late,sort,action:write?action:''});
  data.faults.filter(f=>f.late_hours!=null).forEach(f=>add(devices.get(f.equipment_id),'Repair',
    `#${f.id} · ${lateText(f)}${f.waiting_for?'. Waiting for '+f.waiting_for.toLowerCase():''}`,true,-1000-f.late_hours,compliance('waiting','Set reason',f.id)));
  for(const d of data.equipment){
    if(needsService(d))add(d,'Maintenance','Maintenance '+relative(d.plan.days_left),d.plan.days_left<0,d.plan.days_left,
      `<button class="secondary small" data-service="complete" data-id="${d.id}">Log service</button>`);
    const c=d.calibrations[0];
    if(c?.alert)add(d,'Calibration','Calibration '+relative(c.days),c.days<0,c.days,command('calibrate','Log calibration',d.id));
    if(!d.record.verified_on){
      const left=d.record.added_on?daysTo(d.record.added_on)+VERIFY_DAYS:null;
      add(d,'Record',left==null?'Record never verified':'Record check '+relative(left),left!=null&&left<0,left??0,compliance('verify','Verify',d.id));
    }
    for(const [key,label] of [['warranty_end','Warranty'],['contract_end','Service contract']]){
      const n=d.coverage[key+'_days'];
      if(n!=null&&n<=CONTRACT_DAYS)add(d,'Contract',n<0?`${label} ended ${plural(-n,'day')} ago`:`${label} ends ${n?'in '+plural(n,'day'):'today'}`,n<0,n,
        `<button class="secondary small" data-coverage="${d.id}">Update</button>`);
    }
  }
  return list.sort((a,b)=>b.late-a.late||a.sort-b.sort);
}

function compliancePage(){
  const {scores,targets}=data.compliance, both=Object.values(scores);
  const due=both.reduce((n,c)=>n+c.due,0), done=both.reduce((n,c)=>n+c.on_time,0);
  const list=actionList(), late=list.filter(a=>a.late).length, open=data.faults.filter(f=>!f.closed);
  const idle=data.equipment.filter(d=>d.idle), unplanned=data.equipment.filter(d=>!d.plan&&!d.calibrations.length);
  const waits=[...WAITING_FOR,null].map(r=>[r||'No reason given',open.filter(f=>f.waiting_for===r).length]).filter(([,n])=>n);
  const bars=rows=>`<div class="bars">${rows.map(([name,width,value])=>`<div class="bar-row"><span class="bar-name">${name}</span>
    <span class="track"><span class="fill" style="width:${width}%"></span></span><span class="bar-value">${value}</span></div>`).join('')}</div>`;
  return `<div class="metrics">
    ${metric('Checks done on time',due?Math.round(100*done/due)+'<span class="unit">%</span>':'—',due?`${done} of ${due} due in ${data.days} days`:`None due in ${data.days} days`,'check',due&&done<due?'amber':'green')}
    ${metric('Overdue actions',late,plural(list.length,'action')+' in total','alert',late?'coral':'green')}
    ${metric('Records not verified',data.equipment.filter(d=>!d.record.verified_on).length,`Verify new devices within ${VERIFY_DAYS} days`,'shield','amber')}
    ${metric('Without any plan',unplanned.length,'No maintenance or calibration date','calendar',unplanned.length?'amber':'green')}</div>
  <section class="panel work-panel action-panel"><h2>Needs action</h2><p class="muted">Overdue items first.</p>
    ${table(['Equipment','Type','What is due',''],list.map(a=>`<tr><td><button class="asset-button" data-detail="${a.d.id}">${asset(a.d)}</button></td>
      <td>${a.type}</td><td>${badge(a.text,a.late?'coral':'amber')}</td><td>${a.action}</td></tr>`),'Nothing needs action.')}</section>
  <div class="analytics compliance-grid"><section class="panel work-panel"><h2>Checks done on time</h2>
      ${bars(Object.entries(scores).map(([k,c])=>[k==='maintenance'?'Maintenance':'Calibration',c.due?100*c.on_time/c.due:0,c.due?`${c.on_time} of ${c.due}`:'None due']))}
      <p class="muted">Counts checks that fell due in the period, plus any still outstanding.</p>
      <h2>Why open repairs are waiting</h2>
      ${waits.length?bars(waits.map(([r,n])=>[r,100*n/open.length,n])):'<p class="muted">No open repairs.</p>'}</section>
    <section class="panel work-panel"><div class="work-head"><h2>Repair targets</h2>${isAdmin()?'<button class="link-btn" data-check="targets">Edit</button>':''}</div>
      <p class="muted">${['Critical','High','Normal','Low'].map(p=>`${p} ${targets[p]} h`).join(' · ')}</p>
      <h2>Idle equipment</h2><p class="muted">Works, but is not being used.</p>
      <div class="idle-list">${idle.map(d=>`<div><button class="asset-button" data-detail="${d.id}">${asset(d)}</button>
        <span>${esc(d.idle.reason)}<small>${plural(d.idle.days,'day')}</small></span>${canWrite()?compliance('in-use','Back in use',d.id):''}</div>`).join('')||'<p>None recorded.</p>'}</div></section></div>`;
}

function recordBlock(d){
  const r=d.record, write=canWrite()&&!d.retired_at;
  return `<section class="coverage-box"><h3>Record</h3>
    <p>${r.verified_on?`Verified ${day(r.verified_on)}${r.verifier?' by '+esc(r.verifier):''}`:'Not verified yet'}${d.idle?`<br>Idle since ${day(d.idle.since)} · ${esc(d.idle.reason)}`:''}</p>
    ${write?`<div class="tile-actions">${compliance('verify',r.verified_on?'Verify again':'Verify record',d.id)}
      ${d.idle?compliance('in-use','Back in use',d.id):d.open?'':compliance('idle','Mark idle',d.id)}</div>`:''}</section>`;
}
const waitingInfo=f=>f.closed?'':`${f.waiting_for?badge('Waiting for '+f.waiting_for.toLowerCase(),'grey'):''}
  ${f.late_hours!=null&&!f.overdue?badge(lateText(f),'coral'):''}
  ${canWrite()&&!pendingReview(f)?`<button class="link-btn" data-check="waiting" data-id="${f.id}">${f.waiting_for?'Change reason':'Why is it waiting?'}</button>`:''}`;
const sectionTabs=name=>{
  const group=Object.values(sections).find(list=>list.includes(name));
  return group?`<div class="work-tabs schedule-tabs">${group.map(key=>`<a class="secondary small" href="#${key}" ${key===name?'aria-current="page"':''}>${esc(views[key][0])}</a>`).join('')}</div>`:'';
};

// Import accepts cells pasted from Excel (tabs) or a CSV file (commas).
const IMPORT_COLUMNS={asset_tag:'Asset tag',name:'Equipment',location:'Location',manufacturer:'Manufacturer',model:'Model',serial_number:'Serial number',
  vendor:'Vendor',contact:'Contact',contract:'Service contract',warranty_end:'Warranty ends',contract_end:'Contract ends',next_service:'Next service',next_calibration:'Next calibration'};
function parseTable(text){
  text=text.replace(/^\uFEFF/,'');
  const split=text.split('\n')[0].includes('\t')?'\t':',', rows=[[]];
  let cell='', quoted=false;
  const end=()=>{rows.at(-1).push(cell.trim());cell='';};
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(quoted){if(c!=='"')cell+=c;else if(text[i+1]==='"'){cell+='"';i++;}else quoted=false;}
    else if(c==='"'&&!cell)quoted=true;
    else if(c===split)end();
    else if(c==='\n'){end();rows.push([]);}
    else if(c!=='\r')cell+=c;
  }
  end();
  return rows.filter(r=>r.some(Boolean));
}
function readImport(text){
  const plain=s=>s.toLowerCase().replace(/[^a-z]/g,'');
  // Indian dates are day/month/year.
  const iso=v=>v.replace(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/,(_,d,m,y)=>`${y}-${m.padStart(2,'0')}-${d.padStart(2,'0')}`);
  const [head=[],...body]=parseTable(text);
  const keys=head.map(h=>Object.keys(IMPORT_COLUMNS).find(k=>[plain(IMPORT_COLUMNS[k]),plain(k)].includes(plain(h))));
  return {missing:['asset_tag','name','location'].filter(k=>!keys.includes(k)).map(k=>IMPORT_COLUMNS[k]),
    rows:body.map(r=>Object.fromEntries(keys.map((k,i)=>[k,r[i]||'']).filter(([k])=>k).map(([k,v])=>[k,/_end$|^next_/.test(k)?iso(v):v])))};
}
function importForm(){
  workflow('Import equipment',`<p>Copy the cells from Excel, including the heading row, and paste them here. Or choose a CSV file.</p>
    <label>CSV file (optional)<input type="file" id="import-file" accept=".csv,.txt,text/csv"></label>
    <label>Equipment list<textarea id="import-text" name="text" rows="7" required placeholder="Asset tag, Equipment, Location, Manufacturer, Model&#10;ECG-010, ECG machine, Ward 2, BPL, Cardiart 9108"></textarea></label>
    <p class="muted" id="import-status">Needed: Asset tag, Equipment, Location. Also accepted: ${Object.values(IMPORT_COLUMNS).slice(3).join(', ')}. Dates can be 31/01/2027 or 2027-01-31.</p>`,
    'Import','import',v=>{
      const {missing,rows}=readImport(v.text);
      if(missing.length)throw Error('Add the missing column: '+missing.join(', '));
      recallData=null;
      return {rows};
    });
  const box=$('#import-text');
  box.oninput=()=>{
    const {missing,rows}=readImport(box.value);
    $('#import-status').textContent=missing.length?'Missing column: '+missing.join(', '):
      `${plural(rows.length,'device')} ready.${rows[0]?' First: '+[rows[0].asset_tag,rows[0].name,rows[0].location].join(', '):''}`;
  };
  $('#import-file').onchange=async e=>{if(e.target.files[0]){box.value=await e.target.files[0].text();box.oninput();}};
}

document.addEventListener('click',e=>{
  const b=e.target.closest('[data-check]');
  if(!b||!data)return;
  const id=Number(b.dataset.id), d=devices.get(id);
  const save=(route,payload,message)=>post(route,payload).then(()=>{if($('#dialog').open)$('#dialog').close();notify(message);return refresh();}).catch(error=>notify(error.message));
  switch(b.dataset.check){
    case 'verify':workflow('Verify record',`<p><strong>${esc(d.name)} · ${esc(d.asset_tag)}</strong><br>${esc(d.location)} · ${esc([d.manufacturer,d.model,d.serial_number].filter(Boolean).join(' · ')||'No manufacturer details')}</p>
      <label class="check-row"><input type="checkbox" required> I have seen this device and its record is correct.</label>`,'Verify','verify',()=>({equipment_id:id}));break;
    case 'idle':workflow('Mark as idle',`<p><strong>${esc(d.name)} · ${esc(d.asset_tag)}</strong></p><p>For a device that works but is not used. If it is broken, report a problem instead.</p>
      <label>Why is it not used?<select name="reason">${choices(IDLE_REASONS)}</select></label>`,'Mark as idle','idle',v=>({...v,equipment_id:id,idle:true}));break;
    case 'in-use':save('idle',{equipment_id:id,idle:false},'Back in use');break;
    case 'waiting':{
      const f=data.faults.find(f=>f.id===id);
      workflow('Why is this repair waiting?',`<p>#${id} · ${esc(f.description)}</p><label>Waiting for<select name="waiting_for"><option value="">Nothing, work is moving</option>${choices(WAITING_FOR,f.waiting_for)}</select></label>`,
        'Save reason','waiting',v=>({...v,fault_id:id}));break;
    }
    case 'targets':workflow('Repair targets',`<p>Hours allowed from the report. Slower repairs appear on Compliance. The critical target is ${data.compliance.targets.Critical} h; change it under Tasks → Critical alert settings.</p>
      ${['High','Normal','Low'].map(p=>`<label>${p} (hours)<input type="number" name="${p}" min="1" max="8760" required value="${data.compliance.targets[p]}"></label>`).join('')}`,
      'Save targets','targets',v=>Object.fromEntries(Object.entries(v).map(([k,n])=>[k,Number(n)])));break;
    case 'import':importForm();break;
  }
});
