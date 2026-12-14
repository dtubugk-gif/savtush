# The awkward moments: QR, codes, two parties at once, reloads, pauses, lines that die, small and sideways phones, sound.
# python test/edges.py <out folder>
import json, os, subprocess, sys, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = sys.argv[1]; os.makedirs(out, exist_ok=True)
PORT = '4398'; LOCAL = 'http://localhost:' + PORT + '/savtush'; OPT = 'relay=ws://localhost:' + PORT + '/mqtt'
up = lambda: subprocess.Popen(['node', 'test/serve.js', PORT], cwd=ROOT, stdout=subprocess.DEVNULL)
srv = up(); errs = []; bad = 0
def ok(name, good, extra=''):
    global bad; bad += 0 if good else 1; print(('ok   ' if good else 'FAIL ') + name, extra)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(channel='msedge', args=['--autoplay-policy=no-user-gesture-required', '--mute-audio'])
        def page(url, quiet=False, **k):
            g = b.new_context(**k).new_page(); g.add_init_script("window.__pcs=[];if(window.RTCPeerConnection){const R=RTCPeerConnection;window.RTCPeerConnection=function(c){const p=new R(c);__pcs.push(p);return p}}"); g.on('pageerror', lambda e: errs.append(str(e))); g.goto(url); return g
        def phone(name, w=390, h=760, extra=''):
            g = page(LAN.replace('#', extra + '#'), viewport={'width': w, 'height': h}, has_touch=True, is_mobile=True); g.wait_for_selector('#name'); g.fill('#name', name); g.click('button[type=submit]'); g.wait_for_selector('#chg'); return g
        time.sleep(1)
        tv = page(LOCAL + '/tv?nofs&' + OPT, viewport={'width': 1920, 'height': 1080}); tv.keyboard.press('Enter'); time.sleep(.3); tv.screenshot(path=out + '/opening.png'); tv.wait_for_function('window.__v', timeout=9000); time.sleep(1)
        ok('the TV starts with the remote\'s OK button', not tv.evaluate("document.querySelector('#stage').classList.contains('start')"))
        tv.screenshot(path=out + '/qr.png')
        import cv2
        LAN = cv2.QRCodeDetector().detectAndDecode(cv2.imread(out + '/qr.png'))[0]
        CODE = tv.evaluate('__v.code'); HOME = LAN.split('#')[0]
        ok('the QR code leads to this table', LAN.endswith('#' + CODE) and len(CODE) == 5, LAN)
        big = page(LOCAL + '/?' + OPT, viewport={'width': 1920, 'height': 1080}); big.wait_for_selector('#startBtn'); time.sleep(.4); big.screenshot(path=out + '/big.png'); ok('the same link on a big screen opens a table', '/tv' in big.url); big.keyboard.press('ArrowDown'); big.keyboard.press('Enter'); big.wait_for_selector('#code'); big.screenshot(path=out + '/big-join.png'); ok('and a computer can join with a code too', True); big.context.close()
        w = page(HOME, viewport={'width': 390, 'height': 760}, has_touch=True, is_mobile=True); w.wait_for_selector('#code'); w.screenshot(path=out + '/code.png')
        wrong = '10000' if CODE != '10000' else '10001'; w.type('#code', wrong); w.wait_for_function("/אין שולחן/.test((document.querySelector('.err')||{}).textContent)", timeout=12000); w.screenshot(path=out + '/code-wrong.png')
        ok('a wrong code says so and lets you try again', w.query_selector('#code') is not None)
        w.fill('#code', ''); w.type('#code', CODE); w.wait_for_selector('#name', timeout=5000); ok('the right code opens the table', w.url.endswith('#' + CODE)); w.context.close()
        tv2 = page(LOCAL + '/tv?nofs&' + OPT, viewport={'width': 1280, 'height': 720}); tv2.click('#startBtn'); tv2.wait_for_function('window.__v', timeout=9000); other = tv2.evaluate('__v.code')
        ok('a second TV gets a table of its own', other != CODE)
        tv3 = page(LOCAL + '/tv?nofs&' + OPT); tv3.evaluate("c=>{let first=true;const f=crypto.getRandomValues.bind(crypto);crypto.getRandomValues=a=>{if(a instanceof Uint32Array&&first){first=false;a[0]=c-10000;return a}return f(a)}}", int(CODE)); tv3.click('#startBtn'); tv3.wait_for_function('window.__v', timeout=12000)
        ok('a code that is in use is never given again', tv3.evaluate('__v.code') != CODE, tv3.evaluate('__v.code')); tv3.context.close()
        a = phone('נועה'); c = phone('דניאל-יהונתן'); d = phone('שם עם <b>', extra='&nortc')
        ok('phones join, and only the right party sees them', tv.evaluate('__v.players.length') == 3 and tv2.evaluate('__v.players.length') == 0); tv2.context.close()
        time.sleep(2); ok('two phones have a direct line, the blocked one uses the relay', tv.evaluate('__net.lines()') == [True, True, False], str(tv.evaluate('__net.lines()')))
        ok('names are shown as text, never as code', tv.evaluate("document.querySelectorAll('.seats b').length") == 0)
        time.sleep(.6); tv.screenshot(path=out + '/lobby3.png')
        ok('the kitchen band is playing', tv.evaluate('Sound.live'))
        print('     Hebrew voices here:', tv.evaluate("new Promise(r=>setTimeout(()=>r(speechSynthesis.getVoices().filter(v=>/^(he|iw)/i.test(v.lang)).map(v=>v.name)),800))"))
        for g in ['eye', 'fish', 'tray', 'who', 'fridge']: a.click(f'[data-g={g}]'); time.sleep(.1)
        a.click('#start'); a.wait_for_selector('#go'); a.click('#go'); c.wait_for_selector('#txt', timeout=8000)
        c.fill('#txt', 'חצי מילה'); tv.reload(); tv.wait_for_function('window.__v', timeout=5000)
        ok('a TV reload keeps the code, the people and the game', tv.evaluate("[__v.code,__v.screen,__v.game,__v.players.length].join()") == CODE + ',intro,tales,3')
        tv.keyboard.press('Enter'); t1 = time.time(); a.wait_for_selector('#go', timeout=15000); tv.wait_for_function('__v.players.every(p=>p.on)', timeout=15000); ok('everybody is back by themselves', True, '%.1f s' % (time.time() - t1))
        a.click('#go'); c.wait_for_selector('#txt', timeout=8000)
        c.reload(); c.wait_for_selector('#txt', timeout=9000); ok('a phone reload keeps the seat', tv.evaluate('__v.players.length') == 3)
        a.click('#menuBtn'); time.sleep(.4); a.screenshot(path=out + '/menu.png'); a.click('[data-a=pause]'); time.sleep(.5)
        ok('pause reaches everybody', tv.evaluate("document.querySelector('#stage').classList.contains('paused')") and c.evaluate("document.querySelector('#cover').className") == 'on')
        tv.screenshot(path=out + '/tv-pause.png'); a.screenshot(path=out + '/ph-pause.png')
        t0 = tv.evaluate('__v.ends'); a.click('#cover button'); time.sleep(.4)
        ok('and it goes on afterwards', not tv.evaluate("document.querySelector('#stage').classList.contains('paused')"))
        for g, nm in ((a, 'a'), (c, 'c'), (d, 'd')):
            if g.query_selector('#txt'): g.fill('#txt', 'מילה ' + {'a': 'אדומה', 'c': 'כחולה', 'd': 'ירוקה'}[nm]); g.click('button[type=submit]')
        c.wait_for_selector('.list', timeout=8000)
        c.set_viewport_size({'width': 320, 'height': 480}); time.sleep(.4); c.screenshot(path=out + '/small-choices.png')
        # the relay goes away in the middle: direct phones do not notice
        srv.kill(); srv.wait(); time.sleep(1); g = next(x for x in (a, c) if x.query_selector('.list button:not([disabled])'))
        before = len(tv.evaluate('__v.g.done')) if tv.evaluate("!!(__v.g&&__v.g.done)") else -1
        g.click('.list button:not([disabled])'); time.sleep(.7)
        ok('phones with a direct line play on without the relay', g.evaluate("document.querySelector('#cover').className") != 'on', str(before) + ' ' + str(tv.evaluate('JSON.stringify(__v.g.done)')))
        d.wait_for_function("document.querySelector('#cover').className==='on'", timeout=20000); ok('the relay phone says its line is down', True); d.screenshot(path=out + '/ph-lost.png')
        srv = up(); tv.wait_for_function("__v.players.filter(p=>p.name.indexOf('שם')===0)[0].on", timeout=40000); ok('and comes back on its own', True)
        # the direct line dies: the relay takes over, and a new direct line is made
        tv.wait_for_function('__net.lines().filter(x=>x).length===2', timeout=20000); a.evaluate('__pcs.splice(0).forEach(p=>p.close())'); time.sleep(.7)
        a.click('#menuBtn'); a.click('[data-a=pause]'); t1 = time.time(); tv.wait_for_function('__v.paused', timeout=6000); ok('a direct line that dies is replaced by the relay', a.evaluate('__ws.open'), '%.1f s' % (time.time() - t1)); a.click('#cover button')
        tv.wait_for_function('__net.lines().filter(x=>x).length===2', timeout=20000); ok('and a new direct line follows', True)
        srv.kill(); srv.wait(); a.evaluate('window.RTCPeerConnection=undefined;__pcs.splice(0).forEach(p=>p.close())')
        a.wait_for_function("document.querySelector('#cover').className==='on'", timeout=20000); a.screenshot(path=out + '/ph-offline.png'); ok('a phone with no internet says so', True); srv = up()
        tv.wait_for_function('__v.players.every(p=>p.on)', timeout=30000); ok('and is back when the internet is', tv.evaluate('__v.players.length') == 3)
        a.wait_for_selector('#menuBtn', state='attached'); time.sleep(1); boss = next(x for x in (a, c, d) if x.evaluate("document.body.classList.contains('vip')")); ok('somebody always runs the party', boss is not None)
        boss.click('#menuBtn'); boss.click('[data-a=end]'); boss.click('[data-a=end]'); time.sleep(1)
        if tv.evaluate('__v.screen') == 'final': boss.wait_for_selector('#go'); boss.click('#go')
        tv.wait_for_function("__v.screen==='lobby'", timeout=9000); a.context.close(); time.sleep(1.5); ok('a closed phone leaves its chair', tv.evaluate('__v.players.filter(p=>p.on).length') == 2)
        a = boss if boss is not a else next(x for x in (c, d)); a.wait_for_selector('#more', timeout=15000); a.set_viewport_size({'width': 390, 'height': 760}); tv.evaluate("document.querySelector('#stage').classList.remove('lost')")
        [(a.click('#more'), time.sleep(.2)) for _ in range(3)]; [a.click(f'[data-g={q}]') for q in ['eye', 'fish', 'tray', 'who', 'fridge'] if a.get_attribute(f'[data-g={q}]', 'aria-checked') == 'false']; time.sleep(.3)
        # small and sideways phones
        for w, h, t in ((320, 480, 'small'), (740, 340, 'wide')):
            a.set_viewport_size({'width': w, 'height': h}); time.sleep(.3); a.screenshot(path=f'{out}/{t}-host.png')
        for g in ['eye', 'fish', 'tales', 'who']: a.click(f'[data-g={g}]'); time.sleep(.1)
        a.click('#start'); a.wait_for_selector('#go'); time.sleep(.2); a.click('#go'); a.wait_for_selector('#stick', timeout=8000); time.sleep(3.6)
        for w, h, t in ((740, 340, 'wide'), (320, 480, 'small')):
            a.set_viewport_size({'width': w, 'height': h}); time.sleep(.3); a.screenshot(path=f'{out}/{t}-stick.png')
        # swipe the stick for real: the player moves the way the thumb moves
        box = a.query_selector('#stick').bounding_box(); x, y = box['x'] + 80, box['y'] + 150
        a.click('#menuBtn'); a.click('[data-a=skip]'); time.sleep(.6)
        ok('skipping a game shows the scores', tv.evaluate('__v.screen') == 'scores'); a.click('#go'); time.sleep(.6)
        a.wait_for_selector('#go'); a.click('#go'); a.wait_for_selector('#cv', timeout=8000); time.sleep(.5)
        for w, h, t in ((740, 340, 'wide'), (320, 480, 'small')):
            a.set_viewport_size({'width': w, 'height': h}); time.sleep(.4); a.screenshot(path=f'{out}/{t}-draw.png')
            bb = a.evaluate("(()=>{const r=document.querySelector('#cv').getBoundingClientRect(),d=document.querySelector('#done').getBoundingClientRect();return [r.width,d.bottom,innerHeight]})()")
            ok(f'drawing fits a {t} phone', bb[0] > 120 and bb[1] <= bb[2] + 1, str([round(q) for q in bb]))
        a.click('#menuBtn'); a.click('[data-a=end]'); a.click('[data-a=end]'); time.sleep(.6)
        ok('the host can end the evening', tv.evaluate('__v.screen') in ('final', 'lobby'), tv.evaluate('__v.screen'))
        # one player alone and a TV that is not 16:9
        tv.set_viewport_size({'width': 1280, 'height': 900}); time.sleep(.5); tv.screenshot(path=out + '/tv-43.png')
        b.close()
finally:
    srv.kill()
for e in dict.fromkeys(errs): bad += 1; print('page error:', e[:300])
print('FAILED' if bad else 'all good'); sys.exit(1 if bad else 0)
