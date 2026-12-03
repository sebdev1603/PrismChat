from pathlib import Path
from tempfile import TemporaryDirectory
import subprocess,re
root=Path.cwd()
with TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
 d=Path(tmp);html=(root/'index.html').read_text()
 html=re.sub(r'<(?:link|script)\b[^>]*https://[^>]*>(?:</script>)?','',html)
 for f in ['app.js','pet.js','styles.css']:html=html.replace('"'+f+'"','"'+(root/f).as_uri()+'"')
 html=html.replace('<head>',"""<head><meta http-equiv="Content-Security-Policy" content="connect-src 'none'; style-src file: 'unsafe-inline'; img-src data: file:; font-src file:"><script>window.fetch=async()=>new Response('{}');window.requestAnimationFrame=cb=>setTimeout(()=>cb(performance.now()),16);</script>""")
 (d/'mobile.html').write_text(html,encoding='utf8')
 page=d/'qa.html';page.write_text("""<iframe src="mobile.html" style="width:320px;height:620px"></iframe><script>
setTimeout(async()=>{try{let f=document.querySelector('iframe'),d=f.contentDocument,w=f.contentWindow,id=k=>d.getElementById(k),check=(v,m)=>{if(!v)throw Error(m)};
for(const [x,y] of [[320,620],[390,844],[740,360],[1024,700]]){f.style.width=x+'px';f.style.height=y+'px';await new Promise(r=>setTimeout(r,200));
let box=id('send-btn').getBoundingClientRect();check(box.right<=x+1&&box.bottom<=y+1&&box.width,'send '+x);check(d.documentElement.scrollWidth<=x,'width '+x);
if(x>768){check(!id('mobile-actions-btn').offsetWidth,'desktop');continue}
id('sidebar-open-btn').click();check(!id('sidebar').inert,'history');id('sidebar-close-btn').click();
id('mobile-actions-btn').click();check(id('settings-btn').offsetWidth,'menu');id('settings-btn').click();check(!id('settings-modal').classList.contains('hidden'),'settings');d.querySelector('[data-close-modal="settings-modal"]').click();
id('welcome-studio').click();check(!id('pet-modal').classList.contains('hidden'),'pet studio');let panel=id('pet-modal').querySelector('.modal-body');check(panel.scrollWidth<=panel.clientWidth+1,'studio overflow '+x);d.querySelector('[data-close-modal="pet-modal"]').click();
id('prompt-input').value='hello';id('prompt-input').dispatchEvent(new w.Event('input'));check(!id('send-btn').disabled,'compose');check(id('prompt-input').dispatchEvent(new w.KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true})),'newline');}
document.title='PASS mobile and desktop';}catch(e){document.title='FAIL '+e.message}},400);
</script>""")
 proc=subprocess.run([r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe','--headless=new','--disable-gpu','--no-sandbox','--no-first-run','--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND','--allow-file-access-from-files','--user-data-dir='+str(d/'profile'),'--virtual-time-budget=5000','--dump-dom',page.as_uri()],capture_output=True,timeout=30)
 title=re.findall('<title>(.*?)</title>',proc.stdout.decode('utf8','replace'));print(title,flush=True);assert title and 'PASS' in title[0]
