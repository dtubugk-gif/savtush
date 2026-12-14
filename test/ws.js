'use strict';
// For the tests only: a small WebSocket server (RFC 6455) with no dependencies, binary messages.
const crypto = require('crypto');
const { EventEmitter } = require('events');
const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX = 512 * 1024;

function frame(op, data) {
  const n = data.length;
  let h;
  if (n < 126) { h = Buffer.alloc(2); h[1] = n; }
  else if (n < 65536) { h = Buffer.alloc(4); h[1] = 126; h.writeUInt16BE(n, 2); }
  else { h = Buffer.alloc(10); h[1] = 127; h.writeBigUInt64BE(BigInt(n), 2); }
  h[0] = 0x80 | op;
  return Buffer.concat([h, data]);
}

class Conn extends EventEmitter {
  constructor(sock) {
    super();
    this.sock = sock; this.buf = Buffer.alloc(0); this.parts = null; this.open = true; this.alive = true;
    sock.setNoDelay(true);
    sock.on('data', d => this._data(d));
    sock.on('close', () => this._end());
    sock.on('error', () => this._end());
  }
  _end() { if (this.open) { this.open = false; this.sock.destroy(); this.emit('close'); } }
  _data(d) {
    this.buf = this.buf.length ? Buffer.concat([this.buf, d]) : d;
    while (this.open && this.buf.length >= 2) {
      const b = this.buf, op = b[0] & 15, fin = b[0] & 128;
      let n = b[1] & 127, o = 2;
      if (!(b[1] & 128)) return this.close();          // clients must mask
      if (n === 126) { if (b.length < 4) return; n = b.readUInt16BE(2); o = 4; }
      else if (n === 127) { if (b.length < 10) return; n = Number(b.readBigUInt64BE(2)); o = 10; }
      if (n > MAX) return this.close();
      if (b.length < o + 4 + n) return;
      const mask = b.subarray(o, o + 4), body = Buffer.from(b.subarray(o + 4, o + 4 + n));
      for (let i = 0; i < n; i++) body[i] ^= mask[i & 3];
      this.buf = b.subarray(o + 4 + n);
      this.alive = true;
      if (op === 8) return this.close();
      if (op === 9) { this._write(frame(10, body)); continue; }
      if (op === 10) continue;
      if (op === 1 || op === 2) this.parts = [body];
      else if (op === 0 && this.parts) this.parts.push(body);
      else return this.close();
      if (this.parts.reduce((s, p) => s + p.length, 0) > MAX) return this.close();
      if (fin) { const m = Buffer.concat(this.parts); this.parts = null; this.emit('message', m); }
    }
  }
  _write(b) { if (this.open && this.sock.writable) this.sock.write(b); }
  // Real-time frames are dropped when the line is congested, so a slow TV never falls behind.
  send(str, droppable) {
    if (droppable && this.sock.writableLength > 64 * 1024) return;
    this._write(frame(1, Buffer.from(str, 'utf8')));
  }
  binary(b) { this._write(frame(2, b)); }
  ping() { this._write(frame(9, Buffer.alloc(0))); }
  close() { if (this.open) { this._write(frame(8, Buffer.alloc(0))); this._end(); } }
}

function upgrade(req, sock) {
  const key = req.headers['sec-websocket-key'];
  const origin = req.headers.origin;
  let ok = !!key;
  // Only pages served by this very server may connect.
  if (ok && origin) { try { ok = new URL(origin).host === req.headers.host; } catch (e) { ok = false; } }
  if (!ok) { sock.end('HTTP/1.1 400 Bad Request\r\n\r\n'); return null; }
  const acc = crypto.createHash('sha1').update(key + GUID).digest('base64');
  sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + acc + '\r\n' + (req.headers['sec-websocket-protocol'] ? 'Sec-WebSocket-Protocol: mqtt\r\n' : '') + '\r\n');
  return new Conn(sock);
}
module.exports = { upgrade };
