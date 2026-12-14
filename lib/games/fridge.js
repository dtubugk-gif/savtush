'use strict';
// ציור על המקרר: everyone draws something silly, the others guess what on earth it is.
const Bluff = require('../bluff');
const { shuffle } = require('../base');
const LIST = require('../../content/fridge');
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
