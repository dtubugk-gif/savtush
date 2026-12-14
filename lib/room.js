'use strict';
// The party: who is here, which game is on, and what every screen should show.
// All times are in room time (ms). Room time stops while the party is paused.
const { clean, hex, pick, shuffle } = require('./base');

const GAMES = {
  fish: require('./games/fish'),
  eye: require('./games/eye'),
  tales: require('./games/tales'),
  tray: require('./games/tray'),
  who: require('./games/who'),
  fridge: require('./games/fridge'),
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
