import test from 'node:test'
import assert from 'node:assert/strict'
import { createLocalBizServer } from '../server-entry.js'

const ADMIN_PASSWORD='onboarding-test-password-123'
const SESSION_SECRET='0123456789abcdef0123456789abcdef0123456789abcdef'
process.env.DATA_ENCRYPTION_KEY=Buffer.alloc(32,7).toString('base64')
process.env.ADMIN_USERNAME='admin'
process.env.LOCALBIZ_ALLOW_ADMIN_TEST_REGISTRATION='1'

async function jf(url,options={}){const r=await fetch(url,{...options,headers:{'content-type':'application/json',...(options.headers||{})},redirect:'manual'});const text=await r.text();let body;try{body=JSON.parse(text)}catch{body=text}return{r,body}}
async function session(base){let o=await jf(`${base}/api/admin/login`,{method:'POST',body:JSON.stringify({username:'admin',password:ADMIN_PASSWORD})});assert.equal(o.r.status,200);o=await jf(`${base}/api/admin/security/session`,{method:'POST',headers:{authorization:`Bearer ${o.body.token}`},body:'{}'});assert.equal(o.r.status,200);return String(o.r.headers.get('set-cookie')).split(';')[0]}
async function withServer(run){const{server,db}=createLocalBizServer({dbPath:':memory:',adminPassword:ADMIN_PASSWORD,sessionSecret:SESSION_SECRET});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${server.address().port}`;try{await run({base,db})}finally{await new Promise(r=>server.close(r));db.close()}}
const registration={name:'Acme Retail',legalName:'Acme Retail Private Limited',ownerName:'Amit Sen',email:'owner@acme.example',phone:'9876543210',businessType:'Retail',gstin:'19ABCDE1234F1Z5',pan:'ABCDE1234F',aadhaarLast4:'1234',aadhaarVerificationRef:'uidai-offline-ref-demo',bankAccount:'123456789012',bankName:'Demo Bank',ifsc:'ABCD0123456',address:'12 Market Road',city:'Kolkata',state:'West Bengal',pincode:'700001'}

test('registration rejects raw Aadhaar and incomplete KYC',async()=>withServer(async({base})=>{const cookie=await session(base)
 let o=await jf(`${base}/api/platform/businesses`,{method:'POST',headers:{cookie},body:JSON.stringify({...registration,aadhaar:'123412341234'})});assert.equal(o.r.status,400);assert.equal(o.body.error,'raw_aadhaar_not_accepted_use_verification_reference_and_last4')
 o=await jf(`${base}/api/platform/businesses`,{method:'POST',headers:{cookie},body:JSON.stringify({name:'Incomplete'})});assert.equal(o.r.status,400);assert.equal(o.body.error,'complete_valid_business_kyc_required')
}))

test('reviewed business requires one-time activation before portal access',async()=>withServer(async({base,db})=>{const cookie=await session(base)
 let o=await jf(`${base}/api/platform/businesses`,{method:'POST',headers:{cookie},body:JSON.stringify(registration)});assert.equal(o.r.status,201);assert.equal(o.body.status,'PENDING_REVIEW');const bid=o.body.id
 const stored=db.prepare('SELECT pan_cipher,pan_mask,bank_cipher,bank_mask,aadhaar_last4 FROM business_applications WHERE business_id=?').get(bid);assert.notEqual(stored.pan_cipher,registration.pan);assert.equal(stored.pan_mask,'AB******4F');assert.notEqual(stored.bank_cipher,registration.bankAccount);assert.ok(stored.bank_mask.endsWith('9012'));assert.equal(stored.aadhaar_last4,'1234')
 o=await jf(`${base}/api/platform/businesses/pending`,{headers:{cookie}});assert.equal(o.r.status,200);assert.equal(o.body.businesses.length,1);assert.equal(o.body.businesses[0].panMask,'AB******4F');assert.equal('panCipher' in o.body.businesses[0],false)
 o=await jf(`${base}/api/platform/onboarding/${bid}/approve`,{method:'POST',headers:{cookie},body:JSON.stringify({note:'Documents reviewed'})});assert.equal(o.r.status,200);assert.equal(o.body.status,'APPROVED_PENDING_ACTIVATION');assert.match(o.body.activationPath,/^\/activate-business\//)
 let me=await jf(`${base}/api/platform/me`,{headers:{cookie}});assert.equal(me.r.status,200);assert.equal(me.body.businesses.length,0)
 const raw=decodeURIComponent(o.body.activationPath.split('/').pop());o=await jf(`${base}/api/platform/onboarding/activate/${encodeURIComponent(raw)}`,{method:'POST',headers:{cookie},body:'{}'});assert.equal(o.r.status,200);assert.equal(o.body.status,'ACTIVE')
 me=await jf(`${base}/api/platform/me`,{headers:{cookie}});assert.equal(me.body.businesses.length,1);assert.equal(me.body.businesses[0].businessId,bid)
 const again=await jf(`${base}/api/platform/onboarding/activate/${encodeURIComponent(raw)}`,{method:'POST',headers:{cookie},body:'{}'});assert.equal(again.r.status,404)
 const settings=await jf(`${base}/api/tenant/settings`,{headers:{cookie,'x-localbiz-business-id':bid}});assert.equal(settings.r.status,200);assert.equal(settings.body.settings.display_name,registration.legalName)
 const changed=await jf(`${base}/api/tenant/settings`,{method:'PATCH',headers:{cookie,'x-localbiz-business-id':bid},body:JSON.stringify({displayName:'Acme Retail',invoicePrefix:'ACME-26',invoiceTerms:'Payment due in 7 days',signatureName:'Amit Sen',supportEmail:'billing@acme.example',supportPhone:'9876543210',upiId:'acme@upi',bankDisplayName:'Demo Bank'})});assert.equal(changed.r.status,200)
 const reread=await jf(`${base}/api/tenant/settings`,{headers:{cookie,'x-localbiz-business-id':bid}});assert.equal(reread.body.settings.invoice_prefix,'ACME-26');assert.equal(reread.body.settings.upi_id,'acme@upi')
}))

test('correction can be securely resubmitted with fresh encrypted values',async()=>withServer(async({base,db})=>{const cookie=await session(base)
 let o=await jf(`${base}/api/platform/businesses`,{method:'POST',headers:{cookie},body:JSON.stringify({...registration,name:'Correction Shop',legalName:'Correction Shop',email:'fix@shop.example'})});assert.equal(o.r.status,201);const bid=o.body.id
 o=await jf(`${base}/api/platform/onboarding/${bid}/correction`,{method:'POST',headers:{cookie},body:JSON.stringify({note:'Please provide a clearer verification reference'})});assert.equal(o.r.status,200);assert.equal(o.body.status,'CORRECTION_REQUIRED')
 const mine=await jf(`${base}/api/platform/businesses/mine`,{headers:{cookie}});assert.equal(mine.r.status,200);assert.equal(mine.body.applications[0].status,'CORRECTION_REQUIRED');assert.match(mine.body.applications[0].reviewNote,/clearer verification/)
 const before=db.prepare('SELECT pan_cipher,bank_cipher FROM business_applications WHERE business_id=?').get(bid)
 const corrected={...registration,name:'Correction Shop Updated',legalName:'Correction Shop Updated',email:'fix@shop.example',aadhaarVerificationRef:'new-verified-reference',bankAccount:'999999991234'}
 o=await jf(`${base}/api/platform/onboarding/${bid}/resubmit`,{method:'PATCH',headers:{cookie},body:JSON.stringify(corrected)});assert.equal(o.r.status,200);assert.equal(o.body.status,'PENDING_REVIEW')
 const after=db.prepare('SELECT status,review_note,pan_cipher,bank_cipher,aadhaar_verification_ref FROM business_applications WHERE business_id=?').get(bid);assert.equal(after.status,'PENDING_REVIEW');assert.equal(after.review_note,'');assert.equal(after.aadhaar_verification_ref,'new-verified-reference');assert.notEqual(after.pan_cipher,before.pan_cipher);assert.notEqual(after.bank_cipher,before.bank_cipher)
 const business=db.prepare('SELECT name,status FROM businesses WHERE id=?').get(bid);assert.equal(business.name,'Correction Shop Updated');assert.equal(business.status,'PENDING')
}))

test('legacy direct approval route cannot bypass reviewed activation',async()=>withServer(async({base})=>{const cookie=await session(base)
 const created=await jf(`${base}/api/platform/businesses`,{method:'POST',headers:{cookie},body:JSON.stringify({...registration,name:'Guard Shop',legalName:'Guard Shop',email:'guard@shop.example'})});assert.equal(created.r.status,201)
 const bypass=await jf(`${base}/api/platform/businesses/${created.body.id}/approve`,{method:'POST',headers:{cookie},body:'{}'});assert.equal(bypass.r.status,410);assert.equal(bypass.body.error,'legacy_approval_disabled_use_review_activation_flow')
}))
