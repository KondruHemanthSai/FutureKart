# Testing Report

## Previous audit batch

- `mvn test` (full `services` reactor) — passed: 19 tests, 0 failures/errors (service-security 3, gateway 9, auth 4, inventory 3); Eureka, order and analytics contain no test sources.
- `npx tsc --noEmit -p tsconfig.app.json` — passed.
- `npm run lint` — failed with 528 errors and 3 warnings across the repository, predominantly `no-explicit-any` and existing lint configuration/fast-refresh issues.

- `npm run build` — passed; Vite emitted a 1,277.26 kB minified JavaScript chunk warning and outdated Browserslist data warning.
- `mvn -DskipTests package` — passed after adding the shared service-boundary security module and gateway permission policy.
- Auth now issues 15-minute access tokens; role or branch changes revoke refresh sessions. Existing access tokens remain valid until expiration.
- Runtime RBAC smoke: no-bearer gateway protected API returned HTTP 401; direct protected API requests to auth and inventory services without the gateway token returned HTTP 401. Frontend returned HTTP 200.
- Runtime health: gateway, auth, inventory, analytics and Eureka returned HTTP 200; ML `/health` returned `healthy`. Order `/actuator/health` returned HTTP 503 with `DOWN`; liveness/readiness returned `UP`. Startup logged `Unknown column 'RESERVED' in 'WHERE'`; the order health issue remains unresolved.
- Eureka listed all five Spring applications during the runtime check.
- Before starting Spring services, an all-databases SQL dump was saved to `backups/futurekart_before_start_20261210_175915.sql` (2,617,033 bytes). The dump has not been restored or independently validated.

## Added authorization unit coverage

- Reject legacy identifier-only DRIVER tokens, missing roles, and spoofed identity headers.
- Deny insufficient-permission and unmapped API routes; verify driver-only routes are separate from fleet management.
- Deny missing/unknown roles and direct domain-service API requests without the trusted gateway token.

## Outstanding at the end of the previous batch

No end-to-end browser workflows, database migrations on empty/existing DBs, tenant isolation, concurrent stock operations, duplicate payment replay, provider failures, ML accuracy, load/stress/security tests, backup restore, or production startup were verified.



# December 10 follow-up audit

- The full Maven reactor passed 20 tests, including updated gateway and driver JWT permission assertions and the administrator desk route policy. The order service packaged successfully after the invoice and public tracking repairs.
- The TypeScript project check completed successfully.
- Live Edge and API checks are maintained in [E2E_TEST_REPORT.md](E2E_TEST_REPORT.md). They use scoped test organizations on the local stack.
- The final local health sweep returned HTTP 200 for the frontend, Eureka, gateway, auth, inventory, order, analytics and ML. See [SERVICE_HEALTH_REPORT.md](SERVICE_HEALTH_REPORT.md).

## Continued audit

- Full Maven reactor passed 20 tests and the changed services packaged successfully. TypeScript checking passed.
- V11 was applied to the existing MariaDB instance after a single-transaction backup. A read-only check confirmed V11 success and line persistence for previously issued fixture invoices after service restart.
- The original ₹294 invoice still returned zero lines and now exposes the reconciliation flag. The audit preserves the source record. See [DATABASE_INTEGRITY_REPORT.md](DATABASE_INTEGRITY_REPORT.md).
- The final HTTP sweep again returned 200 on all eight local endpoints.

## December 10 order-to-stock regression batch

- The full Maven reactor passed: 20 tests, 0 failures/errors. The order service currently has no Java test sources, so this result does not include an order-controller unit test.
- `npx.cmd tsc --noEmit -p tsconfig.app.json` passed.
- Added an Edge/Playwright regression to the existing sales workflow. It rejects an over-stock order edit and verifies the old order line and stock balance persist. The targeted regression passed after the order service had fully restarted.
- The first targeted browser attempt began while the restarted order service was still registering and received HTTP 500 on initial order creation; rerunning after readiness passed. This startup race should be addressed with an explicit readiness wait in the test launcher.
- Full Playwright suite passed with the new health gate: 7 tests, 0 failures in 39.4 seconds.
- No schema migration was added. The regression used an isolated test organization; existing historical invoice records were not changed.

The same Edge sales workflow verifies COD setup and collection: it rejects reconciliation before collection and an amount over the COD limit, records a ₹50 partial cash collection against a ₹110 invoice, leaves ₹60 outstanding, and rejects the replay with HTTP 409. The driver scenario also rejects COD delivery without collection or above the configured amount and requires an invoice before reconciliation. Concurrent database requests remain untested.

## December 10 distributed-consistency continuation

- `mvn -pl inventory-service -am test` — passed: 9 tests total (service-security 3, inventory 6), 0 failures/errors.
- `$env:FUTUREKART_E2E='1'; npx playwright test e2e/driver-links.spec.ts --workers=1 --reporter=line` — passed: 8 tests, 0 failures in 40.5 seconds. This covers the same-shipment concurrent COD race and prior customer/driver/procurement/browser scenarios.
- After adding stock movement assertions, the focused `replays stock operations safely` Edge case passed. It verifies identical-key replay, different-body key rejection, duplicate restore, one accepted last-unit sale, product balances, and movement history through scoped API reads.
- Auth Flyway validated and applied V12 after the 887,987-byte backup documented in `DATABASE_INTEGRITY_REPORT.md`. Auth and inventory services restarted successfully; the complete Edge suite's health gate passed for all eight local services.
- Order-level saga failures 1–12 in the brief were not simulated. No claim is made for crash recovery, compensation, timeout after stock commit, expired reservations, or a backup restore.



