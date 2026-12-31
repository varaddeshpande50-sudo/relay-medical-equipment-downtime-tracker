'use strict';

// Simplified schematic after Shalivahan2's CC0 district reference (see README).
// Each path is paired with its keyboard-accessible district and a label anchor.
const rajasthanShapes=[
['Sri Ganganagar',278,80,'219,101 240,90 258,58 269,26 298,14 298,25 328,27 315,49 300,51 291,73 315,74 312,105 265,99 244,118 222,113'],
['Hanumangarh',350,88,'328,27 347,32 344,69 398,82 402,110 353,103 312,115 312,105 315,74 291,73 300,51 315,49'],
['Bikaner',235,155,'219,101 222,113 244,118 265,99 312,105 312,115 309,145 328,154 320,185 300,188 299,207 281,203 259,228 245,215 216,200 198,207 180,175 169,178 174,157 190,141 198,114'],
['Churu',348,132,'312,115 353,103 402,110 414,134 405,146 386,139 376,156 360,160 354,195 324,194 320,212 299,207 300,188 320,185 328,154 309,145'],
['Jhunjhunu',408,158,'376,156 386,139 405,146 414,134 441,162 417,167 412,181 400,184 396,199'],
['Sikar',388,210,'376,156 396,199 400,184 412,181 417,167 441,162 432,177 441,188 433,215 400,222 381,238 378,218 355,215 354,195 360,160'],
['Jaisalmer',97,238,'14,261 21,230 49,202 61,177 80,168 95,192 111,193 128,181 169,178 180,175 193,199 166,207 179,238 183,268 173,292 151,283 127,286 106,311 60,304 54,276 31,273'],
['Phalodi',208,230,'193,199 198,207 216,200 245,215 250,249 226,261 212,250 197,273 183,268 179,238 166,207'],
['Jodhpur',237,287,'183,268 197,273 212,250 226,261 250,249 283,255 297,282 293,309 262,311 232,327 219,303 193,300 173,292'],
['Nagaur',294,242,'245,215 259,228 281,203 299,207 320,212 334,246 340,277 321,287 297,282 283,255 250,249'],
['Didwana-Kuchaman',352,229,'320,212 324,194 354,195 355,215 378,218 381,238 371,250 355,249 340,277 334,246','Didwana'],
['Jaipur',413,255,'381,238 400,222 433,215 440,206 453,235 449,273 435,282 393,282 380,276 366,263 371,250'],
['Kotputli-Behror',449,194,'433,215 441,188 453,163 465,171 460,192 440,206','KB'],
['Khairthal-Tijara',480,181,'465,171 483,172 492,154 498,166 494,195 460,192','KT'],
['Alwar',477,215,'440,206 460,192 494,195 514,218 504,240 476,234 453,235'],
['Deeg',521,208,'494,195 515,185 526,210 543,219 519,228 514,218'],
['Bharatpur',523,242,'514,218 519,228 543,219 540,235 551,246 524,266 504,256 504,240'],
['Dausa',475,249,'453,235 476,234 504,240 504,256 490,270 474,261 465,279 449,273'],
['Dholpur',546,269,'524,266 551,246 584,250 571,263 522,290'],
['Karauli',500,287,'474,261 490,270 504,256 524,266 522,290 486,310 472,293 465,279'],
['Sawai Madhopur',462,304,'449,273 465,279 472,293 486,310 467,332 452,329 435,317 435,282','S. M.'],
['Tonk',410,305,'380,276 393,282 435,282 435,317 452,329 401,340 390,334 379,315'],
['Ajmer',359,296,'340,277 355,249 371,250 366,263 380,276 379,315 390,334 369,324 351,323 343,303 321,298 321,287'],
['Beawar',319,310,'297,282 321,287 321,298 343,303 351,323 327,330 310,324 293,309'],
['Barmer',110,339,'60,304 106,311 127,286 151,283 173,292 144,313 172,365 157,387 129,394 126,413 104,394 92,359 91,337 68,339 53,319'],
['Balotra',186,327,'173,292 193,300 219,303 232,327 214,353 184,354 172,365 144,313'],
['Jalore',188,382,'126,413 129,394 157,387 172,365 184,354 214,353 232,327 246,349 237,368 206,397 199,417 153,411'],
['Sirohi',225,409,'199,417 206,397 237,368 255,387 243,434 216,428'],
['Pali',266,344,'232,327 262,311 293,309 310,324 273,382 255,402 255,387 237,368 246,349'],
['Rajsamand',297,370,'273,382 310,324 327,330 309,352 322,384 314,397 291,397','Raj.'],
['Bhilwara',355,355,'327,330 351,323 369,324 390,334 401,340 390,359 402,384 373,397 361,378 322,384 309,352'],
['Bundi',419,353,'401,340 452,329 453,355 420,376 416,389 402,384 390,359'],
['Kota',439,385,'452,329 467,332 471,360 449,378 470,397 445,419 426,422 416,389 420,376 453,355'],
['Baran',486,383,'471,360 505,368 524,357 529,377 499,386 512,408 492,428 470,397 449,378'],
['Jhalawar',453,432,'426,422 445,419 470,397 492,428 496,452 463,441 415,475 401,465 419,458'],
['Chittorgarh',348,399,'322,384 361,378 373,397 360,398 353,428 337,446 314,397','Chit.'],
['Udaipur',279,420,'255,402 273,382 291,397 314,397 337,446 322,438 288,435 294,462 264,472 246,452 250,430 243,434'],
['Salumbar',306,449,'288,435 322,438 324,462 294,462'],
['Pratapgarh',343,460,'322,438 337,446 353,428 369,455 362,491 346,485 324,462'],
['Dungarpur',293,479,'264,472 294,462 324,462 306,505 283,498'],
['Banswara',335,502,'306,505 324,462 346,485 362,491 337,510 351,518 318,526']
];
const scopeNow={district:null,site:null,unit:null};
let lastNetwork,networkPending=false;
const unitsOf=sites=>sites.flatMap(h=>h.devices);
const liveRatio=units=>units.length?100*units.filter(d=>!d.issues).length/units.length:null;
const ratioText=n=>n===null?'—':n.toFixed(1)+'%';
const mapColour=n=>n===null?'#cddfe3':n>=95?'#06796e':n>=80?'#f3b64e':'#c55546';
const placeOf=h=>h.district||'Unassigned';
const scopeBtn=(key,value,title)=>`<button class="link-btn" type="button" data-scope="${key}" data-value="${esc(value)}">${esc(title)}</button>`;
function districtMap(sites){
  return `<svg viewBox="0 0 595 541" class="raj-map" role="group" aria-label="Rajasthan">${rajasthanShapes.map(([name,x,y,path,label])=>{
    const units=unitsOf(sites.filter(h=>placeOf(h)===name)), ratio=liveRatio(units);
    const title=name+' · '+ratioText(ratio)+' · '+units.length;
    const display=label||name;
    return `<g role="button" tabindex="0" aria-label="${title}" aria-pressed="${scopeNow.district===name}" data-scope="district" data-value="${name}">
      <title>${title}</title><polygon fill="${mapColour(ratio)}" points="${path}"/>
      <text x="${x}" y="${y+3}" fill="${ratio===null||ratio>=80&&ratio<95?'#15344b':'white'}" font-size="${display.length>=8?8:10}">${display}</text></g>`;
  }).join('')}</svg><div class="map-key">${[[100,'≥95%'],[80,'80–95%'],[0,'<80%'],[null,'No data']].map(([n,t])=>
    `<span><i style="background:${mapColour(n)}"></i>${esc(t)}</span>`).join('')}</div>`;
}
function ranking(rows,key){
  return rows.map(([name,value,ds])=>({name,value,ds,n:liveRatio(ds)})).sort((a,b)=>(b.n??-1)-(a.n??-1))
    .map(({name,value,ds,n},i)=>`<div class="rank"><span>${i+1}</span><div>${scopeBtn(key,value,name)}
    <div><i style="width:${n||0}%;background:${mapColour(n)}"></i></div></div><b>${ratioText(n)}</b> <small>${ds.length}</small></div>`).join('')||emptyState('No data');
}
function commandPage(){
  return `<div id="command-room"><div class="control-strip"><div><small>RAJASTHAN / RELAY</small><h2>Command centre</h2></div>
    <div class="tile-actions">${data.field.sites.some(s=>s.hospital===data.hospital.id)?'<a class="secondary" href="#atlas">Hospital map</a>':isAdmin()?regionButton('district','Set district'):''}${regionButton('screen','Full screen')}</div></div>
    <div id="map-status" role="status">…</div><div id="regional-data"></div></div>`;
}
function paintNetwork(result){
  const sites=result.sites.filter(h=>!h.missing);
  const {district,site,unit}=scopeNow;
  const districtSites=sites.filter(h=>district===null||district===placeOf(h));
  const selected=districtSites.filter(h=>site===null||site===h.id);
  const units=unitsOf(selected).filter(d=>unit===null||unit===d.department);
  const alerts=selected.flatMap(h=>h.devices.filter(d=>d.critical&&(unit===null||unit===d.department)).map(d=>[h,d]));
  const link=(h,d)=>h.id===data.hospital.id?`<button class="link-btn" data-detail="${d.id}">${esc(d.asset_tag+' · '+d.name)}</button>`:
    `<a class="link-btn" href="${hospitalLink(h.id)}#a/${encodeURIComponent(d.code)}">${esc(d.asset_tag+' · '+d.name)}</a>`;
  const groups=district===null?[...new Set(sites.map(placeOf))].map(n=>[n,n,unitsOf(sites.filter(h=>placeOf(h)===n))]):
    site===null?districtSites.map(h=>[h.name,h.id,h.devices]):
    [...new Set(unitsOf(selected).map(d=>d.department))].map(n=>[n,n,unitsOf(selected).filter(d=>d.department===n)]);
  const metrics=[['Availability',ratioText(liveRatio(units))],['Active devices',units.length],['Unavailable',units.filter(d=>d.issues).length],
    ['Critical faults',units.reduce((s,d)=>s+d.critical,0)],['Hospital SLA breaches',selected.reduce((s,h)=>s+h.late.length,0)]];
  const level=district===null?'district':site===null?'site':'unit';
  const picker=`<select id="district-picker" aria-label="District"><option value="">All districts</option>${[...data.region.districts,'Unassigned'].map(s=>`<option value="${s}" ${district===s?'selected':''}>${s}</option>`).join('')}</select>`;
  $('#map-status').textContent='● '+result.as_of.replace('T',' · ')+' · 15 s'+result.sites.filter(h=>h.missing).map(h=>' · '+h.name+' offline').join('');
  const host=$('#regional-data');
  const focus=host.contains(document.activeElement)?document.activeElement:null;
  const index=focus?[...host.querySelectorAll('button,select,g[tabindex],a')].indexOf(focus):-1;
  const scroll=host.querySelector('.rankings')?.scrollTop||0;
  host.innerHTML=`<div class="region-kpis">${metrics.map(([k,n])=>`<article><span>${k}</span><strong>${n}</strong></article>`).join('')}</div>
    <div class="map-pair">${panel('Rajasthan',picker,districtMap(sites)+'<small>Schematic · current availability</small>')}
    ${panel(({district:'District ranking',site:'Hospitals',unit:'Departments'})[level],'',
      `<div class="map-key">${scopeBtn('all','','Rajasthan')}${district?' / '+scopeBtn('district',district,district):''}${site!==null?' / '+scopeBtn('site',site,selected[0]?.name||'—'):''}${unit?' / '+esc(unit):''}</div>
      <div class="rankings">${unit===null?ranking(groups,level):units.map(d=>`<p>${link(selected[0],d)} ${badge(d.issues?'Unavailable':'Available',d.issues?'coral':'green')}</p>`).join('')||emptyState('No data')}</div>`)}
    </div>${panel('Live alerts','',alerts.map(([h,d])=>`<p>${badge(d.critical+' · Critical','coral')} ${esc(h.name)} · ${link(h,d)}</p>`).join('')+
      selected.filter(h=>h.late.length).map(h=>`<p><a class="link-btn" href="${hospitalLink(h.id)}#assurance">${esc(h.name)} · SLA · ${h.late.map(workNumber).join(', ')}</a></p>`).join('')||
      '<p>No active alerts</p>')}`;
  host.querySelector('.rankings').scrollTop=scroll;
  if(index>=0)host.querySelectorAll('button,select,g[tabindex],a')[index]?.focus({preventScroll:true});
}
async function updateCommand(){
  if(!$('#regional-data')||networkPending)return;
  networkPending=true;
  try{
    lastNetwork=await readAPI('command');
    if($('#regional-data'))paintNetwork(lastNetwork);
  }catch(err){if($('#map-status'))$('#map-status').textContent='Offline · '+err.message;}
  finally{networkPending=false;}
}
function drill(key,value){
  if(key==='all'||key==='district')Object.assign(scopeNow,{district:value||null,site:null,unit:null});
  if(key==='site')Object.assign(scopeNow,{site:+value,unit:null});
  if(key==='unit')scopeNow.unit=value;
  paintNetwork(lastNetwork);
}
document.addEventListener('change',e=>{if(e.target.id==='district-picker')drill('district',e.target.value);});
document.addEventListener('keydown',e=>{
  if(e.target.matches('g[data-scope]')&&[' ','Enter'].includes(e.key)){
    e.preventDefault();drill('district',e.target.dataset.value);
  }
  if(e.key==='Escape')document.body.classList.remove('monitor-mode');
});
document.addEventListener('click',e=>{
  const el=e.target.closest('[data-scope]');
  if(el)drill(el.dataset.scope,el.dataset.value);
  if(e.target.closest('[data-region=screen]')){
    if(document.body.classList.toggle('monitor-mode'))document.documentElement.requestFullscreen?.().catch(()=>{});
    else if(document.fullscreenElement)document.exitFullscreen();
  }
});
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement)document.body.classList.remove('monitor-mode');});
function labelScreen(){
  const b=document.querySelector('[data-region=screen]');
  if(b)b.textContent=document.body.classList.contains('monitor-mode')?'Exit full screen':'Full screen';
}
document.addEventListener('fullscreenchange',labelScreen);
document.addEventListener('click',e=>{if(e.target.closest('[data-region=screen]'))labelScreen();});
document.addEventListener('keydown',e=>{if(e.key==='Escape')labelScreen();});
window.addEventListener('hashchange',()=>{
  if(document.body.classList.contains('monitor-mode')&&document.fullscreenElement)document.exitFullscreen();
  document.body.classList.remove('monitor-mode');
});
setInterval(()=>{if(!document.hidden&&document.activeElement?.id!=='district-picker')updateCommand();},15000);

