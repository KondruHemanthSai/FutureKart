# P0 — Application Audit, Architecture & Foundation

## 1. Existing Application Audit

### 1.1 Codebase Analysis & Retained / Refactored / Rebuilt Decisions
| Layer / Component | Decision | Rationale |
|---|---|---|
| React + TypeScript + Tailwind UI (`src/`) | **Retained & Refactored** | Modern component UI; decoupled from Supabase SDK and rewired to pure JWT REST APIs (`src/lib/api.ts`). |
| Monolithic Flask + SQLite/MySQL (`backend/`) | **Rebuilt** | Replaced with Spring Boot 3.4.3 / Spring Cloud 2024.0.0 microservices (`api-gateway`, `eureka-server`, `auth-service`, `inventory-service`, `order-service`, `analytics-service`). |
| Supabase Auth & RLS (`supabase/`) | **Replaced** | Remote Supabase host became unreachable; replaced with MySQL 8.0 + `auth-service` JWT authentication and strict `user_id` scoping per service. |
| ML Demand Pipeline (`inventory_forecast_pipeline.pkl`) | **Retained & Isolated** | Isolated into `services/ml-service` (`:5002`) and re-saved under `scikit-learn 1.7.2`. |

### 1.2 Broken, Incomplete & Security Findings Identified (and Resolved)
1. **Gateway Auth Loop (`JwtAuthGlobalFilter`)**: `/api/auth/me` was previously skipped by `path.startsWith("/api/auth/")`, causing `401` immediately after sign-in. Fixed to allow only `/signin` and `/signup`.
2. **ML Synthetic Lag Leakage**: `app.py` originally fabricated `lag_1..3` from `current_stock`, preventing `"restock"` from firing for any in-stock item. Fixed with hybrid `ml_sales_history` (real MySQL `order_items` lags) + `threshold_cold_start`.
3. **Price & Quantity Tampering in Orders**: `OrderController.createOrder` previously trusted client-supplied `unit_price` and allowed non-positive quantities. Fixed by validating `@Min(1)` quantities and resolving authoritative prices from `inventory-service`.
4. **Weak Password Hashing**: `auth-service` originally stored unsalted SHA-256 hashes. Upgraded to **BCrypt** (`BCryptPasswordEncoder`) with transparent legacy SHA-256 verification and automatic upgrade on login.
5. **Missing Global Exception Handling & Validation**: Added Jakarta Bean Validation (`@Valid`) on typed request DTOs and `@RestControllerAdvice` returning standardized `ApiErrorResponse` payloads across all domain services.
6. **Database Migrations & Constraints**: Replaced ad-hoc `ddl-auto: update` with **Flyway** migrations (`V1__init_schema.sql`, `V2__constraints_and_indexes.sql`), adding foreign keys to `demo_users(id)` and composite query indexes.
7. **UI/UX Gaps**: Added mobile drawer navigation, `AlertDialog` confirmations (replacing `window.confirm`), skeleton loading states, retryable error states, inventory sorting/pagination/CSV export, and accessibility attributes.

---

## 2. Business Requirements Summary
- **Multi-Tenant Store Accounts**: Store managers sign up / sign in with JWT-authenticated sessions and manage their profile & business metadata.
- **Inventory & Categories**: Manage categories and SKUs with cost price, selling price, stock quantity, and low-stock thresholds; quick restock and CSV export.
- **POS Billing & Orders**: Build cart with stock enforcement, 5% GST calculation, payment mode & reference tracking, atomic stock deduction, printable receipts, email receipt fallback, and searchable/filterable order history.
- **AI Forecasting & Analytics**: Monthly KPIs, 7-day revenue/order trends, top sellers, category breakdown, 90-day revenue projection, inventory valuation, days of supply, and hybrid ML restock suggestions with 1-click restock execution.

---

## 3. Target Microservices & Standardized API Contract
- **Discovery**: `eureka-server` (`:8761`)
- **Edge Gateway**: `api-gateway` (`:8081`) — CORS, JWT validation, `X-User-Id` propagation
- **Domain Services**: `auth-service` (`:8082`), `inventory-service` (`:8083`), `order-service` (`:8084`), `analytics-service` (`:8085`)
- **ML Inference**: `ml-service` (`:5002`)
- **Standard Error Schema**:
  ```json
  {
    "timestamp": "2026-12-08T16:30:00Z",
    "status": 400,
    "error": "Bad Request",
    "message": "Validation failed",
    "path": "/api/products",
    "fieldErrors": { "selling_price": "must be greater than 0" }
  }
  ```
