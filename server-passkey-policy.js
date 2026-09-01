import { parseCookies,validateServerSession } from './server-security.js'

const clean=(v,n=160)=>String(v??'').trim().slice(0,n)
const json=(res,status,data)=>{if(res.writableEnded)return;res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store'});res.end(JSON.stringify(data))}
const sessionToken=req=>{const c=parseCookies(req.headers.cookie);return c['__Host-localbiz_session']||c.localbiz_session||''}
const platformAdmin=u=>u===(clean(process.env.ADMIN_USERNAME,64)||'admin')

export function installPasskeyPolicyGateway(server,{db,sessionSecret}){
 const original=server.listeners('request')[0];if(!original)throw new Error('Passkey policy gateway requires request handler');server.removeAllListeners('request')
 server.on('request',(req,res)=>{
  const p=new URL(req.url,'http://localhost').pathname
  if(req.method==='POST'&&(p==='/api/auth/passkey/register/options'||p==='/api/auth/passkey/register/verify')){
   const session=validateServerSession(db,sessionToken(req),sessionSecret),username=clean(session?.sub,64)
   if(!username)return json(res,401,{error:'reauthentication_required'})
   if(!platformAdmin(username)){
    const active=db.prepare("SELECT 1 FROM business_memberships m JOIN businesses b ON b.id=m.business_id WHERE m.username=? AND m.role='BUSINESS_OWNER' AND m.status='ACTIVE' AND b.status='ACTIVE' LIMIT 1").get(username)
    if(!active)return json(res,403,{error:'passkey_enrollment_requires_active_approved_owner'})
   }
  }
  return original.call(server,req,res)
 })
 return server
}
