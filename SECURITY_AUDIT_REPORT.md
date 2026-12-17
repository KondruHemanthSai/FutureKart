# Security Audit Report

## Critical findings addressed

- **Driver account takeover by identifier:** removed `/api/driver/login`; staff DRIVER login is required. The gateway rejects legacy driver JWTs that lack the staff-auth `emailVerified` claim.
- **Customer data access by identifier:** removed `/api/portal/login`. Private portal access now requires an administrator-issued, single-use invitation and password activation tied to an explicit customer record; requests are scoped to that customer and tenant. Public shipment tracking remains a separate, minimal-data path.
- **Caller-controlled identity headers:** gateway strips `X-User-Id`, `X-Actor-Id`, `X-User-Email`, `X-User-Role`, `X-Branch-Id`, and `X-User-Permissions` before adding verified claims.
- **Missing-role privilege fallback:** signed tokens without a subject or role are rejected instead of receiving ADMIN.
- **Permission bypass through authenticated routes:** gateway now checks signed permission claims against a deny-by-default route policy; missing/unknown roles fail closed in frontend, auth permissions, and inventory guards.
- **Direct domain-service API bypass:** gateway injects a server-side shared service token; auth, inventory, order, and analytics reject protected API calls without it. Order service-to-service calls forward the token.
- **Production default secrets:** JWT and database settings in base profiles no longer contain reusable fallbacks. Local-only values reside in `application-dev.yml`.
- **Forged payment success:** payment-link completion is disabled unless the explicit development simulation profile is selected. Webhook reconciliation returns unavailable when the verification secret is absent.
- **Browser API key exposure:** direct browser calls to an OpenAI-compatible provider were removed; the current chatbot uses local deterministic responses.

## Remaining high-risk controls

- Domain services still rely on a shared gateway token rather than independently verifying the user's JWT. Protect service ports with private networking and provision a unique high-entropy `SERVICE_TRUST_TOKEN` per environment; rotate it through a secret manager.
- JWT validation checks signature and normal token time validity, but issuer and audience restrictions are not defined. Refresh-token rotation/revocation and privileged-account MFA need further review.
- Customer portal sign-in is enabled for administrator-invited, password-activated accounts. Verified password reset, rate limiting, live checkout, and broader branch isolation remain open.
- Driver login now depends on a linked staff account; verify account provisioning, role assignment, and account revocation end-to-end.
- API rate limiting, brute-force controls, cross-tenant authorization tests, and comprehensive IDOR tests were not identified.
- CORS permits Vercel subdomains with credentials; production origins should be explicit and environment-specific.
- File upload validation/storage controls and API error/log redaction require a dedicated review.
- Some notification, payment, maps, and courier operations are simulators or unconfigured; they must not report real delivery/settlement.

## Verification

The full Maven reactor most recently passed 20 tests, including gateway policy, auth-role, inventory guard, and service-boundary checks. Runtime smoke checks confirmed 401 responses for missing bearer tokens at the gateway and missing service tokens at direct auth/inventory API ports. Browser tests cover selected tenant and customer ownership scenarios; this is not a full penetration test or application-wide branch isolation verification.

## Release decision

**Not production-ready.** Keep live payment activation blocked until a verified provider and reconciliation tests are configured. Customer portal access is limited to invitation-activated accounts with the ownership checks described below. Rotate and provision strong runtime JWT/webhook/database secrets in deployment secret management.
# December 10 follow-up audit

- Subsequent audit found that public password recovery returned the token to its caller. The API now reports verified delivery as unavailable, and old password reset tokens are not accepted. Driver and customer invitations use different single-use token types and the recipient chooses a password. Administrators share invitation links directly. No external invitation was sent during the audit.
- Customer account linkage uses tenant-inclusive foreign keys. Customer routes check the associated active account on each request, use owned records, and limit returned invoice and shipment fields. Dependent writes derive customer identity from the account link. Portal online payment remains unavailable until a verified provider is configured.

## December 10 order mutation follow-up

An order edit previously deleted persisted order lines and restored inventory before checking replacement stock; an inventory rejection could leave an order without its saved lines. The edit validates replacement stock first and the regression verifies both order lines and stock remain intact on rejection. Cross-service timeout-after-success can still leave stock and order state uncertain because no durable idempotency or compensation record exists; this remains a P7 reliability risk.

COD reconciliation now locks the shipment and invoice rows, requires an issued collectible invoice, bounds collected cash to the configured COD amount, and retains any amount above invoice balance as unallocated cash. Simultaneous database transactions and reconciliation after service failure remain unverified.

Driver POD now uses a shipment write lock and refuses to mark a COD shipment delivered without a positive collected amount within the configured limit. Both staff and driver routes preserve partial collection. Live recipient OTP delivery is still unavailable; local OTP remains visible to the driver as a development test value.

- Driver access claims now only grant the driver portal. The gateway also rejects old driver tokens for organization-wide orders, notifications and fleet routes.
- Driver profile ownership uses a persistent tenant/account foreign key. The driver API checks the linked account's present role and active status. Tests cover deactivation with an already issued token and manager link selection by primary branch.
- The staff return and ticket desk has an administrator-only gateway rule. Its mutation responses look up the same tenant as the update. Customer portal access is restricted to invitation-activated accounts.
- The public tracking response now limits data to shipment status, timestamps, carrier and available estimates. Addresses, recipient identity, exact coordinates and internal history fields belong to authenticated operational views.
- Outstanding items include gateway-wide stale token revocation, branch scope on general fleet and other domain APIs, verified password recovery, recipient-private delivery OTPs, attachment security and provider verification. The current driver progress payload still carries the generated OTP and is not an independent proof of recipient identity.


