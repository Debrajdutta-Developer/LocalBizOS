import { parseCookies,validateServerSession } from './server-security.js'
import { sendOwnerActivationEmail } from './server-owner-email.js'

const clean=(v,n=500)=>String(v??'').trim().slice(0,n)
const json=(res,status,data)=>{if(res.writableEnded)return;res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store, private'});res.end(JSON.stringify(data))}
const sessionToken=req=>{const c=parseCookies(req.headers.cookie);return c['__Host-localbiz_session']||c.localbiz_session||''}
const platformAdmin=u=>u===(clean(process.env.ADMIN_USERNAME,64)||'admin')
const allowAdminRegistrationForTests=()=>process.env.LOCALBIZ_ALLOW_ADMIN_TEST_REGISTRATION==='1'
function appBase(req){const fixed=clean(process.env.PUBLIC_APP_URL,500).replace(/\/$/,'');if(fixed)return fixed;const proto=process.env.TRUST_PROXY==='1'?clean(String(req.headers['x-forwarded-proto']||'').split(',')[0],12):(req.socket.encrypted?'https':'http');return `${proto||'http'}://${clean(req.headers.host,240)}`}
function sameOrigin(req){const origin=clean(req.headers.origin,500);if(!origin)return true;return origin===appBase(req)}

export function installPlatformControlGateway(server,{db,sessionSecret}){
 const original=server.listeners('request')[0];if(!original)throw new Error('Platform control gateway requires request handler');server.removeAllListeners('request')
 server.on('request',async(req,res)=>{try{
  const p=new URL(req.url,'http://localhost').pathname
  const session=validateServerSession(db,sessionToken(req),sessionSecret),username=clean(session?.sub,64)

  if(p==='/api/platform/businesses/managed'&&req.method==='GET'){
   if(!username)return json(res,401,{error:'authentication_required'})
   if(!platformAdmin(username))return json(res,403,{error:'platform_admin_required'})
   const businesses=db.prepare("SELECT b.id businessId,b.name,b.slug,b.status,b.approved_at approvedAt,a.owner_name ownerName,a.email FROM businesses b LEFT JOIN business_applications a ON a.business_id=b.id WHERE b.status IN ('ACTIVE','SUSPENDED') ORDER BY COALESCE(b.approved_at,b.created_at) DESC").all()
   return json(res,200,{businesses})
  }

  if(username&&platformAdmin(username)&&!allowAdminRegistrationForTests()&&req.method==='POST'&&(p==='/api/platform/businesses'||p==='/api/platform/businesses/verified'))return json(res,403,{error:'platform_admin_cannot_create_businesses'})

  const state=p.match(/^\/api\/platform\/businesses\/([^/]+)\/(suspend|resume)$/)
  if(state&&req.method==='POST'){
   if(!username)return json(res,401,{error:'authentication_required'})
   if(!platformAdmin(username))return json(res,403,{error:'platform_admin_required'})
   if(!sameOrigin(req))return json(res,403,{error:'same_origin_required'})
   const bid=decodeURIComponent(state[1]),action=state[2],b=db.prepare('SELECT id,name,status FROM businesses WHERE id=?').get(bid)
   if(!b)return json(res,404,{error:'business_not_found'})
   if(action==='suspend'){
    if(b.status!=='ACTIVE')return json(res,409,{error:'only_active_business_can_be_suspended'})
    db.prepare("UPDATE businesses SET status='SUSPENDED' WHERE id=? AND status='ACTIVE'").run(bid)
    return json(res,200,{ok:true,businessId:bid,status:'SUSPENDED'})
   }
   if(b.status!=='SUSPENDED')return json(res,409,{error:'only_suspended_business_can_be_resumed'})
   db.prepare("UPDATE businesses SET status='ACTIVE' WHERE id=? AND status='SUSPENDED'").run(bid)
   return json(res,200,{ok:true,businessId:bid,status:'ACTIVE'})
  }

  const immutable=p.match(/^\/api\/platform\/businesses\/([^/]+)$/)
  if(immutable&&['PATCH','PUT','DELETE'].includes(req.method||'')){
   if(!username)return json(res,401,{error:'authentication_required'})
   if(!platformAdmin(username))return json(res,403,{error:'platform_admin_required'})
   const b=db.prepare('SELECT status FROM businesses WHERE id=?').get(decodeURIComponent(immutable[1]))
   if(b&&['ACTIVE','SUSPENDED'].includes(b.status))return json(res,403,{error:'approved_business_is_immutable_use_suspend_resume'})
  }

  const review=p.match(/^\/api\/platform\/onboarding\/([^/]+)\/(approve|correction|reject)$/)
  if(review&&req.method==='POST'){
   if(username&&platformAdmin(username)){
    const app=db.prepare('SELECT status FROM business_applications WHERE business_id=?').get(decodeURIComponent(review[1]))
    if(app&&app.status==='ACTIVE')return json(res,403,{error:'approved_business_review_is_locked_use_suspend'})
   }
   if(review[2]!=='approve')return original.call(server,req,res)
   if(!username||!platformAdmin(username))return original.call(server,req,res)
   let statusCode=200,headers={}
   const writeHead=res.writeHead.bind(res),end=res.end.bind(res)
   res.writeHead=(code,h)=>{statusCode=code;if(h&&typeof h==='object')headers={...headers,...h};return res}
   res.end=(chunk)=>{const raw=chunk?Buffer.isBuffer(chunk)?chunk.toString('utf8'):String(chunk):'';void (async()=>{let out=raw;try{const data=JSON.parse(raw||'{}');if(statusCode>=200&&statusCode<300&&data.activationPath){const bid=decodeURIComponent(review[1]);const app=db.prepare('SELECT owner_username,owner_name,email,legal_name FROM business_applications WHERE business_id=?').get(bid);if(app){const activationUrl=`${appBase(req)}${data.activationPath}`;const delivery=await sendOwnerActivationEmail({to:app.email,ownerName:app.owner_name,businessName:app.legal_name,username:app.owner_username,activationUrl});out=JSON.stringify({...data,emailDelivery:delivery.sent?'SENT':'FAILED',emailError:delivery.sent?undefined:delivery.error})}}}catch(e){console.error('Owner activation email hook failed',e)}writeHead(statusCode,headers);end(out)})();return res}
   return original.call(server,req,res)
  }

  return original.call(server,req,res)
 }catch(e){console.error('Platform control error',e);return json(res,500,{error:'platform_control_error'})}})
 return server
}
