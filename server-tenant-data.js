import crypto from 'node:crypto'
import { parseCookies, validateServerSession } from './server-security.js'
import { membershipFor, tenantHas } from './server-tenancy.js'

const clean=(v,n=500)=>String(v??'').trim().slice(0,n)
const num=(v,f=0)=>Number.isFinite(Number(v))?Number(v):f
const id=()=>crypto.randomUUID()
const iso=()=>new Date().toISOString()
const json=(res,status,data)=>{if(res.writableEnded)return;res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store, private'});res.end(JSON.stringify(data))}
const sessionToken=req=>{const c=parseCookies(req.headers.cookie);return c['__Host-localbiz_session']||c.localbiz_session||''}
async function body(req,max=1024*1024){let n=0,a=[];for await(const c of req){n+=c.length;if(n>max)throw Object.assign(new Error('body_too_large'),{status:413});a.push(c)}try{return JSON.parse(Buffer.concat(a).toString()||'{}')}catch{throw Object.assign(new Error('invalid_json'),{status:400})}}
function ensureColumn(db,table,column,definition){const cols=db.prepare(`PRAGMA table_info(${table})`).all().map(r=>r.name);if(!cols.includes(column))db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`)}
const TABLES=['customers','suppliers','products','invoices','invoice_items','purchases','purchase_items','expenses','payments','documents','document_items','adjustments','sales_returns','purchase_returns','inbox','leads','bookings','sms_contacts','sms_messages','sensitive_vault']
function migrate(db){for(const t of TABLES){try{ensureColumn(db,t,'business_id','TEXT')}catch{}}for(const t of TABLES){try{db.exec(`CREATE INDEX IF NOT EXISTS idx_${t}_business ON ${t}(business_id)`)}catch{}}}
const PROTECTED_PREFIXES=['/api/admin/customers','/api/admin/suppliers','/api/admin/products','/api/admin/invoices','/api/admin/purchases','/api/admin/expenses','/api/admin/payments','/api/admin/documents','/api/admin/adjustments','/api/admin/sales-returns','/api/admin/purchase-returns','/api/admin/inbox','/api/admin/reports','/api/admin/assistant','/api/admin/qr','/api/admin/sms']
function protectedPath(p){return PROTECTED_PREFIXES.some(x=>p===x||p.startsWith(x+'/'))}
function requirement(path,method){if(path.startsWith('/api/admin/products'))return method==='GET'?'inventory:read':'inventory:write';if(path.startsWith('/api/admin/suppliers'))return method==='GET'?'suppliers:read':'suppliers:write';if(path.startsWith('/api/admin/customers'))return method==='GET'?'customers:read':'customers:write';if(path.startsWith('/api/admin/invoices'))return method==='GET'?'billing:read':'billing:write';if(path.startsWith('/api/admin/payments'))return method==='GET'?'payments:read':'payments:write';if(path.startsWith('/api/admin/reports'))return 'reports:read';return 'dashboard:read'}
function tax(base,rate,seller,place){const t=base*rate/100,intra=clean(seller,80).toLowerCase()===clean(place,80).toLowerCase();return intra?{cgst:t/2,sgst:t/2,igst:0}:{cgst:0,sgst:0,igst:t}}
function invoiceStatus(total,paid){if(paid>=total&&total>0)return'PAID';if(paid>0)return'PARTIAL';return'UNPAID'}

export function installTenantDataGateway(server,{db,sessionSecret}){
 if(!db)throw new Error('Tenant data gateway requires database');migrate(db)
 const original=server.listeners('request')[0];if(!original)throw new Error('Tenant data gateway requires request handler');server.removeAllListeners('request')
 server.on('request',async(req,res)=>{try{
  const p=new URL(req.url,'http://localhost').pathname,method=req.method||'GET'
  if(!protectedPath(p))return original.call(server,req,res)
  const payload=validateServerSession(db,sessionToken(req),sessionSecret),username=clean(payload?.sub,64)
  if(!username)return json(res,401,{error:'authentication_required'})
  const businessId=clean(req.headers['x-localbiz-business-id'],80)
  if(!businessId)return json(res,403,{error:'business_context_required'})
  const member=membershipFor(db,username,businessId)
  if(!member)return json(res,403,{error:'business_access_denied'})
  const permission=requirement(p,method)
  if(!tenantHas(member.role,permission))return json(res,403,{error:'role_permission_denied',permission})

  if(p==='/api/admin/customers'&&method==='GET')return json(res,200,db.prepare('SELECT id,name,phone,email,address,gstin,state,created_at createdAt FROM customers WHERE business_id=? ORDER BY created_at DESC').all(businessId))
  if(p==='/api/admin/customers'&&method==='POST'){const x=await body(req),r={id:id(),name:clean(x.name,120),phone:clean(x.phone,30),email:clean(x.email,120),address:clean(x.address,300),gstin:clean(x.gstin,30),state:clean(x.state,80),createdAt:iso()};if(!r.name)return json(res,400,{error:'customer_name_required'});db.prepare('INSERT INTO customers(id,name,phone,email,address,gstin,state,created_at,business_id) VALUES(?,?,?,?,?,?,?,?,?)').run(r.id,r.name,r.phone,r.email,r.address,r.gstin,r.state,r.createdAt,businessId);return json(res,201,r)}

  if(p==='/api/admin/suppliers'&&method==='GET')return json(res,200,db.prepare('SELECT id,name,phone,gstin,state,created_at createdAt FROM suppliers WHERE business_id=? ORDER BY created_at DESC').all(businessId))
  if(p==='/api/admin/suppliers'&&method==='POST'){const x=await body(req),r={id:id(),name:clean(x.name,120),phone:clean(x.phone,30),gstin:clean(x.gstin,30),state:clean(x.state,80),createdAt:iso()};if(!r.name)return json(res,400,{error:'supplier_name_required'});db.prepare('INSERT INTO suppliers(id,name,phone,gstin,state,created_at,business_id) VALUES(?,?,?,?,?,?,?)').run(r.id,r.name,r.phone,r.gstin,r.state,r.createdAt,businessId);return json(res,201,r)}

  if(p==='/api/admin/products'&&method==='GET')return json(res,200,db.prepare('SELECT id,name,sku,hsn,unit,sale_price salePrice,purchase_price purchasePrice,stock,low_stock lowStock,tax_rate taxRate,created_at createdAt FROM products WHERE business_id=? ORDER BY created_at DESC').all(businessId))
  if(p==='/api/admin/products'&&method==='POST'){const x=await body(req),r={id:id(),name:clean(x.name,140),sku:clean(x.sku,60),hsn:clean(x.hsn,20),unit:clean(x.unit,20)||'pcs',salePrice:Math.max(0,num(x.salePrice)),purchasePrice:Math.max(0,num(x.purchasePrice)),stock:num(x.stock),lowStock:Math.max(0,num(x.lowStock,5)),taxRate:Math.max(0,num(x.taxRate)),createdAt:iso()};if(!r.name)return json(res,400,{error:'product_name_required'});db.prepare('INSERT INTO products(id,name,sku,hsn,unit,sale_price,purchase_price,stock,low_stock,tax_rate,created_at,business_id) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').run(r.id,r.name,r.sku,r.hsn,r.unit,r.salePrice,r.purchasePrice,r.stock,r.lowStock,r.taxRate,r.createdAt,businessId);return json(res,201,r)}

  if(p==='/api/admin/invoices'&&method==='GET')return json(res,200,db.prepare('SELECT id,invoice_no invoiceNo,customer_id customerId,customer_name customerName,place_of_supply placeOfSupply,subtotal,cgst,sgst,igst,tax_total taxTotal,discount,total,paid,status,payment_mode paymentMode,created_at createdAt FROM invoices WHERE business_id=? ORDER BY created_at DESC').all(businessId))
  if(p==='/api/admin/invoices'&&method==='POST'){
   const x=await body(req),items=Array.isArray(x.items)?x.items.slice(0,100):[];if(!items.length)return json(res,400,{error:'invoice_items_required'})
   const seller=clean(x.sellerState,80)||process.env.BUSINESS_STATE||'West Bengal',place=clean(x.placeOfSupply,80)||seller,customerName=clean(x.customerName,120)||'Walk-in customer'
   let customerId=clean(x.customerId,80)||null;if(customerId&&!db.prepare('SELECT id FROM customers WHERE id=? AND business_id=?').get(customerId,businessId))return json(res,403,{error:'cross_tenant_customer_reference'})
   if(!customerId)customerId=db.prepare('SELECT id FROM customers WHERE lower(name)=lower(?) AND business_id=? LIMIT 1').get(customerName,businessId)?.id||null
   let subtotal=0,cgst=0,sgst=0,igst=0;const normalized=[]
   for(const raw of items){const productId=clean(raw.productId,80)||null;if(productId&&!db.prepare('SELECT id FROM products WHERE id=? AND business_id=?').get(productId,businessId))return json(res,403,{error:'cross_tenant_product_reference'});const qty=Math.max(.001,num(raw.qty,1)),price=Math.max(0,num(raw.price)),rate=Math.max(0,num(raw.taxRate)),base=qty*price,t=tax(base,rate,seller,place);subtotal+=base;cgst+=t.cgst;sgst+=t.sgst;igst+=t.igst;normalized.push({id:id(),productId,name:clean(raw.name,160)||'Item',hsn:clean(raw.hsn,20),qty,price,taxRate:rate,lineTotal:base+t.cgst+t.sgst+t.igst})}
   const discount=Math.max(0,num(x.discount)),taxTotal=cgst+sgst+igst,total=Math.max(0,subtotal+taxTotal-discount),paid=Math.min(total,Math.max(0,num(x.paid))),status=invoiceStatus(total,paid),invoiceId=id(),invoiceNo=`INV-${Date.now().toString().slice(-9)}-${businessId.slice(0,4)}`,createdAt=iso()
   db.exec('BEGIN IMMEDIATE');try{db.prepare('INSERT INTO invoices(id,invoice_no,customer_id,customer_name,place_of_supply,subtotal,cgst,sgst,igst,tax_total,discount,total,paid,status,payment_mode,created_at,business_id) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(invoiceId,invoiceNo,customerId,customerName,place,subtotal,cgst,sgst,igst,taxTotal,discount,total,paid,status,clean(x.paymentMode,30)||'CASH',createdAt,businessId);const ins=db.prepare('INSERT INTO invoice_items(id,invoice_id,product_id,name,hsn,qty,price,tax_rate,line_total,business_id) VALUES(?,?,?,?,?,?,?,?,?,?)'),dec=db.prepare('UPDATE products SET stock=stock-? WHERE id=? AND business_id=?');for(const i of normalized){ins.run(i.id,invoiceId,i.productId,i.name,i.hsn,i.qty,i.price,i.taxRate,i.lineTotal,businessId);if(i.productId)dec.run(i.qty,i.productId,businessId)}if(paid>0)db.prepare('INSERT INTO payments(id,party_type,party_name,reference_type,reference_id,amount,mode,note,created_at,direction,business_id) VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(id(),'CUSTOMER',customerName,'INVOICE',invoiceId,paid,clean(x.paymentMode,30)||'CASH','Invoice payment',createdAt,'IN',businessId);db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}
   return json(res,201,{id:invoiceId,invoiceNo,customerId,customerName,subtotal,cgst,sgst,igst,taxTotal,total,paid,status,placeOfSupply:place})
  }

  const invoiceDetail=p.match(/^\/api\/admin\/invoices\/([^/]+)$/)
  if(invoiceDetail&&method==='GET'){const row=db.prepare('SELECT * FROM invoices WHERE id=? AND business_id=?').get(invoiceDetail[1],businessId);if(!row)return json(res,404,{error:'invoice_not_found'});return json(res,200,row)}

  // Secure default: any legacy business route not yet explicitly migrated is blocked.
  // Never fall through to an unscoped global query.
  return json(res,403,{error:'tenant_route_not_migrated',path:p})
 }catch(e){console.error('Tenant data error',e);return json(res,e.status||500,{error:e.status?e.message:'tenant_data_error'})}})
 return server
}
