import crypto from 'node:crypto'
import { parseCookies, validateServerSession } from './server-security.js'

const clean=(v,n=160)=>String(v??'').trim().slice(0,n)
const json=(res,status,data)=>{if(res.writableEnded)return;res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store, private'});res.end(JSON.stringify(data))}
const tokenOf=req=>{const c=parseCookies(req.headers.cookie);return c['__Host-localbiz_session']||c.localbiz_session||''}
export const rolePermissions={
 OWNER:new Set(['*']),
 ADMIN:new Set(['business:read','business:write','sensitive:masked','sensitive:write','sensitive:reveal','reports:export']),
 ACCOUNTANT:new Set(['business:read','business:write','sensitive:masked','reports:export']),
 CASHIER:new Set(['business:read','billing:write']),
 AUDITOR:new Set(['business:read','reports:export','sensitive:masked']),
}
const REPORT_EXPORT=/^\/api\/admin\/reports\/(?:invoices\.csv|tally\.xml)$/
const SENSITIVE_ROOT='/api/admin/sensitive'
function init(db){db.exec(`CREATE TABLE IF NOT EXISTS security_roles(username TEXT PRIMARY KEY,role TEXT NOT NULL,updated_at TEXT NOT NULL); CREATE TABLE IF NOT EXISTS sensitive_access_log(id TEXT PRIMARY KEY,username TEXT NOT NULL,action TEXT NOT NULL,resource TEXT NOT NULL,created_at TEXT NOT NULL);`)}
export function roleFor(db,user){const row=db.prepare('SELECT role FROM security_roles WHERE username=?').get(user);if(row?.role)return row.role;const owner=clean(process.env.ADMIN_USERNAME,64)||'admin';return user===owner?'OWNER':'AUDITOR'}
export function hasPermission(role,permission){const set=rolePermissions[role]||new Set();return set.has('*')||set.has(permission)}
export function recentStrongAuth(payload){return Array.isArray(payload?.amr)&&payload.amr.includes('passkey')&&Number(payload.auth_time||0)>Date.now()-5*60*1000}
function needsStrongAuth(path,method){
 if(path==='/api/admin/security/roles'&&method==='POST')return true
 if(/^\/api\/admin\/security\/sessions\/[^/]+$/.test(path)&&method==='DELETE')return true
 if(path==='/api/admin/security/rotate'&&method==='POST')return true
 if(REPORT_EXPORT.test(path))return true
 if(path===SENSITIVE_ROOT&&method==='POST')return true
 if(/^\/api\/admin\/sensitive\/[^/]+\/reveal$/.test(path))return true
 if(path==='/api/admin/sensitive/backup')return true
 if(/^\/api\/admin\/sensitive\/[^/]+$/.test(path)&&method==='DELETE')return true
 return false
}
function sensitivePermission(path,method){
 if(path===SENSITIVE_ROOT&&method==='GET')return 'sensitive:masked'
 if(path===SENSITIVE_ROOT&&method==='POST')return 'sensitive:write'
 if(/^\/api\/admin\/sensitive\/[^/]+\/reveal$/.test(path)&&method==='GET')return 'sensitive:reveal'
 if(/^\/api\/admin\/sensitive\/[^/]+$/.test(path)&&method==='DELETE')return 'sensitive:write'
 if(path==='/api/admin/sensitive/backup'&&method==='GET')return 'sensitive:reveal'
 return null
}
export function installAuthorizationGateway(server,{db,sessionSecret}){
 if(!db)throw new Error('Authorization gateway requires database');init(db)
 const original=server.listeners('request')[0];if(!original)throw new Error('Request handler missing');server.removeAllListeners('request')
 server.on('request',async(req,res)=>{try{
   const p=new URL(req.url,'http://localhost').pathname
   if(!p.startsWith('/api/admin/'))return original.call(server,req,res)
   const payload=validateServerSession(db,tokenOf(req),sessionSecret)
   if(!payload)return original.call(server,req,res)
   const user=clean(payload.sub,64),role=roleFor(db,user),method=req.method||'GET'
   req.headers['x-localbiz-auth-user']=user
   req.headers['x-localbiz-auth-role']=role
   req.headers['x-localbiz-strong-auth']=recentStrongAuth(payload)?'1':'0'

   if(p==='/api/admin/security/me'&&method==='GET')return json(res,200,{user,role,strongAuth:recentStrongAuth(payload),permissions:[...(rolePermissions[role]||[])]})
   if(p==='/api/admin/security/roles'&&method==='GET'){if(role!=='OWNER')return json(res,403,{error:'owner_required'});return json(res,200,db.prepare('SELECT username,role,updated_at updatedAt FROM security_roles ORDER BY username').all())}
   if(p==='/api/admin/security/roles'&&method==='POST'){
     if(role!=='OWNER'||!recentStrongAuth(payload))return json(res,403,{error:'recent_passkey_required'})
     let raw='';for await(const ch of req){raw+=ch;if(raw.length>65536)return json(res,413,{error:'body_too_large'})}
     let x;try{x=JSON.parse(raw||'{}')}catch{return json(res,400,{error:'invalid_json'})}
     const target=clean(x.username,64),next=clean(x.role,20).toUpperCase()
     if(!target||!rolePermissions[next])return json(res,400,{error:'invalid_role'})
     const owner=clean(process.env.ADMIN_USERNAME,64)||'admin'
     if(target===owner&&next!=='OWNER')return json(res,400,{error:'primary_owner_cannot_be_demoted'})
     db.prepare('INSERT INTO security_roles(username,role,updated_at) VALUES(?,?,?) ON CONFLICT(username) DO UPDATE SET role=excluded.role,updated_at=excluded.updated_at').run(target,next,new Date().toISOString())
     db.prepare('INSERT INTO sensitive_access_log(id,username,action,resource,created_at) VALUES(?,?,?,?,?)').run(crypto.randomUUID(),user,'ROLE_CHANGE',`${target}:${next}`,new Date().toISOString())
     return json(res,200,{ok:true,username:target,role:next})
   }

   const permission=sensitivePermission(p,method)
   if(permission&&!hasPermission(role,permission))return json(res,403,{error:'forbidden'})
   if(p==='/api/admin/sensitive/backup'&&role!=='OWNER')return json(res,403,{error:'owner_required'})
   if(REPORT_EXPORT.test(p)&&!hasPermission(role,'reports:export'))return json(res,403,{error:'forbidden'})
   if(needsStrongAuth(p,method)&&!recentStrongAuth(payload))return json(res,403,{error:'step_up_required',method:'passkey',maxAgeSeconds:300})

   return original.call(server,req,res)
 }catch(e){console.error('Authorization error',e);return json(res,400,{error:'authorization_request_failed'})}})
 return server
}
