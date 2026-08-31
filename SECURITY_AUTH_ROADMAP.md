# LocalBizOS Authentication & Security Hardening

## Target
Production-grade authentication without fake security claims.

## P0 — before production
- Replace bearer token in sessionStorage with server-side sessions in `HttpOnly; Secure; SameSite=Lax/Strict` cookies.
- Rotate session IDs after login and privilege changes; short idle timeout + absolute timeout; revoke on logout.
- Add CSRF protection for state-changing cookie-authenticated routes.
- Add strict security headers: CSP, HSTS (HTTPS production only), frame-ancestors, nosniff, Referrer-Policy, Permissions-Policy.
- Login throttling by account + privacy-preserving network fingerprint, exponential cooldown and audit events. Never treat IP as identity.
- Generic login errors to reduce account enumeration.
- Audit log: login success/failure, logout, session revocation, role changes, exports and sensitive accounting actions. Store coarse/hashed network data where possible; define retention.
- Secrets only in environment/secret manager; never browser bundle, repo or logs.
- Database backup/restore and migration verification. SQLite ephemeral hosting is not acceptable for durable production business data.

## P1 — strong authentication
- Google Sign-In using Google Identity Services / OpenID Connect. Server verifies issuer, audience, expiry and nonce before creating a LocalBizOS session. Google client secret (if required by chosen flow) remains server-side.
- Passkeys via WebAuthn as the preferred passwordless/MFA path. Challenges generated server-side, single-use and expiring; verify RP ID, origin, challenge, signature and user verification. Store credential ID, public key, sign counter/metadata — never biometric data.
- Device biometric prompt is provided by the OS/authenticator through WebAuthn. LocalBizOS must never capture fingerprint/face images/templates.
- Recovery: multiple passkeys + carefully controlled recovery flow; do not weaken passkeys with insecure fallback.

## P1 — authorization
- Roles: OWNER, ADMIN, ACCOUNTANT, CASHIER, INVENTORY, VIEWER.
- Deny-by-default server authorization. UI hiding is not authorization.
- Step-up authentication for exports, role/security changes, destructive operations and high-value financial actions.
- Tenant/workspace isolation on every query before multi-business rollout.

## P2 — personalized premium login
- Animated WebGL/Three.js login scene with reduced-motion fallback and no blocking of authentication UI.
- Personalized workspace greeting only after authentication.
- Trusted-device display, active-session manager and revoke-other-sessions control.
- Security center showing passkeys, providers, recent security events and session state.

## Security testing gate
1. Unit tests: password verification, session expiry/rotation/revocation, authorization matrix, rate limits.
2. Integration tests: unauthenticated admin APIs return 401; cross-role access returns 403; logout invalidates session; CSRF rejected.
3. WebAuthn tests: expired/reused/wrong-origin/wrong-RP challenges fail.
4. OAuth tests: wrong audience/issuer/nonce/expired token fail.
5. Input/body limits, SQL parameterization, export authorization and sensitive-log tests.
6. Dependency audit + build/typecheck/tests in CI.
7. Manual OWASP-style checks for IDOR/BOLA, XSS, CSRF, session fixation, brute force, privilege escalation and data isolation.

## Important design rules
- IP addresses are signals for anomaly/rate limiting, not authentication factors. Mobile networks, NAT and VPNs make IP identity unreliable.
- Do not claim “unhackable”, “military-grade” or biometric storage. Security is layered and continuously tested.
- Passkeys/WebAuthn require HTTPS in production.
