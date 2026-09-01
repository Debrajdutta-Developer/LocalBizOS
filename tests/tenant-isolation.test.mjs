import test from 'node:test'
import assert from 'node:assert/strict'
import { createLocalBizServer } from '../server-entry.js'

const ADMIN_PASSWORD='tenant-test-password-123'
const SESSION_SECRET='0123456789abcdef0123456789abcdef0123456789abcdef'
async function jf(url,options={}){const r=await fetch(url,{...options,headers:{'content-type':'application/json',...(options.headers||{})},redirect:'manual'});const text=await r.text();let body;try{body=JSON.parse(text)}catch{body=text}return{r,body}}
async function session(base){let o=await jf(`${base}/api/admin/login`,{method:'POST',body:JSON.stringify({username:'admin',password:ADMIN_PASSWORD})});assert.equal(o.r.status,200);o=await jf(`${base}/api/admin/security/session`,{method:'POST',headers:{authorization:`Bearer ${o.body.token}`},body:'{}'});assert.equal(o.r.status,200);const cookie=String(o.r.headers.get('set-cookie')).split(';')[0];o=await jf(`${base}/api/admin/security/csrf`,{headers:{cookie}});assert.equal(o.r.status,200);return{cookie,csrf:o.body.csrfToken}}
async function withServer(run){const{server,db}=createLocalBizServer({dbPath:':memory:',adminPassword:ADMIN_PASSWORD,sessionSecret:SESSION_SECRET});const ts=new Date().toISOString();for(const [bid,slug,name] of [['biz-a','alpha','Alpha Traders'],['biz-b','beta','Beta Stores']]){db.prepare("INSERT INTO businesses(id,slug,name,status,created_by,created_at,approved_at,approved_by) VALUES(?,?,?,'ACTIVE','admin',?,?,'admin')").run(bid,slug,name,ts,ts);db.prepare("INSERT INTO business_memberships(id,business_id,username,email,role,status,created_at,approved_at,approved_by) VALUES(?,?, 'admin','admin@example.test','BUSINESS_OWNER','ACTIVE',?,?,'admin')").run(`m-${bid}`,bid,ts,ts)}await new Promise(r=>server.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${server.address().port}`;try{await run({base,db})}finally{await new Promise(r=>server.close(r));db.close()}}

function headers(auth,businessId,mutating=false){return{cookie:auth.cookie,'x-localbiz-business-id':businessId,...(mutating?{'x-csrf-token':auth.csrf}:{})}}

test('tenant rows are invisible across business boundaries and missing context is denied',async()=>withServer(async({base,db})=>{const auth=await session(base)
 let o=await jf(`${base}/api/admin/customers`,{method:'POST',headers:headers(auth,'biz-a',true),body:JSON.stringify({name:'Alpha Customer',email:'alpha@example.test'})});assert.equal(o.r.status,201)
 o=await jf(`${base}/api/admin/customers`,{method:'POST',headers:headers(auth,'biz-b',true),body:JSON.stringify({name:'Beta Customer',email:'beta@example.test'})});assert.equal(o.r.status,201)
 const a=await jf(`${base}/api/admin/customers`,{headers:headers(auth,'biz-a')});assert.equal(a.r.status,200);assert.deepEqual(a.body.map(x=>x.name),['Alpha Customer'])
 const b=await jf(`${base}/api/admin/customers`,{headers:headers(auth,'biz-b')});assert.equal(b.r.status,200);assert.deepEqual(b.body.map(x=>x.name),['Beta Customer'])
 const missing=await jf(`${base}/api/admin/customers`,{headers:{cookie:auth.cookie}});assert.equal(missing.r.status,403);assert.equal(missing.body.error,'business_context_required')
 assert.equal(db.prepare("SELECT COUNT(*) n FROM customers WHERE business_id IS NULL").get().n,0)
}))

test('cross-tenant product references are rejected before invoice creation',async()=>withServer(async({base})=>{const auth=await session(base)
 let o=await jf(`${base}/api/admin/products`,{method:'POST',headers:headers(auth,'biz-b',true),body:JSON.stringify({name:'Beta Secret Product',salePrice:500,stock:10,taxRate:18})});assert.equal(o.r.status,201);const foreignProduct=o.body.id
 o=await jf(`${base}/api/admin/invoices`,{method:'POST',headers:headers(auth,'biz-a',true),body:JSON.stringify({customerName:'Alpha Walk-in',items:[{productId:foreignProduct,name:'Should fail',qty:1,price:500,taxRate:18}]})});assert.equal(o.r.status,403);assert.equal(o.body.error,'cross_tenant_product_reference')
 const rows=await jf(`${base}/api/admin/invoices`,{headers:headers(auth,'biz-a')});assert.equal(rows.r.status,200);assert.equal(rows.body.length,0)
}))

test('migrated expenses are physically isolated by business id',async()=>withServer(async({base})=>{const auth=await session(base);let o=await jf(`${base}/api/admin/expenses`,{method:'POST',headers:headers(auth,'biz-a',true),body:JSON.stringify({category:'Alpha Rent',amount:1000})});assert.equal(o.r.status,201);o=await jf(`${base}/api/admin/expenses`,{method:'POST',headers:headers(auth,'biz-b',true),body:JSON.stringify({category:'Beta Rent',amount:2000})});assert.equal(o.r.status,201);const a=await jf(`${base}/api/admin/expenses`,{headers:headers(auth,'biz-a')});const b=await jf(`${base}/api/admin/expenses`,{headers:headers(auth,'biz-b')});assert.deepEqual(a.body.map(x=>x.category),['Alpha Rent']);assert.deepEqual(b.body.map(x=>x.category),['Beta Rent'])}))
