import test from 'node:test'
import assert from 'node:assert/strict'
import { createLocalBizServer } from '../server.js'

const ADMIN_PASSWORD='test-admin-password-123'
const SESSION_SECRET='0123456789abcdef0123456789abcdef0123456789abcdef'
async function withServer(run){const{server,db}=createLocalBizServer({dbPath:':memory:',adminPassword:ADMIN_PASSWORD,sessionSecret:SESSION_SECRET});await new Promise(r=>server.listen(0,'127.0.0.1',r));const{port}=server.address();try{await run(`http://127.0.0.1:${port}`)}finally{await new Promise(r=>server.close(r));db.close()}}
async function jf(url,options={}){const res=await fetch(url,{...options,headers:{'content-type':'application/json',...(options.headers||{})}});const type=res.headers.get('content-type')||'';const body=type.includes('json')?await res.json():await res.text();return{res,body}}
async function login(base){const out=await jf(`${base}/api/admin/login`,{method:'POST',body:JSON.stringify({username:'admin',password:ADMIN_PASSWORD})});assert.equal(out.res.status,200);return{authorization:`Bearer ${out.body.token}`}}

test('rejects weak secrets',()=>{assert.throws(()=>createLocalBizServer({dbPath:':memory:',adminPassword:'short',sessionSecret:'tiny'}),/ADMIN_PASSWORD/)})

test('GST billing, purchases and stock movement work',async()=>withServer(async base=>{
 const auth=await login(base)
 let out=await jf(`${base}/api/admin/customers`,{method:'POST',headers:auth,body:JSON.stringify({name:'ABC Traders',state:'West Bengal',gstin:'19AAAAA0000A1Z5'})});assert.equal(out.res.status,201)
 out=await jf(`${base}/api/admin/suppliers`,{method:'POST',headers:auth,body:JSON.stringify({name:'Delhi Supplier',state:'Delhi',gstin:'07AAAAA0000A1Z5'})});assert.equal(out.res.status,201)
 out=await jf(`${base}/api/admin/products`,{method:'POST',headers:auth,body:JSON.stringify({name:'Widget',hsn:'8471',salePrice:1000,purchasePrice:500,stock:10,lowStock:2,taxRate:18})});const productId=out.body.id
 out=await jf(`${base}/api/admin/invoices`,{method:'POST',headers:auth,body:JSON.stringify({customerName:'ABC Traders',sellerState:'West Bengal',placeOfSupply:'West Bengal',paid:1180,items:[{productId,name:'Widget',hsn:'8471',qty:1,price:1000,taxRate:18}]})});assert.equal(out.res.status,201);assert.equal(out.body.cgst,90);assert.equal(out.body.sgst,90);assert.equal(out.body.igst,0);assert.equal(out.body.total,1180)
 out=await jf(`${base}/api/admin/purchases`,{method:'POST',headers:auth,body:JSON.stringify({supplierName:'Delhi Supplier',businessState:'West Bengal',supplierState:'Delhi',items:[{productId,name:'Widget',qty:2,cost:500,taxRate:18}]})});assert.equal(out.res.status,201);assert.equal(out.body.igst,180)
 out=await jf(`${base}/api/admin/products`,{headers:auth});assert.equal(out.body[0].stock,11)
 out=await jf(`${base}/api/admin/reports/gst`,{headers:auth});assert.equal(out.res.status,200);assert.equal(out.body.sales.cgst,90);assert.equal(out.body.purchases.igst,180)
}))

test('QR, exports, inbox and assistant foundations work',async()=>withServer(async base=>{
 const auth=await login(base)
 let out=await jf(`${base}/api/admin/qr`,{method:'POST',headers:auth,body:JSON.stringify({upiId:'merchant@upi',amount:20,name:'Test Business'})});assert.equal(out.res.status,200);assert.match(out.body.upiUri,/upi:\/\/pay/);assert.match(out.body.upiUri,/am=20.00/)
 out=await jf(`${base}/api/admin/inbox`,{method:'POST',headers:auth,body:JSON.stringify({source:'share',filename:'bill.jpg'})});assert.equal(out.res.status,201);assert.equal(out.body.ocrReady,false)
 out=await jf(`${base}/api/admin/assistant`,{method:'POST',headers:auth,body:JSON.stringify({command:'low stock report'})});assert.equal(out.res.status,200)
 out=await jf(`${base}/api/admin/reports/invoices.csv`,{headers:auth});assert.equal(out.res.status,200);assert.match(String(out.body),/Invoice No/)
 out=await jf(`${base}/api/admin/reports/tally.xml`,{headers:auth});assert.equal(out.res.status,200);assert.match(String(out.body),/ENVELOPE/)
}))
