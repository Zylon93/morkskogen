// Mörkskogen – spelserver för flerspelarläge.
// Skickar ut spelet (public/) och reläar meddelanden mellan spelarna över WebSocket.
// Inga beroenden: kör med `node server.js`.
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = +process.env.PORT || 8095;
const MAX_PLAYERS = +process.env.MAX_PLAYERS || 4;
const PUB = path.join(__dirname, 'public');
const TYPES = { '.glb': 'model/gltf-binary', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.txt': 'text/plain; charset=utf-8' };

// ---------- topplista ----------
const DATA_DIR = process.env.DATA_DIR || (fs.existsSync('/data') ? '/data/scores' : path.join(__dirname, 'data'));
const SCORES = path.join(DATA_DIR, 'scores.json');
let scores = [];
try { fs.mkdirSync(DATA_DIR, { recursive: true }); scores = JSON.parse(fs.readFileSync(SCORES, 'utf8')) || []; } catch (e) { scores = []; }
function saveScores() { fs.writeFile(SCORES, JSON.stringify(scores), () => {}); }
function handleScores(req, res) {
  const out = (code, obj) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-cache' }); res.end(JSON.stringify(obj)); };
  if (req.method === 'GET') return out(200, scores.slice().sort((a, b) => b.nights - a.nights || b.kids - a.kids).slice(0, 20));
  if (req.method !== 'POST') return out(405, { error: 'method' });
  let body = '';
  req.on('data', d => { body += d; if (body.length > 2048) req.destroy(); });
  req.on('end', () => {
    let j; try { j = JSON.parse(body); } catch (e) { return out(400, { error: 'json' }); }
    const name = String(j.name || '').trim().slice(0, 16); if (!name) return out(400, { error: 'name' });
    const e = { name, nights: Math.max(0, Math.min(99, j.nights | 0)), kids: Math.max(0, Math.min(6, j.kids | 0)), cls: String(j.cls || '').slice(0, 16), win: !!j.win, date: new Date().toISOString().slice(0, 10) };
    const old = scores.find(s => s.name.toLowerCase() === name.toLowerCase());
    if (!old) scores.push(e);
    else if (e.nights > old.nights || (e.nights === old.nights && e.kids > old.kids) || (e.win && !old.win)) Object.assign(old, e, { win: old.win || e.win });
    if (scores.length > 200) scores = scores.sort((a, b) => b.nights - a.nights).slice(0, 200);
    saveScores(); out(200, { ok: true });
  });
}

// ---------- static files ----------
const zlib = require('zlib'), GZ = new Map();
const server = http.createServer((req, res) => {
  let p = decodeURIComponent((req.url || '/').split('?')[0]);
  if (p === '/api/scores') return handleScores(req, res);
  if (p === '/') p = '/index.html';
  if (p === '/health') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ ok: true, players: players().length, host: hostName() })); }
  const file = path.join(PUB, path.normalize(p));
  if (!file.startsWith(PUB)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404); return res.end('Hittades inte'); }
    const ext = path.extname(file), gz = /\bgzip\b/.test(req.headers['accept-encoding'] || '') && ['.html', '.js', '.glb', '.json'].includes(ext);
    const hdr = { 'content-type': TYPES[ext] || 'application/octet-stream', 'cache-control': ext === '.jpg' || ext === '.mp3' ? 'public, max-age=86400' : 'no-cache' };
    if (gz) { const key = file + ':' + buf.length; let z = GZ.get(key); if (!z) { z = zlib.gzipSync(buf, { level: 9 }); GZ.set(key, z); } hdr['content-encoding'] = 'gzip'; res.writeHead(200, hdr); return res.end(z); }
    res.writeHead(200, hdr);
    res.end(buf);
  });
});

// ---------- websocket ----------
server.on('upgrade', (req, sock) => {
  if ((req.url || '').split('?')[0] !== '/ws' || !req.headers['sec-websocket-key']) { sock.destroy(); return; }
  const accept = crypto.createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
  sock.setNoDelay(true);
  addClient(sock);
});

