import test from 'node:test';
import assert from 'node:assert/strict';
import { createLocalBizServer } from '../server.js';

const ADMIN_PASSWORD = 'test-admin-password-123';
const SESSION_SECRET = '0123456789abcdef0123456789abcdef0123456789abcdef';

async function withServer(run) {
  const { server, db } = createLocalBizServer({ dbPath: ':memory:', adminPassword: ADMIN_PASSWORD, sessionSecret: SESSION_SECRET });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  try { await run(`http://127.0.0.1:${port}`); }
  finally { await new Promise(resolve => server.close(resolve)); db.close(); }
}

async function jsonFetch(url, options = {}) {
  const res = await fetch(url, { ...options, headers: { 'content-type':'application/json', ...(options.headers || {}) } });
  const body = await res.json();
  return { res, body };
}

test('server rejects weak/missing secrets', () => {
  assert.throws(() => createLocalBizServer({ dbPath: ':memory:', adminPassword: 'short', sessionSecret: 'tiny' }), /ADMIN_PASSWORD/);
});

test('health, public lead/booking creation and protected admin sync flow', async () => {
  await withServer(async base => {
    let out = await jsonFetch(`${base}/api/health`);
    assert.equal(out.res.status, 200); assert.equal(out.body.database, 'sqlite');

    out = await jsonFetch(`${base}/api/admin/leads`);
    assert.equal(out.res.status, 401);

    out = await jsonFetch(`${base}/api/leads`, { method:'POST', body:JSON.stringify({ name:'Test Customer', need:'Website enquiry' }) });
    assert.equal(out.res.status, 201); const leadId = out.body.id;

    out = await jsonFetch(`${base}/api/bookings`, { method:'POST', body:JSON.stringify({ name:'Booking User', phone:'9999999999', service:'Consultation', date:'2026-09-01', time:'10:30' }) });
    assert.equal(out.res.status, 201); const bookingId = out.body.id;

    out = await jsonFetch(`${base}/api/admin/login`, { method:'POST', body:JSON.stringify({ username:'admin', password:'wrong-password' }) });
    assert.equal(out.res.status, 401);

    out = await jsonFetch(`${base}/api/admin/login`, { method:'POST', body:JSON.stringify({ username:'admin', password:ADMIN_PASSWORD }) });
    assert.equal(out.res.status, 200); assert.ok(out.body.token); const auth = { authorization:`Bearer ${out.body.token}` };

    out = await jsonFetch(`${base}/api/admin/leads`, { headers:auth });
    assert.equal(out.res.status, 200); assert.equal(out.body.length, 1); assert.equal(out.body[0].name, 'Test Customer');

    out = await jsonFetch(`${base}/api/admin/bookings`, { headers:auth });
    assert.equal(out.res.status, 200); assert.equal(out.body.length, 1); assert.equal(out.body[0].name, 'Booking User');

    out = await jsonFetch(`${base}/api/admin/leads/${leadId}`, { method:'PATCH', headers:auth, body:JSON.stringify({ status:'CONTACTED' }) });
    assert.equal(out.res.status, 200);

    out = await jsonFetch(`${base}/api/admin/bookings/${bookingId}`, { method:'PATCH', headers:auth, body:JSON.stringify({ status:'CONFIRMED' }) });
    assert.equal(out.res.status, 200);

    out = await jsonFetch(`${base}/api/admin/leads`, { headers:auth }); assert.equal(out.body[0].status, 'CONTACTED');
    out = await jsonFetch(`${base}/api/admin/bookings`, { headers:auth }); assert.equal(out.body[0].status, 'CONFIRMED');
  });
});
