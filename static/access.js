'use strict';

let account = null;
let authOptions;
const isAdmin = () => account?.role==='Admin';
const canWrite = () => account && !['Viewer','Vendor'].includes(account.role);

async function relayFetch(url, options={}){
  const response = await fetch(branchPath()+url,{...options, headers:{...options.headers,'X-Relay':'1'}});
  if (response.status===401 && account){
    account=null;
    document.body.classList.add('locked');
    location.reload();
  }
  return response;
}

async function readAPI(route){
  const response=await relayFetch('/api/'+route);
  const result=await response.json();
  if (!response.ok) throw Error(result.error||'Request failed.');
  return result;
}

async function startRelay(){
  const gate=$('#gate');
  try {
    setupTheme();
    authOptions=await readAPI('session');
    account=authOptions.user;
    if (!account) { showLogin(authOptions); return; }
    if(account.role==='Officer'){await officerPortal();return;}
    if(account.role==='Vendor'){await vendorPortal();return;}
    document.body.dataset.role=account.role;
    document.body.classList.remove('locked');
    gate.remove();
    $('#theme-slot').append($('#themes'));
    $('#identity').textContent=account.name+' · '+(account.central?'Super Admin':account.role);
    $('#account').onclick=accountPanel;
    await refresh();
    if(canWrite()&&data)syncQueue();
    document.querySelectorAll('.rail nav a').forEach(a=>{a.title=a.textContent;a.setAttribute('aria-label',a.title);});
  } catch(e) {
    gate.textContent=e.message+' Reload to try again.';
  }
}

function showLogin({setup,client,nonce}){
  document.title='Relay · Medical equipment downtime';
  $('#gate').innerHTML=`<div class="entry">
    <relay-signal aria-hidden="true"></relay-signal>
    <div class="brand"><span class="logo">${icon('pulse')}</span>Relay</div>
    <div class="entry-copy">
      <small>Medical equipment downtime</small>
      <div class="headline">Keep care<br><em>in motion.</em></div>
      <p>Report a breakdown, track repairs and see which devices are ready for use.</p>
    </div>
    <article class="login-card">
    <small>${icon('clinic')} ${esc(authOptions.hospital)}</small><h1>${setup?'Create your admin account':'Welcome back'}</h1>
    <p>${setup?'Use your private setup code from RELAY_SETUP_CODE on the host or the local Relay terminal.':'Sign in with an account added by your administrator.'}</p>
    <form class="form" id="login" method="post">
      ${setup?'<label>Setup code<input name="setup_code" type="password" required autocomplete="off"></label><label>Your name<input name="name" maxlength="80" autocomplete="name" required></label>':''}
      <label>Email<input name="email" type="email" autocomplete="username" required maxlength="254"></label>
      <label>Password<input name="password" type="password" minlength="12" maxlength="256" required autocomplete="${setup?'new-password':'current-password'}">${setup?'<small>At least 12 characters</small>':''}</label>
      <button type="submit" class="primary">${setup?'Create administrator':'Sign in'}</button>
    </form>
    <div id="google-button"></div><p id="google-help" class="muted"></p>
    <p id="login-error" class="error" role="alert"></p>
  </article>
    <div class="entry-foot">
      <span>${icon('device')} QR issue reporting</span>
      <span>${icon('tool')} Repair history</span>
      <span>${icon('clock')} Downtime reports</span>
    </div>
  </div>`;
  const form=$('#login'), error=$('#login-error');
  async function submit(fields){
    error.textContent='';
    form.querySelector('button').disabled=true;
    try {
      await post('sign-in',fields);
      location.reload();
    } catch(e) {
      error.textContent=e.message+(fields.credential?' Reload to retry Google sign-in.':'');
      form.querySelector('button').disabled=false;
    }
  }
  form.onsubmit=e=>{e.preventDefault();submit(Object.fromEntries(new FormData(form)));};
  const help=$('#google-help');
  if (!client){
    help.textContent='Google sign-in is disabled for this workspace.';
    return;
  }
  if(location.protocol==='https:'&&location.hostname!=='localhost'){
    help.textContent='Use your Relay password on the private network.';return;
  }
  if (location.hostname!=='localhost'){
    const a=document.createElement('a');
    a.href='http://localhost:'+location.port+location.pathname+location.hash;
    a.textContent='Use localhost for Google sign-in';
    help.append(a);
    return;
  }
  help.textContent=setup?'For Google, enter the setup code first. Your Google profile supplies your name and email.':'';
  const script=document.createElement('script');
  script.src='https://accounts.google.com/gsi/client';
  script.onerror=()=>help.textContent='Google is unavailable. Check your connection or use your password.';
  script.onload=()=>{
    google.accounts.id.initialize({client_id:client,nonce,auto_select:false,
      callback:({credential})=>submit({credential,setup_code:form.elements.setup_code?.value||''})});
    google.accounts.id.renderButton($('#google-button'),{theme:'outline',size:'large',text:'continue_with',width:270});
  };
  document.head.append(script);
}

