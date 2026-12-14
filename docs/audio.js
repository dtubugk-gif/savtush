/* All the sound in the party, made live with Web Audio: a small kitchen band and the effects. */
(function () {
  'use strict';
  var ctx = null, master, musicBus, fxBus, noise, on = true, tune = null, timer = 0, next = 0, step = 0, duck = 1;
  var rnd = function (a, b) { return a + Math.random() * (b - a); };

  function start() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    var comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
    master = ctx.createGain(); master.gain.value = on ? 0.9 : 0; master.connect(comp); comp.connect(ctx.destination);
    musicBus = ctx.createGain(); musicBus.gain.value = 0.34; musicBus.connect(master);
    fxBus = ctx.createGain(); fxBus.gain.value = 0.8; fxBus.connect(master);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    var d = noise.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    if (ctx.state === 'suspended') ctx.resume();
    timer = setInterval(pump, 60);
  }
  var hz = function (m) { return 440 * Math.pow(2, (m - 69) / 12); };

  // One note. o: type, f (Hz), to (glide), t (start), d (length), v (volume), a (attack), cut (lowpass), vib, bus
  function note(o) {
    if (!ctx) return;
    var t = o.t || ctx.currentTime, d = o.d || 0.2, os = ctx.createOscillator(), g = ctx.createGain(), out = g;
    os.type = o.type || 'triangle'; os.frequency.setValueAtTime(o.f, t);
    if (o.to) os.frequency.exponentialRampToValueAtTime(o.to, t + d);
    if (o.vib) { var l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = 5.6; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(o.f * o.vib, t + d * 0.6); l.connect(lg); lg.connect(os.frequency); l.start(t); l.stop(t + d + 0.1); }
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(o.v || 0.2, t + (o.a || 0.006)); g.gain.exponentialRampToValueAtTime(0.0006, t + d);
    os.connect(g);
    if (o.cut) { out = ctx.createBiquadFilter(); out.type = 'lowpass'; out.frequency.value = o.cut; g.connect(out); }
    out.connect(o.bus || fxBus); os.start(t); os.stop(t + d + 0.05);
  }
  function hiss(o) {
    if (!ctx) return;
    var t = o.t || ctx.currentTime, d = o.d || 0.1, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; f.type = o.type || 'bandpass'; f.frequency.setValueAtTime(o.f || 3000, t); if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + d); f.Q.value = o.q || 1;
    g.gain.setValueAtTime(o.v || 0.2, t); g.gain.exponentialRampToValueAtTime(0.0006, t + d);
    s.connect(f); f.connect(g); g.connect(o.bus || fxBus); s.start(t, Math.random() * 0.5); s.stop(t + d + 0.02);
  }

  // ---------- the band ----------
  // An original tune in D "freygish", the scale of wedding bands and grandmothers. One entry per eighth note.
  var _ = 0;
  var A = [74, _, 75, 78, 79, _, 78, 75, 74, _, 75, 74, 72, _, 70, _, 72, 74, 75, _, 74, 72, 70, 72, 74, _, 69, _, 74, _, _, _];
  var B = [81, _, 79, 78, 79, _, 82, _, 81, 79, 78, 75, 78, _, 74, _, 79, _, 78, 75, 74, 72, 75, 74, 70, 72, 74, 75, 74, _, _, _];
  var CH = { D: [50, 62, 66, 69], G: [43, 62, 67, 70], C: [48, 60, 63, 67] };
  var PA = ['D', 'D', 'C', 'D'], PB = ['G', 'D', 'C', 'D'];
  var TUNES = {
    lobby: { bpm: 112, lead: 0.16, hat: 0.05 },
    run: { bpm: 152, lead: 0.15, hat: 0.07 },
    think: { bpm: 92, lead: 0.09, hat: 0, soft: true },
    party: { bpm: 164, lead: 0.17, hat: 0.08 }
  };
  function pump() {
    if (!ctx || !tune) return;
    var T = TUNES[tune], e = 30 / T.bpm;
    if (next < ctx.currentTime) next = ctx.currentTime + 0.05;
    while (next < ctx.currentTime + 0.25) { beat(T, step, next, e); next += e; step = (step + 1) % 128; }
  }
  function beat(T, s, t, e) {
    var part = Math.floor(s / 32) % 4, i = s % 32, b = part === 2 ? B : A, ch = CH[(part === 2 ? PB : PA)[Math.floor(i / 8)]];
    var m = b[i], len = 1; while (i + len < 32 && !b[i + len] && len < 4) len++;
    if (m) {
      if (T.soft) note({ type: 'triangle', f: hz(m - 12), t: t, d: 0.35, v: T.lead * 1.5, bus: musicBus });
      else {
        note({ type: 'square', f: hz(m), t: t, d: e * len * 0.95, v: T.lead, a: 0.02, cut: 1500, vib: len > 1 ? 0.012 : 0, bus: musicBus });
        if (part === 3) note({ type: 'triangle', f: hz(m + 12), t: t, d: e * len * 0.8, v: T.lead * 0.7, a: 0.02, bus: musicBus });
      }
    }
    if (i % 4 === 0) note({ type: 'triangle', f: hz((i % 8 ? ch[0] + 7 : ch[0]) - 12), t: t, d: 0.28, v: 0.5, bus: musicBus });
    if (i % 4 === 2) for (var k = 1; k < 4; k++) note({ type: 'sawtooth', f: hz(ch[k]), t: t, d: T.soft ? 0.12 : 0.15, v: T.soft ? 0.045 : 0.07, a: 0.01, cut: 1300, bus: musicBus });
    if (T.hat) { hiss({ t: t, d: 0.04, f: 7500, v: i % 2 ? T.hat * 0.6 : T.hat, bus: musicBus }); if (i % 8 === 4) hiss({ t: t, d: 0.12, f: 1800, v: T.hat * 2.2, bus: musicBus }); }
  }
  function music(name) {
    if (name === tune) return;
    tune = name || null; step = 0; next = 0;
  }
  function quiet(v) {   // music steps back while Grandma speaks
    if (!ctx || duck === v) return; duck = v;
    musicBus.gain.cancelScheduledValues(ctx.currentTime); musicBus.gain.setTargetAtTime(0.34 * v, ctx.currentTime, 0.12);
  }

  // ---------- effects ----------
  var seq = function (ns, gap, o) { if (!ctx) return; ns.forEach(function (n, i) { note(Object.assign({ f: hz(n), t: ctx.currentTime + i * gap }, o)); }); };
  var FX = {
    join: function () { seq([69, 74, 78], 0.07, { type: 'triangle', d: 0.22, v: 0.3 }); hiss({ d: 0.06, f: 2200, v: 0.2 }); },
    tick: function () { note({ type: 'square', f: 1250, d: 0.04, v: 0.07 }); },
    pop: function () { note({ type: 'sine', f: rnd(420, 560), to: 950, d: 0.09, v: 0.35 }); },
    ok: function () { seq([78, 81], 0.06, { type: 'triangle', d: 0.16, v: 0.24 }); },
    whoosh: function () { hiss({ d: 0.35, f: 500, to: 2600, q: 1.4, v: 0.3 }); },
    word: function (d) { if (d.i === 3) { seq([62, 66, 69, 74], 0.012, { type: 'sawtooth', d: 0.5, v: 0.16, cut: 2400 }); hiss({ d: 0.25, f: 900, v: 0.5 }); } else { note({ type: 'square', f: hz([62, 66, 69][d.i]), d: 0.2, v: 0.2, cut: 1800 }); hiss({ d: 0.05, f: 2600, v: 0.25 }); } },
    caught: function () { note({ type: 'sawtooth', f: 520, to: 110, d: 0.55, v: 0.2, cut: 1800 }); },
    home: function () { seq([74, 78, 81, 86], 0.08, { type: 'triangle', d: 0.35, v: 0.28 }); },
    go: function () { note({ type: 'square', f: hz(74), d: 0.5, v: 0.2, cut: 2600 }); note({ type: 'square', f: hz(81), d: 0.5, v: 0.15, cut: 2600 }); },
    dash: function () { hiss({ d: 0.16, f: 900, to: 3200, v: 0.16 }); },
    bump: function (d) { note({ type: 'sine', f: 190, to: 55, d: 0.16, v: 0.3 + 0.5 * d.p }); hiss({ d: 0.06, f: 700, v: 0.25 }); note({ type: 'triangle', f: 1150 + rnd(-60, 60), d: 0.4, v: 0.05 * d.p }); },
    fall: function () { note({ type: 'sine', f: 900, to: 130, d: 0.75, v: 0.28 }); note({ type: 'triangle', f: 1460, t: ctx.currentTime + 0.74, d: 0.6, v: 0.13 }); hiss({ t: ctx.currentTime + 0.72, d: 0.18, f: 1400, v: 0.4 }); },
    chili: function () { seq([86, 90, 93], 0.05, { type: 'sine', d: 0.2, v: 0.18 }); },
    hot: function () { note({ type: 'sawtooth', f: 110, to: 440, d: 0.5, v: 0.18, cut: 1600 }); hiss({ d: 0.6, f: 4000, v: 0.16 }); },
    wrote: function () { seq([74, 78], 0.05, { type: 'triangle', d: 0.14, v: 0.22 }); },
    voted: function () { FX.pop(); },
    lie: function () { seq([66, 63, 62], 0.12, { type: 'sawtooth', d: 0.26, v: 0.14, cut: 1500 }); },
    truth: function () { seq([62, 66, 69, 74, 78], 0.07, { type: 'square', d: 0.45, v: 0.13, cut: 2400 }); hiss({ d: 0.3, f: 6000, v: 0.12 }); },
    who: function (d) { for (var i = 0; i < Math.min(10, d.n); i++) note({ type: 'sine', f: 400 + i * 45, to: 800 + i * 60, t: ctx.currentTime + 0.35 + i * 0.16, d: 0.1, v: 0.3 }); },
    eye: function () { for (var i = 0; i < 14; i++) note({ type: 'square', f: 300 + i * 40, t: ctx.currentTime + 0.9 + i * 0.06, d: 0.05, v: 0.06 }); },
    ding: function () { note({ type: 'sine', f: 1568, d: 1.1, v: 0.25 }); note({ type: 'sine', f: 3136, d: 0.7, v: 0.1 }); },
    door: function () { note({ type: 'sine', f: 120, to: 50, d: 0.2, v: 0.6 }); hiss({ d: 0.12, f: 500, v: 0.4 }); },
    end: function () { seq([74, 72, 70, 69, 74], 0.1, { type: 'square', d: 0.3, v: 0.14, cut: 2200 }); },
    fanfare: function () { seq([62, 66, 69, 74, 69, 74, 78, 81], 0.11, { type: 'sawtooth', d: 0.5, v: 0.15, cut: 2600 }); }
  };
  function fx(n, d) { if (ctx && FX[n]) FX[n](d || {}); }

  // ---------- Grandma's voice (only when this browser has a Hebrew female voice) ----------
  var voice = null;
  function findVoice() {
    if (!window.speechSynthesis) return;
    var l = speechSynthesis.getVoices().filter(function (v) { return /^(he|iw)/i.test(v.lang); });
    voice = l.filter(function (v) { return /hila|carmit|female|google/i.test(v.name); })[0] || null;
  }
  if (window.speechSynthesis) { findVoice(); speechSynthesis.onvoiceschanged = findVoice; }
  function speak(text) {
    if (!voice || !on || !ctx) return false;
    try {
      speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text); u.voice = voice; u.lang = voice.lang; u.rate = 1.02; u.pitch = 0.85; u.volume = 1;
      u.onstart = function () { quiet(0.35); }; u.onend = u.onerror = function () { quiet(1); };
      speechSynthesis.speak(u); return true;
    } catch (e) { return false; }
  }
  function hush() { if (window.speechSynthesis) speechSynthesis.cancel(); quiet(1); }
  function toggle() { on = !on; if (master) master.gain.setTargetAtTime(on ? 0.9 : 0, ctx.currentTime, 0.03); if (!on) hush(); return on; }

  window.Sound = { start: start, fx: fx, music: music, speak: speak, hush: hush, toggle: toggle, get on() { return on; }, get live() { return !!ctx && ctx.state === 'running'; } };
})();
