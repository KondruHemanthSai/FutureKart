# FutureKart Master Development Roadmap (P0 – P6)

This tracker records every roadmap phase and milestone so progress is verified end-to-end step by step without skipping any requirement.

## Completed Foundations
- [x] **P0 — Application Audit & Foundation (35/35)**: Backup, Flyway migrations, BCrypt auth, `@Valid` DTOs, `@RestControllerAdvice`, price-tampering protection, UI skeletons/confirm dialogs/error & empty states/pagination/sorting/accessibility.
- [x] **P1 — Core Application Functionality (193/193)**: Authentication & RBAC (13/13), Business & Branches (10/10), Customers (14/14), Suppliers (6/6), Products & Services (15/15), Inventory (13/13), Purchases (9/9), Quotations (8/8), Sales Orders (13/13), Invoices & GST Billing (29/29), Payments (17/17), Basic Logistics (19/19), Drivers & Vehicles (10/10), Basic Dashboard & Reporting (17/17).
- [x] **P2 — Essential Commercial Features (91/91 — COMPLETE)**:
  - [x] Advanced Billing & Accounting (23/23): Recurring/auto invoices, custom templates, UPI QR & payment links, gateway HMAC webhooks & auto-reconciliation, bank statement import, expenses, P&L, Cash Flow, AR/AP ageing, GST/Tally/Zoho exports, E-invoicing IRN & E-way bill payloads, bulk invoices.
  - [x] Advanced Inventory & Warehouse (11/11): Transfers, bins/aisles/racks, barcode/QR scanning, reorder rules, reservation expiry sweeps, ageing, FIFO/weighted-average valuation, physical audit approval workflow, movement audit trail.
  - [x] Advanced Logistics (16/16): Distance/weight/zone shipping charges, rate cards, delivery zones, live GPS vehicle tracking & interactive map, Haversine ETA, Nearest-Neighbor multi-stop route optimization, vehicle capacity validation, Delivery OTP verification, signature + photo POD, COD management & invoice reconciliation, delivery exceptions, 3PL courier AWB dispatch.
  - [x] Customer Portal (11/11): Customer login JWT, view/download invoices, outstanding balance, online invoice payment checkout, order history, real-time shipment tracking, public `/track` page, payment receipts, return requests, support tickets, 1–5 star delivery ratings & feedback.
  - [x] Notifications & Automation (15/15): Email/SMS/WhatsApp Business/In-App channels, invoice/payment/order/shipment triggers, `@Scheduled` & on-demand overdue payment reminders, low-stock alerts, delivery delay alerts, custom `{{var}}` templates, channel & event preferences, delivery history & failed retry queue.
  - [x] Business Productivity (15/15): Global `Ctrl+K` search, saved filters, bulk operations (`+10%` price / tax / archive / status), CSV import validation & error reports, bulk exports, custom fields, custom document numbering sequences, internal notes & attachments, cross-module activity timeline, regional languages (EN/HI/TA/TE), dark mode, `?` keyboard shortcuts.

## Active & Next Roadmap Phases (Ready to Proceed Step by Step)
- [ ] **P3 — Advanced Business & Logistics Features (63 tasks — In Progress)**:
  - [x] Dedicated Delivery Boy / Driver Portal (`/driver`, `DriverPortalController`, strict per-driver parcel isolation, GPS sharing, OTP + signature/photo POD, COD cash tracking, duty status toggle, and manager inline `Assign Driver` dispatch modal in `Logistics.tsx`).
  - [ ] Remaining Advanced Fleet Management, Advanced Logistics Operations, Enterprise Business Workflows & Real-time Data Engineering.
- [ ] **P4 — AI, Agentic AI & RAG (81 tasks)**:
  - AI Document Intelligence/OCR (12), Predictive AI & ML (16), RAG Business Assistant (16), Autonomous AI Agents (20), AI Production Engineering (17).
- [ ] **P5 — SaaS Commercialization (56 tasks)**:
  - Multi-tenant SaaS Architecture (13), Subscription & Monetization (13), Super-admin Portal (12), Customer Onboarding & Support (18).
- [ ] **P6 — Production Engineering, Cloud & Scalability (119 tasks)**:
  - Security (20), Backend Reliability (18), Testing & QA (18), Cloud Infrastructure / Docker / Terraform / K8s / Helm (21), CI/CD & DevSecOps (16), Observability & Monitoring (16), Backup & DR (10).
