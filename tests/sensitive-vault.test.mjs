import test from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { createLocalBizServer } from '../server-entry.js'

const SESSION_SECRET='test-session-secret-that-is-definitely-long-enough-12345'
const ADMIN_PASSWORD='test-admin-password-very-long'
process.env.SESSION_SECRET=SESSION_SECRET
process.env.ADMIN_USERNAME='admin'
process.env.ADMIN_PASSWORD=ADMIN_PASSWORD
process.env.DATA_ENCRYPTION_KEY=crypto.randomBytes(32).toString('base64')
process.env.SENSITIVE_LOOKUP_SECRET='test-sensitive-lookup-secret-that-is-long-enough-98765'
process.env.AUDIT_LOG_SECRET='test-audit-secret-that-is-long-enough-987654321'
process.env.TRUST_PROXY='0'
process.env.NODE_ENV='test'
process.env.WEBAUTHN_ORIGIN=''
process.env.WEBAUTHN_RP_ID=''

function signSession(payload){
 const body=Buffer.from(JSON.stringify(payload)).toString('base64url')
 const sig=crypto.createHmac('sha256',SESSION_SECRET).update(body).digest('base64url')
 return `${body}.${sig}`
}
async function start(){
 const base=createLocalBizServer({dbPath:':memory:',adminPassword:ADMIN_PASSWORD,adminUsername:'admin',sessionSecret:SESSION_SECRET})
 await new Promise(resolve=>base.server.listen(0,'127.0.0.1',resolve))
 const address=base.server.address()
 const url=`http://127.0.0.1:${address.port}`
 return {...base,url,close:()=>new Promise(resolve=>base.server.close(resolve))}
}
async function promote(url,payload){
 const legacy=signSession(payload)
 const r=await fetch(`${url}/api/admin/security/session`,{method:'POST',headers:{authorization:`Bearer ${legacy}`}})
 assert.equal(r.status,200)
 return (r.headers.get('set-cookie')||'').split(';')[0]
}
async function csrf(url,cookie){
 const r=await fetch(`${url}/api/admin/security/csrf`,{headers:{cookie}})
 assert.equal(r.status,200)
 return (await r.json()).csrfToken
}

test('vault requires CSRF, stores ciphertext, masks list, and requires recent passkey to reveal',async()=>{
 const app=await start()
 try{
  const strong=await promote(app.url,{sub:'admin',amr:['passkey','user_verification'],auth_time:Date.now(),exp:Date.now()+60*60*1000})
  const weak=await promote(app.url,{sub:'admin',amr:['password'],auth_time:Date.now(),exp:Date.now()+60*60*1000})
  const payload={label:'Primary KYC',holderName:'Test User',aadhaar:'123456789012',pan:'ABCDE1234F',bankAccount:'1234567890123456',bankName:'Test Bank',ifsc:'TEST0001234'}

  const noCsrf=await fetch(`${app.url}/api/admin/sensitive`,{method:'POST',headers:{cookie:strong,'content-type':'application/json'},body:JSON.stringify(payload)})
  assert.equal(noCsrf.status,403)
  assert.equal((await noCsrf.json()).error,'csrf_required')

  const token=await csrf(app.url,strong)
  const created=await fetch(`${app.url}/api/admin/sensitive`,{method:'POST',headers:{cookie:strong,'content-type':'application/json','x-csrf-token':token},body:JSON.stringify(payload)})
  assert.equal(created.status,201)
  const record=await created.json()
  assert.equal(record.aadhaar,'XXXX-XXXX-9012')
  assert.match(record.pan,/\*+/)
  assert.ok(record.bankAccount.endsWith('3456'))

  const raw=app.db.prepare('SELECT aadhaar_cipher,pan_cipher,bank_cipher FROM sensitive_vault WHERE id=?').get(record.id)
  assert.ok(raw.aadhaar_cipher.startsWith('v1.'))
  assert.ok(raw.pan_cipher.startsWith('v1.'))
  assert.ok(raw.bank_cipher.startsWith('v1.'))
  assert.equal(JSON.stringify(raw).includes('123456789012'),false)
  assert.equal(JSON.stringify(raw).includes('ABCDE1234F'),false)
  assert.equal(JSON.stringify(raw).includes('1234567890123456'),false)

  const list=await fetch(`${app.url}/api/admin/sensitive`,{headers:{cookie:weak}})
  assert.equal(list.status,200)
  const rows=await list.json()
  assert.equal(rows[0].aadhaar,'XXXX-XXXX-9012')
  assert.equal(JSON.stringify(rows).includes('123456789012'),false)

  const denied=await fetch(`${app.url}/api/admin/sensitive/${record.id}/reveal`,{headers:{cookie:weak}})
  assert.equal(denied.status,403)
  assert.equal((await denied.json()).error,'step_up_required')

  const revealed=await fetch(`${app.url}/api/admin/sensitive/${record.id}/reveal`,{headers:{cookie:strong}})
  assert.equal(revealed.status,200)
  const secret=await revealed.json()
  assert.equal(secret.aadhaar,'123456789012')
  assert.equal(secret.pan,'ABCDE1234F')
  assert.equal(secret.bankAccount,'1234567890123456')
  assert.equal(revealed.headers.get('cache-control'),'no-store, private')

  const logs=app.db.prepare("SELECT action,resource FROM sensitive_access_log WHERE resource=? ORDER BY created_at").all(record.id)
  assert.ok(logs.some(x=>x.action==='CREATE'))
  assert.ok(logs.some(x=>x.action==='REVEAL'))
 }finally{await app.close()}
})

test('encrypted backup is owner-only, step-up protected, and never plaintext',async()=>{
 const app=await start()
 try{
  const strong=await promote(app.url,{sub:'admin',amr:['passkey'],auth_time:Date.now(),exp:Date.now()+60*60*1000})
  const weak=await promote(app.url,{sub:'admin',amr:['password'],auth_time:Date.now(),exp:Date.now()+60*60*1000})
  const csrfToken=await csrf(app.url,strong)
  const created=await fetch(`${app.url}/api/admin/sensitive`,{method:'POST',headers:{cookie:strong,'content-type':'application/json','x-csrf-token':csrfToken},body:JSON.stringify({label:'Backup Test',aadhaar:'234567890123'})})
  assert.equal(created.status,201)

  const denied=await fetch(`${app.url}/api/admin/sensitive/backup`,{headers:{cookie:weak}})
  assert.equal(denied.status,403)

  const backup=await fetch(`${app.url}/api/admin/sensitive/backup`,{headers:{cookie:strong}})
  assert.equal(backup.status,200)
  const text=await backup.text()
  assert.equal(text.includes('234567890123'),false)
  const parsed=JSON.parse(text)
  assert.equal(parsed.encrypted,true)
  assert.equal(parsed.format,'localbizos-sensitive-backup-v1')
  assert.ok(String(parsed.records[0].aadhaar_cipher).startsWith('v1.'))
 }finally{await app.close()}
})
