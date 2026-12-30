'use strict';
// Recalls page: matches US FDA recalls and clinic-recorded notices (CDSCO, manufacturer FSNs)
// against each device's manufacturer, model and serial number. Uses helpers from ui.js
// ($, esc, icon, badge, modal, data, refresh) at run time.

const REGIONS = {
  IN: {name:'India', notices:'India notices', noticeHint:'CDSCO alerts and manufacturer field safety notices (FSNs)',
    links:[
      ['CDSCO medical device alerts','https://cdsco.gov.in/opencms/opencms/en/Medical-Device-Diagnostics/Medical-Device-Diagnostics/'],
      ['CDSCO product recalls','https://cdsco.gov.in/opencms/opencms/en/consumer/Product-Recall'],
      ['Report an adverse event (MvPI)','https://www.ipc.gov.in/mandates/materiovigilance-programme-of-india-mvpi/mvpi-toolkit.html']]},
  US: {name:'USA', notices:'Manufacturer notices', noticeHint:'Urgent field safety notices and letters from manufacturers',
    links:[
      ['FDA medical device recalls','https://www.fda.gov/medical-devices/medical-device-safety/medical-device-recalls'],
      ['Report a problem (MedWatch)','https://www.fda.gov/safety/medwatch-fda-safety-information-and-adverse-event-reporting-program']]}
};
const CLASS_INFO = {
  'Class I':['coral','Serious','Could cause serious injury or death. Act immediately.'],
  'Class II':['amber','Moderate','May cause temporary or reversible harm.'],
  'Class III':['green','Low','Unlikely to cause harm, but still not compliant.']
};
const LEVEL_INFO = {
  serial:['coral','Your serial/lot is listed'], model:['purple','Model match'], type:['grey','Same maker & device type']
};
const MAKERS = ['Abbott','Agappe','Allied Medical','B. Braun','Baxter','Becton Dickinson','BPL','Contec','Dräger',
  'Edan','Fresenius Kabi','GE HealthCare','Getinge','Hamilton Medical','Masimo','Medtronic','Mindray','Nihon Kohden',
  'Philips','Remi','Roche','Schiller','Siemens','Skanray','Smiths Medical','Stryker','Transasia','Trivitron'];

let recallData = null, recallTab = 'equipment', recallLoading = null, feedQuery = '', feedClass = 'All', feedIndia = false;

const regionOf = () => REGIONS[data?.country] || null;
const classBadge = c => CLASS_INFO[c] ? `<span class="badge ${CLASS_INFO[c][0]}" title="${esc(CLASS_INFO[c][2])}"><i></i>${esc(c)} · ${CLASS_INFO[c][1]}</span>` : (c ? badge(c, 'grey') : '');
const chip = (text, color) => `<span class="chip ${color}">${esc(text)}</span>`;
const day = s => s ? new Date(s.length === 10 ? s + 'T00:00' : s).toLocaleDateString(undefined, {day:'numeric', month:'short', year:'numeric'}) : '';
const indiaChip = m => m.india === 'listed' ? chip('Distributed in India', 'saffron') : m.india === 'worldwide' ? chip('Worldwide distribution', 'blue') : '';

function notify(message){
  const toast = $('#toast');
  toast.textContent = message; toast.hidden = false;
  clearTimeout(notify.timer); notify.timer = setTimeout(() => toast.hidden = true, 2600);
}

async function post(route, payload){
  const response = await relayFetch('/api/' + route, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload)});
  const result = await response.json();
  if (!response.ok) throw Error(result.error || 'Could not save.');
  return result;
}

async function loadRecalls(fresh = false){
  if (recallLoading && !fresh) return recallLoading;
  recallLoading = (async () => {
    try {
      const response = await relayFetch('/api/recalls' + (fresh ? '?refresh=1' : ''));
      if (!response.ok) throw Error();
      recallData = await response.json();
    } catch {
      recallData = recallData ? {...recallData, online:false} : {online:false, devices:[], notices:[], feed:[],
        checked_at:new Date().toISOString(), summary:{attention:0, possible:0, affected:0, checked:0, total:data.equipment.length}};
    } finally { recallLoading = null; }
    updateRecallBadge();
    if (view() === 'recalls' && data) showRecalls($('#view'));
    return recallData;
  })();
  return recallLoading;
}

