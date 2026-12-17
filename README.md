# FutureKart

FutureKart is an AI-powered inventory forecasting, POS billing, and business analytics platform built with a **React/TypeScript** frontend and a **Spring Boot Microservices + REST API** architecture backed by **MySQL 8.0** and a lightweight Python ML inference microservice.

## Microservices Architecture
```text
React Frontend (Vite :8080 / Vercel)
        │
        ▼  REST + JWT
Spring Cloud API Gateway (:8081) ◄──► Eureka Service Registry (:8761)
   ├── auth-service (:8082)        ──► MySQL (:3306)  [JWT auth, users, profiles]
   ├── inventory-service (:8083)   ──► MySQL (:3306)  [Categories, products, stock deduction]
   ├── order-service (:8084)       ──► MySQL (:3306) + inventory-service REST [Billing, orders, email]
   └── analytics-service (:8085)   ──► MySQL (:3306) + ml-service (:5002) [KPIs, forecasts, lags]
                                              │
                                              ▼
                                 ml-service (Python :5002) [scikit-learn .pkl inference]
```

## Project Structure
```text
FutureKart-main/
├── services/                        # Spring Boot multi-module Maven project + ML microservice
│   ├── pom.xml                      # Parent POM (Spring Boot 3.4.3 / Spring Cloud 2024.0.0 / Java 21)
│   ├── service-security/            # Shared gateway-only API boundary filter
│   ├── eureka-server/               # Service registry (:8761)
│   ├── api-gateway/                 # Spring Cloud Gateway + JWT/RBAC filters + CORS (:8081)
│   ├── auth-service/                # Authentication & user profiles (:8082)
│   ├── inventory-service/           # Products & categories CRUD + stock deduction (:8083)
│   ├── order-service/               # POS orders, billing, REST stock call, SMTP email (:8084)
│   ├── analytics-service/           # Dashboard KPIs, performance, hybrid ML forecasts (:8085)
│   ├── ml-service/                  # Lightweight Python .pkl inference service (:5002)
│   └── schema.sql                   # Standalone MySQL 8.0 DDL
├── docs/email-templates/            # Reference EmailJS HTML templates
├── public/                          # Static frontend assets
├── src/                             # React + TypeScript SPA
├── docker-compose.yml               # Local MySQL 8.0 container
├── vercel.json                      # Vercel SPA rewrite configuration
└── .env.example                     # Frontend environment template
```

## Running Locally
On the configured Windows development machine, use the unified launcher after building the service JARs and installing the ML service dependencies:

```powershell
.\start-futurekart.ps1
```

Open `http://localhost:8080/`. The launcher starts local services with the explicit `dev` profile. Stop the stack with `.\stop-futurekart.ps1`.

For manual setup:
1. **Start MySQL** (`127.0.0.1:3306`, DB `futurekart`)
2. **Start ML Service (`:5002`)**: `python services/ml-service/app.py`
3. **Build & Run Spring Boot Microservices**:
   ```bash
   cd services
   mvn clean package -DskipTests
   ```
   Start in order: `eureka-server` (`8761`) → `auth-service` (`8082`), `inventory-service` (`8083`), `order-service` (`8084`), `analytics-service` (`8085`) → `api-gateway` (`8081`).
4. **Start Frontend (`:8080`)**:
   ```bash
   npm install
   npm run dev
   ```

## Local Development Demo Credentials

These seeded credentials are for local development only and are disabled in production builds. Never reuse them in a deployed environment.

- **Email**: `demo@futurekart.com`
- **Password**: `Demo@1234`
