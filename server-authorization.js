import crypto from 'node:crypto'
import { parseCookies, verifySignedSession } from './server-security.js'

const clean=(v,n=160)=>String(v??'').trim().slice(0,n)
const json=(res,status,data)=>{if(res.writableEnded)return;res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store'});res.end(JSON.stringify(data))}
const tokenOf=req=>{const c=parseCookies(req.headers.cookie);return c['__Host-localbiz_session']||c.localbiz_session||''}
const rolePermissions={OWNER:new Set(['*']),ADMIN:new Set(['business:read','business:write','sensitive:masked','reports:export']),ACCOUNTANT:new Set(['business:read','business:write','sensitive:masked','reports:export']),CASHIER:new Set(['business:read','billing:write']),AUDITOR:new Set(['business:read','reports:export','sensitive:masked'])}
const HIGH_RISK=[/^\/api\/admin\/security\//,/^\/api\/admin\/sensitive\//,/^\/api\/admin\/reports\/(?:invoices\.csv|tally\.xml)$/]
function init(db){db.exec(`CREATE TABLE IF NOT EXISTS security_roles(username TEXT PRIMARY KEY,role TEXT NOT NULL,updated_at TEXT NOT NULL); CREATE TABLE IF NOT EXISTS sensitive_access_log(id TEXT PRIMARY KEY,username TEXT NOT NULL,action TEXT NOT NULL,resource TEXT NOT NULL,created_at TEXT NOT NULL);`)}
function roleFor(db,user){const row=db.prepare('SELECT role FROM security_roles WHERE username=?').get(user);if(row?.role)return row.role;const owner=clean(process.env.ADMIN_USERNAME,64)||'admin';return user===owner?'OWNER':'AUDITOR'}
function has(role,permission){const set=rolePermissions[role]||new Set();return set.has('*')||set.has(permission)}
function recentStrongAuth(payload){return Array.isArray(payload?.amr)&&payload.amr.includes('passkey')&&Number(payload.auth_time||0)>Date.now()-5*60*1000}
export function installAuthorizationGateway(server,{db,sessionSecret}){
 if(!db)throw new Error('Authorization gateway requires database');init(db)
 const original=server.listeners('request')[0];if(!original)throw new Error('Request handler missing');server.removeAllListeners('request')
 server.on('request',async(req,res)=>{try{const p=new URL(req.url,'http://localhost').pathname;if(!p.startsWith('/api/admin/'))return original.call(server,req,res);const payload=verifySignedSession(tokenOf(req),sessionSecret);if(!payload)return original.call(server,req,res);const user=clean(payload.sub,64),role=roleFor(db,user)
   if(p==='/api/admin/security/me'&&req.method==='GET')return json(res,200,{user,role,strongAuth:recentStrongAuth(payload),permissions:[...(rolePermissions[role]||[])]})
   if(p==='/api/admin/security/roles'&&req.method==='GET'){if(role!=='OWNER')return json(res,403,{error:'owner_required'});return json(res,200,db.prepare('SELECT username,role,updated_at updatedAt FROM security_roles ORDER BY username').all())}
   if(p==='/api/admin/security/roles'&&req.method==='POST'){if(role!=='OWNER'||!recentStrongAuth(payload))return json(res,403,{error:'recent_passkey_required'});let raw='';for await(const ch of req){raw+=ch;if(raw.length>65536)return json(res,413,{error:'body_too_large'})}const x=JSON.parse(raw||'{}'),target=clean(x.username,64),next=clean(x.role,20).toUpperCase();if(!target||!rolePermissions[next])return json(res,400,{error:'invalid_role'});db.prepare('INSERT INTO security_roles(username,role,updated_at) VALUES(?,?,?) ON CONFLICT(username) DO UPDATE SET role=excluded.role,updated_at=excluded.updated_at').run(target,next,new Date().toISOString());return json(res,200,{ok:true,username:target,role:next})}
   if(HIGH_RISK.some(r=>r.test(p))&&req.method!=='GET'&&!recentStrongAuth(payload))return json(res,403,{error:'step_up_required',method:'passkey',maxAgeSeconds:300})
   if(p.includes('/reports/')&&!has(role,'reports:export'))return json(res,403,{error:'forbidden'})
   return original.call(server,req,res)
 }catch(e){console.error('Authorization error',e);return json(res,400,{error:'authorization_request_failed'})}})
 return server
}
