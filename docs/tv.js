/* The TV: shows what the server says is happening. It never decides anything.
   Older JavaScript on purpose, for smart TV browsers. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var stage = $('stage'), scene = $('scene'), root = document.documentElement;
  var v = null, cur = '', SC = {}, act = null, timers = [], said = '';
  var lastNow = 0, lastAt = 0, snap = null, started = false;
  var TICK = '<i class="tick"><svg viewBox="0 0 28 28"><path d="M4 15l7 7L24 7" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg></i>';
  var one = function (a) { return a[Math.floor(Math.random() * a.length)]; };
  var P = function (id) { for (var i = 0; i < v.players.length; i++) if (v.players[i].id === id) return v.players[i]; return { id: id, name: '', ch: 'orange', score: 0 }; };
  var T = function () { return v && v.paused ? lastNow : lastNow + (performance.now() - lastAt); };
  var later = function (ms, fn) { timers.push(setTimeout(fn, ms)); };
  var q = function (s) { return scene.querySelector(s); };
  var all = function (s) { return [].slice.call(scene.querySelectorAll(s)); };

  function fit() {
    var w = window.innerWidth || 1920, h = window.innerHeight || 1080, k = Math.min(w / 1920, h / 1080);
    stage.style.transform = 'translate(' + (w - 1920 * k) / 2 + 'px,' + (h - 1080 * k) / 2 + 'px) scale(' + k + ')';
  }
  window.addEventListener('resize', fit); fit();

  // ---------- connection ----------
  // The game itself runs right here (room.js). Phones reach it through net.js.
  var table = null, line = null, lostT = 0;
  var mem = { get: function (k) { try { return sessionStorage.getItem('savta.' + k) || ''; } catch (e) { return ''; } }, set: function (k, x) { try { x ? sessionStorage.setItem('savta.' + k, x) : sessionStorage.removeItem('savta.' + k); } catch (e) {} } };
  function got(m) {
    if (m.now != null) { lastNow = m.now; lastAt = performance.now(); }
    if (m.t === 'v') { v = window.__v = m.v; render(); }
    else if (m.t === 's') snap = m;
    else if (m.t === 'fx') fx(m);
  }
  function connect() {       // a fresh TV gets a new code, a reloaded one returns to its own
    if (!Net.ok) { lost('הדפדפן הזה ישן מדי', 'פתחו את המשחק במחשב או בטלוויזיה חדשה יותר'); return; }
    stage.classList.add('opening'); $('startBtn').textContent = 'רגע, עורכים שולחן';
    line = window.__net = Net.host(mem.get('table'), {
      ready: function (code) {
        stage.classList.remove('opening', 'lost'); $('startBtn').textContent = 'פותחים שולחן'; mem.set('table', code);
        table = window.__table = new Table({ code: code, saved: mem.get('party'), onSave: function (s) { mem.set('party', s); }, onClose: sleep });
        table.addTv({ send: function (s) { var m = JSON.parse(s); setTimeout(function () { if (table) got(m); }, 0); }, close: function () {} });
      },
      conn: function (c) {
        if (!table || !table.add(c)) return c.close();
        var t = table; c.onmessage = function (s) { t.message(c, s); }; c.onclose = function () { t.gone(c); };
      },
      net: function (n) {     // phones that are already connected directly play on even without the relays
        clearTimeout(lostT);
        if (n) return stage.classList.remove('lost');
        lostT = setTimeout(function () { if (!v || v.screen === 'lobby') lost('אין אינטרנט', 'סבתא מנסה שוב. בדקו את החיבור של הטלוויזיה'); }, 6000);
      }
    });
    lostT = setTimeout(function () { if (!table) lost('אין אינטרנט', 'סבתא מנסה שוב. בדקו את החיבור של הטלוויזיה'); }, 12000);
  }
  function lost(a, b) { $('lost').innerHTML = '<b>' + a + '</b><span>' + b + '</span>'; stage.classList.add('lost'); }
  function sleep() {         // nobody has been here for an hour: back to the opening screen
    table = null; line.close(); line = null; mem.set('table', ''); mem.set('party', ''); v = null; act = null; cur = ''; snap = null; timers.forEach(clearTimeout); timers = [];
    Sound.hush(); Sound.music(''); scene.innerHTML = ''; $('bar').classList.remove('on'); started = false; stage.className = 'start'; $('startBtn').focus();
  }
  window.addEventListener('pagehide', function () { if (line) line.close(); });
  // Keep the TV awake, and make sure a party is not closed by a stray tap.
  var lock = null;
  function awake() { if (navigator.wakeLock && !document.hidden) navigator.wakeLock.request('screen').then(function (l) { lock = l; }, function () {}); }
  document.addEventListener('visibilitychange', function () { if (started && (!lock || lock.released)) awake(); });

  // ---------- shared bits ----------
  function theme(id) {
    var m = META[id] || { hot: '#c4372b', light: '#d3eef0', check: '#8ccfd3' };
    root.style.setProperty('--hot', m.hot); root.style.setProperty('--light', m.light); root.style.setProperty('--check', m.check);
  }
  function person(p, mood, cls) { return '<div class="who ' + (cls || '') + (p.on === false ? ' off' : '') + '" data-id="' + p.id + '">' + Art.char(p.ch, { mood: mood }) + TICK + '<span>' + esc(p.name) + '</span></div>'; }
  function crew(ids) { return '<div id="crew" class="' + (ids.length > 7 ? 'n8' : '') + '">' + ids.map(function (i) { return person(P(i)); }).join('') + '</div>'; }
  // A full table in a narrow place: everyone shrinks together, and a long name gets smaller letters, never cut ones.
  function letters(name, w, max) { return Math.floor(Math.min(max, w / (Math.max(1, name.length) * 0.58))); }
  function tight(ids, w) {
    var c = Math.floor(Math.min(148, w / ids.length)), k = Math.min(1, (c - 4) / 112);
    return ids.map(function (i) { var p = P(i); return person(p).replace('class="who', 'style="width:' + (c - 4) + 'px;margin:0 2px" class="who').replace('<svg ', '<svg style="width:' + Math.round(107 * k) + 'px;height:' + Math.round(128 * k) + 'px" ').replace('<span>', '<span style="font-size:' + letters(p.name, c - 4, 26) + 'px">'); }).join('');
  }
  function ticks(done) { all('#crew .who').forEach(function (e) { e.classList.toggle('done', done.indexOf(e.dataset.id) >= 0); }); }
  function setCrew(g) {          // keep the row honest when somebody leaves or comes back
    all('#crew .who').forEach(function (e) { var p = P(e.dataset.id); e.classList.toggle('off', p.on === false || !p.name); });
    ticks(g.ph === 'reveal' ? [] : g.done);
  }
  function talk(text, aloud) {
    var g = q('.savta'); if (g) { g.classList.add('talk'); later(Math.min(5000, 500 + text.length * 60), function () { g.classList.remove('talk'); }); }
    if (aloud !== false) Sound.speak(text);
  }
  function story(s, fill) { return gapped(s, '<span class="gap' + (fill ? ' full' : '') + '">' + (fill ? esc(fill) : '&nbsp;') + '</span>'); }
  function steps(word) { $('barStep').textContent = v.g && v.g.of ? word + ' ' + v.g.n + ' מתוך ' + v.g.of : ''; }

  // ---------- lobby ----------
  SC.lobby = {
    music: 'lobby',
    mount: function () {
      return '<div class="lobby"><div class="wall"></div><div class="gran">' + Art.savta('front', 'happy') + '</div>' +
        '<h1>בלגן<small>אצל סבתא</small></h1><p class="how">סורקים את הברקוד עם מצלמת הטלפון, או נכנסים לכתובת ומקלידים את הקוד. אפשר מכל מקום!</p>' +
        '<div class="qr card"><div id="qr"></div><p><bdi id="url"></bdi></p><b id="code"></b></div>' +
        '<div class="table"><div class="cloth"></div><div class="empty"><b>הכיסאות עוד ריקים. מי ראשון?</b></div><div class="seats"></div></div></div>';
    },
    update: function () {
      var home = location.href.replace(/[?#].*$/, '').replace(/[^\/]*$/, ''), u = home + location.search.replace(/^\?(nofs|auto)?&?/, '?').replace(/^\?$/, '') + '#' + v.code;
      if (this.u !== u || !$('qr').firstChild) {
        this.u = u; var c = qrcode(0, 'L'); c.addData(u); c.make();
        var n = c.getModuleCount(), d = '';
        for (var r = 0; r < n; r++) for (var k = 0; k < n; k++) if (c.isDark(r, k)) d += 'M' + k + ' ' + r + 'h1v1h-1z';
        $('qr').innerHTML = '<svg viewBox="0 0 ' + n + ' ' + n + '" shape-rendering="crispEdges"><path d="' + d + '" fill="#2b1b3d"/></svg>';
        $('url').textContent = home.replace(/^https?:\/\//, '').replace(/\/$/, ''); $('code').textContent = v.code;
        $('url').style.fontSize = Math.min(36, Math.floor(920 / $('url').textContent.length)) + 'px';
      }
      var seats = q('.seats'), ids = v.players.map(function (p) { return p.id; });
      seats.classList.toggle('n8', ids.length > 8); q('.empty').style.display = ids.length ? 'none' : '';
      all('.seats .who').forEach(function (e) { if (ids.indexOf(e.dataset.id) < 0) seats.removeChild(e); });
      v.players.forEach(function (p) {
        var e = q('.seats .who[data-id="' + p.id + '"]'), sig = p.ch + p.name;
        if (!e) { seats.insertAdjacentHTML('beforeend', person(p, 'ok', 'in')); e = seats.lastChild; e.dataset.sig = sig; }
        else if (e.dataset.sig !== sig) { e.outerHTML = person(p, 'ok'); e = q('.seats .who[data-id="' + p.id + '"]'); e.dataset.sig = sig; }
        e.classList.toggle('off', !p.on);
      });
    }
  };

  // ---------- rules of the next game ----------
  var DEMO = {
    hold: '<div style="position:absolute;left:24px;right:24px;bottom:60px;height:210px;border-radius:105px;background:var(--hot);animation:hop 1.4s infinite"></div><div style="position:absolute;top:50px;left:0;right:0;height:150px">@@</div>',
    stick: '<div style="position:absolute;left:54px;top:70px;width:130px;height:130px;border-radius:50%;background:var(--check)"></div><div style="position:absolute;left:90px;top:80px;width:74px;height:74px;border-radius:50%;background:var(--ink);animation:hop 1.1s infinite"></div><div style="position:absolute;left:44px;bottom:44px;width:150px;height:150px;border-radius:50%;background:var(--hot)"></div>',
    text: '<div style="position:absolute;left:20px;right:20px;top:60px;height:120px;border-radius:18px;background:#fff;font-size:34px;padding:34px 16px">הממ</div><div style="position:absolute;left:20px;right:20px;top:210px;height:76px;border-radius:38px;background:var(--hot)"></div>',
    slider: '<div class="big" style="position:absolute;left:0;right:0;top:90px;text-align:center;font-size:150px;color:var(--hot)">72</div><div style="position:absolute;left:30px;right:30px;top:310px;height:18px;border-radius:9px;background:var(--ink)"></div><div style="position:absolute;left:120px;top:284px;width:70px;height:70px;border-radius:50%;background:var(--hot)"></div>',
    people: '<div style="position:absolute;top:30px;left:14px;right:14px;display:grid;grid-template-columns:1fr 1fr;grid-gap:12px">@@</div>',
    draw: '<div style="position:absolute;left:16px;right:16px;top:60px;height:230px;background:#fff;border-radius:14px"><svg viewBox="0 0 200 220"><path d="M40 150q0-70 60-70t60 70zM70 80l-14-40M130 80l14-40M80 118v4M118 118v4M84 136q16 12 32 0" fill="none" stroke="#2b1b3d" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/></svg></div><div style="position:absolute;left:22px;bottom:66px;width:54px;height:54px;border-radius:50%;background:#e5414d"></div><div style="position:absolute;left:92px;bottom:66px;width:54px;height:54px;border-radius:50%;background:#3f9a4b"></div><div style="position:absolute;left:162px;bottom:66px;width:54px;height:54px;border-radius:50%;background:#2f7fc4"></div>'
  };
  SC.intro = {
    music: 'lobby',
    mount: function () {
      var m = META[v.game], some = v.players.slice(0, 4).map(function (p) { return '<div style="background:#fff;border-radius:16px;height:140px;padding:10px">' + Art.char(p.ch) + '</div>'; }).join('');
      return '<div class="cloth"></div><div class="intro"><h2 style="font-size:' + Math.min(330, Math.floor(2500 / m.name.length)) + 'px">' + m.name + '</h2><ol>' + m.how.map(function (h, i) { return '<li style="animation-delay:' + (0.5 + i * 0.35) + 's"><i>' + (i + 1) + '</i>' + h + '</li>'; }).join('') + '</ol>' +
        '<div class="gran">' + Art.savta('front', 'ok') + '</div><div class="bubble" style="--tail:20%;animation-delay:.7s">' + m.say + '</div><div class="phone"><div>' + DEMO[m.ctl].replace('@@', m.ctl === 'people' ? some : Art.char(v.players[0].ch)) + '</div></div></div>';
    },
    ready: function () { $('barStep').textContent = 'משחק ' + v.n + ' מתוך ' + v.of; Sound.fx('whoosh'); later(600, function () { talk(META[v.game].say); }); },
    bar: 'מתחילים עוד רגע'
  };

  // ---------- invent and vote: tales and fridge ----------
  function optSize(n, wide) { var c = wide ? (n > 8 ? 3 : 2) : (n > 5 ? 2 : 1), rows = Math.ceil(n / c), W = wide ? 1640 : 1010, H = wide ? 500 : 640; return 'width:' + (Math.floor(W / c) - 24) + 'px;height:' + Math.min(wide ? 130 : 118, Math.floor(H / rows) - 34) + 'px;margin:17px 11px;font-size:' + (rows > 4 || c === 3 ? 38 : 46) + 'px'; }
  function options(g, wide, style) {
    var sz = optSize(g.opts.length, wide);
    return '<div class="opts" style="' + style + '">' + g.opts.map(function (o) { return '<div class="opt" style="' + sz + '">' + esc(o) + '</div>'; }).join('') + '</div>';
  }
  function upOptions(g, me) {
    if (g.ph !== 'reveal' || me.step === g.step) return;
    me.step = g.step; scene.firstChild.classList.add('revealing');
    var els = all('.opt');
    g.steps.forEach(function (s, i) {
      var e = els[s.i]; e.classList.add(s.truth ? 'truth' : 'lie'); e.classList.toggle('now', i === g.step); e.classList.toggle('past', i < g.step);
      if (i !== g.step || e.querySelector('.vs')) return;
      var mood = s.truth ? 'win' : 'oops';
      e.insertAdjacentHTML('beforeend', '<div class="vs">' + s.who.map(function (id, k) { return Art.char(P(id).ch, { mood: mood }).replace('<svg ', '<svg style="animation-delay:' + k * 0.12 + 's" '); }).join('') + '</div><em style="animation-delay:.9s">' +
        (s.truth ? (s.who.length ? 'האמת!' : 'האמת! ואף אחד לא מצא') : s.house ? 'השקר של סבתא' : 'השקר של ' + esc(s.by.map(function (id) { return P(id).name; }).join(' ו'))) + '</em>');
    });
    if (g.truth) burst(960, 500, 46);
  }
  SC.tales_write = {
    music: 'think', word: 'סיפור',
    mount: function (g) { return '<div><div class="cloth"></div><div class="paper story" style="left:470px;right:110px;top:250px;min-height:340px;display:flex;align-items:center;justify-content:center"><div>' + story(g.q) + '</div></div><div class="gran" style="position:absolute;left:30px;top:270px;width:400px;height:600px">' + Art.savta('front', 'ok') + '</div><p class="note" style="left:470px;right:110px;top:650px">' + (g.n === g.of ? 'סיפור אחרון, קציצות כפולות! ' : '') + 'מה המילה החסרה? תמציאו משהו שנשמע אמיתי</p>' + crew(g.crew) + '</div>'; },
    ready: function (g) { talk(g.q.replace('____', ' ... מממ ... ')); },
    update: setCrew
  };
  SC.tales_opts = {
    music: 'think', word: 'סיפור',
    mount: function (g) { this.step = -1; return '<div><div class="cloth"></div><div class="paper story" id="st" style="left:140px;right:140px;top:164px;padding:22px 50px;font-size:44px;line-height:1.35">' + story(g.q) + '</div>' + options(g, true, 'left:140px;right:140px;top:340px;height:500px') + crew(g.crew) + '</div>'; },
    update: function (g) { setCrew(g); upOptions(g, this); if (g.ph === 'reveal') $('crew').style.opacity = 0; if (g.truth && !q('.gap.full')) { $('st').innerHTML = story(g.q, g.truth); later(700, function () { Sound.speak(g.q.replace('____', g.truth)); }); } }
  };

  function paint(cv, strokes, anim) {
    var g = cv.getContext('2d'), size = cv.width, total = strokes.reduce(function (n, s) { return n + s.p.length / 2; }, 0);
    if (!anim) return strokes.forEach(function (s) { drawStroke(g, s, size); });
    var t0 = performance.now(), dur = Math.min(6000, 900 + total * 9), i = 0, done = 0;
    (function go() {
      if (!document.body.contains(cv)) return;
      var upto = total * Math.min(1, (performance.now() - t0) / dur);
      while (i < strokes.length && done + strokes[i].p.length / 2 <= upto) { drawStroke(g, strokes[i], size); done += strokes[i].p.length / 2; i++; }
      if (i < strokes.length) { drawStroke(g, strokes[i], size, Math.max(1, Math.floor(upto - done))); requestAnimationFrame(go); }
    })();
  }
  SC.fridge_draw = {
    music: 'lobby',
    mount: function (g) { return '<div><div class="cloth"></div><div class="fridgebox" style="right:130px;top:190px;width:640px;height:1000px"></div><div class="pic" style="right:260px;top:290px;width:320px;height:320px;font:700 90px/290px Karantina;text-align:center;color:var(--hot)">?</div><div class="pic m1" style="right:430px;top:660px;width:230px;height:230px;transform:rotate(5deg)"></div><div class="ask" style="left:80px;right:830px;top:270px">מציירים עכשיו בטלפון</div><p class="note" style="left:80px;right:830px;top:570px">רק אתם יודעים מה ביקשו מכם לצייר. לא לספר!</p><div id="crew" class="n8" style="left:60px;right:800px;white-space:normal">' + g.crew.map(function (i) { return person(P(i)); }).join('') + '</div></div>'; },
    update: setCrew
  };
  function fridgePic(big) { return '<div class="fridgebox" style="right:70px;top:180px;width:' + (big ? 800 : 700) + 'px;height:1000px"></div><div class="pic" style="right:' + (big ? 150 : 130) + 'px;top:' + (big ? 232 : 240) + 'px;width:' + (big ? 600 : 540) + 'px;height:' + (big ? 600 : 540) + 'px"><canvas id="pic" width="800" height="800"></canvas></div>'; }
  SC.fridge_write = {
    music: 'think', word: 'ציור',
    mount: function (g) { var a = P(g.pic.id); return '<div><div class="cloth"></div>' + fridgePic(true) + '<div class="ask" style="left:80px;right:960px;top:230px;font-size:130px">מה זה אמור להיות?</div><p class="note" style="left:80px;right:960px;top:510px">תמציאו לציור שם שיעבוד על כולם</p><div style="position:absolute;left:380px;top:610px;width:260px">' + person(a, 'win') + '</div><div id="crew" class="n8" style="right:930px">' + tight(g.crew, 920) + '</div></div>'; },
    ready: function (g) { paint($('pic'), g.pic.strokes, true); },
    update: setCrew
  };
  SC.fridge_opts = {
    music: 'think', word: 'ציור',
    mount: function (g) { this.step = -1; return '<div><div class="cloth"></div>' + fridgePic(false) + options(g, false, 'left:50px;width:1060px;top:215px;height:650px') + '<div id="crew" class="n8" style="right:820px">' + tight(g.crew, 1030) + '</div></div>'; },
    ready: function (g) { paint($('pic'), g.pic.strokes); },
    update: function (g) { setCrew(g); upOptions(g, this); if (g.ph === 'reveal') $('crew').style.opacity = 0; }
  };
  SC.fridge_gallery = {
    music: 'lobby',
    mount: function (g) {
      var n = g.pics.length, w = n > 8 ? 270 : n > 6 ? 320 : n > 3 ? 330 : 440;
      return '<div><div class="cloth"></div><div class="gal" style="position:absolute;left:40px;right:40px;top:160px;bottom:10px;text-align:center;display:flex;flex-wrap:wrap;align-content:center;justify-content:center">' + g.pics.map(function (p, i) { return '<div class="pic m' + i % 3 + '" style="width:' + w + 'px;height:' + (w + 70) + 'px;transform:rotate(' + [-2, 1.5, -1, 2][i % 4] + 'deg);animation-delay:' + i * 0.12 + 's"><canvas width="500" height="500" style="height:' + (w - 28) + 'px"></canvas><p>' + esc(p.what) + '</p></div>'; }).join('') + '</div></div>';
    },
    ready: function (g) { $('barStep').textContent = 'התערוכה המשפחתית'; all('.gal canvas').forEach(function (c, i) { paint(c, g.pics[i].strokes); }); talk('איזה יופי! הכול נשאר על המקרר.'); }
  };

  // ---------- who ----------
  SC.who = {
    music: 'think', word: 'שאלה',
    mount: function (g) { this.shown = false; return '<div class="' + (g.crew.length < 7 ? 'roomy' : '') + '"><div class="cloth"></div><div class="ask">' + esc(g.q) + '</div>' + crew(g.crew) + '</div>'; },
    ready: function (g) { talk(g.q); },
    update: function (g) {
      if (g.ph === 'vote') return setCrew(g);
      if (this.shown) return; this.shown = true;
      var few = g.crew.length < 7, n = 0, w = Math.min(few ? 300 : 230, Math.floor(1820 / g.crew.length)), most = 1;
      g.crew.forEach(function (id) { most = Math.max(most, g.votes.filter(function (x) { return x[1] === id; }).length); });
      var vh = Math.min(few ? 112 : 92, Math.floor(400 / most) + 8);
      $('crew').outerHTML = '<div class="cols">' + g.crew.map(function (id) {
        var p = P(id), by = g.votes.filter(function (x) { return x[1] === id; });
        return '<div class="col' + (g.top.indexOf(id) >= 0 ? ' top' : '') + '" style="width:' + w + 'px"><div class="votes">' + by.map(function (x) { return Art.char(P(x[0]).ch).replace('<svg ', '<svg style="height:' + vh + 'px;width:' + vh * 0.84 + 'px;animation-delay:' + (0.35 + n++ * 0.16) + 's" '); }).join('') + '</div><div class="me">' + Art.char(p.ch, { mood: g.top.indexOf(id) >= 0 ? 'oops' : 'ok' }) + '</div><span>' + esc(p.name) + '</span></div>';
      }).join('') + '</div>';
      later(700 + n * 160, function () {
        all('.col.top .votes').forEach(function (e) { e.insertAdjacentHTML('beforeend', '<div class="crown"><svg viewBox="0 0 90 60"><path d="M8 54L4 14l20 16L45 4l21 26 20-16-4 40z" fill="#ffc72e"/><circle cx="45" cy="42" r="6" fill="#b3243f"/></svg></div>'); });
        if (g.top.length) Sound.fx('ding');
        if (!g.agree) q('.ask').insertAdjacentHTML('afterend', '<p class="note" style="top:350px">כל אחד בחר מישהו אחר. אין רוב!</p>');
      });
    }
  };

  // ---------- eye: five kitchen scenes ----------
  function seeded(s) { return function () { s = (s * 16807) % 2147483647; return s / 2147483647; }; }
  var JUG = [function () { return 92; }, function (t) { return 60 + 62 * Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.86); }, function (t) { return 118 - 62 * Math.pow(Math.max(0, t), 0.8); }];
  var KIT = {
    pot: function (g) {
      var r = seeded(g.d.seed), pts = [], o = '', i, k;
      for (i = 0; i < g.ans; i++) {                 // spread them out: best of several tries
        var best = null, bd = -1;
        for (k = 0; k < 14; k++) { var a = r() * 6.283, d = Math.sqrt(r()) * 232, c = [Math.cos(a) * d, Math.sin(a) * d], m = 1e9; for (var j = 0; j < pts.length; j++) m = Math.min(m, Math.hypot(pts[j][0] - c[0], pts[j][1] - c[1])); if (m > bd) { bd = m; best = c; } }
        pts.push(best);
      }
      pts.sort(function (a, b) { return a[1] - b[1]; }).forEach(function (p, n) { o += Art.ball(p[0], p[1], 19.5, n); });
      return '<svg viewBox="-800 -280 1600 560"><rect x="-372" y="-34" width="744" height="68" rx="30" fill="#57606f"/><circle r="278" fill="#7f8a9b"/><circle r="262" fill="#57606f"/><circle r="254" fill="#c94a2c"/>' + o + '<g id="lid" style="transition:transform .55s cubic-bezier(.5,0,.3,1.2);transform:translateY(-900px)"><circle r="280" fill="#9aa5b5"/><circle r="240" fill="#b4bdca"/><circle r="46" fill="#3b4250"/><path d="M-170-120a208 208 0 0 1 120-84" stroke="#dfe5ec" stroke-width="18" stroke-linecap="round" fill="none"/></g></svg>';
    },
    cuke: function (g) {
      var k = 25, L = g.ans * k, x = 780 - L, b = '';
      for (var i = 0; i < g.ans / 2.2; i++) b += '<circle cx="' + (x + 24 + (L - 48) * ((i * 0.618) % 1)).toFixed(0) + '" cy="' + (150 + [-38, 20, -8, 42][i % 4]) + '" r="7" fill="#41741f"/>';
      var ticks = ''; for (i = 0; i <= g.ans; i++) ticks += '<path d="M' + (780 - i * k) + ' 246v' + (i % 5 ? 14 : 26) + '" stroke="#2b1b3d" stroke-width="3"/>';
      return '<svg viewBox="-800 0 1600 560"><rect x="' + x + '" y="84" width="' + L + '" height="132" rx="' + Math.min(66, L / 2) + '" fill="#5c9430"/><path d="M' + (x + 46) + ' 112H' + Math.max(x + 47, 780 - 60) + '" stroke="#8cc257" stroke-width="14" stroke-linecap="round"/>' + b +
        '<g id="ruler" style="opacity:0;transition:opacity .4s"><rect x="' + x + '" y="240" width="' + L + '" height="46" fill="#ffc72e"/>' + ticks + '</g>' +
        '<g transform="translate(280 400)"><path d="M0 0h330" stroke="#8792a5" stroke-width="22" stroke-linecap="round"/><path d="M330-30h40c26 0 26 60 0 60h-40zM368-28h132M368-9h132M368 10h132M368 28h132" stroke="#8792a5" stroke-width="10" fill="#8792a5" stroke-linecap="butt"/><path d="M-2 62h504M-2 46v32M502 46v32" stroke="#2b1b3d" stroke-width="5"/></g><text x="530" y="520" text-anchor="middle" font-size="40" font-weight="500" fill="#2b1b3d">מזלג באורך 20 ס״מ</text></svg>';
    },
    jug: function (g) {
      var f = JUG[g.d.shape], N = 200, top = 40, H = 470, vol = [], sum = 0, i;
      for (i = 0; i <= N; i++) { var w = f(i / N); sum += w * w; vol.push(sum); }        // t = 0 at the bottom
      var need = sum * g.ans / 100, lv = 0; while (lv < N && vol[lv] < need) lv++;
      var side = function (s, to) { var o = ''; for (var j = 0; j <= to; j += 4) o += (j ? 'L' : 'M') + (s * f(j / N)).toFixed(1) + ' ' + (top + H - j / N * H).toFixed(1); return o; };
      var shape = side(1, N) + 'L' + side(-1, N).slice(1).split('L').reverse().join('L') + 'z';
      var y = top + H - lv / N * H;
      return '<svg viewBox="-800 0 1600 560"><clipPath id="jc"><path d="' + shape + '"/></clipPath><path d="M' + (f(.82)) + ' 130c150-20 160 260 ' + (f(.35) - f(.82)) + ' 230" stroke="#b9dfe6" stroke-width="28" fill="none"/><path d="' + shape + '" fill="#eefafc"/><g clip-path="url(#jc)"><rect x="-200" y="' + y + '" width="400" height="600" fill="#f7d33c"/><rect x="-200" y="' + y + '" width="400" height="14" fill="#fbe88a"/><circle cx="-30" cy="' + (y + 60) + '" r="26" fill="#fbe88a"/><circle cx="40" cy="' + (y + 140) + '" r="22" fill="#fbe88a"/></g><path d="' + shape + '" fill="none" stroke="#86c3cf" stroke-width="12" stroke-linejoin="round"/>' +
        '<g id="lid" style="transition:transform .5s cubic-bezier(.5,0,.3,1.1);transform:translateY(-900px)"><path d="M-240 10h480v520c-40-22-80-22-120 0s-80 22-120 0-80-22-120 0-80 22-120 0z" fill="#fff"/><path d="M-240 70h480M-240 110h480M-240 400h480M-240 440h480" stroke="#d8476b" stroke-width="16"/></g></svg>';
    },
    oven: function () {
      return '<svg viewBox="-800 0 1600 560"><rect x="-330" y="0" width="660" height="560" rx="30" fill="#eceff4"/><rect x="-330" y="0" width="660" height="96" rx="30" fill="#c5ccd8"/>' + [-250, -170, 170, 250].map(function (x) { return '<circle cx="' + x + '" cy="48" r="26" fill="#57606f"/><path d="M' + x + ' 48v-20" stroke="#fff" stroke-width="6" stroke-linecap="round"/>'; }).join('') +
        '<rect x="-280" y="126" width="560" height="390" rx="18" fill="#4a3040"/><path d="M-260 420h520" stroke="#8792a5" stroke-width="10"/><g id="cake"><path d="M-150 420v-46h300v46z" fill="#8792a5"/><path id="dough" d="M-140 376c20-16 260-16 280 0z" fill="#f6dfa6"/></g>' +
        '<g id="odoor" style="transform-box:fill-box;transform-origin:50% 100%;transition:transform .35s"><rect x="-290" y="118" width="580" height="406" rx="20" fill="#d9dee7"/><rect x="-220" y="206" width="440" height="250" rx="16" fill="#2b1b3d"/><path d="M-190 420l130-190M-130 430l100-146" stroke="#4a3b60" stroke-width="16" stroke-linecap="round"/><path d="M-190 160h380" stroke="#57606f" stroke-width="20" stroke-linecap="round"/></g></svg><div class="bubble" id="chat" style="left:60px;top:60px;width:370px;display:none;font-size:36px"></div><div id="ogran" style="position:absolute;left:40px;top:210px;width:330px;height:495px">' + Art.savta('front', 'ok') + '</div>';
    },
    shop: function () { return '<div id="bill" style="position:absolute;left:400px;top:0;width:800px;height:540px;background:#fff;border-radius:20px;display:flex;flex-direction:column;align-items:center;justify-content:center"></div>'; }
  };
  var CHAT = ['ספרתם גרעינים?', 'שתו משהו', 'תראו איזה ילדים יפים', 'מישהו רעב?', 'רגע, איפה המגבת?', 'אל תספרו בקול!', 'פעם לא היו טיימרים'];
  SC.eye = {
    music: 'think', word: 'ניחוש',
    mount: function (g) { this.rev = false; this.shut = null; this.item = -1; return '<div><div class="cloth"></div><div class="kitchen"><div class="q">' + g.ask + '</div><div class="sc">' + KIT[g.kind](g) + '</div></div>' + crew(g.crew) + '</div>'; },
    ready: function (g) { if (g.kind !== 'oven') talk(g.ask); },
    update: function (g) {
      setCrew(g); $('crew').style.opacity = g.ph === 'guess' ? 1 : 0;
      if (g.ph === 'reveal' && !this.rev) { this.rev = true; this.reveal(g); }
    },
    frame: function (g) {
      var lid = $('lid'), t = v.total - (v.ends - T());
      if (lid) lid.style.transform = g.ph === 'guess' ? 'none' : 'translateY(-900px)';
      if (g.kind === 'oven') {
        $('ogran').style.display = g.ph === 'show' ? '' : 'none';
        var shut = g.ph === 'show' && t > g.d.close && t < g.d.close + g.ans * 1000;
        if (shut !== this.shut) {
          $('odoor').style.transform = shut ? 'none' : 'scaleY(.06)'; $('dough').setAttribute('d', t > g.d.close + 300 || g.ph !== 'show' ? 'M-146 376c-30-120 60-150 146-150s176 30 146 150z' : 'M-140 376c20-16 260-16 280 0z');
          $('dough').setAttribute('fill', t > g.d.close + 300 || g.ph !== 'show' ? '#d98f3d' : '#f6dfa6');
          if (this.shut !== null || shut) Sound.fx(shut ? 'door' : 'ding');
          this.shut = shut; this.said = 0;
        }
        var n = Math.floor((t - g.d.close) / 2300);
        if (shut && n > 0 && n !== this.said) { this.said = n; var c = $('chat'); c.style.display = 'none'; c.offsetWidth; c.style.display = ''; c.textContent = CHAT[(n * 3 + g.n) % CHAT.length]; }
        if (!shut) $('chat').style.display = 'none';
      }
      if (g.kind === 'shop') {
        var i = g.ph === 'show' ? Math.floor((t - g.d.first) / g.d.every) : 99;
        if (i >= g.d.items.length) i = g.ph === 'reveal' ? 101 : 100;
        if (i !== this.item) {
          this.item = i; var it = g.d.items[i];
          if (it) Sound.fx('pop');
          $('bill').innerHTML = it ? '<div style="font-size:70px;animation:pop .25s">' + it[0] + '</div><div class="big" style="font-size:270px;color:var(--hot);animation:pop .25s">' + it[1] + ' ₪</div>'
            : i === 101 ? '<div style="font-size:42px;line-height:1.5;width:560px">' + g.d.items.map(function (x) { return '<div style="display:flex;justify-content:space-between"><span>' + x[0] + '</span><b>' + x[1] + ' ₪</b></div>'; }).join('') + '</div>'
            : '<div class="big" style="font-size:150px;color:var(--hot)">' + (i < 0 ? 'מוכנים?' : 'ובסך הכול?') + '</div>';
        }
      }
    },
    reveal: function (g) {
      q('.kitchen').classList.add('rev'); if ($('ruler')) $('ruler').style.opacity = 1;
      var lo = g.min, pos = function (x) { return (x - lo) / (g.max - lo) * 100; }, rows = [], h = '';
      for (var i = 0; i <= 4; i++) h += '<i style="left:' + i * 25 + '%">' + Math.round(lo + (g.max - lo) * i / 4) + '</i>';
      var W = 1620, list = g.rank.slice().sort(function (a, b) { return a.v - b.v; }), at = list.map(function (r) { return pos(r.v) / 100 * W; }), gap = Math.min(132, W / list.length), n, t;
      var xs = at.slice();                          // one row: push neighbours apart, keep a string to the true spot
      for (t = 0; t < 200; t++) for (n = 1; n < xs.length; n++) { var over = gap - (xs[n] - xs[n - 1]); if (over > 0) { xs[n] += over / 2; xs[n - 1] -= over / 2; } }
      var lowX = Math.min(0, xs[0]), highX = Math.max(W, xs[xs.length - 1]);
      xs = xs.map(function (x) { return x - (xs[0] < 0 ? lowX : 0) - (xs[xs.length - 1] > W ? highX - W : 0); });
      h += '<svg class="strings" viewBox="0 0 1620 74">' + list.map(function (r, n) { return '<path d="M' + xs[n].toFixed(1) + ' 0L' + at[n].toFixed(1) + ' 74"/>'; }).join('') + '</svg>';
      list.forEach(function (r, n) {
        h += '<div class="p" style="left:' + xs[n] + 'px;animation-delay:' + (0.2 + n * 0.08) + 's" data-g="' + r.g + '">' + Art.char(P(r.id).ch, { mood: r.place === 0 ? 'win' : 'ok' }) + '<b>' + r.v + '</b></div>';
      });
      q('.kitchen').insertAdjacentHTML('afterend', '<div class="line">' + h + '</div>');
      later(1500, function () { var L = q('.line'); L.insertAdjacentHTML('beforeend', '<div class="a" style="left:' + pos(g.ans) + '%"><b>' + g.ans + ' ' + g.unit + '</b></div>'); all('.line i').forEach(function (e) { e.style.opacity = 0; }); Sound.fx('bump', { p: 1 }); });
      later(2400, function () { all('.line .p').forEach(function (e) { if (+e.dataset.g) e.insertAdjacentHTML('beforeend', '<u>+' + e.dataset.g + '</u>'); }); Sound.fx('home'); });
    }
  };

  // ---------- fish ----------
  var WORDS = ['אחת', 'שתיים', 'שלוש', 'דג מלוח!'];
  SC.fish = {
    music: 'run',
    mount: function (g) {
      var n = g.lanes.length, H = this.H = Math.min(150, 850 / n), top = this.top = 180 + (860 - H * n) / 2, sz = this.sz = Math.max(116, Math.min(172, H * 1.3)), me = this; this.a = []; this.mode = ''; this.word = -2; this.end = false; snap = null;
      return '<div class="yard"><div>' + g.lanes.map(function (l, i) { return '<div class="lane" style="top:' + (top + i * H) + 'px;height:' + (H - 8) + 'px"><span>' + esc(P(l.id).name) + '</span></div>'; }).join('') + '</div><div class="finish"></div><div class="gran">' + Art.savta('back') + '</div><div class="count">מוכנים?</div>' +
        g.lanes.map(function (l, i) { return '<div class="act" style="z-index:' + (i + 2) + '"><div class="in" style="left:' + -me.sz * 0.42 + 'px;top:' + -me.sz + 'px;width:' + sz * 0.84 + 'px;height:' + sz + 'px">' + Art.char(P(l.id).ch) + '</div></div>'; }).join('') + '</div>';
    },
    ready: function (g) { var me = this; me.a = all('.act').map(function (e, i) { return { e: e, in: e.firstChild, x: 0, v: 0, st: 0, id: g.lanes[i].id, mood: 'ok' }; }); },
    px: function (x) { return 1650 - x / 100 * 1190; },
    mood: function (a, m) { if (a.mood !== m) { a.mood = m; a.in.innerHTML = Art.char(P(a.id).ch, { mood: m }); } },
    frame: function (g, dt) {
      var me = this, s = snap;
      me.a.forEach(function (a, i) {
        if (s && s.r && s.r[i] && g.ph === 'play') { a.x += (s.r[i][0] - a.x) * (1 - Math.exp(-dt * 18)); a.v = s.r[i][1]; a.st = s.r[i][2]; } else { a.v = 0; a.st = a.st === 1 ? 0 : a.st; }
        var sent = a.st === 1, y = me.top + me.H * (i + 1) - 14;
        a.e.style.transform = 'translate(' + me.px(a.x) + 'px,' + y + 'px)' + (sent ? ' rotate(24deg)' : a.v > 0.6 ? ' rotate(-7deg)' : '');
        a.e.classList.toggle('run', a.v > 0.6 || sent);
        if (a.v > 5 && Math.random() < dt * 9) bit(me.px(a.x) + 40, y - 6, 'rgba(255,255,255,.8)', 14, 60, -40, 0.4);
        me.mood(a, sent ? 'oops' : a.st === 2 ? 'win' : 'ok');
      });
      if (!s || g.ph !== 'play') return;
      if (s.m !== me.mode || s.w !== me.word) {
        var watch = s.m === 'watch' || s.m === 'turn', was = me.mode === 'watch' || me.mode === 'turn';
        if (watch !== was || !me.mode) { var gr = q('.gran'); gr.innerHTML = watch ? Art.savta('stop', 'angry') : Art.savta('back'); gr.classList.remove('flip'); gr.offsetWidth; gr.classList.add('flip'); }
        q('.yard').classList.toggle('watch', watch);
        var c = q('.count'); c.classList.toggle('stop', watch); c.textContent = s.m === 'ready' ? 'מוכנים?' : s.w < 0 || s.m === 'back' ? 'לרוץ!' : WORDS[s.w];
        me.mode = s.m; me.word = s.w;
      }
    },
    update: function (g) {
      if (g.ph !== 'end' || this.end) return; this.end = true;
      var me = this; q('.yard').classList.remove('watch'); q('.gran').innerHTML = Art.savta('front', 'happy'); var c = q('.count'); c.classList.remove('stop'); c.textContent = 'הגעתם!'; later(300, function () { talk('כל הכבוד! עכשיו בואו לאכול.'); });
      g.lanes.forEach(function (l, i) { me.mood(me.a[i], l.place === 1 ? 'win' : l.place > 3 ? 'sad' : 'ok'); me.a[i].e.insertAdjacentHTML('beforeend', '<div class="badge" style="' + (me.a[i].x < 30 ? 'right:' : 'left:') + me.sz * 0.5 + 'px;top:' + -me.sz * 0.72 + 'px;animation-delay:' + l.place * 0.15 + 's">' + l.place + '. ' + meatballs(l.pts) + '</div>'); });
      burst(420, 500, 50);
    }
  };

  // ---------- tray ----------
  var KX = 6, KY = 3.6;
  function traySvg() {
    var pet = '', i; for (i = 0; i < 16; i++) pet += '<path transform="rotate(' + i * 22.5 + ')" d="M0-70c34-70 34-150 0-210-34 60-34 140 0 210z"/>';
    for (i = 0; i < 48; i++) pet += '<circle cx="' + (Math.cos(i / 48 * 6.283) * 430).toFixed(1) + '" cy="' + (Math.sin(i / 48 * 6.283) * 430).toFixed(1) + '" r="12"/>';
    return '<svg viewBox="-640 -400 1280 840"><g transform="scale(1 .6)"><ellipse cx="0" cy="66" rx="612" ry="612" fill="#2b1b3d" opacity=".25"/><circle cy="38" r="606" fill="#8f4a1e"/><circle r="606" fill="#e0a45c"/><circle r="582" fill="#c67a36"/><circle r="560" fill="#d8924a"/><g fill="none" stroke="#b3682a" stroke-width="9">' + pet + '<circle r="480"/><circle r="380"/><circle r="66"/></g><path d="M-470-250a532 532 0 0 1 300-254" stroke="#f3c88d" stroke-width="22" stroke-linecap="round" fill="none"/></g></svg>';
  }
  SC.tray = {
    music: 'party', word: 'סיבוב',
    mount: function (g) {
      this.n = -1; this.won = false; this.r = 100; snap = null;
      return '<div><div class="cloth"></div><div class="traybox" id="tray">' + traySvg() + '</div><div id="chili" style="position:absolute;left:0;top:0;width:90px;height:100px;display:none"><svg viewBox="0 0 90 100"><path d="M44 26c26 4 30 28 18 46-10 14-30 22-46 22 18-10 22-22 18-40-2-12-2-30 10-28z" fill="#d8232f"/><path d="M30 28c8-10 22-10 30 0-8 6-22 6-30 0z" fill="#3f9a4b"/><path d="M46 24c0-8 4-14 12-16" stroke="#3f9a4b" stroke-width="7" stroke-linecap="round" fill="none"/></svg></div>' +
        g.ids.map(function (id) { return '<div class="act"><div class="shadow"></div><div class="in" style="left:-66px;top:-152px;width:132px;height:158px">' + Art.char(P(id).ch) + '</div><div class="tag">' + esc(P(id).name) + '</div></div>'; }).join('') + '</div>';
    },
    ready: function (g) { this.a = all('.act').map(function (e, i) { return { e: e, in: e.children[1], x: null, y: 0, id: g.ids[i], up: true }; }); },
    frame: function (g, dt) {
      var me = this, s = snap, k = 1 - Math.exp(-dt * 24);
      if (g.ph === 'ready') { var n = Math.ceil((v.ends - T()) / 1000); if (n !== me.n && n > 0) { me.n = n; var o = q('.huge'); if (o) o.remove(); q('.cloth').insertAdjacentHTML('afterend', '<div class="huge">' + n + '</div>'); Sound.fx('tick'); } }
      else if (me.n > 0) { me.n = 0; var h = q('.huge'); if (h) h.remove(); }
      if (!s || !s.b || s.b.length !== me.a.length) return;
      me.r += (s.r - me.r) * k; $('tray').style.transform = 'scale(' + me.r / 100 + ')';
      var c = $('chili'); if (s.c) { c.style.display = ''; c.style.transform = 'translate(' + (960 + s.c[0] * KX - 45) + 'px,' + (640 + s.c[1] * KY - 80 + Math.sin(performance.now() / 200) * 8) + 'px)'; c.style.zIndex = Math.round(200 + s.c[1]); } else c.style.display = 'none';
      me.a.forEach(function (a, i) {
        var b = s.b[i]; if (!a.up) return;
        if (a.x === null) { a.x = b[0]; a.y = b[1]; }
        a.x += (b[0] - a.x) * k; a.y += (b[1] - a.y) * k;
        if (!b[3]) return;
        a.e.style.transform = 'translate(' + (960 + a.x * KX) + 'px,' + (640 + a.y * KY) + 'px)'; a.e.style.zIndex = Math.round(200 + a.y);
        a.in.style.transform = 'scale(' + (b[4] ? 1.4 : 1) + ')' + (b[5] ? ' rotate(' + b[2] * 16 + 'deg)' : ''); a.in.style.transformOrigin = '50% 96%';
        a.e.classList.toggle('run', b[6] > 9); a.e.classList.toggle('hot', !!b[4]);
        if (b[4] && Math.random() < dt * 16) bit(960 + a.x * KX + (Math.random() - 0.5) * 90, 560 + a.y * KY, Math.random() < 0.5 ? '#e5414d' : '#f28a1c', 16, 30, -160, 0.6);
      });
    },
    fall: function (m) {
      var me = this; (me.a || []).forEach(function (a) {
        if (a.id !== m.id) return; a.up = false;
        var l = Math.hypot(m.x, m.y) || 1, x = 960 + m.x * KX, y = 640 + m.y * KY; a.e.style.zIndex = m.y < -20 ? 0 : 300; a.e.children[0].style.display = a.e.children[2].style.display = 'none';
        a.in.innerHTML = Art.char(P(a.id).ch, { mood: 'oops' });
        var t = function (d, dy, r, sc) { return 'translate(' + (x + m.x / l * d) + 'px,' + (y + m.y / l * d * 0.6 + dy) + 'px) rotate(' + r + 'deg) scale(' + sc + ')'; };
        if (a.e.animate) a.e.animate([{ transform: t(0, 0, 0, 1) }, { transform: t(120, -110, 200, 1), offset: 0.35 }, { transform: t(300, 330, 620, 0.5) }], { duration: 900, easing: 'ease-in', fill: 'forwards' }); else a.e.style.display = 'none';
        setTimeout(function () { burst(x + m.x / l * 280, Math.min(1040, y + m.y / l * 170 + 300), 22, Art.COLOR[P(a.id).ch]); }, 850);
      });
    },
    update: function (g) {
      if (g.ph !== 'won' || this.won) return; this.won = true;
      var w = g.winners, one1 = w.length === 1; this.a.forEach(function (a) { if (w.indexOf(a.id) >= 0) a.e.style.display = 'none'; });
      scene.firstChild.insertAdjacentHTML('beforeend', '<div class="banner">' + (w.length < 4 ? '<div style="display:flex;justify-content:center">' + w.map(function (i) { return '<div style="margin:0 -10px">' + Art.char(P(i).ch, { mood: 'win' }) + '</div>'; }).join('') + '</div>' : '') + '<b>' + (one1 ? esc(P(w[0]).name) : 'תיקו על המגש') + '</b><p>' + (one1 ? 'המקום הראשון על המגש!' : 'אף אחד לא נפל בזמן') + '</p></div>');
      burst(960, 420, 60);
    }
  };

  // ---------- scores and the end ----------
  function ranked() { return v.players.slice().sort(function (a, b) { return b.score - a.score; }); }
  var MEATBG = 'url("data:image/svg+xml,' + encodeURIComponent(Art.MEAT.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="52" height="52" ')) + '")';
  SC.scores = {
    music: 'lobby',
    mount: function () {
      var n = v.players.length, H = this.H = Math.min(180, 800 / n), old = v.players.slice().sort(function (a, b) { return b.score - b.gain - (a.score - a.gain); }), max = this.max = Math.max(1, ranked()[0].score);
      return '<div class="cloth"></div><div class="board" style="top:' + (180 + (820 - H * n) * 0.4) + 'px">' + old.map(function (p, i) { return '<div class="row" data-id="' + p.id + '" style="top:' + i * H + 'px;height:' + H + 'px"><div style="width:' + H * 0.86 + 'px;height:' + H + 'px;flex:none">' + Art.char(p.ch) + '</div><div class="nm">' + esc(p.name) + '</div><div class="balls" style="width:' + (p.score - p.gain) / max * 1050 + 'px;background-image:' + MEATBG.replace(/"/g, '&quot;') + '"></div><div class="pt">' + (p.score - p.gain) + '</div>' + (p.gain ? '<div class="up">+' + p.gain + '</div>' : '') + '</div>'; }).join('') + '</div>';
    },
    ready: function () {
      var me = this, list = ranked(); $('barStep').textContent = v.nextGame ? 'הבא בתור: ' + META[v.nextGame].name : '';
      later(900, function () { list.forEach(function (p) { var r = q('.row[data-id="' + p.id + '"]'); if (r) { r.querySelector('.balls').style.width = p.score / me.max * 1050 + 'px'; r.querySelector('.pt').textContent = p.score; } }); for (var i = 0; i < 8; i++) later(i * 130, function () { Sound.fx('pop'); }); });
      later(2300, function () { list.forEach(function (p, i) { var r = q('.row[data-id="' + p.id + '"]'); if (r) r.style.top = i * me.H + 'px'; }); Sound.fx('whoosh'); });
      later(3200, function () { talk(one(['מי שלא אכל, לא ממשיך לשחק.', 'מישהו רוצה עוד קציצה?', 'כולם אצלי מקום ראשון. אבל יש אחד יותר ראשון.'])); });
    }
  };
  SC.final = {
    music: 'party',
    mount: function () {
      var r = ranked(), slot = [[1330, 400, 1], [1630, 310, 2], [1030, 250, 3]], me = this; me.top = r;
      var aw = v.awards.map(function (a, i) { var p = P(a.id); return '<div style="animation-delay:' + (1.6 + i * 0.5) + 's">' + Art.char(p.ch, { mood: 'win' }) + '<div><b>' + a.title + '</b><p>' + esc(p.name) + ': ' + a.why + '</p></div></div>'; }).join('');
      var place = function (p) { return 1 + r.filter(function (o) { return o.score > p.score; }).length; };
      return '<div class="cloth"></div><div class="final"><h2>השולחן של סבתא נגמר!</h2>' + slot.map(function (s, i) { var p = r[i]; if (!p) return ''; var n = place(p); return '<div class="pod p' + n + '" style="left:' + (s[0] - 60) + 'px;width:290px;animation:drop .6s ' + (0.2 + (2 - i) * 0.35) + 's both">' + Art.char(p.ch, { mood: n === 1 ? 'win' : 'ok' }) + '<div class="block" style="height:' + s[1] + 'px;margin-top:8px;overflow:hidden"><span style="font:500 44px/1.2 Rubik;padding-top:14px">' + esc(p.name) + '</span><small style="font:400 32px/1.3 Rubik">' + meatballs(p.score) + '</small><div style="line-height:1;font-size:130px">' + n + '</div></div></div>'; }).join('') + '<div class="aw">' + aw + '</div></div>' +
        (r.length > 3 ? '<div class="rest n8">' + r.slice(3).map(function (p) { return '<div class="who" style="width:' + Math.min(128, 710 / (r.length - 3) - 4) + 'px;margin:0 2px">' + Art.char(p.ch).replace('class="', 'style="height:96px;width:80px" class="') + '<span style="font-size:' + letters(p.name, Math.min(128, 710 / (r.length - 3) - 4), 24) + 'px">' + esc(p.name) + '</span></div>'; }).join('') + '</div>' : '');
    },
    ready: function () { Sound.fx('fanfare'); later(1200, function () { confetti = 260; }); later(2600, function () { talk('איזה ערב! עכשיו כולם עוזרים לפנות את השולחן.'); }); }
  };

  // ---------- which scene ----------
  function name() {
    if (v.screen !== 'game') return v.screen;
    var ph = v.g.ph;
    if (v.game === 'tales' || v.game === 'fridge') return v.game + '_' + (ph === 'vote' || ph === 'reveal' ? 'opts' : ph);
    return v.game;
  }
  function render() {
    stage.classList.toggle('paused', !!v.paused);
    var n = name(), s = SC[n], g = v.g, k = [n, v.key, g ? g.n || g.round || 0 : ''].join('|');
    if (!s) return;
    if (k !== cur) {
      cur = k; act = s; timers.forEach(clearTimeout); timers = []; Sound.hush(); confetti = 0;
      theme(v.screen === 'lobby' || v.screen === 'final' ? '' : v.game);
      $('bar').classList.toggle('on', v.screen !== 'lobby' && v.screen !== 'final');
      $('barCode').innerHTML = v.screen === 'scores' || v.screen === 'intro' ? 'קוד להצטרפות <b>' + v.code + '</b>' : '';
      $('barName').textContent = v.screen === 'scores' ? 'מי אכל הכי הרבה קציצות?' : v.screen === 'intro' ? 'מתחילים עוד רגע' : META[v.game] ? META[v.game].name : '';
      if (s.word) steps(s.word); else $('barStep').textContent = v.game === 'tray' ? '' : v.screen === 'game' && v.game === 'fish' ? 'רצים, אבל רק כשסבתא לא רואה' : '';
      scene.innerHTML = s.mount(g || v);
      if (v.game === 'tray' && g) $('barStep').textContent = 'סיבוב ' + g.round + ' מתוך ' + g.rounds;
      if (s.ready) s.ready(g || v);
      if (started) Sound.music(s.music);
    }
    if (s.update) s.update(g || v);
  }

  // ---------- effects from the server ----------
  function fx(m) {
    if (m.n === 'word' && v && v.paused) return;
    if (m.n !== 'eye') Sound.fx(m.n, m);
    if (m.n === 'bump') { var x = 960 + m.x * KX, y = 600 + m.y * KY; for (var i = 0; i < 5 + m.p * 12; i++) bit(x, y, '#fff', 8 + Math.random() * 10, 420 * m.p + 120, -60, 0.35); if (m.p > 0.55) shake = 0.25; }
    if (m.n === 'fall' && act === SC.tray) { SC.tray.fall(m); shake = 0.3; }
    if (m.n === 'caught') shake = 0.2;
  }

  // ---------- crumbs and confetti ----------
  var cv = $('bits').getContext('2d'), bits = [], confetti = 0, shake = 0, dirty = false;
  var CC = ['#e5414d', '#ffc72e', '#3f9a4b', '#2f7fc4', '#f28a1c', '#fff'];
  function bit(x, y, c, r, sp, vy, life) { if (bits.length > 420) return; var a = Math.random() * 6.283, s = Math.random() * sp; bits.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s + vy, c: c, r: r, l: life, t: life, g: 500, a: a }); }
  function burst(x, y, n, c) { for (var i = 0; i < n; i++) bit(x, y, c || one(CC), 8 + Math.random() * 14, 760, -240, 1.1 + Math.random() * 0.7); }
  var lastF = performance.now(), lastSec = -1;
  function loop(t) {
    requestAnimationFrame(loop);
    var dt = Math.min(0.1, (t - lastF) / 1000); lastF = t;
    if (v && act && act.frame && !v.paused) act.frame(v.g, dt);
    if (v) {
      var left = v.ends ? Math.max(0, Math.ceil((v.ends - T()) / 1000)) : 0, ph = v.g ? v.g.ph : '', show = v.ends && v.screen === 'game' && ['write', 'vote', 'guess', 'draw', 'play', 'fight'].indexOf(ph) >= 0;
      if (left !== lastSec) { lastSec = left; if (show && left <= 5 && left > 0 && !v.paused) Sound.fx('tick'); }
      var txt = show ? left : ''; if ($('clock').textContent !== String(txt)) $('clock').textContent = txt;
      $('clock').classList.toggle('hurry', !!show && left <= 5);
    }
    if (confetti > 0) { confetti--; if (confetti % 2) { bits.push({ x: Math.random() * 1920, y: -20, vx: (Math.random() - 0.5) * 120, vy: 180 + Math.random() * 160, c: one(CC), r: 12 + Math.random() * 10, l: 6, t: 6, g: 30, a: Math.random() * 6 }); } }
    if (shake > 0) { shake = Math.max(0, shake - dt); var m = shake * 50; scene.style.transform = 'translate(' + (Math.random() - 0.5) * m + 'px,' + (Math.random() - 0.5) * m + 'px)'; if (!shake) scene.style.transform = ''; }
    if (bits.length || dirty) {
      cv.clearRect(0, 0, 1920, 1080); dirty = bits.length > 0;
      bits = bits.filter(function (b) { return (b.l -= dt) > 0 && b.y < 1120; });
      bits.forEach(function (b) { b.vy += b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.a += dt * 5; cv.globalAlpha = Math.min(1, b.l / b.t * 2); cv.fillStyle = b.c; cv.save(); cv.translate(b.x, b.y); cv.rotate(b.a); cv.fillRect(-b.r / 2, -b.r / 4, b.r, b.r / 2); cv.restore(); });
      cv.globalAlpha = 1;
    }
  }

  // ---------- start ----------
  stage.classList.add('start');
  $('startArt').innerHTML = ['krembo', 'watermelon', 'falafel', 'donut', 'pickle'].map(function (c, i) { return Art.char(c, { mood: i % 2 ? 'win' : 'ok' }); }).join('');
  function begin() {
    if (started) return; started = true;
    stage.classList.remove('start'); Sound.start(); Sound.fx('join'); awake(); if (!line) connect();
    if (act) Sound.music(act.music);
    var f = root.requestFullscreen || root.webkitRequestFullscreen;
    if (f && !/nofs/.test(location.search)) { try { var r = f.call(root); if (r && r.catch) r.catch(function () {}); } catch (e) {} }
  }
  $('startBtn').addEventListener('click', begin);
  document.addEventListener('keydown', function (e) { if (!started && (e.key === 'Enter' || e.keyCode === 13) && document.activeElement !== $('joinLink')) begin(); if (!started && /^Arrow(Up|Down)$/.test(e.key)) $(e.key === 'ArrowDown' ? 'joinLink' : 'startBtn').focus(); if (e.key === 'm' || e.key === 'צ') mute(); });
  $('startBtn').focus();
  var SPK = function (on) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/>' + (on ? '<path d="M17 9q2 3 0 6M20 6.500q4 5.500 0 11"/>' : '<path d="M17 9l5 6M22 9l-5 6"/>') + '</svg>'; };
  function mute() { var on = Sound.toggle(); $('snd').innerHTML = SPK(on); $('snd').classList.toggle('muted', !on); $('snd').setAttribute('aria-label', on ? 'השתקת צלילים' : 'הפעלת צלילים'); }
  $('snd').innerHTML = SPK(true); $('snd').addEventListener('click', mute);
  var mt; document.addEventListener('mousemove', function () { document.body.classList.add('mouse'); clearTimeout(mt); mt = setTimeout(function () { document.body.classList.remove('mouse'); }, 2500); });
  if (/auto/.test(location.search)) { started = true; stage.classList.remove('start'); }   // used by the tests
  if (mem.get('table') || started) connect();
  requestAnimationFrame(loop);
})();
