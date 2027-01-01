"""Real Chrome smoke test when available, with temporary data and a loopback-only test server."""
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import threading
import unittest
from wsgiref.simple_server import make_server

from app import create_app, initialize
from mobile import PhoneServer
from support import signed_in_app

CHROME = shutil.which('google-chrome') or shutil.which('google-chrome-stable')
CHECK = r"""
<script>
window.addEventListener('load',async()=>{
 const wait=async test=>{
   for(let i=0;i<150;i++){if(test())return;await new Promise(resolve=>setTimeout(resolve,40));}
   throw Error('Timed out: '+test+' / '+document.body.innerText.slice(0,400));
 };
 const check=(v,label)=>{if(!v)throw Error(label);};
 const send=result=>fetch('/test-result',{method:'POST',body:JSON.stringify(result)});
 try{
   await wait(()=>document.querySelector('.focus-strip'));
   check(document.querySelector('.signals'),'missing signals');
   await wait(()=>document.querySelector('.focus-strip relay-signal canvas')?.width>0);
   check(document.querySelectorAll('relay-signal').length===1,'duplicate waveform');
   document.querySelector('[data-tool="widgets"]').click();
   document.querySelector('[data-show="charts"]').click();
   check(!document.querySelector('#trend-day'),'widget hiding');
   document.querySelector('[data-tool="widget-reset"]').click();
   check(document.querySelector('#trend-day'),'widget reset');
   document.querySelector('[data-tool="search"]').click();
   document.querySelector('#global-input').value='monitor';
   document.querySelector('#global-input').dispatchEvent(new Event('input'));
   check(document.querySelector('#global-results [data-detail]'),'search');
   document.querySelector('#dialog').close();
   location.hash='#tasks';
   await wait(()=>document.querySelectorAll('.lane').length===5);
   const job=document.querySelector('.job[draggable=true]');
   const drag=new DataTransfer();
   job.dispatchEvent(new DragEvent('dragstart',{bubbles:true,dataTransfer:drag}));
   document.querySelector('[data-lane="Waiting for parts"]').dispatchEvent(
     new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:drag}));
   await wait(()=>document.querySelector('[data-lane="Waiting for parts"] .job'));
   document.querySelector('[data-mode-task="split"]').click();
   check(document.querySelector('.split .details'),'split view');
   document.querySelector('[data-mode-task="list"]').click();
   check(document.querySelector('.work-row'),'list view');
   for (const [page,selector] of [['insights','.heat'],['calibration','.work-panel'],['supplies','.work-panel']]){
      location.hash='#'+page;
      await wait(()=>document.body.dataset.view===page && document.querySelector(selector));
   }
   await wait(()=>!syncing);
   const before=data.faults.length;
   form('fault',data.equipment[0].id);
   const report=document.querySelector('form[data-form=fault]');
   report.elements.note.value='Temporary offline test';
   report.querySelector('[value=draft]').click();
   await wait(()=>document.querySelector('#outbox').textContent.includes('1'));
   await syncQueue();
   check(data.faults.length===before+1 && !(await myDrafts()).length,'offline sync');
   const find=s=>document.querySelector(s);
   const close=()=>find('#dialog').close();
   const click=s=>{check(find(s),'Missing '+s);find(s).click();};
   const go=async page=>{
     location.hash='#'+page;
     await wait(()=>document.body.dataset.view===page&&find('#error').hidden);
   };
   check(!find('[data-code="US"]'),'USA option still visible');
   click('[data-tool=collapse]');
   check(find('.rail').inert && find('[data-tool=collapse]').ariaExpanded==='false','hide sidebar');
   click('[data-tool=collapse]');
   click('[data-pin=planner]');
   check(find('[data-group=Favourites] [href="#planner"]'),'pin planner');
   click('[data-group=Favourites] [data-pin=planner]');
   document.dispatchEvent(new KeyboardEvent('keydown',{ctrlKey:true,key:'k'}));
   const input=find('#global-input');
   input.value='assign repair';
   input.dispatchEvent(new Event('input'));
   for(const key of ['ArrowDown','Enter'])input.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true}));
   check(find('#workflow [name=owner]'),'command selection');
   close();
   await go('equipment');
   click('[data-hospital=receipts]');
   click('[data-hospital=receipt]');
   find('#workflow [name=received]').value=todayISO();
   find('#workflow').requestSubmit();
   await wait(()=>find('[data-hospital=verify]'));
   click('[data-hospital=verify]');
   find('#workflow [name=confirmed]').click();
   find('#workflow').requestSubmit();
   await wait(()=>data.equipment.some(d=>d.receipt.verified)&&find('#dialog[open] .details'));
   close();
   const tag=data.equipment[0].asset_tag;
   find('#search').value=tag;
   find('#search').dispatchEvent(new Event('input',{bubbles:true}));
   click('#results [data-detail]');
   check(find('#dialog.drawer #history-kind'),'drawer timeline');
   find('#history-kind').value='Fault';
   find('#history-kind').dispatchEvent(new Event('change',{bubbles:true}));
   check(find('#time-items .log-event'),'fault history filter');
   click('[data-op=compare-pair]');
   check(find('#paired .pair-pickers .brief'),'comparison');
   close();
   check(find('#search').value===tag,'lost device filter');
   await go('floor');
   click('[data-op=scan-move]');
   find('#scan-form [name=code]').value=data.equipment[0].label_code;
   find('#scan-form').requestSubmit();
   const move=find('#workflow');
   move.elements.destination.value='Test room 44';
   move.elements.custodian.value='Team';
   move.requestSubmit();
   await wait(()=>find('#dialog.drawer[open] [data-op=transfer]'));
   check(data.equipment[0].location==='Test room 44','scan checkout');
   close();
   await go('planner');
   click('[data-op=book]');
   find('#workflow [name=title]').value='Test booking';
   find('#workflow').requestSubmit();
   await wait(()=>find('.slot'));
   for(const page of ['handover','purchasing','inbox','budget','health','orders','insights']){
     await go(page);
     check(find('.work-panel'),page);
   }
   click('[data-hospital=weekday]');
   check(find('#dialog[open]'),'heat map details');
   close();
   await go('orders');
   click('[data-hospital=new-work]');
   find('#workflow [name=scope]').value='Browser work order';
   find('#workflow').requestSubmit();
   await wait(()=>find('.order-card'));
   click('[data-hospital=approve]');
   find('#workflow [type=checkbox]').click();
   find('#workflow').requestSubmit();
   await wait(()=>find('.order-card [data-hospital=note]'));
   await go('overview');
   click('[data-hospital=status]');
   check(find('#dialog[open]'),'status filter');
   close();
   click('[data-tool=widgets]');
   click('[data-hospital=grid]');
   click('[data-widget=metrics] [data-hospital=width]');
   check(find('[data-widget=metrics]').dataset.width==='half','metric resizing');
   const transfer=new DataTransfer();
   find('[data-drag=signals]').dispatchEvent(new DragEvent('dragstart',{bubbles:true,dataTransfer:transfer}));
   find('[data-widget=metrics]').dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:transfer}));
   check(layout().order.indexOf('signals')<layout().order.indexOf('metrics'),'grid reorder');
   click('[data-hospital=grid]');
   click('#hospital-switch');
   click('[data-hospital=preferences]');
   find('[name=accent]').value='blue';
   find('#preferences').requestSubmit();
   check(document.body.dataset.accent==='blue','accent');
   check(find('#hospital-feed'),'live feed');
   await go('command');
   await wait(()=>find('.raj-map polygon'));
   check(find('.raj-map').querySelectorAll('polygon').length===41,'district count');
   check(rajasthanShapes.map(r=>r[0]).sort().join('|')===[...data.region.districts].sort().join('|'),'district names');
   click('[data-region=district]');
   find('#workflow select').value='Jaipur';
   find('#workflow').requestSubmit();
   await wait(()=>find('.rank [data-value="Jaipur"]'));
   find('.raj-map [data-value="Jaipur"]').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
   click('.rank [data-scope=site]');
   click('.rank [data-scope=unit]');
   click('.rankings [data-detail]');
   check(find('#dialog .passport'),'QR digital passport');
   close();
   await go('register');
   click('[data-sort="2"]');
   click('#sheet-all');
   check(marked.size===data.equipment.length,'bulk selection');
   click('[data-region=saveview]');
   find('#save-sheet input').value='Ward view';
   find('#save-sheet').requestSubmit();
   check(find('#saved-sheet').options.length===2,'save table view');
   click('#language');
   check(document.documentElement.lang==='hi'&&find('#title').textContent==='उपकरण डेटा तालिका','Hindi register');
   await go('lifecycle');
   await wait(()=>find('#title').textContent==='उपकरण जीवनचक्र');
   click('[data-region=Checklist]');
   check(find('#workflow').querySelectorAll('input[type=checkbox]').length===4,'readiness');
   find('#workflow [name=note]').value='Site check 1';
   find('#workflow').querySelectorAll('input[type=checkbox]').forEach(c=>c.click());
   find('#workflow').requestSubmit();
   await wait(()=>find('#dialog .passport [data-region=Installed]'));
   check(find('#history-kind [value=Lifecycle]'),'lifecycle history');
   close();
   click('#language');
   check(find('#title').textContent==='Equipment lifecycle','English restored');
   await go('assurance');
   click('[data-region=contract]');
   check(find('#workflow [name=resolve]')&&find('#workflow [name=rate]'),'contract fields');
   close();
   await go('atlas');
   click('[data-enterprise=site]');
   const coords=find('#workflow');
   coords.elements.district.value='Jaipur';
   coords.elements.block.value='North';
   coords.elements.latitude.value='26.9';
   coords.elements.longitude.value='75.8';
   coords.requestSubmit();
   await wait(()=>find('.osm-pin'));
   check(!find('#osm-window img'),'no map tile traffic by default');
   click('.osm-pin');
   check(find('#site-choices').textContent.includes('North'),'site detail');
   click('[data-enterprise=assets-map]');
   await wait(()=>find('#site-choices [data-detail]'));
   click('#site-choices [data-detail]');
   check(find('.life-steps'),'lifecycle steps');
   click('[data-issue=native]');
   check(find('#workflow [name=required_by]')&&find('#workflow [name=estimate]'),'detailed downtime timing');
   close();
   await post('form-settings',{url:'https://docs.google.com/forms/d/e/demo/viewform?entry.1=RELAY_LABEL&entry.2=RELAY_TAG&entry.3=RELAY_DEVICE&entry.4=RELAY_HOSPITAL'});
   await refresh();
   detail(data.equipment[0].id);
   const prefilled=new URL(find('[data-google-issue]').href);
   check(prefilled.searchParams.get('entry.1')===data.equipment[0].label_code&&prefilled.searchParams.get('entry.4')===data.hospital.name,'Google prefill');
   close();
   await go('governance');
   await wait(()=>find('#report-month'));
   check(find('[data-enterprise=officer]'),'central delegation');
   await go('builder');
   click('[data-enterprise=right][data-num="0"]');
   check(reportLayout.items[1]===0,'custom report order');
   click('[data-enterprise=save-columns]');
   check(preference('report-layout',{}).items[1]===0,'saved report');
   await go('usage');
   click('[data-enterprise=usage]');
   find('#workflow [name=minutes]').value='120';
   find('#workflow').requestSubmit();
   await wait(()=>find('#usage-grid .meter'));
   check(find('#usage-grid').textContent.includes('25%'),'utilisation');
   await go('desk');
   click('[data-enterprise=ticket]');
   check(find('#workflow [name=channel]'),'intake channels');
   close();
   await go('quality');
   click('[data-ctl=timeline]');
   check(find('#dialog .case-log li'),'complaint history');
   close();
   click('[data-ctl=cost]');
   find('#prices [name=quote]').value='300';
   find('#prices [name=price]').value='4000';
   find('#prices').requestSubmit();
   await wait(()=>find('#forecast h3'));
   close();
   await go('fleet');
   find('#fleet-query [name=min]').value='1000000';
   find('#fleet-query [name=min]').dispatchEvent(new Event('input',{bubbles:true}));
   check(find('#fleet-result').textContent.includes('0 matching'),'fleet filters');
   await go('floor');
   check(find('.zone .floor-unit'),'floor markers');
   await go('signals4');
   click('[data-hub=simulate4]');
   find('#demo4').value='99';
   find('#demo4').dispatchEvent(new Event('input'));
   check(find('#trace4').textContent.includes('High'),'simulation');
   close();
   check(!(await readAPI('live')).events.length,'simulation must not create alerts');
   await go('standards4');
   click('[data-hub=lab4]');
   check(find('[name=instrument]'),'calibration equipment');
   close();
   await go('reports4');
   click('[data-hub=mail4]');
   check(find('[name=cadence]').options.length===3,'delivery cadence');
   close();
   await go('tech4');
   check(find('[data-hub=pack4]'),'offline technician tasks');
   await go('builder4');
   click('[data-hub=add4]');
   click('#insert4');
   check(document.querySelectorAll('.grid4 article').length===4,'add chart');
   click('[data-hub=reset4]');
   await go('campus');
   check(find('#geometry3 [data-hub=unit]'),'3D equipment');
   click('[data-hub=assistant]');
   click('[data-hub=sample]');
   await wait(()=>find('.reply3'));
   close();
   click('[data-hub=brief]');
   click('[data-ctl=next-tv]');
   check(find('#relay-screen h1').textContent.includes('priority'),'executive rotation');
   click('[data-ctl=exit-tv]');
   await go('network');
   await wait(()=>find('#network3 #osm-window'));
   await go('treasury');
   check(find('.bars3').children.length===5,'capital forecast');
   await go('assurance3');
   click('[data-hub=hold]');
   check(find('#workflow textarea'),'safety hold');
   close();
   await go('overview');
   click('[data-ctl=tv]');
   click('[data-ctl=pause-tv]');
   click('[data-ctl=next-tv]');
   check(find('#relay-screen h1').textContent.includes('repair'),'TV rotation');
   click('[data-ctl=exit-tv]');
   await go('procurement');
   click('[data-enterprise=supply]');
   check(find('#workflow [name=qty]'),'supply order');
   close();
   await go('field');
   check(find('.field-controls [data-tool=scan]'),'field scanner');
   const reg=await navigator.serviceWorker.ready;
   check(reg.active&&await caches.match('/offline.html'),'offline resources');
   check(!(await caches.match('/api/dashboard')),'private API never cached');
   localStorage.setItem(fieldKey(),JSON.stringify({actor:account.id,workspace:data.workspace}));
   const offlineFrame=document.createElement('iframe');
   // Exercise exactly the cached fallback while the test server remains available.
   offlineFrame.srcdoc=await (await caches.match('/offline.html')).text();
   const loaded=new Promise(resolve=>offlineFrame.onload=resolve);
   document.body.append(offlineFrame);
   await loaded;
   const offlineDoc=offlineFrame.contentDocument;
   const offlineForm=offlineDoc.querySelector('form');
   const isolatedKey='relay-field:'+offlineFrame.contentWindow.location.pathname;
   if(offlineForm.hidden){
     localStorage.setItem(isolatedKey,localStorage.getItem(fieldKey()));
     const again=new Promise(resolve=>offlineFrame.onload=resolve);
     offlineFrame.srcdoc=offlineFrame.srcdoc+' ';
     await again;
   }
   const entryForm=offlineFrame.contentDocument.querySelector('form');
   check(!entryForm.hidden,'offline profile');
   entryForm.elements.label.value=data.equipment[0].label_code;
   entryForm.elements.note.value='Offline inspection';
   entryForm.requestSubmit();
   await wait(()=>offlineFrame.contentDocument.querySelector('#status').textContent.startsWith('Saved.'));
   offlineFrame.remove();localStorage.removeItem(isolatedKey);clearFieldSetup();
   await syncQueue();
   check((await myDrafts()).length===1,'unsigned offline work needs confirmation');
   await outbox();
   const oldConfirm=window.confirm;
   window.confirm=()=>true;
   click('[data-review-draft]');
   window.confirm=oldConfirm;
   await wait(()=>data.faults.some(f=>f.description==='Offline inspection'));
   check(!(await myDrafts()).length,'offline capture confirmed and synced');
   await send({ok:true});
 }catch(e){await send({error:String(e),line:e.stack});}
});
</script>"""


