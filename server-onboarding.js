import crypto from 'node:crypto'
import { parseCookies, validateServerSession } from './server-security.js'
import { encryptSensitive, maskBankAccount, maskPan } from './server-sensitive-data.js'

const clean=(v,n=240)=>String(v??'').trim().slice(0,n)
const iso=()=>new Date().toISOString()
const now=()=>Date.now()
const id=()=>crypto.randomUUID()
const randomToken=()=>crypto.randomBytes(32).toString('base64url')
const tokenHash=v=>crypto.createHash('sha256').update(String(v)).digest('base64url')
const json=(res,status,data)=>{if(res.writableEnded)return;res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store, private'});res.end(JSON.stringify(data))}
const sessionToken=req=>{const c=parseCookies(req.headers.cookie);return c['__Host-localbiz_session']||c.localbiz_session||''}
async function body(req,max=131072){let size=0,chunks=[];for await(const c of req){size+=c.length;if(size>max)throw Object.assign(new Error('body_too_large'),{status:413});chunks.push(c)}try{return JSON.parse(Buffer.concat(chunks).toString()||'{}')}catch{throw Object.assign(new Error('invalid_json'),{status:400})}}
const emailOk=v=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)
const panOk=v=>/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(v)
const gstinOk=v=>!v||/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(v)
const ifscOk=v=>/^[A-Z]{4}0[A-Z0-9]{6}$/.test(v)
function slugify(v){return clean(v,80).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,50)||`business-${crypto.randomBytes(4).toString('hex')}`}
function uniqueSlug(db,name){const base=slugify(name);let s=base,n=1;while(db.prepare('SELECT 1 FROM businesses WHERE slug=?').get(s))s=`${base}-${++n}`;return s}
function platformAdmin(username){return username===(clean(process.env.ADMIN_USERNAME,64)||'admin')}
function sameOrigin(req){const origin=clean(req.headers.origin,300);if(!origin)return true;try{const o=new URL(origin),proto=req.socket.encrypted?'https:':(process.env.TRUST_PROXY==='1'?`${clean(req.headers['x-forwarded-proto'],12)||'http'}:`:'http:'),host=clean(req.headers.host,240);return o.protocol===proto&&o.host===host}catch{return false}}

export function initBusinessOnboarding(db){
 db.exec(`
 CREATE TABLE IF NOT EXISTS business_applications(
  id TEXT PRIMARY KEY,business_id TEXT NOT NULL UNIQUE,owner_username TEXT NOT NULL,owner_name TEXT NOT NULL,email TEXT NOT NULL,phone TEXT NOT NULL,
  legal_name TEXT NOT NULL,business_type TEXT NOT NULL,gstin TEXT NOT NULL DEFAULT '',pan_cipher TEXT NOT NULL,pan_mask TEXT NOT NULL,
  aadhaar_last4 TEXT NOT NULL,aadhaar_verification_ref TEXT NOT NULL,bank_cipher TEXT NOT NULL,bank_mask TEXT NOT NULL,bank_name TEXT NOT NULL,ifsc TEXT NOT NULL,
  address TEXT NOT NULL,city TEXT NOT NULL,state TEXT NOT NULL,pincode TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'PENDING_REVIEW',review_note TEXT NOT NULL DEFAULT '',
  submitted_at TEXT NOT NULL,reviewed_at TEXT,reviewed_by TEXT,activation_token_hash TEXT,activation_expires_at INTEGER,activated_at TEXT
 );
 CREATE INDEX IF NOT EXISTS idx_business_applications_status ON business_applications(status,submitted_at);
 CREATE TABLE IF NOT EXISTS business_settings(
  business_id TEXT PRIMARY KEY,display_name TEXT NOT NULL DEFAULT '',invoice_prefix TEXT NOT NULL DEFAULT 'INV',invoice_terms TEXT NOT NULL DEFAULT '',logo_url TEXT NOT NULL DEFAULT '',
  signature_name TEXT NOT NULL DEFAULT '',support_email TEXT NOT NULL DEFAULT '',support_phone TEXT NOT NULL DEFAULT '',upi_id TEXT NOT NULL DEFAULT '',bank_display_name TEXT NOT NULL DEFAULT '',updated_at TEXT NOT NULL
 );
 `)
}

