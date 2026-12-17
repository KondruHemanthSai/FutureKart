# Database Architecture (Current State)

## Current design

- The application uses one MySQL database (`futurekart`) shared by the auth, inventory, order, and analytics services. The repository README and Docker Compose specify MySQL 8.0; MariaDB compatibility has not been tested.
- Auth service owns the Flyway migration sequence V1–V12. Domain services use JPA and `JdbcTemplate` against tables created by those migrations.
- Tables include user/business/branch data; customers, suppliers, products and stock; quotations, orders, invoices and payments; shipments, drivers and vehicles; and productivity/notification/accounting records.
- Tenant ownership is commonly represented by `user_id`/`tenant_id` columns and query predicates. A complete adversarial tenant-isolation review and automated isolation suite are absent.
- Monetary columns in migrations generally use DECIMAL, but several Java entities and calculations use `Double`/`double`. Storage type alone does not guarantee safe financial arithmetic.

## Risks

- Shared database access blurs service ownership; controllers in one service query tables associated with other domains.
- Inventory order deductions/restorations now atomically write the product balance, stock movement, and idempotency result in one inventory database transaction with pessimistic product locks. Order service still uses synchronous HTTP and is not yet wired to `order_inventory_sagas`; cross-service atomicity and recovery remain incomplete.
- Migration ownership by auth service can block other service rollouts and does not provide per-service schema ownership.
- Unique keys exist for some user-scoped entities, but duplicate prevention, isolation, and concurrent behavior vary by workflow.
- No empty-database plus existing-data migration verification was run in this audit batch.

## Migration and backup policy

- V12 was applied after the backup at `backups/futurekart_before_durable_inventory_20261210_205512.sql`; empty-database compatibility and restore tests were not run.
- A dated SQL dump exists at `backups/futurekart_backup_20261208_220040.sql`; its contents, encryption, restore integrity, and relation to a live database have not been validated.
- Before future migrations: take and verify a fresh backup, use additive Flyway scripts, test on an empty database and a copy of existing data, then run reconciliation checks.

## Recommended target

Keep a low-cost single database initially if justified, but define schema/table ownership and restrict service database principals. Convert financial columns and domain code together to `DECIMAL`/`BigDecimal`, add tenant-aware foreign keys/unique indexes where safe, and introduce durable workflow/idempotency controls for cross-service stock/order/payment operations.