function accountPanel(){
  modal('Your account',`<div class="details"><h3>${esc(account.name)}</h3>
    <p>${esc(account.email)} · ${account.role}</p>
    ${isAdmin()?'<button class="secondary" id="team">Manage users</button><button class="secondary" id="audit">Activity log</button><button class="secondary" id="backups">Database backups</button>':''}
    ${hospitalAction('hospital','Hospital workspace')+hospitalAction('preferences','Personalise Relay')}
    <button class="primary" id="logout">Sign out</button><p class="error" role="alert"></p></div>`);
  $('#logout').onclick=async()=>{
    try {await post('logout',{});clearFieldSetup(); location.reload();}
    catch(e){$('#dialog .error').textContent=e.message;}
  };
  if(isAdmin()){
    $('#team').onclick=teamPanel;
    $('#audit').onclick=async()=>{
      try {
        const {entries}=await readAPI('audit');
        modal('Activity log',`<div class="details"><p>Latest 300 actions · Clinic local time</p>${entries.map(entry=>
          `<article><small>${esc(entry.stamp)} · ${esc(entry.email)}</small>
          <p><strong>${esc(entry.name)}</strong> · ${esc(entry.action)}</p>
          <p>${esc(entry.target)}</p></article>`).join('')}</div>`);
      } catch(e){notify(e.message);}
    };
  }
}

async function teamPanel(){
  try {
    const {users}=await readAPI('team');
    modal('Manage users',`<div class="details"><button id="add-user" class="primary">Add user</button>
      ${users.map(u=>`<article><h3>${esc(u.name)} · ${u.role}</h3>
        <p>${esc(u.email)}<br>${u.enabled?'Active':'Disabled'}${u.linked?' · Google linked':''}</p>
        ${u.id===account.id||u.protected?'<small>'+ (u.protected?'Super Admin':'Your account')+'</small>':`<button class="link-btn" data-user="${u.id}">Edit access</button>`}</article>`).join('')}</div>`);
    $('#add-user').onclick=()=>userForm();
    document.querySelectorAll('[data-user]').forEach(btn=>btn.onclick=()=>userForm(users.find(u=>u.id===Number(btn.dataset.user))));
  } catch(e){notify(e.message);}
}

function userForm(u){
  const optional=u||authOptions.client;
  workflow(u?'Edit access':'Add user',
    `${u?`<strong>${esc(u.name)} · ${esc(u.email)}</strong>
    <label>Status<select name="enabled"><option value="yes">Active</option><option value="no" ${!u.enabled?'selected':''}>Disabled</option></select></label>`
      :'<label>Name<input required name="name" maxlength="80"></label><label>Email<input required type="email" name="email" autocomplete="off" maxlength="254"></label>'}
    <label>Role<select name="role">${(u?(['Officer','Vendor'].includes(u.role)?[u.role]:['Viewer','Technician','Admin']):['Viewer','Technician','Admin','Vendor']).map(r=>`<option ${u?.role===r?'selected':''}>${r}</option>`).join('')}</select></label>
    <p class="muted">Viewers can read and download. Technicians can maintain records. Admins control access. Vendors see only their released work orders.</p>
    <label>${u?'Reset password':'Password'}<input type="password" name="password" minlength="12" maxlength="256" autocomplete="new-password" ${optional?'':'required'}></label>
    <p class="muted">At least 12 characters. ${u?'Leave blank to keep current password. Saving ends active sessions.':optional?'Leave blank for Google-only access with a Gmail or Workspace address.':''}</p>`,
    'Save access','team',values=>u?{...values,action:'edit',enabled:values.enabled==='yes',id:u.id}:{...values,action:'add'},teamPanel);
}

window.addEventListener('pageshow',event=>{if(event.persisted) location.reload();});