function updateRecallBadge(){
  const link = document.querySelector('.rail a[href="#recalls"]');
  if (!link) return;
  link.querySelector('.nav-count')?.remove();
  const count = recallData?.summary?.attention ?? data?.recall_summary?.attention;
  if (count) link.insertAdjacentHTML('beforeend', `<span class="nav-count" title="Recalls that need review">${count}</span>`);
}

function regionSwitch(){
  if(!isAdmin()) return data.country?esc(data.country):'';
  return `<div class="region" role="group" aria-label="Clinic country">${Object.entries(REGIONS).map(([code, r]) =>
    `<button type="button" data-r="country" data-code="${code}" aria-pressed="${data?.country === code}">${r.name}</button>`).join('')}</div>`;
}

function showRecalls(container){
  $('#actions').innerHTML = data.country ? `<button class="secondary" data-r="refresh">${icon('history')}Check now</button>` : '';
  $('#subtitle').textContent = data.country === 'IN'
    ? 'Find out if a recall or CDSCO alert affects the equipment in your hospital.'
    : data.country === 'US' ? 'Find out if an FDA recall or manufacturer notice affects your equipment.'
    : 'Choose your country to start checking your equipment for recalls.';
  if (!data.country) { container.innerHTML = isAdmin()?chooser():'<p class="empty">Ask an administrator to select the recall region.</p>'; return; }
  if (!recallData) {
    container.innerHTML = `<div class="panel recall-loading"><span class="spinner"></span><div><h2>Checking your equipment…</h2><p>Comparing ${data.equipment.length} devices with the latest recalls. This takes a few seconds.</p></div></div>`;
    loadRecalls();
    return;
  }
  drawRecalls();
}

function chooser(){
  return `<div class="panel chooser"><span class="chooser-icon">${icon('clinic')}</span>
    <h2>Where is your hospital or clinic?</h2>
    <p>Relay uses this to show the right regulator, links and recall sources. You can change it at any time from the top bar.</p>
    <div class="chooser-options">
      <button data-r="country" data-code="IN"><strong>India</strong><span>CDSCO alerts, manufacturer FSNs, and a US FDA cross-check for international brands</span></button>
      <button data-r="country" data-code="US"><strong>USA</strong><span>Live US FDA recall database and manufacturer notices</span></button>
    </div></div>`;
}

function drawRecalls(){
  const container = $('#view');
  if (view() !== 'recalls' || !recallData || !data.country) return;
  const r = recallData, s = r.summary, region = regionOf();
  const missing = data.equipment.filter(d => !d.manufacturer);
  const tabs = [['equipment', 'Your equipment', s.attention || ''], ['notices', region.notices, r.notices.length || ''], ['feed', 'Latest FDA recalls', '']];
  const status = r.online ? `Checked ${new Date(r.checked_at).toLocaleTimeString(undefined, {hour:'2-digit', minute:'2-digit'})} · Live US FDA data${r.notices.length ? ' + ' + r.notices.length + ' recorded notice' + (r.notices.length > 1 ? 's' : '') : ''}`
    : 'Offline: US FDA could not be reached. Showing recorded notices only. Try “Check now” later.';
  container.innerHTML = `
    <div class="metrics">
      ${metric('Needs review', s.attention, 'Model or serial matches', 'tool', s.attention ? 'coral' : 'green')}
      ${metric('Possible', s.possible, 'Same maker & device type', 'layers', 'amber')}
      ${metric('Confirmed affected', s.affected, 'Marked by your team', 'check', 'purple')}
      ${metric('Devices checked', `${s.checked}<span class="unit">/${s.total}</span>`, missing.length ? `${missing.length} missing manufacturer` : 'All devices have details', 'device', 'green')}
    </div>
    <p class="recall-status ${r.online ? '' : 'offline'}">${icon(r.online ? 'check' : 'x')}${esc(status)}</p>
    ${missing.length ? `<div class="callout"><span class="tile amber">${icon('device')}</span><div><strong>${missing.length} device${missing.length > 1 ? 's' : ''} can't be checked yet</strong>
      <p>${missing.slice(0, 4).map(d => esc(d.name)).join(', ')}${missing.length > 4 ? ' and more' : ''}: add the manufacturer and model from the device label.</p></div>
      <button class="primary" data-r="edit-details">${icon('plus')}Add details</button></div>` : ''}
    <div class="tabs" role="tablist">${tabs.map(([key, label, count]) => `<button role="tab" data-r="tab" data-tab="${key}" aria-selected="${recallTab === key}">${esc(label)}${count ? `<span class="tab-count">${count}</span>` : ''}</button>`).join('')}</div>
    <div id="recall-tab">${recallTab === 'notices' ? noticesTab() : recallTab === 'feed' ? feedTab() : equipmentTab()}</div>
    <details class="panel legend-help"><summary>${icon('book')}What do recall classes and match types mean?</summary>
      <div class="legend-grid">${Object.entries(CLASS_INFO).map(([c, [color, word, text]]) => `<div>${classBadge(c)}<p>${esc(text)}</p></div>`).join('')}
      ${Object.entries(LEVEL_INFO).map(([, [color, text]]) => `<div>${chip(text, color)}<p>${{coral:'The recall lists your exact serial or lot number. Treat as affected.', purple:'Your model is named. Check the serial/lot ranges in the details.', grey:'Same maker and device type. Usually not yours, but worth a glance.'}[color]}</p></div>`).join('')}</div>
      <p class="muted">Recalls come from the US FDA enforcement database and the notices your team records. CDSCO does not publish a data feed, so record its alerts in “${esc(region.notices)}”.</p></details>`;
}

