'use strict';
// Phone home screen: one number, the most urgent device and the two things staff do most.
function phoneHome(){
  const box=$('#phone-home');
  if(!box) return;
  if(view()!=='overview'||!data){box.innerHTML='';return;}
  const order=['Critical','High','Normal','Low'], down=downDevices().sort((a,b)=>order.indexOf(a.priority)-order.indexOf(b.priority));
  const total=data.equipment.length, working=total-down.length, length=2*Math.PI*84, first=down[0];
  const repair=down.filter(d=>stateOf(d)==='repair').length, due=data.equipment.filter(needsService).length;
  const fact=(target,number,label)=>`<a href="#${target}"><b>${number}</b><span>${label}</span></a>`;
  box.innerHTML=`<div class="ph-ring"><svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="84"/>
      <circle class="on" cx="100" cy="100" r="84" stroke-dasharray="${length*(total?working/total:1)} ${length}" transform="rotate(-90 100 100)"/></svg>
      <p><b>${working}</b><span>of ${total} working</span></p></div>
    ${first?`<section class="ph-next"><h2>Most urgent</h2><div class="ph-row">${artMark(first)}<span><b>${esc(first.name)}</b><small>${esc(first.location)}</small><small>${esc(first.problem)}</small></span><em>${downFor(first.since)}</em></div>
      <button type="button" class="ph-open" data-detail="${first.id}">Open this device</button></section>`:`<p class="ph-clear">${total?'Every device is working.':'Add your first device to begin.'}</p>`}
    <div class="ph-facts">${fact('tasks',down.length-repair,'Down')}${fact('tasks',repair,'In repair')}${fact('maintenance',due,'Service due')}</div>
    <div class="ph-actions">${canWrite()?`<button type="button" class="ph-report" data-action="${total?'fault':'equipment'}">${icon(total?'alert':'plus')}${total?'Report a problem':'Add equipment'}</button>`:''}
      <button type="button" class="ph-hand" data-handover>${icon('book')}Shift handover</button></div>`;
}