function frame(str, opcode = 1) {
  const data = Buffer.from(str);
  const len = data.length;
  let head;
  if (len < 126) { head = Buffer.alloc(2); head[1] = len; }
  else if (len < 65536) { head = Buffer.alloc(4); head[1] = 126; head.writeUInt16BE(len, 2); }
  else { head = Buffer.alloc(10); head[1] = 127; head.writeBigUInt64BE(BigInt(len), 2); }
  head[0] = 0x80 | opcode;
  return Buffer.concat([head, data]);
}

const clients = new Map();
let nextId = 1, hostId = null, roomDay = 1, away = null; // away: värden tappade anslutningen och har en stund på sig att komma tillbaka
const AWAY_MS = +process.env.AWAY_MS || 45000;

function addClient(sock) {
  const c = { id: 'p' + (nextId++), sock, buf: Buffer.alloc(0), parts: [], name: 'Spelare', inGame: false, alive: true };
  clients.set(c.id, c);
  sock.on('data', d => onData(c, d));
  sock.on('close', () => drop(c));
  sock.on('error', () => drop(c));
  send(c, { t: 'hi', id: c.id, room: roomInfo(), max: MAX_PLAYERS });
}

function onData(c, chunk) {
  c.buf = Buffer.concat([c.buf, chunk]);
  while (c.buf.length >= 2) {
    const b0 = c.buf[0], b1 = c.buf[1], op = b0 & 15, fin = !!(b0 & 0x80), masked = !!(b1 & 0x80);
    let len = b1 & 127, off = 2;
    if (len === 126) { if (c.buf.length < 4) return; len = c.buf.readUInt16BE(2); off = 4; }
    else if (len === 127) { if (c.buf.length < 10) return; len = Number(c.buf.readBigUInt64BE(2)); off = 10; }
    if (len > 8 * 1024 * 1024) { c.sock.destroy(); return; }
    const need = off + (masked ? 4 : 0) + len;
    if (c.buf.length < need) return;
    let payload = c.buf.subarray(off + (masked ? 4 : 0), need);
    if (masked) { const mask = c.buf.subarray(off, off + 4); payload = Buffer.from(payload); for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3]; }
    c.buf = c.buf.subarray(need);
    if (op === 8) { try { c.sock.end(frame('', 8)); } catch (e) {} drop(c); return; }
    if (op === 9) { try { c.sock.write(frame(payload, 10)); } catch (e) {} continue; }
    if (op === 10) continue;
    if (op === 1 || op === 2 || op === 0) {
      c.parts.push(Buffer.from(payload));
      if (!fin) continue;
      const text = Buffer.concat(c.parts).toString('utf8'); c.parts = [];
      let msg; try { msg = JSON.parse(text); } catch (e) { continue; }
      if (msg && typeof msg === 'object') onMsg(c, msg);
    }
  }
}

function send(c, obj) { if (!c || c.sock.destroyed) return; try { c.sock.write(frame(JSON.stringify(obj))); } catch (e) {} }
const players = () => [...clients.values()].filter(x => x.inGame);
const hostName = () => (hostId && clients.get(hostId) ? clients.get(hostId).name : null);
function roomInfo() { const h = hostId && clients.get(hostId); if (h) return { host: h.name, day: roomDay, n: players().length, names: players().map(p => p.name) }; if (away) return { host: away.name, day: roomDay, n: players().length + 1, names: [away.name, ...players().map(p => p.name)], away: true }; return null; }
function lobbyAll() { const r = roomInfo(); for (const c of clients.values()) if (!c.inGame) send(c, { t: 'lobby', room: r }); }
function toGame(obj, except) { for (const c of players()) if (c !== except) send(c, obj); }

