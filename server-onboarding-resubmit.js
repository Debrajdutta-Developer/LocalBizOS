import { parseCookies, validateServerSession } from './server-security.js'
import { encryptSensitive, maskBankAccount, maskPan } from './server-sensitive-data.js'
import { hasVerifiedEvidence } from './server-verification-evidence.js'

const clean=(v,n=240)=>String(v??'').trim().slice(0,n)
const iso=()=>new Date().toISOString()
const json=(res,status,data)=>{if(res.writableEnded)return;res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store, private'});res.end(JSON.stringify(data))}
const sessionToken=req=>{const c=parseCookies(req.headers.cookie);return c['__Host-localbiz_session']||c.localbiz_session||''}
async function body(req,max=131072){let size=0,chunks=[];for await(const c of req){size+=c.length;if(size>max)throw Object.assign(new Error('body_too_large'),{status:413});chunks.push(c)}try{return JSON.parse(Buffer.concat(chunks).toString()||'{}')}catch{throw Object.assign(new Error('invalid_json'),{status:400})}}
const emailOk=v=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)
const panOk=v=>!v||/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(v)
const gstinOk=v=>!v||/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(v)
const ifscOk=v=>/^[A-Z]{4}0[A-Z0-9]{6}$/.test(v)
function sameOrigin(req){const origin=clean(req.headers.origin,300);if(!origin)return true;try{const o=new URL(origin),proto=req.socket.encrypted?'https:':(process.env.TRUST_PROXY==='1'?`${clean(req.headers['x-forwarded-proto'],12)||'http'}:`:'http:'),host=clean(req.headers.host,240);return o.protocol===proto&&o.host===host}catch{return false}}

export function installOnboardingResubmitGateway(server,{db,sessionSecret}){
 const original=server.listeners('request')[0];if(!original)throw new Error('Onboarding resubmit gateway requires request handler');server.removeAllListeners('request')
 server.on('request',async(req,res)=>{try{
  const p=new URL(req.url,'http://localhost').pathname,m=p.match(/^\/api\/platform\/onboarding\/([^/]+)\/resubmit$/)
  if(!m||req.method!=='PATCH')return original.call(server,req,res)
  const payload=validateServerSession(db,sessionToken(req),sessionSecret),username=clean(payload?.sub,64);if(!username)return json(res,401,{error:'authentication_required'});if(!sameOrigin(req))return json(res,403,{error:'same_origin_required'})
  const bid=decodeURIComponent(m[1]),current=db.prepare("SELECT * FROM business_applications WHERE business_id=? AND owner_username=? AND status='CORRECTION_REQUIRED'").get(bid,username);if(!current)return json(res,404,{error:'correctable_business_application_not_found'})
  const x=await body(req);if(x.aadhaar||x.aadhaarNumber||x.aadhaarVerificationRef)return json(res,400,{error:'manual_aadhaar_data_not_accepted_use_identity_verification_flow'})
  const name=clean(x.name||x.legalName,140),legalName=clean(x.legalName||x.name,180),ownerName=clean(x.ownerName,140),email=clean(x.email,320).toLowerCase(),phone=clean(x.phone,30),businessType=clean(x.businessType,80),gstin=clean(x.gstin,15).toUpperCase(),pan=clean(x.pan,10).toUpperCase(),bankAccount=clean(x.bankAccount,40),bankName=clean(x.bankName,120),ifsc=clean(x.ifsc,11).toUpperCase(),address=clean(x.address,400),city=clean(x.city,100),state=clean(x.state,100),pincode=clean(x.pincode,6)
  if(!name||!legalName||!ownerName||!emailOk(email)||!phone||!businessType||!bankAccount||bankAccount.length<6||!bankName||!ifscOk(ifsc)||!address||!city||!state||!/^[1-9][0-9]{5}$/.test(pincode))return json(res,400,{error:'complete_valid_business_details_required'});if(!panOk(pan))return json(res,400,{error:'invalid_pan_format'});if(!gstinOk(gstin))return json(res,400,{error:'invalid_gstin_format'})
  const google=db.prepare("SELECT email,email_verified emailVerified FROM auth_identities WHERE provider='google' AND username=?").get(username);if(!google?.emailVerified||clean(google.email,320).toLowerCase()!==email)return json(res,403,{error:'business_email_must_match_verified_google_email'})
  for(const[kind,value]of [['phone',phone],['bank_account',bankAccount],['address',{address,city,state,pincode}]])if(!hasVerifiedEvidence(db,{username,kind,value}).ok)return json(res,428,{error:`${kind}_verification_required`})
  if(pan&&!hasVerifiedEvidence(db,{username,kind:'pan',value:pan}).ok)return json(res,428,{error:'pan_verification_required'})
  if(gstin&&!hasVerifiedEvidence(db,{username,kind:'gstin',value:gstin}).ok)return json(res,428,{error:'gstin_verification_required'})
  const panCipher=pan?encryptSensitive(pan,`localbizos-onboarding:${bid}:pan`):'',bankCipher=encryptSensitive(bankAccount,`localbizos-onboarding:${bid}:bank`),submittedAt=iso()
  db.exec('BEGIN IMMEDIATE');try{
   db.prepare("UPDATE business_applications SET owner_name=?,email=?,phone=?,legal_name=?,business_type=?,gstin=?,pan_cipher=?,pan_mask=?,aadhaar_last4='',aadhaar_verification_ref='',bank_cipher=?,bank_mask=?,bank_name=?,ifsc=?,address=?,city=?,state=?,pincode=?,status='PENDING_REVIEW',review_note='',submitted_at=?,reviewed_at=NULL,reviewed_by=NULL,activation_token_hash=NULL,activation_expires_at=NULL WHERE business_id=? AND owner_username=? AND status='CORRECTION_REQUIRED'").run(ownerName,email,phone,legalName,businessType,gstin,panCipher,pan?maskPan(pan):'',bankCipher,maskBankAccount(bankAccount),bankName,ifsc,address,city,state,pincode,submittedAt,bid,username)
   db.prepare("UPDATE businesses SET name=?,status='PENDING',approved_at=NULL,approved_by=NULL WHERE id=? AND created_by=?").run(name,bid,username)
   db.exec('COMMIT')
  }catch(e){try{db.exec('ROLLBACK')}catch{}throw e}
  return json(res,200,{ok:true,businessId:bid,status:'PENDING_REVIEW',submittedAt,verification:'server_evidence_checked'})
 }catch(e){console.error('Onboarding resubmit error',e);return json(res,e.status||500,{error:e.status?e.message:'onboarding_resubmit_error'})}})
 return server
}
