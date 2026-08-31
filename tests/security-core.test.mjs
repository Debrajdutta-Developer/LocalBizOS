import test from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import http from 'node:http'
import { once } from 'node:events'
import { installSecurityGateway, parseCookies, verifySignedSession } from '../server-security.js'
import { decryptSensitive, encryptSensitive, fingerprintSensitive, maskAadhaar, maskBankAccount, maskPan } from '../server-sensitive-data.js'

const secret='test-session-secret-that-is-definitely-long-enough'
const sign=payload=>{const body=Buffer.from(JSON.stringify(payload)).toString('base64url');const sig=crypto.createHmac('sha256',secret).update(body).digest('base64url');return `${body}.${sig}`}

async function withServer(fn){const server=http.createServer((req,res)=>{res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({ok:true,authorization:req.headers.authorization||null}))});installSecurityGateway(server,{sessionSecret:secret});server.listen(0,'127.0.0.1');await once(server,'listening');try{await fn(`http://127.0.0.1:${server.address().port}`)}finally{server.close();await once(server,'close')}}

test('signed sessions reject tampering and expiration',()=>{const good=sign({sub:'admin',exp:Date.now()+10000});assert.equal(verifySignedSession(good,secret).sub,'admin');assert.equal(verifySignedSession(good+'x',secret),null);assert.equal(verifySignedSession(sign({sub:'admin',exp:Date.now()-1}),secret),null)})
test('cookie parser handles multiple cookies',()=>{assert.deepEqual(parseCookies('a=1; localbiz_session=abc%2Edef'),{a:'1',localbiz_session:'abc.def'})})
test('AES-256-GCM sensitive encryption round-trips and detects tampering',()=>{process.env.DATA_ENCRYPTION_KEY=crypto.randomBytes(32).toString('base64');const enc=encryptSensitive('ABCDE1234F','pan');assert.notEqual(enc,'ABCDE1234F');assert.equal(decryptSensitive(enc,'pan'),'ABCDE1234F');const parts=enc.split('.');parts[3]=(parts[3][0]==='A'?'B':'A')+parts[3].slice(1);assert.throws(()=>decryptSensitive(parts.join('.'),'pan'))})
test('masking helpers never return full identifiers',()=>{assert.equal(maskAadhaar('1234 5678 9012'),'XXXX-XXXX-9012');assert.equal(maskPan('ABCDE1234F'),'AB******4F');assert.equal(maskBankAccount('1234567890123456'),'************3456')})
test('lookup fingerprint is keyed and deterministic',()=>{process.env.SENSITIVE_LOOKUP_SECRET='lookup-secret-that-is-longer-than-thirty-two-chars';assert.equal(fingerprintSensitive('ABCDE1234F'),fingerprintSensitive('ABCDE1234F'));assert.notEqual(fingerprintSensitive('ABCDE1234F'),fingerprintSensitive('ABCDE1234G'))})
test('security gateway emits hardened headers and secure session cookie',async()=>withServer(async base=>{let r=await fetch(`${base}/api/admin/security/status`);assert.equal(r.headers.get('x-content-type-options'),'nosniff');assert.equal(r.headers.get('x-frame-options'),'DENY');assert.match(r.headers.get('content-security-policy')||'',/frame-ancestors 'none'/);const token=sign({sub:'admin',exp:Date.now()+60000});r=await fetch(`${base}/api/admin/security/session`,{method:'POST',headers:{authorization:`Bearer ${token}`}});assert.equal(r.status,200);const setCookie=r.headers.get('set-cookie')||'';assert.match(setCookie,/HttpOnly/);assert.match(setCookie,/SameSite=Strict/);const cookie=setCookie.split(';')[0];r=await fetch(`${base}/api/admin/security/csrf`,{headers:{cookie}});assert.equal(r.status,200);const {csrfToken}=await r.json();assert.ok(csrfToken);r=await fetch(`${base}/api/admin/example`,{method:'POST',headers:{cookie,'content-type':'application/json'},body:'{}'});assert.equal(r.status,403);r=await fetch(`${base}/api/admin/example`,{method:'POST',headers:{cookie,'x-csrf-token':csrfToken,'content-type':'application/json'},body:'{}'});assert.equal(r.status,200)}))
