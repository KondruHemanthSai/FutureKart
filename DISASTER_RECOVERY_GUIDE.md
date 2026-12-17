# Disaster Recovery Guide (Initial)

## Current evidence

A SQL dump exists at `backups/futurekart_backup_20261208_220040.sql`. The repository does not establish encryption, retention policy, automated schedule, point-in-time recovery, off-site copy, or successful restoration.

## Minimum operational procedure before launch

1. Create an encrypted database backup and a separate encrypted copy of private uploaded documents.
2. Store backups in a separate account/region with restricted access and retention/versioning.
3. Record the backup timestamp, database migration version, application release, and checksum.
4. Restore into an isolated database; run Flyway validation, row-count checks, and financial/inventory reconciliation.
5. Exercise application startup and critical order → invoice → payment → shipment workflows against the restored copy.
6. Record recovery time and recovery point achieved, issues, and owner sign-off.
7. Repeat on a schedule; do not call backup protection verified until restore tests pass.

## Recovery risks

No verified restore run, backup encryption evidence, uploaded-file backup plan, RPO/RTO target, or failover procedure was found. Establish these before commercial operation.

## December 10 migration record

Before Flyway V12, the local MariaDB database was backed up to `backups/futurekart_before_durable_inventory_20261210_205512.sql` (887,987 bytes). Auth Flyway validated the prior migrations and applied V12 successfully. This records a backup and migration, not a restore test: isolated restore, checksum validation, row-count reconciliation, and recovery time measurement still need to be run.
