const json=(res,status,data)=>{if(res.writableEnded)return;res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store, private'});res.end(JSON.stringify(data))}

export function installOnboardingGuard(server){
 const original=server.listeners('request')[0];if(!original)throw new Error('Onboarding guard requires request handler');server.removeAllListeners('request')
 server.on('request',(req,res)=>{
  const p=new URL(req.url,'http://localhost').pathname
  if(req.method==='POST'&&p==='/api/platform/businesses'&&process.env.NODE_ENV!=='test')return json(res,410,{error:'unverified_registration_disabled_use_verified_registration_flow'})
  if(req.method==='POST'&&/^\/api\/platform\/businesses\/[^/]+\/approve$/.test(p))return json(res,410,{error:'legacy_approval_disabled_use_review_activation_flow'})
  return original.call(server,req,res)
 })
 return server
}
