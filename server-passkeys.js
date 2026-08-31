import crypto from 'node:crypto'
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server'
import { parseCookies, verifySignedSession } from './server-security.js'

const CHALLENGE_TTL_MS = 5 * 60 * 1000
const SESSION_TTL_MS = 12 * 60 * 60 * 1000
const clean = (v, n = 160) => String(v ?? '').trim().slice(0, n)
const now = () => Date.now()

function json(res, status, data, headers = {}) {
  if (res.writableEnded) return
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers })
  res.end(JSON.stringify(data))
}
async function bodyJson(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > 1024 * 1024) throw Object.assign(new Error('body_too_large'), { status: 413 })
    chunks.push(chunk)
  }
  if (!chunks.length) return {}
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')) }
  catch { throw Object.assign(new Error('invalid_json'), { status: 400 }) }
}
function isHttps(req) {
  const trusted = process.env.TRUST_PROXY === '1'
  const proto = trusted ? String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() : ''
  return Boolean(req.socket.encrypted) || proto === 'https'
}
function sessionCookieName(req) { return isHttps(req) ? '__Host-localbiz_session' : 'localbiz_session' }
function getSessionToken(req) {
  const c = parseCookies(req.headers.cookie)
  return c['__Host-localbiz_session'] || c.localbiz_session || ''
}
function signSession(payload, secret) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url')
  const sig = crypto.createHmac('sha256', secret).update(body).digest('base64url')
  return `${body}.${sig}`
}
function sessionCookie(req, token) {
  return `${sessionCookieName(req)}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}${isHttps(req) ? '; Secure' : ''}`
}
function webauthnConfig(req) {
  const configuredOrigin = clean(process.env.WEBAUTHN_ORIGIN, 500)
  const configuredRPID = clean(process.env.WEBAUTHN_RP_ID, 250)
  if (configuredOrigin && configuredRPID) return { origin: configuredOrigin, rpID: configuredRPID }
  if (process.env.NODE_ENV === 'production') return null
  const host = clean(req.headers.host, 250) || 'localhost:4242'
  const hostname = host.replace(/^\[/, '').replace(/\](:\d+)?$/, '').replace(/:\d+$/, '')
  return { origin: `${isHttps(req) ? 'https' : 'http'}://${host}`, rpID: hostname || 'localhost' }
}
function requireOrigin(req, expectedOrigin) {
  const origin = clean(req.headers.origin, 500)
  return !origin || origin === expectedOrigin
}
function requireSession(req, sessionSecret) {
  const token = getSessionToken(req)
  return verifySignedSession(token, sessionSecret)
}
function storeChallenge(db, { challenge, flow, username }) {
  const id = crypto.randomUUID()
  db.prepare('INSERT INTO webauthn_challenges(id,challenge,flow,username,expires_at,created_at) VALUES(?,?,?,?,?,?)')
    .run(id, challenge, flow, username, now() + CHALLENGE_TTL_MS, new Date().toISOString())
  return id
}
function takeChallenge(db, id, flow, username) {
  const row = db.prepare('SELECT id,challenge,flow,username,expires_at FROM webauthn_challenges WHERE id=?').get(id)
  db.prepare('DELETE FROM webauthn_challenges WHERE id=?').run(id)
  if (!row || row.flow !== flow || row.username !== username || Number(row.expires_at) < now()) return null
  return row.challenge
}
function init(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS passkeys(
      credential_id TEXT PRIMARY KEY,
      username TEXT NOT NULL,
      public_key BLOB NOT NULL,
      counter INTEGER NOT NULL DEFAULT 0,
      transports TEXT NOT NULL DEFAULT '[]',
      device_type TEXT NOT NULL DEFAULT '',
      backed_up INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_passkeys_username ON passkeys(username);
    CREATE TABLE IF NOT EXISTS webauthn_challenges(
      id TEXT PRIMARY KEY,
      challenge TEXT NOT NULL,
      flow TEXT NOT NULL,
      username TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_webauthn_challenges_expiry ON webauthn_challenges(expires_at);
  `)
  db.prepare('DELETE FROM webauthn_challenges WHERE expires_at < ?').run(now())
}

export function installPasskeyGateway(server, { db, sessionSecret }) {
  if (!db) throw new Error('Passkey gateway requires database')
  if (!sessionSecret || sessionSecret.length < 32) throw new Error('SESSION_SECRET must be at least 32 characters')
  init(db)
  const original = server.listeners('request')[0]
  if (!original) throw new Error('Security request handler missing')
  server.removeAllListeners('request')
  server.on('request', async (req, res) => {
    try {
      const p = new URL(req.url, 'http://localhost').pathname
      if (!p.startsWith('/api/auth/passkey/')) return original.call(server, req, res)
      const cfg = webauthnConfig(req)
      if (!cfg) return json(res, 503, { error: 'passkeys_not_configured' })
      if (!requireOrigin(req, cfg.origin)) return json(res, 403, { error: 'origin_mismatch' })

      if (p === '/api/auth/passkey/status' && req.method === 'GET') {
        const session = requireSession(req, sessionSecret)
        const username = clean(session?.sub, 64)
        const count = username ? Number(db.prepare('SELECT COUNT(*) c FROM passkeys WHERE username=?').get(username).c) : 0
        return json(res, 200, { configured: true, authenticated: Boolean(session), username: username || null, registered: count })
      }

      if (p === '/api/auth/passkey/register/options' && req.method === 'POST') {
        const session = requireSession(req, sessionSecret)
        const username = clean(session?.sub, 64)
        if (!username) return json(res, 401, { error: 'reauthentication_required' })
        const existing = db.prepare('SELECT credential_id,transports FROM passkeys WHERE username=?').all(username)
        const options = await generateRegistrationOptions({
          rpName: clean(process.env.WEBAUTHN_RP_NAME, 120) || 'LocalBizOS',
          rpID: cfg.rpID,
          userName: username,
          userDisplayName: username,
          userID: new Uint8Array(crypto.createHash('sha256').update(`localbizos:${username}`).digest().subarray(0, 32)),
          attestationType: 'none',
          excludeCredentials: existing.map(r => ({ id: r.credential_id, transports: JSON.parse(r.transports || '[]') })),
          authenticatorSelection: { residentKey: 'preferred', userVerification: 'required' },
          supportedAlgorithmIDs: [-7, -257],
        })
        const challengeId = storeChallenge(db, { challenge: options.challenge, flow: 'register', username })
        return json(res, 200, { options, challengeId })
      }

      if (p === '/api/auth/passkey/register/verify' && req.method === 'POST') {
        const session = requireSession(req, sessionSecret)
        const username = clean(session?.sub, 64)
        if (!username) return json(res, 401, { error: 'reauthentication_required' })
        const x = await bodyJson(req)
        const challenge = takeChallenge(db, clean(x.challengeId, 80), 'register', username)
        if (!challenge) return json(res, 400, { error: 'challenge_invalid_or_expired' })
        const verification = await verifyRegistrationResponse({
          response: x.response,
          expectedChallenge: challenge,
          expectedOrigin: cfg.origin,
          expectedRPID: cfg.rpID,
          requireUserVerification: true,
        })
        if (!verification.verified || !verification.registrationInfo) return json(res, 400, { error: 'passkey_verification_failed' })
        const { credential, credentialDeviceType, credentialBackedUp } = verification.registrationInfo
        db.prepare(`INSERT INTO passkeys(credential_id,username,public_key,counter,transports,device_type,backed_up,created_at)
          VALUES(?,?,?,?,?,?,?,?)
          ON CONFLICT(credential_id) DO UPDATE SET public_key=excluded.public_key,counter=excluded.counter,transports=excluded.transports,device_type=excluded.device_type,backed_up=excluded.backed_up`)
          .run(credential.id, username, Buffer.from(credential.publicKey), credential.counter, JSON.stringify(credential.transports || []), credentialDeviceType, credentialBackedUp ? 1 : 0, new Date().toISOString())
        return json(res, 200, { verified: true, credentialId: credential.id, deviceType: credentialDeviceType, backedUp: credentialBackedUp })
      }

      if (p === '/api/auth/passkey/login/options' && req.method === 'POST') {
        const x = await bodyJson(req)
        const username = clean(x.username, 64)
        if (!username) return json(res, 400, { error: 'username_required' })
        const keys = db.prepare('SELECT credential_id,transports FROM passkeys WHERE username=?').all(username)
        if (!keys.length) return json(res, 404, { error: 'no_passkey_registered' })
        const options = await generateAuthenticationOptions({
          rpID: cfg.rpID,
          allowCredentials: keys.map(r => ({ id: r.credential_id, transports: JSON.parse(r.transports || '[]') })),
          userVerification: 'required',
        })
        const challengeId = storeChallenge(db, { challenge: options.challenge, flow: 'login', username })
        return json(res, 200, { options, challengeId })
      }

      if (p === '/api/auth/passkey/login/verify' && req.method === 'POST') {
        const x = await bodyJson(req)
        const username = clean(x.username, 64)
        const challenge = takeChallenge(db, clean(x.challengeId, 80), 'login', username)
        if (!challenge) return json(res, 400, { error: 'challenge_invalid_or_expired' })
        const key = db.prepare('SELECT credential_id,public_key,counter,transports FROM passkeys WHERE username=? AND credential_id=?').get(username, clean(x.response?.id, 500))
        if (!key) return json(res, 401, { error: 'passkey_not_recognized' })
        const verification = await verifyAuthenticationResponse({
          response: x.response,
          expectedChallenge: challenge,
          expectedOrigin: cfg.origin,
          expectedRPID: cfg.rpID,
          credential: {
            id: key.credential_id,
            publicKey: new Uint8Array(key.public_key),
            counter: Number(key.counter),
            transports: JSON.parse(key.transports || '[]'),
          },
          requireUserVerification: true,
        })
        if (!verification.verified) return json(res, 401, { error: 'passkey_verification_failed' })
        db.prepare('UPDATE passkeys SET counter=? WHERE credential_id=?').run(verification.authenticationInfo.newCounter, key.credential_id)
        const token = signSession({ sub: username, amr: ['passkey', 'user_verification'], auth_time: now(), exp: now() + SESSION_TTL_MS }, sessionSecret)
        return json(res, 200, { verified: true, user: username }, { 'set-cookie': sessionCookie(req, token) })
      }

      return json(res, 404, { error: 'not_found' })
    } catch (error) {
      console.error('Passkey error', error)
      return json(res, error.status || 400, { error: error.status ? error.message : 'passkey_request_failed' })
    }
  })
  return server
}
