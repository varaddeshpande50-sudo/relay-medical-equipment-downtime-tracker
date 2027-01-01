'use strict';
// Connects the 3D equipment to the pages. Without WebGL the original icons and pages stay in use.

const DEVICE_KINDS=[['suction',/suction|aspirat/i],['pump',/infusion|syringe|\bpump\b|\bdrip\b/i],['sterilizer',/sterili[sz]|autoclave/i],['oximeter',/oximet|spo2/i],
  ['ultrasound',/ultraso|sonograph|echocard/i],['ecg',/\becg\b|\bekg\b|electrocardio/i],['centrifuge',/centrifug/i],['ventilator',/ventilat|cpap|bipap|anaesth|anesth/i],
  ['defibrillator',/defib|\baed\b/i],['xray',/x-?\s?ray|radiograph|c-arm|fluoro/i],['bed',/\bbed\b|stretcher|gurney|operating table/i],['monitor',/monitor/i]];
const deviceKind=d=>DEVICE_KINDS.find(([,test])=>test.test(d.name))?.[0]||'cart';
const artMark=d=>`<span class="asset-mark" data-art="${deviceKind(d)}">${icon('device')}</span>`;
const artButton=(d,size='')=>`<button type="button" class="art-button ${size}" data-detail="${d.id}" data-art="${deviceKind(d)}" aria-label="Open ${esc(d.name)}">${icon('device')}</button>`;

let gear, floorMap, floorDevice=null;
let gearLoading;
const loadGear=()=>gearLoading??=openGear();
async function openGear(){
  try {
    const module=await import('./equipment3d.js');
    if(!module.drawPictures()) return;
    gear=module;
    if(data){bindFloor();}
  } catch(e){console.warn('3D pictures are off:',e.message);}
}

function deviceButtons(d,info){
  return info?`<button class="secondary small" data-action="repair" data-chosen="${info.faultId}">Update</button><button class="primary small" data-s="fixed" data-device="${d.id}">Mark fixed</button>`
    :`<button class="secondary small report" data-action="fault" data-chosen="${d.id}">${icon('alert')}Report a problem</button>`;
}
function floorPanel(){
  if(!data.equipment.length) return '';
  return `<section class="panel floor-panel"><div class="panel-head"><div><h2>Equipment floor</h2><p>Drag to turn. Click a device to see its status.</p></div>
    <div class="floor-tools" role="group" aria-label="Move the view">${[['left','Turn left','↺'],['right','Turn right','↻'],['out','Zoom out','−'],['in','Zoom in','+']].map(([key,label,sign])=>
      `<button type="button" data-floor="${key}" aria-label="${label}" title="${label}">${sign}</button>`).join('')}<button type="button" data-floor="reset">Show all</button></div></div>
    <div class="floor-body"><div class="floor-stage"></div><aside class="floor-side" aria-live="polite"></aside></div></section>`;
}
function floorSide(){
  const side=$('.floor-side');
  if(!side) return;
  const d=data.equipment.find(x=>x.id===floorDevice), down=downDevices(), shown=Math.min(48,data.equipment.length);
  if(!d){
    const n=s=>data.equipment.filter(x=>stateOf(x)===s).length;
    side.innerHTML=`<div class="floor-counts">${[['down','Down'],['repair','In repair'],['up','Working']].map(([s,label])=>`<p class="${s}"><strong>${n(s)}</strong>${label}</p>`).join('')}</div>
      <h3>${down.length?'Unavailable now':'Everything is working'}</h3>
      ${down.slice(0,5).map(x=>`<button type="button" class="floor-item" data-pick="${x.id}">${artMark(x)}<span><b>${esc(x.name)}</b><small>${downFor(x.since)} · ${esc(x.problem)}</small></span></button>`).join('')||'<p>Click any device to see its details.</p>'}
      ${data.equipment.length>shown?`<p class="muted">Showing ${shown} of ${data.equipment.length} devices, unavailable first. Use the board below for the rest.</p>`:''}`;
    return;
  }
  const info=down.find(x=>x.id===d.id);
  side.innerHTML=`${artButton(d,'large')}<h3>${esc(d.name)}</h3><p>${esc(d.asset_tag)} · ${esc(d.profile?.department||d.location)}</p>
    <p>${badge(d.status,statusColor[d.status])} ${info?priorityBadge(info.priority):''}</p>
    <p>${info?`<strong>Unavailable ${downFor(info.since)}</strong><br>${esc(info.problem)}`:d.idle?'Idle · '+esc(d.idle.reason):d.plan?'Next service '+day(d.plan.due_on):'No service planned'}</p>
    <div class="tile-actions"><button type="button" class="secondary small" data-detail="${d.id}">Open details</button>${deviceButtons(d,info)}</div>${useInstead(d)}`;
}
function bindFloor(){
  const stage=$('.floor-stage');
  if(!gear||!stage) return;
  floorMap??=gear.hospitalFloor({onPick:id=>{floorDevice=id;floorSide();}});
  if(!floorMap) return;
  const order={down:0,repair:1,up:2};
  const list=data.equipment.map(d=>({id:d.id,name:d.name,place:d.profile?.department||d.location||'Other',kind:deviceKind(d),state:stateOf(d)}));
  list.sort((a,b)=>list.length>48?order[a.state]-order[b.state]:0);
  stage.append(floorMap.element);
  floorMap.update(list,document.body.dataset.theme==='dark');
  floorDevice=floorMap.selected;
  floorSide();
}
document.addEventListener('click',event=>{
  const tool=event.target.closest('[data-floor]')?.dataset.floor, pick=event.target.closest('[data-pick]');
  if(tool&&floorMap) ({left:()=>floorMap.turn(-.6),right:()=>floorMap.turn(.6),out:()=>floorMap.zoom(1/1.25),in:()=>floorMap.zoom(1.25),reset:()=>floorMap.reset()})[tool]();
  if(pick&&floorMap) floorMap.pick(Number(pick.dataset.pick));
  const layoutChoice=event.target.closest('[data-register]');
  if(layoutChoice){
    remember('register',layoutChoice.dataset.register);
    document.querySelectorAll('[data-register]').forEach(b=>b.setAttribute('aria-pressed',String(b===layoutChoice)));
    updateResults();
  }
});
new MutationObserver(()=>{if(data)bindFloor();}).observe(document.body,{attributes:true,attributeFilter:['data-theme']});

