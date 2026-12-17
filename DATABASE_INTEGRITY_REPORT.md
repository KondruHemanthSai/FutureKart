# Database integrity report

## Existing records before migration

- MariaDB version 11.4.4. Flyway versions 1 through 8 showed success.
- One existing driver profile, one vehicle and one shipment. The driver had no matching active driver login. The shipment had no dangling driver or vehicle reference in the tenant-scoped joins checked.
- A single-transaction database backup was saved as `backups/futurekart_before_driver_links_20261210_191902.sql` (122,011 bytes). A restore has yet to be exercised.

## Repair

V9 adds nullable driver links to the staff account and vehicle. Composite foreign keys include the tenant, and uniqueness constraints prevent an account or vehicle being linked to two profiles. Existing driver rows start with empty links. Existing shipment assignments still reference their driver and vehicle IDs. V10 permits GPS speed to be unknown while preserving existing measurements.

Test fixtures use separate organizations created through local signup. Review coverage still needed for branch relationships, customer to order, order to invoice, invoice to payment, warehouse balances, duplicates, and historical ledger reconciliation.

Post-migration queries confirmed V9 and V10 succeeded and the original profile, vehicle and shipment counts remained one each. The original driver profile still has an empty account link. The account-to-primary-branch tenant join found zero dangling references. The delivery fixture persisted a delivered shipment with verified local OTP and a POD receiver, and the GPS fixture stored a position with unknown speed.

One original finalized sales invoice with a positive total has zero invoice lines. Its linked order still has line items. Keep the finalized header and payments intact and compare the original issued document, linked order lines and stored tax totals before any controlled line restoration. The new invoice persistence fix prevents recurrence and does not reconstruct historical financial records. The scoped order/invoice join and the payment allocation join found zero missing or cross-tenant links among checked records.

The customer-to-order and warehouse-stock-to-product/warehouse joins also found zero dangling tenant-scoped links in the local data checked. An isolated sales fixture persisted a paid invoice with line items after two recorded cash allocations. These checks cover the queried associations; inventory quantities and ledger totals still require reconciliation coverage.

## Continuation

The [read-only invoice query](docs/audit/invoice-integrity.sql) found one original issued sales invoice with missing rows. The invoice is FK-INV/2026-27/0001 in the original demo organization, row `ef66c1a6-8b4e-4c8f-857e-02bc98f49bbe`. Its stored total and unpaid balance are ₹294. One audit fixture also had missing rows from the earlier defect. The two complete issued fixtures present at the time matched the stored line subtotal, tax, total and allocation checks. No credit-note rows were present in this query's snapshot. Source PDF or equivalent proof was unavailable in the workspace. The existing invoice is flagged in the application and has not been reconstructed.

Before V11, a single-transaction database dump was written to `backups/futurekart_before_customer_portal_20261210_194936.sql` (240,226 bytes). Flyway applied V11 successfully. The new customer-to-account table starts empty and uses tenant-inclusive foreign keys for both sides. Provisioning explicitly selects a customer record. Switching on the portal does not backfill ambiguous links or alter existing CRM data.

## December 10 order-to-stock follow-up

An additive V12 migration created `inventory_operations` and `order_inventory_sagas`. Before applying it, a single-transaction dump was saved to `backups/futurekart_before_durable_inventory_20261210_205512.sql` (887,987 bytes). Auth Flyway validated and applied V12 to MariaDB 11.4.4. The migration adds journal structures; it does not rewrite existing order or inventory rows.

Isolated Edge fixtures verified persisted product stock and `stock_movements` after duplicate deduction and restoration keys and a concurrent last-unit race. The operation result and stock movement were returned from the live application after the atomic transaction. Existing historical business records, including the ₹294 invoice, were not edited. The fixture organizations remain in the local database for inspection. Saga rows are not yet driven by order code; restart recovery and backup restoration remain unverified.
