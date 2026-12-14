/* How a phone finds the TV and talks to it, from any network. No server of our own:
   1. Both connect to public message relays (MQTT) and meet on a topic made from the table code.
   2. They agree on a secret key, so the relays only carry sealed packets.
   3. They then try a direct line (WebRTC). If a network blocks it, everything keeps going through the relay.
   On top of both sits one small rule: every message has a number, arrives once and in order, or is sent again. */
(function () {
  'use strict';
  // Test switches work only on a developer's computer.
  var local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname), opt = new URLSearchParams(local ? location.search : '');
  var RELAYS = opt.get('relay') ? opt.get('relay').split(',') : ['wss://broker.hivemq.com:8884/mqtt', 'wss://broker.emqx.io:8084/mqtt'];
  var ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
  var NOTE = 123, SEALED = 1;              // first byte of a packet: "{" is an open note, 1 is a sealed packet
  var enc = new TextEncoder(), dec = new TextDecoder(), now = function () { return performance.now(); };
  var hex = function (b) { return Array.prototype.map.call(new Uint8Array(b), function (x) { return (x + 256).toString(16).slice(1); }).join(''); };
  var unhex = function (s) { var b = new Uint8Array(s.length / 2); for (var i = 0; i < b.length; i++) b[i] = parseInt(s.substr(i * 2, 2), 16); return b; };
  var rnd = function (n) { return hex(crypto.getRandomValues(new Uint8Array(n))); };
  var glue = function (parts) { var n = 0, o; parts.forEach(function (p) { n += p.length; }); o = new Uint8Array(n); n = 0; parts.forEach(function (p) { o.set(p, n); n += p.length; }); return o; };
  var bytes = function () { return new Uint8Array(Array.prototype.slice.call(arguments)); };
  var note = function (o) { return enc.encode(JSON.stringify(o)); };
  var read = function (b) { try { return JSON.parse(dec.decode(b)) || {}; } catch (e) { return {}; } };

  var CURVE = { name: 'ECDH', namedCurve: 'P-256' }, PUB = /^[0-9a-f]{130}$/;
  function newKeys() {
    return crypto.subtle.generateKey(CURVE, false, ['deriveKey']).then(function (k) {
      return crypto.subtle.exportKey('raw', k.publicKey).then(function (r) { return { priv: k.privateKey, pub: hex(r) }; });
    });
  }
  function secret(keys, pub) {
    return crypto.subtle.importKey('raw', unhex(pub), CURVE, false, []).then(function (p) {
      return crypto.subtle.deriveKey({ name: 'ECDH', public: p }, keys.priv, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    });
  }
  function place(code) { return crypto.subtle.digest('SHA-256', enc.encode('savtush table ' + code)).then(function (h) { return 'savtush/1/' + hex(h).slice(0, 24); }); }

  // ---------- one relay: the few parts of MQTT 3.1.1 we need ----------
  function Relay(url, n, topics, on) {
    var me = this, ws = null, buf = bytes(), fails = 0, dead = false, wait = 0, guard = 0, heard = 0;
    me.up = false;
    function str(s) { var b = enc.encode(s); return glue([bytes(b.length >> 8, b.length & 255), b]); }
    function packet(type, parts) {
      var body = glue(parts), x = body.length, head = [type];
      do { var d = x % 128; x = Math.floor(x / 128); head.push(x ? d | 128 : d); } while (x);
      if (ws && ws.readyState === 1) ws.send(glue([new Uint8Array(head), body]));
    }
    function arrived(data) {
      buf = glue([buf, new Uint8Array(data)]); heard = now();
      while (buf.length > 1) {
        var len = 0, mul = 1, i = 1, d;
        do { if (i >= buf.length) return; d = buf[i++]; len += (d & 127) * mul; mul *= 128; } while (d & 128 && i < 5);
        if (buf.length < i + len) return;
        var type = buf[0] >> 4, p = buf.slice(i, i + len); buf = buf.slice(i + len);
        if (type === 2) {                                    // welcome: subscribe
          if (p[1]) return drop(ws);
          var sub = [bytes(0, 1)]; topics.forEach(function (t) { sub.push(str(t), bytes(0)); }); packet(0x82, sub);
        } else if (type === 9) { me.up = true; fails = 0; clearTimeout(guard); on.up(n); }
        else if (type === 3) { var tl = p[0] << 8 | p[1]; on.msg(n, dec.decode(p.subarray(2, 2 + tl)), p.slice(2 + tl)); }
        if (!ws) return;
      }
    }
    function open() {
      if (dead) return;
      buf = bytes();
      var s = ws = new WebSocket(url, 'mqtt'); s.binaryType = 'arraybuffer';
      guard = setTimeout(function () { drop(s); }, 8000);
      s.onopen = function () { if (s === ws) packet(0x10, [str('MQTT'), bytes(4, 2, 0, 40), str('sv' + rnd(8))]); };
      s.onmessage = function (e) { if (s === ws) arrived(e.data); };
      s.onclose = s.onerror = function () { drop(s); };
    }
    function drop(s) {
      if (!s || s !== ws) return;
      ws = null; me.up = false; clearTimeout(guard); try { s.close(); } catch (e) {}
      if (dead) return;
      on.down(n); clearTimeout(wait); wait = setTimeout(open, Math.min(8000, 500 * Math.pow(2, fails++)));
    }
    var ping = setInterval(function () { if (!me.up) return; if (now() - heard > 32000) return drop(ws); packet(0xc0, []); }, 12000);
    me.pub = function (topic, b) { if (me.up) packet(0x30, [str(topic), b]); };
    me.close = function () { dead = true; clearInterval(ping); clearTimeout(wait); drop(ws); };
    open();
  }

  // ---------- one line between one phone and the TV ----------
  // raw(packet, all) puts a sealed packet on the relay. all = on every relay, when the usual one seems lost.
  // A frame is [number, last number received, kind, body]. kind: 0 message, 1 receipt, 2 about the direct line, 9 goodbye.
  function Line(key, raw, caller, on) {
    var me = this, out = [], sent = 0, got = 0, early = {}, pc = null, dc = null, ice = [], ackT = 0, closing = false, over = false, tries = 0, relayed = -1e9;
    me.direct = false;
    function put(frame, all) {
      clearTimeout(ackT); ackT = 0; frame[1] = got;
      var s = JSON.stringify(frame);
      // If the other side just used the relay, it may have lost the direct line: answer the same way.
      if (me.direct && !all && now() - relayed > 1500 && dc && dc.readyState === 'open') { try { dc.send(s); return; } catch (e) {} }
      var iv = crypto.getRandomValues(new Uint8Array(12));
      crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, enc.encode(s)).then(function (c) { if (!over) raw(glue([iv, new Uint8Array(c)]), all); });
    }
    function post(kind, body) {
      if (closing) return;
      var f = [++sent, 0, kind, body]; out.push({ f: f, at: now(), n: 0 }); put(f);
      if (out.length > 600) me.close();
    }
    function take(s) {
      var f; try { f = JSON.parse(s); } catch (e) { return; }
      if (closing || !Array.isArray(f)) return;
      while (out.length && out[0].f[0] <= f[1]) out.shift();
      if (f[2] === 9) return me.close();
      if (!f[0]) return;
      if (!ackT) ackT = setTimeout(function () { ackT = 0; if (!closing) put([0, 0, 1]); }, 120);
      if (f[0] <= got || f[0] > got + 900) return;
      early[f[0]] = f;
      while (early[got + 1]) {
        var g = early[++got]; delete early[got];
        if (g[2] === 0) on.msg(g[3]); else if (g[2] === 2 && g[3]) signal(g[3]);
        if (closing) return;
      }
    }
    me.send = function (s) { post(0, s); };
    me.sealed = function (b) {
      crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12) }, key, b.subarray(12)).then(function (p) { relayed = now(); take(dec.decode(p)); }, function () {});
    };
    // No receipt in time: say it again. If a direct line stays silent, go back to the relays.
    var again = setInterval(function () {
      if (!out.length || now() - out[0].at < 900) return;
      if (me.direct && out[0].n) undirect();
      out.slice(0, 30).forEach(function (o) { o.at = now(); o.n++; put(o.f, o.n > 1); });
    }, 250);

    // the direct line
    function undirect() {
      var p = pc; me.direct = false; pc = dc = null;
      if (p) { p.onicecandidate = p.ondatachannel = p.onconnectionstatechange = null; try { p.close(); } catch (e) {} }
      if (caller && !closing && tries < 5) setTimeout(call, 3000 * tries);
    }
    function ready(c, p) {
      dc = c;
      var live = function () { if (p === pc) me.direct = true; };
      c.onopen = live; if (c.readyState === 'open') live();
      c.onmessage = function (e) { if (typeof e.data === 'string') take(e.data); };
      c.onclose = function () { if (p === pc) undirect(); };
    }
    function peer() {
      if (typeof RTCPeerConnection === 'undefined' || opt.has('nortc')) return null;
      var p = pc = new RTCPeerConnection({ iceServers: ICE }); ice = [];
      p.onicecandidate = function (e) { if (e.candidate && p === pc) post(2, { c: e.candidate.toJSON() }); };
      p.onconnectionstatechange = function () { if (p === pc && p.connectionState === 'failed') undirect(); };
      return p;
    }
    function call() {
      if (closing || pc) return;
      tries++;
      var p = peer(); if (!p) return;
      ready(p.createDataChannel('g'), p);
      p.createOffer().then(function (o) { return p.setLocalDescription(o); }).then(function () { if (p === pc) post(2, { o: p.localDescription.sdp }); }).catch(function () {});
    }
    function signal(m) {
      var p = pc;
      function add() { var l = ice; ice = []; l.forEach(function (c) { p.addIceCandidate(c).catch(function () {}); }); }
      if (m.o && !caller) {
        if (p) undirect();
        p = peer(); if (!p) return;
        p.ondatachannel = function (e) { ready(e.channel, p); };
        p.setRemoteDescription({ type: 'offer', sdp: m.o }).then(function () { add(); return p.createAnswer(); }).then(function (a) { return p.setLocalDescription(a); })
          .then(function () { if (p === pc) post(2, { a: p.localDescription.sdp }); }).catch(function () {});
      } else if (m.a && caller && p) p.setRemoteDescription({ type: 'answer', sdp: m.a }).then(add).catch(function () {});
      else if (m.c && p) { if (p.remoteDescription) p.addIceCandidate(m.c).catch(function () {}); else ice.push(m.c); }
    }
    me.close = function () {
      if (closing) return;
      put([0, 0, 9]); closing = true; clearInterval(again); clearTimeout(ackT);
      setTimeout(function () { over = true; undirect(); }, 80);
      on.close();
    };
    if (caller) call();
  }

  // ---------- the TV ----------
  // want = the code this TV already had, or ''. on.ready(code), on.conn(conn), on.net(how many relays are up)
  function host(want, on) {
    var me = {}, relays = [], lines = {}, keys = null, code = want, base = '', nonce = rnd(6), open = false, busy = false, asking = 0;
    function say(n, topic, o) { relays[n].pub(topic, note(o)); }
    function net() { on.net(relays.filter(function (r) { return r.up; }).length); }
    function start() {
      relays.forEach(function (r) { r.close(); }); relays = []; busy = false; open = !!want;
      if (!want) code = String(10000 + crypto.getRandomValues(new Uint32Array(1))[0] % 90000);
      place(code).then(function (b) {
        base = b;
        RELAYS.forEach(function (u, i) { relays.push(new Relay(u, i, [b + '/t'], { up: function (n) { up(n); net(); }, down: net, msg: msg })); });
      });
    }
    // Is somebody else already using this code? Ask, and wait a moment for an answer.
    function up(n) {
      if (open) return say(n, base + '/a', { k: keys.pub });
      say(n, base + '/t', { q: nonce });
      if (!asking) asking = setTimeout(function () { asking = 0; if (busy) return start(); open = true; on.ready(code); }, 1100);
    }
    function msg(n, topic, b) {
      if (b[0] === NOTE) {
        var m = read(b);
        if (m.q && m.q !== nonce) { if (open) say(n, base + '/t', { busy: m.q }); }
        else if (m.busy === nonce && !open) busy = true;
        else if (open && /^[0-9a-f]{16}$/.test(m.hi) && PUB.test(m.k)) hello(n, m);
      } else if (b[0] === SEALED && b.length > 21) {
        var id = hex(b.subarray(1, 9)), l = lines[id];
        if (l) { l.n = n; if (l.line) l.line.sealed(b.subarray(9)); } else if (open) say(n, base + '/p/' + id, { gone: 1 });
      }
    }
    function hello(n, m) {
      var id = m.hi, topic = base + '/p/' + id, l = lines[id];
      if (l) { l.n = n; if (l.line) say(n, topic, { k: keys.pub }); return; }
      if (Object.keys(lines).length >= 40) return;
      l = lines[id] = { n: n, line: null };
      secret(keys, m.k).then(function (key) {
        var conn = { onmessage: null, onclose: null, send: function (s) { l.line.send(s); }, close: function () { l.line.close(); } };
        l.line = new Line(key, function (p, all) {
          var o = glue([bytes(SEALED), p]);
          relays.forEach(function (r, i) { if (all || i === l.n || !relays[l.n].up) r.pub(topic, o); });
        }, false, {
          msg: function (s) { if (conn.onmessage) conn.onmessage(s); },
          close: function () { delete lines[id]; if (conn.onclose) conn.onclose(); }
        });
        on.conn(conn); say(l.n, topic, { k: keys.pub });
      }, function () { delete lines[id]; });
    }
    me.close = function () { Object.keys(lines).forEach(function (i) { if (lines[i].line) lines[i].line.close(); }); setTimeout(function () { relays.forEach(function (r) { r.close(); }); }, 300); };
    me.lines = function () { return Object.keys(lines).map(function (i) { return !!(lines[i].line && lines[i].line.direct); }); };   // true = direct
    newKeys().then(function (k) { keys = k; if (want) on.ready(code); start(); });
    return me;
  }

  // ---------- a phone ----------
  // Used like a WebSocket: send, close, onopen, onmessage, onclose(why).
  // why: 'noroom' = the relays work but no TV answered, 'offline' = no relay, 'gone' = the TV page was opened again.
  function join(code) {
    var me = { open: false, direct: false, onopen: null, onmessage: null, onclose: null };
    var id = rnd(8), relays = [], line = null, keys = null, base = '', tv = '', used = 0, since = 0, t0 = now(), over = false;
    function end(why) {
      if (over) return;
      over = true; me.open = false; clearInterval(tick); if (line) line.close();
      setTimeout(function () { relays.forEach(function (r) { r.close(); }); }, 200);
      if (me.onclose) me.onclose(why);
    }
    function hello(n) { relays[n].pub(base + '/t', note({ hi: id, k: keys.pub })); }
    function msg(n, topic, b) {
      if (over) return;
      if (b[0] === SEALED) { if (line) { used = n; line.sealed(b.subarray(1)); } return; }
      if (b[0] !== NOTE) return;
      var m = read(b);
      if (m.gone) { if (line) end('gone'); return; }
      if (!PUB.test(m.k)) return;
      if (tv) { if (m.k !== tv) end('gone'); return; }
      if (topic === base + '/a') return hello(n);
      tv = m.k; used = n;
      secret(keys, tv).then(function (key) {
        if (over) return;
        line = new Line(key, function (p, all) {
          var o = glue([bytes(SEALED), unhex(id), p]);
          relays.forEach(function (r, i) { if (all || i === used || !relays[used].up) r.pub(base + '/t', o); });
        }, true, {
          msg: function (s) { if (me.onmessage) me.onmessage(s); },
          close: function () { line = null; end('closed'); }
        });
        me.open = true; if (me.onopen) me.onopen();
      }, function () { end('gone'); });
    }
    var tick = setInterval(function () {
      me.direct = !!(line && line.direct);
      if (line || !keys) return;
      relays.forEach(function (r, i) { if (r.up) hello(i); });
      if (since && now() - since > 6500) end('noroom'); else if (!since && now() - t0 > 14000) end('offline');
    }, 1300);
    Promise.all([newKeys(), place(code)]).then(function (a) {
      if (over) return;
      keys = a[0]; base = a[1];
      RELAYS.forEach(function (u, i) {
        relays.push(new Relay(u, i, [base + '/p/' + id, base + '/a'], { up: function (n) { if (!since) since = now(); if (!line) hello(n); }, down: function () {}, msg: msg }));
      });
    }, function () { end('offline'); });
    me.send = function (s) { if (line) line.send(s); };
    me.close = function () { end('closed'); };
    return me;
  }

  window.Net = { host: host, join: join, ok: !!(window.crypto && crypto.subtle && window.WebSocket && window.TextEncoder) };
})();