function recallRow(m, device){
  const review = m.review;
  const title = `${m.reference ? m.reference + ' · ' : ''}${m.product}`.slice(0, 300);
  const actions = review
    ? `<div class="reviewed ${review.decision}">${icon(review.decision === 'affected' ? 'tool' : 'check')}<span><strong>${review.decision === 'affected' ? 'Affects this device' : 'Not our device'}</strong> · ${day(review.reviewed_at)}${review.note ? ' · ' + esc(review.note) : ''}${review.fault_id ? ' · <a href="#events">fault logged</a>' : ''}</span>
       <button class="link-btn" data-r="undo" data-key="${esc(m.key)}" data-device="${device.id}">Change</button></div>`
    : `<div class="recall-actions"><button class="primary small" data-r="affected" data-key="${esc(m.key)}" data-device="${device.id}">Affects this device</button>
       <button class="secondary small" data-r="not-affected" data-key="${esc(m.key)}" data-device="${device.id}" data-title="${esc(title)}">Not our device</button>
       <button class="link-btn" data-r="details" data-key="${esc(m.key)}" data-device="${device.id}">Details ${icon('arrow')}</button></div>`;
  return `<article class="recall-row ${review ? 'is-reviewed' : ''}">
    <div class="recall-tags">${classBadge(m.classification)}${chip(LEVEL_INFO[m.level][1], LEVEL_INFO[m.level][0])}${indiaChip(m)}</div>
    <p class="recall-meta">${esc(m.source)}${m.reference ? ' · ' + esc(m.reference) : ''}${m.date ? ' · ' + day(m.date) : ''}${m.status ? ' · ' + esc(m.status) : ''}</p>
    <h3 class="clamp">${esc(m.product)}</h3>
    ${m.reason ? `<p class="recall-reason clamp">${esc(m.reason)}</p>` : ''}
    <p class="why">${icon('check')}${m.reasons.map(esc).join(' · ')}</p>
    ${actions}</article>`;
}