PHONE = r"""
<script>
window.addEventListener('load',async()=>{
  const send=result=>fetch('/test-result',{method:'POST',body:JSON.stringify(result)});
  try{
    const wait=async test=>{
      for(let i=0;i<240;i++){if(test())return;await new Promise(resolve=>setTimeout(resolve,40));}
      throw Error('Timeout loading '+test);
    };
    await wait(()=>document.querySelector('.focus-strip'));
    const width=window.innerWidth;
    if(width>650 || getComputedStyle(document.querySelector('#mobile-nav')).display==='none')
      throw Error('Mobile navigation at '+width);
    if(document.querySelectorAll('#quick button').length!==4)throw Error('Quick actions');
    const toggle=document.querySelector('[data-tool=collapse]');
    if(getComputedStyle(toggle).display==='none')throw Error('Toggle missing');
    toggle.click();
    if(!document.querySelector('dialog[open] .mobile-menu [href="#floor"]'))throw Error('Mobile menu');
    document.querySelector('#dismiss').click();
    for(const page of ['overview','tasks','supplies','calibration','insights','equipment',
                       'handover','purchasing','planner','floor','inbox','recalls','budget','health','orders','command','register','lifecycle','assurance','builder','field','quality','fleet','procurement','governance','desk','usage','atlas']){
      location.hash='#'+page;
      await wait(()=>document.body.dataset.view===page);
      if(page==='command')await wait(()=>document.querySelector('.raj-map polygon'));
      if(document.documentElement.scrollWidth>width+1)
        throw Error(page+' exceeds '+width+' px, content '+document.documentElement.scrollWidth);
    }
    await send({ok:true,width});
  }catch(e){await send({error:String(e),line:e.stack});}
});
</script>"""


