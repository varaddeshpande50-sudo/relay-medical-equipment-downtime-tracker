"""Real Chrome smoke test when available, with temporary data and a loopback-only test server."""
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import threading
import unittest
from wsgiref.simple_server import make_server

from app import initialize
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
   document.querySelector('[data-tool="collapse"]').click();
   check(document.body.classList.contains('menu-hidden'),'menu slides away');
   document.querySelector('[data-tool="collapse"]').click();
   check(!document.body.classList.contains('menu-hidden'),'menu returns');
   check(document.querySelector('.device-tile .art-button[data-art="pump"][data-detail]'),'clickable device picture');
   check(handoverText().includes('OUT OF SERVICE'),'handover lists unavailable devices');
   check(document.querySelectorAll('.rail nav a').length===7,'short menu');
   check(document.querySelector('.ph-ring b').textContent===String(data.equipment.length-downDevices().length),'phone home counts working devices');
   location.hash='#costs';
   await wait(()=>document.querySelector('.schedule-tabs [aria-current]')?.hash==='#costs');
   check(document.querySelector('.rail a.active').hash==='#insights','Reports stays selected');
   document.querySelector('#language').click();
   check(document.querySelector('nav a[href="#tasks"]').textContent.includes('काम'),'Hindi menu');
   form('fault',5); await new Promise(r=>setTimeout(r,50));
   check(document.querySelector('[data-quick="Occlusion alarm"]').textContent==='ऑक्लूज़न अलार्म','Hindi faults');
   check(document.querySelector('[name=priority]').value==='Normal','saved values stay English');
   document.querySelector('#dialog').close();
   document.querySelector('#language').click();
   check(document.querySelector('nav a[href="#tasks"]').textContent.includes('Tasks'),'English returns');
   form('fault',5);
   check(document.querySelector('.quick-faults').textContent.includes('Already reported'),'duplicate warning');
   document.querySelector('[data-quick="Occlusion alarm"]').click();
   check(document.querySelector('[data-form="fault"] textarea').value==='Occlusion alarm','quick fault fills the note');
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
   for (const [page,selector] of [['insights','.heat'],['compliance','.action-panel'],['maintenance','.service-list'],['calibration','.work-panel'],['supplies','.work-panel']]){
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
    for(const page of ['overview','tasks','compliance','maintenance','supplies','calibration','insights','equipment']){
      location.hash='#'+page;
      await wait(()=>document.body.dataset.view===page);
      if(document.documentElement.scrollWidth>width+1)
        throw Error(page+' exceeds '+width+' px, content '+document.documentElement.scrollWidth);
    }
    await send({ok:true,width});
  }catch(e){await send({error:String(e),line:e.stack});}
});
</script>"""


@unittest.skipUnless(CHROME,'Google Chrome unavailable')
class Browser(unittest.TestCase):
    def test_desktop(self):
        self.check_layout(CHECK,'1360,950')

    def test_phone(self):
        self.check_layout(PHONE,'390,844')

    def check_layout(self, script, size):
        with tempfile.TemporaryDirectory() as root:
            path=Path(root)/'test.sqlite3'
            initialize(path)
            app=signed_in_app(path,solo=False)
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
