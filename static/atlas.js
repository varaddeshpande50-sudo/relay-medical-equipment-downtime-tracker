'use strict';

let governmentData,monthChoice='',bookSerial=0;
function governancePage(){
  return '<div id="government-view" role="region" aria-label="Hospital network">…</div>';
}
async function loadGovernment(){
  const target=$('#government-view');if(!target)return;
  const seq=++bookSerial;
  try{
    const result=await readAPI('oversight?month='+encodeURIComponent(monthChoice));
    if(seq!==bookSerial||!target.isConnected)return;
    governmentData=result;
    target.innerHTML=governmentPanels(result);
    if($('#osm-window'))drawAtlas();
  }catch(e){target.textContent=e.message;}
}
// Keep the approval queue current without replacing a decision being entered.
setInterval(()=>{
  if(!document.hidden&&$('#government-view')&&$('#report-month')&&!$('#dialog').open&&
      !$('#government-view details[open]')&&document.activeElement?.id!=='report-month')loadGovernment();
},60000);
async function officerPortal(){
  $('#gate').innerHTML=`<div class="officer-area"><div class="control-strip"><h2>Relay · ${esc(account.name)}</h2>${ent('officer-exit','Sign out')}</div>
    ${governancePage()}</div>`;
  await loadGovernment();
}
const monthlyFields=['District','Block','Hospital','Met within 48 h','Evaluated','Pending','Compliance %','Grade'];
const monthlyRow=h=>[h.district||'Unassigned',h.block,h.name,h.score.met,h.score.total,h.score.pending,h.score.percent??'—',h.score.grade];
function billsHTML(r){
  return boxList(r.bills,b=>{
    const local=!r.role&&b.hospital===data.hospital.id&&isAdmin();
    const act=r.role?r.role.level===b.stage:local&&['Hospital','Approved'].includes(b.stage);
    return `<small>${esc(b.site)} · ${esc(b.source)} · ${esc(b.stamp)}</small><h3>${esc(b.reference)} · ${rupees(b.amount)}</h3>
      <p>${esc(b.supplier)} · ${esc(b.submitted)}</p><a class="link-btn" href="${branchPath()}/api/voucher?id=${b.id}" download>Invoice PDF</a>
      ${badge(b.stage,b.stage==='Paid'?'green':b.stage==='Rejected'?'coral':'amber')}
      <div class="review-rail">${['Hospital','Block','District','State','Paid'].map(s=>
        `<span class="${b.history.some(h=>h.level===s&&h.action==='Approve'||s==='Paid'&&h.action==='Paid')?'passed':b.stage===s?'current':''}">${s}</span>`).join('')}</div>
      ${b.history.map(h=>`<div class="work-note"><b>${esc(h.action)} · ${esc(h.level)}</b>
        <small>${esc(h.actor)} · ${esc(h.stamp)}</small><p>${esc(h.reason)}</p></div>`).join('')}
      ${act?ent('decision',b.stage==='Approved'?'Record payment':'Verify invoice',b.id):''}`;
  },'No invoices in scope');
}
function governmentPanels(r){
  const local=!r.role, manage=local&&account.central&&!data.hospital.id;
  return panel('Monthly compliance',`<input type="month" aria-label="Reporting month" id="report-month" value="${esc(r.month)}">${ent('month-csv','Export CSV')}${ent('book-refresh','Refresh')}`,
    `<small>${esc(r.role?.level||data.hospital.name)} · ${esc(r.month)}</small>
    <p>Faults logged this month and restored within 48 hours. Pending cases still inside the target are excluded. A ≥ 95%, B ≥ 85%, C ≥ 70%, D below 70%.</p>`+
    table(monthlyFields,r.sites.map(h=>`<tr>${monthlyRow(h).map((v,i)=>`<td>${i===7?badge(v,v==='A'?'green':v==='D'?'coral':'blue'):esc(v)}</td>`).join('')}</tr>`),'No hospitals in scope'))+
    reviewPanel(r)+
    (local&&isAdmin()||r.role?panel('Invoice approvals',local?ent('invoice','Submit invoice'):'',billsHTML(r)):'')+
    (manage?panel('Regional officers',ent('officer','Add officer'),r.officers.map(o=>`<p>${esc(o.name)} · ${esc(o.level)} · ${esc(o.district)} ${esc(o.block)} · ${o.enabled?'Active':'Disabled'}</p>`).join('')||
      '<p>Create dedicated accounts for block, district and state approvals.</p>'):'');
}
function invoiceForm(){
  const sources=[...data.field.supplies.filter(s=>s.stage==='Received').map(s=>({id:'Supply-'+s.id,label:s.reference+' · '+s.supplier+' · '+rupees(s.cost)})),
    ...data.hospital.orders.filter(w=>w.vendor&&w.state==='Closed').map(w=>({id:'Work-'+w.id,label:workNumber(w.id)+' · '+w.supplier}))];
  if(!sources.length)return modal('Submit invoice',emptyState('Receive a supply order or close a vendor order first.'));
  workflow('Submit invoice',regionalSelect('Source', 'source',options(sources,r=>r.label))+
    inputField('Invoice number','reference')+priceField('Invoice total (₹)','cost')+
    '<label>Invoice PDF · max 4 MiB<input required name="file" type="file" accept="application/pdf"></label>',
    'Submit','invoice',async v=>({kind:v.source.split('-')[0],source_id:+v.source.split('-')[1],reference:v.reference,cost:v.cost,file:await encodeFile(v.file)}));
}
function invoiceDecision(id){
  const b=governmentData.bills.find(x=>x.id===id),pay=b.stage==='Approved';
  const fields=`<p>${esc(b.reference)} · ${esc(b.site)} · ${esc(b.supplier)} · ${rupees(b.amount)}</p>`+
    (pay?'<p>Only record an existing payment. Relay does not send funds.</p>':regionalSelect('Decision','decision',listValues(['Approve','Reject'])))+
    inputField(pay?'External payment reference':'Review notes','reason')+batchCheck('I verified the supporting records');
  const build=v=>({stage:b.stage,id,decision:pay?'Paid':v.decision,reason:v.reason});
  if(!governmentData.role)return workflow('Invoice review',fields,'Confirm','decision',build);
  $('#government-view').innerHTML=`<form class="panel form" id="officer-form">${fields}<p role="alert" class="error"></p>
    <div class="tile-actions">${ent('book-refresh','Cancel')}<button class="primary">Confirm</button></div></form>`;
  const form=$('#officer-form');
  form.onsubmit=async e=>{
    e.preventDefault();form.querySelector('.primary').disabled=true;
    try{await post('decision',build(Object.fromEntries(new FormData(form))));await loadGovernment();}
    catch(err){form.querySelector('.error').textContent=err.message;form.querySelector('.primary').disabled=false;}
  };
}
function setupOfficer(){
  const enrolled=governmentData.sites.filter(s=>s.block);
  workflow('Add officer',inputField('Name','name')+inputField('Email','email','email')+inputField('Initial password','password','password','','required minlength="12" autocomplete="new-password"')+
    regionalSelect('Approval level','level',listValues(['Block','District','State']))+
    `<label>Scope from hospital<select name="hospital"><option value="">State only</option>${options(enrolled,h=>h.district+' / '+h.block+' / '+h.name)}</select></label>
    <small>Block and district roles use the selected site’s area. State covers all enrolled sites. Share the primary sign-in address.</small>`,
    'Create account','officer',v=>({...v,hospital:v.hospital===''?null:+v.hospital}));
}
function siteForm(){
  const site=data.field.sites.find(s=>s.hospital===data.hospital.id);
  workflow('Enrol hospital',`<b>${esc(data.hospital.name)}</b>`+regionalSelect('District','district',data.region.districts.map(d=>`<option value="${d}" ${d===data.region.district?'selected':''}>${d}</option>`).join(''))+
    inputField('Block','block','text',site?.block||'')+inputField('Latitude','latitude','number',site?.latitude??'','required step="any" min="-85" max="85"')+
    inputField('Longitude','longitude','number',site?.longitude??'','required step="any" min="-180" max="180"')+
    '<p>Changing a site affects future invoices. Submitted invoices retain their original approval area.</p>',
    'Save','site',v=>({...v,latitude:+v.latitude,longitude:+v.longitude}));
}
function downloadRows(headers,rows,name){
  const safe=v=>'"'+(/^\s*[=@+\-]/.test(String(v))?"'":'')+String(v).replaceAll('"','""')+'"';
  const uri=URL.createObjectURL(new Blob(['\ufeff',[headers,...rows].map(row=>row.map(safe).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
  const a=document.createElement('a');a.href=uri;a.download=name+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(uri),500);
}
function governanceAction(key,id){
  if(key==='officer')return setupOfficer();
  if(key==='officer-exit')return post('logout',{}).then(()=>location.reload());
  if(key==='invoice')return invoiceForm();
  if(key==='decision')return invoiceDecision(id);
  if(key==='book-refresh')return loadGovernment();
  if(key==='month-csv')return downloadRows(monthlyFields,governmentData.sites.map(monthlyRow),'Relay-compliance-'+governmentData.month);
  if(key==='site')return siteForm();
}
document.addEventListener('change',e=>{
  if(e.target.id==='report-month'){monthChoice=e.target.value;loadGovernment();}
});

// Web Mercator. Fetch only tiles intersecting the visible viewport after opt-in.
const atlas={layer:null,zoom:7,x:null,y:null,online:false,selected:[]};
function mercator(lat,lng){
  return [(lng+180)/360,(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2];
}
function atlasHome(){
  const s=data.field.sites;
  const pts=s.map(h=>mercator(h.latitude,h.longitude));
  const middle=i=>pts.reduce((sum,p)=>sum+p[i],0)/pts.length;
  [atlas.x,atlas.y]=pts.length?[middle(0),middle(1)]:mercator(26.9,74);
  atlas.zoom=pts.length===1?12:7;atlas.selected=[];
}
function atlasPage(){
  if(atlas.x===null)atlasHome();
  atlas.layer=null;
  return panel('Hospital map',(account.central?ent('site','Enrol hospital'):'')+ent('tiles',atlas.online?'Hide map tiles':'Load OpenStreetMap')+ent('home-map','Fit sites')+(view()==='network'?'':ent('assets-map','Equipment markers')),
    `<p>${data.field.sites.length} mapped · Loading tiles shares the visible map area with OpenStreetMap. Hospital markers stay in Relay.</p>
    <div class="osm-frame"><div id="osm-window" tabindex="0" aria-label="Hospital map"></div>
    <div class="osm-controls">${ent('plus-map','+')}${ent('minus-map','−')}</div>
    <a class="attribution" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a></div>
    <p id="osm-status" role="status"></p><div id="site-choices"></div>`);
}
async function toggleMapEquipment(b){
  if(atlas.layer){atlas.layer=null;b.textContent='Equipment markers';drawAtlas();return;}
  b.disabled=true;
  try{
    const r=await readAPI('command');
    if(!b.isConnected)return;
    atlas.layer=new Map(r.sites.filter(h=>!h.missing).map(h=>[h.id,h.devices]));
    b.textContent='Hospital markers';drawAtlas();
  }catch(err){notify(err.message);}finally{b.disabled=false;}
}
function equipmentMarkers(g){
  if(view()==='network'&&liveBook)return networkPin(g);
  if(!atlas.layer)return g.ids.length>1?g.ids.length:icon('clinic');
  const tally=g.ids.flatMap(id=>atlas.layer.get(id)||[]);
  return `<span class="${tally.some(d=>d.issues)?'marker-alert':''}">${tally.length}</span>`;
}
function atlasDevices(id){
  if(view()==='network'&&liveBook)return networkSite(id);
  if(!atlas.layer)return '';
  return '<details open><summary>Equipment</summary>'+ (atlas.layer.get(id)||[]).map(d=>{
    const link=id===data.hospital.id?deviceAnchor(d.id):
      `<a href="${hospitalLink(id)}#a/${encodeURIComponent(d.code)}">${esc(d.asset_tag+' · '+d.name)}</a>`;
    return `<p>${link} ${badge(d.issues?'Unavailable':'Available',d.issues?'coral':'green')}</p>`;
  }).join('')+'</details>';
}
function drawAtlas(){
  const el=$('#osm-window');if(!el)return;
  const sites=data.field.sites;
  const w=el.clientWidth,h=el.clientHeight;
  const n=2**atlas.zoom,size=256*n,x0=atlas.x*size-w/2,y0=atlas.y*size-h/2;
  let html='';
  if(atlas.online){
    for(let x=Math.floor(x0/256);x<Math.ceil((x0+w)/256);x++)for(let y=Math.floor(y0/256);y<Math.ceil((y0+h)/256);y++){
      if(x>=0&&x<n&&y>=0&&y<n)html+=`<img width="256" height="256" alt="" draggable="false" style="left:${Math.round(x*256-x0)}px;top:${Math.round(y*256-y0)}px" src="https://tile.openstreetmap.org/${atlas.zoom}/${x}/${y}.png">`;
    }
  }
  const groups=[];
  for(const s of sites){
    const [mx,my]=mercator(s.latitude,s.longitude),x=mx*size-x0,y=my*size-y0;
    if(x<0||x>w||y<0||y>h)continue;
    const group=groups.find(g=>Math.hypot(g.x-x,g.y-y)<46);
    if(group)group.ids.push(s.hospital);else groups.push({x,y,ids:[s.hospital]});
  }
  el.innerHTML=html+groups.map(g=>`<button class="osm-pin" style="left:${g.x}px;top:${g.y}px" data-sites="${g.ids.join(',')}" aria-label="${esc(g.ids.map(siteName).join(', '))}">${equipmentMarkers(g)}</button>`).join('');
  $('#osm-status').textContent=atlas.layer?'Active equipment at hospital coordinates · Red dot indicates an outage':atlas.online?'Zoom '+atlas.zoom:'Location preview · base map off';
  el.querySelectorAll('img').forEach(i=>i.onerror=()=>{if(i.isConnected)$('#osm-status').textContent='Tiles unavailable · coordinates still available';});
  $('#site-choices').innerHTML=boxList(sites.filter(s=>!atlas.selected.length||atlas.selected.includes(s.hospital)),s=>`<b>${esc(siteName(s.hospital))}</b><p>${esc(s.block)} · ${esc(s.district)}</p>
    ${ent('locate',s.latitude.toFixed(4)+', '+s.longitude.toFixed(4),s.hospital)} <a href="${hospitalLink(s.hospital)}#equipment">Equipment</a>${atlasDevices(s.hospital)}`,'Ask the Super Admin to enrol this hospital.');
  el.onpointerdown=e=>{
    if(e.target.closest('button'))return;
    const start=[e.clientX,e.clientY];el.setPointerCapture(e.pointerId);
    el.onpointerup=ev=>panAtlas(start[0]-ev.clientX,start[1]-ev.clientY);
  };
  el.onkeydown=e=>{
    const delta={ArrowLeft:[-100,0],ArrowRight:[100,0],ArrowUp:[0,-100],ArrowDown:[0,100]}[e.key];
    if(delta){e.preventDefault();panAtlas(...delta);}
  };
}
const siteName=id=>data.hospital.directory?.find(h=>h.id===id)?.name||data.hospital.name;
function panAtlas(dx,dy){
  const unit=256*2**atlas.zoom;
  atlas.x=Math.min(1,Math.max(0,atlas.x+dx/unit));atlas.y=Math.min(1,Math.max(0,atlas.y+dy/unit));
  atlas.selected=[];drawAtlas();
}
function fitAtlas(){
  atlasHome();
  const el=$('#osm-window'),points=data.field.sites.map(h=>mercator(h.latitude,h.longitude));
  if(points.length>1){
    atlas.zoom=16;
    while(atlas.zoom>1&&points.some(([x,y])=>Math.abs(x-atlas.x)*256*2**atlas.zoom>el.clientWidth/2-30||Math.abs(y-atlas.y)*256*2**atlas.zoom>el.clientHeight/2-30))atlas.zoom--;
  }
  drawAtlas();
}
document.addEventListener('click',e=>{
  const marker=e.target.closest('[data-sites]'),b=e.target.closest('[data-enterprise]');
  if(!$('#osm-window')||!data)return;
  const key=b?.dataset.enterprise;
  if(key==='assets-map')return toggleMapEquipment(b);
  if(marker||key==='locate'){
    atlas.selected=marker?marker.dataset.sites.split(',').map(Number):[+b.dataset.num];
    const s=data.field.sites.find(s=>s.hospital===atlas.selected[0]);
    [atlas.x,atlas.y]=mercator(s.latitude,s.longitude);
    if(atlas.selected.length>1)atlas.zoom=Math.min(18,atlas.zoom+2);
    else if(!marker)atlas.zoom=15;
  }else if(key==='tiles'){
    atlas.online=!atlas.online;b.textContent=atlas.online?'Hide map tiles':'Load OpenStreetMap';
  }else if(key==='home-map')return fitAtlas();
  else if(key==='plus-map'||key==='minus-map'){atlas.zoom=Math.max(1,Math.min(18,atlas.zoom+(key==='plus-map'?1:-1)));atlas.selected=[];}
  else return;
  drawAtlas();
});
window.addEventListener('resize',()=>{if(document.body.dataset.view==='atlas')drawAtlas();});
