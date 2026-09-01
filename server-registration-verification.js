import crypto from 'node:crypto'
import { parseCookies, validateServerSession } from './server-security.js'

const clean=(v,n=300)=>String(v??'').trim().slice(0,n)
const json=(res,status,data)=>{if(res.writableEnded)return;res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store, private'});res.end(JSON.stringify(data))}
const sessionToken=req=>{const c=parseCookies(req.headers.cookie);return c['__Host-localbiz_session']||c.localbiz_session||''}
const sha=v=>crypto.createHash('sha256').update(String(v)).digest('hex')
const phoneOk=v=>/^[6-9][0-9]{9}$/.test(v)
const emailOk=v=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)
const ifscOk=v=>/^[A-Z]{4}0[A-Z0-9]{6}$/.test(v)

export function initRegistrationVerification(db){db.exec(`
 CREATE TABLE IF NOT EXISTS registration_verifications(
  owner_username TEXT PRIMARY KEY,
  email TEXT NOT NULL DEFAULT '',email_verified_at TEXT,
  phone TEXT NOT NULL DEFAULT '',phone_verified_at TEXT,
  bank_fingerprint TEXT NOT NULL DEFAULT '',bank_verified_at TEXT,
  ifsc TEXT NOT NULL DEFAULT '',ifsc_verified_at TEXT,
  aadhaar_reference_hash TEXT NOT NULL DEFAULT '',aadhaar_verified_at TEXT,
  provider TEXT NOT NULL DEFAULT '',provider_reference TEXT NOT NULL DEFAULT '',updated_at TEXT NOT NULL
 );
`)}

function rowView(r){return r?{email:r.email,emailVerified:Boolean(r.email_verified_at),phone:r.phone,phoneVerified:Boolean(r.phone_verified_at),bankVerified:Boolean(r.bank_verified_at),ifsc:r.ifsc,ifscVerified:Boolean(r.ifsc_verified_at),aadhaarVerified:Boolean(r.aadhaar_verified_at),provider:r.provider,updatedAt:r.updated_at}:null}

export function installRegistrationVerificationGateway(server,{db,sessionSecret}){
 initRegistrationVerification(db)
 const original=server.listeners('request')[0];if(!original)throw new Error('registration verification requires request handler');server.removeAllListeners('request')
 server.on('request',async(req,res)=>{try{
  const p=new URL(req.url,'http://localhost').pathname
  if(!p.startsWith('/api/platform/registration-verification'))return original.call(server,req,res)
  const payload=validateServerSession(db,sessionToken(req),sessionSecret),username=clean(payload?.sub,64);if(!username)return json(res,401,{error:'authentication_required'})
  if(p==='/api/platform/registration-verification'&&req.method==='GET')return json(res,200,{verification:rowView(db.prepare('SELECT * FROM registration_verifications WHERE owner_username=?').get(username))})
  return json(res,404,{error:'not_found'})
 }catch(e){console.error('registration verification gateway',e);return json(res,500,{error:'registration_verification_failed'})}})
}

// Called only by trusted server-side verification adapters after the external provider
// has verified the claim. Never expose this function directly as a public "mark verified" API.
export function recordVerifiedRegistrationClaim(db,{username,email,phone,bankAccount,ifsc,aadhaarVerificationRef,provider,providerReference}){
 const u=clean(username,64),now=new Date().toISOString();if(!u)throw new Error('username_required')
 const current=db.prepare('SELECT * FROM registration_verifications WHERE owner_username=?').get(u)||{}
 const e=email?clean(email,320).toLowerCase():clean(current.email,320),ph=phone?clean(phone,10):clean(current.phone,10),code=ifsc?clean(ifsc,11).toUpperCase():clean(current.ifsc,11)
 if(email&&!emailOk(e))throw new Error('invalid_verified_email');if(phone&&!phoneOk(ph))throw new Error('invalid_verified_phone');if(ifsc&&!ifscOk(code))throw new Error('invalid_verified_ifsc')
 const bankFp=bankAccount?sha(clean(bankAccount,40)):clean(current.bank_fingerprint,128),aadhaarHash=aadhaarVerificationRef?sha(clean(aadhaarVerificationRef,300)):clean(current.aadhaar_reference_hash,128)
 db.prepare(`INSERT INTO registration_verifications(owner_username,email,email_verified_at,phone,phone_verified_at,bank_fingerprint,bank_verified_at,ifsc,ifsc_verified_at,aadhaar_reference_hash,aadhaar_verified_at,provider,provider_reference,updated_at)
 VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(owner_username) DO UPDATE SET email=excluded.email,email_verified_at=COALESCE(excluded.email_verified_at,registration_verifications.email_verified_at),phone=excluded.phone,phone_verified_at=COALESCE(excluded.phone_verified_at,registration_verifications.phone_verified_at),bank_fingerprint=excluded.bank_fingerprint,bank_verified_at=COALESCE(excluded.bank_verified_at,registration_verifications.bank_verified_at),ifsc=excluded.ifsc,ifsc_verified_at=COALESCE(excluded.ifsc_verified_at,registration_verifications.ifsc_verified_at),aadhaar_reference_hash=excluded.aadhaar_reference_hash,aadhaar_verified_at=COALESCE(excluded.aadhaar_verified_at,registration_verifications.aadhaar_verified_at),provider=excluded.provider,provider_reference=excluded.provider_reference,updated_at=excluded.updated_at`)
 .run(u,e,email?now:null,ph,phone?now:null,bankFp,bankAccount?now:null,code,ifsc?now:null,aadhaarHash,aadhaarVerificationRef?now:null,clean(provider,80),clean(providerReference,180),now)
}

export function requireVerifiedRegistration(db,username,{email,phone,bankAccount,ifsc,aadhaarVerificationRef}){
 const r=db.prepare('SELECT * FROM registration_verifications WHERE owner_username=?').get(clean(username,64));if(!r)return{ok:false,error:'identity_verification_required'}
 if(!r.email_verified_at||clean(r.email,320).toLowerCase()!==clean(email,320).toLowerCase())return{ok:false,error:'verified_email_mismatch'}
 if(!r.phone_verified_at||clean(r.phone,10)!==clean(phone,10))return{ok:false,error:'verified_phone_mismatch'}
 if(!r.bank_verified_at||clean(r.bank_fingerprint,128)!==sha(clean(bankAccount,40)))return{ok:false,error:'verified_bank_account_mismatch'}
 if(!r.ifsc_verified_at||clean(r.ifsc,11)!==clean(ifsc,11).toUpperCase())return{ok:false,error:'verified_ifsc_mismatch'}
 if(!r.aadhaar_verified_at||clean(r.aadhaar_reference_hash,128)!==sha(clean(aadhaarVerificationRef,300)))return{ok:false,error:'verified_identity_reference_mismatch'}
 return{ok:true,provider:r.provider}
}
