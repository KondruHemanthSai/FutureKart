ALTER TABLE customers ADD UNIQUE KEY uq_customers_tenant_customer (user_id, id);

CREATE TABLE customer_portal_accounts (
  tenant_id VARCHAR(36) NOT NULL,
  customer_id VARCHAR(36) NOT NULL,
  account_id VARCHAR(36) NOT NULL,
  PRIMARY KEY (tenant_id, customer_id),
  UNIQUE KEY uq_portal_account (account_id),
  CONSTRAINT fk_portal_customer FOREIGN KEY (tenant_id, customer_id) REFERENCES customers (user_id, id),
  CONSTRAINT fk_portal_account FOREIGN KEY (tenant_id, account_id) REFERENCES demo_users (tenant_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
