import http from 'node:http'
import { readFile } from 'node:fs/promises'
import { existsSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const MAX_BODY = 128 * 1024
const SESSION_TTL_MS = 12 * 60 * 60 * 1000

function b64url(input) { return Buffer.from(input).toString('base64url') }
function timingEqual(a, b) { const aa = Buffer.from(a); const bb = Buffer.from(b); return aa.length === bb.length && crypto.timingSafeEqual(aa, bb) }
function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) { return `${salt}:${crypto.scryptSync(password, salt, 64).toString('hex')}` }
function verifyPassword(password, stored) { const [salt, expected] = String(stored || '').split(':'); return Boolean(salt && expected && timingEqual(crypto.scryptSync(password, salt, 64).toString('hex'), expected)) }
function signSession(payload, secret) { const body = b64url(JSON.stringify(payload)); const sig = crypto.createHmac('sha256', secret).update(body).digest('base64url'); return `${body}.${sig}` }
function verifySession(token, secret) { try { const [body, sig] = String(token || '').split('.'); if (!body || !sig) return null; const expected = crypto.createHmac('sha256', secret).update(body).digest('base64url'); if (!timingEqual(sig, expected)) return null; const payload = JSON.parse(Buffer.from(body, 'base64url').toString()); return payload.exp && Date.now() <= payload.exp ? payload : null } catch { return null } }
function json(res, status, data, extra = {}) { res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra }); res.end(JSON.stringify(data)) }
async function bodyJson(req) { let size = 0; const chunks = []; for await (const chunk of req) { size += chunk.length; if (size > MAX_BODY) throw Object.assign(new Error('body too large'), { status: 413 }); chunks.push(chunk) } if (!chunks.length) return {}; try { return JSON.parse(Buffer.concat(chunks).toString('utf8')) } catch { throw Object.assign(new Error('invalid json'), { status: 400 }) } }
function clean(value, max = 500) { return String(value ?? '').trim().slice(0, max) }
function num(value, fallback = 0) { const n = Number(value); return Number.isFinite(n) ? n : fallback }
function id() { return crypto.randomUUID() }
function now() { return new Date().toISOString() }

