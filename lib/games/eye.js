'use strict';
// לפי העין: five kitchen estimates. Everything is generated, so it never repeats.
const { Game, int, rand, shuffle } = require('../base');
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
