'use strict';
// סיפורי סבתא: Grandma tells a true story with a missing word. Make up a believable lie.
const Bluff = require('../bluff');
const LIST = require('../../content/tales');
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
