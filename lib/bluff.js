'use strict';
// Shared by "סיפורי סבתא" and "ציור על המקרר":
// everybody invents a fake answer, everybody looks for the real one, then the reveal.
const { Game, clean, norm, pick, rand, shuffle } = require('./base');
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
