import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MAX_BODY = 64 * 1024;
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

function b64url(input) { return Buffer.from(input).toString('base64url'); }
function timingEqual(a, b) {
  const aa = Buffer.from(a); const bb = Buffer.from(b);
  return aa.length === bb.length && crypto.timingSafeEqual(aa, bb);
}
function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}
function verifyPassword(password, stored) {
  const [salt, expected] = String(stored || '').split(':');
  if (!salt || !expected) return false;
  return timingEqual(crypto.scryptSync(password, salt, 64).toString('hex'), expected);
}
function signSession(payload, secret) {
  const body = b64url(JSON.stringify(payload));
  const sig = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  return `${body}.${sig}`;
}
function verifySession(token, secret) {
  try {
    const [body, sig] = String(token || '').split('.');
    if (!body || !sig) return null;
    const expected = crypto.createHmac('sha256', secret).update(body).digest('base64url');
    if (!timingEqual(sig, expected)) return null;
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString());
    if (!payload.exp || Date.now() > payload.exp) return null;
    return payload;
  } catch { return null; }
}
function json(res, status, data, extra = {}) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra });
  res.end(JSON.stringify(data));
}
async function bodyJson(req) {
  let size = 0; const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw Object.assign(new Error('body too large'), { status: 413 });
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw Object.assign(new Error('invalid json'), { status: 400 }); }
}
function clean(value, max = 500) { return String(value ?? '').trim().slice(0, max); }
function id() { return crypto.randomUUID(); }