// The turnable model at the top of a device's page.
const deviceStage=d=>`<div class="device-stage ${stateOf(d)}"><canvas tabindex="0" role="img" aria-label="3D picture of ${esc(d.name)}. Use the left and right arrow keys to turn it."></canvas>
  <div><button type="button" data-turn="-0.8" aria-label="Turn left">↺</button><small>Drag to turn · Picture shows the device type</small><button type="button" data-turn="0.8" aria-label="Turn right">↻</button></div></div>`;
function bindStage(d){
  const box=$('.device-stage');
  if(!box) return;
  const model=gear?.viewer(box.querySelector('canvas'),deviceKind(d),gear.stateColour[stateOf(d)]);
  if(!model){box.remove();return;}
  box.querySelectorAll('[data-turn]').forEach(b=>b.onclick=()=>model.turn(Number(b.dataset.turn)));
}

const registerMode=()=>preference('register','cards')==='list'?'list':'cards';
const registerCards=list=>list.length?`<div class="register-cards">${list.map(d=>`<article class="register-card ${stateOf(d)}">${artButton(d,'wide')}
  <div><button class="tile-name" data-detail="${d.id}">${esc(d.name)}</button><small>${esc(d.asset_tag)} · ${esc(d.location)}</small>
  <p>${badge(d.status,statusColor[d.status])}<span>${hours(d.minutes)} h lost</span></p>
  <p><button class="link-btn" data-detail="${d.id}">History ${icon('arrow')}</button><button class="link-btn" data-label="${d.id}">QR label</button></p></div></article>`).join('')}</div>`:'<p class="empty">No equipment matches this view.</p>';

/* ---------- Sliding menu bar ---------- */
function showMenu(open){
  document.body.classList.toggle('menu-hidden',!open);
  const button=document.querySelector('[data-tool="collapse"]');
  button.setAttribute('aria-expanded',String(open));
  button.title=(open?'Hide':'Show')+' menu (Ctrl B)';
  document.querySelector('.rail').inert=!open&&!phoneWidth.matches;
}
const phoneWidth=window.matchMedia('(max-width:820px)');
phoneWidth.addEventListener('change',()=>{if(account&&data)showMenu(!preference('menu-hidden',false));closeDrawer(true);});
function toggleMenu(){
  if(phoneWidth.matches){openDrawer();return;}
  const open=document.body.classList.contains('menu-hidden');
  showMenu(open);
  remember('menu-hidden',!open);
}
// On phones the menu slides over the page. A dialog keeps the keyboard and screen readers inside it.
function openDrawer(){
  const drawer=$('#menu-drawer'), rail=document.querySelector('.rail');
  drawer.innerHTML=`<div class="drawer-head"><strong>${icon('pulse')}Relay</strong><button type="button" class="icon-button" data-close aria-label="Close menu">${icon('x')}</button></div>
    <nav aria-label="Menu">${rail.querySelector('nav').innerHTML}${rail.querySelector('.guide-link').outerHTML}</nav>
    <button type="button" class="drawer-account" data-account><b>${esc(account.name)}</b><small>${account.role} · Account and sign out</small></button>`;
  drawer.classList.remove('closing');
  drawer.showModal();
}
function closeDrawer(now=false){
  const drawer=$('#menu-drawer');
  if(!drawer.open) return;
  if(now||motionPreference.matches){drawer.close();return;}
  drawer.classList.add('closing');
  setTimeout(()=>drawer.close(),200);
}
const menuDrawer=document.querySelector('#menu-drawer');
menuDrawer.addEventListener('cancel',event=>{event.preventDefault();closeDrawer();});
menuDrawer.addEventListener('click',event=>{
  const to=event.target.closest('[data-account]');
  if(to){closeDrawer(true);accountPanel();return;}
  if(event.target===event.currentTarget||event.target.closest('a,[data-close]')) closeDrawer();
});
let drawerTouch;
menuDrawer.addEventListener('touchstart',event=>{drawerTouch=event.touches[0].clientX;},{passive:true});
menuDrawer.addEventListener('touchend',event=>{if(drawerTouch-event.changedTouches[0].clientX>60)closeDrawer();},{passive:true});
document.addEventListener('keydown',event=>{
  if((event.ctrlKey||event.metaKey)&&!event.shiftKey&&!event.altKey&&event.key.toLowerCase()==='b'&&account&&!$('#dialog').open){event.preventDefault();toggleMenu();}
});