ACCESS = r"""
<script>
window.addEventListener('load',async()=>{
  const send=result=>fetch('/test-result',{method:'POST',body:JSON.stringify(result)});
  try{
    for(let i=0;i<150&&!document.querySelector('#login');i++)
      await new Promise(resolve=>setTimeout(resolve,40));
    const form=document.querySelector('#login');
    if(!form?.elements.password?.required||!form.elements.email.required||form.elements.setup_code)
      throw Error('Expected existing staff login');
    if(!document.querySelector('.entry relay-signal canvas'))throw Error('Missing entry graphic');
    for(const mode of ['dark','light','system']){
      document.querySelector('[data-mode="'+mode+'"]').click();
      if(document.documentElement.scrollWidth>innerWidth||form.querySelector('button').getBoundingClientRect().bottom>innerHeight)
        throw Error('Sign in does not fit '+mode);
    }
    await send({ok:true,width:innerWidth});
  }catch(e){await send({error:String(e),line:e.stack});}
});
</script>"""


@unittest.skipUnless(CHROME,'Google Chrome unavailable')
class Browser(unittest.TestCase):
    def test_login_on_phone(self):
        self.check_layout(ACCESS,'390,844')

    def test_desktop(self):
        self.check_layout(CHECK,'1360,950')

    def test_phone(self):
        self.check_layout(PHONE,'390,844')

    def check_layout(self, script, size):
        with tempfile.TemporaryDirectory() as root:
            path=Path(root)/'test.sqlite3'
            initialize(path)
            app=signed_in_app(path,solo=False)
            if script==ACCESS:
                app=create_app(path)
            done=threading.Event()
            results=[]

            def site(env,start):
                if env['PATH_INFO']=='/test-result':
                    results.append(json.loads(env['wsgi.input'].read(int(env['CONTENT_LENGTH']))))
                    done.set()
                    start('200 OK',[('Content-Length','0')])
                    return [b'']
                if env['PATH_INFO']=='/' and not env.get('QUERY_STRING'):
                    page=b''.join(app(env,lambda *_: None)).replace(b'</body>',script.encode()+b'</body>')
                    start('200 OK',[('Content-Type','text/html; charset=UTF-8'),('Content-Length',str(len(page)))])
                    return [page]
                return app(env,start)

            with make_server('127.0.0.1',0,site,server_class=PhoneServer) as server:
                threading.Thread(target=server.serve_forever,daemon=True).start()
                proc=subprocess.Popen([CHROME,'--headless','--disable-gpu','--disable-background-networking',
                    '--no-first-run','--window-size='+size,'--user-data-dir='+str(Path(root)/'profile'),
                    'http://127.0.0.1:'+str(server.server_port)+'/'])
                try:
                    self.assertTrue(done.wait(40),'Browser did not finish')
                    self.assertTrue(results[0].get('ok'),str(results[0]))
                    print('Chrome check',size,results[0])
                finally:
                    proc.terminate()
                    proc.wait(timeout=15)
                    server.shutdown()
