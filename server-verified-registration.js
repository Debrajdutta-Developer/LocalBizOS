import crypto from 'node:crypto'
import { parseCookies,validateServerSession } from './server-security.js'
import { encryptSensitive,maskBankAccount,maskPan } from './server-sensitive-data.js'
import { hasVerifiedEvidence,initVerificationEvidence } from './server-verification-evidence.js'

const clean=(v,n=400)=>String(v??'').trim().slice(0,n)
const iso=()=>new Date().toISOString()
const json=(res,status,data)=>{if(res.writableEnded)return;res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store, private'});res.end(JSON.stringify(data))}
const sessionToken=req=>{const c=parseCookies(req.headers.cookie);return c['__Host-localbiz_session']||c.localbiz_session||''}
async function body(req,max=131072){let size=0,chunks=[];for await(const c of req){size+=c.length;if(size>max)throw Object.assign(new Error('body_too_large'),{status:413});chunks.push(c)}try{return JSON.parse(Buffer.concat(chunks).toString()||'{}')}catch{throw Object.assign(new Error('invalid_json'),{status:400})}}
const emailOk=v=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)
const panOk=v=>!v||/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(v)
const gstinOk=v=>!v||/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(v)
const ifscOk=v=>/^[A-Z]{4}0[A-Z0-9]{6}$/.test(v)
function slugify(v){return clean(v,80).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,50)||`business-${crypto.randomBytes(4).toString('hex')}`}
function uniqueSlug(db,name){const base=slugify(name);let s=base,n=1;while(db.prepare('SELECT 1 FROM businesses WHERE slug=?').get(s))s=`${base}-${++n}`;return s}

export function installVerifiedRegistrationGateway(server,{db,sessionSecret}){
 initVerificationEvidence(db)
 const original=server.listeners('request')[0];if(!original)throw new Error('verified registration gateway requires request handler');server.removeAllListeners('request')
 server.on('request',async(req,res)=>{try{
  const p=new URL(req.url,'http://localhost').pathname
  if(!(p==='/api/platform/businesses/verified'&&req.method==='POST'))return original.call(server,req,res)
  const payload=validateServerSession(db,sessionToken(req),sessionSecret),username=clean(payload?.sub,64);if(!username)return json(res,401,{error:'authentication_required'})
  const x=await body(req)
  if(x.aadhaar||x.aadhaarNumber||x.aadhaarVerificationRef)return json(res,400,{error:'manual_aadhaar_data_not_accepted_use_identity_verification_flow'})
  const name=clean(x.name||x.legalName,140),legalName=clean(x.legalName||x.name,180),ownerName=clean(x.ownerName,140),email=clean(x.email,320).toLowerCase(),phone=clean(x.phone,30),businessType=clean(x.businessType,80),gstin=clean(x.gstin,15).toUpperCase(),pan=clean(x.pan,10).toUpperCase(),bankAccount=clean(x.bankAccount,40),bankName=clean(x.bankName,120),ifsc=clean(x.ifsc,11).toUpperCase(),address=clean(x.address,400),city=clean(x.city,100),state=clean(x.state,100),pincode=clean(x.pincode,6)
  if(!name||!legalName||!ownerName||!emailOk(email)||!phone||!businessType||!bankAccount||bankAccount.length<6||!bankName||!ifscOk(ifsc)||!address||!city||!state||!/^[1-9][0-9]{5}$/.test(pincode))return json(res,400,{error:'complete_valid_business_details_required'})
  if(!panOk(pan))return json(res,400,{error:'invalid_pan_format'});if(!gstinOk(gstin))return json(res,400,{error:'invalid_gstin_format'})
  const google=db.prepare("SELECT email,email_verified emailVerified FROM auth_identities WHERE provider='google' AND username=?").get(username)
  if(!google?.emailVerified||clean(google.email,320).toLowerCase()!==email)return json(res,403,{error:'business_email_must_match_verified_google_email'})
  const required=[['phone',phone],['bank_account',bankAccount],['address',{address,city,state,pincode}]]
  for(const[kind,value]of required){const ev=hasVerifiedEvidence(db,{username,kind,value});if(!ev.ok)return json(res,428,{error:`${kind}_verification_required`})}
  if(pan&&!hasVerifiedEvidence(db,{username,kind:'pan',value:pan}).ok)return json(res,428,{error:'pan_verification_required'})
  if(gstin&&!hasVerifiedEvidence(db,{username,kind:'gstin',value:gstin}).ok)return json(res,428,{error:'gstin_verification_required'})
  const existing=db.prepare("SELECT 1 FROM business_applications WHERE owner_username=? AND status IN ('PENDING_REVIEW','CORRECTION_REQUIRED','APPROVED_PENDING_ACTIVATION')").get(username);if(existing)return json(res,409,{error:'open_business_application_exists'})
  const bid=crypto.randomUUID(),appId=crypto.randomUUID(),slug=uniqueSlug(db,name),submittedAt=iso(),panCipher=pan?encryptSensitive(pan,`localbizos-onboarding:${bid}:pan`):'',bankCipher=encryptSensitive(bankAccount,`localbizos-onboarding:${bid}:bank`)
  db.exec('BEGIN IMMEDIATE');try{
   db.prepare("INSERT INTO businesses(id,slug,name,status,created_by,created_at) VALUES(?,?,?,?,?,?)").run(bid,slug,name,'PENDING',username,submittedAt)
   db.prepare("INSERT INTO business_applications(id,business_id,owner_username,owner_name,email,phone,legal_name,business_type,gstin,pan_cipher,pan_mask,aadhaar_last4,aadhaar_verification_ref,bank_cipher,bank_mask,bank_name,ifsc,address,city,state,pincode,status,submitted_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'PENDING_REVIEW',?)").run(appId,bid,username,ownerName,email,phone,legalName,businessType,gstin,panCipher,pan?maskPan(pan):'', '', '',bankCipher,maskBankAccount(bankAccount),bankName,ifsc,address,city,state,pincode,submittedAt)
   db.exec('COMMIT')
  }catch(e){try{db.exec('ROLLBACK')}catch{}throw e}
  return json(res,201,{id:bid,applicationId:appId,slug,name,status:'PENDING_REVIEW',verification:'server_evidence_checked'})
 }catch(error){console.error('verified registration error',error);return json(res,error?.status||500,{error:error?.message||'verified_registration_failed'})}})
 return server
}
