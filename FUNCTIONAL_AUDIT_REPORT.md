# Functional Audit Report

## Scope and method

Static review covered the React application, Spring Boot modules, Flyway files, Flask ML service, configuration, tests, deployment files, and repository documentation. The full requirement list is tracked in [MASTER_REQUIREMENTS_TRACKER.md](MASTER_REQUIREMENTS_TRACKER.md). A route/page/controller was treated as evidence of code only, not proof that the complete workflow works.

## Findings

1. **Driver authentication was unsafe.** `/api/driver/login` accepted a phone, email, or licence number and minted a driver JWT. The route and browser flow were removed. Drivers now have to authenticate as a DRIVER staff user. The gateway rejects legacy driver JWTs lacking the staff-auth claim.
2. **Customer portal authentication was unsafe.** `/api/portal/login` issued customer JWTs from an email/phone lookup. The endpoint and login form were removed; legacy customer tokens are rejected. Customer account access is blocked until verified credentials or OTP can be configured.
3. **Payment completion was simulated.** Public payment-link completion could mark an invoice paid without a provider confirmation. It is now limited to explicit dev configuration. The UI labels the simulator as unavailable in production. A verified provider integration remains blocked on credentials and provider setup.
4. **Shared JWT and database secrets had production fallbacks.** Base profiles now require runtime values. Local-only secrets and database credentials are in explicit `dev` profiles, selected by the local start script.
5. **Gateway identity headers could be appended to caller-supplied values.** The gateway now removes and replaces all identity headers from verified claims. Tokens without roles are rejected.
6. **Browser chatbot could expose an API key and send tenant data externally.** The browser-side model call has been removed. The current assistant uses deterministic local rules only; RAG and server-side model integration are not implemented.
7. **Financial correctness remains critical work.** Java financial entities and GST/order calculations use floating-point `Double`/`double` in several paths. `BigDecimal`, authoritative catalog pricing, concurrency, idempotency, and source-to-report reconciliation require further implementation and tests.
8. **Accounting is an operational financial reporting module, not a complete double-entry ledger.** A chart of accounts, balanced journal posting, trial balance, and balance sheet were not identified. Current summaries should not be presented as statutory financial statements.
9. **Production engineering is incomplete.** No CI workflows, per-service Dockerfiles, Terraform/AWS configuration, centralized observability stack, end-to-end test suite, or demonstrated restore test was identified.

## Implemented in this audit batch

- Removed driver and customer identity-only login and legacy token acceptance.
- Added gateway tests for legacy driver rejection, missing roles, and identity-header spoofing.
- Made JWT/database secret fallbacks explicit to local `dev` profiles; the local launcher now selects that profile.
- Restricted payment simulation to development and made missing webhook verification configuration fail closed.
- Disabled browser-side LLM calls and removed unsupported seasonal/discount projections from the local assistant.
- Created a 704-row requirement register. All rows remain unverified; statuses are deliberately conservative.

## Verification and limitations

- Focused Maven tests for `api-gateway`, `auth-service`, and `order-service` passed. Order service has no automated tests.
- TypeScript checks pass. Frontend lint still fails on existing `no-explicit-any` violations.
- Service/database workflows, production profiles, tenant boundaries, and protected browser pages have not been exercised end-to-end.
- No schema migration was made in this batch, so no database restore or migration was run.
- The workspace has no `.git` directory; requested commits cannot be created in this checkout.

## December 10 distributed-consistency continuation

- A single-transaction pre-migration database dump was saved as `backups/futurekart_before_durable_inventory_20261210_205512.sql` (887,987 bytes). Auth Flyway applied V12 successfully to the existing MariaDB database.
- Inventory deduction and restoration now store user-scoped keys, operation types, request hashes, status, and exact responses. The journal update, product row locks, product balance, and stock movement share one inventory database transaction. Product locks are acquired by sorted ID.
- Edge verified exact replay, key reuse with different payload rejection, one-time duplicate restore, stock movement count, and concurrent attempts to deduct the last unit. The COD test also issued two simultaneous reconciliation requests against one shipment; one committed and the other received 409.
- `services/inventory-service` unit suite passed 6 tests; service-security passed 3 in the same Maven reactor. The Edge suite passed 8/8. A focused replay and ledger movement check passed after adding movement assertions.
- The order service still calls Inventory over HTTP without durable saga integration. V12 has an order saga table, but order creation/edit/cancel preparation, stable client keys, compensation, scheduled recovery, reservations/expiry, and failure-injection tests remain incomplete. No full distributed recovery claim is made.
- Application-wide branch and tenant isolation, procurement/accounting breadth, external providers, financial precision, and restore testing remain open per the matrix.

## Priority next work

1. Implement customer identity with verified OTP or password credentials, abuse controls, and tenant-isolation tests.
2. Move all monetary domain values/calculations to `BigDecimal`, preserve DECIMAL storage, validate server-side catalog prices and discounts, and reconcile invoice/payment/ledger totals.
3. Add service-to-service authentication or enforce private service networking; gateway header trust alone is insufficient if service ports are reachable directly.
4. Implement idempotency and concurrency protection for stock, invoices, and payments.
5. Add end-to-end tests and production deployment, secrets, observability, and restore controls.
