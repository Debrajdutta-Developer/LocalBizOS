import crypto from 'node:crypto'
import { parseCookies, validateServerSession } from './server-security.js'

const clean=(v,n=200)=>String(v??'').trim().slice(0,n)
const now=()=>Date.now()
const iso=()=>new Date().toISOString()
const id=()=>crypto.randomUUID()
const token=()=>crypto.randomBytes(32).toString('base64url')
const hash=v=>crypto.createHash('sha256').update(String(v)).digest('base64url')
const json=(res,status,data)=>{if(res.writableEnded)return;res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store, private'});res.end(JSON.stringify(data))}
const sessionToken=req=>{const c=parseCookies(req.headers.cookie);return c['__Host-localbiz_session']||c.localbiz_session||''}
async function body(req,max=65536){let n=0,a=[];for await(const c of req){n+=c.length;if(n>max)throw Object.assign(new Error('body_too_large'),{status:413});a.push(c)}try{return JSON.parse(Buffer.concat(a).toString()||'{}')}catch{throw Object.assign(new Error('invalid_json'),{status:400})}}

export const TENANT_ROLES=new Set(['BUSINESS_OWNER','ADMIN','ACCOUNTANT','SALES_MANAGER','CASHIER','AUDITOR','STOCK_MANAGER'])
export const TENANT_PERMISSIONS={
 BUSINESS_OWNER:['*'],
 ADMIN:['dashboard:read','billing:read','billing:write','inventory:read','inventory:write','customers:read','customers:write','suppliers:read','suppliers:write','payments:read','payments:write','reports:read','employees:read'],
 ACCOUNTANT:['dashboard:read','billing:read','customers:read','suppliers:read','payments:read','payments:write','reports:read','reports:export'],
 SALES_MANAGER:['dashboard:read','billing:read','billing:write','customers:read','customers:write','payments:read','reports:read'],
 CASHIER:['dashboard:read','billing:read','billing:write','customers:read','payments:read','payments:write'],
 AUDITOR:['dashboard:read','billing:read','inventory:read','customers:read','suppliers:read','payments:read','reports:read'],
 STOCK_MANAGER:['dashboard:read','inventory:read','inventory:write','suppliers:read'],
}
export function tenantHas(role,permission){const p=TENANT_PERMISSIONS[role]||[];return p.includes('*')||p.includes(permission)}

export function initTenancy(db){db.exec(`
 CREATE TABLE IF NOT EXISTS businesses(id TEXT PRIMARY KEY,slug TEXT UNIQUE NOT NULL,name TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'PENDING',created_by TEXT NOT NULL,created_at TEXT NOT NULL,approved_at TEXT,approved_by TEXT);
 CREATE TABLE IF NOT EXISTS business_memberships(id TEXT PRIMARY KEY,business_id TEXT NOT NULL,username TEXT NOT NULL,email TEXT NOT NULL DEFAULT '',role TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'PENDING',created_at TEXT NOT NULL,approved_at TEXT,approved_by TEXT,UNIQUE(business_id,username));
 CREATE INDEX IF NOT EXISTS idx_business_memberships_user ON business_memberships(username,status);
 CREATE TABLE IF NOT EXISTS business_invites(id TEXT PRIMARY KEY,business_id TEXT NOT NULL,email TEXT NOT NULL,role TEXT NOT NULL,token_hash TEXT UNIQUE NOT NULL,status TEXT NOT NULL DEFAULT 'OPEN',expires_at INTEGER NOT NULL,created_by TEXT NOT NULL,created_at TEXT NOT NULL,accepted_by TEXT,accepted_at TEXT);
 CREATE INDEX IF NOT EXISTS idx_business_invites_business ON business_invites(business_id,status);
 `)}
function slugify(v){return clean(v,80).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,50)||`business-${crypto.randomBytes(4).toString('hex')}`}
function uniqueSlug(db,name){const base=slugify(name);let s=base,n=1;while(db.prepare('SELECT 1 FROM businesses WHERE slug=?').get(s))s=`${base}-${++n}`;return s}
function platformAdmin(username){return username===(clean(process.env.ADMIN_USERNAME,64)||'admin')}
export function membershipFor(db,username,businessId){return db.prepare("SELECT m.id,m.business_id businessId,m.username,m.email,m.role,m.status,b.slug,b.name businessName,b.status businessStatus FROM business_memberships m JOIN businesses b ON b.id=m.business_id WHERE m.username=? AND m.business_id=? AND m.status='ACTIVE' AND b.status='ACTIVE'").get(username,businessId)||null}
export function activeMemberships(db,username){return db.prepare("SELECT m.business_id businessId,m.role,b.slug,b.name businessName FROM business_memberships m JOIN businesses b ON b.id=m.business_id WHERE m.username=? AND m.status='ACTIVE' AND b.status='ACTIVE' ORDER BY b.name").all(username)}