export function createLocalBizServer(options = {}) {
  const dbPath = options.dbPath || process.env.DB_FILE || process.env.SQLITE_FILE || path.join(__dirname, 'data', 'localbizos.db')
  const adminPassword = options.adminPassword || process.env.ADMIN_PASSWORD
  const sessionSecret = options.sessionSecret || process.env.SESSION_SECRET
  const adminUsername = options.adminUsername || process.env.ADMIN_USERNAME || 'admin'
  if (!adminPassword || adminPassword.length < 10) throw new Error('ADMIN_PASSWORD must be at least 10 characters')
  if (!sessionSecret || sessionSecret.length < 32) throw new Error('SESSION_SECRET must be at least 32 characters')

  if (dbPath !== ':memory:') mkdirSync(path.dirname(dbPath), { recursive: true })
  const db = new DatabaseSync(dbPath)
  db.exec(`
    PRAGMA journal_mode=WAL;
    PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS admins (id INTEGER PRIMARY KEY, username TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS leads (id TEXT PRIMARY KEY, name TEXT NOT NULL, need TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'NEW', created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS bookings (id TEXT PRIMARY KEY, name TEXT NOT NULL, phone TEXT NOT NULL, service TEXT NOT NULL, date TEXT NOT NULL, time TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'PENDING', created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS customers (id TEXT PRIMARY KEY, name TEXT NOT NULL, phone TEXT NOT NULL DEFAULT '', email TEXT NOT NULL DEFAULT '', address TEXT NOT NULL DEFAULT '', gstin TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS products (id TEXT PRIMARY KEY, name TEXT NOT NULL, sku TEXT NOT NULL DEFAULT '', unit TEXT NOT NULL DEFAULT 'pcs', sale_price REAL NOT NULL DEFAULT 0, purchase_price REAL NOT NULL DEFAULT 0, stock REAL NOT NULL DEFAULT 0, low_stock REAL NOT NULL DEFAULT 5, tax_rate REAL NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS invoices (id TEXT PRIMARY KEY, invoice_no TEXT UNIQUE NOT NULL, customer_id TEXT, customer_name TEXT NOT NULL, subtotal REAL NOT NULL, tax_total REAL NOT NULL, discount REAL NOT NULL DEFAULT 0, total REAL NOT NULL, paid REAL NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'UNPAID', payment_mode TEXT NOT NULL DEFAULT 'CASH', created_at TEXT NOT NULL, FOREIGN KEY(customer_id) REFERENCES customers(id) ON DELETE SET NULL);
    CREATE TABLE IF NOT EXISTS invoice_items (id TEXT PRIMARY KEY, invoice_id TEXT NOT NULL, product_id TEXT, name TEXT NOT NULL, qty REAL NOT NULL, price REAL NOT NULL, tax_rate REAL NOT NULL DEFAULT 0, line_total REAL NOT NULL, FOREIGN KEY(invoice_id) REFERENCES invoices(id) ON DELETE CASCADE, FOREIGN KEY(product_id) REFERENCES products(id) ON DELETE SET NULL);
    CREATE TABLE IF NOT EXISTS expenses (id TEXT PRIMARY KEY, category TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', amount REAL NOT NULL, payment_mode TEXT NOT NULL DEFAULT 'CASH', created_at TEXT NOT NULL);
  `)
  if (!db.prepare('SELECT id FROM admins WHERE username=?').get(adminUsername)) db.prepare('INSERT INTO admins(username,password_hash) VALUES(?,?)').run(adminUsername, hashPassword(adminPassword))

  const loginAttempts = new Map()
  function auth(req) { return verifySession((req.headers.authorization || '').replace(/^Bearer\s+/i, ''), sessionSecret) }
  function requireAuth(req, res) { const session = auth(req); if (!session) { json(res, 401, { error: 'unauthorized' }); return null } return session }

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost')
      const p = url.pathname
      if (p === '/api/health' && req.method === 'GET') return json(res, 200, { ok: true, service: 'LocalBizOS', database: 'sqlite', modules: ['billing','customers','inventory','expenses','leads','bookings'] })

      if (p === '/api/admin/login' && req.method === 'POST') {
        const ip = req.socket.remoteAddress || 'unknown'
        const attempt = loginAttempts.get(ip) || { count: 0, until: 0 }
        if (attempt.until > Date.now()) return json(res, 429, { error: 'too_many_attempts' })
        const input = await bodyJson(req)
        const row = db.prepare('SELECT username,password_hash FROM admins WHERE username=?').get(clean(input.username, 64))
        if (!row || !verifyPassword(clean(input.password, 256), row.password_hash)) {
          attempt.count += 1
          if (attempt.count >= 5) { attempt.until = Date.now() + 5 * 60 * 1000; attempt.count = 0 }
          loginAttempts.set(ip, attempt)
          return json(res, 401, { error: 'invalid_credentials' })
        }
        loginAttempts.delete(ip)
        return json(res, 200, { token: signSession({ sub: row.username, exp: Date.now() + SESSION_TTL_MS }, sessionSecret), expiresIn: SESSION_TTL_MS })
      }

      if (p === '/api/leads' && req.method === 'POST') {
        const input = await bodyJson(req); const name = clean(input.name, 100); const need = clean(input.need, 1000)
        if (!name || !need) return json(res, 400, { error: 'name_and_need_required' })
        const row = { id: id(), name, need, status: 'NEW', createdAt: now() }
        db.prepare('INSERT INTO leads(id,name,need,status,created_at) VALUES(?,?,?,?,?)').run(row.id, row.name, row.need, row.status, row.createdAt)
        return json(res, 201, row)
      }

      if (p === '/api/bookings' && req.method === 'POST') {
        const input = await bodyJson(req)
        const row = { id: id(), name: clean(input.name,100), phone: clean(input.phone,30), service: clean(input.service,150), date: clean(input.date,20), time: clean(input.time,20), status: 'PENDING', createdAt: now() }
        if (!row.name || !row.phone || !row.service || !row.date || !row.time) return json(res, 400, { error: 'missing_booking_fields' })
        db.prepare('INSERT INTO bookings(id,name,phone,service,date,time,status,created_at) VALUES(?,?,?,?,?,?,?,?)').run(row.id,row.name,row.phone,row.service,row.date,row.time,row.status,row.createdAt)
        return json(res, 201, row)
      }

      if (p.startsWith('/api/admin/') && p !== '/api/admin/login' && !requireAuth(req, res)) return

      if (p === '/api/admin/leads' && req.method === 'GET') return json(res,200,db.prepare('SELECT id,name,need,status,created_at AS createdAt FROM leads ORDER BY created_at DESC').all())
      if (p === '/api/admin/bookings' && req.method === 'GET') return json(res,200,db.prepare('SELECT id,name,phone,service,date,time,status,created_at AS createdAt FROM bookings ORDER BY created_at DESC').all())

      if (p === '/api/admin/customers' && req.method === 'GET') return json(res,200,db.prepare('SELECT id,name,phone,email,address,gstin,created_at AS createdAt FROM customers ORDER BY created_at DESC').all())
      if (p === '/api/admin/customers' && req.method === 'POST') {
        const input = await bodyJson(req); const name = clean(input.name,120); if (!name) return json(res,400,{error:'customer_name_required'})
        const row = { id:id(), name, phone:clean(input.phone,30), email:clean(input.email,120), address:clean(input.address,300), gstin:clean(input.gstin,30), createdAt:now() }
        db.prepare('INSERT INTO customers(id,name,phone,email,address,gstin,created_at) VALUES(?,?,?,?,?,?,?)').run(row.id,row.name,row.phone,row.email,row.address,row.gstin,row.createdAt)
        return json(res,201,row)
      }

      if (p === '/api/admin/products' && req.method === 'GET') return json(res,200,db.prepare('SELECT id,name,sku,unit,sale_price AS salePrice,purchase_price AS purchasePrice,stock,low_stock AS lowStock,tax_rate AS taxRate,created_at AS createdAt FROM products ORDER BY created_at DESC').all())
      if (p === '/api/admin/products' && req.method === 'POST') {
        const input = await bodyJson(req); const name = clean(input.name,140); if (!name) return json(res,400,{error:'product_name_required'})
        const row = { id:id(), name, sku:clean(input.sku,60), unit:clean(input.unit,20)||'pcs', salePrice:Math.max(0,num(input.salePrice)), purchasePrice:Math.max(0,num(input.purchasePrice)), stock:num(input.stock), lowStock:Math.max(0,num(input.lowStock,5)), taxRate:Math.max(0,num(input.taxRate)), createdAt:now() }
        db.prepare('INSERT INTO products(id,name,sku,unit,sale_price,purchase_price,stock,low_stock,tax_rate,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)').run(row.id,row.name,row.sku,row.unit,row.salePrice,row.purchasePrice,row.stock,row.lowStock,row.taxRate,row.createdAt)
        return json(res,201,row)
      }

      const productMatch = p.match(/^\/api\/admin\/products\/([^/]+)$/)
      if (productMatch && req.method === 'PATCH') {
        const input = await bodyJson(req); const row = db.prepare('SELECT * FROM products WHERE id=?').get(productMatch[1]); if (!row) return json(res,404,{error:'product_not_found'})
        const stock = input.stock === undefined ? row.stock : num(input.stock)
        const salePrice = input.salePrice === undefined ? row.sale_price : Math.max(0,num(input.salePrice))
        db.prepare('UPDATE products SET stock=?,sale_price=? WHERE id=?').run(stock,salePrice,productMatch[1]); return json(res,200,{ok:true})
      }

      if (p === '/api/admin/invoices' && req.method === 'GET') return json(res,200,db.prepare('SELECT id,invoice_no AS invoiceNo,customer_id AS customerId,customer_name AS customerName,subtotal,tax_total AS taxTotal,discount,total,paid,status,payment_mode AS paymentMode,created_at AS createdAt FROM invoices ORDER BY created_at DESC').all())
      if (p === '/api/admin/invoices' && req.method === 'POST') {
        const input = await bodyJson(req); const items = Array.isArray(input.items) ? input.items.slice(0,100) : []; if (!items.length) return json(res,400,{error:'invoice_items_required'})
        const customerName = clean(input.customerName,120) || 'Walk-in customer'; const customerId = clean(input.customerId,80) || null; const discount = Math.max(0,num(input.discount)); const paid = Math.max(0,num(input.paid)); const paymentMode = clean(input.paymentMode,30) || 'CASH'
        let subtotal = 0, taxTotal = 0
        const normalized = items.map(item => { const qty=Math.max(0.001,num(item.qty,1)); const price=Math.max(0,num(item.price)); const taxRate=Math.max(0,num(item.taxRate)); const base=qty*price; const tax=base*taxRate/100; subtotal+=base; taxTotal+=tax; return { id:id(), productId:clean(item.productId,80)||null, name:clean(item.name,160)||'Item', qty, price, taxRate, lineTotal:base+tax } })
        const total = Math.max(0, subtotal + taxTotal - discount); const finalPaid = Math.min(total, paid); const status = finalPaid >= total && total > 0 ? 'PAID' : finalPaid > 0 ? 'PARTIAL' : 'UNPAID'; const invoiceId=id(); const invoiceNo=`INV-${String(Date.now()).slice(-8)}`; const createdAt=now()
        db.exec('BEGIN')
        try {
          db.prepare('INSERT INTO invoices(id,invoice_no,customer_id,customer_name,subtotal,tax_total,discount,total,paid,status,payment_mode,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').run(invoiceId,invoiceNo,customerId,customerName,subtotal,taxTotal,discount,total,finalPaid,status,paymentMode,createdAt)
          const insertItem=db.prepare('INSERT INTO invoice_items(id,invoice_id,product_id,name,qty,price,tax_rate,line_total) VALUES(?,?,?,?,?,?,?,?)')
          const reduceStock=db.prepare('UPDATE products SET stock=stock-? WHERE id=?')
          for (const item of normalized) { insertItem.run(item.id,invoiceId,item.productId,item.name,item.qty,item.price,item.taxRate,item.lineTotal); if (item.productId) reduceStock.run(item.qty,item.productId) }
          db.exec('COMMIT')
        } catch (e) { db.exec('ROLLBACK'); throw e }
        return json(res,201,{ id:invoiceId, invoiceNo, customerId, customerName, subtotal, taxTotal, discount, total, paid:finalPaid, status, paymentMode, createdAt })
      }

      if (p === '/api/admin/expenses' && req.method === 'GET') return json(res,200,db.prepare('SELECT id,category,note,amount,payment_mode AS paymentMode,created_at AS createdAt FROM expenses ORDER BY created_at DESC').all())
      if (p === '/api/admin/expenses' && req.method === 'POST') {
        const input=await bodyJson(req); const category=clean(input.category,80); const amount=Math.max(0,num(input.amount)); if(!category||!amount)return json(res,400,{error:'category_and_amount_required'})
        const row={id:id(),category,note:clean(input.note,300),amount,paymentMode:clean(input.paymentMode,30)||'CASH',createdAt:now()}; db.prepare('INSERT INTO expenses(id,category,note,amount,payment_mode,created_at) VALUES(?,?,?,?,?,?)').run(row.id,row.category,row.note,row.amount,row.paymentMode,row.createdAt); return json(res,201,row)
      }

      if (p === '/api/admin/summary' && req.method === 'GET') {
        const sales=db.prepare('SELECT COALESCE(SUM(total),0) v FROM invoices').get().v; const collected=db.prepare('SELECT COALESCE(SUM(paid),0) v FROM invoices').get().v; const expenses=db.prepare('SELECT COALESCE(SUM(amount),0) v FROM expenses').get().v; const due=Math.max(0,sales-collected); const lowStock=db.prepare('SELECT COUNT(*) c FROM products WHERE stock<=low_stock').get().c
        return json(res,200,{sales,collected,due,expenses,profit:collected-expenses,customers:db.prepare('SELECT COUNT(*) c FROM customers').get().c,products:db.prepare('SELECT COUNT(*) c FROM products').get().c,lowStock,invoices:db.prepare('SELECT COUNT(*) c FROM invoices').get().c})
      }

      const leadMatch = p.match(/^\/api\/admin\/leads\/([^/]+)$/)
      if (leadMatch && req.method === 'PATCH') { const input = await bodyJson(req); const status = clean(input.status,20); if (!['NEW','CONTACTED','WON','LOST'].includes(status)) return json(res,400,{error:'invalid_status'}); db.prepare('UPDATE leads SET status=? WHERE id=?').run(status,leadMatch[1]); return json(res,200,{ok:true}) }
      const bookingMatch = p.match(/^\/api\/admin\/bookings\/([^/]+)$/)
      if (bookingMatch && req.method === 'PATCH') { const input = await bodyJson(req); const status = clean(input.status,20); if (!['PENDING','CONFIRMED','DONE','CANCELLED'].includes(status)) return json(res,400,{error:'invalid_status'}); db.prepare('UPDATE bookings SET status=? WHERE id=?').run(status,bookingMatch[1]); return json(res,200,{ok:true}) }

      if (req.method === 'GET' && !p.startsWith('/api/')) {
        const distDir = path.join(__dirname, 'dist')
        const requested = p === '/' ? 'index.html' : p.replace(/^\//, '')
        const safe = path.normalize(requested).replace(/^(\.\.[/\\])+/, '')
        let file = path.join(distDir, safe)
        if (!file.startsWith(distDir)) return json(res, 403, { error: 'forbidden' })
        if (!existsSync(file) || path.extname(file) === '') file = path.join(distDir, 'index.html')
        if (existsSync(file)) {
          const ext = path.extname(file)
          const types = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.svg':'image/svg+xml', '.json':'application/json', '.webmanifest':'application/manifest+json' }
          res.writeHead(200, { 'content-type': types[ext] || 'application/octet-stream', 'cache-control': ext === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable' })
          return res.end(await readFile(file))
        }
      }
      json(res, 404, { error: 'not_found' })
    } catch (error) { json(res, error.status || 500, { error: error.status ? error.message : 'internal_error' }) }
  })
  return { server, db }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { server } = createLocalBizServer()
  const port = Number(process.env.PORT || 4242)
  server.listen(port, '0.0.0.0', () => console.log(`LocalBizOS running on http://0.0.0.0:${port}`))
}
