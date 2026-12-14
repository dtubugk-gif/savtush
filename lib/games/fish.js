'use strict';
// דג מלוח: run while Grandma counts, freeze when she turns around.
const { Game, rand } = require('../base');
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
