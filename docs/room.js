/* Made by build.js from lib/ and content/. Change those, not this. */
window.Table = (function () {
var defs = [function (module, require) {
'use strict';
// One table = one party with its own code. Lives in the TV page: runs the clock and talks to the screens.
// Knows nothing about the network: it is fed connections { send, close }.
const { Room } = require(1);
const PHONE_SILENT = 12000, NO_PHONES = 60 * 60000, MAX_CONNS = 40;

class Table {
  // opts: code, saved (what save() gave before a reload), onSave, onClose
  constructor(opts) {
    this.opts = opts; this.closed = false; this.saved = '';
    this.room = new Room({ code: opts.code, grace: 680 });
    this.conns = new Set(); this.last = this.lonely = this.swept = Date.now();
    if (opts.saved) try { this.room.restore(JSON.parse(opts.saved)); } catch (e) { console.error('could not restore:', e); this.room = new Room({ code: opts.code, grace: 680 }); }
    const loop = () => {
      if (this.closed) return;
      this.tick();
      this.timer = setTimeout(loop, this.room.stage === 'game' ? 25 : 80);
    };
    this.timer = setTimeout(loop, 25);
  }
  tick() {
    const t = Date.now(), dt = t - this.last; this.last = t;
    try { this.room.step(dt); } catch (e) { console.error('game error:', e); try { this.room.finish(); } catch (e2) { this.room.toLobby(); } }
    if (this.room.key !== this.key) { this.key = this.room.key; this.keep(); }      // a new screen: remember it right away
    if (t - this.swept < 1000) return;
    this.swept = t;
    // Phones say hello every few seconds. One that went quiet has lost its line.
    for (const c of this.conns) if (!c.tv && t - c.at > PHONE_SILENT) { this.gone(c); c.close(); }
    if (this.room.players.some(p => p.conn)) this.lonely = t;
    if (t - this.lonely > NO_PHONES) return this.close();
    this.keep();
  }
  keep() {
    const s = JSON.stringify(this.room.save());
    if (s !== this.saved) { this.saved = s; if (this.opts.onSave) this.opts.onSave(s); }
  }
  close() {
    if (this.closed) return;
    this.closed = true; clearTimeout(this.timer);
    for (const c of this.conns) { c.send('{"t":"sleep"}'); c.close(); }
    this.conns.clear();
    if (this.opts.onClose) this.opts.onClose(this);
  }
  addTv(c) { c.tv = true; c.last = ''; this.conns.add(c); this.room.tvs.add(c); }
  add(c) {
    if (this.closed || this.conns.size >= MAX_CONNS) { c.close(); return false; }
    c.at = Date.now(); c.sec = 0; c.count = 0; this.conns.add(c); return true;
  }
  gone(c) { if (this.conns.delete(c)) this.room.detach(c); }
  message(c, raw) {
    if (!this.conns.has(c) || typeof raw !== 'string' || raw.length > 60000) return;
    const t = c.at = Date.now(), sec = Math.floor(t / 1000);
    if (sec !== c.sec) { c.sec = sec; c.count = 0; }
    if (++c.count > 200) return;                     // far more than any thumb can do
    let m;
    try { m = JSON.parse(raw); } catch (e) { return; }
    if (!m || typeof m !== 'object') return;
    try { this.handle(c, m); } catch (e) { console.error('message failed:', m.t, e); }
  }
  handle(c, m) {
    const room = this.room, say = o => c.send(JSON.stringify(o));
    if (m.t === 'hb') return c.send('{"t":"hb"}');
    if (m.t === 'hello') {
      const p = room.byToken(m.token);
      if (p) { room.attach(p, c); say({ t: 'you', token: p.token }); } else say({ t: 'new', taken: room.players.map(q => q.ch) });
      return;
    }
    if (m.t === 'join') {
      const r = room.join(c, m);
      say(r.err ? { t: 'nojoin', err: r.err, taken: room.players.filter(q => q.token !== m.token).map(q => q.ch) } : { t: 'you', token: r.ok.token });
      return;
    }
    if (c.player) room.input(c.player, m);
  }
}
module.exports = { Table };
},
function (module, require) {
'use strict';
// The party: who is here, which game is on, and what every screen should show.
// All times are in room time (ms). Room time stops while the party is paused.
const { clean, hex, pick, shuffle } = require(2);

const GAMES = {
  fish: require(3),
  eye: require(4),
  tales: require(5),
  tray: require(8),
  who: require(9),
  fridge: require(11),
};
const ORDER = ['fish', 'eye', 'tales', 'tray', 'who', 'fridge'];
const CHARS = ['krembo', 'watermelon', 'falafel', 'pickle', 'challah', 'orange', 'sabra', 'popsicle', 'bourekas', 'donut', 'pomegranate', 'eggplant'];
const BOT_NAMES = ['דודה רחל', 'דוד משה', 'השכן ממול', 'דודה פנינה'];
const MAX_PLAYERS = 10;

// Gender neutral on purpose: an award describes what happened, not who did it.
const times = (one, many) => n => n === 1 ? one : many.replace('#', n);
const AWARDS = [
  ['fooled', 'פרס הסיפור המופרך', times('מישהו אחד נפל בפח', '# נפלו בפח')],
  ['ko', 'פרס המרפק החד', times('העפה אחת מהמגש', '# העפות מהמגש')],
  ['artist', 'פרס הציור על המקרר', times('זיהוי אחד נכון', '# זיהויים נכונים')],
  ['bull', 'פרס עין הנץ', times('פגיעה אחת כמעט בול', '# פגיעות כמעט בול')],
  ['truth', 'פרס גלאי השקרים', times('אמת אחת נחשפה', '# אמיתות נחשפו')],
  ['votes', 'פרס כוכב המשפחה', times('הצבעה אחת', '# הצבעות')],
  ['caught', 'פרס הרגליים הקופצניות', times('סבתא תפסה פעם אחת', 'סבתא תפסה # פעמים')],
  ['falls', 'פרס הנפילה החופשית', times('נפילה אחת מהמגש', '# נפילות מהמגש')],
];

class Room {
  constructor(opts) {
    this.opts = opts || {};
    this.time = 0; this.paused = false;
    this.players = []; this.tvs = new Set(); this.timers = [];
    this.stage = 'lobby'; this.ends = 0; this.total = 0; this.key = 1;
    this.off = new Set();            // games the host switched off
    this.program = []; this.idx = -1; this.game = null;
    this.used = {};                  // content already seen tonight, per game
    this.awards = []; this.vipGone = 0;
  }

  // ---------- time ----------
  after(ms, fn) { this.timers.push({ at: this.time + ms, fn }); }
  clearTimers() { this.timers = []; }
  step(dt) {
    this.checkVip(dt);
    if (!this.paused) {
      dt = Math.min(dt, 250);        // a sleeping computer must not fast-forward the game
      this.time += dt;
      for (;;) {
        let next = null;
        for (const t of this.timers) if (t.at <= this.time && (!next || t.at < next.at)) next = t;
        if (!next) break;
        this.timers.splice(this.timers.indexOf(next), 1);
        next.fn();
      }
      if (this.stage === 'lobby') this.sweep(dt);
      if (this.stage === 'game' && this.game && this.game.tick) {
        this.game.tick(dt);
        const s = this.game && this.game.snap && this.game.snap();
        if (s) { s.t = 's'; s.now = Math.round(this.time); const m = JSON.stringify(s); for (const c of this.tvs) c.send(m, true); }
      }
    }
    this.sync();
  }

  // ---------- people ----------
  get humans() { return this.players.filter(p => !p.bot); }
  get vip() { return this.players.find(p => p.vip); }
  // The host phone went dark: after a few seconds someone else can run the party.
  checkVip(dt) {
    const v = this.vip;
    if (v && v.conn) { this.vipGone = 0; return; }
    this.vipGone += dt;
    if (v && this.vipGone < 8000) return;
    const n = this.players.find(p => !p.bot && p.conn);
    if (n) { if (v) v.vip = false; n.vip = true; this.vipGone = 0; }
  }
  // In the lobby an empty chair is cleared after a while. Mid-game it is kept.
  sweep(dt) {
    for (const p of this.players.slice()) {
      if (p.bot || p.conn) continue;
      p.gone = (p.gone || 0) + dt;
      if (p.gone > 45000) this.remove(p);
    }
  }
  byToken(tok) { return typeof tok === 'string' && tok ? this.players.find(p => p.token === tok) : undefined; }
  taken() { return this.players.map(p => p.ch); }
  join(conn, msg) {
    let p = this.byToken(msg.token);
    const name = clean(msg.name, 10);
    const taken = c => this.players.some(q => q !== p && q.ch === c);
    if (!name) return { err: 'איך קוראים לכם? כתבו שם' };
    if (this.players.some(q => q !== p && q.name === name)) return { err: 'השם הזה כבר תפוס. נסו שם אחר' };
    let ch = CHARS.includes(msg.ch) ? msg.ch : null;
    if (ch && taken(ch)) return { err: 'מישהו הקדים אתכם. בחרו דמות אחרת' };
    if (!p) {
      if (this.players.length >= MAX_PLAYERS) {
        const b = this.players.find(q => q.bot);
        if (!b || this.stage !== 'lobby') return { err: 'השולחן מלא. יש מקום ל־10 שחקנים' };
        this.remove(b);
      }
      if (!ch) ch = pick(CHARS.filter(c => !taken(c)));
      p = { id: 'p' + hex(4), token: hex(12), score: 0, gain: 0, stats: {}, bot: false, vip: !this.vip };
      this.players.push(p);
      p.name = name; p.ch = ch;
      this.fx('join', { id: p.id });
    }
    p.name = name; if (ch) p.ch = ch;
    this.attach(p, conn);
    return { ok: p };
  }
  attach(p, conn) {
    if (p.conn && p.conn !== conn) { p.conn.player = null; p.conn.send('{"t":"bye","why":"other"}'); p.conn.close(); }
    p.conn = conn; conn.player = p; p.sent = ''; p.gone = 0;
  }
  detach(conn) {
    this.tvs.delete(conn);
    const p = conn.player;
    if (!p || p.conn !== conn) return;
    p.conn = null; p.gone = 0;
    if (this.game) this.game.drop(p);
  }
  addBot() {
    if (this.players.length >= MAX_PLAYERS || this.players.filter(p => p.bot).length >= BOT_NAMES.length) return;
    const name = BOT_NAMES.find(n => !this.players.some(q => q.name === n));
    if (!name) return;
    const p = { id: 'b' + hex(4), token: '', name, ch: pick(CHARS.filter(c => !this.taken().includes(c))), score: 0, gain: 0, stats: {}, bot: true, vip: false };
    this.players.push(p); this.fx('join', { id: p.id });
  }
  remove(p) {
    const i = this.players.indexOf(p);
    if (i < 0) return;
    this.players.splice(i, 1); p.out = true;
    if (p.conn) { p.conn.player = null; p.conn.send('{"t":"bye","why":"out"}'); p.conn = null; }
    if (this.game) this.game.drop(p);
    if (p.vip) { p.vip = false; const n = this.players.find(q => !q.bot && q.conn); if (n) n.vip = true; }
    if (!this.humans.length && this.stage !== 'lobby') this.toLobby();
  }
  stat(p, k, n) { p.stats[k] = (p.stats[k] || 0) + (n == null ? 1 : n); }

  // ---------- flow ----------
  can(g) { return this.players.length >= GAMES[g].min; }
  playable() { return ORDER.filter(g => !this.off.has(g) && this.can(g)); }
  phase(stage, ms, fn) {
    this.clearTimers();
    this.stage = stage; this.key++;
    this.total = ms || 0; this.ends = ms ? this.time + ms : 0;
    if (ms) this.after(ms, fn);
  }
  reset() { for (const p of this.players) { p.score = 0; p.gain = 0; p.stats = {}; } }
  toLobby() {
    this.game = null; this.paused = false; this.idx = -1; this.program = [];
    this.reset(); this.phase('lobby');
  }
  start() {
    const list = this.playable();
    if (!list.length) return;
    this.program = list; this.idx = -1; this.awards = [];
    this.reset(); this.next();
  }
  next() {
    this.game = null; this.idx++;
    while (this.idx < this.program.length && !this.can(this.program[this.idx])) this.idx++;
    if (this.idx >= this.program.length) return this.finale();
    for (const p of this.players) p.gain = 0;
    this.phase('intro', 16000, () => this.play());
  }
  play() {
    const id = this.program[this.idx];
    const ps = this.players.filter(p => p.bot || p.conn);
    if (ps.length < GAMES[id].min) return this.next();
    this.phase('game');
    this.game = new GAMES[id](this, ps);
    this.game.start();
  }
  award(p, n) { if (p.out) return; n = Math.round(n); p.score += n; p.gain += n; }
  finish() {                         // called by a game when it is over
    this.game = null;
    if (this.idx >= this.program.length - 1) return this.finale();
    this.phase('scores');
  }
  finale() {
    this.game = null;
    if (!this.players.some(p => p.score > 0)) return this.toLobby();
    this.awards = this.makeAwards();
    this.phase('final');
  }
  makeAwards() {
    const out = [], had = new Set();
    for (const [k, title, why] of AWARDS) {
      const best = this.players.filter(p => !had.has(p.id) && p.stats[k] > 0).sort((a, b) => b.stats[k] - a.stats[k])[0];
      if (!best) continue;
      had.add(best.id); out.push({ id: best.id, title, why: why(best.stats[k]) });
      if (out.length >= 4) break;
    }
    return out;
  }
  // Content picker that does not repeat until everything was seen.
  deal(kind, list, n) {
    const used = this.used[kind] || (this.used[kind] = new Set());
    let free = list.map((_, i) => i).filter(i => !used.has(i));
    if (free.length < n) { used.clear(); free = list.map((_, i) => i); }
    return shuffle(free).slice(0, n).map(i => { used.add(i); return list[i]; });
  }

  // ---------- the TV page was reloaded ----------
  // People, scores and the evening's plan are kept. A game that was in the middle starts again, without its points.
  save() {
    const mid = this.stage === 'game' || this.stage === 'intro', used = {};
    for (const k in this.used) used[k] = [...this.used[k]];
    return {
      stage: mid ? 'intro' : this.stage, idx: this.idx, program: this.program, off: [...this.off], used,
      players: this.players.map(p => ({ id: p.id, token: p.token, name: p.name, ch: p.ch, bot: p.bot, vip: p.vip, stats: p.stats, score: mid ? p.score - p.gain : p.score, gain: mid ? 0 : p.gain }))
    };
  }
  restore(s) {
    this.off = new Set(s.off); this.program = s.program; this.idx = s.idx; this.players = s.players;
    for (const k in s.used) this.used[k] = new Set(s.used[k]);
    if (s.stage === 'intro') { this.idx--; this.next(); } else if (s.stage === 'scores') this.phase('scores'); else if (s.stage === 'final') this.finale(); else this.toLobby();
  }

  // ---------- input ----------
  input(p, m) {
    if (m.t === 'vip') return this.vipInput(p, m);
    if (this.paused) return;
    if (this.stage === 'game' && this.game && this.game.ps.includes(p)) this.game.input(p, m);
  }
  vipInput(p, m) {
    if (!p.vip) return;
    const lobby = this.stage === 'lobby';
    switch (m.a) {
      case 'start': if (lobby) this.start(); break;
      case 'toggle': if (lobby && Object.prototype.hasOwnProperty.call(GAMES, m.g)) { if (!this.off.delete(m.g)) this.off.add(m.g); } break;
      case 'bot': if (lobby) this.addBot(); break;
      case 'nobot': if (lobby) { const b = this.players.filter(q => q.bot).pop(); if (b) this.remove(b); } break;
      case 'go':
        // k guards against a double tap skipping two screens.
        if (this.paused || (m.k && m.k !== this.key)) break;
        if (this.stage === 'intro') this.play();
        else if (this.stage === 'scores') this.next();
        else if (this.stage === 'final') this.toLobby();
        break;
      case 'pause': if (this.stage === 'game' || this.stage === 'intro') this.paused = !this.paused; break;
      case 'skip':
        this.paused = false;
        if (this.stage === 'intro') this.next();
        else if (this.stage === 'game') this.finish();
        break;
      case 'end': this.paused = false; if (this.stage === 'final') this.toLobby(); else if (!lobby) this.finale(); break;
      case 'kick': { const q = this.players.find(x => x.id === m.id); if (q && q !== p) this.remove(q); break; }
    }
  }

  // ---------- output ----------
  fx(n, d) { const m = JSON.stringify(Object.assign({ t: 'fx', n }, d || {})); for (const c of this.tvs) c.send(m); }
  buzz(p, pat) { if (p.conn) p.conn.send(JSON.stringify({ t: 'buzz', pat })); }
  clock(v) {
    const g = this.game;
    v.ends = Math.round(g && g.ends ? g.ends : this.ends); v.total = Math.round(g && g.ends ? g.total : this.total);
    v.paused = this.paused;
    return v;
  }
  tvView() {
    const v = { screen: this.stage, key: this.key, code: this.opts.code, players: this.players.map(p => ({ id: p.id, name: p.name, ch: p.ch, score: p.score, gain: p.gain, on: !!p.conn || p.bot, bot: p.bot, vip: p.vip })) };
    if (this.stage === 'lobby') v.games = this.playable();
    else { v.n = this.idx + 1; v.of = this.program.length; v.game = this.program[this.idx]; v.nextGame = this.program[this.idx + 1]; }
    if (this.game) v.g = this.game.tv();
    if (this.stage === 'final') v.awards = this.awards;
    return this.clock(v);
  }
  phoneView(p) {
    const vip = this.vip;
    const v = { me: { id: p.id, name: p.name, ch: p.ch, score: this.stage === 'game' ? p.score - p.gain : p.score, vip: p.vip }, stage: this.stage, key: this.key, boss: vip ? vip.name : '' };
    if (p.vip) v.others = this.players.filter(q => q !== p).map(q => ({ id: q.id, name: q.name, ch: q.ch }));
    if (this.stage === 'lobby') {
      v.count = this.players.length; v.bots = this.players.filter(q => q.bot).length; v.maxBots = BOT_NAMES.length;
      v.taken = this.players.filter(q => q !== p).map(q => q.ch);
      if (p.vip) v.games = ORDER.map(g => ({ id: g, on: !this.off.has(g), min: GAMES[g].min, ok: this.can(g) }));
    } else if (this.stage === 'intro') v.game = this.program[this.idx];
    else if (this.stage === 'game' && this.game) {
      v.game = this.program[this.idx];
      v.g = this.game.ps.includes(p) ? this.game.phone(p) : { k: 'wait', title: 'המשחק כבר התחיל', sub: 'תצטרפו במשחק הבא. בינתיים, תאכלו משהו' };
    } else {
      v.place = 1 + this.players.filter(q => q.score > p.score).length; v.gain = p.gain; v.of = this.players.length;
    }
    return this.clock(v);
  }
  sync() {
    const now = Math.round(this.time);
    if (this.tvs.size) {
      const s = JSON.stringify(this.tvView());
      for (const c of this.tvs) if (c.last !== s) { c.last = s; c.send(`{"t":"v","now":${now},"v":${s}}`); }
    }
    for (const p of this.players) if (p.conn) {
      const s = JSON.stringify(this.phoneView(p));
      if (p.sent !== s) { p.sent = s; p.conn.send(`{"t":"v","now":${now},"v":${s}}`); }
    }
  }
}

module.exports = { Room, GAMES, ORDER, CHARS, MAX_PLAYERS };
},
function (module, require) {
'use strict';
// Helpers and the shared base class of the mini-games.

// Player text: no control or direction characters, no angle brackets, limited length.
const clean = (s, n) => String(s == null ? '' : s)
  .replace(/[\u0000-\u001f\u007f​-‏‪-‮⁦-⁩<>]/g, ' ')
  .replace(/\s+/g, ' ').trim().slice(0, n);

const hex = n => [...globalThis.crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, '0')).join('');
const pick = a => a[Math.floor(Math.random() * a.length)];
const rand = (a, b) => a + Math.random() * (b - a);
const int = (a, b) => Math.floor(rand(a, b + 1));
const shuffle = a => {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};

// Same answer written a little differently: ignore niqqud, punctuation and a leading ה.
const norm = s => String(s).replace(/[֑-ׇ]/g, '').replace(/[^א-תa-zA-Z0-9 ]/g, '')
  .replace(/\s+/g, ' ').trim().toLowerCase().split(' ').map(w => w.length > 3 ? w.replace(/^ה/, '') : w).join(' ');

class Game {
  constructor(room, ps) { this.room = room; this.ps = ps; this.ph = ''; this.ends = 0; this.total = 0; }
  // Move to a named phase. fn runs when its time is up.
  phase(name, ms, fn) {
    this.room.clearTimers();
    this.ph = name; this.total = ms; this.ends = this.room.time + ms;
    this.room.after(ms, fn);
  }
  // Everyone we are still waiting for. People who left do not hold up the table.
  waiting(done) { return this.ps.filter(p => !p.out && (p.bot || p.conn) && !done(p)); }
  drop() { if (this.check) this.check(); }
  bots(fn) { this.ps.filter(p => p.bot && !p.out).forEach(fn); }
  by(id) { return this.ps.find(p => p.id === id); }
}

module.exports = { Game, clean, hex, pick, rand, int, shuffle, norm };
},
function (module, require) {
'use strict';
// דג מלוח: run while Grandma counts, freeze when she turns around.
const { Game, rand } = require(2);
const VMAX = 9, ACC = 15, DEC = 27, LEN = 100, MOVING = 0.7, LIMIT = 85000, LAST_CALL = 22000;
const PRIZE = [100, 80, 65, 50, 40, 30, 25, 20, 15, 10];

class Fish extends Game {
  start() {
    this.r = this.ps.map(p => ({ p, x: 0, v: 0, hold: false, st: 'run', to: 0, place: 0, oops: -1 }));
    this.done = 0; this.round = 0; this.word = -1; this.mode = 'ready';
    this.phase('play', LIMIT, () => this.over());
    this.room.after(2200, () => this.count());
  }
  count() {
    if (this.ph !== 'play') return;
    this.mode = 'count'; this.word = -1; this.round++;
    // Grandma is unpredictable: sometimes she rushes, sometimes she drags the last word.
    const s = this.round === 1 ? 0 : Math.random();
    const gaps = s < 0.45 ? [350, 800, 800, 800].map(g => g * rand(0.8, 1.3))
      : s < 0.7 ? [250, 330, 330, 400]
      : s < 0.88 ? [350, 700, 700, rand(1500, 2600)]
      : [350, 1300, 350, 400];
    let t = 0;
    gaps.forEach((g, i) => { t += g; this.room.after(t, () => { this.word = i; this.room.fx('word', { i }); if (i === 3) this.turn(); }); });
    this.bots(p => {
      const a = this.of(p);
      this.room.after(rand(150, 500), () => { a.hold = true; });
      const stop = Math.random() < 0.16 ? t + 900 : Math.max(500, t - rand(250, 1150));
      this.room.after(stop, () => { a.hold = false; });
    });
  }
  turn() {
    this.mode = 'turn';
    // Grace for human reaction time plus the trip through the network (longer over the internet).
    this.room.after(this.room.opts.grace || 480, () => {
      this.mode = 'watch'; this.room.fx('watch');
      this.room.after(rand(1100, 2600), () => { this.mode = 'back'; this.room.after(450, () => this.count()); });
    });
  }
  of(p) { return this.r.find(a => a.p === p); }
  gone(a) { return a.st === 'home' || a.p.out || !(a.p.conn || a.p.bot); }
  input(p, m) { if (m.t === 'hold') this.of(p).hold = !!m.on; }
  drop(p) { const a = this.of(p); if (a) a.hold = false; if (this.r.every(b => this.gone(b))) this.over(); }
  tick(ms) {
    let dt = ms / 1000;
    while (dt > 0 && this.ph === 'play') { const h = Math.min(dt, 1 / 60); this.sim(h); dt -= h; }
  }
  sim(h) {
    for (const a of this.r) {
      if (a.st === 'home') continue;
      if (a.st === 'sent') {                       // sliding back after being caught
        a.x = Math.max(a.to, a.x - 46 * h);
        if (a.x <= a.to) { a.st = 'run'; a.v = 0; }
        continue;
      }
      const go = a.hold && this.mode !== 'ready';
      a.v = go ? Math.min(VMAX, a.v + ACC * h) : Math.max(0, a.v - DEC * h);
      a.x += a.v * h;
      if (this.mode === 'watch' && a.v > MOVING) {
        a.st = 'sent'; a.to = Math.max(0, a.x * 0.5 - 6); a.hold = false; a.v = 0; a.oops = this.room.time + 1600;
        this.room.stat(a.p, 'caught'); this.room.fx('caught', { id: a.p.id }); this.room.buzz(a.p, [90, 60, 200]);
      } else if (a.x >= LEN) {
        a.x = LEN; a.v = 0; a.st = 'home'; a.place = ++this.done;
        this.room.fx('home', { id: a.p.id, n: a.place }); this.room.buzz(a.p, [60, 40, 60, 40, 160]);
        if (this.done === 1 && this.ends - this.room.time > LAST_CALL) {
          this.ends = this.room.time + LAST_CALL; this.total = LAST_CALL;
          this.room.after(LAST_CALL, () => this.over());
        }
        if (this.r.every(b => this.gone(b))) return this.over();
      }
    }
  }
  over() {
    if (this.ph !== 'play') return;
    let n = this.done;
    this.r.filter(a => !a.place).sort((a, b) => b.x - a.x).forEach(a => { a.place = ++n; a.late = true; });
    for (const a of this.r) {
      a.pts = a.late ? Math.round(PRIZE[a.place - 1] * 0.5 * (0.3 + 0.7 * a.x / LEN) / 5) * 5 : PRIZE[a.place - 1];
      this.room.award(a.p, a.pts);
    }
    this.mode = 'over'; this.room.fx('end');
    this.phase('end', 6500, () => this.room.finish());
  }
  snap() {
    return this.ph === 'play' ? { m: this.mode, w: this.word, r: this.r.map(a => [Math.round(a.x * 100) / 100, Math.round(a.v * 10) / 10, a.st === 'sent' ? 1 : a.st === 'home' ? 2 : 0]) } : null;
  }
  tv() { return { ph: this.ph, lanes: this.r.map(a => ({ id: a.p.id, place: a.place, pts: a.pts || 0 })) }; }
  phone(p) {
    const a = this.of(p);
    if (this.ph === 'end') return { k: 'result', title: a.late ? 'לא הספקתם להגיע' : a.place === 1 ? 'הגעתם ראשונים!' : `הגעתם במקום ${a.place}`, pts: a.pts };
    if (a.st === 'home') return { k: 'wait', title: 'הגעתם לסבתא!', sub: 'עכשיו תנו לאחרים להזיע', face: 'win' };
    return { k: 'hold', oops: a.oops > this.room.time };
  }
}
Fish.min = 2;
module.exports = Fish;
},
function (module, require) {
'use strict';
// לפי העין: five kitchen estimates. Everything is generated, so it never repeats.
const { Game, int, rand, shuffle } = require(2);
const PRIZE = [20, 14, 9, 5, 3];
const GOODS = [['חלב', 5, 9], ['לחם', 7, 14], ['ביצים', 12, 18], ['עגבניות', 6, 16], ['גבינה', 10, 24], ['אבטיח', 14, 32], ['שמן', 12, 35], ['קפה', 16, 34], ['עוגיות', 8, 19], ['חומוס', 9, 17], ['אורז', 7, 13], ['תפוחים', 8, 18], ['סבון כלים', 9, 21], ['שוקולד', 5, 12]];

const MAKE = {
  pot() { const n = int(28, 140); return { ans: n, max: 200, step: 1, unit: 'קציצות', show: 5500, d: { seed: int(1, 1e6) }, ask: 'כמה קציצות יש בסיר?' }; },
  cuke() { const n = int(7, 43); return { ans: n, max: 60, min: 1, step: 1, unit: 'ס״מ', show: 2500, d: {}, ask: 'מה אורך המלפפון?' }; },
  jug() { const n = int(8, 94); return { ans: n, max: 100, step: 1, unit: 'אחוז', show: 4200, d: { shape: int(0, 2) }, ask: 'כמה אחוז מהקנקן מלא לימונדה?' }; },
  oven() { const n = int(12, 36) / 2; return { ans: n, max: 30, min: 1, step: 0.5, unit: 'שניות', show: n * 1000 + 3400, d: { close: 1600 }, ask: 'כמה שניות התנור היה סגור?' }; },
  shop() {
    const items = shuffle(GOODS).slice(0, 6).map(([s, a, b]) => [s, int(a, b)]);
    return { ans: items.reduce((t, i) => t + i[1], 0), max: 200, step: 1, unit: 'שקלים', show: 1000 + items.length * 1500, d: { items, every: 1500, first: 700 }, ask: 'כמה יצא החשבון בסופר?' };
  },
};

class Eye extends Game {
  start() {
    const order = shuffle(Object.keys(MAKE));
    this.qs = order.map(k => Object.assign({ kind: k }, MAKE[k]()));
    this.n = -1; this.next();
  }
  next() {
    if (++this.n >= this.qs.length) return this.room.finish();
    this.q = this.qs[this.n]; this.guess = new Map(); this.rank = null;
    this.phase('show', this.q.show, () => {
      this.phase('guess', 25000, () => this.reveal());
      this.bots(p => this.room.after(rand(3000, 9000), () => {
        if (this.ph !== 'guess') return;
        const q = this.q, g = q.ans * (1 + (Math.random() + Math.random() - 1) * 0.45);
        this.guess.set(p, this.snapTo(g)); this.check();
      }));
    });
  }
  snapTo(v) { const q = this.q; return Math.max(q.min || 0, Math.min(q.max, Math.round(v / q.step) * q.step)); }
  check() { if (this.ph === 'guess' && !this.waiting(p => this.guess.has(p)).length) this.reveal(); }
  input(p, m) {
    if (this.ph !== 'guess' || m.t !== 'num' || this.guess.has(p) || !isFinite(+m.v)) return;
    this.guess.set(p, this.snapTo(+m.v)); this.room.fx('voted', { id: p.id }); this.check();
  }
  reveal() {
    const q = this.q, off = p => Math.abs(this.guess.get(p) - q.ans);
    const list = [...this.guess.keys()].filter(p => !p.out).sort((a, b) => off(a) - off(b));
    this.rank = list.map(p => {
      const place = list.filter(o => off(o) < off(p)).length;
      const bull = off(p) <= q.max * 0.015;
      const g = (PRIZE[place] || 0) + (bull ? 10 : 0);
      this.room.award(p, g); if (bull) this.room.stat(p, 'bull');
      return { id: p.id, v: this.guess.get(p), g, place, bull };
    });
    this.room.fx('eye');
    this.phase('reveal', 9000, () => this.next());
  }
  tv() {
    const q = this.q;
    const v = { ph: this.ph, n: this.n + 1, of: this.qs.length, kind: q.kind, ask: q.ask, unit: q.unit, max: q.max, min: q.min || 0, d: q.d, ans: q.ans, crew: this.ps.filter(p => !p.out).map(p => p.id), done: [...this.guess.keys()].map(p => p.id) };
    if (this.ph === 'reveal') v.rank = this.rank;
    return v;
  }
  phone(p) {
    const q = this.q;
    if (this.ph === 'show') return { k: 'wait', title: 'עיניים על הטלוויזיה', sub: q.ask };
    if (this.ph === 'guess') {
      if (this.guess.has(p)) return { k: 'wait', title: 'הניחוש נקלט', sub: `אמרתם ${this.guess.get(p)} ${q.unit}` };
      return { k: 'slider', title: q.ask, min: q.min || 0, max: q.max, step: q.step, unit: q.unit, n: this.n };
    }
    const r = this.rank.find(x => x.id === p.id);
    if (!r) return { k: 'result', title: 'לא הספקתם לנחש', pts: 0 };
    return { k: 'result', title: r.bull ? 'כמעט בול!' : r.place === 0 ? 'הכי קרוב מכולם!' : 'ניחוש יפה', sub: `התשובה: ${q.ans} ${q.unit}`, pts: r.g };
  }
}
Eye.min = 1;
module.exports = Eye;
},
function (module, require) {
'use strict';
// סיפורי סבתא: Grandma tells a true story with a missing word. Make up a believable lie.
const Bluff = require(6);
const LIST = require(7);
const ROUNDS = 3;

class Tales extends Bluff {
  start() { this.qs = this.room.deal('tales', LIST, ROUNDS); this.n = -1; this.after(); }
  after() {
    if (++this.n >= ROUNDS) return this.room.finish();
    const q = this.qs[this.n];
    this.ask({ truth: q.a, house: q.x, artist: null, writeMs: 75000, voteMs: 40000, same: 'אופס, זאת האמת! תמציאו משהו אחר' });
  }
  prize(s) {
    const k = this.n === ROUNDS - 1 ? 2 : 1;
    if (s.truth) s.who.forEach(p => this.room.award(p, 25 * k));
    else s.by.forEach(p => this.room.award(p, 15 * k * s.who.length));
  }
  tv() { return Object.assign(this.tvBluff(), { q: this.qs[this.n].q, n: this.n + 1, of: ROUNDS, truth: this.ph === 'reveal' && this.steps[this.step].truth ? this.cfg.truth : undefined }); }
  phone(p) {
    if (p.out) return { k: 'wait' };
    return this.phoneBluff(p, { write: { title: 'מה חסר בסיפור? תמציאו שקר אמין', prompt: this.qs[this.n].q, btn: 'לשלוח לסבתא', help: 'סבתא, תני לי רעיון' }, vote: 'מה האמת?' });
  }
}
Tales.min = 2;
module.exports = Tales;
},
function (module, require) {
'use strict';
// Shared by "סיפורי סבתא" and "ציור על המקרר":
// everybody invents a fake answer, everybody looks for the real one, then the reveal.
const { Game, clean, norm, pick, rand, shuffle } = require(2);
const MIN_OPTS = 4, STEP = 3700, TRUTH = 5200;

class Bluff extends Game {
  // cfg: { truth, house: [fake answers], artist: player who sits out (or null), writeMs, voteMs, same }
  ask(cfg) {
    this.cfg = cfg; this.house = shuffle(cfg.house);
    this.lies = new Map(); this.votes = new Map(); this.errs = new Map(); this.opts = null; this.steps = null; this.step = -1;
    this.crew = this.ps.filter(p => p !== cfg.artist);
    this.phase('write', cfg.writeMs, () => this.openVote());
    this.bots(p => { if (p !== cfg.artist) this.room.after(rand(3000, 9000), () => { if (this.ph === 'write') { this.lies.set(p, this.houseLie()); this.check(); } }); });
  }
  houseLie() { return this.house.length > 1 ? this.house.pop() : this.house[0]; }
  check() {
    const w = this.crew || [];
    const still = done => this.waiting(done).filter(p => w.includes(p)).length;
    if (this.ph === 'write' && !still(p => this.lies.has(p))) this.openVote();
    else if (this.ph === 'vote' && !still(p => this.votes.has(p))) this.reveal();
  }
  input(p, m) {
    if (!this.crew || !this.crew.includes(p)) return;
    if (this.ph === 'write' && m.t === 'text') {
      const s = clean(m.s, 32);
      if (!s) return;
      if (norm(s) === norm(this.cfg.truth)) { this.errs.set(p, this.cfg.same); return; }
      this.errs.delete(p); this.lies.set(p, s); this.room.fx('wrote', { id: p.id }); this.check();
    } else if (this.ph === 'write' && m.t === 'help' && !this.lies.has(p) && p.conn) {
      p.conn.send(JSON.stringify({ t: 'suggest', s: this.houseLie() }));
    } else if (this.ph === 'vote' && m.t === 'choose' && !this.votes.has(p)) {
      const o = this.opts[m.i];
      if (!o || o.by.includes(p)) return;
      this.votes.set(p, o); this.room.fx('voted', { id: p.id }); this.check();
    }
  }
  openVote() {
    const opts = [{ text: this.cfg.truth, truth: true, by: [] }], seen = new Map([[norm(this.cfg.truth), opts[0]]]);
    for (const [p, s] of this.lies) {
      if (p.out) continue;
      const o = seen.get(norm(s));
      if (o) { if (!o.truth) o.by.push(p); continue; }
      const n = { text: s, by: [p] }; seen.set(norm(s), n); opts.push(n);
    }
    for (const s of shuffle(this.cfg.house)) {
      if (opts.length >= MIN_OPTS) break;
      if (!seen.has(norm(s))) { const n = { text: s, by: [], house: true }; seen.set(norm(s), n); opts.push(n); }
    }
    this.opts = shuffle(opts);
    this.phase('vote', this.cfg.voteMs, () => this.reveal());
    this.bots(p => { if (this.crew.includes(p)) this.room.after(rand(2500, 8000), () => { if (this.ph === 'vote') { this.votes.set(p, pick(this.opts.filter(o => !o.by.includes(p)))); this.check(); } }); });
  }
  reveal() {
    const who = o => this.crew.filter(p => this.votes.get(p) === o);
    const lies = this.opts.filter(o => !o.truth && who(o).length).sort((a, b) => who(a).length - who(b).length);
    this.steps = lies.concat(this.opts.find(o => o.truth)).map(o => ({ i: this.opts.indexOf(o), truth: !!o.truth, house: !!o.house, by: o.by, who: who(o) }));
    this.step = 0;
    const before = new Map(this.ps.map(p => [p, p.gain]));
    for (const s of this.steps) {
      if (s.truth) for (const p of s.who) this.room.stat(p, 'truth');
      else for (const p of s.by) this.room.stat(p, 'fooled', s.who.length);
      this.prize(s);
    }
    this.won = new Map(this.ps.map(p => [p, p.gain - before.get(p)]));
    // Scores were added at once; screens show the total only between games.
    this.phase('reveal', lies.length * STEP + TRUTH, () => this.after());
    this.steps.forEach((s, i) => {
      const show = () => { this.step = i; this.room.fx(s.truth ? 'truth' : 'lie', { n: s.who.length }); for (const p of s.who) this.room.buzz(p, s.truth ? [60, 40, 60] : [220]); };
      if (i) this.room.after(i * STEP, show); else show();
    });
  }
  tvBluff() {
    const ids = a => a.map(p => p.id);
    const v = { ph: this.ph, crew: ids(this.crew), done: ids(this.crew.filter(p => (this.ph === 'write' ? this.lies : this.votes).has(p))) };
    if (this.ph === 'vote' || this.ph === 'reveal') v.opts = this.opts.map(o => o.text);
    if (this.ph === 'reveal') {
      v.step = this.step;
      v.steps = this.steps.slice(0, this.step + 1).map(s => ({ i: s.i, truth: s.truth, house: s.house, by: ids(s.by), who: ids(s.who) }));
    }
    return v;
  }
  phoneBluff(p, txt) {
    if (this.ph === 'write') {
      if (this.lies.has(p)) return { k: 'wait', title: 'נשלח לסבתא', sub: 'כתבתם: ' + this.lies.get(p) };
      return Object.assign({ k: 'text', err: this.errs.get(p) || '', max: 32 }, txt.write);
    }
    if (this.ph === 'vote') {
      if (this.votes.has(p)) return { k: 'wait', title: 'ההצבעה נקלטה', sub: 'בחרתם: ' + this.votes.get(p).text };
      return { k: 'choices', title: txt.vote, opts: this.opts.map((o, i) => ({ i, s: o.text, mine: o.by.includes(p) })) };
    }
    if (this.step < this.steps.length - 1) return { k: 'wait', title: 'מגלים מי נפל בפח', sub: 'תסתכלו בטלוויזיה' };
    const v = this.votes.get(p), w = this.won.get(p) || 0;
    const fooled = this.steps.filter(s => s.by.includes(p)).reduce((n, s) => n + s.who.length, 0);
    const bits = [];
    if (fooled) bits.push(fooled === 1 ? 'מישהו נפל בפח שלכם' : `${fooled} נפלו בפח שלכם`);
    return { k: 'result', title: v && v.truth ? 'מצאתם את האמת!' : v ? 'נפלתם בפח' : 'לא הספקתם לבחור', sub: bits.join(''), pts: w };
  }
}
module.exports = Bluff;
},
function (module, require) {
'use strict';
// True stories with a missing piece. q: the story (____ is the blank), a: the truth, x: believable lies.
// To add one, copy a line. The lies must fit the sentence grammatically.
module.exports = [
  { q: 'בשווייץ אסור לפי החוק להחזיק ____ אחד לבד, כי הוא עלול להרגיש בודד.', a: 'שרקן', x: ['דג זהב', 'חילזון', 'תרנגול', 'צב', 'אוגר'] },
  { q: 'החיה הלאומית של סקוטלנד היא ____.', a: 'חד־קרן', x: ['כבשה', 'המפלצת מלוך נס', 'סנאי', 'דרקון', 'פרה שעירה'] },
  { q: 'לתמנון יש שלושה ____.', a: 'לבבות', x: ['פיות', 'סוגי דיו', 'אפים', 'מוחות', 'לשונות'] },
  { q: 'הוומבט, חיה פרוותית מאוסטרליה, עושה קקי בצורת ____.', a: 'קובייה', x: ['לב', 'כוכב', 'ספירלה', 'ביצה', 'משולש'] },
  { q: 'בשנת 1932 יצא צבא אוסטרליה למלחמה נגד ____, והפסיד.', a: 'ציפורי אמו', x: ['ארנבים', 'קנגורואים', 'נמלים', 'עכבישים', 'קואלות עצבניות'] },
  { q: 'במאה ה־19 מכרו בארצות הברית קטשופ בתור ____.', a: 'תרופה', x: ['משחת שיניים', 'צבע לקירות', 'שמפו', 'דבק', 'איפור'] },
  { q: 'לפני שהמציאה משחקי וידאו, חברת נינטנדו ייצרה ____.', a: 'קלפי משחק', x: ['מקלות אכילה', 'מכונות תפירה', 'אופניים', 'מטריות', 'פסנתרים'] },
  { q: 'פלמינגו נולד בצבע ____.', a: 'אפור', x: ['כתום', 'שחור', 'ירוק', 'צהוב', 'סגול'] },
  { q: 'לוטרות ים נוהגות ____ בזמן השינה, כדי לא להיסחף זו מזו.', a: 'להחזיק ידיים', x: ['לנחור ביחד', 'להחזיק אבן', 'לקשור זנבות', 'לשרוק', 'לשכב זו על זו'] },
  { q: 'בימי הקיץ החמים מגדל אייפל ____.', a: 'נהיה גבוה יותר', x: ['נוטה הצידה', 'משנה את הצבע', 'מצפצף בלילה', 'שוקע באדמה', 'נסגר בצהריים'] },
  { q: 'בעיירה טלקיטנה שבאלסקה כיהן במשך שנים ראש עיר של כבוד שהיה ____.', a: 'חתול', x: ['דוב', 'איש שלג', 'ילד בן שש', 'כלב מזחלות', 'תוכי'] },
  { q: 'בגן החיות של אדינבורו חי פינגווין שהוא גם ____.', a: 'גנרל בצבא נורווגיה', x: ['שופט כדורגל', 'מנצח תזמורת', 'שוטר תנועה', 'סופר ילדים', 'שגריר של אנטארקטיקה'] },
  { q: 'עצלן מסוגל ____ זמן רב יותר מדולפין.', a: 'לעצור את הנשימה', x: ['לצחוק', 'להישאר ער', 'לעמוד על הראש', 'לזכור פרצופים', 'לצום'] },
  { q: 'האסטרונאוטים השאירו על הירח עשרות שקיות של ____.', a: 'קקי', x: ['במבה', 'גרביים', 'חול מהים', 'מכתבים', 'זרעי עגבניות'] },
  { q: 'חלק מהאפר של האיש שעיצב את הקופסה של צ׳יפס פרינגלס נקבר בתוך ____.', a: 'קופסת פרינגלס', x: ['שק תפוחי אדמה', 'מגרש טניס', 'כספת', 'פירמידה קטנה', 'מפעל לחטיפים'] },
  { q: 'טכנולוגיית הבלוטות׳ קרויה על שם ____.', a: 'מלך ויקינגי', x: ['כלב של מהנדס', 'רופא שיניים', 'לווייתן כחול', 'שיר של הביטלס', 'פטריית יער'] },
  { q: 'החברה שמייצרת הכי הרבה ____ בעולם היא לגו.', a: 'צמיגים', x: ['כפתורים', 'בקבוקים', 'כיסאות', 'דלתות', 'מברשות שיניים'] },
  { q: 'אוניברסיטת אוקספורד עתיקה יותר מ____.', a: 'האימפריה האצטקית', x: ['הכותל המערבי', 'מגדל פיזה והפיצה ביחד', 'החומה הסינית', 'האותיות באנגלית', 'הקולוסיאום'] },
  { q: 'מתחת לפרווה הלבנה, העור של דוב הקוטב הוא בצבע ____.', a: 'שחור', x: ['ורוד', 'כחול', 'צהוב', 'לבן עם נקודות', 'אפור'] },
  { q: 'להיפופוטם יש קרם הגנה טבעי: הוא מפריש נוזל בצבע ____.', a: 'אדום', x: ['ירוק', 'לבן', 'סגול', 'זהב', 'כחול'] },
  { q: 'פרפרים טועמים את האוכל שלהם בעזרת ____.', a: 'הרגליים', x: ['הכנפיים', 'העיניים', 'הבטן', 'הזנב', 'האוזניים'] },
  { q: 'עורבים מסוגלים לזכור במשך שנים ____.', a: 'פרצופים של אנשים', x: ['שירים שלמים', 'מספרי טלפון', 'חלומות', 'ימי הולדת', 'מחירים של גרעינים'] },
  { q: 'הגזרים הראשונים שבני אדם גידלו היו בצבע ____.', a: 'סגול', x: ['כחול', 'שחור', 'ירוק', 'ורוד', 'אדום'] },
  { q: 'קליאופטרה חיה קרוב יותר לזמן של המצאת ____ מאשר לזמן של בניית הפירמידה הגדולה.', a: 'הסמארטפון', x: ['הגלגל', 'המראה', 'האש', 'הסבון', 'הלחם'] },
  { q: 'בשפה הסקוטית יש יותר מ־400 מילים ל____.', a: 'שלג', x: ['כבשה', 'גשם', 'תפוח אדמה', 'חצאית', 'עייפות'] },
  { q: 'בסינגפור אסור למכור ____.', a: 'מסטיק', x: ['בלונים', 'משרוקיות', 'גרעינים', 'אקדחי מים', 'כפכפים'] },
  { q: 'בפינלנד נערכת אליפות העולם בנשיאת נשים. הפרס הוא ____ לפי המשקל של האישה.', a: 'בירה', x: ['דגים מעושנים', 'שוקולד', 'עצי הסקה', 'תפוחי אדמה', 'זהב'] },
  { q: 'בכל שנה באנגליה עשרות אנשים מתגלגלים במורד גבעה תלולה בעקבות ____.', a: 'גלגל גבינה', x: ['כבשה בורחת', 'חבית תה', 'כדור ענק', 'עגלת תינוק', 'דלעת'] },
  { q: 'בעיירה בוניול שבספרד נפגשים אלפי אנשים פעם בשנה וזורקים זה על זה ____.', a: 'עגבניות', x: ['ביצים', 'קמח', 'תפוזים', 'גרביים', 'קצפת'] },
  { q: 'בעיר לופבורי שבתאילנד עורכים פעם בשנה סעודת ענק לכבוד ____.', a: 'הקופים', x: ['הפילים', 'הסבתות', 'היתושים', 'התרנגולים', 'הירח'] },
  { q: 'אחרי תקופה ארוכה בחלל, אסטרונאוטים נהיים ____.', a: 'גבוהים יותר', x: ['קירחים', 'מנומשים', 'צעירים יותר', 'רעבים פחות', 'ג׳ינג׳ים'] },
  { q: 'על כוכב הלכת נוגה, יום אחד נמשך יותר מ____.', a: 'שנה שלמה', x: ['אלף שנה', 'שיעור היסטוריה', 'חיים של צב', 'יובל', 'טיסה לירח'] },
  { q: 'אילו היה לנו אמבט גדול מספיק, כוכב הלכת שבתאי היה ____.', a: 'צף בתוכו', x: ['מתמוסס בתוכו', 'מרתיח את המים', 'צובע את המים', 'שוקע כמו אבן', 'עושה בועות'] },
  { q: 'לדואר ישראל מגיעים בכל שנה מאות מכתבים שממוענים אל ____.', a: 'אלוהים', x: ['דוד המלך', 'הרצל', 'סבתא', 'הקיפוד מהשכונה', 'ראש הממשלה הבא'] },
  { q: 'בשנת 1952 הציעו לאלברט איינשטיין להיות ____, והוא סירב בנימוס.', a: 'נשיא מדינת ישראל', x: ['שחקן בהוליווד', 'מאמן כדורגל', 'מלך שוודיה', 'המורה של המלכה', 'אסטרונאוט'] },
  { q: 'דולפינים קוראים זה לזה ____.', a: 'בשמות', x: ['רק בלילה', 'בשפת סימנים', 'בנשיפות בועות', 'באור', 'מהצד השני של האוקיינוס'] },
  { q: 'חוקרים גילו שעכברושים צוחקים כש____.', a: 'מדגדגים אותם', x: ['רואים חתול נופל', 'נגמרת הגבינה', 'יורד גשם', 'שומעים כינור', 'מישהו מפליץ'] },
  { q: 'חוקרים גילו שעיזים מעדרים שונים מדברות ____.', a: 'במבטאים שונים', x: ['רק עם חברות', 'מתוך שינה', 'בחרוזים', 'אל הירח', 'אל עצמן'] },
  { q: 'הלב של השרימפס נמצא ב____.', a: 'ראש', x: ['זנב', 'רגל', 'ביצה', 'מחושים', 'גב'] },
  { q: 'רעיון המיקרוגל נולד אחרי ש____ נמס בכיס של מהנדס.', a: 'חטיף שוקולד', x: ['מסטיק', 'נר', 'קרמבו', 'סבון', 'גלידה'] },
  { q: 'את הארטיק המציא בטעות, בשנת 1905, ____.', a: 'ילד בן 11', x: ['רופא שיניים', 'מלך נורווגיה', 'דייג', 'שומר במקרר', 'מורה להתעמלות'] },
  { q: 'הירק הראשון שגידלו בחלל היה ____.', a: 'תפוח אדמה', x: ['מלפפון', 'בצל', 'חסה', 'צנונית', 'ברוקולי'] },
  { q: 'הפריסבי נולד כשסטודנטים זרקו זה לזה ____.', a: 'תבניות ריקות של פאי', x: ['צלחות מהמטבח', 'כובעים', 'תקליטים', 'מכסים של סירים', 'פיצות'] },
  { q: 'ניילון פצפצים הומצא במקור בתור ____.', a: 'טפט לקיר', x: ['מעיל גשם', 'מזרן לתינוקות', 'צעצוע לחתולים', 'כובע ים', 'וילון למקלחת'] },
  { q: 'הפליי־דו, הבצק לילדים, היה במקור חומר ל____.', a: 'ניקוי טפטים', x: ['סתימת חורים בשיניים', 'איטום סירות', 'הדבקת נעליים', 'לכידת זבובים', 'אפיית עוגות'] },
  { q: 'קנגורו לא מצליח ____.', a: 'ללכת אחורה', x: ['לשבת', 'לפהק', 'לשחות', 'להזיע', 'לישון על הצד'] },
  { q: 'יש צבים שמסוגלים לנשום דרך ____.', a: 'הישבן', x: ['השריון', 'הרגליים', 'העיניים', 'האוזניים', 'הציפורניים'] },
  { q: 'לחילזון פשוט מהגינה יש אלפי ____.', a: 'שיניים', x: ['עיניים', 'רגליים', 'ילדים', 'שערות', 'לבבות'] },
  { q: 'רוב ה____ שחיים חופשי באנגליה שייכים, לפי החוק, למלך.', a: 'ברבורים', x: ['סנאים', 'שועלים', 'סוסים', 'יונים', 'קיפודים'] },
  { q: 'ביפן מגדלים אבטיחים מרובעים, והם משמשים בעיקר ____.', a: 'לקישוט', x: ['כשרפרף', 'לסלט מלכותי', 'לתחרויות גלגול', 'למיץ לתינוקות', 'לבניית קירות'] },
];
},
function (module, require) {
'use strict';
// עפים מהמגש: bump everyone off a shrinking tray. Last snack standing wins the round.
const { Game, rand } = require(2);
const R0 = 100, RAD = 8.5, ACC = 250, DRAG = 2.5, DASH = 115, COOL = 1500, ROUNDS = 3, ROUND_MS = 50000;
const PRIZE = [40, 25, 18, 13, 10, 8, 6, 5, 4, 3];
const r2 = x => Math.round(x * 100) / 100;

class Tray extends Game {
  start() { this.round = 0; this.b = []; this.newRound(); }
  newRound() {
    this.round++;
    const list = this.ps.filter(p => !p.out && (p.bot || p.conn)), n = list.length;
    if (n < 2) return this.room.finish();
    const turn = rand(0, 6.28);
    this.b = list.map((p, i) => {
      const a = turn + i / n * Math.PI * 2;
      return { p, x: Math.cos(a) * 58, y: Math.sin(a) * 58, vx: 0, vy: 0, sx: 0, sy: 0, f: Math.cos(a) > 0 ? -1 : 1, ang: a + Math.PI, up: true, dashAt: -9999, dashing: 0, hot: 0, hit: null, hitAt: 0, kos: 0, place: 0 };
    });
    this.r = R0; this.chili = null; this.gains = null; this.winners = null;
    this.phase('ready', 3000, () => {
      this.phase('fight', ROUND_MS, () => this.endRound());
      this.t0 = this.room.time; this.room.fx('go');
      this.room.after(rand(6000, 9000), () => this.spawn());
      this.bots(p => this.think(p));
    });
  }
  spawn() {
    if (this.ph !== 'fight') return;
    const a = rand(0, 6.28), d = Math.random() * this.r * 0.5;
    this.chili = { x: Math.cos(a) * d, y: Math.sin(a) * d }; this.room.fx('chili');
    this.room.after(rand(11000, 15000), () => this.spawn());
  }
  of(p) { return this.b.find(a => a.p === p); }
  think(p) {
    if (this.ph !== 'fight') return;
    const a = this.of(p);
    if (a && a.up) {
      const dist = o => Math.hypot(o.x - a.x, o.y - a.y);
      const foe = this.b.filter(o => o !== a && o.up).sort((m, n) => dist(m) - dist(n))[0];
      let tx = -a.x, ty = -a.y;                       // by default, back to the middle
      if (Math.hypot(a.x, a.y) < this.r * 0.68) {
        const t = this.chili && Math.random() < 0.7 ? this.chili : foe;
        if (t) { tx = t.x - a.x; ty = t.y - a.y; }
        if (t === foe && foe && dist(foe) < 34 && Math.random() < 0.3) this.dash(a, Math.atan2(ty, tx));
      }
      const l = Math.hypot(tx, ty) || 1, w = rand(-0.45, 0.45), k = 0.75;
      a.sx = (tx * Math.cos(w) - ty * Math.sin(w)) / l * k; a.sy = (tx * Math.sin(w) + ty * Math.cos(w)) / l * k;
    }
    this.room.after(rand(220, 400), () => this.think(p));
  }
  dash(a, ang) {
    if (!a.up || this.ph !== 'fight' || this.room.time - a.dashAt < COOL) return;
    a.dashAt = this.room.time; a.dashing = 0.28;
    if (ang == null) ang = Math.hypot(a.sx, a.sy) > 0.15 ? Math.atan2(a.sy, a.sx) : a.ang;
    a.vx += Math.cos(ang) * DASH; a.vy += Math.sin(ang) * DASH;
    this.room.fx('dash', { id: a.p.id });
  }
  input(p, m) {
    const a = this.of(p); if (!a) return;
    if (m.t === 'stick') {
      let x = +m.x || 0, y = +m.y || 0; const l = Math.hypot(x, y);
      if (!isFinite(l)) return;
      if (l > 1) { x /= l; y /= l; }
      a.sx = x; a.sy = y;
    } else if (m.t === 'dash') this.dash(a);
  }
  drop(p) { const a = this.of(p); if (!a) return; a.sx = a.sy = 0; if (p.out && a.up && this.ph === 'fight') this.fall(a); }
  tick(ms) {
    let dt = ms / 1000;
    while (dt > 0 && this.ph === 'fight') { const h = Math.min(dt, 1 / 60); this.sim(h); dt -= h; }
  }
  rad(a) { return a.hot > this.room.time ? RAD * 1.4 : RAD; }
  sim(h) {
    const t = this.room.time;
    this.r = R0 - Math.max(0, Math.min(1, ((t - this.t0) / 1000 - 8) / 34)) * 64;
    const up = this.b.filter(a => a.up), k = Math.exp(-DRAG * h);
    for (const a of up) {
      a.vx = (a.vx + a.sx * ACC * h) * k; a.vy = (a.vy + a.sy * ACC * h) * k;
      a.x += a.vx * h; a.y += a.vy * h; a.dashing = Math.max(0, a.dashing - h);
      if (Math.hypot(a.sx, a.sy) > 0.15) { a.ang = Math.atan2(a.sy, a.sx); if (Math.abs(a.sx) > 0.12) a.f = a.sx < 0 ? -1 : 1; }
      if (this.chili && Math.hypot(a.x - this.chili.x, a.y - this.chili.y) < this.rad(a) + 6) {
        this.chili = null; a.hot = t + 7000; this.room.fx('hot', { id: a.p.id }); this.room.buzz(a.p, [40, 30, 40, 30, 40]);
      }
    }
    for (let i = 0; i < up.length; i++) for (let j = i + 1; j < up.length; j++) this.collide(up[i], up[j], t);
    for (const a of up) if (this.ph === 'fight' && Math.hypot(a.x, a.y) > this.r + 2.5) this.fall(a);
  }
  collide(a, b, t) {
    let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
    const min = this.rad(a) + this.rad(b);
    if (d >= min) return;
    if (d < 0.001) { dx = 1; dy = 0; d = 1; }
    const nx = dx / d, ny = dy / d, ma = a.hot > t ? 2.6 : 1, mb = b.hot > t ? 2.6 : 1, over = min - d;
    a.x -= nx * over * mb / (ma + mb); a.y -= ny * over * mb / (ma + mb);
    b.x += nx * over * ma / (ma + mb); b.y += ny * over * ma / (ma + mb);
    const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (rel <= 0) return;
    // A dash lands harder on the one who was hit.
    const imp = rel * 1.75 / (1 / ma + 1 / mb);
    const ka = b.dashing && !a.dashing ? 1.5 : 1, kb = a.dashing && !b.dashing ? 1.5 : 1;
    a.vx -= nx * imp / ma * ka; a.vy -= ny * imp / ma * ka;
    b.vx += nx * imp / mb * kb; b.vy += ny * imp / mb * kb;
    a.hit = b; b.hit = a; a.hitAt = b.hitAt = t;
    if (rel > 32) {
      this.room.fx('bump', { x: r2((a.x + b.x) / 2), y: r2((a.y + b.y) / 2), p: r2(Math.min(1, rel / 140)) });
      this.room.buzz(a.p, 30); this.room.buzz(b.p, 30);
    }
  }
  fall(a) {
    a.place = this.b.filter(o => o.up).length; a.up = false;
    this.room.stat(a.p, 'falls');
    let by = null;
    if (a.hit && this.room.time - a.hitAt < 2600) { by = a.hit; by.kos++; this.room.stat(by.p, 'ko'); }
    this.room.fx('fall', { id: a.p.id, by: by && by.p.id, x: r2(a.x), y: r2(a.y) }); this.room.buzz(a.p, [200, 60, 300]);
    if (this.b.filter(o => o.up).length <= 1) this.endRound();
  }
  endRound() {
    if (this.ph !== 'fight') return;
    this.chili = null;
    const up = this.b.filter(a => a.up);
    up.forEach(a => { a.place = 1; });
    this.gains = this.b.map(a => { const g = PRIZE[a.place - 1] + a.kos * 5; this.room.award(a.p, g); return { id: a.p.id, g, kos: a.kos }; });
    this.winners = up.map(a => a.p.id);
    this.room.fx('end');
    this.phase('won', 5200, () => this.round < ROUNDS ? this.newRound() : this.room.finish());
  }
  snap() {
    const t = this.room.time;
    return { r: r2(this.r), c: this.chili && [r2(this.chili.x), r2(this.chili.y)], b: this.b.map(a => [r2(a.x), r2(a.y), a.f, a.up ? 1 : 0, a.hot > t ? 1 : 0, a.dashing > 0 ? 1 : 0, r2(Math.hypot(a.vx, a.vy))]) };
  }
  tv() { return { ph: this.ph, round: this.round, rounds: ROUNDS, ids: this.b.map(a => a.p.id), gains: this.gains, winners: this.winners }; }
  phone(p) {
    const a = this.of(p);
    if (!a) return { k: 'wait', title: 'רגע, המגש מלא', sub: 'תיכנסו בסיבוב הבא' };
    if (this.ph === 'won') return { k: 'result', title: a.place === 1 ? 'נשארתם על המגש!' : `סיימתם במקום ${a.place}`, pts: this.gains.find(g => g.id === p.id).g };
    if (!a.up) return { k: 'wait', title: 'נפלתם מהמגש!', sub: 'עכשיו אתם פירורים. נתראה בסיבוב הבא', face: 'sad' };
    return { k: 'stick', ready: this.ph === 'ready', cool: COOL, hot: a.hot > this.room.time, r: this.round };
  }
}
Tray.min = 2;
module.exports = Tray;
},
function (module, require) {
'use strict';
// מי הכי: secret votes about the people in the room. Points for thinking like the majority.
const { Game, pick, rand } = require(2);
const LIST = require(10);
const ROUNDS = 5;

class Who extends Game {
  start() { this.qs = this.room.deal('who', LIST, ROUNDS); this.n = -1; this.next(); }
  next() {
    if (++this.n >= ROUNDS) return this.room.finish();
    this.votes = new Map(); this.top = null;
    this.list = this.ps.filter(p => !p.out);
    this.phase('vote', 30000, () => this.reveal());
    this.bots(p => this.room.after(rand(2000, 7000), () => { if (this.ph === 'vote') { this.votes.set(p, pick(this.list)); this.check(); } }));
  }
  check() { if (this.ph === 'vote' && !this.waiting(p => this.votes.has(p)).length) this.reveal(); }
  input(p, m) {
    if (this.ph !== 'vote' || m.t !== 'person' || this.votes.has(p)) return;
    const q = this.list.find(x => x.id === m.id && !x.out);
    if (!q) return;
    this.votes.set(p, q); this.room.fx('voted', { id: p.id }); this.check();
  }
  reveal() {
    const n = new Map();
    for (const [p, q] of this.votes) if (!p.out && !q.out) n.set(q, (n.get(q) || 0) + 1);
    const max = Math.max(0, ...n.values());
    this.top = max ? [...n.keys()].filter(q => n.get(q) === max) : [];
    this.gain = new Map();
    const give = (p, g) => { this.room.award(p, g); this.gain.set(p, (this.gain.get(p) || 0) + g); };
    // When every vote went to someone else there is no majority to agree with.
    this.agree = max > 1;
    if (this.agree) for (const [p, q] of this.votes) if (this.top.includes(q)) give(p, 20);
    for (const q of this.top) give(q, 10);
    for (const [q, c] of n) this.room.stat(q, 'votes', c);
    this.room.fx('who', { n: this.votes.size });
    this.phase('reveal', 8000, () => this.next());
  }
  tv() {
    const v = { ph: this.ph, q: this.qs[this.n], n: this.n + 1, of: ROUNDS, crew: this.list.map(p => p.id), done: [...this.votes.keys()].map(p => p.id) };
    if (this.ph === 'reveal') { v.votes = [...this.votes].map(([p, q]) => [p.id, q.id]); v.top = this.top.map(p => p.id); v.agree = this.agree; }
    return v;
  }
  phone(p) {
    if (this.ph === 'vote') {
      if (this.votes.has(p)) return { k: 'wait', title: 'ההצבעה נקלטה', sub: 'סבתא לא תגלה. אולי' };
      return { k: 'people', title: this.qs[this.n], list: this.list.filter(q => !q.out).map(q => ({ id: q.id, name: q.name, ch: q.ch, me: q === p })) };
    }
    const g = this.gain.get(p) || 0, star = this.top.includes(p);
    return { k: 'result', title: star ? 'בחרו בכם!' : g ? 'חשבתם כמו כולם' : 'יש לכם דעה משלכם', pts: g };
  }
}
Who.min = 3;
module.exports = Who;
},
function (module, require) {
'use strict';
// "Who is most likely to...". Kept kind: things people laugh about, nothing that hurts.
module.exports = [
  'מי הכי צפוי שיירדם באמצע סרט?',
  'מי ישרוד הכי הרבה זמן על אי בודד?',
  'מי יישבר ראשון בלי טלפון?',
  'מי ישרוף אפילו קורנפלקס?',
  'מי יגיד ״אני כבר בדרך״ מתוך המיטה?',
  'מי יאכל את הפרוסה האחרונה בלי לשאול?',
  'מי הכי צפוי לזכות בתוכנית בישול?',
  'מי יתחיל לרקוד ראשון בחתונה?',
  'מי יתחיל לדבר עם חתול ברחוב?',
  'מי ישכח את הסיבה שבגללה נכנס לחדר?',
  'מי יבכה בסרט מצויר?',
  'מי יהיה ראש הממשלה?',
  'מי יחזור מהסופר עם הכול חוץ ממה שביקשו?',
  'מי ינצח דוב בתחרות בהייה?',
  'מי הכי צפוי להפוך למפורסם?',
  'מי ימציא תירוץ הכי טוב לשיעורי בית?',
  'מי יצחק ברגע הכי לא מתאים?',
  'מי יעביר את הלילה במשחק אחד?',
  'מי יתעורר ראשון בטיול?',
  'מי ייקח חמישה מעילים לטיול של יום?',
  'מי ישאל בטיול ״מתי מגיעים?״ כל שתי דקות?',
  'מי יידע את כל המילים של כל השירים?',
  'מי ישיר הכי חזק והכי לא בטון?',
  'מי יגדל בבית עשרה כלבים?',
  'מי יסתבך עם שלט של מזגן?',
  'מי יצא מהבית עם נעליים לא תואמות?',
  'מי יפתח דוכן פלאפל ויצליח?',
  'מי יטוס ראשון למאדים?',
  'מי יחזור ממאדים כי שכח מטען?',
  'מי יספר את אותה בדיחה שלוש פעמים?',
  'מי ינצח את סבתא בשש־בש?',
  'מי יגיד ״רק עוד חמש דקות״ במשך שעה?',
  'מי יישלח לקנות חלב ויחזור עם אופניים?',
  'מי יפחד ממקק יותר מכולם?',
  'מי יציל את כולם ממקק?',
  'מי ישמור סוד עד הסוף?',
  'מי יגלה את הסוד תוך דקה?',
  'מי הכי צפוי ללכת לאיבוד עם מפה ביד?',
  'מי יתווכח עם הניווט באוטו?',
  'מי ינצח בתחרות אכילת אבטיח?',
  'מי יקום בלילה לאכול מהמקרר?',
  'מי יכתוב ספר על החיים של עצמו?',
  'מי ישלח הודעה לאדם הלא נכון?',
  'מי ישלח הודעה קולית של שבע דקות?',
  'מי יגיד שלום למישהו שבכלל לא נופף אליו?',
  'מי ידחוף דלת שכתוב עליה ״משוך״?',
  'מי יצליח לשבור משהו שאי אפשר לשבור?',
  'מי יתקן הכול עם נייר דבק?',
  'מי יעבור את הגיל מאה ועדיין ירקוד?',
  'מי יהיה המורה הכי קשוח?',
  'מי יהיה המורה הכי מצחיק?',
  'מי יחליף איתכם את הצלחת אם לא טעים לכם?',
  'מי יגיע למסיבת הפתעה ויקלקל את ההפתעה?',
  'מי יתאמן פעם אחת ויצלם את זה שבע פעמים?',
  'מי ייתן הכי הרבה אוכל לאורחים?',
  'מי יעשה פיג׳מה גם ביום שישי בצהריים?',
  'מי ימצא עשרים שקל במעיל ישן?',
  'מי יסיים את כל הגרעינים לפני שהמשחק התחיל?',
  'מי יחזיק הכי הרבה זמן בלי לדבר?',
  'מי ידבר גם כשאף אחד לא מקשיב?',
];
},
function (module, require) {
'use strict';
// ציור על המקרר: everyone draws something silly, the others guess what on earth it is.
const Bluff = require(6);
const { shuffle } = require(2);
const LIST = require(12);
const MAX_NUMS = 9000, MAX_STROKES = 400, COLORS = 7;

class Fridge extends Bluff {
  start() {
    const artists = this.ps.filter(p => !p.bot);
    const deal = this.room.deal('fridge', LIST, artists.length);
    this.art = new Map(artists.map((p, i) => [p, { p, what: deal[i], strokes: [], nums: 0, done: false }]));
    this.ph = 'draw';
    this.phase('draw', 100000, () => this.hang());
  }
  check() {
    if (this.ph === 'draw') { if (!this.waiting(p => p.bot || this.art.get(p).done).length) this.hang(); }
    else super.check();
  }
  input(p, m) {
    const a = this.art.get(p);
    if (this.ph !== 'draw') return super.input(p, m);
    if (!a || a.done) return;
    if (m.t === 'stroke' && Array.isArray(m.p)) {
      const pts = m.p.slice(0, 1200).map(v => Math.max(0, Math.min(1000, Math.round(+v) || 0)));
      if (pts.length & 1) pts.pop();
      if (pts.length < 2 || a.strokes.length >= MAX_STROKES || a.nums + pts.length > MAX_NUMS) return;
      a.nums += pts.length; a.strokes.push({ c: Math.max(0, Math.min(COLORS - 1, m.c | 0)), w: m.w === 2 ? 2 : 1, p: pts });
    } else if (m.t === 'undo') { const s = a.strokes.pop(); if (s) a.nums -= s.p.length; }
    else if (m.t === 'wipe') { a.strokes = []; a.nums = 0; }
    else if (m.t === 'strokes?') { if (p.conn) p.conn.send(JSON.stringify({ t: 'strokes', list: a.strokes })); }
    else if (m.t === 'done' && a.strokes.length) { a.done = true; this.room.fx('wrote', { id: p.id }); this.check(); }
  }
  hang() {
    this.show = shuffle([...this.art.values()].filter(a => a.strokes.length));
    this.n = -1;
    if (!this.show.length) return this.room.finish();
    this.after();
  }
  after() {
    this.n++;
    while (this.n < this.show.length && this.show[this.n].p.out) this.n++;
    if (this.n >= this.show.length) { this.crew = []; return this.phase('gallery', 9000, () => this.room.finish()); }
    const a = this.show[this.n];
    // Fake titles come from prompts nobody got, so they never spoil another drawing.
    const mine = new Set([...this.art.values()].map(x => x.what));
    this.ask({ truth: a.what, house: shuffle(LIST.filter(s => !mine.has(s))).slice(0, 12), artist: a.p, writeMs: 45000, voteMs: 30000, same: 'וואו, זה בדיוק הציור! עכשיו תמציאו שם מטעה' });
  }
  prize(s) {
    // With more players there are more drawings, so each one is worth a little less.
    const n = Math.max(3, this.show.length), right = Math.max(10, Math.round(80 / n / 5) * 5), half = Math.max(5, Math.round(right / 2 / 5) * 5);
    if (s.truth) {
      s.who.forEach(p => this.room.award(p, right));
      if (s.who.length) { this.room.award(this.cfg.artist, half * s.who.length); this.room.stat(this.cfg.artist, 'artist', s.who.length); }
    } else s.by.forEach(p => this.room.award(p, half * s.who.length));
  }
  tv() {
    const pic = a => ({ id: a.p.id, strokes: a.strokes });
    if (this.ph === 'draw') return { ph: 'draw', crew: [...this.art.keys()].map(p => p.id), done: [...this.art.values()].filter(a => a.done).map(a => a.p.id) };
    if (this.ph === 'gallery') return { ph: 'gallery', pics: this.show.map(a => Object.assign(pic(a), { what: a.what })) };
    const last = this.ph === 'reveal' && this.steps[this.step].truth;
    return Object.assign(this.tvBluff(), { pic: pic(this.show[this.n]), n: this.n + 1, of: this.show.length, truth: last ? this.cfg.truth : undefined });
  }
  phone(p) {
    const a = this.art.get(p);
    if (this.ph === 'draw') {
      if (!a) return { k: 'wait' };
      return a.done ? { k: 'wait', title: 'הציור תלוי על המקרר', sub: 'מחכים ששאר הציירים יסיימו' } : { k: 'draw', what: a.what };
    }
    if (this.ph === 'gallery') return { k: 'wait', title: 'איזו תערוכה!', sub: 'סבתא לא תוריד את זה מהמקרר לעולם', face: 'win' };
    if (this.cfg.artist === p) {
      if (this.ph === 'reveal' && this.steps[this.step].truth) return { k: 'result', title: this.won.get(p) ? 'זיהו את הציור שלכם!' : 'אף אחד לא זיהה', pts: this.won.get(p) || 0 };
      return { k: 'wait', title: 'זה הציור שלכם!', sub: 'פנים חתומות. לא לגלות כלום', face: 'win' };
    }
    return this.phoneBluff(p, { write: { title: 'מה רואים בציור? תמציאו שם מטעה', prompt: '', btn: 'לשלוח', help: 'סבתא, תני לי רעיון' }, vote: 'מה באמת ביקשו לצייר?' });
  }
}
Fridge.min = 3;
module.exports = Fridge;
},
function (module, require) {
'use strict';
// Things to draw. Each one also serves as a fake title for other drawings.
module.exports = [
  'סבתא על גלגשת', 'פלאפל שמפחד מחומוס', 'חתול שנוהג באוטובוס', 'עננים שיורד מהם שוקו', 'פיל במקלחת',
  'דינוזאור בתור לרופא', 'מקרר שבורח מהבית', 'דג שלומד לרכוב על אופניים', 'קקטוס שרוצה חיבוק', 'ג׳ירפה עם צעיף ארוך',
  'פיצה מעופפת', 'מורה שהיא רובוט', 'תינוק ענק בעיר', 'כלב שמטייל עם הבעלים ברצועה', 'גלידה ביום הכי חם',
  'אבטיח עם רגליים', 'שודד של עוגיות', 'פינגווין במדבר', 'בית על כפות רגליים', 'נמלה שמרימה מכונית',
  'חייזר קונה פיתה', 'סבא ישן על נדנדה', 'תרנגולת על הירח', 'מלפפון חמוץ מאוהב', 'לוויתן בבריכה של הילדים',
  'ינשוף שנרדם בלילה', 'שמש עם משקפי שמש', 'נעל שרודפת אחרי מקק', 'קוף מספרה', 'זברה עם נקודות',
  'רוח רפאים שמפחדת מהחושך', 'תחרות ריצה של חלזונות', 'מפלצת מתחת למיטה עם כרית', 'דוב בחליפה', 'סנדוויץ׳ גבוה כמו בניין',
  'מזגן שמשתעל', 'תמנון מנגן בתופים', 'סופגנייה שמתפוצצת', 'ברווז עם כתר', 'שוטר שעוצר עגלה של סופר',
  'עץ שצומחים עליו גרביים', 'פרה על רולרבליידס', 'מטרייה הפוכה מלאה דגים', 'שן שבורחת מרופא שיניים', 'ארנב שמוציא קוסם מכובע',
  'טלוויזיה שצופה באנשים', 'כדורגל שבועט בשחקן', 'גמל בתוך אוטו קטן', 'ביצה שעוד לא החליטה', 'עכבר שמפחיד חתול',
  'בננה במעיל גשם', 'נהג מונית שהוא צב', 'איש שלג על החוף', 'תוכי שמדבר בטלפון', 'כריש אצל הספר',
  'סיר שרוקד', 'מדרגות שלא נגמרות', 'קיפוד מפוצץ בלונים', 'מכונת כביסה אוכלת גרביים', 'סוס שרוכב על אדם',
  'חללית בצורת בורקס', 'אריה עם צמות', 'עוגת יום הולדת עצובה', 'יתוש ענק', 'חתונה של כפית ומזלג',
  'רמזור מבולבל', 'פסל שמתגרד', 'צפרדע עם שפתון', 'כיסא שמתחבא', 'הר געש של קטשופ',
  'סבתא מרימה משקולות', 'דרקון שמדליק נרות', 'כבשה בלי צמר', 'עכביש סורג סוודר', 'שלולית עם סנפיר',
  'דלת שלא רוצה להיפתח', 'קסם שהשתבש', 'ילד עם שיער של ספגטי', 'נחש שעשה קשר', 'תפוח אדמה על ספה',
];
}], got = [];
function need(i) { if (!got[i]) { got[i] = { exports: {} }; defs[i](got[i], need); } return got[i].exports; }
return need(0).Table;
})();