function applicationView(row){if(!row)return null;return{id:row.id,businessId:row.business_id,ownerUsername:row.owner_username,ownerName:row.owner_name,email:row.email,phone:row.phone,legalName:row.legal_name,businessType:row.business_type,gstin:row.gstin,panMask:row.pan_mask,aadhaarLast4:row.aadhaar_last4,aadhaarVerificationRef:row.aadhaar_verification_ref,bankMask:row.bank_mask,bankName:row.bank_name,ifsc:row.ifsc,address:row.address,city:row.city,state:row.state,pincode:row.pincode,status:row.status,reviewNote:row.review_note,submittedAt:row.submitted_at,reviewedAt:row.reviewed_at,reviewedBy:row.reviewed_by,activatedAt:row.activated_at}}

export function installBusinessOnboardingGateway(server,{db,sessionSecret}){
 if(!db)throw new Error('Business onboarding gateway requires database');initBusinessOnboarding(db)
 const original=server.listeners('request')[0];if(!original)throw new Error('Business onboarding gateway requires request handler');server.removeAllListeners('request')
 server.on('request',async(req,res)=>{try{
  const p=new URL(req.url,'http://localhost').pathname
  const handled=p==='/api/platform/businesses'||p==='/api/platform/businesses/pending'||p==='/api/platform/businesses/mine'||p.startsWith('/api/platform/onboarding/')||p.startsWith('/api/tenant/settings')
  if(!handled)return original.call(server,req,res)
  const payload=validateServerSession(db,sessionToken(req),sessionSecret),username=clean(payload?.sub,64)
  if(!username)return json(res,401,{error:'authentication_required'})
  if(['POST','PUT','PATCH','DELETE'].includes(req.method||'')&&!sameOrigin(req))return json(res,403,{error:'same_origin_required'})

  if(p==='/api/platform/businesses'&&req.method==='POST'){
   const x=await body(req)
   if(x.aadhaar||x.aadhaarNumber)return json(res,400,{error:'raw_aadhaar_not_accepted_use_verification_reference_and_last4'})
   const name=clean(x.name||x.legalName,140),legalName=clean(x.legalName||x.name,180),ownerName=clean(x.ownerName,140),email=clean(x.email,320).toLowerCase(),phone=clean(x.phone,30),businessType=clean(x.businessType,80),gstin=clean(x.gstin,15).toUpperCase(),pan=clean(x.pan,10).toUpperCase(),aadhaarLast4=clean(x.aadhaarLast4,4),aadhaarRef=clean(x.aadhaarVerificationRef,180),bankAccount=clean(x.bankAccount,40),bankName=clean(x.bankName,120),ifsc=clean(x.ifsc,11).toUpperCase(),address=clean(x.address,400),city=clean(x.city,100),state=clean(x.state,100),pincode=clean(x.pincode,6)
   if(!name||!legalName||!ownerName||!emailOk(email)||!phone||!businessType||!panOk(pan)||!/^[0-9]{4}$/.test(aadhaarLast4)||!aadhaarRef||bankAccount.length<6||!bankName||!ifscOk(ifsc)||!address||!city||!state||!/^[1-9][0-9]{5}$/.test(pincode))return json(res,400,{error:'complete_valid_business_kyc_required'})
   if(!gstinOk(gstin))return json(res,400,{error:'invalid_gstin'})
   const existing=db.prepare("SELECT 1 FROM business_applications WHERE owner_username=? AND status IN ('PENDING_REVIEW','CORRECTION_REQUIRED','APPROVED_PENDING_ACTIVATION')").get(username);if(existing)return json(res,409,{error:'open_business_application_exists'})
   const bid=id(),appId=id(),slug=uniqueSlug(db,name),submittedAt=iso(),panCipher=encryptSensitive(pan,`localbizos-onboarding:${bid}:pan`),bankCipher=encryptSensitive(bankAccount,`localbizos-onboarding:${bid}:bank`)
   db.exec('BEGIN IMMEDIATE');try{
    db.prepare("INSERT INTO businesses(id,slug,name,status,created_by,created_at) VALUES(?,?,?,?,?,?)").run(bid,slug,name,'PENDING',username,submittedAt)
    db.prepare("INSERT INTO business_applications(id,business_id,owner_username,owner_name,email,phone,legal_name,business_type,gstin,pan_cipher,pan_mask,aadhaar_last4,aadhaar_verification_ref,bank_cipher,bank_mask,bank_name,ifsc,address,city,state,pincode,status,submitted_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'PENDING_REVIEW',?)").run(appId,bid,username,ownerName,email,phone,legalName,businessType,gstin,panCipher,maskPan(pan),aadhaarLast4,aadhaarRef,bankCipher,maskBankAccount(bankAccount),bankName,ifsc,address,city,state,pincode,submittedAt)
    db.exec('COMMIT')
   }catch(e){db.exec('ROLLBACK');throw e}
   return json(res,201,{id:bid,applicationId:appId,slug,name,status:'PENDING_REVIEW'})
  }

  if(p==='/api/platform/businesses/mine'&&req.method==='GET')return json(res,200,{applications:db.prepare("SELECT * FROM business_applications WHERE owner_username=? ORDER BY submitted_at DESC").all(username).map(applicationView)})

  if(p==='/api/platform/businesses/pending'&&req.method==='GET'){
   if(!platformAdmin(username))return json(res,403,{error:'platform_admin_required'})
   return json(res,200,{businesses:db.prepare("SELECT a.*,b.slug,b.name FROM business_applications a JOIN businesses b ON b.id=a.business_id WHERE a.status IN ('PENDING_REVIEW','CORRECTION_REQUIRED') ORDER BY a.submitted_at").all().map(r=>({...applicationView(r),slug:r.slug,name:r.name}))})
  }

  const review=p.match(/^\/api\/platform\/onboarding\/([^/]+)\/(approve|correction|reject)$/)
  if(review&&req.method==='POST'){
   if(!platformAdmin(username))return json(res,403,{error:'platform_admin_required'})
   const bid=decodeURIComponent(review[1]),action=review[2],app=db.prepare('SELECT * FROM business_applications WHERE business_id=?').get(bid);if(!app)return json(res,404,{error:'business_application_not_found'})
   const x=await body(req),note=clean(x.note,800),reviewedAt=iso()
   if(action==='correction'&&!note)return json(res,400,{error:'correction_note_required'})
   if(action==='reject'){
    db.prepare("UPDATE business_applications SET status='REJECTED',review_note=?,reviewed_at=?,reviewed_by=?,activation_token_hash=NULL,activation_expires_at=NULL WHERE business_id=?").run(note,reviewedAt,username,bid);db.prepare("UPDATE businesses SET status='REJECTED' WHERE id=?").run(bid);return json(res,200,{ok:true,status:'REJECTED'})
   }
   if(action==='correction'){
    db.prepare("UPDATE business_applications SET status='CORRECTION_REQUIRED',review_note=?,reviewed_at=?,reviewed_by=?,activation_token_hash=NULL,activation_expires_at=NULL WHERE business_id=?").run(note,reviewedAt,username,bid);db.prepare("UPDATE businesses SET status='CORRECTION_REQUIRED' WHERE id=?").run(bid);return json(res,200,{ok:true,status:'CORRECTION_REQUIRED'})
   }
   const raw=randomToken(),exp=now()+24*60*60*1000
   db.exec('BEGIN IMMEDIATE');try{
    db.prepare("UPDATE business_applications SET status='APPROVED_PENDING_ACTIVATION',review_note=?,reviewed_at=?,reviewed_by=?,activation_token_hash=?,activation_expires_at=? WHERE business_id=?").run(note,reviewedAt,username,tokenHash(raw),exp,bid)
    db.prepare("UPDATE businesses SET status='APPROVED_PENDING_ACTIVATION',approved_at=?,approved_by=? WHERE id=?").run(reviewedAt,username,bid)
    db.prepare("INSERT INTO business_memberships(id,business_id,username,email,role,status,created_at,approved_at,approved_by) VALUES(?,?,?,?,?,'PENDING',?,?,?) ON CONFLICT(business_id,username) DO UPDATE SET email=excluded.email,role='BUSINESS_OWNER',status='PENDING',approved_at=excluded.approved_at,approved_by=excluded.approved_by").run(id(),bid,app.owner_username,app.email,'BUSINESS_OWNER',app.submitted_at,reviewedAt,username)
    db.exec('COMMIT')
   }catch(e){db.exec('ROLLBACK');throw e}
   return json(res,200,{ok:true,status:'APPROVED_PENDING_ACTIVATION',activationPath:`/activate-business/${encodeURIComponent(raw)}`,expiresIn:86400})
  }

  const activate=p.match(/^\/api\/platform\/onboarding\/activate\/([^/]+)$/)
  if(activate&&req.method==='POST'){
   const raw=decodeURIComponent(activate[1]),app=db.prepare("SELECT * FROM business_applications WHERE activation_token_hash=? AND status='APPROVED_PENDING_ACTIVATION'").get(tokenHash(raw));if(!app||Number(app.activation_expires_at)<now())return json(res,404,{error:'activation_invalid_or_expired'});if(app.owner_username!==username)return json(res,403,{error:'activation_owner_mismatch'})
   const activatedAt=iso();db.exec('BEGIN IMMEDIATE');try{db.prepare("UPDATE business_applications SET status='ACTIVE',activation_token_hash=NULL,activation_expires_at=NULL,activated_at=? WHERE business_id=?").run(activatedAt,app.business_id);db.prepare("UPDATE businesses SET status='ACTIVE' WHERE id=?").run(app.business_id);db.prepare("UPDATE business_memberships SET status='ACTIVE',approved_at=COALESCE(approved_at,?),approved_by=COALESCE(approved_by,'platform') WHERE business_id=? AND username=? AND role='BUSINESS_OWNER'").run(activatedAt,app.business_id,username);db.prepare("INSERT OR IGNORE INTO business_settings(business_id,display_name,invoice_prefix,invoice_terms,logo_url,signature_name,support_email,support_phone,upi_id,bank_display_name,updated_at) VALUES(?,?, 'INV','', '',?,?,?,?,?,?)").run(app.business_id,app.legal_name,app.owner_name,app.email,app.phone,'',app.bank_name,activatedAt);db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}
   return json(res,200,{ok:true,status:'ACTIVE',businessId:app.business_id})
  }

  if(p==='/api/tenant/settings'&&req.method==='GET'){
   const bid=clean(req.headers['x-localbiz-business-id'],80),m=db.prepare("SELECT role FROM business_memberships WHERE business_id=? AND username=? AND status='ACTIVE'").get(bid,username);if(!bid||!m)return json(res,403,{error:'business_access_denied'});const s=db.prepare('SELECT * FROM business_settings WHERE business_id=?').get(bid);return json(res,200,{settings:s||null})
  }
  if(p==='/api/tenant/settings'&&req.method==='PATCH'){
   const bid=clean(req.headers['x-localbiz-business-id'],80),m=db.prepare("SELECT role FROM business_memberships WHERE business_id=? AND username=? AND status='ACTIVE'").get(bid,username);if(!bid||!m)return json(res,403,{error:'business_access_denied'});if(m.role!=='BUSINESS_OWNER')return json(res,403,{error:'owner_required'});const x=await body(req),displayName=clean(x.displayName,160),prefix=clean(x.invoicePrefix,20).toUpperCase().replace(/[^A-Z0-9_-]/g,''),terms=clean(x.invoiceTerms,1000),logoUrl=clean(x.logoUrl,500),signatureName=clean(x.signatureName,140),supportEmail=clean(x.supportEmail,320).toLowerCase(),supportPhone=clean(x.supportPhone,30),upiId=clean(x.upiId,120),bankDisplayName=clean(x.bankDisplayName,140);if(!displayName||!prefix||prefix.length>20||(supportEmail&&!emailOk(supportEmail)))return json(res,400,{error:'invalid_business_settings'});db.prepare("INSERT INTO business_settings(business_id,display_name,invoice_prefix,invoice_terms,logo_url,signature_name,support_email,support_phone,upi_id,bank_display_name,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(business_id) DO UPDATE SET display_name=excluded.display_name,invoice_prefix=excluded.invoice_prefix,invoice_terms=excluded.invoice_terms,logo_url=excluded.logo_url,signature_name=excluded.signature_name,support_email=excluded.support_email,support_phone=excluded.support_phone,upi_id=excluded.upi_id,bank_display_name=excluded.bank_display_name,updated_at=excluded.updated_at").run(bid,displayName,prefix,terms,logoUrl,signatureName,supportEmail,supportPhone,upiId,bankDisplayName,iso());return json(res,200,{ok:true})
  }

  return original.call(server,req,res)
 }catch(e){console.error('Business onboarding error',e);return json(res,e.status||500,{error:e.status?e.message:'business_onboarding_error'})}})
 return server
}
