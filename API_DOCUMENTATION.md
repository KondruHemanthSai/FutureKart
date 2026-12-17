# API Documentation (Route Inventory)

This inventory is derived from Spring controller mappings. It is not a complete request/response contract and does not imply that every workflow is production-ready. Gateway authentication is required except for explicitly public routes.

| Module | Route groups | Notes |
|---|---|---|
| Auth | `/api/auth/*`, `/api/profiles/*` | Sign-in, sign-up, refresh, logout, sessions, email/password flows, current profile. |
| Business | `/api/business`, `/api/branches/*`, `/api/users/*` | Business settings, branches, team users. |
| Inventory / CRM | `/api/products/*`, `/api/categories/*`, `/api/customers/*`, `/api/suppliers/*`, `/api/inventory/*`, `/api/warehouses/*`, `/api/purchases/*` | Products, stock operations, contacts, procurement and warehouse operations. |
| Orders / billing | `/api/orders/*`, `/api/quotations/*`, `/api/invoices/*`, `/api/payments/*` | Order and document lifecycle. Validate monetary logic before production use. |
| Accounting | `/api/accounting/*` | Expenses, statements, payment links, webhook, bank import/reconciliation, exports. Payment simulator completion works only in the dev profile. |
| Logistics | `/api/shipments/*`, `/api/drivers/*`, `/api/vehicles/*`, `/api/logistics/*` | Shipment/fleet workflows. Public shipment tracking is read-only. |
| Driver portal | `/api/driver/me/*` | Requires an authenticated DRIVER staff account. Identifier-only login has been removed. |
| Customer portal | `/api/portal/me/*`, `/api/portal/returns`, `/api/portal/tickets`, `/api/portal/feedback` | Secure customer login is not implemented; customer tokens are rejected. Do not expose as available. |
| Analytics | `/api/analytics/*` | Dashboard and forecasts. |
| Productivity | `/api/productivity/*` | Search, filters, notes, activity, bulk operations and document sequences. |
| Notifications | `/api/notifications/*` | In-app notifications/templates/preferences. External delivery providers are not confirmed. |
| ML | Flask `/health`, `/predict`, `/bulk_predict` | Separate service; current inference uses category and lag inputs. |

## Operational health endpoints

Each Spring service exposes only `GET /actuator/health`, `/actuator/health/liveness`, and `/actuator/health/readiness` on its service port. Detailed health data and other Actuator endpoints are not exposed. Local runtime check found order-service health `DOWN`; liveness/readiness were `UP`.

## Authentication changes

- Gateway now rejects tokens without a subject or role and overwrites caller identity headers from verified claims.
- Legacy driver tokens minted from an identifier alone and all legacy customer-role tokens are rejected.
- `/api/driver/login` and `/api/portal/login` are removed.
- `/api/shipments/track/{trackingNumber}` remains public for tracking.

## RBAC behavior

The gateway checks permissions from the verified JWT before routing protected API requests. Unmapped `/api/**` routes are denied. Driver accounts can use `/api/driver/me/**`; fleet management routes such as `/api/drivers` and `/api/vehicles` require `logistics:manage`. Direct protected API calls to domain-service ports require the gateway's server-injected service token.

## Contract work still required

Publish OpenAPI contracts, validation/error schemas, pagination rules, idempotency behavior, auth requirements per route, and API contract tests. Confirm status codes against deployed service behavior.
