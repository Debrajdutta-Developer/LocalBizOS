-- LocalBizOS PostgreSQL tenant isolation baseline.
-- Run only after copying SQLite data into PostgreSQL and validating business_id on every tenant row.
-- Application transactions MUST execute: SELECT set_config('app.business_id', $1, true);
-- The DB application role must NOT own these tables and must NOT have BYPASSRLS.

BEGIN;
CREATE SCHEMA IF NOT EXISTS localbiz;
CREATE OR REPLACE FUNCTION localbiz.current_business_id() RETURNS text
LANGUAGE sql STABLE AS $$ SELECT NULLIF(current_setting('app.business_id', true),'') $$;

-- Existing tables expected after schema/data migration. Never silently backfill NULL rows into a tenant.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'customers','suppliers','products','invoices','invoice_items','payments','purchases','purchase_items','expenses',
    'business_memberships','business_invites','sensitive_vault','storefront_settings','storefront_products','store_customers',
    'store_orders','store_order_items','store_returns','store_wallet_transactions','store_carts'
  ] LOOP
    IF to_regclass('public.'||t) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',t);
      EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY',t);
      EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I',t);
      EXECUTE format('CREATE POLICY tenant_isolation ON %I USING (business_id::text = localbiz.current_business_id()) WITH CHECK (business_id::text = localbiz.current_business_id())',t);
      EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON %I (business_id)',t||'_business_id_idx',t);
    END IF;
  END LOOP;
END $$;
COMMIT;

-- Verification examples (run as the non-owner application role):
-- BEGIN; SELECT set_config('app.business_id','biz-a',true); SELECT count(*) FROM customers; ROLLBACK;
-- BEGIN; SELECT set_config('app.business_id','biz-b',true); SELECT count(*) FROM customers; ROLLBACK;
-- With app.business_id unset, protected tenant tables should expose zero rows and reject inserts.
