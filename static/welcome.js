'use strict';
// Signed-out landing page: Relay's own screens, then one slide per stage of a repair, each in its own colour.

let welcomed = false;
try { welcomed = localStorage.getItem('relay-welcomed') === 'yes'; } catch {}

// Everything else stays inside this function so its names cannot clash with the app's.
const showWelcome = (() => {
const chip = (text,note) => `<span class="w-chip"><b>${text}</b>${note}</span>`;
// Each label: text, left, top, width, tilt.
const stages = [
  {word:'Down', colour:'#c8452c', art:'pump', text:'Report a fault from any ward. The team sees it within 30 seconds.',
    pieces:[[chip('Out of service','Infusion pump'),205,420,205,-5],[chip('Critical','Target 4 hours'),1010,512,190,5]]},
  {word:'Repair', colour:'#a9620b', art:'sterilizer', text:'Every job has an owner, a deadline and a reason if it is waiting.',
    pieces:[[chip('In repair','Steam sterilizer'),165,452,205,4],[chip('Waiting','Valve ordered'),1040,520,185,-5]]},
  {word:'Checked', colour:'#2f62bd', art:'ecg', text:'The technician signs off the work. An admin approves it.',
    pieces:[[chip('Signed off','ECG machine'),165,484,195,5],[chip('Approved','By the admin'),1060,520,180,-4]]},
  {word:'Ready', colour:'#08756a', art:'monitor', text:'Back in use, with its history, costs and next service date on record.',
    pieces:[[chip('Working','Patient monitor'),170,486,200,4],[chip('Next service','In 90 days'),1050,540,185,-5]]}
];

// Pictures of Relay's own pages, taken with sample data.
const screens = [['floor','Equipment floor','Every device by ward, with its status.'],['repairs','Repairs','Who is fixing what, and what is late.'],['checks','Checks','Records, calibration and contracts that need action.'],['service','Service dates','The next service for each device.']];
const hero = () => `<section class="l-hero"><header class="l-head"><a class="w-logo" href="#overview"><span class="logo">${icon('pulse')}</span>Relay</a><button type="button" class="w-enter">Sign in</button></header>
  <div class="l-intro"><h1>See every hospital machine on one screen.</h1><div><p>Relay shows which equipment is down, who is fixing it and why it is waiting.</p>
    <div class="l-actions"><button type="button" class="w-enter l-main">Open Relay</button><button type="button" id="l-more">See how it works</button></div></div></div>
  <div class="l-show"><div class="l-tabs" role="group" aria-label="Relay screens">${screens.map(([,title],i)=>`<button type="button" data-screen="${i}" aria-pressed="${!i}">${title}</button>`).join('')}</div>
    <p id="l-note">${screens[0][2]}</p><picture><source media="(max-width:820px)" srcset="screen-floor-m.webp"><img src="screen-floor.webp" width="1920" height="1200" alt="Relay page with sample data: Equipment floor"></picture></div></section>`;
const ending = () => `<footer class="l-end"><p>Records are stored on your own computer.</p><button type="button" class="w-enter">Sign in</button></footer>`;

return function open(signIn){
  const gate = $('#gate'), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.body.classList.add('welcoming');
  gate.innerHTML = `<div class="landing" tabindex="-1">${hero()}<div class="welcome" style="--flood:${stages[0].colour}">
    <div class="w-stage" aria-hidden="true">${stages.map((s,i)=>`<div class="w-slide" ${i?'hidden':''} style="background:${s.colour};color:${s.colour}"><div class="w-frame">
      <div class="w-layer w-word"><span>${s.word}</span></div>
      <div class="w-layer"><i class="w-shadow"></i></div>
      <div class="w-layer"><img class="w-device" data-portrait="${s.art}" alt="" hidden></div>
      <div class="w-layer">${s.pieces.map(([label,x,y,w,tilt],n)=>
        `<div class="w-piece" style="--x:${x};--y:${y};--w:${w};--tilt:${tilt}deg;--time:${3.6+n*.45}s;--lag:${-n*1.3}s">${label}</div>`).join('')}</div></div></div>`).join('')}</div>
    <header class="w-head"><div class="w-tabs" role="group" aria-label="Stages of a repair">${stages.map((s,i)=>`<button type="button" data-stage="${i}">${s.word}</button>`).join('')}<i></i></div></header>
    <div class="w-foot"><div class="w-copy"><h2>Know what’s down.<br>Get it back.</h2><p id="w-text"></p><button type="button" class="w-enter w-main">Open Relay ${icon('arrow')}</button></div>
      <div class="w-moves"><button type="button" data-move="-1" aria-label="Previous stage">${icon('arrow')}</button>
        ${still?'':'<button type="button" id="w-pause" aria-label="Pause slides"></button>'}<button type="button" data-move="1" aria-label="Next stage">${icon('arrow')}</button></div></div></div>${ending()}</div>`;
  const page = gate.querySelector('.landing'), picture = gate.querySelector('.l-show picture');
  gate.querySelectorAll('[data-screen]').forEach(button=>button.onclick=()=>{
    const [key,title,note] = screens[button.dataset.screen];
    gate.querySelectorAll('[data-screen]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
    $('#l-note').textContent = note;
    picture.querySelector('source').srcset = `screen-${key}-m.webp`;
    Object.assign(picture.querySelector('img'),{src:`screen-${key}.webp`,alt:'Relay page with sample data: '+title});
  });
  loadGear().then(()=>{ if (gear) gate.querySelectorAll('[data-portrait]').forEach(img=>{ img.src = gear.portrait(img.dataset.portrait); img.hidden = false; }); });
  $('#l-more').onclick = () => root.scrollIntoView({behavior:still?'instant':'smooth'});
  const root = gate.querySelector('.welcome'), slides = [...root.querySelectorAll('.w-slide')], tabs = [...root.querySelectorAll('[data-stage]')], bar = root.querySelector('.w-tabs i');
  const reach = [.4,.3,.15,.55,.75], speed = 970;
  const curve = [[0,0],[.13,.012],[.28,.047],[.41,.105],[.485,.158],[.546,.246],[.583,.55],[.62,.825],[.69,.9],[.79,.94],[.93,.975],[1,1]];
  let now = 0, moving = false, waiting = null, playing = !still, timer, seen = false;

  function cover(t){
    const k = curve.findIndex(p=>p[0]>=t), [a,b] = [curve[Math.max(0,k-1)],curve[k]];
    const f = b[0]===a[0] ? 1 : (t-a[0])/(b[0]-a[0]);
    return a[1]+(b[1]-a[1])*f*f*(3-2*f);
  }
  function layout(){
    if (!root.isConnected) return;
    const w = innerWidth, h = innerHeight, phone = w<=820 || h>w;
    const u = phone ? Math.min(w/620,(h-300)/640) : Math.min(w/1440,h/900);
    root.classList.toggle('phone',phone);
    root.style.setProperty('--u',Math.max(.2,u)+'px');
    const room = phone ? w/u*.93 : 1300;
    root.querySelectorAll('.w-word span').forEach(span=>{
      span.style.fontSize = 'calc(100*var(--u))';
      const size = Math.min(500,100*room/(span.getBoundingClientRect().width/u||room/5));
      span.style.fontSize = `calc(${size}*var(--u))`;
    });
    mark();
  }
  // Hidden slides cannot be measured, so show them for a moment first.
  function measure(){ const off = slides.filter(s=>s.hidden); off.forEach(s=>s.hidden=false); layout(); off.forEach(s=>s.hidden=true); }
  function mark(){
    tabs.forEach((t,i)=>{ if(i===now)t.setAttribute('aria-current','true'); else t.removeAttribute('aria-current'); });
    bar.style.cssText = `width:${tabs[now].offsetWidth}px;transform:translateX(${tabs[now].offsetLeft}px)`;
    $('#w-text').textContent = stages[now].text;
    root.style.setProperty('--flood',stages[now].colour);
  }
  function go(to,dir){
    to = (to+stages.length)%stages.length;
    if (to===now) return;
    if (moving) { waiting = [to,dir]; return; }
    const from = slides[now], next = slides[to], a = [...from.querySelectorAll('.w-layer')], b = [...next.querySelectorAll('.w-layer')];
    now = to; next.hidden = false; mark();
    const finish = () => {
      from.hidden = true; from.style.clipPath = ''; from.style.zIndex = '';
      [...a,...b].forEach(l=>l.style.transform='');
      moving = false;
      if (waiting) { const later = waiting; waiting = null; go(...later); }
    };
    if (still) { finish(); return; }
    moving = true; from.style.zIndex = 2;
    const width = Math.min(innerWidth,1440*parseFloat(root.style.getPropertyValue('--u'))), start = performance.now();
    (function step(time){
      if (!root.isConnected) return;
      const t = Math.max(0,(time-start)/speed), c = cover(Math.min(1,t)), k = Math.min(1,Math.max(0,(t-.5)/.42)), settle = 1-(1-k)*(1-k);
      from.style.clipPath = dir>0 ? `inset(0 ${c*100}% 0 0)` : `inset(0 0 0 ${c*100}%)`;
      a.forEach(l=>l.style.transform=`translateX(${-dir*c*.14*width}px)`);
      b.forEach((l,i)=>l.style.transform=`translateX(${dir*(1-settle)*reach[i]*width}px)`);
      if (t<1||k<1) requestAnimationFrame(step); else finish();
    })(start);
  }
  function play(on){
    playing = on; clearInterval(timer);
    const b = $('#w-pause');
    if (b) { b.classList.toggle('paused',!on); b.setAttribute('aria-label',on?'Pause slides':'Play slides'); }
    if (on) timer = setInterval(()=>{ if(!root.isConnected) clearInterval(timer); else if(!document.hidden&&seen) go(now+1,1); },5000);
  }
  const pick = (to,dir) => { play(false); go(to,dir); };
  tabs.forEach((t,i)=>t.onclick=()=>pick(i,i>now?1:-1));
  root.querySelectorAll('[data-move]').forEach(b=>b.onclick=()=>pick(now+Number(b.dataset.move),Number(b.dataset.move)));
  if ($('#w-pause')) $('#w-pause').onclick = () => play(!playing);
  let down;
  root.onpointerdown = e => { down = [e.clientX,e.clientY]; };
  root.onpointerup = e => {
    if (!down) return;
    const x = e.clientX-down[0], y = e.clientY-down[1]; down = null;
    if (Math.abs(x)>45 && Math.abs(x)>Math.abs(y)) pick(now+(x<0?1:-1),x<0?1:-1);
  };
  const keys = e => {
    if (!root.isConnected) { removeEventListener('keydown',keys); return; }
    if (!seen) return;
    if (e.key==='ArrowRight') pick(now+1,1);
    if (e.key==='ArrowLeft') pick(now-1,-1);
  };
  addEventListener('keydown',keys);
  const resize = () => { if (root.isConnected) measure(); else removeEventListener('resize',resize); };
  addEventListener('resize',resize);
  new IntersectionObserver(([entry])=>{ seen = entry.isIntersecting; },{root:page,threshold:.5}).observe(root);
  page.querySelectorAll('.w-enter').forEach(b=>b.onclick=()=>{
    clearInterval(timer);
    welcomed = true;
    document.body.classList.remove('welcoming');
    signIn();
    gate.querySelector('input')?.focus();
  });
  measure(); play(playing); page.focus({preventScroll:true});
  document.fonts?.load('800 100px Bricolage').then(measure,()=>{});
};
})();
