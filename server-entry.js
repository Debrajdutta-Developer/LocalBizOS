import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { createLocalBizServer as createV9Server } from './server-v9.js'

function timingEqual(a,b){const aa=Buffer.from(a),bb=Buffer.from(b);return aa.length===bb.length&&crypto.timingSafeEqual(aa,bb)}
function verifySession(token,secret){try{const[body,sig]=String(token||'').split('.');if(!body||!sig)return false;const expected=crypto.createHmac('sha256',secret).update(body).digest('base64url');if(!timingEqual(sig,expected))return false;const payload=JSON.parse(Buffer.from(body,'base64url').toString());return Boolean(payload.exp&&Date.now()<=payload.exp)}catch{return false}}
function json(res,status,data){if(res.writableEnded)return;res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store'});res.end(JSON.stringify(data))}

export function createLocalBizServer(options={}){
 const base=createV9Server(options),{server}=base
 const secret=options.sessionSecret||process.env.SESSION_SECRET
 const original=server.listeners('request')[0]
 server.removeAllListeners('request')
 server.on('request',(req,res)=>{
  const p=new URL(req.url,'http://localhost').pathname
  if(p.startsWith('/api/admin/whatsapp/')){
   const token=String(req.headers.authorization||'').replace(/^Bearer\s+/i,'')
   if(!secret||!verifySession(token,secret))return json(res,401,{error:'unauthorized'})
  }
  return original.call(server,req,res)
 })
 return base
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
 const{server}=createLocalBizServer(),port=Number(process.env.PORT||4242)
 server.listen(port,'0.0.0.0',()=>console.log(`LocalBizOS V9 secure gateway running on http://0.0.0.0:${port}`))
}
