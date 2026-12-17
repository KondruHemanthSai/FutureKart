# RBAC permission matrix

This matrix describes current permission groups. Gateway route rules live in `RbacPolicy.java` and role grants in `RolePermissions.java`.

| Resource or action | Admin | Manager | Accountant | Warehouse staff | Driver | Customer |
|---|---|---|---|---|---|---|
| Staff home, activity and notifications | Yes | Yes | Yes | Yes | Driver portal | Customer portal |
| Orders and quotations | Read/write | Read/write | Read | Read | Own assigned parcels | Own order history |
| Inventory and warehouses | Read/write | Read/write | Read | Read/write | No | Unavailable |
| Invoices, payments and accounting | Read/write | Read/write | Read/write | No | Own parcel COD information | Own issued invoices and receipts |
| Customers | Read/write | Read/write | Read/write | No | No | Unavailable |
| Suppliers | Read/write | Read/write | Read/write | Read | No | Unavailable |
| Fleet, shipments and logistics | Read/write | Read/write | No | Read/write under current logistics grant | Own portal only | Owned order shipments and public tracking |
| Driver login and vehicle links | Tenant | Primary branch account scope | No | No | No | No |
| Staff return and ticket desk | Tenant | No | No | No | Own requests through customer portal |
| Team accounts | Manage | Read | No | No | Own auth endpoints | No |
| Business and branches | Manage | Business read; branch management configured | Business read | No | No | No |
| Reports and analytics | Read | Read | Read | No | No | No |

Observed checks include driver denials for fleet, orders and notifications, accountant invoice access and fleet denial, warehouse product access and invoice denial, and manager driver account linking within their primary branch. Shipment and property-level isolation, branch overrides, action-specific policy review, and immediate revocation across all generic staff endpoints remain open.

The customer role can access only its private portal routes, own authentication endpoints and public tracking. The order service resolves the account link and current active status on each customer request. CRM invitations require an active organization administrator. Customer accounts cannot be created or promoted through the generic staff role editor. The branch schema tracks staff assignments, but the existing domain tables generally lack authoritative branch ownership. Tenant checks and staff primary-branch driver linking therefore do not amount to application-wide branch isolation.

## December 10 follow-up

This order-to-stock batch changed no role grants or gateway routes. Its regression used the authenticated organization owner and verifies order edit behavior only; it does not extend tenant or branch authorization coverage. Application-wide branch isolation remains PARTIALLY_WORKING.