function onMsg(c, m) {
  switch (m.t) {
    case 'name': c.name = String(m.name || 'Spelare').slice(0, 16); if (m.tok) c.tok = String(m.tok).slice(0, 40); return;
    case 'rehost': {
      if (hostId && clients.has(hostId)) return send(c, { t: 'hostfail', room: roomInfo() });
      if (away && away.tok !== c.tok) return send(c, { t: 'hostfail', room: roomInfo() });
      if (away) clearTimeout(away.timer);
      const wasAway = !!away; away = null; hostId = c.id; c.inGame = true; roomDay = +m.day || roomDay;
      send(c, { t: 'rehostok', peers: players().filter(p => p !== c).map(p => ({ id: p.id, name: p.name })) });
      toGame({ t: 'hostback', id: c.id, name: c.name }, c); lobbyAll(); log(c.name + (wasAway ? ' är tillbaka som värd' : ' tog upp skogen igen'));
      return;
    }
    case 'host':
      if (away && (players().length === 0 || away.tok === c.tok)) { clearTimeout(away.timer); away = null; }
      if ((hostId && clients.has(hostId)) || away) return send(c, { t: 'hostfail', room: roomInfo() });
      hostId = c.id; c.inGame = true; roomDay = +m.day || 1;
      send(c, { t: 'hostok' }); lobbyAll(); log(c.name + ' startade en skog');
      return;
    case 'join': {
      const h = hostId && clients.get(hostId);
      if (!h) return send(c, { t: 'joinfail', why: away ? 'Värden återansluter, vänta en liten stund.' : 'Ingen skog är igång.', away: !!away });
      if (players().length >= MAX_PLAYERS) return send(c, { t: 'joinfail', why: 'Skogen är full.' });
      c.inGame = true;
      send(c, { t: 'peers', list: players().filter(p => p !== c).map(p => ({ id: p.id, name: p.name })) });
      toGame({ t: 'peer', id: c.id, name: c.name }, c);
      send(h, { t: 'join', from: c.id, name: c.name });
      lobbyAll(); log(c.name + ' gick med');
      return;
    }
    case 'day': if (c.id === hostId) { roomDay = +m.day || roomDay; lobbyAll(); } return;
    case 'leave': leaveGame(c, true); return;
    default:
      if (!c.inGame) return;
      m.from = c.id;
      if (m.to) { const d = clients.get(m.to); if (d && d.inGame) send(d, m); }
      else toGame(m, c);
  }
}

function leaveGame(c, voluntary) {
  if (!c.inGame) return;
  c.inGame = false;
  if (hostId === c.id && !voluntary && c.tok && players().length > 0) {
    // värden tappade anslutningen: vänta en stund innan någon annan tar över
    hostId = null;
    away = { tok: c.tok, name: c.name, timer: setTimeout(handOver, AWAY_MS) };
    toGame({ t: 'hostaway', id: c.id, name: c.name }); log(c.name + ' tappade anslutningen, väntar på att värden kommer tillbaka');
    lobbyAll(); return;
  }
  toGame({ t: 'left', id: c.id, name: c.name });
  if (away && players().length === 0) { clearTimeout(away.timer); away = null; log('Skogen är tom'); }
  if (hostId === c.id) { hostId = null; handOver(); return; }
  lobbyAll();
}

function handOver() {
  if (away) { clearTimeout(away.timer); toGame({ t: 'left', id: 'away', name: away.name }); away = null; }
  const next = players()[0];
  hostId = next ? next.id : null;
  if (next) { toGame({ t: 'newhost', id: next.id, name: next.name }); log(next.name + ' tar över som värd'); }
  else log('Skogen är tom');
  lobbyAll();
}

function drop(c) {
  if (!clients.has(c.id)) return;
  leaveGame(c);
  clients.delete(c.id);
  try { c.sock.destroy(); } catch (e) {}
}

// keep idle connections alive through proxies
setInterval(() => { for (const c of clients.values()) { try { c.sock.write(frame('', 9)); } catch (e) {} } }, 25000);

function log(s) { console.log(new Date().toISOString().slice(11, 19) + ' ' + s); }
server.listen(PORT, () => log('Mörkskogen kör på port ' + PORT));
