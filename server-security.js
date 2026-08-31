import crypto from 'node:crypto'
import { appendFile, mkdir } from 'node:fs/promises'
import path from 'node:path'

const SESSION_TTL_SECONDS=12*60*60
const MUTATING=new Set(['POST','PUT','PATCH','DELETE'])
const csrfNonces=new Map()
const attempts=new Map()
const now=()=>Date.now()
const timingEqual=(a,b)=>{const aa=Buffer.from(String(a||'')),bb=Buffer.from(String(b||''));return aa.length===bb.length&&crypto.timingSafeEqual(aa,bb)}

export function verifySignedSession(token,secret){try{const[body,sig]=String(token||'').split('.');if(!body||!sig||!secret)return null;const expected=crypto.createHmac('sha256',secret).update(body).digest('base64url');if(!timingEqual(sig,expected))return null;const payload=JSON.parse(Buffer.from(body,'base64url').toString());return payload.exp&&Date.now()<=payload.exp?payload:null}catch{return null}}
export function parseCookies(header=''){return Object.fromEntries(String(header).split(';').map(v=>v.trim()).filter(Boolean).map(v=>{const i=v.indexOf('=');return i<0?[v,'']:[v.slice(0,i),decodeURIComponent(v.slice(i+1))]}))}
export function clientIp(req){const trusted=process.env.TRUST_PROXY==='1';const forwarded=trusted?String(req.headers['x-forwarded-for']||'').split(',')[0].trim():'';return forwarded||req.socket.remoteAddress||'unknown'}
function isHttps(req){const trusted=process.env.TRUST_PROXY==='1';const forwarded=trusted?String(req.headers['x-forwarded-proto']||'').split(',')[0].trim():'';return Boolean(req.socket.encrypted)||forwarded==='https'}
function cookieName(req){return isHttps(req)?'__Host-localbiz_session':'localbiz_session'}
function cookieLine(req,token,maxAge=SESSION_TTL_SECONDS){return `${cookieName(req)}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${isHttps(req)?'; Secure':''}`}
function clearCookie(req){return `${cookieName(req)}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${isHttps(req)?'; Secure':''}`}
function sessionToken(req){const c=parseCookies(req.headers.cookie);return c['__Host-localbiz_session']||c.localbiz_session||''}
function json(res,status,data,headers={}){if(res.writableEnded)return;res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store',...headers});res.end(JSON.stringify(data))}
function applyHeaders(req,res){res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=(), payment=(), usb=()');res.setHeader('Cross-Origin-Opener-Policy','same-origin');res.setHeader('Cross-Origin-Resource-Policy','same-origin');res.setHeader('Origin-Agent-Cluster','?1');res.setHeader('Content-Security-Policy',"default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self' data:; connect-src 'self' https: wss:; worker-src 'self' blob:; manifest-src 'self'");if(isHttps(req))res.setHeader('Strict-Transport-Security','max-age=31536000; includeSubDomains')}
function rateKey(req,scope){return `${scope}:${clientIp(req)}`}
function limited(key,limit,windowMs){const t=now(),a=attempts.get(key)||{count:0,reset:t+windowMs};if(t>a.reset){a.count=0;a.reset=t+windowMs}a.count++;attempts.set(key,a);return a.count>limit}
function csrfFor(token,secret){const nonce=crypto.randomBytes(24).toString('base64url');const sig=crypto.createHmac('sha256',secret).update(`${token}.${nonce}`).digest('base64url');csrfNonces.set(token,{nonce,sig,exp:now()+30*60*1000});return `${nonce}.${sig}`}
function verifyCsrf(token,value,secret){const rec=csrfNonces.get(token);if(!rec||rec.exp<now())return false;const[nonce,sig]=String(value||'').split('.');if(nonce!==rec.nonce||!sig)return false;const expected=crypto.createHmac('sha256',secret).update(`${token}.${nonce}`).digest('base64url');return timingEqual(sig,expected)}
async function audit(req,event,detail={}){try{const dir=process.env.SECURITY_AUDIT_DIR||'data';await mkdir(dir,{recursive:true});const core={ts:new Date().toISOString(),event,ip:clientIp(req),method:req.method,path:new URL(req.url,'http://localhost').pathname,ua:String(req.headers['user-agent']||'').slice(0,240),...detail};const secret=String(process.env.AUDIT_LOG_SECRET||process.env.SESSION_SECRET||'');const signature=secret.length>=32?crypto.createHmac('sha256',secret).update(JSON.stringify(core)).digest('base64url'):null;await appendFile(path.join(dir,'security-audit.jsonl'),JSON.stringify({...core,signature})+'\n',{encoding:'utf8',mode:0o600})}catch{}}

export function installSecurityGateway(server,{sessionSecret}){
 if(!sessionSecret||sessionSecret.length<32)throw new Error('SESSION_SECRET must be at least 32 characters')
 const original=server.listeners('request')[0]
 if(!original)throw new Error('Base request handler missing')
 server.removeAllListeners('request')
 server.on('request',async(req,res)=>{
  applyHeaders(req,res)
  const u=new URL(req.url,'http://localhost'),p=u.pathname
  if(p==='/api/admin/login'&&req.method==='POST'&&limited(rateKey(req,'login'),12,10*60*1000)){await audit(req,'LOGIN_RATE_LIMIT');return json(res,429,{error:'too_many_attempts'})}
  if(p==='/api/admin/security/session'&&req.method==='POST'){
   const bearer=String(req.headers.authorization||'').replace(/^Bearer\s+/i,'');const payload=verifySignedSession(bearer,sessionSecret)
   if(!payload){await audit(req,'SESSION_PROMOTION_DENIED');return json(res,401,{error:'unauthorized'})}
   await audit(req,'SESSION_COOKIE_CREATED',{sub:String(payload.sub||'')})
   return json(res,200,{ok:true,user:payload.sub,expiresAt:payload.exp},{'set-cookie':cookieLine(req,bearer)})
  }
  if(p==='/api/admin/security/logout'&&req.method==='POST'){
   const token=sessionToken(req);if(token)csrfNonces.delete(token);await audit(req,'LOGOUT');return json(res,200,{ok:true},{'set-cookie':clearCookie(req)})
  }
  const cookieToken=sessionToken(req),cookiePayload=verifySignedSession(cookieToken,sessionSecret)
  if(cookiePayload&&!req.headers.authorization)req.headers.authorization=`Bearer ${cookieToken}`
  if(p==='/api/admin/security/csrf'&&req.method==='GET'){
   if(!cookiePayload)return json(res,401,{error:'unauthorized'})
   return json(res,200,{csrfToken:csrfFor(cookieToken,sessionSecret),expiresIn:1800})
  }
  if(p==='/api/admin/security/status'&&req.method==='GET')return json(res,200,{authenticated:Boolean(cookiePayload),user:cookiePayload?.sub||null,secureTransport:isHttps(req),headers:'hardened',csrf:'enabled_for_cookie_sessions'})
  if(cookiePayload&&p.startsWith('/api/admin/')&&MUTATING.has(req.method||'GET')&&!['/api/admin/security/session','/api/admin/security/logout'].includes(p)){
   if(!verifyCsrf(cookieToken,req.headers['x-csrf-token'],sessionSecret)){await audit(req,'CSRF_BLOCKED',{sub:String(cookiePayload.sub||'')});return json(res,403,{error:'csrf_required'})}
  }
  if(p.startsWith('/api/admin/')&&cookiePayload)res.setHeader('Cache-Control','no-store, private')
  return original.call(server,req,res)
 })
 return server
}
