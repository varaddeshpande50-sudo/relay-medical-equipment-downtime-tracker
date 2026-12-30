'use strict';
// Live device status for staff: a scrolling status ticker on every page, a red alert panel
// for devices that are down, a pop-up when a device newly goes down, and the Overview status board.
// Uses helpers from ui.js ($, esc, icon, badge, data, devices, form, view) at run time.

let knownDown = null;
let hiddenAlert = sessionStorage.getItem('relay-hidden-alert') || '';

function downDevices(){
  return data.equipment.filter(d => d.open).map(d => {
    const open = data.faults.filter(f => f.equipment_id === d.id && !f.closed)
      .sort((a, b) => a.started_at.localeCompare(b.started_at));
    const latest = open[open.length - 1];
    return {...d, since:open[0]?.started_at, problem:latest?.description || '', faultId:latest?.id, reports:open.length};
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

function tickItem(d, info, copy){
  const state = stateOf(d);
  const text = state === 'up' ? 'Available'
    : `${state === 'down' ? 'DOWN' : 'IN REPAIR'} · ${downFor(info?.since)} · needs attention`;
  return `<button class="tick ${state}" data-detail="${d.id}" ${copy ? 'tabindex="-1" aria-hidden="true"' : ''}>
    <i></i><strong>${esc(d.name)}</strong><span>${esc(d.asset_tag)} · ${esc(d.location)}</span><em>${text}</em></button>`;
}

function ticker(){
  if (!data.equipment.length) return '';
  const down = downDevices(), info = new Map(down.map(d => [d.id, d]));
  const ordered = [...down, ...data.equipment.filter(d => !d.open)];
  const repeat = Math.max(1, Math.ceil(10 / ordered.length));
  const group = copy => Array.from({length:repeat}, (_, i) => ordered.map(d => tickItem(d, info.get(d.id), copy || i > 0)).join('<span class="tick-sep" aria-hidden="true">•</span>')).join('<span class="tick-sep" aria-hidden="true">•</span>');
  const available = data.equipment.length - down.length;
  return `<div class="ticker ${down.length ? 'has-down' : ''}" role="region" aria-label="Live device status">
    <div class="ticker-label"><span class="pulse"></span><span>LIVE</span><b>${available}/${data.equipment.length} available</b>${down.length ? `<b class="down-count">${down.length} down</b>` : ''}</div>
    <div class="ticker-viewport"><div class="ticker-track" style="--duration:${Math.max(25, ordered.length * repeat * 4)}s">
      <div class="ticker-group">${group(false)}</div><div class="ticker-group" aria-hidden="true">${group(true)}</div></div></div></div>`;
}

function alertKey(down){
  return down.map(d => d.id + ':' + d.faultId).join(',');
}

function downAlert(down){
  if (!down.length) return '';
  const key = alertKey(down);
  if (hiddenAlert === key) {
    return `<button class="alert-mini" data-s="show-alert"><span class="pulse"></span>${down.length} device${down.length > 1 ? 's' : ''} down. Show details</button>`;
  }
  return `<section class="down-alert" role="alert" aria-live="assertive">
    <div class="down-alert-head"><span class="siren">${icon('alert')}</span>
      <div><h2>${down.length} device${down.length > 1 ? 's are' : ' is'} down and need${down.length > 1 ? '' : 's'} attention</h2>
      <p>Arrange a backup if patients need it. Use <strong>Mark fixed</strong> once the device is working again.</p></div>
      <button class="hide-alert" data-s="hide-alert" data-key="${key}" aria-label="Hide alert">Hide</button></div>
    <div class="down-list">${down.map(d => `<article class="down-item ${stateOf(d)}">
      <div class="down-name"><span class="asset-mark">${icon('device')}</span><div><button class="tile-name" data-detail="${d.id}">${esc(d.name)}</button><small>${esc(d.asset_tag)} · ${esc(d.location)}</small></div></div>
      <div class="down-problem"><small>Problem</small>${esc(d.problem)}${d.reports > 1 ? ` <span class="muted">(+${d.reports - 1} more report${d.reports > 2 ? 's' : ''})</span>` : ''}</div>
      <div class="down-time"><small>Down for</small><strong>${downFor(d.since)}</strong>${badge(d.status, d.status === 'In repair' ? 'amber' : 'coral')}</div>
      <div class="down-actions"><button class="secondary small" data-action="repair" data-chosen="${d.faultId}">${icon('tool')}Update</button>
        <button class="primary small" data-s="fixed" data-fault="${d.faultId}">${icon('check')}Mark fixed</button></div></article>`).join('')}</div></section>`;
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
  if (!data.equipment.length) return '';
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
        <div class="tile-top"><span class="asset-mark">${icon('device')}</span><span class="state-pill"><i></i>${state === 'up' ? 'Working' : state === 'repair' ? 'In repair' : 'Down'}</span></div>
        <button class="tile-name" data-detail="${d.id}">${esc(d.name)}</button>
        <small>${esc(d.asset_tag)} · ${esc(d.location)}</small>
        <p class="tile-note">${info ? `<strong>Down ${downFor(info.since)}</strong> · ${esc(info.problem)}` : 'Working normally'}</p>
        <div class="tile-actions">${info
          ? `<button class="secondary small" data-action="repair" data-chosen="${info.faultId}">Update</button><button class="primary small" data-s="fixed" data-fault="${info.faultId}">Mark fixed</button>`
          : `<button class="secondary small report" data-action="fault" data-chosen="${d.id}">${icon('alert')}Report a problem</button>`}</div></article>`;
    }).join('')||'<p class="empty">No devices in this group.</p>'}</div></section>`;
}

function popAlert(ids){
  const names = ids.map(id => devices.get(id)).filter(Boolean);
  if (!names.length) return;
  $('#pop-alert')?.remove();
  document.body.insertAdjacentHTML('beforeend', `<div id="pop-alert" role="alert">
    <span class="siren">${icon('alert')}</span><div><strong>Device down</strong>
    <p>${names.map(d => `${esc(d.name)} (${esc(d.location)})`).join(', ')} ${names.length > 1 ? 'are' : 'is'} now out of service.</p>
    <div class="pop-actions"><a class="primary small" href="#overview" data-s="close-pop">View</a><button class="secondary small" data-s="close-pop">Dismiss</button></div></div></div>`);
}

function renderLiveStatus(){
  if (!data) return;
  $('#ticker').innerHTML = ticker();
  const alerts = $('#down-alert');
  const expanded = alerts.querySelector('details')?.open;
  const down = downDevices();
  const panel = downAlert(down);
  if (view()==='overview' && down.length && alertKey(down)!==hiddenAlert){
    const count = down.length;
    alerts.innerHTML = `<details class="attention" ${expanded?'open':''}>
      <summary>${count} device${count===1?'':'s'} unavailable · View repairs</summary>${panel}</details>`;
  } else alerts.innerHTML = panel;
  const ids = new Set(down.map(d => d.id));
  if (knownDown) {
    const fresh = [...ids].filter(id => !knownDown.has(id));
    if (fresh.length) popAlert(fresh);
  }
  knownDown = ids;
  document.title = (down.length ? `(${down.length} down) ` : '') + document.title.replace(/^\(\d+ down\) /, '');
}

function markFixed(faultId){
  form('repair', faultId);
  const f = $('#dialog form');
  if (!f) return;
  $('#dialog-title').textContent = 'Mark device as fixed';
  f.querySelector('[name=kind]').value = 'restored';
  f.querySelector('textarea[name=note]').placeholder = 'What was done? e.g. Replaced battery, tested OK';
}

document.addEventListener('click', e => {
  const b = e.target.closest('[data-s]'); if (!b) return;
  if (b.dataset.s === 'hide-alert') { hiddenAlert = b.dataset.key; sessionStorage.setItem('relay-hidden-alert', hiddenAlert); renderLiveStatus(); }
  else if (b.dataset.s === 'show-alert') { hiddenAlert = ''; sessionStorage.removeItem('relay-hidden-alert'); renderLiveStatus(); }
  else if (b.dataset.s === 'fixed') markFixed(Number(b.dataset.fault));
  else if (b.dataset.s === 'close-pop') $('#pop-alert')?.remove();
});
