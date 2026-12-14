# Plays a real evening in real browsers: one TV page and several phone pages.
# python test/party.py <out folder> [phones=4] [games, comma separated] [bots=0]
# BASE=https://.../savtush  play on the published site.   REAL=1  local pages, real relays.   EXTRA='&nortc'  no direct line, relay only.   LATE=90  a slow relay (ms).
import os, random, subprocess, sys, time
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = sys.argv[1]; n = int(sys.argv[2]) if len(sys.argv) > 2 else 4
games = sys.argv[3].split(',') if len(sys.argv) > 3 and sys.argv[3] else None
bots = int(sys.argv[4]) if len(sys.argv) > 4 else 0
os.makedirs(out, exist_ok=True)
PORT = '4399'; LIVE = os.environ.get('BASE'); URL = LIVE or 'http://localhost:' + PORT + '/savtush'
OPT = '' if LIVE else ('' if os.environ.get('REAL') else '&relay=ws://localhost:' + PORT + '/mqtt') + os.environ.get('EXTRA', '')
NAMES = ['נועה', 'אלכסנדרה', 'יובל', 'סבא שלמה', 'מאיה', 'עומר', 'רוני', 'בנימין', 'גל', 'תמר']
srv = None if LIVE else subprocess.Popen(['node', 'test/serve.js', PORT], cwd=ROOT, stdout=subprocess.DEVNULL)
errs = []; kinds = set(); seen = {}
try:
    with sync_playwright() as p:
        b = p.chromium.launch(channel='msedge', args=['--autoplay-policy=no-user-gesture-required', '--mute-audio'])
        def page(**k):
            c = b.new_context(**k); g = c.new_page()
            g.on('crash', lambda: print('CRASH', time.strftime('%X'), g.url, flush=True)); g.on('pageerror', lambda e: errs.append(str(e))); g.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
            return g
        tv = page(viewport={'width': 1920, 'height': 1080})
        time.sleep(1); tv.goto(URL + '/tv?nofs' + OPT); tv.screenshot(path=out + '/00-start.png'); tv.click('#startBtn'); tv.wait_for_function('window.__v', timeout=20000); time.sleep(.9); tv.screenshot(path=out + '/01-empty.png'); CODE = tv.evaluate('__v.code')
        ph = []
        for i in range(n):
            g = page(viewport={'width': [390, 360, 412, 375][i % 4], 'height': [760, 640, 820, 580][i % 4]}, device_scale_factor=1, has_touch=True, is_mobile=True)
            g.goto(URL + '/?x' + OPT + ('#' + CODE if i % 2 else ''))                       # half scan, half type the code
            if i % 2 == 0:
                g.wait_for_selector('#code'); g.screenshot(path=out + '/ph-code.png') if i == 0 else None; g.type('#code', CODE)
            g.wait_for_selector('#name'); g.fill('#name', NAMES[i])
            if i == 0: g.screenshot(path=out + '/ph-join.png')
            g.click('button[type=submit]'); g.wait_for_selector('#chg'); ph.append(g)
        time.sleep(2.5); print('direct lines:', tv.evaluate('__net.lines()'))
        for _ in range(bots): ph[0].click('#more'); time.sleep(.15)
        if games:
            for t in ph[0].query_selector_all('.games button'):
                pass
            for g in ['fish', 'eye', 'tales', 'tray', 'who', 'fridge']:
                if g not in games: ph[0].click(f'[data-g={g}]'); time.sleep(.12)
        time.sleep(.9); tv.screenshot(path=out + '/02-lobby.png'); ph[0].screenshot(path=out + '/ph-host.png')
        if n > 1: ph[1].screenshot(path=out + '/ph-guest.png')
        ph[0].click('#start')
        held = {}; acted = {}; start = time.time()
        def shot(tag, at):
            if tag not in seen: seen[tag] = time.time() + at
        done = set(); told = 0
        while time.time() - start < 1500:
            if time.time() > told + 20:
                told = time.time(); print('%4d s  %-22s tv memory %s MB, relays+lines %s' % (told - start, tv.evaluate("__v.screen+' '+(__v.game||'')"), tv.evaluate('Math.round(performance.memory.usedJSHeapSize/1e6)'), tv.evaluate('__net.lines()')), flush=True)
            v = tv.evaluate('window.__v'); s = v['screen']; g = v.get('g') or {}
            tag = s if s != 'game' else v['game'] + '-' + g['ph']
            if s == 'game' and v['game'] == 'eye': tag += '-' + g['kind']
            if s == 'intro': tag = 'intro-' + v['game']
            if s == 'game' and v['game'] == 'fish' and g['ph'] == 'play': tag += '-' + ('watch' if tv.evaluate("!!document.querySelector('.yard.watch')") else 'run')
            if g.get('ph') == 'reveal' and 'steps' in g: tag += '-truth' if g['steps'][-1]['truth'] else '-lie'
            shot(tag, {'scores': 3.0, 'final': 4.5, 'intro': 1.8}.get(s, 4.2 if 'eye-reveal' in tag else 2.6 if tag in ('who-reveal', 'tray-fight') else 4 if tag == 'fridge-write' else 1.3))
            if tag not in done and time.time() > seen[tag]:
                done.add(tag); tv.screenshot(path=f'{out}/tv-{len(done):02d}-{tag}.png')
            if s == 'final' and tag in done: ph[0].screenshot(path=out + '/ph-final.png'); break
            for i, f in enumerate(ph):
                k = f.evaluate("""()=>{const q=s=>document.querySelector(s);return q('#hold')?'hold':q('#stick')?'stick':q('#txt')?'text':q('.list')?'choices':q('.folk')?'people':q('.sl')?'slider':q('#cv')?'draw':q('#go')?'go':'wait'}""")
                if k not in kinds and k != 'wait': kinds.add(k); time.sleep(.35); f.screenshot(path=f'{out}/ph-{k}.png')
                try:
                    if k == 'hold':
                        safe = tv.evaluate("(()=>{const c=document.querySelector('.count');return c&&!c.classList.contains('stop')&&/לרוץ|אחת|שתיים/.test(c.textContent)})()")
                        if i == n - 1 and random.random() < .5: safe = True      # this one is brave
                        if safe != held.get(i):
                            held[i] = safe; box = f.query_selector('#hold').bounding_box(); f.mouse.move(box['x'] + 80, box['y'] + 80)
                            f.mouse.down() if safe else f.mouse.up()
                            if safe and 'holding' not in kinds: kinds.add('holding'); f.screenshot(path=out + '/ph-hold-down.png')
                    elif k == 'stick':
                        box = f.query_selector('#stick').bounding_box(); cx, cy = box['x'] + box['width'] / 2, box['y'] + box['height'] / 2
                        f.mouse.up(); f.mouse.move(cx, cy); f.mouse.down(); f.mouse.move(cx + random.randint(-60, 60), cy + random.randint(-60, 60))
                        if random.random() < .5: f.evaluate("document.querySelector('#dash')?.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true}))")
                        if 'sticking' not in kinds: kinds.add('sticking'); f.screenshot(path=out + '/ph-stick-move.png')
                    elif random.random() < .12 or (k == 'go' and tag in done):
                        if k == 'go' and tag not in done: continue
                        if k == 'go':                                    # only on the screen we saw, never on the one that just replaced it
                            if tv.evaluate('__v.key') == v['key'] and s != 'final': f.click('#go')
                        elif k == 'text': f.fill('#txt', random.choice(['גרב של סבא', 'ענן קטן', 'שתי קציצות', 'אופניים כחולים', 'מגבת רטובה', 'כפית זהב']) ); f.click('button[type=submit]')
                        elif k == 'choices': f.click('.list button:not([disabled]) >> nth=%d' % random.randint(0, 2))
                        elif k == 'people': f.click('.folk button >> nth=%d' % random.choice([0, 0, 1, min(2, n - 1)]))
                        elif k == 'slider':
                            box = f.query_selector('.sl').bounding_box(); y = box['y'] + 30; f.mouse.move(box['x'] + box['width'] / 2, y); f.mouse.down()
                            f.mouse.move(box['x'] + box['width'] * min(1, max(0, g['ans'] / g['max'] + random.uniform(-.18, .18))), y, steps=4); f.mouse.up()
                            if 'slid' not in kinds: kinds.add('slid'); f.screenshot(path=out + '/ph-slider-set.png')
                            f.click('#ok')
                        elif k == 'draw':
                            box = f.query_selector('#cv').bounding_box(); import math
                            for j, (r, cx, cy) in enumerate([(.3, .5, .55), (.05, .4, .48), (.05, .6, .48), (.12, .35, .2), (.12, .65, .2)]):
                                f.evaluate(f"document.querySelectorAll('.c')[{(j + i) % 7}].click()")
                                for a in range(0, 25):
                                    x = box['x'] + box['width'] * (cx + r * math.cos(a / 24 * 6.28)); y = box['y'] + box['height'] * (cy + r * math.sin(a / 24 * 6.28))
                                    f.mouse.move(x, y); f.mouse.down() if a == 0 else None
                                f.mouse.up()
                            if 'drawn' not in kinds: kinds.add('drawn'); f.screenshot(path=out + '/ph-draw-done.png')
                            f.click('#done')
                except Exception as e:
                    # The screen may change between looking and tapping (a real thumb misses too). Only a screen that stayed is an error.
                    now = f.evaluate("""()=>{const q=s=>document.querySelector(s);return q('#hold')?'hold':q('#stick')?'stick':q('#txt')?'text':q('.list')?'choices':q('.folk')?'people':q('.sl')?'slider':q('#cv')?'draw':q('#go')?'go':'wait'}""")
                    if now == k and 'Timeout' not in str(e) and 'not attached' not in str(e): errs.append('driver: ' + k + ' ' + str(e)[:200])
            time.sleep(.03)
        else: errs.append('the evening never ended, stuck at ' + tag)
        print('%.0f seconds, %d TV scenes' % (time.time() - start, len(done)), 'phone modes:', sorted(kinds))
        b.close()
finally:
    if srv: srv.kill()
print('errors:', len(errs)); [print('  ', e) for e in dict.fromkeys(errs)]
sys.exit(1 if errs else 0)
