import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'

const schema=fs.readFileSync(new URL('../migrations/postgres/000_schema.sql',import.meta.url),'utf8')
const rls=fs.readFileSync(new URL('../migrations/postgres/001_tenant_rls.sql',import.meta.url),'utf8')
const verify=fs.readFileSync(new URL('../scripts/postgres-verify-rls.mjs',import.meta.url),'utf8')
const tables=['customers','suppliers','products','invoices','invoice_items','purchases','purchase_items','expenses','payments','business_memberships','business_invites','sensitive_vault','storefront_settings','storefront_products','store_customers','store_orders','store_order_items','store_returns','store_wallet_transactions','store_carts']

test('managed PostgreSQL schema includes tenant business_id boundaries',()=>{for(const t of tables){assert.match(schema,new RegExp(`CREATE TABLE IF NOT EXISTS ${t}\\b`),`${t} missing from PG schema`);if(t!=='store_carts')assert.match(schema,new RegExp(`CREATE TABLE IF NOT EXISTS ${t}[^;]*business_id`,'s'),`${t} missing business_id`)}})
test('RLS migration forces row security and uses transaction tenant context',()=>{assert.match(rls,/ENABLE ROW LEVEL SECURITY/);assert.match(rls,/FORCE ROW LEVEL SECURITY/);assert.match(rls,/current_setting\('app\.business_id'/);assert.match(rls,/WITH CHECK \(business_id::text = localbiz\.current_business_id\(\)\)/)})
test('production verifier rejects privileged roles and checks empty-context leakage',()=>{assert.match(verify,/rolsuper/);assert.match(verify,/rolbypassrls/);assert.match(verify,/owned by application role/);assert.match(verify,/rows visible with empty tenant context/);for(const t of tables)assert.ok(verify.includes(`'${t}'`),`${t} missing from verifier`)})
