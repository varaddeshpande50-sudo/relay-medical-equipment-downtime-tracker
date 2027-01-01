'use strict';

let account = null;
let authOptions;
const isAdmin = () => account?.role==='Admin';
const canWrite = () => account && account.role!=='Viewer';

async function relayFetch(url, options={}){
  const response = await fetch(url,{...options, headers:{...options.headers,'X-Relay':'1'}});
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
    if (!account) {
      const signIn=()=>showLogin(authOptions);
      // First setup and scanned QR links go straight to the form.
      if(authOptions.setup||welcomed||!['','#overview'].includes(location.hash)) signIn(); else showWelcome(signIn);
      return;
    }
    document.body.dataset.role=account.role;
    document.body.classList.remove('locked');
    gate.remove();
    $('#theme-slot').append($('#themes'));
    $('#identity').textContent=account.name+' · '+account.role;
    $('#account').onclick=accountPanel;
    await refresh();
    if(!gear)loadGear();
    if(canWrite()&&data)syncQueue();
    document.querySelectorAll('.rail nav a').forEach(a=>{a.title=a.textContent;a.setAttribute('aria-label',a.title);});
  } catch(e) {
    gate.textContent=e.message+' Reload to try again.';
  }
}

function revealPassword(input){
  const button=document.createElement('button');
  button.type='button'; button.className='show-password'; button.textContent='Show';
  button.setAttribute('aria-label','Show password');
  button.onclick=()=>{
    const show=input.type==='password';
    input.type=show?'text':'password';
    button.textContent=show?'Hide':'Show';
    button.setAttribute('aria-label',show?'Hide password':'Show password');
    input.focus();
  };
  const box=document.createElement('span');
  box.className='password-box';
  input.replaceWith(box); box.append(input,button);
}

const forgotHelp=`<details class="forgot"><summary>Forgot your password?</summary>
  <p><b>Technician or Viewer:</b> ask your administrator. They open Account, Manage users, Edit access and set a new one.</p>
  <p><b>Administrator:</b> on the computer that runs Relay, open the Relay folder and double-click <b>Reset Password</b>. Your records stay as they are.</p></details>`;

