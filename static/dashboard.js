'use strict';

function lostTimeChart(){
  const series = data.daily;
  const peak = Math.max(...series.map(d=>d.minutes));
  const top = Math.max(1, Math.ceil(peak/60));
  const points = series.map((d,i)=>[1000*i/(series.length-1), 180-174*d.minutes/(top*60)]);
  const line = points.map(p=>p.join(',')).join(' ');
  const last = series.length-1;
  return `<section class="panel trend"><div class="panel-head">
    <div><h2>Daily downtime</h2><p>Working hours lost across all devices</p></div>
    <output for="trend-day" id="trend-value"></output></div>
    <div class="plot">
      <div class="scale"><span>${top} h</span><span>${top/2} h</span><span>0 h</span></div>
      <div class="graph">
        <svg viewBox="0 0 1000 180" preserveAspectRatio="none" aria-hidden="true">
          <defs><linearGradient id="area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="currentColor" stop-opacity=".28"/>
            <stop offset="100%" stop-color="currentColor" stop-opacity=".015"/></linearGradient></defs>
          <path d="M0 6H1000M0 93H1000M0 179H1000" stroke="var(--line)" fill="none" stroke-dasharray="5 5"/>
          <polygon points="0,180 ${line} 1000,180" fill="url(#area)"/>
          <polyline points="${line}" fill="none" stroke="currentColor" stroke-width="2.6"
            stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
        </svg>
        <span class="cursor"><i></i></span>
        <input id="trend-day" type="range" aria-label="Inspect daily downtime" min="0" max="${last}" value="${last}">
      </div>
      <div class="dates">${[0,1,2,3].map(i=>{
        const iso = series[Math.round(last*i/3)].date;
        return '<span>'+shortDate(iso)+'</span>';
      }).join('')}</div></div>
    <div class="chart-foot">${icon('clock')}<span>${schedule()}</span>${hospitalAction('day','View reports','','link-btn')}<button class="link-btn" data-action="schedule">Edit hours</button><button class="link-btn" id="holidays">Holidays</button></div>
  </section>`;
}

const shortDate = iso => new Date(iso+'T00:00').toLocaleDateString(undefined,{day:'numeric',month:'short'});
function bindTrend(series){
  const input = $('#trend-day');
  const top = Math.max(1, Math.ceil(Math.max(...series.map(d=>d.minutes))/60));
  const cursor = $('.graph .cursor');
  function inspect(){
    const point = series[input.valueAsNumber];
    const text = shortDate(point.date)+' · '+hours(point.minutes)+' h';
    $('#trend-value').textContent = text;
    input.setAttribute('aria-valuetext',text);
    cursor.style.left = (100*input.valueAsNumber/(series.length-1))+'%';
    cursor.querySelector('i').style.top = (100-100*174*point.minutes/(top*60*180))+'%';
  }
  input.oninput = inspect;
  input.onclick=dayDrill;
  input.onkeydown=e=>{if(e.key==='Enter')dayDrill();};
  input.onpointermove = event => {
    if (event.pointerType==='mouse' && !event.buttons){
      const rect=input.getBoundingClientRect();
      input.value=Math.round((event.clientX-rect.left)*(series.length-1)/rect.width);
      inspect();
    }
  };
  inspect();
}

function serviceQueue(){
  const plans = data.equipment.filter(d=>d.plan).sort(serviceOrder);
  const due = plans.filter(needsService).length;
  return `<section class="panel upcoming">
    <div class="panel-head"><div><h2>Service calendar</h2>
      <p>${due?due+' to review':'No reminders due'} · ${plans.length} planned</p></div>
      <button class="link-btn" data-pdf="fleet" title="Download maintenance report">${icon('download')}PDF</button>
    </div>
    ${plans.length?plans.slice(0,3).map(d=>`<button class="plan-line" data-detail="${d.id}">
      <span><strong>${esc(d.name)}</strong><small>${esc(d.asset_tag)} · ${shortDate(d.plan.due_on)}</small></span>
      ${serviceBadge(d)}</button>`).join(''):'<p class="empty">Schedule your first service to see upcoming work here.</p>'}
    <a class="link-btn" href="#maintenance">Manage maintenance ${icon('arrow')}</a>
  </section>`;
}

