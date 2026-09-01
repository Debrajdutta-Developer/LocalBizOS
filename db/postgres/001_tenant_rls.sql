-- LocalBizOS PostgreSQL tenant isolation baseline.
-- Runtime must SET LOCAL app.business_id and app.user_id inside every transaction.
-- This file is intentionally fail-closed: absent business context yields no tenant rows.

BEGIN;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE SCHEMA IF NOT EXISTS app;

CREATE OR REPLACE FUNCTION app.current_business_id() RETURNS uuid
LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('app.business_id', true), '')::uuid
$$;

CREATE OR REPLACE FUNCTION app.current_user_id() RETURNS text
LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('app.user_id', true), '')
$$;

-- Apply after SQLite->PostgreSQL table migration. Every business-owned table must have business_id UUID NOT NULL.
-- The list mirrors current LocalBizOS tenant data surfaces.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'customers','suppliers','products','invoices','invoice_items','purchases','purchase_items',
    'expenses','payments','documents','document_items','adjustments','sales_returns','purchase_returns',
    'inbox','leads','bookings','sensitive_vault','storefront_products','store_customers','store_orders',
    'store_order_items','store_returns','store_wallet_transactions'
  ] LOOP
    IF to_regclass('public.'||t) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE %I ALTER COLUMN business_id SET NOT NULL',t);
      EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',t);
      EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY',t);
      EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I',t);
      EXECUTE format(
        'CREATE POLICY tenant_isolation ON %I USING (business_id = app.current_business_id()) WITH CHECK (business_id = app.current_business_id())',
        t
      );
      EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON %I (business_id)', 'idx_'||t||'_business_id', t);
    END IF;
  END LOOP;
END $$;

-- Businesses and memberships require user-scoped policies rather than generic tenant policy.
DO $$ BEGIN
  IF to_regclass('public.business_memberships') IS NOT NULL THEN
    ALTER TABLE business_memberships ENABLE ROW LEVEL SECURITY;
    ALTER TABLE business_memberships FORCE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS membership_self_or_tenant ON business_memberships;
    CREATE POLICY membership_self_or_tenant ON business_memberships
      USING (business_id = app.current_business_id() OR username = app.current_user_id())
      WITH CHECK (business_id = app.current_business_id());
  END IF;
END $$;

-- App runtime role must never bypass RLS and must not own tenant tables in production.
-- Example deployment setup (run as DB owner, replace role name):
-- ALTER ROLE localbiz_app NOBYPASSRLS;
-- REVOKE CREATE ON SCHEMA public FROM localbiz_app;

COMMIT;
