import crypto from 'node:crypto'
import { OAuth2Client } from 'google-auth-library'
import { createServerSession, parseCookies, serverSessionCookie, validateServerSession } from './server-security.js'
import { recentStrongAuth, roleFor } from './server-authorization.js'

const STATE_TTL_MS=10*60*1000
const clean=(v,n=500)=>String(v??'').trim().slice(0,n)
const now=()=>Date.now()

function json(res,status,data,headers={}){if(res.writableEnded)return;res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store, private',...headers});res.end(JSON.stringify(data))}
function redirect(res,location,headers={}){if(res.writableEnded)return;res.writeHead(302,{location,'cache-control':'no-store, private',...headers});res.end()}
function isHttps(req){const trusted=process.env.TRUST_PROXY==='1';const proto=trusted?String(req.headers['x-forwarded-proto']||'').split(',')[0].trim():'';return Boolean(req.socket.encrypted)||proto==='https'}
function stateCookieName(req){return isHttps(req)?'__Host-localbiz_google_state':'localbiz_google_state'}
function stateCookie(req,value){return `${stateCookieName(req)}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(STATE_TTL_MS/1000)}${isHttps(req)?'; Secure':''}`}
function clearStateCookie(req){return `${stateCookieName(req)}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${isHttps(req)?'; Secure':''}`}
function sessionToken(req){const c=parseCookies(req.headers.cookie);return c['__Host-localbiz_session']||c.localbiz_session||''}
function stateCookieValue(req){const c=parseCookies(req.headers.cookie);return c['__Host-localbiz_google_state']||c.localbiz_google_state||''}
function same(a,b){const aa=Buffer.from(String(a||'')),bb=Buffer.from(String(b||''));return aa.length===bb.length&&crypto.timingSafeEqual(aa,bb)}
function config(){const clientId=clean(process.env.GOOGLE_OAUTH_CLIENT_ID,1000),clientSecret=clean(process.env.GOOGLE_OAUTH_CLIENT_SECRET,2000),redirectUri=clean(process.env.GOOGLE_OAUTH_REDIRECT_URI,2000);return{clientId,clientSecret,redirectUri,configured:Boolean(clientId&&clientSecret&&redirectUri)}}
function oauth(cfg){return new OAuth2Client(cfg.clientId,cfg.clientSecret,cfg.redirectUri)}
function init(db){db.exec(`
 CREATE TABLE IF NOT EXISTS auth_identities(
   provider TEXT NOT NULL,
   provider_sub TEXT NOT NULL,
   username TEXT NOT NULL,
   email TEXT NOT NULL DEFAULT '',
   email_verified INTEGER NOT NULL DEFAULT 0,
   linked_at TEXT NOT NULL,
   PRIMARY KEY(provider,provider_sub),
   UNIQUE(provider,username)
 );
 CREATE TABLE IF NOT EXISTS oauth_states(
   state TEXT PRIMARY KEY,
   nonce TEXT NOT NULL,
   mode TEXT NOT NULL,
   username TEXT NOT NULL DEFAULT '',
   expires_at INTEGER NOT NULL,
   created_at INTEGER NOT NULL
 );
 CREATE INDEX IF NOT EXISTS idx_oauth_states_expiry ON oauth_states(expires_at);
 `);db.prepare('DELETE FROM oauth_states WHERE expires_at<?').run(now())}
function saveState(db,{state,nonce,mode,username}){db.prepare('INSERT INTO oauth_states(state,nonce,mode,username,expires_at,created_at) VALUES(?,?,?,?,?,?)').run(state,nonce,mode,username||'',now()+STATE_TTL_MS,now())}
function takeState(db,state){const row=db.prepare('SELECT state,nonce,mode,username,expires_at expiresAt FROM oauth_states WHERE state=?').get(state);db.prepare('DELETE FROM oauth_states WHERE state=?').run(state);if(!row||Number(row.expiresAt)<now())return null;return row}
function replaceIdentity(db,{sub,username,email}){db.exec('BEGIN IMMEDIATE');try{db.prepare("DELETE FROM auth_identities WHERE provider='google' AND username=?").run(username);db.prepare("INSERT INTO auth_identities(provider,provider_sub,username,email,email_verified,linked_at) VALUES('google',?,?,?,?,?)").run(sub,username,email,1,new Date().toISOString());db.exec('COMMIT')}catch(error){try{db.exec('ROLLBACK')}catch{}throw error}}
function registrationUsername(sub){return `google_${crypto.createHash('sha256').update(String(sub)).digest('hex').slice(0,24)}`}
function safeError(code,mode='login'){return `${mode==='register'?'/register':'/admin'}?authError=${encodeURIComponent(code)}`}

export function installGoogleAuthGateway(server,{db,sessionSecret}){
 if(!db)throw new Error('Google auth gateway requires database')
 if(!sessionSecret||sessionSecret.length<32)throw new Error('Google auth gateway requires SESSION_SECRET')
 init(db)
 const original=server.listeners('request')[0]
 if(!original)throw new Error('Google auth gateway requires request handler')
 server.removeAllListeners('request')
 server.on('request',async(req,res)=>{try{
  const u=new URL(req.url,'http://localhost'),p=u.pathname
  if(!p.startsWith('/api/auth/google/'))return original.call(server,req,res)
  const cfg=config()

  if(p==='/api/auth/google/status'&&req.method==='GET'){
   const payload=validateServerSession(db,sessionToken(req),sessionSecret,{touch:false})
   const username=clean(payload?.sub,64)
   const linked=username?db.prepare("SELECT email,email_verified emailVerified,linked_at linkedAt FROM auth_identities WHERE provider='google' AND username=?").get(username):null
   return json(res,200,{configured:cfg.configured,linked:Boolean(linked),email:linked?.email||null,emailVerified:Boolean(linked?.emailVerified),linkedAt:linked?.linkedAt||null})
  }

  if(p==='/api/auth/google/start'&&req.method==='GET'){
   if(!cfg.configured)return json(res,503,{error:'google_auth_not_configured'})
   const requested=u.searchParams.get('mode'),mode=requested==='link'?'link':requested==='register'?'register':'login'
   let username=''
   if(mode==='link'){
    const payload=validateServerSession(db,sessionToken(req),sessionSecret)
    username=clean(payload?.sub,64)
    if(!username)return json(res,401,{error:'authentication_required'})
    if(roleFor(db,username)!=='OWNER')return json(res,403,{error:'owner_required'})
    if(!recentStrongAuth(payload))return json(res,403,{error:'recent_passkey_required'})
   }
   const state=crypto.randomBytes(32).toString('base64url'),nonce=crypto.randomBytes(32).toString('base64url')
   saveState(db,{state,nonce,mode,username})
   const url=oauth(cfg).generateAuthUrl({access_type:'online',scope:['openid','email','profile'],state,nonce,prompt:'select_account',include_granted_scopes:false})
   const headers={'set-cookie':stateCookie(req,state)}
   if(u.searchParams.get('format')==='json')return json(res,200,{url,mode},headers)
   return redirect(res,url,headers)
  }

  if(p==='/api/auth/google/callback'&&req.method==='GET'){
   const state=clean(u.searchParams.get('state'),500),peek=state?db.prepare('SELECT mode FROM oauth_states WHERE state=?').get(state):null,mode=peek?.mode||'login'
   if(!cfg.configured)return redirect(res,safeError('google_not_configured',mode),{'set-cookie':clearStateCookie(req)})
   const code=clean(u.searchParams.get('code'),5000),error=clean(u.searchParams.get('error'),200)
   if(error)return redirect(res,safeError('google_consent_cancelled',mode),{'set-cookie':clearStateCookie(req)})
   if(!state||!code||!same(state,stateCookieValue(req)))return redirect(res,safeError('google_state_invalid',mode),{'set-cookie':clearStateCookie(req)})
   const flow=takeState(db,state)
   if(!flow)return redirect(res,safeError('google_state_expired',mode),{'set-cookie':clearStateCookie(req)})
   const client=oauth(cfg),{tokens}=await client.getToken(code)
   if(!tokens.id_token)return redirect(res,safeError('google_id_token_missing',flow.mode),{'set-cookie':clearStateCookie(req)})
   const ticket=await client.verifyIdToken({idToken:tokens.id_token,audience:cfg.clientId}),claims=ticket.getPayload()
   if(!claims?.sub||claims.nonce!==flow.nonce||claims.email_verified!==true)return redirect(res,safeError('google_identity_invalid',flow.mode),{'set-cookie':clearStateCookie(req)})
   const sub=clean(claims.sub,500),email=clean(claims.email,500).toLowerCase()

   if(flow.mode==='link'){
    const username=clean(flow.username,64)
    if(!username)return redirect(res,safeError('google_link_invalid'),{'set-cookie':clearStateCookie(req)})
    const existing=db.prepare("SELECT username FROM auth_identities WHERE provider='google' AND provider_sub=?").get(sub)
    if(existing&&existing.username!==username)return redirect(res,safeError('google_account_already_linked'),{'set-cookie':clearStateCookie(req)})
    replaceIdentity(db,{sub,username,email})
    return redirect(res,'/dashboard?google=linked',{'set-cookie':clearStateCookie(req)})
   }

   if(flow.mode==='register'){
    let identity=db.prepare("SELECT username FROM auth_identities WHERE provider='google' AND provider_sub=? AND email_verified=1").get(sub)
    if(!identity?.username){const username=registrationUsername(sub);replaceIdentity(db,{sub,username,email});identity={username}}
    const created=createServerSession(db,{username:identity.username,sessionSecret,req,amr:['google','oidc'],authTime:now()})
    return redirect(res,'/register',{'set-cookie':[clearStateCookie(req),serverSessionCookie(req,created.token)]})
   }

   const identity=db.prepare("SELECT username FROM auth_identities WHERE provider='google' AND provider_sub=? AND email_verified=1").get(sub)
   if(!identity?.username)return redirect(res,safeError('google_account_not_linked'),{'set-cookie':clearStateCookie(req)})
   const created=createServerSession(db,{username:identity.username,sessionSecret,req,amr:['google','oidc'],authTime:now()})
   return redirect(res,'/dashboard',{'set-cookie':[clearStateCookie(req),serverSessionCookie(req,created.token)]})
  }

  return json(res,404,{error:'not_found'})
 }catch(error){console.error('Google auth error',error);return redirect(res,safeError('google_auth_failed'),{'set-cookie':clearStateCookie(req)})}})
 return server
}