export function createLocalBizServer(options = {}) {
  const dbPath = options.dbPath || process.env.SQLITE_FILE || path.join(__dirname, 'data', 'localbizos.db');
  const adminPassword = options.adminPassword || process.env.ADMIN_PASSWORD;
  const sessionSecret = options.sessionSecret || process.env.SESSION_SECRET;
  if (!adminPassword || adminPassword.length < 10) throw new Error('ADMIN_PASSWORD must be at least 10 characters');
  if (!sessionSecret || sessionSecret.length < 32) throw new Error('SESSION_SECRET must be at least 32 characters');

  if (dbPath !== ':memory:') {
    const dir = path.dirname(dbPath);
    if (!existsSync(dir)) crypto.randomBytes(0); // directory is created by deployment setup; fail clearly if absent
  }
  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS admins (id INTEGER PRIMARY KEY, username TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS leads (id TEXT PRIMARY KEY, name TEXT NOT NULL, need TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'NEW', created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS bookings (id TEXT PRIMARY KEY, name TEXT NOT NULL, phone TEXT NOT NULL, service TEXT NOT NULL, date TEXT NOT NULL, time TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'PENDING', created_at TEXT NOT NULL);
  `);
  if (!db.prepare('SELECT id FROM admins WHERE username=?').get('admin')) {
    db.prepare('INSERT INTO admins(username,password_hash) VALUES(?,?)').run('admin', hashPassword(adminPassword));
  }

  const loginAttempts = new Map();
  function auth(req) {
    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    return verifySession(token, sessionSecret);
  }
  function requireAuth(req, res) {
    const session = auth(req);
    if (!session) { json(res, 401, { error: 'unauthorized' }); return null; }
    return session;
  }

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      const p = url.pathname;
      if (p === '/api/health' && req.method === 'GET') return json(res, 200, { ok: true, service: 'LocalBizOS', database: 'sqlite' });

      if (p === '/api/admin/login' && req.method === 'POST') {
        const ip = req.socket.remoteAddress || 'unknown';
        const attempt = loginAttempts.get(ip) || { count: 0, until: 0 };
        if (attempt.until > Date.now()) return json(res, 429, { error: 'too_many_attempts' });
        const input = await bodyJson(req);
        const row = db.prepare('SELECT username,password_hash FROM admins WHERE username=?').get(clean(input.username, 64));
        if (!row || !verifyPassword(clean(input.password, 256), row.password_hash)) {
          attempt.count += 1;
          if (attempt.count >= 5) { attempt.until = Date.now() + 5 * 60 * 1000; attempt.count = 0; }
          loginAttempts.set(ip, attempt);
          return json(res, 401, { error: 'invalid_credentials' });
        }
        loginAttempts.delete(ip);
        const token = signSession({ sub: row.username, exp: Date.now() + SESSION_TTL_MS }, sessionSecret);
        return json(res, 200, { token, expiresIn: SESSION_TTL_MS });
      }

      if (p === '/api/leads' && req.method === 'POST') {
        const input = await bodyJson(req); const name = clean(input.name, 100); const need = clean(input.need, 1000);
        if (!name || !need) return json(res, 400, { error: 'name_and_need_required' });
        const row = { id: id(), name, need, status: 'NEW', createdAt: new Date().toISOString() };
        db.prepare('INSERT INTO leads(id,name,need,status,created_at) VALUES(?,?,?,?,?)').run(row.id,row.name,row.need,row.status,row.createdAt);
        return json(res, 201, row);
      }
      if (p === '/api/bookings' && req.method === 'POST') {
        const input = await bodyJson(req);
        const row = { id:id(), name:clean(input.name,100), phone:clean(input.phone,30), service:clean(input.service,150), date:clean(input.date,20), time:clean(input.time,20), status:'PENDING', createdAt:new Date().toISOString() };
        if (!row.name || !row.phone || !row.service || !row.date || !row.time) return json(res, 400, { error: 'missing_booking_fields' });
        db.prepare('INSERT INTO bookings(id,name,phone,service,date,time,status,created_at) VALUES(?,?,?,?,?,?,?,?)').run(row.id,row.name,row.phone,row.service,row.date,row.time,row.status,row.createdAt);
        return json(res, 201, row);
      }

      if (p === '/api/admin/leads' && req.method === 'GET') {
        if (!requireAuth(req,res)) return;
        return json(res,200,db.prepare('SELECT id,name,need,status,created_at AS createdAt FROM leads ORDER BY created_at DESC').all());
      }
      if (p === '/api/admin/bookings' && req.method === 'GET') {
        if (!requireAuth(req,res)) return;
        return json(res,200,db.prepare('SELECT id,name,phone,service,date,time,status,created_at AS createdAt FROM bookings ORDER BY created_at DESC').all());
      }
      const leadMatch = p.match(/^\/api\/admin\/leads\/([^/]+)$/);
      if (leadMatch && req.method === 'PATCH') {
        if (!requireAuth(req,res)) return; const input=await bodyJson(req); const status=clean(input.status,20);
        if (!['NEW','CONTACTED','WON','LOST'].includes(status)) return json(res,400,{error:'invalid_status'});
        db.prepare('UPDATE leads SET status=? WHERE id=?').run(status,leadMatch[1]); return json(res,200,{ok:true});
      }
      const bookingMatch = p.match(/^\/api\/admin\/bookings\/([^/]+)$/);
      if (bookingMatch && req.method === 'PATCH') {
        if (!requireAuth(req,res)) return; const input=await bodyJson(req); const status=clean(input.status,20);
        if (!['PENDING','CONFIRMED','DONE','CANCELLED'].includes(status)) return json(res,400,{error:'invalid_status'});
        db.prepare('UPDATE bookings SET status=? WHERE id=?').run(status,bookingMatch[1]); return json(res,200,{ok:true});
      }

      if (req.method === 'GET') {
        const requested = p === '/' ? 'index.html' : p.replace(/^\//,'');
        const safe = path.normalize(requested).replace(/^(\.\.[/\\])+/, '');
        const file = path.join(__dirname, safe);
        if (file.startsWith(__dirname) && existsSync(file)) {
          const ext=path.extname(file); const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webmanifest':'application/manifest+json'};
          res.writeHead(200,{'content-type':types[ext]||'application/octet-stream'}); return res.end(await readFile(file));
        }
      }
      json(res,404,{error:'not_found'});
    } catch (error) { json(res,error.status||500,{error:error.status?error.message:'internal_error'}); }
  });
  return { server, db };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { server } = createLocalBizServer();
  const port = Number(process.env.PORT || 4242);
  server.listen(port, () => console.log(`LocalBizOS running on http://localhost:${port}`));
}
