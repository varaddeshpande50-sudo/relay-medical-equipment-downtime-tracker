'use strict';
// Shared device tools. ui.js supplies the dashboard, dialog and rendering helpers.
const needsService = d => d.plan && d.plan.days_left <= d.plan.remind_days;
const serviceOrder = (a,b) => (a.plan?.days_left ?? Infinity) - (b.plan?.days_left ?? Infinity)
  || a.asset_tag.localeCompare(b.asset_tag);

function pdfButton(device='fleet'){
  return `<button class="secondary" data-pdf="${device}">${icon('download')}${device==='fleet'?'Maintenance PDF':'Device PDF'}</button>`;
}

function pdfDialog(device){
  const d = device==='fleet'?null:devices.get(Number(device));
  if (!d && device!=='fleet') return;
  modal('Maintenance report', `<form id="pdf-form" class="form">
    <p><strong>${d?esc(d.name)+' · '+esc(d.asset_tag):'All equipment'}</strong></p>
    <p>Includes reliability, current plans and completed services. ${d?'Also includes all fault and repair history.':''}</p>
    <label>Service history<select name="days">${[7,30,90].map(n=>
      `<option value="${n}" ${days===n?'selected':''}>Last ${n} days</option>`).join('')}</select></label>
    <p role="alert" class="error"></p>
    <button type="submit" class="primary">${icon('download')}Download PDF</button></form>`);
  $('#pdf-form').onsubmit = async event => {
    event.preventDefault();
    const form=event.currentTarget, submit=form.querySelector('button');
    const query=new URLSearchParams(new FormData(form));
    if (d) query.set('device',d.id);
    submit.disabled=true;
    try {
      const response=await relayFetch('/api/maintenance.pdf?'+query);
      if (!response.ok) throw Error((await response.json()).error);
      const blob=await response.blob();
      if (!form.isConnected || !$('#dialog').open) return;
      const a=document.createElement('a');
      a.href=URL.createObjectURL(blob);
      a.download=response.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/)?.[1]||'relay-maintenance.pdf';
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(()=>URL.revokeObjectURL(a.href),60000);
      $('#dialog').close();
    } catch(error) {
      form.querySelector('.error').textContent=error.message;
    } finally { submit.disabled=false; }
  };
}

function serviceBadge(d){
  const plan = d.plan;
  if (!plan) return badge('No plan','grey');
  return badge(plan.state, plan.days_left<0?'coral':needsService(d)?'amber':'green');
}

function serviceButtons(d){
  return `<div class="tile-actions">
    ${d.plan?`<button class="primary small" data-service="complete" data-id="${d.id}">Log service</button>`:''}
    <button class="secondary small" data-service="save" data-id="${d.id}">${d.plan?'Edit plan':'Schedule service'}</button>
  </div>`;
}

function servicePage(){
  const list = [...data.equipment].sort(serviceOrder);
  if (!list.length) return '<div class="panel empty">Add equipment to start scheduling preventive maintenance.</div>';
  const overdue = list.filter(d=>d.plan?.days_left<0).length;
  const soon = list.filter(d=>needsService(d) && d.plan.days_left>=0).length;
  const planned = list.filter(d=>d.plan).length;
  return `<div class="service-counts">
    ${badge(overdue+' overdue','coral')}${badge(soon+' due today or soon','amber')}
    ${badge((planned-overdue-soon)+' scheduled','green')}${badge((list.length-planned)+' without a plan','grey')}
  </div><section class="panel service-list" aria-label="Service plans">
    ${list.map(d=>`<article class="service-row">
      <div><button class="asset-button" data-detail="${d.id}">${asset(d)}</button>
        <small>${esc(d.location)} · Last service ${day(d.services[0]?.completed_on)||'not recorded'}</small></div>
      <div>${serviceBadge(d)} ${d.plan?`<strong>${day(d.plan.due_on)}</strong>
        <small>${d.plan.repeat_days?'Every '+d.plan.repeat_days+' days':'One time'} · ${d.plan.remind_days?'Remind '+d.plan.remind_days+' days before':'Remind on due date'}</small>`:''}</div>
      ${serviceButtons(d)}</article>`).join('')}
  </section>`;
}

function serviceDetails(d){
  return `<section class="service-details"><h3>Preventive maintenance</h3>
    <p>${serviceBadge(d)} ${d.plan?day(d.plan.due_on):''}</p>
    ${serviceButtons(d)}
    ${d.services.length?`<details><summary>Service history (${d.services.length})</summary>
      ${d.services.map(s=>`<p><strong>${day(s.completed_on)}</strong> · Due ${day(s.due_on)}<br>${esc(s.note)} ${s.proof?downloadFile(s.proof,'Verified checklist · Evidence'):''}</p>`).join('')}
    </details>`:''}</section>`;
}

