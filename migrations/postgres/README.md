# Managed PostgreSQL + RLS cutover

LocalBizOS currently runs on SQLite. `001_tenant_rls.sql` is the database-level isolation policy for the managed PostgreSQL target; committing it does not magically migrate production.

Safe cutover order:
1. Provision a managed PostgreSQL instance with TLS and backups/PITR.
2. Create a migration/admin role and a separate least-privilege application role. The app role must not own tenant tables and must not have `BYPASSRLS`.
3. Create the PostgreSQL schema, copy data, and quarantine every legacy row whose `business_id` is NULL or invalid. Never assign legacy rows to a business by guesswork.
4. Add foreign keys/composite tenant keys so cross-business references are rejected.
5. Apply `001_tenant_rls.sql` and run cross-tenant tests as the application role.
6. In every request transaction, after authenticating membership, run `SELECT set_config('app.business_id', $1, true)` before tenant SQL. Keep the setting transaction-local.
7. Run shadow/read comparison, backup verification, restore drill, then switch `DATABASE_URL` during a controlled maintenance window.
8. Keep SQLite read-only for rollback until the PostgreSQL deployment is verified.

Do not call RLS active until the deployed application actually uses PostgreSQL and the production app role has been verified without table ownership/BYPASSRLS.
