/* The phone: a game controller that changes shape. The server tells it which one to be. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var main = $('main'), body = document.body, v = null, cur = '', act = null, joining = false, taken = [], pickCh = null, note = '', held = false;
  var lastNow = 0, lastAt = 0;
  var store = { get: function (k) { try { return localStorage.getItem('savta.' + k) || ''; } catch (e) { return ''; } }, set: function (k, x) { try { localStorage.setItem('savta.' + k, x); } catch (e) {} } };
  var el = function (h) { main.innerHTML = h; main.scrollTop = 0; };
  var on = function (n, e, f) { if (typeof n === 'string') n = main.querySelector(n); if (n) n.addEventListener(e, f); };
  var vib = function (p) { if (navigator.vibrate) try { navigator.vibrate(p); } catch (e) {} };

  // Real visible height: phone browsers hide part of 100vh behind their toolbars.
  function size() { var h = window.visualViewport ? window.visualViewport.height : window.innerHeight; document.documentElement.style.setProperty('--h', h + 'px'); if (act && act.fit) act.fit(); }
  window.addEventListener('resize', size); if (window.visualViewport) window.visualViewport.addEventListener('resize', size); size();
  ['gesturestart', 'contextmenu'].forEach(function (e) { document.addEventListener(e, function (x) { x.preventDefault(); }); });

  // ---------- connection ----------
  var ws = null, wait = 0, closed = false, beat = 0, heard = 0, misses = 0, hash = function () { return (/^#(\d{5})$/.exec(location.hash) || [])[1] || ''; }, table = hash();
  var AGAIN = ['מתחברים מחדש', 'רק רגע. המקום שלכם בשולחן שמור'];
  function send(o) { if (ws && ws.open) ws.send(JSON.stringify(o)); }
  function connect() {
    clearTimeout(wait); closed = false;
    if (!Net.ok) return cover('הדפדפן הזה ישן מדי', 'פתחו את הקישור ב־Chrome או ב־Safari מעודכן');
    if (!table) return askCode('');
    if (!cur) cover('מחפשים את השולחן', 'סבתא כבר פותחת את הדלת');
    heard = performance.now();
    var s = ws = window.__ws = Net.join(table);
    s.onopen = function () { heard = performance.now(); send({ t: 'hello', token: store.get('token') }); };
    s.onmessage = function (m) { if (s === ws) got(JSON.parse(m)); };
    s.onclose = function (why) {
      if (s !== ws || closed) return;
      if (why === 'noroom') return noTable();
      if (why === 'offline') cover('אין אינטרנט', 'בדקו את החיבור של הטלפון. מנסים שוב'); else cover(AGAIN[0], AGAIN[1]);
      wait = setTimeout(connect, why === 'gone' ? 100 : 700);
    };
  }
  function redial() { var o = ws; cover(AGAIN[0], AGAIN[1]); ws = null; if (o) o.close(); connect(); }
  // Say we are here, and notice a line that died without a word (leaving the Wi-Fi, a tunnel, an elevator).
  setInterval(function () {
    if (closed || !ws || !ws.open) return;
    if (performance.now() - heard > 11000) redial(); else send({ t: 'hb' });
  }, 4000);
  window.addEventListener('pagehide', function () { if (ws) ws.close(); });
  window.addEventListener('pageshow', function (e) { if (e.persisted && !closed) connect(); });
  window.addEventListener('hashchange', function () { if (hash() && hash() !== table) { table = hash(); var o = ws; ws = null; if (o) o.close(); cur = ''; misses = 0; connect(); } });
  // No table yet: type the code that is on the TV.
  function askCode(msg) {
    closed = true; v = null; act = null; cur = 'code'; joining = false; cover(); theme(''); body.classList.remove('in', 'vip', 'menu');
    el('<form class="join codeform"><h1>בלגן אצל סבתא</h1><label for="code">מה הקוד שעל הטלוויזיה?</label><input class="field code" id="code" inputmode="numeric" pattern="[0-9]*" maxlength="5" autocomplete="off" enterkeyhint="go" placeholder="12345" dir="ltr"><p class="err" role="alert"></p><button class="btn" type="submit">מצטרפים</button><p class="sub">אפשר גם לסרוק את הברקוד שעל הטלוויזיה עם מצלמת הטלפון.</p></form><div class="astv"><p>זה המסך הגדול?</p><a class="btn" href="tv' + location.search + '">פותחים שולחן חדש</a></div>');
    var f = $('code'); main.querySelector('.err').textContent = msg; f.value = msg ? table : ''; table = ''; address('');
    var sendCode = function () { var c = f.value.replace(/\D/g, ''); if (c.length !== 5) { main.querySelector('.err').textContent = 'בקוד יש 5 ספרות'; return f.focus(); } f.blur(); table = c; misses = 9; address(c); cover('מחפשים את השולחן', 'סבתא כבר פותחת את הדלת'); connect(); };
    on('form', 'submit', function (e) { e.preventDefault(); sendCode(); });
    f.addEventListener('input', function () { f.value = f.value.replace(/\D/g, ''); main.querySelector('.err').textContent = ''; if (f.value.length === 5) sendCode(); });
  }
  function address(c) { try { history.replaceState(null, '', location.pathname + location.search + (c ? '#' + c : '')); } catch (e) {} }
  function noTable() {
    closed = true;
    // The TV may need a moment to come back after a break in the line.
    if (++misses < 9 && cur && cur !== 'code') { closed = false; cover('מתחברים מחדש', 'מחכים שהטלוויזיה תחזור'); wait = setTimeout(connect, 600); return; }
    misses = 0; askCode('אין שולחן עם הקוד הזה. בדקו את המספר בטלוויזיה');
  }
  // Coming back from a locked screen: check that the line is still alive.
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { if (act && act.release) act.release(); return; }
    awake(); if (closed) return;
    if (!ws) return connect();
    if (!ws.open) return;
    send({ t: 'hb' }); clearTimeout(beat); beat = setTimeout(redial, 2500);
  });
  function got(m) {
    heard = performance.now();
    if (m.t === 'sleep') { closed = true; return askCode('המסיבה נגמרה. יש קוד חדש?'); }
    misses = 0;
    if (m.now != null) { lastNow = m.now; lastAt = performance.now(); }
    if (m.t === 'hb') clearTimeout(beat);
    else if (m.t === 'v') { v = m.v; joining = false; render(); }
    else if (m.t === 'you') { store.set('token', m.token); cover(); }
    else if (m.t === 'new') { v = null; taken = m.taken; cover(); join(); }
    else if (m.t === 'nojoin') { taken = m.taken; note = m.err; join(true); }
    else if (m.t === 'buzz') vib(m.pat);
    else if (m.t === 'suggest') { var f = $('txt'); if (f) { f.value = m.s; f.focus(); } }
    else if (m.t === 'strokes' && act === V.draw) act.load(m.list);
    else if (m.t === 'bye') { closed = true; v = null; if (m.why === 'out') { store.set('token', ''); cover('יצאתם מהשולחן', 'אפשר לחזור מתי שרוצים', 'חוזרים לשולחן', connect); } else cover('המשחק פתוח בחלון אחר', 'אפשר לשחק רק מחלון אחד', 'לשחק מכאן', connect); }
  }
  function cover(t, s, b, f) {
    var c = $('cover'); c.className = t ? 'on' : ''; held = !!t; if (!t) return;
    c.innerHTML = '<h2>' + t + '</h2><p class="sub">' + (s || '') + '</p>' + (b ? '<button class="btn">' + b + '</button>' : '');
    if (b) c.querySelector('button').onclick = function () { cover(); f(); };
  }

  // Keep the screen on while playing. Needs a touch first; plain Wi-Fi pages need the video trick.
  var lock = null, vid = null;
  function awake() {
    if (navigator.wakeLock) { navigator.wakeLock.request('screen').then(function (l) { lock = l; }, function () {}); return; }
    if (!vid) { vid = document.createElement('video'); vid.src = 'awake.mp4'; vid.loop = true; vid.setAttribute('playsinline', ''); vid.style.cssText = 'position:fixed;width:1px;height:1px;opacity:.01;pointer-events:none;bottom:0;left:0'; body.appendChild(vid); }
    var p = vid.play(); if (p && p.catch) p.catch(function () {});
  }
  document.addEventListener('pointerup', function () { if (navigator.wakeLock ? !lock || lock.released : !vid || vid.paused) awake(); });

  // ---------- joining ----------
  function join(keep) {
    var old = $('name'), name = old ? old.value : v ? v.me.name : store.get('name');
    joining = true; cur = 'join'; act = null; theme('');
    if (!keep) { note = ''; pickCh = v ? v.me.ch : store.get('ch'); }
    if (taken.indexOf(pickCh) >= 0 || Art.IDS.indexOf(pickCh) < 0) { var free = Art.IDS.filter(function (c) { return taken.indexOf(c) < 0; }); pickCh = free[Math.floor(Math.random() * free.length)]; }
    if (!v) body.classList.remove('in', 'vip');
    el('<form class="join"><h1>בלגן אצל סבתא</h1><label for="name">איך קוראים לכם?</label><input class="field" id="name" maxlength="10" autocomplete="off" autocapitalize="off" enterkeyhint="done" placeholder="השם שלכם"><p class="lbl">איזה חטיף אתם הערב?</p><div class="chars">' +
      Art.IDS.map(function (c) { return '<button type="button" data-c="' + c + '" aria-pressed="' + (c === pickCh) + '"' + (taken.indexOf(c) >= 0 ? ' disabled' : '') + '>' + Art.char(c) + Art.NAMES[c] + '</button>'; }).join('') + '</div><p class="err" role="alert">' + esc(note) + '</p><button class="btn" type="submit">' + (v ? 'שומרים' : 'מתיישבים לשולחן') + '</button></form>');
    $('name').value = name;
    [].forEach.call(main.querySelectorAll('.chars button'), function (b) { b.onclick = function () { pickCh = b.dataset.c; vib(10); [].forEach.call(main.querySelectorAll('.chars button'), function (x) { x.setAttribute('aria-pressed', x === b); }); }; });
    on('form', 'submit', function (e) { e.preventDefault(); var n = $('name').value.trim(); if (!n) { main.querySelector('.err').textContent = 'איך קוראים לכם? כתבו שם'; return $('name').focus(); } $('name').blur(); store.set('name', n); store.set('ch', pickCh); cur = ''; send({ t: 'join', token: store.get('token'), name: n, ch: pickCh }); });
  }

  // ---------- screens ----------
  var V = {};
  var go = function () { send({ t: 'vip', a: 'go', k: v.key }); };
  var hostBtn = function (t) { return v.me.vip ? '<button class="btn" id="go">' + t + '</button>' : '<p class="sub" style="text-align:center">' + (v.boss ? 'מחכים ל' + esc(v.boss) : '') + '</p>'; };
  V.lobby = {
    key: function () { return v.me.vip ? 'vip' : 'guest' + v.me.ch + v.me.name + v.boss; },
    mount: function () {
      if (!v.me.vip) {
        el('<div class="grow mid in-anim"><div class="pic">' + Art.char(v.me.ch, { mood: 'win' }) + '</div><h2 style="margin:14px 0 8px">אתם בשולחן!</h2><p class="sub">מחכים ל' + esc(v.boss) + '. הטלפון הוא השלט, והמשחק בטלוויזיה</p></div><button class="btn soft" id="chg">להחליף שם או דמות</button>');
      } else {
        el('<p class="ttl" style="margin:0 0 10px">אתם המארחים. מה משחקים הערב?</p><div class="games"></div><div class="step"><div>שחקני מחשב<small>ממלאים את השולחן כשאתם מעט</small></div><button id="less" aria-label="פחות">−</button><i id="bots">0</i><button id="more" aria-label="עוד">+</button></div><button class="btn soft" id="chg">להחליף שם או דמות</button><div class="foot"><button class="btn" id="start"></button></div>');
        $('more').onclick = function () { send({ t: 'vip', a: 'bot' }); }; $('less').onclick = function () { send({ t: 'vip', a: 'nobot' }); };
        $('start').onclick = function () { vib(20); send({ t: 'vip', a: 'start' }); };
      }
      $('chg').onclick = function () { taken = v.taken; join(); };
    },
    update: function () {
      if (!v.me.vip) return;
      var s = JSON.stringify(v.games); if (this.s !== s || !main.querySelector('.games').firstChild) {
        this.s = s;
        main.querySelector('.games').innerHTML = v.games.map(function (g) { var m = META[g.id]; return '<button role="switch" data-g="' + g.id + '" aria-checked="' + g.on + '"><span class="tx' + (g.ok ? '' : ' no') + '"><b>' + m.name + '</b><small>' + (g.ok ? m.short : 'צריך לפחות ' + g.min + ' שחקנים') + '</small></span><span class="sw"></span></button>'; }).join('');
        [].forEach.call(main.querySelectorAll('.games button'), function (b) { b.onclick = function () { send({ t: 'vip', a: 'toggle', g: b.dataset.g }); }; });
      }
      $('bots').textContent = v.bots; $('less').disabled = !v.bots; $('more').disabled = v.bots >= v.maxBots || v.count >= 10;
      var n = v.games.filter(function (g) { return g.on && g.ok; }).length, b = $('start');
      b.disabled = !n; b.textContent = n > 1 ? 'מתחילים! ' + n + ' משחקים' : n ? 'מתחילים! משחק אחד' : v.count < 2 ? 'צריך עוד מישהו בשולחן' : 'בחרו לפחות משחק אחד';
    }
  };
  V.intro = {
    mount: function () {
      var m = META[v.game];
      el('<div class="grow mid in-anim"><h1 style="color:var(--hot);margin-bottom:14px">' + m.name + '</h1><p class="sub" style="font-size:21px">' + m.short + '</p></div>' + hostBtn('הבנו, קדימה!'));
      on('#go', 'click', go);
    }
  };
  V.scores = {
    key: function () { return v.me.vip + v.boss + v.place; },
    mount: function () {
      var f = v.stage === 'final';
      el('<div class="grow mid in-anim"><div class="pic">' + Art.char(v.me.ch, { mood: v.place === 1 ? 'win' : 'ok' }) + '</div><h2 style="margin:14px 0 4px">' + (v.place === 1 ? 'אתם במקום הראשון!' : 'אתם במקום ' + v.place) + '</h2><p class="sub">' + meatballs(v.me.score) + (v.gain && !f ? '. במשחק האחרון: ' + v.gain : '') + '</p></div>' + hostBtn(f ? 'עוד ערב אצל סבתא' : 'למשחק הבא'));
      on('#go', 'click', go);
    }
  };
  V.wait = { mount: function (g) { el('<div class="grow mid in-anim"><div class="pic">' + Art.char(v.me.ch, { mood: g.face || 'ok' }) + '</div><h2 style="margin:14px 0 8px">' + esc(g.title || '') + '</h2><p class="sub">' + esc(g.sub || '') + '</p></div>'); } };
  V.result = { mount: function (g) { el('<div class="grow mid in-anim"><div class="pic">' + Art.char(v.me.ch, { mood: g.pts ? 'win' : 'sad' }) + '</div><h2 style="margin:14px 0 6px">' + esc(g.title) + '</h2>' + (g.sub ? '<p class="sub">' + esc(g.sub) + '</p>' : '') + (g.pts ? '<div class="pts">+' + g.pts + '<span class="meat"><svg viewBox="-26 -26 52 52">' + Art.ball(0, 0, 24, 0) + '</svg></span></div>' : '') + '</div>'); } };

  V.text = {
    mount: function (g) {
      var s = g.prompt ? g.prompt.split('____') : null;
      el('<p class="ttl">' + esc(g.title) + '</p>' + (s ? '<div class="story">' + gapped(g.prompt, '<span class="gap">&nbsp;</span>') + '</div>' : '') + '<form><input class="field" id="txt" maxlength="' + g.max + '" autocomplete="off" autocapitalize="off" enterkeyhint="send" aria-label="התשובה שלכם" placeholder="' + (s ? 'המילה החסרה' : 'שם לציור') + '"><p class="err" role="alert"></p><button class="btn" type="submit">' + g.btn + '</button></form><button class="link" id="help" style="margin-top:6px">' + g.help + '</button>');
      on('form', 'submit', function (e) { e.preventDefault(); var t = $('txt').value.trim(); if (!t) return $('txt').focus(); main.querySelector('.err').textContent = ''; send({ t: 'text', s: t }); });
      $('help').onclick = function () { send({ t: 'help' }); };
    },
    update: function (g) { if (g.err) main.querySelector('.err').textContent = g.err; }
  };
  V.choices = {
    mount: function (g) {
      el('<p class="ttl">' + esc(g.title) + '</p><div class="list">' + g.opts.map(function (o) { return '<button data-i="' + o.i + '"' + (o.mine ? ' disabled' : '') + '>' + esc(o.s) + (o.mine ? ' (שלכם)' : '') + '</button>'; }).join('') + '</div>');
      [].forEach.call(main.querySelectorAll('.list button'), function (b) { b.onclick = function () { vib(15); send({ t: 'choose', i: +b.dataset.i }); }; });
    }
  };
  V.people = {
    mount: function (g) {
      el('<p class="ttl" style="font-size:23px">' + esc(g.title) + '</p><div class="folk">' + g.list.map(function (p) { return '<button data-i="' + p.id + '">' + Art.char(p.ch) + esc(p.name) + (p.me ? ' (אתם)' : '') + '</button>'; }).join('') + '</div>');
      [].forEach.call(main.querySelectorAll('.folk button'), function (b) { b.onclick = function () { vib(15); send({ t: 'person', id: b.dataset.i }); }; });
    }
  };
  V.slider = {
    mount: function (g) {
      var val = null, me = this;
      el('<p class="ttl" style="font-size:22px">' + esc(g.title) + '</p><div class="grow mid" style="align-items:stretch"><div class="num">?</div><p class="unit">' + g.unit + '</p><div class="sl" role="slider" tabindex="0" aria-label="הניחוש" aria-valuemin="' + g.min + '" aria-valuemax="' + g.max + '"><i style="left:50%"></i></div><div class="fine"><button aria-label="פחות">−</button><button aria-label="עוד">+</button></div></div><button class="btn" id="ok" disabled>גוררים את העיגול כדי לנחש</button>');
      var sl = main.querySelector('.sl'), b = main.querySelectorAll('.fine button');
      function set(x) { val = Math.max(g.min, Math.min(g.max, Math.round(x / g.step) * g.step)); main.querySelector('.num').textContent = val; sl.firstChild.style.left = (val - g.min) / (g.max - g.min) * 100 + '%'; sl.setAttribute('aria-valuenow', val); $('ok').disabled = false; $('ok').textContent = 'זה הניחוש שלי'; }
      function at(e) { var r = sl.getBoundingClientRect(); set(g.min + (e.clientX - r.left) / r.width * (g.max - g.min)); }
      var dn = false; sl.addEventListener('pointerdown', function (e) { dn = true; try { sl.setPointerCapture(e.pointerId); } catch (x) {} at(e); }); sl.addEventListener('pointermove', function (e) { if (dn) at(e); });
      ['pointerup', 'pointercancel'].forEach(function (n) { sl.addEventListener(n, function () { dn = false; }); });
      var nudge = function (d) { set((val == null ? (g.min + g.max) / 2 : val) + d * g.step); };
      b[0].onclick = function () { nudge(-1); }; b[1].onclick = function () { nudge(1); };
      sl.addEventListener('keydown', function (e) { if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') nudge(-1); if (e.key === 'ArrowRight' || e.key === 'ArrowUp') nudge(1); });
      $('ok').onclick = function () { if (val != null) { vib(20); send({ t: 'num', v: val }); } }; me.set = set;
    }
  };

  V.hold = {
    mount: function () {
      var me = this, down = false;
      el('<button class="hold" id="hold">' + Art.char(v.me.ch) + '<span></span><small></small></button>');
      var b = $('hold');
      me.set = function (x) { if (x === down) return; down = x; b.classList.toggle('down', x); send({ t: 'hold', on: x }); if (x) vib(12); me.text(); };
      me.text = function () { var o = b.classList.contains('oops'); b.querySelector('span').textContent = o ? 'נתפסתם!' : down ? 'רצים!' : 'לחצו ורוצו'; b.querySelector('small').textContent = o ? 'סבתא ראתה אתכם זזים' : down ? 'עוזבים כשסבתא מסתובבת' : 'עיניים על הטלוויזיה'; };
      me.release = function () { me.set(false); };
      b.addEventListener('pointerdown', function (e) { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (x) {} me.set(true); });
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (n) { b.addEventListener(n, me.release); });
      me.text();
    },
    update: function (g) { var b = $('hold'); if (b.classList.contains('oops') !== !!g.oops) { b.classList.toggle('oops', !!g.oops); if (g.oops) this.set(false); this.text(); } },
    keyDown: function (k) { if (k === ' ' || k === 'Enter') this.set(true); }, keyUp: function (k) { if (k === ' ' || k === 'Enter') this.set(false); }
  };

  V.stick = {
    mount: function (g) {
      var me = this, id = null, bx = 0, by = 0, last = 0, x = 0, y = 0, pend = 0, R = 62;
      el('<div class="pad"><div id="stick"><p class="hint">שימו אצבע וגררו</p><div id="base"></div><div id="knob"></div></div><button id="dash"><i></i><span>דוחפים!</span></button></div>');
      var s = $('stick'), base = $('base'), knob = $('knob');
      function out(now) { clearTimeout(pend); var d = (ws && ws.direct ? 33 : 90) - (performance.now() - last); if (!now && d > 0) { pend = setTimeout(function () { out(true); }, d); return; } last = performance.now(); send({ t: 'stick', x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 }); }
      function put(n, a, b) { n.style.left = a + 'px'; n.style.top = b + 'px'; }
      function move(e) { var r = s.getBoundingClientRect(), dx = e.clientX - r.left - bx, dy = e.clientY - r.top - by, l = Math.hypot(dx, dy); if (l > R) { if (l > R * 1.7) { bx += dx / l * (l - R * 1.7); by += dy / l * (l - R * 1.7); put(base, bx, by); } dx = dx / l * R; dy = dy / l * R; } put(knob, bx + dx, by + dy); x = dx / R; y = dy / R; out(); }
      me.release = function () { id = null; x = y = 0; out(true); base.style.cssText = knob.style.cssText = ''; };
      s.addEventListener('pointerdown', function (e) { if (id !== null) return; e.preventDefault(); id = e.pointerId; try { s.setPointerCapture(id); } catch (z) {} var r = s.getBoundingClientRect(); bx = e.clientX - r.left; by = e.clientY - r.top; put(base, bx, by); var h = s.querySelector('.hint'); if (h) h.style.opacity = 0; move(e); });
      s.addEventListener('pointermove', function (e) { if (e.pointerId === id) move(e); });
      ['pointerup', 'pointercancel'].forEach(function (n) { s.addEventListener(n, function (e) { if (e.pointerId === id) me.release(); }); });
      var ready = 0;
      me.dash = function () { if (performance.now() < ready || v.g.ready) return; ready = performance.now() + g.cool; vib(25); send({ t: 'dash' }); var i = $('dash').firstChild; i.style.transition = 'none'; i.style.transform = 'scaleY(1)'; i.offsetWidth; i.style.transition = 'transform ' + g.cool + 'ms linear'; i.style.transform = ''; };
      $('dash').addEventListener('pointerdown', function (e) { e.preventDefault(); me.dash(); });
      var ks = {}; me.keys = function (k, d) { ks[k] = d; x = (ks.ArrowRight ? 1 : 0) - (ks.ArrowLeft ? 1 : 0); y = (ks.ArrowDown ? 1 : 0) - (ks.ArrowUp ? 1 : 0); var l = Math.hypot(x, y) || 1; x /= l; y /= l; out(); };
    },
    update: function (g) { main.firstChild.classList.toggle('hotnow', !!g.hot); $('dash').querySelector('span').textContent = g.hot ? 'חריף!' : 'דוחפים!'; },
    keyDown: function (k) { if (k === ' ') this.dash(); else if (/^Arrow/.test(k)) this.keys(k, true); }, keyUp: function (k) { if (/^Arrow/.test(k)) this.keys(k, false); }
  };

  V.draw = {
    mount: function (g) {
      var me = this, list = [], s = null, id = null, col = 0, wid = 1; me.sent = false;
      el('<p class="what">מציירים: ' + esc(g.what) + '</p><div class="grow" id="cvBox"><canvas id="cv"></canvas></div><div class="tools" style="align-self:center">' + PAL.map(function (c, i) { return '<button class="c" data-i="' + i + '" aria-label="' + ['שחור', 'אדום', 'כתום', 'צהוב', 'ירוק', 'כחול', 'חום'][i] + '" aria-pressed="' + !i + '"><i style="background:' + c + '"></i></button>'; }).join('') + '</div><div class="row" style="align-self:center"><button class="btn soft sm" id="fat" aria-label="מכחול עבה" aria-pressed="false"><svg width="30" height="30"><circle cx="15" cy="15" r="12" fill="currentColor"/></svg></button><button class="btn soft sm" id="undo" aria-label="ביטול הקו האחרון"><svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M8 5L4 9l4 4M4 9h10a6 6 0 0 1 0 12h-4"/></svg></button><button class="btn" id="done">סיימתי לצייר</button></div>');
      var cv = $('cv'), c = cv.getContext('2d'), dpr = Math.min(2, window.devicePixelRatio || 1);
      me.fit = function () { var b = $('cvBox'); if (!b) return; cv.style.display = 'none'; var z = Math.floor(Math.min(b.clientWidth, b.clientHeight)); cv.style.display = ''; cv.style.width = cv.style.height = z + 'px'; cv.width = cv.height = z * dpr; me.paint(); };
      me.paint = function () { c.clearRect(0, 0, cv.width, cv.height); list.forEach(function (x) { drawStroke(c, x, cv.width); }); if (s) drawStroke(c, s, cv.width); };
      me.load = function (l) { if (!list.length) { list = l; me.paint(); } };
      me.release = end;
      function pt(e) { var r = cv.getBoundingClientRect(), f = function (a) { return Math.max(0, Math.min(1000, Math.round(a * 1000))); }; return [f((e.clientX - r.left) / r.width), f((e.clientY - r.top) / r.height)]; }
      function end() { if (!s) return; list.push(s); send({ t: 'stroke', c: s.c, w: s.w, p: s.p }); s = null; id = null; }
      cv.addEventListener('pointerdown', function (e) { if (id !== null) return; e.preventDefault(); id = e.pointerId; try { cv.setPointerCapture(id); } catch (x) {} s = { c: col, w: wid, p: pt(e) }; me.paint(); });
      cv.addEventListener('pointermove', function (e) {
        if (e.pointerId !== id || !s) return;
        (e.getCoalescedEvents && e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e]).forEach(function (q) { var p = pt(q), n = s.p.length; if (Math.hypot(p[0] - s.p[n - 2], p[1] - s.p[n - 1]) >= 6) s.p.push(p[0], p[1]); });
        if (s.p.length > 600) { var l = s.p.slice(-2), k = id; end(); id = k; s = { c: col, w: wid, p: l }; }
        me.paint();
      });
      ['pointerup', 'pointercancel'].forEach(function (n) { cv.addEventListener(n, function (e) { if (e.pointerId === id) end(); }); });
      [].forEach.call(main.querySelectorAll('.c'), function (b) { b.onclick = function () { col = +b.dataset.i; [].forEach.call(main.querySelectorAll('.c'), function (x) { x.setAttribute('aria-pressed', x === b); }); }; });
      $('fat').onclick = function () { wid = wid === 1 ? 2 : 1; this.setAttribute('aria-pressed', wid === 2); };
      $('undo').onclick = function () { if (list.pop()) { send({ t: 'undo' }); me.paint(); } };
      $('done').onclick = function () { end(); if (list.length) send({ t: 'done' }); else main.querySelector('.what').classList.add('in-anim'); };
      me.fit(); send({ t: 'strokes?' });
    }
  };

  // ---------- which screen ----------
  function theme(id) {
    var m = META[id] || { hot: '#1f5f7a', light: '#d6eef0', check: '#8ccfd3' }, r = document.documentElement.style;
    r.setProperty('--hot', m.hot); r.setProperty('--light', m.light); r.setProperty('--check', m.check);
    document.querySelector('meta[name=theme-color]').setAttribute('content', m.hot);
  }
  function render() {
    body.classList.add('in'); body.classList.toggle('vip', v.me.vip);
    var sig = v.me.ch; if ($('meCh').dataset.s !== sig) { $('meCh').dataset.s = sig; $('meCh').innerHTML = Art.char(v.me.ch, { bare: true }); }
    $('meName').textContent = v.me.name; $('mePts').textContent = v.stage === 'lobby' ? (v.me.vip ? 'מארחים' : '') : meatballs(v.me.score);
    var n = v.stage === 'game' ? v.g.k : v.stage === 'final' ? 'scores' : v.stage, s = V[n], g = v.g || v;
    var k = [v.stage, v.key, n, s.key ? s.key() : '', g.title, g.sub, g.prompt, g.what, g.r, g.pts].join('|');
    if (k !== cur) {
      if (act && act.release) act.release();
      cur = k; act = null; theme(v.stage === 'lobby' || v.stage === 'final' ? '' : v.game);
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      V.lobby.s = ''; s.mount(g); act = s;
    }
    if (s.update) s.update(g);
    if (v.paused) cover('הפסקה', 'המשחק מחכה לכולם', v.me.vip ? 'ממשיכים לשחק' : '', function () { send({ t: 'vip', a: 'pause' }); }); else if (held) cover();
    if (body.classList.contains('menu')) sheet();
    if (!v.me.vip) body.classList.remove('menu');
  }
  setInterval(function () {
    var ls = $('left'), show = v && v.stage === 'game' && v.ends && ['text', 'choices', 'people', 'slider', 'draw'].indexOf(v.g.k) >= 0;
    var n = show ? Math.max(0, Math.ceil((v.ends - (v.paused ? lastNow : lastNow + performance.now() - lastAt)) / 1000)) : '';
    if (ls.textContent !== String(n)) { ls.textContent = n; ls.classList.toggle('hurry', show && n <= 10); if (show && n === 10) vib(40); }
  }, 200);
  document.addEventListener('keydown', function (e) { if (e.repeat || /INPUT/.test(e.target.tagName)) return; if (act && act.keyDown) { e.preventDefault(); act.keyDown(e.key); } });
  document.addEventListener('keyup', function (e) { if (act && act.keyUp) act.keyUp(e.key); });

  // ---------- host menu ----------
  var sheetSig = '';
  function sheet() {
    var sig = v.stage + v.paused + JSON.stringify(v.others); if (sig === sheetSig) return; sheetSig = sig;
    var play = v.stage === 'game' || v.stage === 'intro';
    $('sheet').innerHTML = '<h2 style="margin-bottom:14px">תפריט המארח</h2>' + (play ? '<button class="btn soft" data-a="pause">לעצור להפסקה</button><button class="btn soft" data-a="skip">לדלג על המשחק הזה</button>' : '') + (v.stage !== 'lobby' ? '<button class="btn soft" data-a="end" data-sure="בטוחים? לחצו שוב לסיום">לסיים את הערב</button>' : '') +
      (v.others && v.others.length ? '<p class="lbl">מי בשולחן</p>' + v.others.map(function (p) { return '<div class="kick">' + Art.char(p.ch, { bare: true }) + '<span>' + esc(p.name) + '</span><button data-a="kick" data-id="' + p.id + '" data-sure="בטוחים?">להוציא</button></div>'; }).join('') : '<p class="sub" style="margin-bottom:14px">אין עוד אף אחד בשולחן</p>') + '<button class="btn" data-a="">סגירה</button>';
    [].forEach.call($('sheet').querySelectorAll('button'), function (b) {
      b.onclick = function () {
        if (b.dataset.sure && !b.dataset.ok) { b.dataset.ok = 1; b.textContent = b.dataset.sure; if (b.classList.contains('btn')) b.classList.add('bad'); return; }
        if (b.dataset.a) send({ t: 'vip', a: b.dataset.a, id: b.dataset.id }); if (b.dataset.a !== 'kick') body.classList.remove('menu');
      };
    });
  }
  $('menuBtn').onclick = function () { if (act && act.release) act.release(); sheetSig = ''; sheet(); body.classList.add('menu'); };
  $('sheetBg').onclick = function () { body.classList.remove('menu'); };

  connect();
})();