// Register filters, selection and column widths are scoped to the current user.
const sheetColumns=['Asset tag','Equipment','Department','Location','Status','Model','Serial number','Availability %','Lifetime repairs (₹)'];
let sheet={query:'',status:'',department:'',sort:0,reverse:false,widths:[]};
const marked=new Set();
function sheetRows(){
  const rows=data.equipment.map(d=>({id:d.id,values:[d.asset_tag,d.name,departmentOf(d),d.location,d.status,d.model,d.serial_number,d.reliability.availability??'—',d.lifetime_paise/100]}));
  return rows.filter(({values:v})=>(!sheet.status||sheet.status===v[4])&&(!sheet.department||sheet.department===v[2])&&
    v.join(' ').toLowerCase().includes(sheet.query.toLowerCase())).sort((a,b)=>(sheet.reverse?-1:1)*
      String(a.values[sheet.sort]).localeCompare(String(b.values[sheet.sort]),'en-IN',{numeric:true}));
}
function sheetPage(){
  const pick=(k,all,items)=>`<select data-filter="${k}" aria-label="${all}"><option value="">${all}</option>${items.map(s=>`<option value="${esc(s)}" ${sheet[k]===s?'selected':''}>${esc(s)}</option>`).join('')}</select>`;
  const views=preference('sheets',[]);
  return panel('Equipment table',regionButton('saveview','Save view')+regionButton('export','Export CSV')+(isAdmin()?regionButton('group','Set department'):''),
    `<div class="sheet-tools"><input type="search" aria-label="Search" placeholder="Search" data-filter="query" value="${esc(sheet.query)}">
    ${pick('status','All statuses',['Available','Out of service','In repair'])}${pick('department','All departments',[...new Set(data.equipment.map(departmentOf))].sort())}
    <select id="saved-sheet" aria-label="Saved views"><option value="">Saved views</option>${views.map((r,i)=>`<option value="${i}">${esc(r.name)}</option>`).join('')}</select>
    ${regionButton('reset','Reset')}</div><div id="sheet-results">${sheetGrid()}</div>`);
}
function sheetGrid(){
  const rows=sheetRows();
  const widths=sheetColumns.map((_,i)=>Math.min(650,Math.max(104,Number(sheet.widths[i])||166)));
  return `<p><span>Selected</span> ${rows.filter(r=>marked.has(r.id)).length} / ${rows.length}</p>
    <div class="sheet-scroll"><table style="width:${widths.reduce((a,b)=>a+b,48)}px"><colgroup><col style="width:48px">
    ${widths.map(w=>`<col style="width:${w}px">`).join('')}</colgroup><thead><tr>
    <th><input aria-label="Select all" type="checkbox" id="sheet-all" ${rows.length&&rows.every(r=>marked.has(r.id))?'checked':''}></th>
    ${sheetColumns.map((k,i)=>`<th><button class="link-btn" data-sort="${i}">${k}${sheet.sort===i?(sheet.reverse?' ↓':' ↑'):''}</button><span role="separator" tabindex="0" aria-label="${k}" data-resize="${i}"></span></th>`).join('')}</tr></thead>
    <tbody>${rows.map(r=>`<tr><td><input type="checkbox" data-mark="${r.id}" aria-label="${esc(r.values[0])}" ${marked.has(r.id)?'checked':''}></td>${r.values.map((v,i)=>`<td>${i?esc(v):`<button class="link-btn" data-detail="${r.id}">${esc(v)}</button>`}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
function repaintSheet(){
  const {scrollTop,scrollLeft}=$('.sheet-scroll');
  $('#sheet-results').innerHTML=sheetGrid();
  $('.sheet-scroll').scrollTop=scrollTop;$('.sheet-scroll').scrollLeft=scrollLeft;
}
function exportSheet(rows){
  const cell=value=>{
    const s=String(value);
    return '"'+(/^\s*[=+@-]/.test(s)?"'":'')+s.replaceAll('"','""')+'"';
  };
  const csv=[sheetColumns,...rows.map(r=>r.values)].map(r=>r.map(cell).join(',')).join('\r\n');
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}));
  a.download='Relay-register.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
document.addEventListener('input',e=>{
  const k=e.target.dataset.filter;
  if(!k||!$('#sheet-results'))return;
  sheet[k]=e.target.value;marked.clear();repaintSheet();
});
document.addEventListener('change',e=>{
  const t=e.target;
  if(t.id==='saved-sheet'&&t.value!==''){
    sheet=preference('sheets',[])[+t.value].config;marked.clear();render();
  }
  if(t.id==='sheet-all'||t.dataset.mark){
    for(const id of t.dataset.mark?[+t.dataset.mark]:sheetRows().map(r=>r.id))t.checked?marked.add(id):marked.delete(id);
    repaintSheet();
  }
});
document.addEventListener('click',e=>{
  if(!$('#sheet-results'))return;
  const t=e.target.closest('button');if(!t||!t.closest('#sheet-results,.work-panel'))return;
  if(t.dataset.sort){
    sheet.reverse=sheet.sort===+t.dataset.sort&&!sheet.reverse;sheet.sort=+t.dataset.sort;repaintSheet();
  }
  const key=t.dataset.region;
  if(key==='reset'){sheet={query:'',status:'',department:'',sort:0,reverse:false,widths:[]};marked.clear();render();}
  if(key==='saveview'){
    modal('Save view',`<form id="save-sheet" class="form">${inputField('Name','title')}<button class="primary">Save</button></form>`);
    $('#save-sheet').onsubmit=ev=>{
      ev.preventDefault();
      const name=ev.target.elements.title.value.trim();
      if(!name)return;
      remember('sheets',[{name,config:sheet},...preference('sheets',[]).filter(v=>v.name!==name)].slice(0,25));
      $('#dialog').close();render();
    };
  }
  if(!['export','group'].includes(key))return;
  const rows=sheetRows().filter(r=>marked.has(r.id));
  if(key==='export')exportSheet(rows.length?rows:sheetRows());
  if(key==='group'){
    if(!rows.length)return notify('Select devices first');
    workflow('Set department',inputField('Department','department')+batchCheck('Update '+rows.length+' devices'),'Save','departments',
      v=>({...v,items:rows.map(r=>r.id)}),()=>{marked.clear();render();});
  }
});
document.addEventListener('pointerdown',e=>{
  const grip=e.target.closest('[data-resize]');if(!grip)return;
  const i=+grip.dataset.resize,start=e.clientX,initial=grip.parentElement.offsetWidth;
  const table=grip.closest('table'),width=table.offsetWidth;
  grip.setPointerCapture(e.pointerId);
  grip.onpointermove=ev=>{
    const size=Math.min(650,Math.max(104,initial+ev.clientX-start));
    sheet.widths[i]=size;
    table.querySelectorAll('col')[i+1].style.width=size+'px';table.style.width=width+size-initial+'px';
  };
  grip.onlostpointercapture=()=>grip.onpointermove=null;
});
document.addEventListener('keydown',e=>{
  if(e.target.dataset.resize&&['ArrowLeft','ArrowRight'].includes(e.key)){
    e.preventDefault();
    const i=+e.target.dataset.resize;
    sheet.widths[i]=e.target.parentElement.offsetWidth+(e.key==='ArrowLeft'?-20:20);
    repaintSheet();document.querySelectorAll('[data-resize]')[i].focus();
  }
});
