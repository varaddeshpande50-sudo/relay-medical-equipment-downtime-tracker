'use strict';

const navGroups={
  Operations:['overview','command','inbox','tasks','orders','handover','planner','maintenance'],
  'Enterprise 4':['signals4','standards4','reports4','builder4','tech4'],
  'Enterprise 3':['campus','network','assurance3','treasury'],
  Enterprise:['quality','fleet','field','desk','usage','procurement','governance','atlas','builder'],
  Assets:['equipment','register','lifecycle','floor','supplies','purchasing','calibration','recalls'],
  Reports:['assurance','health','insights','costs','budget','events']
};
const navIcons={signals4:'pulse',standards4:'check',reports4:'book',builder4:'layers',tech4:'tool',campus:'layers',network:'clinic',assurance3:'shield',treasury:'book',quality:'check',fleet:'layers',desk:'tool',usage:'clock',procurement:'box',governance:'shield',atlas:'clinic',builder:'layers',field:'device',command:"pulse",lifecycle:"history",assurance:"shield",register:"layers",health:'pulse',orders:'book',budget:'layers',overview:'overview',inbox:'alert',tasks:'tool',handover:'arrow',planner:'calendar',
  maintenance:'clock',equipment:'device',floor:'clinic',supplies:'box',purchasing:'plus',calibration:'check',
  recalls:'shield',insights:'layers',costs:'book',events:'history'};
function updateInbox(){
  const unread=alertsNow().filter(a=>!a.seen).length+dueLoans().length+dueCases().length;
  $('#inbox-link').textContent='Inbox'+(unread?' · '+unread:'');
}
function pinnedPages(){
  const pins=preference('pins',[]);
  return Array.isArray(pins)?pins.filter(p=>Object.hasOwn(navIcons,p)):[];
}
function initNav(){
  syncRail();
  applyAppearance();
  $('#hospital-switch').textContent=data.hospital.name+' ▾';
  const pins=pinnedPages(), groups=pins.length?{Favourites:pins,...navGroups}:navGroups;
  const nav=$('.rail nav'), scroll=nav.scrollTop;
  nav.innerHTML=Object.entries(groups).map(([group,pages])=>`<details data-group="${group}" ${preference('group-'+group,true)?'open':''}>
    <summary title="${group}">${group}</summary>${pages.filter(key=>isAdmin()||!['treasury','network','reports4'].includes(key)&& (key!=='tech4'||canWrite())).map(key=>{
      const name=views[key][0], pinned=pins.includes(key);
      return `<div class="nav-row"><a href="#${key}" title="${esc(name)}" aria-label="${esc(name)}">${icon(navIcons[key])}${esc(name)}</a>
        <button data-pin="${key}" aria-pressed="${pinned}" title="${pinned?'Unpin':'Pin'} ${esc(name)}">${pinned?'★':'☆'}</button></div>`;
    }).join('')}</details>`).join('');
  document.querySelectorAll('details[data-group]').forEach(group=>{
    group.ontoggle=()=>remember('group-'+group.dataset.group,group.open);
  });
  nav.scrollTop=scroll;
  const due=data.field.expiring.length+data.field.renewals.filter(r=>!r.decision).length;
  if(due)nav.querySelector('a[href="#procurement"]').insertAdjacentHTML('beforeend',`<span class="nav-count">${due}</span>`);
  const breaches=data.hospital.orders.filter(w=>w.sla?.active).length;
  if(breaches)nav.querySelector('a[href="#assurance"]').insertAdjacentHTML('beforeend',
    `<span class="nav-count" title="SLA breach">${breaches}</span>`);
  updateInbox();
  $('#quick').innerHTML=view()==='overview'?`<button class="primary" data-quick="scan">${icon('device')}Scan</button>`+
    (canWrite()?button('fault','Report','alert',false)+button('repair','Repair','tool',false)+
      `<button class="secondary" data-quick="review">${icon('check')}${isAdmin()?'Approve':'Sign off'}</button>`:
      '<a class="secondary" href="#floor">Locate</a>'):'';
}
function quickReview(){
  const list=data.faults.filter(f=>!f.closed&&(isAdmin()?pendingReview(f):!pendingReview(f)));
  modal(isAdmin()?'Awaiting approval':'Sign off repair',`<div class="details">${list.map(f=>
    command(isAdmin()?'approve':'sign',esc('#'+f.id+' · '+devices.get(f.equipment_id).asset_tag+' · '+f.description),f.id)
  ).join('')||emptyState('No repairs awaiting this step.')}</div>`);
}
function paletteActions(){
  const actions=[['scan qr',command('scan','Scan QR label')],['compare devices',op('compare-pair','Compare devices')]];
  if(canWrite()){
    actions.push(['report fault',button('fault','Report a fault','alert',false)],
      ['assign repair technician',command('bulk','Assign repairs')],
      ['book equipment',op('book','Book equipment')],['schedule technician',op('schedule','Schedule technician')],
      ['handover shift',op('handover','Hand over repair')],['request parts',op('buy','Request parts')]);
  }
  return actions;
}
function paletteKeys(input){
  let index=-1;
  input.addEventListener('input',()=>index=-1);
  input.onkeydown=e=>{
    const items=[...document.querySelectorAll('#global-results :is(a,button)')];
    if(!items.length||!['ArrowDown','ArrowUp','Enter'].includes(e.key))return;
    e.preventDefault();
    if(e.key==='Enter')return items[Math.max(0,index)].click();
    items[index]?.classList.remove('highlight');
    index=e.key==='ArrowDown'?(index+1)%items.length:(index<=0?items.length:index)-1;
    items[index].classList.add('highlight');
    items[index].scrollIntoView({block:'nearest'});
  };
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button');
  if(!b||!data)return;
  if(b.dataset.pin){
    const pins=pinnedPages(), key=b.dataset.pin;
    remember('pins',pins.includes(key)?pins.filter(p=>p!==key):[...pins,key]);
    remember('group-Favourites',true);
    const mobileMenu=$("#dialog .mobile-menu");
    render();
    if(mobileMenu)mobileMenu.innerHTML=$(".rail nav").innerHTML+'<a href="#guide">Project guide</a>';
  }
  if(b.dataset.quick==='scan'||b.dataset.tool==='scan')scanForm();
  if(b.dataset.quick==='review')quickReview();
});

function syncRail(){
  const desktop=!window.matchMedia('(max-width:820px)').matches;
  const hidden=desktop&&document.body.classList.contains('compact');
  $('.rail').inert=hidden;
  $('[data-tool="collapse"]').setAttribute('aria-expanded',String(desktop?!hidden:!!$('#dialog[open] .mobile-menu')));
}
function toggleRail(){
  if(window.matchMedia('(max-width:820px)').matches){
    modal('Workspace',`<nav class="mobile-menu">${$('.rail nav').innerHTML}
      <a href="#guide">Project guide</a></nav>`);
    $('#dialog').addEventListener('close',syncRail,{once:true});
  }else{
    remember('compact',document.body.classList.toggle('compact'));
  }
  syncRail();
}
window.matchMedia('(max-width:820px)').addEventListener('change',syncRail);