function overview(){
  const list=data.equipment, total=list.length;
  const {available,repair:repairing,down}=data.counts;
  const lost=list.reduce((sum,d)=>sum+d.minutes,0);
  const sorted=list.filter(d=>d.minutes>0).sort((a,b)=>b.minutes-a.minutes||a.name.localeCompare(b.name)).slice(0,5);
  const percent=total?100*available/total:0, second=total?100*(available+repairing)/total:0;
  const gradient=total?`conic-gradient(#18a48a 0 ${percent}%,#eda63b ${percent}% ${second}%,#e46658 ${second}% 100%)`:'#e5e7ed';
  const alerts=recallData?.summary?.attention??data.recall_summary?.attention;
  const late = data.faults.filter(f=>f.overdue).length;
  const renewals = list.filter(expiring).length;
  const mine = data.faults.filter(f=>f.owner===account.id&&!f.closed).length;
  return `${isAdmin()&&data.backup_error?'<button class="secondary danger" id="backup-warning">'+esc(data.backup_error)+'</button>':''}
  <div class="metrics">
    ${metric('Fleet availability',total?Math.round(percent)+'%':'—',available+' of '+total+' devices available','check','green')}
    ${metric('Unavailable',data.counts.unavailable,repairing+' in repair · '+down+' down','tool','coral')}
    ${metric('Service reminders',list.filter(needsService).length,list.filter(d=>d.plan?.days_left<0).length+' overdue','calendar','amber')}
    ${metric('Working hours lost',hours(lost)+'<span class="unit">h</span>',`Last ${data.days} calendar days`,'clock','purple')}
  </div>
  <div class="queue-links">
    <a href="#tasks">${icon('tool')} ${account.role==='Technician'?mine+' assigned to me · ':''}${late} critical overdue ${icon('arrow')}</a>
    <a href="#costs">${icon('layers')} ${rupees(list.reduce((sum,d)=>sum+d.cost_paise,0))} in repairs · ${renewals} devices due or expired ${icon('arrow')}</a>
  </div>
  ${alerts?`<a class="callout recall-callout" href="#recalls"><span class="tile coral">${icon('shield')}</span>
    <div><strong>${alerts} recall${alerts>1?'s':''} may affect your equipment</strong></div>Review ${icon('arrow')}</a>`:''}
  <div class="insights">${lostTimeChart()}${serviceQueue()}</div>
  ${statusBoard()||'<a class="callout" href="#equipment">Add your first device in Equipment →</a>'}
  <div class="analytics"><article class="panel"><div class="panel-head"><div><h2>Downtime by equipment</h2>
    <p>Devices with the most lost working hours</p></div><span class="hours-label">${data.days} days</span></div>
    ${sorted.length?`<div class="bars">${sorted.map(d=>`<button class="bar-row" data-detail="${d.id}">
      <span class="bar-name" title="${esc(d.name+' · '+d.asset_tag)}">${esc(d.name)}</span>
      <span class="track"><span class="fill" style="width:${100*d.minutes/sorted[0].minutes}%"></span></span>
      <span class="bar-value">${hours(d.minutes)} h</span></button>`).join('')}</div>`:'<p class="empty">No working hours lost in this period.</p>'}
    </article>
    <article class="panel status-panel"><div class="panel-head"><h2>Fleet breakdown</h2></div>
    <div class="status-body"><div class="donut-wrap"><div class="donut" style="background:${gradient}">
      <div class="hole"><b>${total}</b><small>devices</small></div></div></div>
    <div class="legend">${[['Available',available,''],['In repair',repairing,'repair'],['Out of service',total-available-repairing,'down']].map(([s,n,c])=>`<div><i class="dot ${c}"></i>${hospitalAction("status",s,s,"link-btn")}<b>${n}</b></div>`).join('')}</div></div></article></div>
    <article class="panel table-panel"><div class="panel-head"><div><h2>Hospital activity</h2><span id="live-state">Live</span></div>
      <a href="#events" class="link-btn">Event log ${icon('arrow')}</a></div><div id="hospital-feed" aria-live="polite">${feedHTML(data.hospital.feed)}</div></article>
    ${!data.country&&isAdmin()?`<a class="callout recall-setup" href="#recalls"><span class="tile purple">${icon('shield')}</span>
      <div><strong>Turn on recall checks</strong><p>Enable India recall checks for your equipment.</p></div>Set up ${icon('arrow')}</a>`:''}`;
}

function setupTheme(){
  const system=window.matchMedia('(prefers-color-scheme: dark)');
  const buttons=document.querySelectorAll('[data-mode]');
  let mode='system';
  try { mode=localStorage.getItem('relay-theme')||localStorage.getItem('relay-dashboard')||mode; } catch {}
  function apply(){
    document.body.dataset.theme=mode==='system'?(system.matches?'dark':'light'):mode;
    buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
  }
  buttons.forEach(b=>b.onclick=()=>{
    mode=b.dataset.mode;
    try { localStorage.setItem('relay-theme',mode); } catch {}
    apply();
  });
  system.addEventListener('change',apply);
  apply();
}
