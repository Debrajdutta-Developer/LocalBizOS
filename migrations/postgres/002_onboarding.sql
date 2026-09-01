BEGIN;

CREATE TABLE IF NOT EXISTS business_applications(
  id text PRIMARY KEY,
  business_id text NOT NULL UNIQUE REFERENCES businesses(id) ON DELETE CASCADE,
  owner_username text NOT NULL,
  owner_name text NOT NULL,
  email text NOT NULL,
  phone text NOT NULL,
  legal_name text NOT NULL,
  business_type text NOT NULL,
  gstin text NOT NULL DEFAULT '',
  pan_cipher text NOT NULL,
  pan_mask text NOT NULL,
  aadhaar_last4 text NOT NULL,
  aadhaar_verification_ref text NOT NULL,
  bank_cipher text NOT NULL,
  bank_mask text NOT NULL,
  bank_name text NOT NULL,
  ifsc text NOT NULL,
  address text NOT NULL,
  city text NOT NULL,
  state text NOT NULL,
  pincode text NOT NULL,
  status text NOT NULL DEFAULT 'PENDING_REVIEW',
  review_note text NOT NULL DEFAULT '',
  submitted_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  reviewed_by text,
  activation_token_hash text,
  activation_expires_at bigint,
  activated_at timestamptz
);
CREATE INDEX IF NOT EXISTS business_applications_status_idx ON business_applications(status,submitted_at);
CREATE INDEX IF NOT EXISTS business_applications_owner_idx ON business_applications(owner_username,submitted_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS business_applications_activation_token_uq ON business_applications(activation_token_hash) WHERE activation_token_hash IS NOT NULL;

CREATE TABLE IF NOT EXISTS business_settings(
  business_id text PRIMARY KEY REFERENCES businesses(id) ON DELETE CASCADE,
  display_name text NOT NULL DEFAULT '',
  invoice_prefix text NOT NULL DEFAULT 'INV',
  invoice_terms text NOT NULL DEFAULT '',
  logo_url text NOT NULL DEFAULT '',
  signature_name text NOT NULL DEFAULT '',
  support_email text NOT NULL DEFAULT '',
  support_phone text NOT NULL DEFAULT '',
  upi_id text NOT NULL DEFAULT '',
  bank_display_name text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE business_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE business_settings FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON business_settings;
CREATE POLICY tenant_isolation ON business_settings
USING (business_id::text = localbiz.current_business_id())
WITH CHECK (business_id::text = localbiz.current_business_id());
CREATE INDEX IF NOT EXISTS business_settings_business_id_idx ON business_settings(business_id);

-- Applications are intentionally NOT governed by the tenant business_id RLS policy.
-- They exist before tenant activation and must be reviewable by the platform service.
-- Production runtime must access this table only through a dedicated non-BYPASSRLS
-- onboarding/platform role with explicit owner/admin predicates. Do not expose it via
-- the ordinary tenant query role until that separate policy is installed and tested.

COMMIT;
