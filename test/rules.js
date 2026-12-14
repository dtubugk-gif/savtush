'use strict';
// Plays whole parties in fast-forward with fake phones and checks the rules. Run: node test/rules.js
const assert = require('assert');
const { Room, ORDER } = require('../lib/room');
const { norm } = require('../lib/base');

let failed = 0;
const test = (name, fn) => { try { fn(); console.log('ok  ', name); } catch (e) { failed++; console.log('FAIL', name, '\n', e.stack); } };
const R = Math.random;

class Phone {
  constructor(room, name, ch, smart) {
    this.room = room; this.open = true; this.msgs = []; this.smart = smart;
    const r = room.join(this, { name, ch }); if (r.err) throw new Error(r.err);
    this.p = r.ok; this.kinds = new Set();
  }
  send(s) { const m = JSON.parse(s); if (m.t === 'v') { this.v = m.v; this.fresh = true; } else this.msgs.push(m); }
  close() {}
  say(m) { this.room.input(this.p, m); }
  act() {                                  // behave like a person holding the phone
    const v = this.v; if (!v) return;
    const g = v.g; if (g) this.kinds.add(v.game + ':' + g.k);
    if (v.me.vip && ['intro', 'scores'].includes(v.stage) && R() < 0.02) this.say({ t: 'vip', a: 'go', k: v.key });
    if (!g) return;
    if (g.k === 'hold') this.say({ t: 'hold', on: this.room.game.mode === 'count' && this.room.game.word < 2 });
    if (g.k === 'stick' && R() < 0.1) { const a = R() * 6.28; this.say({ t: 'stick', x: Math.cos(a), y: Math.sin(a) }); if (R() < 0.3) this.say({ t: 'dash' }); }
    if (R() > 0.03) return;
    if (g.k === 'text') this.say({ t: 'text', s: 'שקר ' + Math.floor(R() * 999) });
    if (g.k === 'choices') { const o = g.opts.filter(x => !x.mine); this.say({ t: 'choose', i: o[Math.floor(R() * o.length)].i }); }
    if (g.k === 'people') this.say({ t: 'person', id: g.list[Math.floor(R() * g.list.length)].id });
    if (g.k === 'slider') this.say({ t: 'num', v: g.min + R() * (g.max - g.min) });
    if (g.k === 'draw') { this.say({ t: 'stroke', c: 1, w: 1, p: [1, 1, 500, 500] }); if (R() < 0.3) this.say({ t: 'done' }); }
  }
}
const tv = room => { const c = { got: [], send(s) { const m = JSON.parse(s); this.got.push(m.t === 'v' ? m.v.screen + ':' + (m.v.g ? m.v.game + ':' + m.v.g.ph : '') : m.t === 'fx' ? 'fx:' + m.n : m.t); if (m.t === 'v') this.v = m.v; } }; room.tvs.add(c); return c; };
function run(room, phones, until, maxMin) {
  for (let t = 0; t < (maxMin || 60) * 60000; t += 33) { room.step(33); phones.forEach(p => p.p.conn && p.act()); if (until()) return t; }
  throw new Error('never finished: ' + room.stage + ' ' + (room.game && room.game.ph));
}

for (const n of [1, 2, 3, 5, 10]) test(`a full evening with ${n} phones${n < 3 ? ' and computer players' : ''}`, () => {
  const room = new Room(), T = tv(room);
  const ph = Array.from({ length: n }, (_, i) => new Phone(room, 'שחקן' + i));
  if (n < 3) { ph[0].say({ t: 'vip', a: 'bot' }); ph[0].say({ t: 'vip', a: 'bot' }); }
  room.step(33); ph[0].say({ t: 'vip', a: 'start' });
  assert.deepStrictEqual(room.program, ORDER);
  const t = run(room, ph, () => room.stage === 'final');
  const seen = new Set(T.got);
  for (const s of ['game:fish:play', 'game:fish:end', 'game:eye:show', 'game:eye:guess', 'game:eye:reveal', 'game:tales:write', 'game:tales:vote', 'game:tales:reveal', 'game:tray:fight', 'game:tray:won', 'game:who:vote', 'game:who:reveal', 'game:fridge:draw', 'game:fridge:vote', 'game:fridge:reveal', 'game:fridge:gallery']) assert(seen.has(s), 'missing ' + s);
  assert(room.players.every(p => Number.isInteger(p.score) && p.score >= 0));
  assert(room.awards.length > 0);
  console.log(`      ${(t / 60000).toFixed(1)} min, scores ${room.players.map(p => p.score).sort((a, b) => b - a).join(' ')}`);
});

