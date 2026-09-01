import crypto from 'node:crypto'
import { encryptSensitive, decryptSensitive, maskAadhaar, maskPan, maskBankAccount, fingerprintSensitive } from './server-sensitive-data.js'

const MAX_BODY = 256 * 1024
const clean = (v, n = 240) => String(v ?? '').trim().slice(0, n)
const json = (res, status, data, extra = {}) => {
  if (res.writableEnded) return
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store, private', ...extra })
  res.end(JSON.stringify(data))
}

async function bodyJson(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > MAX_BODY) throw Object.assign(new Error('body_too_large'), { status: 413 })
    chunks.push(chunk)
  }
  if (!chunks.length) return {}
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')) }
  catch { throw Object.assign(new Error('invalid_json'), { status: 400 }) }
}

function validAadhaar(value) {
  const d = String(value || '').replace(/\D/g, '')
  return !d || /^\d{12}$/.test(d)
}
function validPan(value) {
  const s = String(value || '').toUpperCase().replace(/\s/g, '')
  return !s || /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(s)
}
function validBankAccount(value) {
  const s = String(value || '').replace(/\s/g, '')
  return !s || /^[A-Za-z0-9]{6,34}$/.test(s)
}
function aad(label, field) { return `localbizos:vault:v1:${label}:${field}` }
function maskRow(row) {
  return {
    id: row.id,
    label: row.label,
    holderName: row.holder_name,
    aadhaar: row.aadhaar_mask || 'XXXX-XXXX-XXXX',
    pan: row.pan_mask || '**********',
    bankAccount: row.bank_mask || '********',
    bankName: row.bank_name || '',
    ifsc: row.ifsc || '',
    updatedAt: row.updated_at,
  }
}
function audit(db, username, action, resource) {
  db.prepare('INSERT INTO sensitive_access_log(id,username,action,resource,created_at) VALUES(?,?,?,?,?)')
    .run(crypto.randomUUID(), clean(username, 64), clean(action, 80), clean(resource, 160), new Date().toISOString())
}
function init(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS sensitive_vault(
      id TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      holder_name TEXT NOT NULL DEFAULT '',
      aadhaar_cipher TEXT NOT NULL DEFAULT '',
      aadhaar_fingerprint TEXT NOT NULL DEFAULT '',
      aadhaar_mask TEXT NOT NULL DEFAULT '',
      pan_cipher TEXT NOT NULL DEFAULT '',
      pan_fingerprint TEXT NOT NULL DEFAULT '',
      pan_mask TEXT NOT NULL DEFAULT '',
      bank_cipher TEXT NOT NULL DEFAULT '',
      bank_fingerprint TEXT NOT NULL DEFAULT '',
      bank_mask TEXT NOT NULL DEFAULT '',
      bank_name TEXT NOT NULL DEFAULT '',
      ifsc TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_sensitive_vault_aadhaar_fp ON sensitive_vault(aadhaar_fingerprint) WHERE aadhaar_fingerprint <> '';
    CREATE INDEX IF NOT EXISTS idx_sensitive_vault_pan_fp ON sensitive_vault(pan_fingerprint) WHERE pan_fingerprint <> '';
    CREATE INDEX IF NOT EXISTS idx_sensitive_vault_bank_fp ON sensitive_vault(bank_fingerprint) WHERE bank_fingerprint <> '';
  `)
}

export function installSensitiveVaultGateway(server, { db }) {
  if (!db) throw new Error('Sensitive vault requires database')
  init(db)
  const original = server.listeners('request')[0]
  if (!original) throw new Error('Base request handler missing')
  server.removeAllListeners('request')
  server.on('request', async (req, res) => {
    try {
      const p = new URL(req.url, 'http://localhost').pathname
      if (!p.startsWith('/api/admin/sensitive')) return original.call(server, req, res)

      const user = clean(req.headers['x-localbiz-auth-user'], 64)
      const role = clean(req.headers['x-localbiz-auth-role'], 24).toUpperCase()
      if (!user || !role) return json(res, 401, { error: 'unauthorized' })

      if (p === '/api/admin/sensitive' && req.method === 'GET') {
        const rows = db.prepare('SELECT id,label,holder_name,aadhaar_mask,pan_mask,bank_mask,bank_name,ifsc,updated_at FROM sensitive_vault ORDER BY updated_at DESC').all()
        audit(db, user, 'LIST_MASKED', 'sensitive_vault')
        return json(res, 200, rows.map(maskRow))
      }

      if (p === '/api/admin/sensitive' && req.method === 'POST') {
        const x = await bodyJson(req)
        const label = clean(x.label, 120)
        const holderName = clean(x.holderName, 160)
        const aadhaar = String(x.aadhaar || '').replace(/\D/g, '')
        const pan = String(x.pan || '').toUpperCase().replace(/\s/g, '')
        const bankAccount = String(x.bankAccount || '').replace(/\s/g, '')
        const bankName = clean(x.bankName, 160)
        const ifsc = clean(x.ifsc, 20).toUpperCase()
        if (!label) return json(res, 400, { error: 'label_required' })
        if (!validAadhaar(aadhaar)) return json(res, 400, { error: 'invalid_aadhaar_format' })
        if (!validPan(pan)) return json(res, 400, { error: 'invalid_pan_format' })
        if (!validBankAccount(bankAccount)) return json(res, 400, { error: 'invalid_bank_account_format' })
        if (!aadhaar && !pan && !bankAccount) return json(res, 400, { error: 'sensitive_value_required' })
        const id = crypto.randomUUID()
        const ts = new Date().toISOString()
        const args = {
          id, label, holderName,
          aadhaarCipher: aadhaar ? encryptSensitive(aadhaar, aad(label, 'aadhaar')) : '',
          aadhaarFingerprint: aadhaar ? fingerprintSensitive(`aadhaar:${aadhaar}`) : '',
          aadhaarMask: maskAadhaar(aadhaar),
          panCipher: pan ? encryptSensitive(pan, aad(label, 'pan')) : '',
          panFingerprint: pan ? fingerprintSensitive(`pan:${pan}`) : '',
          panMask: maskPan(pan),
          bankCipher: bankAccount ? encryptSensitive(bankAccount, aad(label, 'bank')) : '',
          bankFingerprint: bankAccount ? fingerprintSensitive(`bank:${bankAccount}`) : '',
          bankMask: maskBankAccount(bankAccount),
          bankName, ifsc, ts,
        }
        try {
          db.prepare(`INSERT INTO sensitive_vault(id,label,holder_name,aadhaar_cipher,aadhaar_fingerprint,aadhaar_mask,pan_cipher,pan_fingerprint,pan_mask,bank_cipher,bank_fingerprint,bank_mask,bank_name,ifsc,created_at,updated_at)
            VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
            .run(args.id,args.label,args.holderName,args.aadhaarCipher,args.aadhaarFingerprint,args.aadhaarMask,args.panCipher,args.panFingerprint,args.panMask,args.bankCipher,args.bankFingerprint,args.bankMask,args.bankName,args.ifsc,args.ts,args.ts)
        } catch (e) {
          if (String(e?.message || '').includes('UNIQUE')) return json(res, 409, { error: 'duplicate_sensitive_identifier' })
          throw e
        }
        audit(db, user, 'CREATE', id)
        const row = db.prepare('SELECT id,label,holder_name,aadhaar_mask,pan_mask,bank_mask,bank_name,ifsc,updated_at FROM sensitive_vault WHERE id=?').get(id)
        return json(res, 201, maskRow(row))
      }

      const reveal = p.match(/^\/api\/admin\/sensitive\/([^/]+)\/reveal$/)
      if (reveal && req.method === 'GET') {
        const row = db.prepare('SELECT * FROM sensitive_vault WHERE id=?').get(clean(reveal[1], 80))
        if (!row) return json(res, 404, { error: 'sensitive_record_not_found' })
        const out = {
          id: row.id,
          label: row.label,
          holderName: row.holder_name,
          aadhaar: row.aadhaar_cipher ? decryptSensitive(row.aadhaar_cipher, aad(row.label, 'aadhaar')) : '',
          pan: row.pan_cipher ? decryptSensitive(row.pan_cipher, aad(row.label, 'pan')) : '',
          bankAccount: row.bank_cipher ? decryptSensitive(row.bank_cipher, aad(row.label, 'bank')) : '',
          bankName: row.bank_name,
          ifsc: row.ifsc,
        }
        audit(db, user, 'REVEAL', row.id)
        return json(res, 200, out)
      }

      const del = p.match(/^\/api\/admin\/sensitive\/([^/]+)$/)
      if (del && req.method === 'DELETE') {
        const recordId = clean(del[1], 80)
        const found = db.prepare('SELECT id FROM sensitive_vault WHERE id=?').get(recordId)
        if (!found) return json(res, 404, { error: 'sensitive_record_not_found' })
        db.prepare('DELETE FROM sensitive_vault WHERE id=?').run(recordId)
        audit(db, user, 'DELETE', recordId)
        return json(res, 200, { ok: true })
      }

      if (p === '/api/admin/sensitive/backup' && req.method === 'GET') {
        if (role !== 'OWNER') return json(res, 403, { error: 'owner_required' })
        const rows = db.prepare('SELECT id,label,holder_name,aadhaar_cipher,aadhaar_fingerprint,aadhaar_mask,pan_cipher,pan_fingerprint,pan_mask,bank_cipher,bank_fingerprint,bank_mask,bank_name,ifsc,created_at,updated_at FROM sensitive_vault ORDER BY id').all()
        audit(db, user, 'ENCRYPTED_BACKUP_EXPORT', 'sensitive_vault')
        const payload = JSON.stringify({ format: 'localbizos-sensitive-backup-v1', encrypted: true, exportedAt: new Date().toISOString(), records: rows })
        res.writeHead(200, {
          'content-type': 'application/json; charset=utf-8',
          'content-disposition': 'attachment; filename="localbizos-sensitive-encrypted-backup.json"',
          'cache-control': 'no-store, private',
        })
        return res.end(payload)
      }

      return json(res, 404, { error: 'not_found' })
    } catch (error) {
      console.error('Sensitive vault error', error)
      return json(res, error.status || 500, { error: error.status ? error.message : 'sensitive_vault_error' })
    }
  })
  return server
}
