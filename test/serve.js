// For the tests only: serves docs/ the way GitHub Pages does, plus a tiny message relay of our own. node test/serve.js [port]
const http = require('http'), fs = require('fs'), path = require('path'), { upgrade } = require('./ws');
const PORT = Number(process.argv[2] || 4399), ROOT = path.join(__dirname, '../docs'), LATE = Number(process.env.LATE || 0);
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.mp4': 'video/mp4' };
const server = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]).replace(/^\/savtush/, ''); if (p === '' || p === '/') p = '/index.html'; if (!path.extname(p)) p += '.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(r);
});
const all = new Set(), later = f => LATE ? setTimeout(f, LATE + Math.random() * LATE / 2) : f();
server.on('upgrade', (q, s) => {
  const c = upgrade(q, s); if (!c) return;
  c.topics = []; all.add(c); let buf = Buffer.alloc(0); c.on('close', () => all.delete(c));
  c.on('message', d => {
    buf = Buffer.concat([buf, d]);
    while (buf.length > 1) {
      let i = 1, n = 0, k = 1, b; do { b = buf[i++]; n += (b & 127) * k; k *= 128; } while (b & 128);
      if (buf.length < i + n) return;
      const type = buf[0] >> 4, raw = buf.subarray(0, i + n), p = raw.subarray(i); buf = buf.subarray(i + n);
      if (type === 1) c.binary(Buffer.from([0x20, 2, 0, 0]));
      if (type === 8) { let a = 2; while (a < p.length) { const l = p.readUInt16BE(a); c.topics.push(p.toString('utf8', a + 2, a + 2 + l)); a += l + 3; } c.binary(Buffer.from([0x90, 3, p[0], p[1], 0])); }
      if (type === 12) c.binary(Buffer.from([0xd0, 0]));
      if (type === 3) { const t = p.toString('utf8', 2, 2 + p.readUInt16BE(0)); for (const o of all) if (o.topics.includes(t)) later(() => o.binary(raw)); }
    }
  });
});
server.listen(PORT, () => console.log('http://localhost:' + PORT + '/savtush/'));