function serviceForm(d, action){
  const plan = d.plan;
  const today = data.as_of.slice(0,10);
  if (action!=='save' && !plan) { notify('This plan changed. Refresh and try again.'); return; }
  const title = action==='save'?(plan?'Edit plan':'Schedule service'):action==='complete'?'Log service':'Cancel plan';
  let fields;
  if (action==='save'){
    fields = `<label>Next service date<input type="date" name="due_on" required value="${plan?.due_on||''}"></label>
      <label>Repeat every (days)<input type="number" name="repeat_days" min="1" max="3650"
        placeholder="Leave blank for one service" value="${plan?.repeat_days??''}"></label>
      <label>Remind me this many days before<input type="number" name="remind_days" min="0" max="365" required value="${plan?.remind_days??7}"></label>
      <label class="check-row"><input type="checkbox" name="verified" checked ${plan?.verified?'disabled':''}>Require a checklist and evidence to log service</label>
      <p class="muted">Reminders appear on Overview and Maintenance. Use 0 for a reminder on the due date.</p>
      ${plan?`<button type="button" class="link-btn" data-service="cancel" data-id="${d.id}">Cancel this plan</button>`:''}`;
  } else if (action==='complete'){
    fields = `<label>Service date<input type="date" name="completed_on" value="${today}" max="${today}" required></label>
      <label>Work performed (optional)<textarea name="note" maxlength="500"></textarea></label>
      ${plan.verified?data.quality.checks.map((c,i)=>`<label class="check-row"><input type="checkbox" name="item${i}" required>${esc(c)}</label>`).join('')+fileField('proof','Service evidence').replace('type="file"','type="file" required'):''}
      <p class="muted">${plan.repeat_days?'Next service will be due '+plan.repeat_days+' days after this service.':'This completes the one-time plan.'} Open faults stay open.</p>`;
  } else {
    fields = '<p>Stop reminders for this plan? Completed services stay in the device history.</p>';
  }
  modal(title, `<form class="form" id="service-form">
    <p><strong>${esc(d.name)}</strong> · ${esc(d.asset_tag)}${plan?' · Due '+day(plan.due_on):''}</p>
    ${fields}<p class="error" role="alert"></p>
    <div class="form-actions"><button type="button" class="secondary" data-action="cancel">Close</button>
    <button type="submit" class="primary">${action==='save'?'Save plan':title}</button></div></form>`);
  $('#service-form').onsubmit = async e => {
    e.preventDefault();
    const form = e.currentTarget, submit = form.querySelector('[type=submit]');
    const fields = Object.fromEntries(new FormData(form));
    if (action==='save'){
      fields.verified = !!plan?.verified||fields.verified==='on';
      fields.remind_days = Number(fields.remind_days);
      fields.repeat_days = fields.repeat_days ? Number(fields.repeat_days) : null;
    }
    submit.disabled = true;
    try {
      if(action==='complete'&&plan.verified){
        fields.proof=await encodeFile(fields.proof);
        fields.checklist=data.quality.checks.filter((c,i)=>fields['item'+i]);
      }
      await post('maintenance', {...fields, equipment_id:d.id, plan_id:plan?.id??null, action});
      if (form.isConnected) $('#dialog').close();
      notify({save:'Service plan saved',complete:'Service logged',cancel:'Service plan cancelled'}[action]);
      await refresh();
    } catch (error) {
      form.querySelector('.error').textContent = error.message;
      submit.disabled = false;
    }
  };
}

