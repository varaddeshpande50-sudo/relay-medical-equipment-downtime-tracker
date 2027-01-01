'use strict';
// Daily helpers: replacement devices, quick fault choices, repeat problems and the shift handover note.

const REPEAT_COUNT=3, REPEAT_DAYS=90;
const COMMON_FAULTS={
  pump:['Occlusion alarm','Battery does not charge','Door or latch does not close','Keypad does not respond','Flow rate is wrong'],
  monitor:['No display','ECG lead fault','SpO2 reading missing','Blood pressure cuff leaks','Alarm has no sound'],
  ecg:['Noise on the trace','Lead or cable damaged','Paper does not feed','Does not switch on'],
  sterilizer:['Does not reach temperature','Door seal leaks','Cycle stops early','Water level error'],
  ultrasound:['Poor image','Probe damaged','Does not switch on','Trackball or keys stuck'],
  centrifuge:['Lid does not lock','Strong vibration or noise','Does not reach speed','Timer fault'],
  oximeter:['No reading','Finger probe damaged','Battery does not charge','Reading is not steady'],
  suction:['Weak suction','Motor does not start','Jar or tube leaks','Unusual noise'],
  ventilator:['Pressure alarm','Oxygen sensor error','Circuit leaks','Battery backup fails'],
  defibrillator:['Self-test fails','Battery does not charge','Pads or paddles damaged','Does not charge to energy'],
  xray:['No exposure','Image quality poor','Arm does not lock','Error code on panel'],
  bed:['Motor does not move','Brake does not hold','Side rail loose','Remote does not work'],
  cart:['Does not switch on','Error message','Physical damage','Unusual noise','Cable or plug damaged']
};
const recentReports=id=>data.faults.filter(f=>f.equipment_id===id&&Date.now()-new Date(f.started_at)<REPEAT_DAYS*864e5).length;
const repeatDevices=()=>data.equipment.filter(d=>recentReports(d.id)>=REPEAT_COUNT);
const overdueService=d=>!!d.plan&&d.plan.due_on<localMinute().slice(0,10);

// Same type of device, working, and not blocked by an overdue check first.
function replacements(d){
  const kind=deviceKind(d), place=x=>x.profile?.department||x.location, name=d.name.trim().toLowerCase();
  const caution=x=>overdueService(x)||calibrationDue(x);
  return data.equipment.filter(x=>x.id!==d.id&&!x.open&&(kind==='cart'?x.name.trim().toLowerCase()===name:deviceKind(x)===kind))
    .sort((a,b)=>Number(!!caution(a))-Number(!!caution(b))||Number(!!b.idle)-Number(!!a.idle)||Number(place(b)===place(d))-Number(place(a)===place(d)))
    .map(x=>({...x,warn:overdueService(x)?'Service overdue':calibrationDue(x)?'Check calibration date':''}));
}
function useInstead(d){
  if(!d.open) return '';
  const list=replacements(d);
  return `<div class="use-instead"><h3>Use instead</h3>${list.slice(0,3).map(x=>`<button type="button" class="floor-item" data-detail="${x.id}">${artMark(x)}<span><b>${esc(x.name)} · ${esc(x.asset_tag)}</b>
    <small>${esc(x.location)}${x.idle?' · Idle now':''}${x.warn?' · '+x.warn:''}</small></span></button>`).join('')||'<p>No other working device of this type is in Relay.</p>'}
    ${list.length?'<small class="muted">Ask the ward first, and check that the device suits the patient.</small>':''}</div>`;
}
const useInsteadLine=d=>{
  const other=replacements(d).find(x=>!x.warn);
  return other?`<button type="button" class="link-btn instead-line" data-detail="${other.id}">Use instead: ${esc(other.asset_tag)}, ${esc(other.location)}</button>`:'';
};
function repeatNote(d){
  const n=recentReports(d.id);
  return n>=REPEAT_COUNT?`<p class="repeat-note">${icon('alert')}<span><b>Repeat problem.</b> Reported ${n} times in ${REPEAT_DAYS} days. Ask for a full inspection or consider replacing it.</span></p>`:'';
}

