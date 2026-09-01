import crypto from 'node:crypto'
import { parseCookies,validateServerSession } from './server-security.js'

const clean=(v,n=500)=>String(v??'').trim().slice(0,n)
const iso=()=>new Date().toISOString()
const hash=v=>crypto.createHash('sha256').update(String(v)).digest('base64url')
const json=(res,status,data)=>{if(res.writableEnded)return;res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store, private'});res.end(JSON.stringify(data))}
const sessionToken=req=>{const c=parseCookies(req.headers.cookie);return c['__Host-localbiz_session']||c.localbiz_session||''}
const normalizePhone=v=>clean(v,32).replace(/[^0-9+]/g,'')
const normalizeBank=v=>clean(v,64).replace(/\s+/g,'')
const normalizePan=v=>clean(v,10).toUpperCase()
const normalizeGstin=v=>clean(v,15).toUpperCase()
const normalizeAddress=x=>[clean(x.address,400).toLowerCase().replace(/\s+/g,' '),clean(x.city,100).toLowerCase(),clean(x.state,100).toLowerCase(),clean(x.pincode,6)].join('|')

export function verificationSubject(kind,value){
 if(kind==='phone')return hash(`phone:${normalizePhone(value)}`)
 if(kind==='bank_account')return hash(`bank:${normalizeBank(value)}`)
 if(kind==='pan')return hash(`pan:${normalizePan(value)}`)
 if(kind==='gstin')return hash(`gstin:${normalizeGstin(value)}`)
 if(kind==='address')return hash(`address:${typeof value==='string'?clean(value,800):normalizeAddress(value||{})}`)
 throw new Error('unsupported_verification_kind')
}

export function initVerificationEvidence(db){db.exec(`
 CREATE TABLE IF NOT EXISTS verification_evidence(
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  kind TEXT NOT NULL,
  subject_hash TEXT NOT NULL,
  provider TEXT NOT NULL,
  provider_reference TEXT NOT NULL,
  status TEXT NOT NULL,
  verified_at TEXT NOT NULL,
  expires_at INTEGER,
  created_at TEXT NOT NULL,
  UNIQUE(username,kind,subject_hash,provider_reference)
 );
 CREATE INDEX IF NOT EXISTS idx_verification_evidence_lookup ON verification_evidence(username,kind,subject_hash,status,verified_at);
 `)}

export function hasVerifiedEvidence(db,{username,kind,value}){
 const subjectHash=verificationSubject(kind,value),row=db.prepare("SELECT provider,provider_reference providerReference,verified_at verifiedAt,expires_at expiresAt FROM verification_evidence WHERE username=? AND kind=? AND subject_hash=? AND status='VERIFIED' AND (expires_at IS NULL OR expires_at>?) ORDER BY verified_at DESC LIMIT 1").get(username,kind,subjectHash,Date.now())
 return row?{ok:true,...row}:{ok:false}
}

export function recordVerifiedEvidence(db,{username,kind,value,provider,providerReference,expiresAt=null}){
 if(process.env.NODE_ENV!=='test'&&process.env.ALLOW_INTERNAL_VERIFICATION_WRITE!=='1')throw new Error('internal_verification_write_disabled')
 const id=crypto.randomUUID(),at=iso();db.prepare("INSERT INTO verification_evidence(id,username,kind,subject_hash,provider,provider_reference,status,verified_at,expires_at,created_at) VALUES(?,?,?,?,?,?,'VERIFIED',?,?,?)").run(id,username,kind,verificationSubject(kind,value),clean(provider,80),clean(providerReference,240),at,expiresAt,at);return id
}

export function installVerificationEvidenceGateway(server,{db,sessionSecret}){
 initVerificationEvidence(db)
 const original=server.listeners('request')[0];if(!original)throw new Error('verification evidence gateway requires request handler');server.removeAllListeners('request')
 server.on('request',(req,res)=>{
  const u=new URL(req.url,'http://localhost');if(u.pathname!=='/api/onboarding/verification/status')return original.call(server,req,res)
  const payload=validateServerSession(db,sessionToken(req),sessionSecret,{touch:false}),username=clean(payload?.sub,64);if(!username)return json(res,401,{error:'authentication_required'})
  const google=db.prepare("SELECT email,email_verified emailVerified FROM auth_identities WHERE provider='google' AND username=?").get(username)
  const rows=db.prepare("SELECT kind,provider,provider_reference providerReference,verified_at verifiedAt,expires_at expiresAt FROM verification_evidence WHERE username=? AND status='VERIFIED' AND (expires_at IS NULL OR expires_at>?) ORDER BY verified_at DESC").all(username,Date.now())
  return json(res,200,{google:{verified:Boolean(google?.emailVerified),email:google?.email||null},evidence:rows})
 })
 return server
}
