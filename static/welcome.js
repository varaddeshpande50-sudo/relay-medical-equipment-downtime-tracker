'use strict';
// Signed-out landing page: a video hero, then one slide per stage of a repair, each in its own colour.

let welcomed = false;
try { welcomed = localStorage.getItem('relay-welcomed') === 'yes'; } catch {}

// Everything else stays inside this function so its names cannot clash with the app's.
const showWelcome = (() => {
const defs = `<defs>
  <linearGradient id="w-shell" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".55" stop-color="#eaf1f4"/><stop offset="1" stop-color="#bccdd7"/></linearGradient>
  <linearGradient id="w-side" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8ea5b3"/><stop offset=".4" stop-color="#f2f7f9"/><stop offset="1" stop-color="#7f97a6"/></linearGradient>
  <linearGradient id="w-screen" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#17405a"/><stop offset="1" stop-color="#0a2233"/></linearGradient>
  <linearGradient id="w-fluid" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffffd9"/><stop offset="1" stop-color="#cdeffac9"/></linearGradient>
  <radialGradient id="w-door" cx=".38" cy=".32" r=".8"><stop offset="0" stop-color="#fff"/><stop offset=".6" stop-color="#d5e1e7"/><stop offset="1" stop-color="#93a9b6"/></radialGradient></defs>`;
const wheels = y => `<path d="M110 ${y}h200" stroke="#c3d2da" stroke-width="16" stroke-linecap="round"/><path d="M210 ${y-26}v26" stroke="#9db3c0" stroke-width="22"/>
  ${[110,210,310].map(x=>`<circle cx="${x}" cy="${y+20}" r="13" fill="#1c3a4e"/><circle cx="${x}" cy="${y+20}" r="5" fill="#9db3c0"/>`).join('')}`;
const devicesArt = {
  pump:`<path d="M210 22v550" stroke="#c3d2da" stroke-width="11"/><path d="M150 40q0-20 20-20h80q20 0 20 20" fill="none" stroke="#a9bcc7" stroke-width="8" stroke-linecap="round"/>${wheels(576)}
    <path d="M112 46h76q12 0 12 12v92q0 26-30 34h-40q-30-8-30-34V58q0-12 12-12z" fill="url(#w-fluid)" stroke="#fff" stroke-width="4"/><path d="M103 92h94v56q0 24-28 32h-38q-28-8-28-32z" fill="#bfe9f8b8"/><path d="M120 70h42M120 106h22M120 122h30M120 138h22" stroke="#5f8ba0" stroke-width="4" stroke-linecap="round"/>
    <path d="M150 184v34q0 18-22 18-40 0-40 40v98q0 60-34 78" fill="none" stroke="#e8f8fd" stroke-width="7" stroke-linecap="round"/>
    <rect x="80" y="226" width="272" height="236" rx="34" fill="#7f97a6"/><rect x="76" y="218" width="268" height="234" rx="34" fill="url(#w-shell)"/>
    <rect x="100" y="244" width="152" height="116" rx="14" fill="url(#w-screen)"/><path d="M176 262l32 56h-64z" fill="none" stroke="#ff8f7d" stroke-width="7" stroke-linejoin="round"/><path d="M176 282v15M176 306v1" stroke="#ff8f7d" stroke-width="7" stroke-linecap="round"/><path d="M118 342h64" stroke="#ff8f7d" stroke-width="7" stroke-linecap="round"/><path d="M196 342h38" stroke="#3d6a83" stroke-width="7" stroke-linecap="round"/>
    ${[0,1,2,3].map(r=>[0,1].map(c=>`<rect x="${270+c*30}" y="${246+r*30}" width="22" height="20" rx="6" fill="${r===3&&c?'#e4573d':'#a9bec9'}"/>`).join('')).join('')}
    <path d="M100 384h222" stroke="#b4c6d0" stroke-width="3"/><rect x="100" y="402" width="120" height="26" rx="13" fill="#c9d8e0"/><circle cx="296" cy="415" r="14" fill="#1c3a4e"/><circle cx="296" cy="415" r="5" fill="#ff8f7d"/><rect x="186" y="204" width="50" height="16" rx="8" fill="#ff6a50"/>`,
  sterilizer:`<rect x="42" y="150" width="348" height="370" rx="44" fill="#7f97a6"/><rect x="34" y="140" width="348" height="368" rx="44" fill="url(#w-shell)"/>
    <path d="M110 118q-16-20 0-40t0-40M160 118q-16-20 0-40t0-40M210 118q-16-20 0-40t0-40" fill="none" stroke="#ffffffb0" stroke-width="11" stroke-linecap="round"/>
    <circle cx="176" cy="330" r="126" fill="#a4b8c4"/><circle cx="172" cy="324" r="122" fill="url(#w-door)"/><circle cx="172" cy="324" r="92" fill="none" stroke="#a4b8c4" stroke-width="5"/>
    ${[0,45,90,135,180,225,270,315].map(a=>`<circle cx="${172+107*Math.cos(a*Math.PI/180)}" cy="${324+107*Math.sin(a*Math.PI/180)}" r="7" fill="#7f97a6"/>`).join('')}
    <g stroke="#1c3a4e" stroke-width="15" stroke-linecap="round"><path d="M172 262v124M118 293l108 62M118 355l108-62"/></g><circle cx="172" cy="324" r="24" fill="#1c3a4e"/><circle cx="172" cy="324" r="9" fill="#ffc05c"/>
    <circle cx="336" cy="206" r="29" fill="#1c3a4e"/><circle cx="336" cy="206" r="22" fill="#fff"/><path d="M336 206l12-13" stroke="#e4573d" stroke-width="5" stroke-linecap="round"/>
    <rect x="312" y="254" width="48" height="66" rx="10" fill="url(#w-screen)"/><path d="M322 272h28M322 287h18" stroke="#ffc05c" stroke-width="6" stroke-linecap="round"/>${[346,382,418].map((y,i)=>`<circle cx="336" cy="${y}" r="11" fill="${['#ffb23e','#a9bec9','#a9bec9'][i]}"/>`).join('')}
    <path d="M70 176h150" stroke="#b4c6d0" stroke-width="9" stroke-linecap="round"/><path d="M84 508v30M332 508v30" stroke="#1c3a4e" stroke-width="28" stroke-linecap="round"/>`,
  ecg:`<path d="M210 330v230" stroke="#c3d2da" stroke-width="20"/>${wheels(570)}<rect x="86" y="424" width="248" height="18" rx="9" fill="#8ea5b3"/><rect x="120" y="386" width="96" height="38" rx="8" fill="#e6eef2"/><rect x="226" y="396" width="78" height="28" rx="8" fill="#a9bec9"/>
    <path d="M62 330h304l-20-50H82z" fill="#7f97a6"/><path d="M52 322h316q8 0 6-8l-20-48H66l-20 48q-2 8 6 8z" fill="url(#w-shell)"/>${[0,1,2,3,4,5,6,7].map(i=>`<rect x="${88+i*31}" y="282" width="23" height="14" rx="5" fill="#a9bec9"/>`).join('')}<rect x="42" y="318" width="336" height="26" rx="12" fill="#c5d4dc"/>
    <rect x="66" y="62" width="300" height="206" rx="26" fill="#7f97a6"/><rect x="60" y="54" width="300" height="206" rx="26" fill="url(#w-shell)"/><rect x="80" y="74" width="260" height="166" rx="14" fill="url(#w-screen)"/>
    <path d="M80 116h260M80 158h260M80 200h260M132 74v166M184 74v166M236 74v166M288 74v166" stroke="#ffffff12" stroke-width="2"/>
    <path d="M92 130h50l8-10 8 10h12l8-34 11 58 8-24h40l8-10 8 10h12l8-34 11 58 8-24h26M92 206h40l8-9 8 9h14l8-28 11 46 8-18h42l8-9 8 9h14l8-28 11 46 8-18h20" fill="none" stroke="#8cc4ff" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/>
    <path d="M374 312q46 22 26 82t10 108M374 318q24 40 4 92t2 76" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/><circle cx="410" cy="506" r="10" fill="#e4573d"/><circle cx="380" cy="490" r="10" fill="#ffc05c"/>`,
  monitor:`<path d="M160 62q0-34 34-34h32q34 0 34 34" fill="none" stroke="#1c3a4e" stroke-width="18"/><path d="M210 410v130" stroke="#c3d2da" stroke-width="30"/><path d="M112 566q0-30 34-30h128q34 0 34 30z" fill="url(#w-side)"/>
    <rect x="16" y="70" width="400" height="354" rx="42" fill="#7f97a6"/><rect x="8" y="58" width="400" height="354" rx="42" fill="url(#w-shell)"/><rect x="34" y="86" width="348" height="250" rx="18" fill="url(#w-screen)"/>
    <path d="M52 152h38l7-9 8 9h10l8-40 12 68 8-28h36l7-9 8 9h10l8-40 12 68 8-28h22" fill="none" stroke="#6ff0b8" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"/><path d="M52 228q14-36 28 0t28 0 28 0 28 0 28 0 28 0 28 0" fill="none" stroke="#6fd3ff" stroke-width="6" stroke-linecap="round"/><path d="M52 296q24-26 48 0t48 0 48 0 48 0" fill="none" stroke="#ffd166" stroke-width="6" stroke-linecap="round"/>
    <g font-family="Bricolage,Inter,Arial,sans-serif" font-weight="800" font-size="56"><text x="296" y="164" fill="#6ff0b8">72</text><text x="296" y="238" fill="#6fd3ff">98</text><text x="296" y="312" fill="#ffd166">16</text></g>
    <circle cx="352" cy="374" r="17" fill="#1c3a4e"/><circle cx="352" cy="374" r="6" fill="#6ff0b8"/>${[0,1,2,3].map(i=>`<rect x="${44+i*52}" y="362" width="38" height="24" rx="9" fill="#a9bec9"/>`).join('')}<path d="M408 330q34 10 30 70t-28 96" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"/><rect x="394" y="488" width="30" height="50" rx="12" fill="#dce8ed"/>`
};
const cog = c => `<svg viewBox="0 0 100 100"><path fill="${c}" d="M43 4h14l3 13 9 4 12-7 9 10-7 11 3 10 11 4v14l-12 3-4 9 7 12-10 9-12-7-9 4-3 11H43l-3-12-9-4-12 7-9-10 7-11-4-9-11-4V46l12-3 4-9-7-12 10-9 11 7 10-4z"/><circle cx="50" cy="52" r="17" fill="#0003"/></svg>`;
const parts = {
  gear:cog('#eef4f7'), gearDark:cog('#1c3a4e'),
  battery:'<svg viewBox="0 0 100 60"><rect x="4" y="6" width="82" height="48" rx="12" fill="#eef4f7"/><rect x="88" y="20" width="9" height="20" rx="4" fill="#a9bec9"/><rect x="13" y="15" width="17" height="30" rx="5" fill="#e4573d"/><rect x="35" y="15" width="17" height="30" rx="5" fill="#c3d2da"/><rect x="57" y="15" width="17" height="30" rx="5" fill="#c3d2da"/></svg>',
  wrench:'<svg viewBox="0 0 100 100"><path d="M92 25 77 40 62 36 59 22 74 8Q55 0 43 14q-9 11-4 25L8 71q-7 9 1 18t18 1l32-32q17 6 28-6 10-11 5-27z" fill="#eef4f7"/><circle cx="19" cy="80" r="5" fill="#8ea5b3"/></svg>',
  valve:'<svg viewBox="0 0 100 100"><path d="M50 26v26" stroke="#a9bec9" stroke-width="10"/><rect x="22" y="12" width="56" height="16" rx="8" fill="#1c3a4e"/><rect x="4" y="50" width="92" height="34" rx="8" fill="#eef4f7"/><circle cx="50" cy="67" r="25" fill="#d3dfe5"/><circle cx="50" cy="67" r="11" fill="#8ea5b3"/></svg>',
  label:'<svg viewBox="0 0 100 100"><rect x="4" y="4" width="92" height="92" rx="14" fill="#fff"/><path fill="#1c3a4e" d="M16 16h24v24H16zM60 16h24v24H60zM16 60h24v24H16zM48 18h6v10h-6zM48 36h8v8h-8zM20 48h10v6H20zM60 48h8v8h-8zM74 48h10v8H74zM48 60h8v12h-8zM62 62h10v8H62zM76 66h8v18h-8zM60 76h10v8H60z"/><path fill="#fff" d="M22 22h12v12H22zM66 22h12v12H66zM22 66h12v12H22z"/></svg>',
  tick:'<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="#fff"/><path d="M29 52l15 15 29-33" fill="none" stroke="currentColor" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  sheet:'<svg viewBox="0 0 80 100"><rect x="3" y="8" width="74" height="89" rx="10" fill="#fff"/><rect x="24" y="1" width="32" height="16" rx="7" fill="#1c3a4e"/><path d="M34 40h32M34 58h32M34 76h22" stroke="#b9cad3" stroke-width="6" stroke-linecap="round"/><path d="M14 39l4 5 8-9M14 57l4 5 8-9M14 75l4 5 8-9" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>'
};
const chip = (text,note) => `<span class="w-chip"><b>${text}</b>${note}</span>`;
// Each piece: drawing, left, top, width, tilt. The last two sit out of focus near the edges.
const stages = [
  {word:'Down', colour:'#c8452c', art:'pump', text:'Report a fault from any ward. The team sees it within 30 seconds.',
    pieces:[[chip('Out of service','Infusion pump'),205,420,205,-5],[parts.battery,1010,196,118,12],[chip('Critical','Target 4 hours'),1010,512,190,5],[parts.gearDark,150,118,92,0],[parts.gearDark,-90,330,240,10],[parts.gear,1290,560,230,0]]},
  {word:'Repair', colour:'#a9620b', art:'sterilizer', text:'Every job has an owner, a deadline and a reason if it is waiting.',
    pieces:[[parts.wrench,300,150,132,-8],[chip('In repair','Steam sterilizer'),165,452,205,4],[parts.valve,1040,206,124,8],[chip('Waiting','Valve ordered'),1040,520,185,-5],[parts.wrench,-90,230,230,40],[parts.gearDark,1300,90,210,0]]},
  {word:'Checked', colour:'#2f62bd', art:'ecg', text:'The technician signs off the work. An admin approves it.',
    pieces:[[parts.sheet,330,140,104,-9],[chip('Signed off','ECG machine'),165,484,195,5],[parts.tick,1035,150,104,0],[chip('Approved','By the admin'),1060,520,180,-4],[parts.tick,1310,430,210,0],[parts.sheet,-60,250,200,14]]},
  {word:'Ready', colour:'#08756a', art:'monitor', text:'Back in use, with its history, costs and next service date on record.',
    pieces:[[parts.label,300,140,118,-8],[chip('Working','Patient monitor'),170,486,200,4],[parts.tick,1045,150,96,0],[chip('Next service','In 90 days'),1050,540,185,-5],[parts.label,1310,470,210,16],[parts.gear,-70,300,210,0]]}
];

// "Blue Silk", a free background from motionsites.ai. Offline, the hero keeps its own gradient.
const film = 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260815_034306_165449ef-7d2e-4e81-850f-1939c5cb442d.mp4';
const board = [['Infusion pump','Critical, target 4 hours','Down','#c8452c','pump'],['Steam sterilizer','Waiting for a valve','In repair','#a9620b','sterilizer'],['Patient monitor','Next service in 90 days','Working','#08756a','monitor']];
const hero = () => `<section class="l-hero"><canvas class="l-ribbon" aria-hidden="true"></canvas><video muted loop playsinline preload="auto" aria-hidden="true" tabindex="-1"></video>
  <header class="l-head"><a class="w-logo" href="#overview"><span class="logo">${icon('pulse')}</span>Relay</a><button type="button" class="w-enter">Sign in</button></header>
  <div class="l-body"><div class="l-copy"><h1>Every machine, ready for the next patient.</h1>
    <p>Relay shows your hospital which equipment is down, who is fixing it and what is holding up the repair.</p>
    <div class="l-actions"><button type="button" class="w-enter l-main">Open Relay ${icon('arrow')}</button><button type="button" id="l-more">See how it works</button></div></div>
    <figure class="l-board"><div class="l-card"><div class="l-model" hidden></div><ul>${board.map(([name,note,state,colour,kind],i)=>`<li><button type="button" data-show="${i}"><span class="l-mark" data-art="${kind}">${icon('device')}</span><span><b>${name}</b>${note}</span><em style="background:${colour}">${state}</em></button></li>`).join('')}</ul></div><figcaption>Sample data. Choose a device, then drag to turn it.</figcaption></figure></div>
  <button type="button" id="l-film" hidden></button></section>`;
const ending = () => `<footer class="l-end"><p>Records are stored on your own computer.</p><button type="button" class="w-enter">Sign in</button></footer>`;

return function open(signIn){
  const gate = $('#gate'), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.body.classList.add('welcoming');
  gate.innerHTML = `<div class="landing" tabindex="-1">${hero()}<div class="welcome" style="--flood:${stages[0].colour}">
    <div class="w-stage" aria-hidden="true"><svg width="0" height="0">${defs}</svg>${stages.map((s,i)=>`<div class="w-slide" ${i?'hidden':''} style="background:${s.colour};color:${s.colour}"><div class="w-frame">
      <div class="w-layer w-word"><span>${s.word}</span></div>
      <div class="w-layer"><i class="w-shadow"></i></div>
      <div class="w-layer"><svg class="w-device" viewBox="0 0 440 620">${devicesArt[s.art]}</svg></div>
      ${[s.pieces.slice(0,4),s.pieces.slice(4)].map((set,far)=>`<div class="w-layer ${far?'w-far':''}">${set.map(([art,x,y,w,tilt],n)=>
        `<div class="w-piece" style="--x:${x};--y:${y};--w:${w};--tilt:${tilt}deg;--time:${3.6+n*.45}s;--lag:${-n*1.3}s">${art}</div>`).join('')}</div>`).join('')}</div></div>`).join('')}</div>
    <header class="w-head"><div class="w-tabs" role="group" aria-label="Stages of a repair">${stages.map((s,i)=>`<button type="button" data-stage="${i}">${s.word}</button>`).join('')}<i></i></div></header>
    <div class="w-foot"><div class="w-copy"><h2>Know what’s down.<br>Get it back.</h2><p id="w-text"></p><button type="button" class="w-enter w-main">Open Relay ${icon('arrow')}</button></div>
      <div class="w-moves"><button type="button" data-move="-1" aria-label="Previous stage">${icon('arrow')}</button>
        ${still?'':'<button type="button" id="w-pause" aria-label="Pause slides"></button>'}<button type="button" data-move="1" aria-label="Next stage">${icon('arrow')}</button></div></div></div>${ending()}</div>`;
  const page = gate.querySelector('.landing'), video = gate.querySelector('video'), filmButton = $('#l-film');
  // Without the video, moving ribbons are drawn in its place.
  const ribbon = gate.querySelector('.l-ribbon'), heroBox = gate.querySelector('.l-hero');
  let filmReady = false, flowing = !still, flowFrame = 0, flowTime = 0, flowLast = 0;
  function flow(time){
    flowFrame = 0;
    if (!ribbon.isConnected || filmReady) { ribbon.hidden = true; return; }
    if (flowing) flowTime += Math.min(50,time-(flowLast||time))/1000;
    flowLast = time;
    const w = ribbon.clientWidth, h = ribbon.clientHeight, pen = ribbon.getContext('2d');
    if (ribbon.width!==w || ribbon.height!==h) { ribbon.width = w; ribbon.height = h; }
    pen.clearRect(0,0,w,h);
    for (const [count,base,tall,colour,pace] of [[34,.62,.2,'70,128,240',.32],[24,.34,.14,'150,120,235',-.24]])
      for (let i=0; i<count; i++) {
        const k = i/count;
        pen.beginPath();
        for (let x=-20; x<=w+24; x+=24) {
          const t = x/w, y = h*(base+Math.sin(t*3.1+flowTime*pace+k*.9)*tall+Math.sin(t*6.3-flowTime*pace*1.4+k*2.1)*.045+(k-.5)*.2*(.35+Math.sin(t*2.2+flowTime*pace*.7)**2)-t*.16);
          if (x<0) pen.moveTo(x,y); else pen.lineTo(x,y);
        }
        pen.strokeStyle = `rgba(${colour},${.05+.2*Math.sin(k*Math.PI)})`;
        pen.lineWidth = h*.012;
        pen.stroke();
      }
    if (flowing && page.scrollTop<innerHeight) flowFrame = requestAnimationFrame(flow);
  }
  const startFlow = () => { flowLast = 0; flowFrame ||= requestAnimationFrame(flow); };
  const showFilm = () => {
    const paused = filmReady ? video.paused : !flowing;
    filmButton.hidden = false;
    filmButton.className = paused ? 'paused' : '';
    filmButton.setAttribute('aria-label',paused ? 'Play background movement' : 'Pause background movement');
  };
  video.onloadeddata = () => { filmReady = true; video.classList.add('ready'); showFilm(); };
  video.onplay = video.onpause = () => { if (filmReady) showFilm(); };
  filmButton.onclick = () => {
    const stop = !filmButton.classList.contains('paused');
    if (!filmReady) { flowing = !flowing; if (flowing) startFlow(); showFilm(); }
    else if (video.paused) video.play().catch(()=>{}); else video.pause();
    modelBox.toggleAttribute('data-still',stop);
    if (stop) stopTour(); else model?.run();
  };
  page.addEventListener('scroll',()=>{ if (flowing && !filmReady) startFlow(); },{passive:true});
  startFlow(); showFilm();

  // The equipment card: each row shows its device as a 3D model that turns.
  const rows = [...gate.querySelectorAll('[data-show]')], modelBox = gate.querySelector('.l-model'), card = gate.querySelector('.l-card');
  let shown = -1, tour, model;
  function show(i){
    if (i===shown) return;
    shown = i;
    rows.forEach((row,n)=>row.setAttribute('aria-pressed',String(n===i)));
    if (!gear) return;
    const canvas = document.createElement('canvas');
    canvas.tabIndex = 0; canvas.setAttribute('role','img'); canvas.setAttribute('aria-label',`3D picture of a ${board[i][0].toLowerCase()}. Use the left and right arrow keys to turn it.`);
    modelBox.hidden = false; modelBox.replaceChildren(canvas);
    modelBox.style.setProperty('--glow',board[i][3]);
    model = gear.viewer(canvas,board[i][4],board[i][3],{idle:true,plinth:false});
  }
  const stopTour = () => clearInterval(tour);
  rows.forEach((row,i)=>row.onclick=()=>{ stopTour(); show(i); });
  modelBox.addEventListener('pointerdown',stopTour);
  modelBox.addEventListener('keydown',event=>{ stopTour(); event.stopPropagation(); });
  loadGear().then(()=>{
    if (!card.isConnected) return;
    const first = Math.max(0,shown); shown = -1; show(first);
    if (!still) tour = setInterval(()=>{ if (!card.isConnected) stopTour(); else if (!document.hidden && page.scrollTop<innerHeight*.6) show((shown+1)%rows.length); },6000);
  });
  show(0);
  if (!still) heroBox.addEventListener('pointermove',event=>{
    if (event.pointerType!=='mouse') return;
    card.style.setProperty('--ry',((event.clientX/innerWidth-.5)*9).toFixed(2)+'deg');
    card.style.setProperty('--rx',((.5-event.clientY/innerHeight)*7).toFixed(2)+'deg');
  });
  video.muted = true;
  video.src = film;
  if (!still) video.play().catch(()=>{});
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
    clearInterval(timer); video.pause(); video.removeAttribute('src');
    welcomed = true;
    document.body.classList.remove('welcoming');
    signIn();
    gate.querySelector('input')?.focus();
  });
  measure(); play(playing); page.focus({preventScroll:true});
  document.fonts?.load('800 100px Bricolage').then(measure,()=>{});
};
})();
