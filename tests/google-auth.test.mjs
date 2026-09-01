import test from 'node:test'
import assert from 'node:assert/strict'
import { createLocalBizServer } from '../server-entry.js'

const SESSION_SECRET='google-test-session-secret-that-is-definitely-long-enough'
const ADMIN_PASSWORD='google-test-admin-password-very-long'

async function withServer(run){
 const old={id:process.env.GOOGLE_OAUTH_CLIENT_ID,secret:process.env.GOOGLE_OAUTH_CLIENT_SECRET,redirect:process.env.GOOGLE_OAUTH_REDIRECT_URI}
 delete process.env.GOOGLE_OAUTH_CLIENT_ID;delete process.env.GOOGLE_OAUTH_CLIENT_SECRET;delete process.env.GOOGLE_OAUTH_REDIRECT_URI
 const{server,db}=createLocalBizServer({dbPath:':memory:',adminPassword:ADMIN_PASSWORD,adminUsername:'admin',sessionSecret:SESSION_SECRET})
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const{port}=server.address()
 try{await run(`http://127.0.0.1:${port}`,db)}finally{await new Promise(r=>server.close(r));db.close();if(old.id===undefined)delete process.env.GOOGLE_OAUTH_CLIENT_ID;else process.env.GOOGLE_OAUTH_CLIENT_ID=old.id;if(old.secret===undefined)delete process.env.GOOGLE_OAUTH_CLIENT_SECRET;else process.env.GOOGLE_OAUTH_CLIENT_SECRET=old.secret;if(old.redirect===undefined)delete process.env.GOOGLE_OAUTH_REDIRECT_URI;else process.env.GOOGLE_OAUTH_REDIRECT_URI=old.redirect}
}

test('Google OIDC stays disabled until all deployment credentials exist',async()=>withServer(async base=>{
 let r=await fetch(`${base}/api/auth/google/status`)
 assert.equal(r.status,200)
 let body=await r.json()
 assert.equal(body.configured,false)
 assert.equal(body.linked,false)
 r=await fetch(`${base}/api/auth/google/start?mode=login&format=json`)
 assert.equal(r.status,503)
 body=await r.json()
 assert.equal(body.error,'google_auth_not_configured')
}))

test('Google auth schema never creates an identity automatically',async()=>withServer(async(_base,db)=>{
 const count=db.prepare('SELECT COUNT(*) c FROM auth_identities').get().c
 assert.equal(Number(count),0)
}))
