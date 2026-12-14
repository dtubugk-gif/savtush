'use strict';
// One table = one party with its own code. Lives in the TV page: runs the clock and talks to the screens.
// Knows nothing about the network: it is fed connections { send, close }.
const { Room } = require('./room');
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