function equipmentTab(){
  const devicesWith = recallData.devices.filter(d => d.matches.length);
  const clear = recallData.devices.filter(d => d.checkable && !d.matches.length);
  const order = d => -d.matches.filter(m => !m.review && m.level !== 'type').length * 1000 - d.matches.filter(m => !m.review).length;
  const cards = [...devicesWith].sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name)).map(d => {
    const strong = d.matches.filter(m => m.level !== 'type' || m.review), weak = d.matches.filter(m => m.level === 'type' && !m.review);
    const open = d.matches.filter(m => !m.review && m.level !== 'type').length;
    return `<section class="panel device-recalls">
      <div class="panel-head"><div class="asset">${'<span class="asset-mark">' + icon('device') + '</span>'}<span><strong>${esc(d.name)}</strong><small>${esc(d.asset_tag)} · ${esc(d.location)} · ${esc([d.manufacturer, d.model].filter(Boolean).join(' '))}${d.serial_number ? ' · SN ' + esc(d.serial_number) : ''}</small></span></div>
        <div class="head-side">${open ? badge(open + ' to review', 'coral') : badge('Reviewed', 'green')}<button class="link-btn" data-r="edit-details" data-device="${d.id}">Edit details</button></div></div>
      ${strong.map(m => recallRow(m, d)).join('')}
      ${weak.length ? `<details class="weak"><summary>${weak.length} other ${esc(d.manufacturer)} ${esc(d.name.toLowerCase())} recall${weak.length > 1 ? 's' : ''} from the last 3 years. Usually not yours; open to check.</summary>
        ${weak.slice(0, 15).map(m => recallRow(m, d)).join('')}${weak.length > 15 ? `<p class="muted">Showing the 15 most relevant. Add a model or serial number to narrow results.</p>` : ''}</details>` : ''}
      ${!d.serial_number && strong.some(m => m.level === 'model') ? `<p class="hint">${icon('book')}Tip: add this device's serial number so Relay can tell you if your exact unit is listed.</p>` : ''}
    </section>`;
  }).join('');
  if (!recallData.summary.checked) return `<div class="panel empty-state"><span class="tile amber">${icon('device')}</span><h2>Add device details to start checking</h2>
    <p>Recalls name the manufacturer and model, so Relay needs them for each device. It takes about a minute: copy them from the label on each device.</p>
    <button class="primary" data-r="edit-details">${icon('plus')}Add details</button></div>`;
  return `${cards || `<div class="panel empty-state"><span class="tile green">${icon('check')}</span><h2>No recalls found for your equipment</h2><p>Relay checks again whenever you open this page. Recorded notices are matched immediately.</p></div>`}
    ${clear.length ? `<div class="panel all-clear"><h2>${icon('check')}No recalls found</h2><div class="clear-list">${clear.map(d => `<span>${esc(d.name)} <small>${esc([d.manufacturer, d.model].filter(Boolean).join(' '))}</small></span>`).join('')}</div></div>` : ''}`;
}

function noticesTab(){
  const region = regionOf(), notices = recallData.notices;
  return `<div class="notice-intro panel"><div><h2>${esc(region.notices)}</h2>
      <p>${esc(region.noticeHint)} arrive by email, letter or on the regulator's website. Add each one here and Relay instantly checks it against every device you own.</p>
      <div class="source-links">${region.links.map(([label, url]) => `<a href="${url}" target="_blank" rel="noopener noreferrer">${esc(label)} ${icon('arrow')}</a>`).join('')}</div></div>
      <button class="primary" data-r="add-notice">${icon('plus')}Add notice</button></div>
    ${notices.length ? notices.map(n => {
      const hits = recallData.devices.filter(d => d.matches.some(m => m.key === 'NOTICE:' + n.id));
      return `<article class="panel recall-row notice">
        <div class="recall-tags">${classBadge(n.classification)}${chip(n.source, n.source === 'CDSCO alert' ? 'saffron' : 'blue')}${hits.length ? chip(`Matches ${hits.length} device${hits.length > 1 ? 's' : ''}`, 'coral') : chip('No matching devices', 'grey')}</div>
        <p class="recall-meta">${esc(n.manufacturer)}${n.reference ? ' · Ref ' + esc(n.reference) : ''} · Issued ${day(n.issued_on)}</p>
        <h3>${esc(n.product)}${n.models ? ' · ' + esc(n.models) : ''}</h3>
        ${n.action ? `<p class="recall-reason">${esc(n.action)}</p>` : ''}
        ${n.lots ? `<p class="muted">Affected serials/lots: ${esc(n.lots)}</p>` : ''}
        <div class="recall-actions">${n.url ? `<a class="link-btn" href="${esc(n.url)}" target="_blank" rel="noopener noreferrer">Open notice ${icon('arrow')}</a>` : ''}
          ${hits.length ? `<span class="muted">${hits.map(d => esc(d.name)).join(', ')}</span>` : ''}
          <button class="link-btn danger" data-r="delete-notice" data-id="${n.id}">Remove</button></div></article>`;
    }).join('') : `<div class="panel empty-state"><span class="tile purple">${icon('book')}</span><h2>No notices recorded yet</h2><p>When you receive a ${data.country === 'IN' ? 'CDSCO alert or a manufacturer field safety notice' : 'manufacturer recall letter'}, choose <strong>Add notice</strong>.</p></div>`}`;
}

function feedTab(){
  if (!recallData.feed.length) return `<div class="panel empty-state"><h2>US FDA is unreachable</h2><p>Connect to the internet and choose Check now.</p></div>`;
  const query = feedQuery.trim().toLowerCase();
  const rows = recallData.feed.filter(m => (feedClass === 'All' || m.classification === feedClass) && (!feedIndia || m.india)
    && (!query || [m.firm, m.product, m.reason, m.reference].join(' ').toLowerCase().includes(query)));
  return `<div class="toolbar"><input id="feed-search" placeholder="Search maker, product or reason" value="${esc(feedQuery)}" aria-label="Search recalls">
    <select id="feed-class" aria-label="Recall class">${['All', ...Object.keys(CLASS_INFO)].map(c => `<option ${c === feedClass ? 'selected' : ''}>${c}</option>`).join('')}</select>
    ${data.country === 'IN' ? `<label class="check"><input type="checkbox" id="feed-india" ${feedIndia ? 'checked' : ''}>Only recalls that may reach India</label>` : ''}</div>
    <p class="muted">The 30 most recent US FDA device recalls. Recalls that match your equipment appear under “Your equipment”.</p>
    ${rows.length ? rows.map(m => `<article class="panel recall-row">
      <div class="recall-tags">${classBadge(m.classification)}${indiaChip(m)}</div>
      <p class="recall-meta">${esc(m.firm)} · ${esc(m.reference)} · ${day(m.date)}</p>
      <h3 class="clamp">${esc(m.product)}</h3><p class="recall-reason clamp">${esc(m.reason)}</p>
      <div class="recall-actions"><button class="link-btn" data-r="details" data-key="${esc(m.key)}">Details ${icon('arrow')}</button></div></article>`).join('')
      : '<p class="empty panel">No recalls match these filters.</p>'}`;
}

function findMatch(key, deviceId){
  const device = recallData.devices.find(d => d.id === deviceId);
  return device?.matches.find(m => m.key === key) || recallData.feed.find(m => m.key === key);
}

function detailsDialog(key, deviceId){
  const m = findMatch(key, deviceId); if (!m) return;
  const rows = [['Manufacturer', m.firm], ['Product', m.product], ['Reason', m.reason], ['What to do', m.action !== m.reason ? m.action : ''],
    ['Affected codes / lots', m.codes], ['Distribution', m.distribution], ['Quantity', m.quantity], ['Status', m.status], ['Reported', day(m.date)]].filter(([, v]) => v);
  modal(m.reference || 'Recall details', `<div class="details recall-details">
    <div class="recall-tags">${classBadge(m.classification)}${m.level ? chip(LEVEL_INFO[m.level][1], LEVEL_INFO[m.level][0]) : ''}${indiaChip(m)}</div>
    <dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
    ${m.url ? `<a class="link-btn" href="${esc(m.url)}" target="_blank" rel="noopener noreferrer">Open ${m.source === 'US FDA' ? 'FDA record' : 'original notice'} ${icon('arrow')}</a>` : ''}
    ${deviceId && m.review === null ? `<div class="form-actions"><button class="secondary" data-r="not-affected" data-key="${esc(m.key)}" data-device="${deviceId}" data-title="${esc((m.reference ? m.reference + ' · ' : '') + m.product)}">Not our device</button><button class="primary" data-r="affected" data-key="${esc(m.key)}" data-device="${deviceId}">Affects this device</button></div>` : ''}</div>`);
}

function affectedDialog(key, deviceId){
  const m = findMatch(key, deviceId), d = devices.get(deviceId); if (!m || !d) return;
  const serious = m.classification === 'Class I';
  modal('Recall affects this device', `<form class="form" data-rform="affected">
    <div class="review-summary">${classBadge(m.classification)}<p><strong>${esc(d.name)}</strong> · ${esc(d.asset_tag)}</p><p class="muted clamp">${esc(m.product)}</p></div>
    <input type="hidden" name="source_key" value="${esc(key)}"><input type="hidden" name="equipment_id" value="${deviceId}">
    <input type="hidden" name="title" value="${esc(((m.reference ? m.reference + ' · ' : '') + m.product).slice(0, 300))}">
    <label class="check-row"><input type="checkbox" name="out_of_service" ${serious ? 'checked' : ''}><span><strong>Take the device out of service now</strong><small>Logs a fault so lost hours are counted. Close it from the Event log after the manufacturer's fix.${serious ? ' Recommended for Class I recalls.' : ''}</small></span></label>
    <label>Out of service since<input type="datetime-local" name="timestamp" value="${data.as_of}"></label>
    <label>Note (optional)<textarea name="note" maxlength="500" placeholder="e.g. Engineer informed, awaiting manufacturer visit"></textarea></label>
    <p class="error" role="alert"></p><div class="form-actions"><button type="button" class="secondary" data-action="cancel">Cancel</button><button class="primary" type="submit">Save</button></div></form>`);
}

function detailsForm(only){
  const list = only ? [devices.get(only)] : [...data.equipment].sort((a, b) => !a.manufacturer - !b.manufacturer || a.name.localeCompare(b.name));
  modal(only ? 'Edit device details' : 'Device details for recall checks', `<form class="form" data-rform="details">
    <p>Copy these from the label or rating plate on the device. Manufacturer is required for checks; model and serial number make them exact.</p>
    <datalist id="makers">${MAKERS.map(m => `<option value="${m}">`).join('')}</datalist>
    <div class="details-grid"><span>Device</span><span>Manufacturer</span><span>Model</span><span>Serial / lot</span>
    ${list.map(d => `<div class="details-device"><strong>${esc(d.name)}</strong><small>${esc(d.asset_tag)}</small></div>
      <input name="manufacturer-${d.id}" list="makers" maxlength="80" value="${esc(d.manufacturer || '')}" aria-label="${esc(d.name)} manufacturer" placeholder="e.g. Philips">
      <input name="model-${d.id}" maxlength="80" value="${esc(d.model || '')}" aria-label="${esc(d.name)} model" placeholder="e.g. MX450">
      <input name="serial_number-${d.id}" maxlength="80" value="${esc(d.serial_number || '')}" aria-label="${esc(d.name)} serial number" placeholder="Optional">`).join('')}</div>
    <p class="error" role="alert"></p><div class="form-actions"><button type="button" class="secondary" data-action="cancel">Cancel</button><button class="primary" type="submit">Save and check</button></div></form>`);
  $('#dialog form').dataset.ids = list.map(d => d.id).join(',');
}

function noticeForm(){
  const india = data.country === 'IN';
  modal('Add a recall notice', `<form class="form" data-rform="notice">
    <p>Enter what the notice says. Relay matches it against every device by manufacturer, model and serial/lot number.</p>
    <div class="two"><label>Source<select name="source">${['CDSCO alert', 'Manufacturer notice (FSN)', 'Distributor notice', 'State health department', 'Other']
      .filter(s => india || !['CDSCO alert', 'State health department'].includes(s)).map(s => `<option>${s}</option>`).join('')}</select></label>
    <label>Reference number<input name="reference" maxlength="80" placeholder="${india ? 'e.g. FSN-2026-014' : 'e.g. FSCA-1234'}"></label></div>
    <div class="two"><label>Manufacturer<input name="manufacturer" list="makers" maxlength="80" required></label>
    <label>Date issued<input type="date" name="issued_on" value="${data.as_of.slice(0, 10)}" max="${data.as_of.slice(0, 10)}" required></label></div>
    <datalist id="makers">${MAKERS.map(m => `<option value="${m}">`).join('')}</datalist>
    <label>Product name<input name="product" maxlength="200" required placeholder="e.g. Infusion pump"></label>
    <label>Affected models (optional)<input name="models" maxlength="300" placeholder="e.g. Infusomat Space, Perfusor Space"></label>
    <label>Affected serial or lot numbers (optional)<textarea name="lots" maxlength="1000" placeholder="Separate with commas"></textarea></label>
    <label>How serious is it?<select name="classification">${Object.entries(CLASS_INFO).map(([c, [, word, text]]) => `<option value="${c}">${c}: ${word}. ${text}</option>`).join('')}</select></label>
    <label>What the notice asks you to do (optional)<textarea name="action" maxlength="1000"></textarea></label>
    <label>Link to the notice (optional)<input name="url" type="url" maxlength="500" placeholder="https://"></label>
    <p class="error" role="alert"></p><div class="form-actions"><button type="button" class="secondary" data-action="cancel">Cancel</button><button class="primary" type="submit">Add notice</button></div></form>`);
}

async function afterSave(message, toTab){
  if ($('#dialog').open) $('#dialog').close();
  notify(message);
  if (toTab) recallTab = toTab;
  await refresh();
  await loadRecalls();
}

document.addEventListener('click', async e => {
  const b = e.target.closest('[data-r]'); if (!b) return;
  const key = b.dataset.key, device = Number(b.dataset.device);
  try {
    switch (b.dataset.r) {
      case 'country':
        await post('settings', {country:b.dataset.code});
        notify(`Region set to ${REGIONS[b.dataset.code].name}`);
        await refresh(); updateRecallBadge(); if (!recallData) loadRecalls();
        break;
      case 'refresh':
        b.disabled = true; b.innerHTML = `<span class="spinner small"></span>Checking…`;
        await loadRecalls(true); notify('Recall check complete');
        break;
      case 'tab': recallTab = b.dataset.tab; drawRecalls(); break;
      case 'details': detailsDialog(key, device || null); break;
      case 'affected': affectedDialog(key, device); break;
      case 'not-affected':
        await post('recall-reviews', {source_key:key, equipment_id:device, decision:'not_affected', title:b.dataset.title || key});
        await afterSave('Marked as not affecting this device');
        break;
      case 'undo':
        if (!confirm('Change this decision? Existing faults stay open. Reapplying this recall will reuse its open fault.')) return;
        await post('recall-reviews', {source_key:key, equipment_id:device, decision:'undo'});
        await afterSave('Review cleared. Choose again.');
        break;
      case 'edit-details': detailsForm(device || null); break;
      case 'add-notice': noticeForm(); break;
      case 'delete-notice':
        if (!confirm('Remove this notice? Reviews linked to it are removed too. Logged faults stay in the Event log.')) return;
        await post('notices/delete', {id:Number(b.dataset.id)});
        await afterSave('Notice removed');
        break;
    }
  } catch (error) { notify(error.message); }
});

document.addEventListener('submit', async e => {
  const f = e.target.closest('[data-rform]'); if (!f) return;
  e.preventDefault();
  const fields = Object.fromEntries(new FormData(f)), submit = f.querySelector('[type=submit]');
  submit.disabled = true;
  try {
    if (f.dataset.rform === 'details') {
      const items = f.dataset.ids.split(',').map(Number).map(id => ({id, manufacturer:fields['manufacturer-' + id], model:fields['model-' + id], serial_number:fields['serial_number-' + id]}));
      await post('equipment/details', {items});
      await afterSave('Device details saved. Checking recalls…');
    } else if (f.dataset.rform === 'notice') {
      await post('notices', fields);
      await afterSave('Notice added and checked against your equipment', 'notices');
    } else {
      await post('recall-reviews', {...fields, equipment_id:Number(fields.equipment_id), decision:'affected', out_of_service:'out_of_service' in fields});
      await afterSave('out_of_service' in fields ? 'Marked affected. Device taken out of service.' : 'Marked as affecting this device');
    }
  } catch (error) { f.querySelector('.error').textContent = error.message; }
  finally { submit.disabled = false; }
});

window.addEventListener('hashchange', () => { if ($('#dialog').open) $('#dialog').close(); });

document.addEventListener('input', e => {
  if (e.target.id === 'feed-search') { feedQuery = e.target.value; const pos = e.target.selectionStart; drawRecalls(); const box = $('#feed-search'); box.focus(); box.setSelectionRange(pos, pos); }
});
document.addEventListener('change', e => {
  if (e.target.id === 'feed-class') { feedClass = e.target.value; drawRecalls(); }
  if (e.target.id === 'feed-india') { feedIndia = e.target.checked; drawRecalls(); }
});
