import test from 'node:test'
import assert from 'node:assert/strict'
import { createLocalBizServer } from '../server-entry.js'

const ADMIN_PASSWORD='test-admin-password-123'
const SESSION_SECRET='0123456789abcdef0123456789abcdef0123456789abcdef'

async function withServer(run){const old={verify:process.env.WHATSAPP_VERIFY_TOKEN,access:process.env.WHATSAPP_ACCESS_TOKEN,phone:process.env.WHATSAPP_PHONE_NUMBER_ID,secret:process.env.WHATSAPP_APP_SECRET};process.env.WHATSAPP_VERIFY_TOKEN='verify-me';delete process.env.WHATSAPP_ACCESS_TOKEN;delete process.env.WHATSAPP_PHONE_NUMBER_ID;delete process.env.WHATSAPP_APP_SECRET;const{server,db}=createLocalBizServer({dbPath:':memory:',adminPassword:ADMIN_PASSWORD,sessionSecret:SESSION_SECRET});await new Promise(r=>server.listen(0,'127.0.0.1',r));const{port}=server.address();try{await run(`http://127.0.0.1:${port}`)}finally{await new Promise(r=>server.close(r));db.close();if(old.verify===undefined)delete process.env.WHATSAPP_VERIFY_TOKEN;else process.env.WHATSAPP_VERIFY_TOKEN=old.verify;if(old.access===undefined)delete process.env.WHATSAPP_ACCESS_TOKEN;else process.env.WHATSAPP_ACCESS_TOKEN=old.access;if(old.phone===undefined)delete process.env.WHATSAPP_PHONE_NUMBER_ID;else process.env.WHATSAPP_PHONE_NUMBER_ID=old.phone;if(old.secret===undefined)delete process.env.WHATSAPP_APP_SECRET;else process.env.WHATSAPP_APP_SECRET=old.secret}}
async function jf(url,options={}){const r=await fetch(url,{...options,headers:{'content-type':'application/json',...(options.headers||{})}});const text=await r.text();let body;try{body=JSON.parse(text)}catch{body=text}return{r,body}}
async function login(base){const o=await jf(`${base}/api/admin/login`,{method:'POST',body:JSON.stringify({username:'admin',password:ADMIN_PASSWORD})});assert.equal(o.r.status,200);return{authorization:`Bearer ${o.body.token}`}}

test('WhatsApp webhook verifies, receives customer message and logs safe reply',async()=>withServer(async base=>{
 let r=await fetch(`${base}/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=verify-me&hub.challenge=abc123`);assert.equal(r.status,200);assert.equal(await r.text(),'abc123')
 const auth=await login(base)
 let o=await jf(`${base}/api/admin/customers`,{method:'POST',headers:auth,body:JSON.stringify({name:'WhatsApp Customer',phone:'9876543210',state:'West Bengal'})});const customerId=o.body.id
 o=await jf(`${base}/api/admin/products`,{method:'POST',headers:auth,body:JSON.stringify({name:'Widget',salePrice:1000,stock:5,taxRate:18})});const productId=o.body.id
 o=await jf(`${base}/api/admin/invoices`,{method:'POST',headers:auth,body:JSON.stringify({customerId,customerName:'WhatsApp Customer',sellerState:'West Bengal',placeOfSupply:'West Bengal',items:[{productId,name:'Widget',qty:1,price:1000,taxRate:18}]})});assert.equal(o.r.status,201)
 const payload={object:'whatsapp_business_account',entry:[{changes:[{field:'messages',value:{contacts:[{wa_id:'919876543210',profile:{name:'WA User'}}],messages:[{from:'919876543210',id:'wamid.TEST1',timestamp:'1',type:'text',text:{body:'my due'}}]}}]}]}
 o=await jf(`${base}/api/whatsapp/webhook`,{method:'POST',body:JSON.stringify(payload)});assert.equal(o.r.status,200);assert.equal(o.body.accepted,1)
 await new Promise(r=>setTimeout(r,60))
 o=await jf(`${base}/api/admin/whatsapp/conversations`,{headers:auth});assert.equal(o.r.status,200);assert.equal(o.body.length,1);assert.equal(o.body[0].customerName,'WhatsApp Customer')
 o=await jf(`${base}/api/admin/whatsapp/conversations/919876543210/messages`,{headers:auth});assert.equal(o.r.status,200);assert.equal(o.body.length,2);assert.equal(o.body[0].direction,'IN');assert.equal(o.body[1].direction,'OUT');assert.match(o.body[1].body,/1180\.00/);assert.equal(o.body[1].status,'NOT_CONFIGURED')
 o=await jf(`${base}/api/admin/whatsapp/status`,{headers:auth});assert.equal(o.r.status,200);assert.equal(o.body.liveReady,false)
 const bad=await jf(`${base}/api/admin/whatsapp/conversations`,{headers:{authorization:'Bearer fake.token.value'}});assert.equal(bad.r.status,401)
}))
