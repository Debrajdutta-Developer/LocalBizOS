import crypto from 'node:crypto'
import { appendFile, mkdir } from 'node:fs/promises'
import path from 'node:path'

const SESSION_TTL_MS=12*60*60*1000
const MUTATING=new Set(['POST','PUT','PATCH','DELETE'])
const csrfNonces=new Map()
const attempts=new Map()
const memorySessions=new Map()
const now=()=>Date.now()
const timingEqual=(a,b)=>{const aa=Buffer.from(String(a||'')),bb=Buffer.from(String(b||''));return aa.length===bb.length&&crypto.timingSafeEqual(aa,bb)}

export function verifySignedSession(token,secret){try{const[body,sig]=String(token||'').split('.');if(!body||!sig||!secret)return null;const expected=crypto.createHmac('sha256',secret).update(body).digest('base64url');if(!timingEqual(sig,expected))return null;const payload=JSON.parse(Buffer.from(body,'base64url').toString());return payload.exp&&Date.now()<=payload.exp?payload:null}catch{return null}}
export function parseCookies(header=''){return Object.fromEntries(String(header).split(';').map(v=>v.trim()).filter(Boolean).map(v=>{const i=v.indexOf('=');return i<0?[v,'']:[v.slice(0,i),decodeURIComponent(v.slice(i+1))]}))}
export function clientIp(req){const trusted=process.env.TRUST_PROXY==='1';const forwarded=trusted?String(req.headers['x-forwarded-for']||'').split(',')[0].trim():'';return forwarded||req.socket.remoteAddress||'unknown'}
function isHttps(req){const trusted=process.env.TRUST_PROXY==='1';const forwarded=trusted?String(req.headers['x-forwarded-proto']||'').split(',')[0].trim():'';return Boolean(req.socket.encrypted)||forwarded==='https'}
function cookieName(req){return isHttps(req)?'__Host-localbiz_session':'localbiz_session'}
function cookieLine(req,token,maxAgeMs=SESSION_TTL_MS){return `${cookieName(req)}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${Math.floor(maxAgeMs/1000)}${isHttps(req)?'; Secure':''}`}
export function serverSessionCookie(req,token,maxAgeMs=SESSION_TTL_MS){return cookieLine(req,token,maxAgeMs)}
function clearCookie(req){return `${cookieName(req)}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${isHttps(req)?'; Secure':''}`}
function sessionToken(req){const c=parseCookies(req.headers.cookie);return c['__Host-localbiz_session']||c.localbiz_session||''}
function json(res,status,data,headers={}){if(res.writableEnded)return;res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store',...headers});res.end(JSON.stringify(data))}
function applyHeaders(req,res){res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=(), payment=(), usb=()');res.setHeader('Cross-Origin-Opener-Policy','same-origin');res.setHeader('Cross-Origin-Resource-Policy','same-origin');res.setHeader('Origin-Agent-Cluster','?1');res.setHeader('Content-Security-Policy',"default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self' data:; connect-src 'self' https: wss:; worker-src 'self' blob:; manifest-src 'self'");if(isHttps(req))res.setHeader('Strict-Transport-Security','max-age=31536000; includeSubDomains')}
function rateKey(req,scope){return `${scope}:${clientIp(req)}`}
function limited(key,limit,windowMs){const t=now(),a=attempts.get(key)||{count:0,reset:t+windowMs};if(t>a.reset){a.count=0;a.reset=t+windowMs}a.count++;attempts.set(key,a);return a.count>limit}
function csrfFor(token,secret){const nonce=crypto.randomBytes(24).toString('base64url');const sig=crypto.createHmac('sha256',secret).update(`${token}.${nonce}`).digest('base64url');csrfNonces.set(token,{nonce,sig,exp:now()+30*60*1000});return `${nonce}.${sig}`}
function verifyCsrf(token,value,secret){const rec=csrfNonces.get(token);if(!rec||rec.exp<now())return false;const[nonce,sig]=String(value||'').split('.');if(nonce!==rec.nonce||!sig)return false;const expected=crypto.createHmac('sha256',secret).update(`${token}.${nonce}`).digest('base64url');return timingEqual(sig,expected)}
function signSession(payload,secret){const body=Buffer.from(JSON.stringify(payload)).toString('base64url');const sig=crypto.createHmac('sha256',secret).update(body).digest('base64url');return `${body}.${sig}`}
function tokenHash(token){return crypto.createHash('sha256').update(String(token)).digest('base64url')}
function ipHash(req){const secret=String(process.env.AUDIT_LOG_SECRET||process.env.SESSION_SECRET||'localbizos');return crypto.createHmac('sha256',secret).update(clientIp(req)).digest('base64url').slice(0,24)}
function initSessions(db){if(!db)return;db.exec(`CREATE TABLE IF NOT EXISTS app_sessions(sid TEXT PRIMARY KEY,username TEXT NOT NULL,token_hash TEXT NOT NULL UNIQUE,auth_method TEXT NOT NULL,created_at INTEGER NOT NULL,last_seen_at INTEGER NOT NULL,expires_at INTEGER NOT NULL,revoked_at INTEGER,ip_hash TEXT NOT NULL,user_agent TEXT NOT NULL);CREATE INDEX IF NOT EXISTS idx_app_sessions_user ON app_sessions(username,expires_at);`);db.prepare('DELETE FROM app_sessions WHERE expires_at < ?').run(now()-7*24*60*60*1000)}
function putSession(db,row){if(db)db.prepare('INSERT INTO app_sessions(sid,username,token_hash,auth_method,created_at,last_seen_at,expires_at,revoked_at,ip_hash,user_agent) VALUES(?,?,?,?,?,?,?,?,?,?)').run(row.sid,row.username,row.tokenHash,row.authMethod,row.createdAt,row.lastSeenAt,row.expiresAt,null,row.ipHash,row.userAgent);else memorySessions.set(row.sid,row)}
function getSession(db,sid){return db?db.prepare('SELECT sid,username,token_hash tokenHash,auth_method authMethod,created_at createdAt,last_seen_at lastSeenAt,expires_at expiresAt,revoked_at revokedAt,ip_hash ipHash,user_agent userAgent FROM app_sessions WHERE sid=?').get(sid):memorySessions.get(sid)}
function touchSession(db,sid,t){const row=getSession(db,sid);if(!row||t-Number(row.lastSeenAt||0)<5*60*1000)return;if(db)db.prepare('UPDATE app_sessions SET last_seen_at=? WHERE sid=?').run(t,sid);else{row.lastSeenAt=t;memorySessions.set(sid,row)}}
function revokeSession(db,sid){if(!sid)return;if(db)db.prepare('UPDATE app_sessions SET revoked_at=? WHERE sid=? AND revoked_at IS NULL').run(now(),sid);else{const row=memorySessions.get(sid);if(row){row.revokedAt=now();memorySessions.set(sid,row)}}}
function listSessions(db,username){const t=now();if(db)return db.prepare('SELECT sid,auth_method authMethod,created_at createdAt,last_seen_at lastSeenAt,expires_at expiresAt,ip_hash ipHash,user_agent userAgent,revoked_at revokedAt FROM app_sessions WHERE username=? AND expires_at>? AND revoked_at IS NULL ORDER BY created_at DESC').all(username,t);return [...memorySessions.values()].filter(r=>r.username===username&&r.expiresAt>t&&!r.revokedAt).sort((a,b)=>b.createdAt-a.createdAt)}

export function createServerSession(db,{username,sessionSecret,req,amr=['password'],authTime=now()}){const sid=crypto.randomUUID(),createdAt=now(),expiresAt=createdAt+SESSION_TTL_MS,token=signSession({sub:username,sid,amr,auth_time:authTime,exp:expiresAt},sessionSecret);putSession(db,{sid,username,tokenHash:tokenHash(token),authMethod:amr.includes('passkey')?'passkey':amr.includes('google')?'google':'password',createdAt,lastSeenAt:createdAt,expiresAt,revokedAt:null,ipHash:req?ipHash(req):'unknown',userAgent:String(req?.headers?.['user-agent']||'').slice(0,240)});return{token,sid,expiresAt}}
export function validateServerSession(db,token,sessionSecret,{touch=true}={}){const payload=verifySignedSession(token,sessionSecret);if(!payload||!payload.sid)return null;const row=getSession(db,payload.sid);if(!row||row.revokedAt||Number(row.expiresAt)<now()||row.username!==payload.sub||row.tokenHash!==tokenHash(token))return null;if(touch)touchSession(db,payload.sid,now());return payload}

async function audit(req,event,detail={}){try{const dir=process.env.SECURITY_AUDIT_DIR||'data';await mkdir(dir,{recursive:true});const core={ts:new Date().toISOString(),event,ipHash:ipHash(req),method:req.method,path:new URL(req.url,'http://localhost').pathname,ua:String(req.headers['user-agent']||'').slice(0,240),...detail};const secret=String(process.env.AUDIT_LOG_SECRET||process.env.SESSION_SECRET||'');const signature=secret.length>=32?crypto.createHmac('sha256',secret).update(JSON.stringify(core)).digest('base64url'):null;await appendFile(path.join(dir,'security-audit.jsonl'),JSON.stringify({...core,signature})+'\n',{encoding:'utf8',mode:0o600})}catch{}}

export function installSecurityGateway(server,{sessionSecret,db=null}){
 if(!sessionSecret||sessionSecret.length<32)throw new Error('SESSION_SECRET must be at least 32 characters');initSessions(db);if(!db)memorySessions.clear()
 const original=server.listeners('request')[0];if(!original)throw new Error('Base request handler missing');server.removeAllListeners('request')
 server.on('request',async(req,res)=>{
  applyHeaders(req,res)
  const p=new URL(req.url,'http://localhost').pathname
  if(p==='/api/admin/login'&&req.method==='POST'&&limited(rateKey(req,'login'),12,10*60*1000)){await audit(req,'LOGIN_RATE_LIMIT');return json(res,429,{error:'too_many_attempts'})}
  if(p==='/api/admin/security/session'&&req.method==='POST'){
   const bearer=String(req.headers.authorization||'').replace(/^Bearer\s+/i,'');const source=verifySignedSession(bearer,sessionSecret)
   if(!source){await audit(req,'SESSION_PROMOTION_DENIED');return json(res,401,{error:'unauthorized'})}
   if(source.sid)revokeSession(db,source.sid)
   const created=createServerSession(db,{username:String(source.sub||''),sessionSecret,req,amr:Array.isArray(source.amr)?source.amr:['password'],authTime:Number(source.auth_time||now())})
   await audit(req,'SESSION_CREATED',{sub:String(source.sub||''),sid:created.sid})
   return json(res,200,{ok:true,user:source.sub,sessionId:created.sid,expiresAt:created.expiresAt},{'set-cookie':cookieLine(req,created.token)})
  }

  const cookieToken=sessionToken(req),cookiePayload=validateServerSession(db,cookieToken,sessionSecret)

  if(p==='/api/admin/security/logout'&&req.method==='POST'){
   if(cookiePayload)revokeSession(db,cookiePayload.sid);csrfNonces.delete(cookieToken);await audit(req,'LOGOUT',{sid:cookiePayload?.sid||null});return json(res,200,{ok:true},{'set-cookie':clearCookie(req)})
  }
  if(p==='/api/admin/security/csrf'&&req.method==='GET'){
   if(!cookiePayload)return json(res,401,{error:'unauthorized'})
   return json(res,200,{csrfToken:csrfFor(cookieToken,sessionSecret),expiresIn:1800})
  }
  if(p==='/api/admin/security/status'&&req.method==='GET')return json(res,200,{authenticated:Boolean(cookiePayload),user:cookiePayload?.sub||null,sessionId:cookiePayload?.sid||null,secureTransport:isHttps(req),headers:'hardened',csrf:'enabled_for_cookie_sessions',revocableSessions:true})
  if(p==='/api/admin/security/sessions'&&req.method==='GET'){
   if(!cookiePayload)return json(res,401,{error:'unauthorized'})
   return json(res,200,{currentSessionId:cookiePayload.sid,sessions:listSessions(db,cookiePayload.sub).map(s=>({...s,current:s.sid===cookiePayload.sid,ipHash:s.ipHash,userAgent:s.userAgent||''}))})
  }
  const revokeMatch=p.match(/^\/api\/admin\/security\/sessions\/([^/]+)$/)
  if(revokeMatch&&req.method==='DELETE'){
   if(!cookiePayload)return json(res,401,{error:'unauthorized'})
   if(!verifyCsrf(cookieToken,req.headers['x-csrf-token'],sessionSecret))return json(res,403,{error:'csrf_required'})
   const sid=decodeURIComponent(revokeMatch[1]),row=getSession(db,sid)
   if(!row||row.username!==cookiePayload.sub)return json(res,404,{error:'session_not_found'})
   revokeSession(db,sid);await audit(req,'SESSION_REVOKED',{sid,by:cookiePayload.sid})
   const headers=sid===cookiePayload.sid?{'set-cookie':clearCookie(req)}:{}
   return json(res,200,{ok:true,revoked:sid,current:sid===cookiePayload.sid},headers)
  }
  if(p==='/api/admin/security/rotate'&&req.method==='POST'){
   if(!cookiePayload)return json(res,401,{error:'unauthorized'})
   if(!verifyCsrf(cookieToken,req.headers['x-csrf-token'],sessionSecret))return json(res,403,{error:'csrf_required'})
   revokeSession(db,cookiePayload.sid);csrfNonces.delete(cookieToken)
   const created=createServerSession(db,{username:cookiePayload.sub,sessionSecret,req,amr:Array.isArray(cookiePayload.amr)?cookiePayload.amr:['password'],authTime:Number(cookiePayload.auth_time||now())})
   await audit(req,'SESSION_ROTATED',{oldSid:cookiePayload.sid,newSid:created.sid})
   return json(res,200,{ok:true,sessionId:created.sid,expiresAt:created.expiresAt},{'set-cookie':cookieLine(req,created.token)})
  }

  if(cookiePayload){const supplied=String(req.headers.authorization||'');if(!supplied||/^Bearer\s+(?:null|undefined)?$/i.test(supplied))req.headers.authorization=`Bearer ${cookieToken}`}
  if(cookiePayload&&p.startsWith('/api/admin/')&&MUTATING.has(req.method||'GET')&&!['/api/admin/security/session','/api/admin/security/logout','/api/admin/security/rotate'].includes(p)&&!revokeMatch){if(!verifyCsrf(cookieToken,req.headers['x-csrf-token'],sessionSecret)){await audit(req,'CSRF_BLOCKED',{sub:String(cookiePayload.sub||'')});return json(res,403,{error:'csrf_required'})}}
  if(p.startsWith('/api/admin/')&&cookiePayload)res.setHeader('Cache-Control','no-store, private')
  return original.call(server,req,res)
 })
 return server
}