const party = (names, opt) => { const room = new Room(); const ph = names.map(n => new Phone(room, n)); tv(room); room.step(33); return { room, ph, jump(g) { room.program = [g]; room.idx = 0; room.play(); room.step(33); } }; };
const go = (room, ms) => { for (let t = 0; t < ms; t += 33) room.step(33); };

test('joining: names, characters, limits', () => {
  const { room } = party(['דנה']);
  const c = { send() {}, close() {} };
  assert(room.join(c, { name: '   ' }).err); assert(room.join(c, { name: 'דנה' }).err);
  assert(room.join(c, { name: 'גיל', ch: room.players[0].ch }).err);
  assert.strictEqual(room.join({ send() {}, close() {} }, { name: '<b>אבגדהוזחטיכל' }).ok.name.includes('<'), false);
  for (let i = 0; i < 8; i++) assert(room.join({ send() {}, close() {} }, { name: 'ש' + i }).ok);
  assert(room.join(c, { name: 'עוד' }).err);
});
test('a computer player gives up its chair to a person', () => {
  const { room, ph } = party(['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח']);
  ph[0].say({ t: 'vip', a: 'bot' }); ph[0].say({ t: 'vip', a: 'bot' });
  assert.strictEqual(room.players.length, 10);
  assert(room.join({ send() {}, close() {} }, { name: 'חדש' }).ok); assert.strictEqual(room.players.length, 10);
});
test('only the host can run the party, and hosting moves on when they leave', () => {
  const { room, ph } = party(['א', 'ב']);
  ph[1].say({ t: 'vip', a: 'start' }); assert.strictEqual(room.stage, 'lobby');
  room.detach(ph[0]); go(room, 9000); assert(ph[1].p.vip);
  ph[1].say({ t: 'vip', a: 'start' }); assert.strictEqual(room.stage, 'intro');
});
test('a phone that reconnects gets its place, score and screen back', () => {
  const { room, ph, jump } = party(['א', 'ב', 'ג']); jump('who');
  ph[0].p.score = 40; room.detach(ph[0]); go(room, 1000);
  const back = { v: null, send(s) { const m = JSON.parse(s); if (m.t === 'v') this.v = m.v; }, close() {} };
  room.attach(room.byToken(ph[0].p.token), back); room.step(33);
  assert.strictEqual(back.v.me.score, 40); assert.strictEqual(back.v.g.k, 'people');
});
test('one person leaving does not hold up the table', () => {
  const { room, ph, jump } = party(['א', 'ב', 'ג']); jump('who');
  ph[0].say({ t: 'person', id: ph[1].p.id }); ph[1].say({ t: 'person', id: ph[1].p.id });
  assert.strictEqual(room.game.ph, 'vote'); room.detach(ph[2]); assert.strictEqual(room.game.ph, 'reveal');
});
test('who: majority gets 20, the chosen one 10', () => {
  const { room, ph, jump } = party(['א', 'ב', 'ג']); jump('who');
  ph[0].say({ t: 'person', id: ph[2].p.id }); ph[1].say({ t: 'person', id: ph[2].p.id }); ph[2].say({ t: 'person', id: ph[0].p.id });
  assert.deepStrictEqual(ph.map(p => p.p.score), [20, 20, 10]);
});
test('tales: the truth is refused as a lie, fooling pays, nobody votes for their own lie', () => {
  const { room, ph, jump } = party(['א', 'ב', 'ג']); jump('tales'); const g = room.game, q = g.qs[0];
  ph[0].say({ t: 'text', s: q.a + '!' }); room.step(33); assert(ph[0].v.g.err);
  ph[0].say({ t: 'text', s: 'קציצה מעופפת' }); ph[1].say({ t: 'text', s: 'צנון' }); ph[2].say({ t: 'text', s: 'צנון' });
  assert.strictEqual(g.ph, 'vote'); assert(g.opts.length >= 4);
  const at = s => g.opts.findIndex(o => norm(o.text) === norm(s));
  ph[0].say({ t: 'choose', i: at('קציצה מעופפת') }); assert(!g.votes.has(ph[0].p));
  ph[0].say({ t: 'choose', i: at(q.a) }); ph[1].say({ t: 'choose', i: at('צנון') }); assert(!g.votes.has(ph[1].p));
  ph[1].say({ t: 'choose', i: at('קציצה מעופפת') }); ph[2].say({ t: 'choose', i: at('קציצה מעופפת') });
  assert.strictEqual(g.ph, 'reveal'); assert.deepStrictEqual(ph.map(p => p.p.score), [55, 0, 0]);
  room.step(33); assert.strictEqual(ph[0].v.me.score, 0, 'the score must not spoil the reveal');
  assert.strictEqual(room.tvView().g.truth, undefined); go(room, 4000); assert.strictEqual(room.tvView().g.truth, q.a);
});
test('fish: moving while Grandma looks sends you back, standing still is safe', () => {
  const { room, ph, jump } = party(['א', 'ב']); jump('fish'); const g = room.game;
  const until = m => { for (let i = 0; i < 2000 && g.mode !== m; i++) room.step(16); assert.strictEqual(g.mode, m); };
  until('count'); ph.forEach(p => p.say({ t: 'hold', on: true })); until('turn');
  const x = g.r.map(a => a.x); assert(x[0] > 5);
  ph[1].say({ t: 'hold', on: false }); until('watch'); go(room, 300);
  assert.strictEqual(ph[0].p.stats.caught, 1); assert(g.r[0].x < x[0] + 5); assert(!ph[1].p.stats.caught); assert(g.r[1].x >= x[1]);
});
test('tray: a dash pushes a neighbour off and is credited', () => {
  const { room, ph, jump } = party(['א', 'ב']); jump('tray'); const g = room.game;
  go(room, 3200); assert.strictEqual(g.ph, 'fight');
  const [a, b] = g.b; Object.assign(a, { x: 62, y: 0 }); Object.assign(b, { x: 82, y: 0 });
  ph[0].say({ t: 'stick', x: 1, y: 0 }); ph[0].say({ t: 'dash' }); go(room, 600); ph[0].say({ t: 'stick', x: -1, y: 0 }); go(room, 800);
  assert.strictEqual(g.ph, 'won'); assert.strictEqual(ph[0].p.stats.ko, 1); assert.strictEqual(ph[0].p.score, 45); assert.strictEqual(ph[1].p.score, 25);
});
test('eye: closest wins, bonus for a near bull', () => {
  const { room, ph, jump } = party(['א', 'ב', 'ג']); jump('eye'); const g = room.game;
  while (g.ph === 'show') room.step(33);
  const a = g.q.ans, s = a > g.q.max / 2 ? -1 : 1;
  ph[0].say({ t: 'num', v: a }); ph[1].say({ t: 'num', v: a + s * g.q.max * 0.1 }); ph[2].say({ t: 'num', v: a + s * g.q.max * 0.3 });
  assert.deepStrictEqual(ph.map(p => p.p.score), [30, 14, 9]);
});
test('fridge: drawings are capped, undo works, the artist waits', () => {
  const { room, ph, jump } = party(['א', 'ב', 'ג']); jump('fridge'); const g = room.game, art = g.art.get(ph[0].p);
  ph[0].say({ t: 'done' }); assert(!art.done, 'an empty page cannot be sent');
  ph[0].say({ t: 'stroke', c: 99, w: 1, p: [-5, 2000, 'x', 3] }); assert.deepStrictEqual(art.strokes[0], { c: 6, w: 1, p: [0, 1000, 0, 3] });
  ph[0].say({ t: 'undo' }); assert.strictEqual(art.strokes.length, 0);
  for (let i = 0; i < 500; i++) ph[0].say({ t: 'stroke', c: 0, w: 1, p: Array(100).fill(5) }); assert(art.nums <= 9000);
  ph[0].say({ t: 'done' }); room.detach(ph[1]); room.detach(ph[2]); assert.strictEqual(g.ph, 'write'); assert.strictEqual(g.show.length, 1);
  room.step(33); assert.strictEqual(ph[0].v.g.title, 'זה הציור שלכם!');
});
test('pause freezes the clock', () => {
  const { room, ph, jump } = party(['א', 'ב', 'ג']); jump('who');
  ph[0].say({ t: 'vip', a: 'pause' }); const t = room.time; go(room, 60000); assert.strictEqual(room.time, t); assert.strictEqual(room.game.ph, 'vote');
  ph[0].say({ t: 'vip', a: 'pause' }); go(room, 40000); assert.notStrictEqual(room.game.n, 0);
});
test('rubbish messages do no harm', () => {
  for (const g of ORDER) {
    const { room, ph, jump } = party(['א', 'ב', 'ג']); jump(g);
    for (let i = 0; i < 60; i++) { for (const t of ['hold', 'stick', 'dash', 'text', 'choose', 'person', 'num', 'stroke', 'done', 'help', 'vip', 'strokes?', 'undo']) for (const v of [null, {}, NaN, 'x', -1, 1e9, []]) ph[1].say({ t, x: v, y: v, s: v, i: v, id: v, v, p: v, on: v, a: v }); go(room, 400); }
    assert(room.players.every(p => Number.isFinite(p.score)));
  }
});
test('content: enough of it, no duplicates, lies differ from the truth', () => {
  const tales = require('../content/tales'), who = require('../content/who'), fr = require('../content/fridge');
  for (const l of [who, fr, tales.map(t => t.q)]) assert.strictEqual(new Set(l).size, l.length);
  for (const t of tales) { assert.strictEqual(t.q.split('____').length, 2, t.q); assert(t.x.length >= 5); assert(!t.x.some(x => norm(x) === norm(t.a)), t.q); assert(t.a.length <= 32); assert(t.x.every(x => x.length <= 32)); }
  console.log(`      ${tales.length} stories, ${who.length} questions, ${fr.length} drawings`);
});
test('a reloaded TV keeps the people, the scores and the plan', () => {
  const { room, ph } = party(['א', 'ב', 'ג']);
  const again = r => { const n = new Room({ code: '12345' }); n.restore(JSON.parse(JSON.stringify(r.save()))); n.step(33); return n; };
  assert.strictEqual(again(room).stage, 'lobby'); assert.strictEqual(again(room).players.length, 3);
  ph[0].say({ t: 'vip', a: 'start' }); run(room, ph, () => room.stage === 'scores');
  let n = again(room); assert.strictEqual(n.stage, 'scores'); assert.deepStrictEqual(n.players.map(p => p.score), room.players.map(p => p.score));
  run(room, ph, () => room.idx === 2 && room.stage === 'game'); go(room, 3000); room.players[0].score += 50; room.players[0].gain += 50;
  n = again(room); assert.strictEqual(n.stage, 'intro'); assert.strictEqual(n.program[n.idx], room.program[2]);
  assert.deepStrictEqual(n.players.map(p => p.score), room.players.map(p => p.score - p.gain));
  const back = { send() {}, close() {} }; n.attach(n.byToken(room.players[1].token), back); assert.strictEqual(back.player.name, 'ב');
  assert.strictEqual(n.players.filter(p => p.vip).length, 1);
  run(room, ph, () => room.stage === 'final'); n = again(room); assert.strictEqual(n.stage, 'final'); assert(n.awards.length > 0);
});
process.exit(failed ? 1 : 0);
