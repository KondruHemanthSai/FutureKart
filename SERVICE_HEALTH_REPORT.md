# Service health report

## December 10, 2026

The order service returned HTTP 503 while its liveness and readiness probes were UP. A loopback diagnostic instance reported the database, discovery and disk checks UP. Its mail check logged a Jakarta Mail authentication failure because the default SMTP host was Gmail and no password was configured.

Order mail now requires an explicit `SPRING_MAIL_HOST`. When configured, Spring still creates the mail health indicator and checks the server with bounded timeouts. The order email endpoint returns 503 with a configuration message if the sender is unavailable. The order health endpoint returned HTTP 200 and UP after rebuilding with the new configuration.

Auth Flyway applied driver account and vehicle links in V9 against MariaDB 11.4.4. The order and auth logs also report a MySQL driver metadata query referencing an unavailable `RESERVED` column. Database validation and Flyway succeeded. The driver/metadata compatibility warning is still open.

The frontend plus Eureka, gateway, auth, inventory, order, analytics and ML all returned HTTP 200 on the local stack after the repair. Flyway V10 also succeeded, and the order service registered with Eureka. The gateway served auth, inventory and order business routes during integration tests.

External SMTP delivery, scheduled job outcomes and production configuration have yet to be verified. Application routes and business operations covered by live checks are listed in [E2E_TEST_REPORT.md](E2E_TEST_REPORT.md).

The continuation restarted auth, gateway and order and applied V11. A test launched while auth was still starting received a gateway connection error. The verification run starts after the gateway auth route and service health are reachable.

After a restart, earlier issued test invoices still had their lines in MariaDB. The original incomplete invoice still had zero lines and reported the reconciliation flag over the gateway.

The final post-restart health sweep returned HTTP 200 for the frontend, Eureka, gateway, auth, inventory, order, analytics and ML. Provider endpoints deliberately return a service-unavailable response when an external adapter is absent.

## Order edit regression restart

The order service was restarted with the repaired order-edit code. A post-suite health sweep returned HTTP 200 for frontend, gateway, auth, inventory, order, analytics, Eureka and ML. The Playwright suite now waits for these endpoints before starting each browser scenario.

## December 10 inventory journal rollout

Auth restarted with Flyway V12 and logged successful validation/application of the migration. Inventory restarted with `InventoryOperationService`; it registered with Eureka and reached Spring Boot `Started` state. The subsequent 8-case Edge suite passed its readiness gate for frontend, gateway, auth, inventory, order, analytics, Eureka and ML before exercising workflows. Auth and inventory direct domain endpoints remain protected by the trusted gateway filter.
