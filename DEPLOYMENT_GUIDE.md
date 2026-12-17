# Deployment Guide (Current State)

## Local development

1. Start the local MySQL 8.0 container using `docker compose up -d mysql`. Compose credentials and `application-dev.yml` defaults are for local development only.
2. Build services from `services/` with `mvn test` (or a targeted `mvn -pl ... test`).
3. Start services using `services/start-all.ps1`; it explicitly selects the `dev` profile. Keep this launcher off production hosts.
4. Start the frontend with `npm install` and `npm run dev`.

## Production configuration requirements

- Set `SPRING_PROFILES_ACTIVE=prod` (or a hardened deployment profile); never rely on local `dev` settings.
- Inject a unique high-entropy `JWT_SECRET` shared only among auth and gateway runtimes via a secret manager. The application fails startup if the key is missing or too weak.
- Inject a separate high-entropy `SERVICE_TRUST_TOKEN` into the gateway and all four domain services. The gateway overwrites this header on upstream calls; direct service API requests without it are rejected. Never use the local `dev` token in a deployed environment.
- Inject `SPRING_DATASOURCE_URL`, `MYSQL_USER`, and `MYSQL_PASSWORD`; use a least-privilege database account.
- Configure webhook secrets from the official provider secret store. Do not enable payment simulation.
- Configure explicit CORS origins, private service networking, HTTPS, backups, monitoring, and resource limits before launch.
- Do not expose internal service ports directly. The shared gateway token is an additional boundary; private service networking and rotated per-environment secrets remain required.
- Configure email, payment, storage, maps, and courier providers only after sandbox tests and signature verification.

## Current limitations

There are no production Dockerfiles, Terraform modules, cloud manifests, CI/CD pipeline, or tested staging/prod profile in the repository. This document is a configuration guide, not a production deployment certification.
