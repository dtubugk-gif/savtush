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
