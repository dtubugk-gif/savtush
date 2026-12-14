'use strict';
// מי הכי: secret votes about the people in the room. Points for thinking like the majority.
const { Game, pick, rand } = require('../base');
const LIST = require('../../content/who');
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