function showLogin({setup,client,nonce}){
  $('#gate').innerHTML=`<article class="login-card">
    <div class="brand"><span class="logo">${icon('pulse')}</span>Relay</div>
    <h1>${setup?'Create your admin account':'Welcome back'}</h1>
    <p>${setup?'Use the one-time setup code printed in your Relay terminal.':'Sign in with an account added by your administrator.'}</p>
    <form class="form" id="login" method="post">
      ${setup?'<label>Setup code<input name="setup_code" type="password" required autocomplete="off"></label><label>Your name<input name="name" maxlength="80" autocomplete="name" required></label>':''}
      <label>Email<input name="email" type="email" autocomplete="username" required maxlength="254"></label>
      <label>Password<input name="password" type="password" minlength="12" maxlength="256" required autocomplete="${setup?'new-password':'current-password'}">${setup?'<small>At least 12 characters</small>':''}</label>
      <label class="remember"><input type="checkbox" name="remember"> <span>Stay signed in for 7 days<small>Only on a computer that nobody else uses</small></span></label>
      <button type="submit" class="primary">${setup?'Create administrator':'Sign in'}</button>
    </form>
    ${setup?'':forgotHelp}
    <div class="or"><span>or</span></div>
    <div id="google-button"></div><p id="google-help" class="muted"></p>
    <p id="login-error" class="error" role="alert"></p>
    ${setup?'':'<button type="button" class="w-back">See the landing page</button>'}
  </article>`;
  if(!setup) $('.w-back').onclick=()=>showWelcome(()=>showLogin(authOptions));
  const form=$('#login'), error=$('#login-error');
  async function submit(fields){
    error.textContent='';
    fields.remember=form.elements.remember.checked;
    const button=form.querySelector('[type=submit]');
    button.disabled=true;
    try {
      await post('sign-in',fields);
      try { localStorage.setItem('relay-welcomed','yes'); } catch {}
      location.reload();
    } catch(e) {
      error.textContent=e.message+(fields.credential?' Reload to retry Google sign-in.':'');
      button.disabled=false;
    }
  }
  form.onsubmit=e=>{e.preventDefault();submit(Object.fromEntries(new FormData(form)));};
  revealPassword(form.elements.password);
  const help=$('#google-help');
  const googleButton=action=>{
    const button=document.createElement('button');
    button.type='button'; button.className='secondary google-plain'; button.textContent='Continue with Google';
    button.onclick=action;
    $('#google-button').append(button);
  };
  if (!client){
    googleButton(()=>{help.textContent='Google sign-in is not set up yet. On the computer that runs Relay, open the Relay folder, double-click Setup Google Login and follow its steps.';});
    return;
  }
  if(location.protocol==='https:'&&location.hostname!=='localhost'){
    help.textContent='Use your Relay password on the private network.';return;
  }
  if (location.hostname!=='localhost'){
    // Google accepts the name localhost only, so the button moves to that address first.
    googleButton(()=>{location.href='http://localhost:'+location.port+'/'+location.hash;});
    help.textContent='Google needs the localhost address. This button opens it, then choose Google again.';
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
    <button class="secondary" id="password">${account.has_password?'Change my password':'Set a password'}</button>
    <button class="primary" id="logout">Sign out</button><p class="error" role="alert"></p></div>`);
  $('#logout').onclick=async()=>{
    try {await post('logout',{}); location.reload();}
    catch(e){$('#dialog .error').textContent=e.message;}
  };
  $('#password').onclick=passwordForm;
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

function passwordForm(){
  const field=(label,name,kind)=>`<label>${label}<input type="password" name="${name}" minlength="12" maxlength="256" required autocomplete="${kind}"></label>`;
  workflow(account.has_password?'Change my password':'Set a password',
    `${account.has_password?field('Current password','current','current-password'):''}
    ${field('New password','password','new-password')}${field('Type the new password again','again','new-password')}
    <p class="muted">At least 12 characters. Other computers signed in to your account will be signed out.</p>`,
    'Save password','password',({current,password,again})=>{
      if(password!==again) throw Error('The two new passwords do not match.');
      return {current,password};
    },()=>{account.has_password=true;});
  document.querySelectorAll('#workflow [type=password]').forEach(revealPassword);
}

async function teamPanel(){
  try {
    const {users}=await readAPI('team');
    modal('Manage users',`<div class="details"><button id="add-user" class="primary">Add user</button>
      ${users.map(u=>`<article><h3>${esc(u.name)} · ${u.role}</h3>
        <p>${esc(u.email)}<br>${u.enabled?'Active':'Disabled'}${u.linked?' · Google linked':''}</p>
        ${u.id===account.id?'<small>Your account</small>':`<button class="link-btn" data-user="${u.id}">Edit access</button>`}</article>`).join('')}</div>`);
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
    <label>Role<select name="role">${['Viewer','Technician','Admin'].map(r=>`<option ${u?.role===r?'selected':''}>${r}</option>`).join('')}</select></label>
    <p class="muted">Viewers can read and download. Technicians can maintain records. Admins also control users, schedules and retirement.</p>
    <label>${u?'Reset password':'Password'}<input type="password" name="password" minlength="12" maxlength="256" autocomplete="new-password" ${optional?'':'required'}></label>
    <p class="muted">At least 12 characters. ${u?'Leave blank to keep current password. Saving ends active sessions.':optional?'Leave blank for Google-only access with a Gmail or Workspace address.':''}</p>`,
    'Save access','team',values=>u?{...values,action:'edit',enabled:values.enabled==='yes',id:u.id}:{...values,action:'add'},teamPanel);
}

window.addEventListener('pageshow',event=>{if(event.persisted) location.reload();});
