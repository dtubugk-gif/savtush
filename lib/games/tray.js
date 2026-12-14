'use strict';
// עפים מהמגש: bump everyone off a shrinking tray. Last snack standing wins the round.
const { Game, rand } = require('../base');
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
