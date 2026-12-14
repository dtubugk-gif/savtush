# How long from a thumb on a phone to the TV, and is every message delivered. python test/lag.py [BASE or ''] [extra, e.g. &nortc]
import subprocess, sys, time, os
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); live = sys.argv[1] if len(sys.argv) > 1 else ''; extra = sys.argv[2] if len(sys.argv) > 2 else ''
srv = None if live else subprocess.Popen(['node', 'test/serve.js', '4396'], cwd=ROOT, stdout=subprocess.DEVNULL); url = live or 'http://localhost:4396/savtush'
try:
    with sync_playwright() as p:
        b = p.chromium.launch(channel='msedge', args=['--mute-audio']); time.sleep(.8)
        tv = b.new_context().new_page(); tv.goto(url + '/tv?nofs' + extra); tv.click('#startBtn'); tv.wait_for_function('window.__v', timeout=25000); code = tv.evaluate('__v.code')
        ph = b.new_context(has_touch=True, is_mobile=True, viewport={'width': 390, 'height': 760}).new_page(); t = time.time(); ph.goto(url + '/?x' + extra + '#' + code); ph.wait_for_selector('#name', timeout=30000); print('from opening the link to the name screen: %.1f s' % (time.time() - t))
        ph.fill('#name', 'בדיקה'); ph.click('button[type=submit]'); ph.wait_for_selector('#chg'); time.sleep(4); print('direct:', tv.evaluate('__net.lines()'))
        tv.evaluate("window.__in=[];const m=__table.message.bind(__table);__table.message=(c,s)=>{const o=JSON.parse(s);if(o.n)__in.push([o.n,Date.now()-o.at]);m(c,s)};0")
        ph.evaluate("new Promise(r=>{let n=0;const i=setInterval(()=>{__ws.send(JSON.stringify({t:'x',n:++n,at:Date.now()}));if(n===150){clearInterval(i);r()}},100)})"); time.sleep(4)
        g = tv.evaluate('__in'); d = sorted(x[1] for x in g); print('arrived %d of 150, in order: %s, usual %d ms, slow 5%% %d ms, worst %d ms' % (len(g), [x[0] for x in g] == list(range(1, len(g) + 1)), d[len(d) // 2], d[int(len(d) * .95)], d[-1])); b.close()
finally:
    if srv: srv.kill()
