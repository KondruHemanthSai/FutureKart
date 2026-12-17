# System Architecture (Current State)

```text
React + TypeScript SPA
          │ REST / JWT
Spring Cloud Gateway ── Eureka registry
  ├─ Auth service ───────────┐
  ├─ Inventory service ──────┤
  ├─ Order / billing service ├── shared MySQL database
  └─ Analytics service ──────┘
          │
          └─ Python Flask ML inference service (scikit-learn pickle)
```

## Components

- Frontend: Vite, React, TypeScript, React Router, TanStack Query, shared Radix UI components.
- Gateway: Spring Cloud Gateway, Eureka discovery, JWT verification, deny-by-default route permission checks, claim-to-header propagation, and gateway-only service-token injection.
- Domain API boundary: auth, inventory, order, and analytics reject protected direct API requests without the service token; order-to-auth/inventory clients forward it.
- Services: auth/business, inventory/purchases, orders/billing/logistics, analytics/productivity/notifications, Eureka.

## December 10 consistency boundary update

Inventory now records a deduplicated operation key and saved result in the same MariaDB transaction as product balance and stock movement writes. Product rows are locked in stable ID order. The order service still calls Inventory synchronously; the `order_inventory_sagas` table is present but application-level prepare/commit/recovery and compensation are not implemented. Do not infer distributed transaction guarantees from the shared database or Spring transaction annotations across HTTP calls.
- Operations: Spring Boot Actuator health, liveness, and readiness endpoints are exposed on each service; other Actuator endpoints are not exposed.
- Database: a shared MySQL 8.0 schema, with Flyway migrations in auth service.
- ML: Flask loads `services/ml-service/model/inventory_forecast_pipeline.pkl` and exposes `/health`, `/predict`, and `/bulk_predict`.

## Architectural limitations

- README refers to MySQL 8.0. MariaDB is not verified.
- In the local MariaDB runtime, order-service overall health returned `DOWN` while liveness/readiness were `UP`; startup logged a Hibernate metadata warning about unknown column `RESERVED`. Root cause remains unresolved.
- Services share database credentials/schema. The service token is a shared secret; network isolation and per-environment rotation remain deployment requirements.
- There is no message broker, transactional outbox, event schema, cache, distributed trace stack, or WebSocket/SSE pipeline.
- The frontend chatbot no longer sends tenant data or API keys directly to a third-party model. It currently runs deterministic local rules; RAG is not implemented.
- No tenant provisioning, subscription service, super-admin application, or production cloud architecture is implemented.

## Runtime configuration

Base auth/gateway profiles require a runtime JWT secret; datasource settings require runtime values. Local defaults are scoped to explicit `dev` profiles. The local PowerShell launcher selects `dev`; deployments must select a production profile and inject secrets through a secret manager.
