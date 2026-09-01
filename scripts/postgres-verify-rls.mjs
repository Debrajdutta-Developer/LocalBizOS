import process from 'node:process'
import pg from 'pg'
const { Client }=pg
const url=process.env.DATABASE_URL
if(!url)throw new Error('DATABASE_URL is required')
const ssl=String(process.env.PG_SSL||'1')==='1'?{rejectUnauthorized:String(process.env.PG_SSL_REJECT_UNAUTHORIZED||'1')==='1'}:false
const client=new Client({connectionString:url,ssl})
await client.connect()
try{
 const role=await client.query(`SELECT current_user user_name,r.rolsuper,r.rolbypassrls FROM pg_roles r WHERE r.rolname=current_user`)
 const me=role.rows[0]
 if(me.rolsuper)throw new Error(`Unsafe application role ${me.user_name}: superuser=true`)
 if(me.rolbypassrls)throw new Error(`Unsafe application role ${me.user_name}: BYPASSRLS=true`)
 const protectedTables=['customers','suppliers','products','invoices','invoice_items','purchases','purchase_items','expenses','payments','business_memberships','business_invites','sensitive_vault','storefront_settings','storefront_products','store_customers','store_orders','store_order_items','store_returns','store_wallet_transactions','store_carts','business_settings']
 const q=await client.query(`SELECT c.relname,c.relrowsecurity,c.relforcerowsecurity,pg_get_userbyid(c.relowner)=current_user AS owned_by_app FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname=ANY($1::text[])`,[protectedTables])
 const by=new Map(q.rows.map(r=>[r.relname,r]))
 const failures=[]
 for(const t of protectedTables){const r=by.get(t);if(!r)failures.push(`${t}: missing`);else{if(!r.relrowsecurity)failures.push(`${t}: RLS disabled`);if(!r.relforcerowsecurity)failures.push(`${t}: FORCE RLS disabled`);if(r.owned_by_app)failures.push(`${t}: owned by application role`)}}
 const policy=await client.query(`SELECT tablename,policyname FROM pg_policies WHERE schemaname='public' AND policyname='tenant_isolation'`)
 const policySet=new Set(policy.rows.map(r=>r.tablename));for(const t of protectedTables)if(by.has(t)&&!policySet.has(t))failures.push(`${t}: tenant_isolation policy missing`)
 await client.query('BEGIN');try{await client.query(`SELECT set_config('app.business_id','',true)`);for(const t of ['customers','products','invoices','purchases','payments','sensitive_vault','store_orders','business_settings']){if(!by.has(t))continue;const r=await client.query(`SELECT count(*)::int n FROM ${t}`);if(Number(r.rows[0].n)!==0)failures.push(`${t}: rows visible with empty tenant context`)}}finally{await client.query('ROLLBACK')}
 if(failures.length){console.error('RLS verification FAILED');for(const f of failures)console.error(`- ${f}`);process.exitCode=1}else console.log(`RLS verification passed for ${protectedTables.length} tenant tables as ${me.user_name}`)
}finally{await client.end()}