function showLabel(d){
  const code = d.label_code;
  const src = branchPath()+'/api/label.svg?code='+code;
  modal('Equipment QR label', `<div class="details">
    <div class="qr-label"><strong>Relay · ${esc(d.asset_tag)}</strong>
      <small>${data.secure_url?'Secure phone access':data.mobile_url?'Phone · Same Wi-Fi':'Local computer'}</small>
      <img src="${src}" alt="QR code for this device’s history">
      <b>${esc(d.name)}</b><code>${code.match(/.{4}/g).join(' ').toUpperCase()}</code></div>
    ${data.secure_url?'<p>Scan and sign in over HTTPS to report a fault, attach photos or update a repair.</p>':data.mobile_url?`<p><strong>Phone access is on</strong> · ${esc(data.mobile_url)}<br>
      Scan with your phone’s camera on the same Wi-Fi. Use a one-time PIN for this device only. The phone view is read only.</p>
      <button class="secondary" data-phone="${code}">Get phone PIN</button><output aria-live="polite"></output>`:
      `<p><strong>Local label</strong> · Scan on this computer or enter the printed code.</p>
       <details><summary>Use a phone on the same Wi-Fi</summary>
       <p>Restart Relay with <code>python app.py --mobile</code>, keeping any database options. Open this label again to get the phone QR code. Use fictional data on trusted Wi-Fi only. The connection uses HTTP.</p></details>`}

    <div class="tile-actions"><button class="primary" id="print-label" disabled>Print label</button>
      <a class="secondary" href="${src}" download="relay-${code}.svg">Save QR (SVG)</a>
      <button class="link-btn" data-detail="${d.id}">History</button></div>
    <p class="error" role="alert"></p></div>`);
  const image = $('.qr-label img'), print = $('#print-label');
  print.onclick = () => window.print();
  image.onload = () => print.disabled = false;
  image.onerror = () => {
    if (image.isConnected) $('#dialog .error').textContent = 'Could not load this label. Refresh and try again.';
  };
  if (image.complete && image.naturalWidth) print.disabled = false;
}

function findLabel(input){
  // Look up the identifier locally. Never navigate to a URL supplied by a scanner.
  const prefix=data.secure_url?data.secure_url+(branchPath()?branchPath()+'/#a/':'/#asset/'):'';
  if(branchPath()&&/^http:\/\/127\.0\.0\.1:\d+\//.test(input)){
    const local=new URL(input);
    if(local.pathname!==branchPath()+'/'||!local.hash.startsWith('#a/'))return;
    input=local.hash.slice(3);
  }
  if(prefix&&input.startsWith(prefix))input=input.slice(prefix.length);
  const code = input.trim().replace(/^http:\/\/(?:127\.0\.0\.1:\d+\/#asset|[0-9.]+:\d+\/d)\//i,'').replace(/[ -]/g,'').toLowerCase();
  return [...data.equipment,...data.retired].find(d=>d.label_code===code);
}

function scanForm(onScan=d=>detail(d.id),raw=false,certificate=false){
  modal(certificate?'Verify certificate':'Scan equipment', `<form class="form" id="scan-form">
    <label>Label code or scanned link<input name="code" autofocus required autocomplete="off" placeholder="${certificate?'RELAY3-…':'Enter the 12-character code'}"></label>
    <button type="submit" class="primary">${raw?'Verify label':'Open history'}</button>
    <button type="button" class="secondary" id="scan-camera">Use camera</button>
    <video muted autoplay playsinline hidden></video>
    <p class="muted">Use a USB scanner or type the code under the QR. Camera scanning needs a browser with QR detection.</p>
    <p class="error" role="alert"></p></form>`);
  const form = $('#scan-form'), camera = $('#scan-camera'), video = form.querySelector('video');
  const error = form.querySelector('.error');
  const dialog = $('#dialog');
  let stream, timer;
  function stop(){
    clearTimeout(timer);
    stream?.getTracks().forEach(track=>track.stop());
    video.srcObject = null;
    video.hidden = true;
    dialog.removeEventListener('close',stop);
  }
  function open(input){
    const d = raw?input.trim():findLabel(input);
    if (!d) { error.textContent = 'Unknown label. Check the code and workspace.'; return false; }
    stop();
    onScan(d);
    return true;
  }
  form.onsubmit = e => { e.preventDefault(); open(form.elements.code.value); };
  if (!window.BarcodeDetector || !navigator.mediaDevices?.getUserMedia) camera.hidden = true;
  camera.onclick = async () => {
    camera.disabled = true;
    error.textContent = '';
    const active = () => form.isConnected && dialog.open;
    const failed = () => {
      stop();
      camera.disabled = false;
      error.textContent = 'Camera or QR detection unavailable. Enter the code instead.';
    };
    try {
      const detector = new BarcodeDetector({formats:['qr_code']});
      stream = await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}}});
      if (!active()) { stop(); return; }
      dialog.addEventListener('close',stop);
      video.srcObject = stream;
      video.hidden = false;
      await video.play();
      async function read(){
        if (!active()) { stop(); return; }
        try {
          const [match] = await detector.detect(video);
          if (!active()) { stop(); return; }
          if (match && open(match.rawValue)) return;
          timer = setTimeout(read,250);
        } catch { failed(); }
      }
      read();
    } catch { failed(); }
  };
}

document.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.pdf) pdfDialog(b.dataset.pdf);
  if (b.dataset.service) serviceForm(devices.get(Number(b.dataset.id)),b.dataset.service);
  if (b.dataset.label) showLabel(devices.get(Number(b.dataset.label)));
  if (b.id==='scan-label') scanForm();
});
