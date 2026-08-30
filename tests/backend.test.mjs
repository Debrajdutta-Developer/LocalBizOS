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

async function login(base) {
  const out = await jsonFetch(`${base}/api/admin/login`, { method:'POST', body:JSON.stringify({ username:'admin', password:ADMIN_PASSWORD }) });
  assert.equal(out.res.status, 200);
  return { authorization:`Bearer ${out.body.token}` };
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

    const auth = await login(base);
    out = await jsonFetch(`${base}/api/admin/leads`, { headers:auth }); assert.equal(out.body.length, 1);
    out = await jsonFetch(`${base}/api/admin/bookings`, { headers:auth }); assert.equal(out.body.length, 1);
    out = await jsonFetch(`${base}/api/admin/leads/${leadId}`, { method:'PATCH', headers:auth, body:JSON.stringify({ status:'CONTACTED' }) }); assert.equal(out.res.status, 200);
    out = await jsonFetch(`${base}/api/admin/bookings/${bookingId}`, { method:'PATCH', headers:auth, body:JSON.stringify({ status:'CONFIRMED' }) }); assert.equal(out.res.status, 200);
  });
});

test('business OS billing, stock, customers, expenses and summary work together', async () => {
  await withServer(async base => {
    const auth = await login(base);
    let out = await jsonFetch(`${base}/api/admin/customers`, { method:'POST', headers:auth, body:JSON.stringify({ name:'ABC Traders', phone:'9000000000', gstin:'22AAAAA0000A1Z5' }) });
    assert.equal(out.res.status, 201); const customerId = out.body.id;

    out = await jsonFetch(`${base}/api/admin/products`, { method:'POST', headers:auth, body:JSON.stringify({ name:'Premium Service', sku:'SVC-1', salePrice:1000, purchasePrice:400, stock:10, lowStock:2, taxRate:18 }) });
    assert.equal(out.res.status, 201); const productId = out.body.id;

    out = await jsonFetch(`${base}/api/admin/invoices`, { method:'POST', headers:auth, body:JSON.stringify({ customerId, customerName:'ABC Traders', paid:1180, items:[{ productId, name:'Premium Service', qty:1, price:1000, taxRate:18 }] }) });
    assert.equal(out.res.status, 201); assert.equal(out.body.total, 1180); assert.equal(out.body.status, 'PAID');

    out = await jsonFetch(`${base}/api/admin/products`, { headers:auth });
    assert.equal(out.body[0].stock, 9);

    out = await jsonFetch(`${base}/api/admin/expenses`, { method:'POST', headers:auth, body:JSON.stringify({ category:'Transport', amount:180, note:'Delivery' }) });
    assert.equal(out.res.status, 201);

    out = await jsonFetch(`${base}/api/admin/summary`, { headers:auth });
    assert.equal(out.res.status, 200); assert.equal(out.body.sales, 1180); assert.equal(out.body.collected, 1180); assert.equal(out.body.expenses, 180); assert.equal(out.body.profit, 1000); assert.equal(out.body.customers, 1); assert.equal(out.body.products, 1);
  });
});
