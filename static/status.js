'use strict';
// Device status for the slim alert and the optional repair details
// for devices that are down, a pop-up when a device newly goes down, and the Overview status board.
// Uses helpers from ui.js ($, esc, icon, badge, data, devices, form, view) at run time.

let knownDown = null;


function downDevices(){
  return data.equipment.filter(d => d.open).map(d => {
    const open = data.faults.filter(f => f.equipment_id === d.id && !f.closed)
      .sort((a, b) => a.started_at.localeCompare(b.started_at));
    const order=['Critical','High','Normal','Low'];
    const latest=[...open].reverse().sort((a,b)=>order.indexOf(a.priority)-order.indexOf(b.priority))[0];
    return {...d, since:open[0]?.started_at, priority:latest?.priority, problem:latest?.description || '', faultId:latest?.id, reports:open.length};
  }).sort((a, b) => (a.since || '').localeCompare(b.since || ''));
}

function downFor(iso){
  if (!iso) return '';
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso)) / 60000));
  if (minutes < 60) return `${minutes} min`;
  const hoursDown = Math.floor(minutes / 60);
  if (hoursDown < 24) return `${hoursDown} h ${minutes % 60} min`;
  const daysDown = Math.floor(hoursDown / 24);
  return `${daysDown} day${daysDown > 1 ? 's' : ''} ${hoursDown % 24} h`;
}

const stateOf = d => d.status === 'Available' ? 'up' : d.status === 'In repair' ? 'repair' : 'down';

function downAlert(down){
  return `<section class="down-alert">
    <div class="down-list">${down.map(d => `<article class="down-item ${stateOf(d)}">
      <div class="down-name"><span class="asset-mark">${icon('device')}</span><div><button class="tile-name" data-detail="${d.id}">${esc(d.name)}</button><small>${esc(d.asset_tag)} · ${esc(d.location)}</small></div></div>
      <div class="down-problem">${priorityBadge(d.priority)} ${esc(d.problem)}${d.reports > 1 ? ` <span class="muted">(+${d.reports - 1} more report${d.reports > 2 ? 's' : ''})</span>` : ''}</div>
      <div class="down-time"><small>Down for</small><strong>${downFor(d.since)}</strong>${badge(d.status, d.status === 'In repair' ? 'amber' : 'coral')}</div>
      <div class="down-actions"><button class="secondary small" data-action="repair" data-chosen="${d.faultId}">${icon('tool')}Update</button>
        <button class="primary small" data-s="fixed" data-device="${d.id}">${icon('check')}Mark fixed</button></div></article>`).join('')}</div></section>`;
}

let boardFilter = 'all';
document.addEventListener('click', event => {
  const button = event.target.closest('[data-board]');
  if (!button) return;
  boardFilter = button.dataset.board;
  $('.board').outerHTML = statusBoard();
  document.querySelector('[data-board="'+boardFilter+'"]').focus({preventScroll:true});
});

function statusBoard(){
  if (!data.equipment.length) return document.body.classList.contains('wall')?'<section class="panel board"><p class="empty">No equipment yet.</p></section>':'';
  const down = new Map(downDevices().map(d => [d.id, d]));
  const order = {down:0, repair:1, up:2};
  const list = [...data.equipment].sort((a, b) => order[stateOf(a)] - order[stateOf(b)] || a.name.localeCompare(b.name));
  const count = s => list.filter(d => stateOf(d) === s).length;
  return `<section class="panel board"><div class="panel-head"><div><h2>Device status board</h2><p>Every device at a glance. Tap a device to see its history.</p></div>
    <div class="board-filters" role="group" aria-label="Filter devices by status">
      ${[['all','All'],['down','Down'],['repair','In repair'],['up','Working']].map(([state,label])=>
        `<button data-board="${state}" aria-pressed="${state===boardFilter}">${label} · ${state==='all'?list.length:count(state)}</button>`).join('')}
    </div></div>
    <div class="board-grid">${list.filter(d=>boardFilter==='all'||stateOf(d)===boardFilter).map(d => {
      const state = stateOf(d), info = down.get(d.id);
      return `<article class="device-tile ${state}">
        <div class="tile-top"><span class="asset-mark">${icon('device')}</span><span class="state-pill"><i></i>${d.quarantine ? 'Quarantined' : state === 'up' ? 'Working' : state === 'repair' ? 'In repair' : 'Down'}</span></div>
        <button class="tile-name" data-detail="${d.id}">${esc(d.name)}</button>
        <small>${esc(d.asset_tag)} · ${esc(d.location)}</small>
        <p class="tile-note">${info ? `${priorityBadge(info.priority)} <strong>Unavailable ${downFor(info.since)}</strong> · ${esc(info.problem)}` : 'Working normally'}</p>
        <div class="tile-actions">${info
          ? `<button class="secondary small" data-action="repair" data-chosen="${info.faultId}">Update</button><button class="primary small" data-s="fixed" data-device="${d.id}">Mark fixed</button>`
          : `<button class="secondary small report" data-action="fault" data-chosen="${d.id}">${icon('alert')}Report a problem</button>`}</div></article>`;
    }).join('')||'<p class="empty">No devices in this group.</p>'}</div></section>`;
}

function popAlert(ids){
  const names = ids.map(id => devices.get(id)).filter(Boolean);
  if (!names.length) return;
  $('#pop-alert')?.remove();
  document.body.insertAdjacentHTML('beforeend', `<div id="pop-alert" role="alert">
    <span class="siren">${icon('alert')}</span><div><strong>Device unavailable</strong>
    <p>${names.map(d => `${esc(d.name)} (${esc(d.location)})`).join(', ')} ${names.length > 1 ? 'are' : 'is'} now unavailable.</p>
    <div class="pop-actions"><a class="primary small" href="#overview" data-s="close-pop">View</a><button class="secondary small" data-s="close-pop">Dismiss</button></div></div></div>`);
}

function renderLiveStatus(){
  if (!data) return;
  const alerts = $('#down-alert');
  const expanded = alerts.querySelector('details')?.open;
  const down = downDevices();
  const counts = data.counts;
  const overdue = data.faults.filter(f=>f.overdue).length;
  alerts.innerHTML = down.length ? `<details class="attention" ${expanded?'open':''}>
    <summary>${counts.unavailable} unavailable · ${counts.down} down · ${counts.repair} in repair ${overdue?'<b class="danger"> · '+overdue+' critical overdue</b>':''} <span>View repairs</span></summary>
    ${downAlert(down)}</details>` : '';
  const ids = new Set(down.map(d => d.id));
  if (knownDown) {
    const fresh = [...ids].filter(id => !knownDown.has(id));
    if (fresh.length) popAlert(fresh);
  }
  knownDown = ids;
  document.title = (down.length ? `(${down.length} unavailable) ` : '') + document.title.replace(/^\(\d+ unavailable\) /, '');
}

document.addEventListener('click', e => {
  const b=e.target.closest('[data-s]');
  if (b?.dataset.s==='fixed') restoreForm(Number(b.dataset.device));
  if (b?.dataset.s==='close-pop') $('#pop-alert')?.remove();
});
