import http from 'node:http'
import { readFile } from 'node:fs/promises'
import { existsSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import PDFDocument from 'pdfkit'
import QRCode from 'qrcode'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const MAX_BODY = 8 * 1024 * 1024
const SESSION_TTL_MS = 12 * 60 * 60 * 1000
const clean = (v, m = 500) => String(v ?? '').trim().slice(0, m)
const num = (v, f = 0) => Number.isFinite(Number(v)) ? Number(v) : f
const id = () => crypto.randomUUID()
const now = () => new Date().toISOString()
const b64url = v => Buffer.from(v).toString('base64url')
const money = v => Number(v || 0).toFixed(2)

function timingEqual(a, b) {
  const aa = Buffer.from(a), bb = Buffer.from(b)
  return aa.length === bb.length && crypto.timingSafeEqual(aa, bb)
}
function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  return `${salt}:${crypto.scryptSync(password, salt, 64).toString('hex')}`
}
function verifyPassword(password, stored) {
  const [salt, expected] = String(stored || '').split(':')
  return Boolean(salt && expected && timingEqual(crypto.scryptSync(password, salt, 64).toString('hex'), expected))
}
function signSession(payload, secret) {
  const body = b64url(JSON.stringify(payload))
  const sig = crypto.createHmac('sha256', secret).update(body).digest('base64url')
  return `${body}.${sig}`
}
function verifySession(token, secret) {
  try {
    const [body, sig] = String(token || '').split('.')
    if (!body || !sig) return null
    const expected = crypto.createHmac('sha256', secret).update(body).digest('base64url')
    if (!timingEqual(sig, expected)) return null
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString())
    return payload.exp && Date.now() <= payload.exp ? payload : null
  } catch { return null }
}
function json(res, status, data, extra = {}) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra })
  res.end(JSON.stringify(data))
}
async function bodyJson(req) {
  let size = 0
  const chunks = []
  for await (const chunk of req) {
    size += chunk.length
    if (size > MAX_BODY) throw Object.assign(new Error('body too large'), { status: 413 })
    chunks.push(chunk)
  }
  if (!chunks.length) return {}
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')) }
  catch { throw Object.assign(new Error('invalid json'), { status: 400 }) }
}
function taxSplit(base, rate, sellerState, placeOfSupply) {
  const tax = base * rate / 100
  const intra = clean(sellerState, 80).toLowerCase() === clean(placeOfSupply, 80).toLowerCase()
  return intra ? { cgst: tax / 2, sgst: tax / 2, igst: 0 } : { cgst: 0, sgst: 0, igst: tax }
}
function csvEscape(v) {
  const s = String(v ?? '')
  return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s
}
function safeQrColor(v, fallback) {
  const s = clean(v, 10)
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s : fallback
}
function invoiceStatus(total, paid) {
  if (paid >= total && total > 0) return 'PAID'
  if (paid > 0) return 'PARTIAL'
  return 'UNPAID'
}
function ensureColumn(db, table, column, definition) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all().map(r => r.name)
  if (!cols.includes(column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`)
}
function assistantReply(db, command) {
  const q = clean(command, 500).toLowerCase()
  if (/due|baki|outstanding/.test(q)) {
    const due = db.prepare('SELECT COALESCE(SUM(total-paid),0) v FROM invoices').get().v
    return { intent: 'dues', reply: `Customer dues are INR ${money(due)}.` }
  }
  if (/gst|tax/.test(q)) {
    const out = db.prepare('SELECT COALESCE(SUM(cgst+sgst+igst),0) v FROM invoices').get().v
    const input = db.prepare('SELECT COALESCE(SUM(cgst+sgst+igst),0) v FROM purchases').get().v
    return { intent: 'gst', reply: `Output GST INR ${money(out)}, input GST INR ${money(input)}, difference INR ${money(out - input)}.` }
  }
  if (/sales|report|today/.test(q)) {
    const s = db.prepare('SELECT COALESCE(SUM(total),0) sales,COALESCE(SUM(paid),0) collected FROM invoices').get()
    return { intent: 'sales_report', reply: `Sales INR ${money(s.sales)}, collected INR ${money(s.collected)}.` }
  }
  if (/stock|low/.test(q)) {
    const rows = db.prepare('SELECT name,stock,low_stock lowStock FROM products WHERE stock<=low_stock ORDER BY stock ASC LIMIT 10').all()
    return { intent: 'low_stock', reply: rows.length ? `${rows.length} items are low in stock.` : 'No low-stock items.', data: rows }
  }
  if (/purchase|supplier/.test(q)) {
    const s = db.prepare('SELECT COALESCE(SUM(total),0) total,COALESCE(SUM(total-paid),0) due FROM purchases').get()
    return { intent: 'purchases', reply: `Purchases INR ${money(s.total)}, supplier dues INR ${money(s.due)}.` }
  }
  if (/qr|upi/.test(q)) return { intent: 'qr', reply: 'Use Payments & QR to create an exact-amount UPI QR.' }
  return { intent: 'unknown', reply: 'Try: sales report, customer dues, GST report, supplier dues, low stock, or QR.' }
}
async function pdfBuffer(invoice, items, business) {
  return await new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 42 })
    const chunks = []
    doc.on('data', c => chunks.push(c))
    doc.on('end', () => resolve(Buffer.concat(chunks)))
    doc.on('error', reject)
    doc.fontSize(20).text('TAX INVOICE', { align: 'right' })
    doc.moveDown(0.3).fontSize(14).text(business.name)
    if (business.gstin) doc.fontSize(9).text(`GSTIN: ${business.gstin}`)
    if (business.address) doc.text(business.address)
    doc.moveDown().fontSize(10)
    doc.text(`Invoice: ${invoice.invoice_no}`)
    doc.text(`Date: ${String(invoice.created_at).slice(0, 10)}`)
    doc.text(`Customer: ${invoice.customer_name}`)
    doc.text(`Place of supply: ${invoice.place_of_supply || '-'}`)
    doc.moveDown()
    doc.fontSize(9).text('Item', 42, doc.y, { continued: true, width: 190 })
    doc.text('HSN', 235, doc.y, { continued: true, width: 60 })
    doc.text('Qty', 300, doc.y, { continued: true, width: 50 })
    doc.text('Rate', 355, doc.y, { continued: true, width: 75 })
    doc.text('GST', 435, doc.y, { continued: true, width: 45 })
    doc.text('Total', 485, doc.y, { width: 70, align: 'right' })
    doc.moveTo(42, doc.y + 4).lineTo(553, doc.y + 4).stroke()
    doc.moveDown(0.7)
    for (const item of items) {
      const y = doc.y
      doc.text(clean(item.name, 80), 42, y, { width: 185 })
      doc.text(clean(item.hsn, 20) || '-', 235, y, { width: 60 })
      doc.text(String(item.qty), 300, y, { width: 50 })
      doc.text(`INR ${money(item.price)}`, 355, y, { width: 75 })
      doc.text(`${item.taxRate}%`, 435, y, { width: 45 })
      doc.text(`INR ${money(item.lineTotal)}`, 485, y, { width: 70, align: 'right' })
      doc.moveDown(1.1)
    }
    doc.moveDown().fontSize(10)
    const x = 350
    doc.text(`Taxable: INR ${money(invoice.subtotal)}`, x, doc.y)
    doc.text(`CGST: INR ${money(invoice.cgst)}`, x, doc.y)
    doc.text(`SGST: INR ${money(invoice.sgst)}`, x, doc.y)
    doc.text(`IGST: INR ${money(invoice.igst)}`, x, doc.y)
    doc.fontSize(12).text(`Total: INR ${money(invoice.total)}`, x, doc.y)
    doc.fontSize(10).text(`Paid: INR ${money(invoice.paid)}`, x, doc.y)
    doc.text(`Due: INR ${money(Math.max(0, invoice.total - invoice.paid))}`, x, doc.y)
    doc.moveDown(2).fontSize(8).fillColor('#666').text('Generated by LocalBizOS. Verify statutory fields before filing.', 42, doc.y)
    doc.end()
  })
}

export function createLocalBizServer(options = {}) {
  const dbPath = options.dbPath || process.env.DB_FILE || process.env.SQLITE_FILE || path.join(__dirname, 'data', 'localbizos.db')
  const adminPassword = options.adminPassword || process.env.ADMIN_PASSWORD
  const sessionSecret = options.sessionSecret || process.env.SESSION_SECRET
  const adminUsername = options.adminUsername || process.env.ADMIN_USERNAME || 'admin'
  if (!adminPassword || adminPassword.length < 10) throw new Error('ADMIN_PASSWORD must be at least 10 characters')
  if (!sessionSecret || sessionSecret.length < 32) throw new Error('SESSION_SECRET must be at least 32 characters')
  if (dbPath !== ':memory:') mkdirSync(path.dirname(dbPath), { recursive: true })

  const db = new DatabaseSync(dbPath)
  db.exec(`PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS admins(id INTEGER PRIMARY KEY,username TEXT UNIQUE NOT NULL,password_hash TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS customers(id TEXT PRIMARY KEY,name TEXT NOT NULL,phone TEXT DEFAULT '',email TEXT DEFAULT '',address TEXT DEFAULT '',gstin TEXT DEFAULT '',state TEXT DEFAULT '',created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS suppliers(id TEXT PRIMARY KEY,name TEXT NOT NULL,phone TEXT DEFAULT '',gstin TEXT DEFAULT '',state TEXT DEFAULT '',created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS products(id TEXT PRIMARY KEY,name TEXT NOT NULL,sku TEXT DEFAULT '',hsn TEXT DEFAULT '',unit TEXT DEFAULT 'pcs',sale_price REAL DEFAULT 0,purchase_price REAL DEFAULT 0,stock REAL DEFAULT 0,low_stock REAL DEFAULT 5,tax_rate REAL DEFAULT 0,created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS invoices(id TEXT PRIMARY KEY,invoice_no TEXT UNIQUE NOT NULL,customer_id TEXT,customer_name TEXT NOT NULL,place_of_supply TEXT DEFAULT '',subtotal REAL NOT NULL,cgst REAL DEFAULT 0,sgst REAL DEFAULT 0,igst REAL DEFAULT 0,tax_total REAL NOT NULL,discount REAL DEFAULT 0,total REAL NOT NULL,paid REAL DEFAULT 0,status TEXT DEFAULT 'UNPAID',payment_mode TEXT DEFAULT 'CASH',created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS invoice_items(id TEXT PRIMARY KEY,invoice_id TEXT NOT NULL,product_id TEXT,name TEXT NOT NULL,hsn TEXT DEFAULT '',qty REAL NOT NULL,price REAL NOT NULL,tax_rate REAL DEFAULT 0,line_total REAL NOT NULL);
    CREATE TABLE IF NOT EXISTS purchases(id TEXT PRIMARY KEY,purchase_no TEXT UNIQUE NOT NULL,supplier_id TEXT,supplier_name TEXT NOT NULL,invoice_ref TEXT DEFAULT '',subtotal REAL NOT NULL,cgst REAL DEFAULT 0,sgst REAL DEFAULT 0,igst REAL DEFAULT 0,tax_total REAL NOT NULL,total REAL NOT NULL,paid REAL DEFAULT 0,status TEXT DEFAULT 'UNPAID',created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS purchase_items(id TEXT PRIMARY KEY,purchase_id TEXT NOT NULL,product_id TEXT,name TEXT NOT NULL,qty REAL NOT NULL,cost REAL NOT NULL,tax_rate REAL DEFAULT 0,line_total REAL NOT NULL);
    CREATE TABLE IF NOT EXISTS expenses(id TEXT PRIMARY KEY,category TEXT NOT NULL,note TEXT DEFAULT '',amount REAL NOT NULL,payment_mode TEXT DEFAULT 'CASH',created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS payments(id TEXT PRIMARY KEY,party_type TEXT DEFAULT 'CUSTOMER',party_name TEXT DEFAULT '',reference_type TEXT NOT NULL,reference_id TEXT DEFAULT '',amount REAL NOT NULL,mode TEXT DEFAULT 'CASH',note TEXT DEFAULT '',created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS documents(id TEXT PRIMARY KEY,doc_no TEXT UNIQUE NOT NULL,doc_type TEXT NOT NULL,party_name TEXT NOT NULL,total REAL NOT NULL,status TEXT DEFAULT 'OPEN',created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS document_items(id TEXT PRIMARY KEY,document_id TEXT NOT NULL,product_id TEXT,name TEXT NOT NULL,qty REAL NOT NULL,rate REAL NOT NULL,tax_rate REAL DEFAULT 0,line_total REAL NOT NULL);
    CREATE TABLE IF NOT EXISTS adjustments(id TEXT PRIMARY KEY,note_no TEXT UNIQUE NOT NULL,note_type TEXT NOT NULL,party_name TEXT DEFAULT '',reference_type TEXT DEFAULT '',reference_id TEXT DEFAULT '',amount REAL NOT NULL,reason TEXT DEFAULT '',created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sales_returns(id TEXT PRIMARY KEY,return_no TEXT UNIQUE NOT NULL,invoice_id TEXT NOT NULL,invoice_no TEXT NOT NULL,customer_name TEXT NOT NULL,amount REAL NOT NULL,reason TEXT DEFAULT '',created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS purchase_returns(id TEXT PRIMARY KEY,return_no TEXT UNIQUE NOT NULL,purchase_id TEXT NOT NULL,purchase_no TEXT NOT NULL,supplier_name TEXT NOT NULL,amount REAL NOT NULL,reason TEXT DEFAULT '',created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS inbox(id TEXT PRIMARY KEY,source TEXT NOT NULL,filename TEXT DEFAULT '',status TEXT DEFAULT 'NEEDS_OCR_PROVIDER',extracted_json TEXT DEFAULT '',created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS leads(id TEXT PRIMARY KEY,name TEXT NOT NULL,need TEXT NOT NULL,status TEXT DEFAULT 'NEW',created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS bookings(id TEXT PRIMARY KEY,name TEXT NOT NULL,phone TEXT NOT NULL,service TEXT NOT NULL,date TEXT NOT NULL,time TEXT NOT NULL,status TEXT DEFAULT 'PENDING',created_at TEXT NOT NULL);
  `)
  ensureColumn(db, 'payments', 'direction', "TEXT DEFAULT 'IN'")

  if (!db.prepare('SELECT id FROM admins WHERE username=?').get(adminUsername)) {
    db.prepare('INSERT INTO admins(username,password_hash) VALUES(?,?)').run(adminUsername, hashPassword(adminPassword))
  }

  const attempts = new Map()
  const auth = req => verifySession((req.headers.authorization || '').replace(/^Bearer\s+/i, ''), sessionSecret)
  function requireAuth(req, res) {
    if (!auth(req)) { json(res, 401, { error: 'unauthorized' }); return false }
    return true
  }

  const server = http.createServer(async (req, res) => {
    try {
      const u = new URL(req.url, 'http://localhost')
      const p = u.pathname

      if (p === '/api/health' && req.method === 'GET') return json(res, 200, {
        ok: true, service: 'LocalBizOS', version: 8,
        modules: ['gst','billing','inventory','suppliers','purchases','payments','pdf','qr','ocr','whatsapp','gstr','documents','returns','assistant']
      })

      if (p === '/api/leads' && req.method === 'POST') {
        const x = await bodyJson(req), name = clean(x.name, 100), need = clean(x.need, 1000)
        if (!name || !need) return json(res, 400, { error: 'name_and_need_required' })
        const r = { id: id(), name, need, status: 'NEW', createdAt: now() }
        db.prepare('INSERT INTO leads VALUES(?,?,?,?,?)').run(r.id, r.name, r.need, r.status, r.createdAt)
        return json(res, 201, r)
      }
      if (p === '/api/bookings' && req.method === 'POST') {
        const x = await bodyJson(req)
        const r = { id:id(), name:clean(x.name,100), phone:clean(x.phone,30), service:clean(x.service,150), date:clean(x.date,20), time:clean(x.time,20), status:'PENDING', createdAt:now() }
        if (!r.name || !r.phone || !r.service || !r.date || !r.time) return json(res, 400, { error:'missing_booking_fields' })
        db.prepare('INSERT INTO bookings VALUES(?,?,?,?,?,?,?,?)').run(r.id,r.name,r.phone,r.service,r.date,r.time,r.status,r.createdAt)
        return json(res, 201, r)
      }

      if (p === '/api/admin/login' && req.method === 'POST') {
        const ip = req.socket.remoteAddress || 'unknown'
        const a = attempts.get(ip) || { count: 0, until: 0 }
        if (a.until > Date.now()) return json(res, 429, { error: 'too_many_attempts' })
        const x = await bodyJson(req)
        const row = db.prepare('SELECT username,password_hash FROM admins WHERE username=?').get(clean(x.username,64))
        if (!row || !verifyPassword(clean(x.password,256), row.password_hash)) {
          a.count++
          if (a.count >= 5) { a.until = Date.now() + 300000; a.count = 0 }
          attempts.set(ip, a)
          return json(res, 401, { error: 'invalid_credentials' })
        }
        attempts.delete(ip)
        return json(res, 200, { token: signSession({ sub: row.username, exp: Date.now() + SESSION_TTL_MS }, sessionSecret) })
      }
      if (p.startsWith('/api/admin/') && !requireAuth(req, res)) return

      if (p === '/api/admin/customers' && req.method === 'GET') return json(res,200,db.prepare('SELECT id,name,phone,email,address,gstin,state,created_at createdAt FROM customers ORDER BY created_at DESC').all())
      if (p === '/api/admin/customers' && req.method === 'POST') {
        const x=await bodyJson(req),r={id:id(),name:clean(x.name,120),phone:clean(x.phone,30),email:clean(x.email,120),address:clean(x.address,300),gstin:clean(x.gstin,30),state:clean(x.state,80),createdAt:now()}
        if(!r.name)return json(res,400,{error:'customer_name_required'})
        db.prepare('INSERT INTO customers VALUES(?,?,?,?,?,?,?,?)').run(r.id,r.name,r.phone,r.email,r.address,r.gstin,r.state,r.createdAt)
        return json(res,201,r)
      }
      if (p === '/api/admin/suppliers' && req.method === 'GET') return json(res,200,db.prepare('SELECT id,name,phone,gstin,state,created_at createdAt FROM suppliers ORDER BY created_at DESC').all())
      if (p === '/api/admin/suppliers' && req.method === 'POST') {
        const x=await bodyJson(req),r={id:id(),name:clean(x.name,120),phone:clean(x.phone,30),gstin:clean(x.gstin,30),state:clean(x.state,80),createdAt:now()}
        if(!r.name)return json(res,400,{error:'supplier_name_required'})
        db.prepare('INSERT INTO suppliers VALUES(?,?,?,?,?,?)').run(r.id,r.name,r.phone,r.gstin,r.state,r.createdAt)
        return json(res,201,r)
      }
      if (p === '/api/admin/products' && req.method === 'GET') return json(res,200,db.prepare('SELECT id,name,sku,hsn,unit,sale_price salePrice,purchase_price purchasePrice,stock,low_stock lowStock,tax_rate taxRate,created_at createdAt FROM products ORDER BY created_at DESC').all())
      if (p === '/api/admin/products' && req.method === 'POST') {
        const x=await bodyJson(req),r={id:id(),name:clean(x.name,140),sku:clean(x.sku,60),hsn:clean(x.hsn,20),unit:clean(x.unit,20)||'pcs',salePrice:Math.max(0,num(x.salePrice)),purchasePrice:Math.max(0,num(x.purchasePrice)),stock:num(x.stock),lowStock:Math.max(0,num(x.lowStock,5)),taxRate:Math.max(0,num(x.taxRate)),createdAt:now()}
        if(!r.name)return json(res,400,{error:'product_name_required'})
        db.prepare('INSERT INTO products VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(r.id,r.name,r.sku,r.hsn,r.unit,r.salePrice,r.purchasePrice,r.stock,r.lowStock,r.taxRate,r.createdAt)
        return json(res,201,r)
      }

      if (p === '/api/admin/invoices' && req.method === 'GET') return json(res,200,db.prepare('SELECT id,invoice_no invoiceNo,customer_id customerId,customer_name customerName,place_of_supply placeOfSupply,subtotal,cgst,sgst,igst,tax_total taxTotal,discount,total,paid,status,payment_mode paymentMode,created_at createdAt FROM invoices ORDER BY created_at DESC').all())
      if (p === '/api/admin/invoices' && req.method === 'POST') {
        const x=await bodyJson(req),items=Array.isArray(x.items)?x.items.slice(0,100):[]
        if(!items.length)return json(res,400,{error:'invoice_items_required'})
        const sellerState=clean(x.sellerState,80)||process.env.BUSINESS_STATE||'West Bengal',place=clean(x.placeOfSupply,80)||sellerState
        const customerName=clean(x.customerName,120)||'Walk-in customer'
        const matchedCustomer = clean(x.customerId,80) ? null : db.prepare('SELECT id FROM customers WHERE lower(name)=lower(?) LIMIT 1').get(customerName)
        const customerId = clean(x.customerId,80)||matchedCustomer?.id||null
        let subtotal=0,cgst=0,sgst=0,igst=0
        const normalized=items.map(i=>{const qty=Math.max(.001,num(i.qty,1)),price=Math.max(0,num(i.price)),rate=Math.max(0,num(i.taxRate)),base=qty*price,t=taxSplit(base,rate,sellerState,place);subtotal+=base;cgst+=t.cgst;sgst+=t.sgst;igst+=t.igst;return{id:id(),productId:clean(i.productId,80)||null,name:clean(i.name,160)||'Item',hsn:clean(i.hsn,20),qty,price,taxRate:rate,lineTotal:base+t.cgst+t.sgst+t.igst}})
        const discount=Math.max(0,num(x.discount)),taxTotal=cgst+sgst+igst,total=Math.max(0,subtotal+taxTotal-discount),paid=Math.min(total,Math.max(0,num(x.paid))),status=invoiceStatus(total,paid),invoiceId=id(),invoiceNo=`INV-${Date.now().toString().slice(-9)}`,createdAt=now()
        db.exec('BEGIN')
        try {
          db.prepare('INSERT INTO invoices VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(invoiceId,invoiceNo,customerId,customerName,place,subtotal,cgst,sgst,igst,taxTotal,discount,total,paid,status,clean(x.paymentMode,30)||'CASH',createdAt)
          const ins=db.prepare('INSERT INTO invoice_items VALUES(?,?,?,?,?,?,?,?,?)'),dec=db.prepare('UPDATE products SET stock=stock-? WHERE id=?')
          for(const i of normalized){ins.run(i.id,invoiceId,i.productId,i.name,i.hsn,i.qty,i.price,i.taxRate,i.lineTotal);if(i.productId)dec.run(i.qty,i.productId)}
          if (paid > 0) db.prepare('INSERT INTO payments(id,party_type,party_name,reference_type,reference_id,amount,mode,note,created_at,direction) VALUES(?,?,?,?,?,?,?,?,?,?)').run(id(),'CUSTOMER',customerName,'INVOICE',invoiceId,paid,clean(x.paymentMode,30)||'CASH','Invoice payment',createdAt,'IN')
          db.exec('COMMIT')
        } catch(e){db.exec('ROLLBACK');throw e}
        return json(res,201,{id:invoiceId,invoiceNo,customerId,customerName,subtotal,cgst,sgst,igst,taxTotal,total,paid,status,placeOfSupply:place})
      }

      const printMatch=p.match(/^\/api\/admin\/invoices\/([^/]+)\/print$/)
      if(printMatch&&req.method==='GET'){
        const inv=db.prepare('SELECT * FROM invoices WHERE id=?').get(printMatch[1]);if(!inv)return json(res,404,{error:'invoice_not_found'})
        const items=db.prepare('SELECT name,hsn,qty,price,tax_rate taxRate,line_total lineTotal FROM invoice_items WHERE invoice_id=?').all(printMatch[1])
        const rows=items.map(i=>`<tr><td>${clean(i.name,100)}</td><td>${clean(i.hsn,20)||'-'}</td><td>${i.qty}</td><td>INR ${money(i.price)}</td><td>${i.taxRate}%</td><td>INR ${money(i.lineTotal)}</td></tr>`).join('')
        const html=`<!doctype html><html><head><meta charset="utf-8"><title>${inv.invoice_no}</title><style>body{font-family:Arial,sans-serif;color:#111;padding:36px;max-width:900px;margin:auto}table{width:100%;border-collapse:collapse;margin-top:24px}th,td{padding:10px;border-bottom:1px solid #ddd;text-align:left}.t{margin-left:auto;width:320px}.t div{display:flex;justify-content:space-between;padding:5px}@media print{button{display:none}}</style></head><body><button onclick="window.print()">Print / Save PDF</button><h1>Tax Invoice</h1><h3>${clean(process.env.BUSINESS_NAME,120)||'My Business'}</h3><p>${inv.invoice_no} · ${String(inv.created_at).slice(0,10)} · ${inv.customer_name}</p><table><tr><th>Item</th><th>HSN</th><th>Qty</th><th>Rate</th><th>GST</th><th>Total</th></tr>${rows}</table><div class="t"><div><span>Taxable</span><b>INR ${money(inv.subtotal)}</b></div><div><span>CGST</span><b>INR ${money(inv.cgst)}</b></div><div><span>SGST</span><b>INR ${money(inv.sgst)}</b></div><div><span>IGST</span><b>INR ${money(inv.igst)}</b></div><div><span>Total</span><b>INR ${money(inv.total)}</b></div><div><span>Due</span><b>INR ${money(Math.max(0,inv.total-inv.paid))}</b></div></div></body></html>`
        res.writeHead(200,{'content-type':'text/html; charset=utf-8','cache-control':'no-store'});return res.end(html)
      }
      const pdfMatch=p.match(/^\/api\/admin\/invoices\/([^/]+)\/pdf$/)
      if(pdfMatch&&req.method==='GET'){
        const inv=db.prepare('SELECT * FROM invoices WHERE id=?').get(pdfMatch[1]);if(!inv)return json(res,404,{error:'invoice_not_found'})
        const items=db.prepare('SELECT name,hsn,qty,price,tax_rate taxRate,line_total lineTotal FROM invoice_items WHERE invoice_id=?').all(pdfMatch[1])
        const pdf=await pdfBuffer(inv,items,{name:clean(process.env.BUSINESS_NAME,120)||'My Business',gstin:clean(process.env.BUSINESS_GSTIN,30),address:clean(process.env.BUSINESS_ADDRESS,300)})
        res.writeHead(200,{'content-type':'application/pdf','content-disposition':`attachment; filename="${inv.invoice_no}.pdf"`,'cache-control':'no-store'});return res.end(pdf)
      }

      if (p === '/api/admin/purchases' && req.method === 'GET') return json(res,200,db.prepare('SELECT id,purchase_no purchaseNo,supplier_id supplierId,supplier_name supplierName,invoice_ref invoiceRef,subtotal,cgst,sgst,igst,tax_total taxTotal,total,paid,status,created_at createdAt FROM purchases ORDER BY created_at DESC').all())
      if (p === '/api/admin/purchases' && req.method === 'POST') {
        const x=await bodyJson(req),items=Array.isArray(x.items)?x.items.slice(0,100):[]
        if(!items.length)return json(res,400,{error:'purchase_items_required'})
        const businessState=clean(x.businessState,80)||process.env.BUSINESS_STATE||'West Bengal',supplierState=clean(x.supplierState,80)||businessState,supplierName=clean(x.supplierName,120)||'Supplier'
        const matchedSupplier = clean(x.supplierId,80) ? null : db.prepare('SELECT id FROM suppliers WHERE lower(name)=lower(?) LIMIT 1').get(supplierName)
        const supplierId = clean(x.supplierId,80)||matchedSupplier?.id||null
        let subtotal=0,cgst=0,sgst=0,igst=0
        const normalized=items.map(i=>{const qty=Math.max(.001,num(i.qty,1)),cost=Math.max(0,num(i.cost)),rate=Math.max(0,num(i.taxRate)),base=qty*cost,t=taxSplit(base,rate,businessState,supplierState);subtotal+=base;cgst+=t.cgst;sgst+=t.sgst;igst+=t.igst;return{id:id(),productId:clean(i.productId,80)||null,name:clean(i.name,160)||'Item',qty,cost,taxRate:rate,lineTotal:base+t.cgst+t.sgst+t.igst}})
        const taxTotal=cgst+sgst+igst,total=subtotal+taxTotal,paid=Math.min(total,Math.max(0,num(x.paid))),status=invoiceStatus(total,paid),purchaseId=id(),purchaseNo=`PUR-${Date.now().toString().slice(-9)}`,createdAt=now()
        db.exec('BEGIN')
        try{
          db.prepare('INSERT INTO purchases VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(purchaseId,purchaseNo,supplierId,supplierName,clean(x.invoiceRef,80),subtotal,cgst,sgst,igst,taxTotal,total,paid,status,createdAt)
          const ins=db.prepare('INSERT INTO purchase_items VALUES(?,?,?,?,?,?,?,?)'),inc=db.prepare('UPDATE products SET stock=stock+?,purchase_price=? WHERE id=?')
          for(const i of normalized){ins.run(i.id,purchaseId,i.productId,i.name,i.qty,i.cost,i.taxRate,i.lineTotal);if(i.productId)inc.run(i.qty,i.cost,i.productId)}
          if (paid > 0) db.prepare('INSERT INTO payments(id,party_type,party_name,reference_type,reference_id,amount,mode,note,created_at,direction) VALUES(?,?,?,?,?,?,?,?,?,?)').run(id(),'SUPPLIER',supplierName,'PURCHASE',purchaseId,paid,clean(x.paymentMode,30)||'CASH','Purchase payment',createdAt,'OUT')
          db.exec('COMMIT')
        }catch(e){db.exec('ROLLBACK');throw e}
        return json(res,201,{id:purchaseId,purchaseNo,total,cgst,sgst,igst,status})
      }

      if (p === '/api/admin/expenses' && req.method === 'GET') return json(res,200,db.prepare('SELECT id,category,note,amount,payment_mode paymentMode,created_at createdAt FROM expenses ORDER BY created_at DESC').all())
      if (p === '/api/admin/expenses' && req.method === 'POST') {
        const x=await bodyJson(req),r={id:id(),category:clean(x.category,80),note:clean(x.note,300),amount:Math.max(0,num(x.amount)),paymentMode:clean(x.paymentMode,30)||'CASH',createdAt:now()}
        if(!r.category||!r.amount)return json(res,400,{error:'category_and_amount_required'})
        db.prepare('INSERT INTO expenses VALUES(?,?,?,?,?,?)').run(r.id,r.category,r.note,r.amount,r.paymentMode,r.createdAt)
        db.prepare('INSERT INTO payments(id,party_type,party_name,reference_type,reference_id,amount,mode,note,created_at,direction) VALUES(?,?,?,?,?,?,?,?,?,?)').run(id(),'OTHER',r.category,'EXPENSE',r.id,r.amount,r.paymentMode,r.note,r.createdAt,'OUT')
        return json(res,201,r)
      }

      if (p === '/api/admin/payments' && req.method === 'GET') return json(res,200,db.prepare('SELECT id,party_type partyType,party_name partyName,reference_type referenceType,reference_id referenceId,amount,mode,note,created_at createdAt,direction FROM payments ORDER BY created_at DESC').all())
      if (p === '/api/admin/payments' && req.method === 'POST') {
        const x=await bodyJson(req),amount=Math.max(0,num(x.amount)),referenceType=clean(x.referenceType,30)||'MANUAL',referenceId=clean(x.referenceId,80),mode=clean(x.mode,30)||'CASH'
        if(!amount)return json(res,400,{error:'amount_required'})
        let partyName=clean(x.partyName,120),finalAmount=amount,direction=clean(x.direction,3).toUpperCase()==='OUT'?'OUT':'IN'
        if(referenceType==='INVOICE'&&referenceId){const inv=db.prepare('SELECT customer_name,total,paid FROM invoices WHERE id=?').get(referenceId);if(!inv)return json(res,404,{error:'invoice_not_found'});partyName=partyName||inv.customer_name;finalAmount=Math.min(amount,Math.max(0,inv.total-inv.paid));const newPaid=inv.paid+finalAmount;db.prepare('UPDATE invoices SET paid=?,status=?,payment_mode=? WHERE id=?').run(newPaid,invoiceStatus(inv.total,newPaid),mode,referenceId);direction='IN'}
        if(referenceType==='PURCHASE'&&referenceId){const pur=db.prepare('SELECT supplier_name,total,paid FROM purchases WHERE id=?').get(referenceId);if(!pur)return json(res,404,{error:'purchase_not_found'});partyName=partyName||pur.supplier_name;finalAmount=Math.min(amount,Math.max(0,pur.total-pur.paid));const newPaid=pur.paid+finalAmount;db.prepare('UPDATE purchases SET paid=?,status=? WHERE id=?').run(newPaid,invoiceStatus(pur.total,newPaid),referenceId);direction='OUT'}
        const r={id:id(),partyType:clean(x.partyType,30)||(direction==='OUT'?'SUPPLIER':'CUSTOMER'),partyName,referenceType,referenceId,amount:finalAmount,mode,note:clean(x.note,200),createdAt:now(),direction}
        db.prepare('INSERT INTO payments(id,party_type,party_name,reference_type,reference_id,amount,mode,note,created_at,direction) VALUES(?,?,?,?,?,?,?,?,?,?)').run(r.id,r.partyType,r.partyName,r.referenceType,r.referenceId,r.amount,r.mode,r.note,r.createdAt,r.direction)
        return json(res,201,r)
      }
      if (p === '/api/admin/ledger' && req.method === 'GET') {
        const totals=db.prepare("SELECT COALESCE(SUM(CASE WHEN direction='IN' THEN amount ELSE 0 END),0) moneyIn,COALESCE(SUM(CASE WHEN direction='OUT' THEN amount ELSE 0 END),0) moneyOut FROM payments").get()
        const customerDue=db.prepare('SELECT COALESCE(SUM(total-paid),0) v FROM invoices').get().v
        const supplierDue=db.prepare('SELECT COALESCE(SUM(total-paid),0) v FROM purchases').get().v
        return json(res,200,{...totals,netCash:totals.moneyIn-totals.moneyOut,customerDue,supplierDue})
      }

      if (p === '/api/admin/documents' && req.method === 'GET') return json(res,200,db.prepare('SELECT id,doc_no docNo,doc_type docType,party_name partyName,total,status,created_at createdAt FROM documents ORDER BY created_at DESC').all())
      if (p === '/api/admin/documents' && req.method === 'POST') {
        const x=await bodyJson(req),type=clean(x.docType,30).toUpperCase(),allowed=['QUOTATION','PROFORMA','PURCHASE_ORDER','DELIVERY_CHALLAN']
        if(!allowed.includes(type))return json(res,400,{error:'invalid_document_type'})
        const items=Array.isArray(x.items)?x.items.slice(0,100):[]
        const normalized=items.map(i=>{const qty=Math.max(.001,num(i.qty,1)),rate=Math.max(0,num(i.rate??i.price)),taxRate=Math.max(0,num(i.taxRate)),lineTotal=qty*rate*(1+taxRate/100);return{id:id(),productId:clean(i.productId,80)||null,name:clean(i.name,160)||'Item',qty,rate,taxRate,lineTotal}})
        const total=normalized.length?normalized.reduce((s,i)=>s+i.lineTotal,0):Math.max(0,num(x.total))
        const prefix={QUOTATION:'QUO',PROFORMA:'PRO',PURCHASE_ORDER:'PO',DELIVERY_CHALLAN:'DC'}[type]
        const r={id:id(),docNo:`${prefix}-${Date.now().toString().slice(-9)}`,docType:type,partyName:clean(x.partyName,120)||'Party',total,status:'OPEN',createdAt:now()}
        db.exec('BEGIN')
        try{db.prepare('INSERT INTO documents VALUES(?,?,?,?,?,?,?)').run(r.id,r.docNo,r.docType,r.partyName,r.total,r.status,r.createdAt);const ins=db.prepare('INSERT INTO document_items VALUES(?,?,?,?,?,?,?,?)');for(const i of normalized)ins.run(i.id,r.id,i.productId,i.name,i.qty,i.rate,i.taxRate,i.lineTotal);db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}
        return json(res,201,{...r,items:normalized})
      }

      if (p === '/api/admin/adjustments' && req.method === 'GET') return json(res,200,db.prepare('SELECT id,note_no noteNo,note_type noteType,party_name partyName,reference_type referenceType,reference_id referenceId,amount,reason,created_at createdAt FROM adjustments ORDER BY created_at DESC').all())
      if (p === '/api/admin/adjustments' && req.method === 'POST') {
        const x=await bodyJson(req),type=clean(x.noteType,20).toUpperCase()
        if(!['CREDIT_NOTE','DEBIT_NOTE'].includes(type))return json(res,400,{error:'invalid_note_type'})
        const amount=Math.max(0,num(x.amount));if(!amount)return json(res,400,{error:'amount_required'})
        const r={id:id(),noteNo:`${type==='CREDIT_NOTE'?'CN':'DN'}-${Date.now().toString().slice(-9)}`,noteType:type,partyName:clean(x.partyName,120),referenceType:clean(x.referenceType,30),referenceId:clean(x.referenceId,80),amount,reason:clean(x.reason,250),createdAt:now()}
        db.prepare('INSERT INTO adjustments VALUES(?,?,?,?,?,?,?,?,?)').run(r.id,r.noteNo,r.noteType,r.partyName,r.referenceType,r.referenceId,r.amount,r.reason,r.createdAt)
        return json(res,201,r)
      }

      if (p === '/api/admin/returns' && req.method === 'GET') return json(res,200,db.prepare('SELECT id,return_no returnNo,invoice_id invoiceId,invoice_no invoiceNo,customer_name customerName,amount,reason,created_at createdAt FROM sales_returns ORDER BY created_at DESC').all())
      if (p === '/api/admin/returns' && req.method === 'POST') {
        const x=await bodyJson(req),invoiceId=clean(x.invoiceId,80),inv=db.prepare('SELECT id,invoice_no,customer_name,total,paid FROM invoices WHERE id=?').get(invoiceId)
        if(!inv)return json(res,404,{error:'invoice_not_found'})
        const amount=Math.min(Math.max(0,num(x.amount)),inv.total);if(!amount)return json(res,400,{error:'return_amount_required'})
        const items=Array.isArray(x.items)?x.items.slice(0,100):[]
        const r={id:id(),returnNo:`SR-${Date.now().toString().slice(-9)}`,invoiceId,invoiceNo:inv.invoice_no,customerName:inv.customer_name,amount,reason:clean(x.reason,250),createdAt:now()}
        db.exec('BEGIN')
        try{db.prepare('INSERT INTO sales_returns VALUES(?,?,?,?,?,?,?,?)').run(r.id,r.returnNo,r.invoiceId,r.invoiceNo,r.customerName,r.amount,r.reason,r.createdAt);for(const i of items){const q=Math.max(0,num(i.qty));if(q&&clean(i.productId,80))db.prepare('UPDATE products SET stock=stock+? WHERE id=?').run(q,clean(i.productId,80))}db.prepare('INSERT INTO adjustments VALUES(?,?,?,?,?,?,?,?,?)').run(id(),`CN-${Date.now().toString().slice(-9)}`,'CREDIT_NOTE',r.customerName,'INVOICE',invoiceId,amount,r.reason,r.createdAt);db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}
        return json(res,201,r)
      }
      if (p === '/api/admin/purchase-returns' && req.method === 'GET') return json(res,200,db.prepare('SELECT id,return_no returnNo,purchase_id purchaseId,purchase_no purchaseNo,supplier_name supplierName,amount,reason,created_at createdAt FROM purchase_returns ORDER BY created_at DESC').all())
      if (p === '/api/admin/purchase-returns' && req.method === 'POST') {
        const x=await bodyJson(req),purchaseId=clean(x.purchaseId,80),pur=db.prepare('SELECT id,purchase_no,supplier_name,total FROM purchases WHERE id=?').get(purchaseId)
        if(!pur)return json(res,404,{error:'purchase_not_found'})
        const amount=Math.min(Math.max(0,num(x.amount)),pur.total);if(!amount)return json(res,400,{error:'return_amount_required'})
        const items=Array.isArray(x.items)?x.items.slice(0,100):[]
        const r={id:id(),returnNo:`PR-${Date.now().toString().slice(-9)}`,purchaseId,purchaseNo:pur.purchase_no,supplierName:pur.supplier_name,amount,reason:clean(x.reason,250),createdAt:now()}
        db.exec('BEGIN')
        try{db.prepare('INSERT INTO purchase_returns VALUES(?,?,?,?,?,?,?,?)').run(r.id,r.returnNo,r.purchaseId,r.purchaseNo,r.supplierName,r.amount,r.reason,r.createdAt);for(const i of items){const q=Math.max(0,num(i.qty));if(q&&clean(i.productId,80))db.prepare('UPDATE products SET stock=stock-? WHERE id=?').run(q,clean(i.productId,80))}db.prepare('INSERT INTO adjustments VALUES(?,?,?,?,?,?,?,?,?)').run(id(),`DN-${Date.now().toString().slice(-9)}`,'DEBIT_NOTE',r.supplierName,'PURCHASE',purchaseId,amount,r.reason,r.createdAt);db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}
        return json(res,201,r)
      }

      if (p === '/api/admin/summary' && req.method === 'GET') {
        const q=s=>db.prepare(s).get().v
        const sales=q('SELECT COALESCE(SUM(total),0) v FROM invoices'),collected=q('SELECT COALESCE(SUM(paid),0) v FROM invoices'),expenses=q('SELECT COALESCE(SUM(amount),0) v FROM expenses'),purchases=q('SELECT COALESCE(SUM(total),0) v FROM purchases')
        return json(res,200,{sales,collected,due:sales-collected,expenses,purchases,profit:sales-expenses-purchases,customers:q('SELECT COUNT(*) v FROM customers'),suppliers:q('SELECT COUNT(*) v FROM suppliers'),products:q('SELECT COUNT(*) v FROM products'),lowStock:q('SELECT COUNT(*) v FROM products WHERE stock<=low_stock'),invoices:q('SELECT COUNT(*) v FROM invoices')})
      }
      if (p === '/api/admin/reports/gst' && req.method === 'GET') {
        const sales=db.prepare('SELECT COALESCE(SUM(subtotal),0) taxable,COALESCE(SUM(cgst),0) cgst,COALESCE(SUM(sgst),0) sgst,COALESCE(SUM(igst),0) igst,COALESCE(SUM(total),0) gross FROM invoices').get(),purchases=db.prepare('SELECT COALESCE(SUM(subtotal),0) taxable,COALESCE(SUM(cgst),0) cgst,COALESCE(SUM(sgst),0) sgst,COALESCE(SUM(igst),0) igst,COALESCE(SUM(total),0) gross FROM purchases').get()
        return json(res,200,{sales,purchases,netTax:{cgst:sales.cgst-purchases.cgst,sgst:sales.sgst-purchases.sgst,igst:sales.igst-purchases.igst}})
      }
      if (p === '/api/admin/reports/gstr1' && req.method === 'GET') {
        const b2b=db.prepare(`SELECT i.invoice_no invoiceNo,i.created_at date,i.customer_name customerName,c.gstin,i.place_of_supply placeOfSupply,i.subtotal taxable,i.cgst,i.sgst,i.igst,i.total FROM invoices i JOIN customers c ON c.id=i.customer_id WHERE c.gstin<>'' ORDER BY i.created_at`).all()
        const b2c=db.prepare(`SELECT i.invoice_no invoiceNo,i.created_at date,i.customer_name customerName,i.place_of_supply placeOfSupply,i.subtotal taxable,i.cgst,i.sgst,i.igst,i.total FROM invoices i LEFT JOIN customers c ON c.id=i.customer_id WHERE COALESCE(c.gstin,'')='' ORDER BY i.created_at`).all()
        const hsn=db.prepare(`SELECT COALESCE(hsn,'') hsn,SUM(qty) quantity,SUM(qty*price) taxable,SUM(line_total-qty*price) tax,SUM(line_total) gross FROM invoice_items GROUP BY hsn ORDER BY taxable DESC`).all()
        return json(res,200,{report:'GSTR-1 preparation data',b2b,b2c,hsn,filingReady:false,disclaimer:'Review GSTIN, place of supply and statutory rules before filing.'})
      }
      if (p === '/api/admin/reports/gstr3b' && req.method === 'GET') {
        const outward=db.prepare('SELECT COALESCE(SUM(subtotal),0) taxable,COALESCE(SUM(cgst),0) cgst,COALESCE(SUM(sgst),0) sgst,COALESCE(SUM(igst),0) igst FROM invoices').get()
        const inward=db.prepare('SELECT COALESCE(SUM(subtotal),0) taxable,COALESCE(SUM(cgst),0) cgst,COALESCE(SUM(sgst),0) sgst,COALESCE(SUM(igst),0) igst FROM purchases').get()
        return json(res,200,{report:'GSTR-3B preparation data',outwardTaxable:outward.taxable,outputTax:{cgst:outward.cgst,sgst:outward.sgst,igst:outward.igst},eligibleInputTaxCredit:{cgst:inward.cgst,sgst:inward.sgst,igst:inward.igst},netTax:{cgst:outward.cgst-inward.cgst,sgst:outward.sgst-inward.sgst,igst:outward.igst-inward.igst},filingReady:false,disclaimer:'This is preparation data, not an official GST filing.'})
      }
      if (p === '/api/admin/reports/invoices.csv' && req.method === 'GET') {
        const rows=db.prepare('SELECT invoice_no,customer_name,place_of_supply,subtotal,cgst,sgst,igst,total,paid,status,created_at FROM invoices ORDER BY created_at DESC').all()
        const csv=['Invoice No,Customer,Place of Supply,Taxable,CGST,SGST,IGST,Total,Paid,Status,Date',...rows.map(r=>[r.invoice_no,r.customer_name,r.place_of_supply,r.subtotal,r.cgst,r.sgst,r.igst,r.total,r.paid,r.status,r.created_at].map(csvEscape).join(','))].join('\n')
        res.writeHead(200,{'content-type':'text/csv; charset=utf-8','content-disposition':'attachment; filename="localbizos-invoices.csv"'});return res.end(csv)
      }
      if (p === '/api/admin/reports/tally.xml' && req.method === 'GET') {
        const rows=db.prepare('SELECT invoice_no,customer_name,total,created_at FROM invoices ORDER BY created_at DESC').all()
        const xml=`<ENVELOPE><HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER><BODY><IMPORTDATA><REQUESTDATA>${rows.map(r=>`<TALLYMESSAGE><VOUCHER VCHTYPE="Sales"><DATE>${String(r.created_at).slice(0,10).replaceAll('-','')}</DATE><VOUCHERNUMBER>${r.invoice_no}</VOUCHERNUMBER><PARTYLEDGERNAME>${r.customer_name}</PARTYLEDGERNAME><AMOUNT>${r.total}</AMOUNT></VOUCHER></TALLYMESSAGE>`).join('')}</REQUESTDATA></IMPORTDATA></BODY></ENVELOPE>`
        res.writeHead(200,{'content-type':'application/xml; charset=utf-8','content-disposition':'attachment; filename="localbizos-tally.xml"'});return res.end(xml)
      }

      if (p === '/api/admin/qr' && req.method === 'POST') {
        const x=await bodyJson(req),upi=clean(x.upiId,120)||clean(process.env.BUSINESS_UPI_ID,120),amount=Math.max(0,num(x.amount)),name=clean(x.name,120)||clean(process.env.BUSINESS_NAME,120)||'LocalBizOS',note=clean(x.note,120)||'Payment'
        if(!upi)return json(res,400,{error:'upi_id_required'})
        const uri=`upi://pay?pa=${encodeURIComponent(upi)}&pn=${encodeURIComponent(name)}&am=${amount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(note)}`
        const dataUrl=await QRCode.toDataURL(uri,{width:512,margin:2,color:{dark:safeQrColor(x.darkColor,'#111111'),light:safeQrColor(x.lightColor,'#ffffff')}})
        return json(res,200,{upiUri:uri,dataUrl,amount,name,branding:{darkColor:safeQrColor(x.darkColor,'#111111'),lightColor:safeQrColor(x.lightColor,'#ffffff')}})
      }

      if (p === '/api/admin/inbox' && req.method === 'GET') return json(res,200,db.prepare('SELECT id,source,filename,status,extracted_json extractedJson,created_at createdAt FROM inbox ORDER BY created_at DESC').all())
      if (p === '/api/admin/inbox' && req.method === 'POST') {
        const x=await bodyJson(req),r={id:id(),source:clean(x.source,40)||'share',filename:clean(x.filename,200),status:'NEEDS_OCR_PROVIDER',extractedJson:JSON.stringify(x.extracted||{}),createdAt:now()}
        db.prepare('INSERT INTO inbox VALUES(?,?,?,?,?,?)').run(r.id,r.source,r.filename,r.status,r.extractedJson,r.createdAt)
        return json(res,201,{...r,ocrReady:Boolean(process.env.OCR_PROVIDER_URL)})
      }
      if (p === '/api/admin/ocr' && req.method === 'POST') {
        const x=await bodyJson(req),provider=clean(process.env.OCR_PROVIDER_URL,1000)
        if(!provider)return json(res,503,{error:'ocr_provider_not_configured',configured:false})
        const filename=clean(x.filename,200),mimeType=clean(x.mimeType,100)||'application/octet-stream',dataBase64=clean(x.dataBase64,MAX_BODY)
        if(!dataBase64)return json(res,400,{error:'data_base64_required'})
        const headers={'content-type':'application/json'}
        if(process.env.OCR_API_KEY)headers.authorization=`Bearer ${process.env.OCR_API_KEY}`
        const response=await fetch(provider,{method:'POST',headers,body:JSON.stringify({filename,mimeType,dataBase64,purpose:'purchase_invoice_extraction'})})
        const raw=await response.text();let parsed
        try{parsed=JSON.parse(raw)}catch{parsed={raw:raw.slice(0,20000)}}
        if(!response.ok)return json(res,502,{error:'ocr_provider_failed',providerStatus:response.status,details:parsed})
        const r={id:id(),source:'ocr',filename,status:'REVIEW_REQUIRED',extractedJson:JSON.stringify(parsed),createdAt:now()}
        db.prepare('INSERT INTO inbox VALUES(?,?,?,?,?,?)').run(r.id,r.source,r.filename,r.status,r.extractedJson,r.createdAt)
        return json(res,200,{configured:true,inboxId:r.id,status:r.status,extracted:parsed,message:'Review extracted fields before creating a purchase.'})
      }

      if (p === '/api/admin/assistant' && req.method === 'POST') {
        const x=await bodyJson(req);return json(res,200,assistantReply(db,x.command))
      }
      if (p === '/api/admin/whatsapp/command' && req.method === 'POST') {
        const x=await bodyJson(req),result=assistantReply(db,x.command)
        const to=clean(x.to,30).replace(/\D/g,''),shareUrl=to?`https://wa.me/${to}?text=${encodeURIComponent(result.reply)}`:''
        return json(res,200,{...result,shareUrl})
      }
      if (p === '/api/admin/whatsapp/send' && req.method === 'POST') {
        const x=await bodyJson(req),to=clean(x.to,30).replace(/\D/g,''),message=clean(x.message,2000),provider=clean(process.env.WHATSAPP_PROVIDER_URL,1000)
        if(!to||!message)return json(res,400,{error:'to_and_message_required'})
        if(!provider)return json(res,200,{configured:false,sent:false,shareUrl:`https://wa.me/${to}?text=${encodeURIComponent(message)}`})
        const headers={'content-type':'application/json'};if(process.env.WHATSAPP_API_KEY)headers.authorization=`Bearer ${process.env.WHATSAPP_API_KEY}`
        const response=await fetch(provider,{method:'POST',headers,body:JSON.stringify({to,message})});const raw=await response.text();let body;try{body=JSON.parse(raw)}catch{body={raw:raw.slice(0,5000)}}
        if(!response.ok)return json(res,502,{error:'whatsapp_provider_failed',providerStatus:response.status,details:body})
        return json(res,200,{configured:true,sent:true,providerResponse:body})
      }

      if (req.method === 'GET' && !p.startsWith('/api/')) {
        const distDir=path.join(__dirname,'dist'),requested=p==='/'?'index.html':p.replace(/^\//,''),safe=path.normalize(requested).replace(/^(\.\.[/\\])+/,'')
        let file=path.join(distDir,safe)
        if(!file.startsWith(distDir))return json(res,403,{error:'forbidden'})
        if(!existsSync(file)||path.extname(file)==='')file=path.join(distDir,'index.html')
        if(existsSync(file)){const ext=path.extname(file),types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.json':'application/json'};res.writeHead(200,{'content-type':types[ext]||'application/octet-stream','cache-control':ext==='.html'?'no-cache':'public, max-age=31536000, immutable'});return res.end(await readFile(file))}
      }
      return json(res,404,{error:'not_found'})
    } catch(error) {
      console.error(error)
      return json(res,error.status||500,{error:error.status?error.message:'internal_error'})
    }
  })
  return { server, db }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { server } = createLocalBizServer()
  const port = Number(process.env.PORT || 4242)
  server.listen(port,'0.0.0.0',()=>console.log(`LocalBizOS V8 running on http://0.0.0.0:${port}`))
}
