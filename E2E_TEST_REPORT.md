# End-to-end test report

The Playwright suite uses Edge and the running local stack. Test organizations are created by signup and retain their records for inspection. Production and pre-existing business records are excluded from the fixture setup.

```powershell
$env:FUTUREKART_E2E = '1'
npx playwright test e2e/driver-links.spec.ts --workers=1 --reporter=line
```

## Earlier run

Four tests passed in 38.9 seconds against the rebuilt local stack.

| Scenario | Result |
|---|---|
| Driver linking and delivery | Edge showed the unlinked account message, linked the existing profile and vehicle via Logistics, and opened the assigned shipment. API checks covered tenant isolation, bad GPS coordinates, status transitions, local OTP and POD, public tracking privacy, and driver deactivation with an existing access token. |
| Staff access and branches | Manager, warehouse and accountant permission probes returned expected statuses. The manager could link their primary branch driver and could not link the driver in the other branch. The administrator desk opened and unfamiliar record IDs returned 404. |
| Staff page smoke | All 17 protected staff routes loaded their heading and completed initial requests without browser exceptions or HTTP errors. The first sweep had found two desk requests returning 403 on Activity, fixed before the final run. |
| Order and invoice | An isolated customer and product were used to create an order. Available stock fell from 10 to 8. Reopening an issued invoice confirmed the saved line item and a total of ₹220. Two cash receipts reduced the balance to ₹170 and then ₹0. |

Remaining test areas include full quotation-to-report sales, direct billing UI, procurement, stock transfers, COD reconciliation, returns, customer authentication, provider failures and payment concurrency. The staff page smoke test covers initial loading. Individual actions and responsive behavior need separate scenarios.

## Continued audit run

Seven tests passed in 52.0 seconds on the rebuilt local stack, with isolated test organizations and Edge for the browser scenarios.

| Area | Observed result |
|---|---|
| Driver delivery | Browser validated the linked profile and vehicle, shipment removal after clear, and restored ownership after reassignment. GPS validation, pickup, transit, local OTP, proof of delivery and deactivation checks passed. Third-party dispatch reported provider unavailable. |
| Manager and branch | The manager linked their primary-branch driver in Edge, the second branch account was excluded and denied through the API, and a duplicate profile/account link was rejected. Accountant and warehouse checks remained green. |
| Staff route smoke | All 17 protected staff routes opened without failed initial requests or browser exceptions. |
| Invoice and cash | Product edits and archival left the saved invoice line unchanged. Finalized edit was rejected. Duplication preserved line snapshots. HTML download escaped product text, the invoice opened a separate print document, and Edge generated a PDF. Partial cash receipts cleared the invoice. Concurrent refund requests accepted one refund and restored the expected balance. Credit notes rejected receipts and payment links. |
| Driver invitation | Administrator-issued invitation activated the account in a browser, rejected a second redemption, and allowed driver sign-in. Public recovery did not issue a reset token. |
| Customer invitation and tenant scope | Administrator created an invite from the Customers page. The customer signed in, opened the owned invoice, submitted a ticket and lost access after deactivation. Same-name customer invoice access, cross-organization customer invitation, and cross-organization invoice references were denied. Notification ownership was scoped, email reported unavailable, and in-app delivery worked. |
| Procurement | Supplier, PO and item creation passed. Concurrent retry created one receipt, changed-payload replay and excess quantity were rejected, and final receipt brought stock to five. An excess bill payment failed. The valid payment settled the supplier ledger to zero. |
| Order edit regression | An edit requesting nine units with only eight available was rejected; the original order retained its two-unit line and stock stayed at eight. |

Provider checks confirm that unavailable integrations do not fabricate acceptance. Live provider operations, full button-by-button and mobile coverage, backup restoration, distributed failure recovery, COD reconciliation and complete branch isolation remain open.

## December 10 order-to-stock follow-up

The complete Edge suite passed with the new readiness gate: 7 tests, 0 failures in 39.4 seconds. Before each test the runner waits for the frontend, gateway, auth, inventory, order, analytics, Eureka and ML health endpoints. The sales test includes an over-stock edit: the API rejected nine units when eight were available, while the original two-unit order line and stock balance of eight remained. Earlier runs recorded a startup race; the health gate now prevents test requests until the stack is ready.

The sales test also creates a separate ₹110 COD invoice and shipment. Reconciliation before collection and collection above the configured amount were rejected; a ₹50 partial collection reduced the balance to ₹60; a second reconciliation attempt returned HTTP 409. The driver scenario also rejected delivery when COD was unchecked or above the configured amount, accepted a ₹50 partial collection, and refused to reconcile the shipment until an invoice was linked. Concurrent reconciliation was not exercised against the database.

## December 10 durable inventory and COD concurrency continuation

The current Edge suite passed all 8 tests in 40.5 seconds. It includes one new stock operation case and an updated COD case:

- Two simultaneous manager reconciliation requests for the same shipment returned one HTTP 200 and one HTTP 409. The invoice remained at ₹50 paid and ₹60 due from ₹110 COD.
- The stock regression replayed a deduction with the same key and got the same response without another stock movement. Reusing the key with different quantities returned 409. Replaying restoration left stock unchanged after the first restore.
- Two concurrent deductions for a one-unit product returned one HTTP 200 and one HTTP 400. The product stayed at zero and movement history contained one SALE row.

Inventory module unit tests passed. The operation API uses `inventory_operations` in the existing MariaDB instance after Flyway V12. These checks verify inventory endpoint atomicity and this specific COD race; order-level saga recovery, cross-role/manual-payment races, failure injection, restart recovery, reservations, and full operations reconciliation remain open.