/* Report form: common problems, plus warnings before the same fault is reported twice. */
function reportHelp(){
  const form=document.querySelector('[data-form="fault"]');
  if(!form) return;
  const choice=form.elements.equipment_id, text=form.querySelector('textarea');
  const box=document.createElement('div');
  box.className='quick-faults';
  text.closest('label').before(box);
  const show=()=>{
    const d=devices.get(Number(choice.value)), open=data.faults.filter(f=>f.equipment_id===d.id&&!f.closed);
    box.innerHTML=`${open.length?`<p class="repeat-note">${icon('alert')}<span><b>Already reported.</b> #${open[0].id}: ${esc(open[0].description)}. Report again only if this is a new problem.</span></p>`:''}${repeatNote(d)}
      <p id="quick-label">Common problems</p><div role="group" aria-labelledby="quick-label">${COMMON_FAULTS[deviceKind(d)].map(f=>`<button type="button" class="secondary small" data-quick="${esc(f)}">${esc(f)}</button>`).join('')}</div>`;
  };
  choice.addEventListener('change',show);
  box.addEventListener('click',event=>{
    const picked=event.target.closest('[data-quick]')?.dataset.quick;
    if(!picked) return;
    const now=text.value.trim();
    if(!now.includes(picked)) text.value=now?`${now.replace(/[.\s]+$/,'')}. ${picked}`:picked;
    text.focus();
  });
  show();
}

/* Shift handover note */
function handoverText(){
  const down=downDevices(), section=(title,lines)=>lines.length?`\n${title} (${lines.length})\n${lines.map(l=>'- '+l).join('\n')}\n`:'';
  const repair=d=>{
    const f=data.faults.find(x=>x.id===d.faultId), other=replacements(d).find(x=>!x.warn);
    return `${d.name} ${d.asset_tag}, ${d.location}: ${d.problem}. ${d.priority} priority, unavailable ${downFor(d.since)}. ${f?.owner?'With '+ownerName(f):'Not assigned'}${f?.waiting_for?', waiting for '+f.waiting_for.toLowerCase():''}${f?.overdue?'. OVERDUE':''}.${other?` Use instead: ${other.asset_tag}, ${other.location}.`:''}`;
  };
  const today=localMinute().slice(0,10), limit=new Date(Date.now()+7*864e5-new Date().getTimezoneOffset()*6e4).toISOString().slice(0,10);
  const service=data.equipment.filter(d=>d.plan&&d.plan.due_on<=limit).sort((a,b)=>a.plan.due_on.localeCompare(b.plan.due_on));
  const stamp=new Date().toLocaleString('en-IN',{day:'numeric',month:'short',year:'numeric',hour:'numeric',minute:'2-digit'});
  return `Equipment handover, ${stamp}\n${data.equipment.length-down.length} of ${data.equipment.length} devices working\n`+
    section('OUT OF SERVICE',down.filter(d=>stateOf(d)==='down').map(repair))+section('IN REPAIR',down.filter(d=>stateOf(d)==='repair').map(repair))+
    section('SERVICE DUE IN 7 DAYS',service.map(d=>`${d.name} ${d.asset_tag}, ${d.location}: ${d.plan.due_on<today?'overdue since':'due'} ${day(d.plan.due_on)}`))+
    section('REPEAT PROBLEMS',repeatDevices().map(d=>`${d.name} ${d.asset_tag}: ${recentReports(d.id)} reports in ${REPEAT_DAYS} days`))+
    section('SPARE PARTS LOW',data.shop.parts.filter(stockLow).map(p=>`${p.name}: ${p.quantity} left`))+
    (down.length?'':'\nNo equipment is out of service.\n');
}
function handover(){
  modal('Shift handover',`<div class="details handover"><label for="handover-text">Check the note and add anything the next shift needs.</label>
    <textarea id="handover-text" rows="16" spellcheck="false">${esc(handoverText())}</textarea>
    <p class="muted">Do not add patient names or details.</p><p id="handover-status" role="status"></p>
    <div class="tile-actions"><button type="button" class="primary" id="handover-copy">Copy note</button><a class="secondary" id="handover-whatsapp" target="_blank" rel="noopener noreferrer" href="https://wa.me/">Open in WhatsApp</a></div></div>`);
  const text=$('#handover-text'), link=$('#handover-whatsapp');
  const update=()=>{link.href='https://wa.me/?text='+encodeURIComponent(text.value);};
  text.oninput=update; update();
  $('#handover-copy').onclick=async()=>{
    let done=false;
    try{await navigator.clipboard.writeText(text.value);done=true;}
    catch{text.focus();text.select();try{done=document.execCommand('copy');}catch{}}
    $('#handover-status').textContent=done?'Copied. Paste it into a message or your handover register.':'Could not copy. Select the text and press Ctrl C.';
  };
}
document.addEventListener('click',event=>{if(event.target.closest('[data-handover]'))handover();});