export function installTenancyGateway(server,{db,sessionSecret}){
 if(!db)throw new Error('Tenancy gateway requires database');initTenancy(db)
 const original=server.listeners('request')[0];if(!original)throw new Error('Tenancy gateway requires request handler');server.removeAllListeners('request')
 server.on('request',async(req,res)=>{try{
  const u=new URL(req.url,'http://localhost'),p=u.pathname
  if(!p.startsWith('/api/platform/')&&!p.startsWith('/api/tenant/'))return original.call(server,req,res)
  const payload=validateServerSession(db,sessionToken(req),sessionSecret),username=clean(payload?.sub,64)
  if(!username)return json(res,401,{error:'authentication_required'})

  if(p==='/api/platform/me'&&req.method==='GET')return json(res,200,{username,platformAdmin:platformAdmin(username),businesses:activeMemberships(db,username)})
  if(p==='/api/platform/businesses'&&req.method==='POST'){
   const x=await body(req),name=clean(x.name,140);if(!name)return json(res,400,{error:'business_name_required'})
   const bid=id(),slug=uniqueSlug(db,name);db.prepare('INSERT INTO businesses(id,slug,name,status,created_by,created_at) VALUES(?,?,?,?,?,?)').run(bid,slug,name,'PENDING',username,iso())
   return json(res,201,{id:bid,slug,name,status:'PENDING'})
  }
  if(p==='/api/platform/businesses/pending'&&req.method==='GET'){
   if(!platformAdmin(username))return json(res,403,{error:'platform_admin_required'})
   return json(res,200,{businesses:db.prepare("SELECT id,slug,name,status,created_by createdBy,created_at createdAt FROM businesses WHERE status='PENDING' ORDER BY created_at").all()})
  }
  const approve=p.match(/^\/api\/platform\/businesses\/([^/]+)\/approve$/)
  if(approve&&req.method==='POST'){
   if(!platformAdmin(username))return json(res,403,{error:'platform_admin_required'});const bid=decodeURIComponent(approve[1]),b=db.prepare('SELECT * FROM businesses WHERE id=?').get(bid);if(!b)return json(res,404,{error:'business_not_found'})
   db.exec('BEGIN IMMEDIATE');try{db.prepare("UPDATE businesses SET status='ACTIVE',approved_at=?,approved_by=? WHERE id=?").run(iso(),username,bid);db.prepare("INSERT INTO business_memberships(id,business_id,username,email,role,status,created_at,approved_at,approved_by) VALUES(?,?,?,?,?,'ACTIVE',?,?,?) ON CONFLICT(business_id,username) DO UPDATE SET role='BUSINESS_OWNER',status='ACTIVE',approved_at=excluded.approved_at,approved_by=excluded.approved_by").run(id(),bid,b.created_by,'','BUSINESS_OWNER',iso(),iso(),username);db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}
   return json(res,200,{ok:true,businessId:bid,owner:b.created_by})
  }

  const inviteInfo=p.match(/^\/api\/tenant\/invites\/([^/]+)$/)
  if(inviteInfo&&req.method==='GET'){
   const row=db.prepare("SELECT i.id,i.email,i.role,i.expires_at expiresAt,b.name businessName,b.slug FROM business_invites i JOIN businesses b ON b.id=i.business_id WHERE i.token_hash=? AND i.status='OPEN'").get(hash(decodeURIComponent(inviteInfo[1])));if(!row||row.expiresAt<now())return json(res,404,{error:'invite_invalid_or_expired'});return json(res,200,row)
  }
  const accept=p.match(/^\/api\/tenant\/invites\/([^/]+)\/accept$/)
  if(accept&&req.method==='POST'){
   const raw=decodeURIComponent(accept[1]),row=db.prepare("SELECT * FROM business_invites WHERE token_hash=? AND status='OPEN'").get(hash(raw));if(!row||row.expires_at<now())return json(res,404,{error:'invite_invalid_or_expired'})
   const x=await body(req),email=clean(x.email,320).toLowerCase();if(!email||email!==String(row.email).toLowerCase())return json(res,403,{error:'invited_email_required'})
   db.prepare("INSERT INTO business_memberships(id,business_id,username,email,role,status,created_at) VALUES(?,?,?,?,?,'PENDING',?) ON CONFLICT(business_id,username) DO UPDATE SET email=excluded.email,role=excluded.role,status='PENDING'").run(id(),row.business_id,username,email,row.role,iso());db.prepare("UPDATE business_invites SET status='ACCEPTED',accepted_by=?,accepted_at=? WHERE id=?").run(username,iso(),row.id)
   return json(res,200,{ok:true,status:'PENDING_OWNER_APPROVAL'})
  }

  const bid=clean(req.headers['x-localbiz-business-id'],80);if(!bid)return json(res,400,{error:'business_context_required'})
  const member=membershipFor(db,username,bid);if(!member)return json(res,403,{error:'business_access_denied'})
  req.headers['x-localbiz-business-id']=bid;req.headers['x-localbiz-tenant-role']=member.role
  if(p==='/api/tenant/me'&&req.method==='GET')return json(res,200,{username,businessId:bid,businessName:member.businessName,slug:member.slug,role:member.role,permissions:TENANT_PERMISSIONS[member.role]||[]})
  if(p==='/api/tenant/employees'&&req.method==='GET'){
   if(member.role!=='BUSINESS_OWNER')return json(res,403,{error:'owner_required'});return json(res,200,{employees:db.prepare("SELECT id,username,email,role,status,created_at createdAt,approved_at approvedAt FROM business_memberships WHERE business_id=? AND role<>'BUSINESS_OWNER' ORDER BY created_at DESC").all(bid)})
  }
  if(p==='/api/tenant/invites'&&req.method==='POST'){
   if(member.role!=='BUSINESS_OWNER')return json(res,403,{error:'owner_required'});const x=await body(req),email=clean(x.email,320).toLowerCase(),role=clean(x.role,30).toUpperCase();if(!email||!TENANT_ROLES.has(role)||role==='BUSINESS_OWNER')return json(res,400,{error:'valid_email_and_role_required'});const raw=token();db.prepare("INSERT INTO business_invites(id,business_id,email,role,token_hash,status,expires_at,created_by,created_at) VALUES(?,?,?,?,?,'OPEN',?,?,?)").run(id(),bid,email,role,hash(raw),now()+7*24*60*60*1000,username,iso());return json(res,201,{inviteToken:raw,invitePath:`/join/${encodeURIComponent(raw)}`,email,role,expiresIn:604800})
  }
  const memberAction=p.match(/^\/api\/tenant\/employees\/([^/]+)\/(approve|reject)$/)
  if(memberAction&&req.method==='POST'){
   if(member.role!=='BUSINESS_OWNER')return json(res,403,{error:'owner_required'});const mid=decodeURIComponent(memberAction[1]),next=memberAction[2]==='approve'?'ACTIVE':'REJECTED';const r=db.prepare("UPDATE business_memberships SET status=?,approved_at=?,approved_by=? WHERE id=? AND business_id=? AND role<>'BUSINESS_OWNER'").run(next,next==='ACTIVE'?iso():null,username,mid,bid);if(!r.changes)return json(res,404,{error:'employee_not_found'});return json(res,200,{ok:true,status:next})
  }
  return json(res,404,{error:'tenant_route_not_found'})
 }catch(e){console.error('Tenancy error',e);return json(res,e.status||500,{error:e.status?e.message:'tenancy_error'})}})
 return server
}
