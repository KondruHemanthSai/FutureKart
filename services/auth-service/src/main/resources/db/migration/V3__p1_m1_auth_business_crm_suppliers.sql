-- P1 Milestone 1: RBAC, Sessions/Tokens, Business & Branches, Customers & Suppliers

ALTER TABLE demo_users
  ADD COLUMN IF NOT EXISTS tenant_id VARCHAR(36) NULL,
  ADD COLUMN IF NOT EXISTS role VARCHAR(32) NOT NULL DEFAULT 'ADMIN',
  ADD COLUMN IF NOT EXISTS branch_id VARCHAR(36) NULL,
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS email_verified_at VARCHAR(40) NULL,
  ADD COLUMN IF NOT EXISTS last_login_at VARCHAR(40) NULL;

UPDATE demo_users SET tenant_id = id WHERE tenant_id IS NULL;

CREATE INDEX idx_demo_users_tenant ON demo_users(tenant_id);

CREATE TABLE IF NOT EXISTS auth_tokens (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  token_hash VARCHAR(128) NOT NULL UNIQUE,
  token_type VARCHAR(32) NOT NULL,
  expires_at VARCHAR(40) NOT NULL,
  revoked BOOLEAN NOT NULL DEFAULT FALSE,
  user_agent VARCHAR(255) NULL,
  created_at VARCHAR(40) NOT NULL,
  INDEX idx_auth_tokens_user_type (user_id, token_type),
  CONSTRAINT fk_auth_tokens_user FOREIGN KEY (user_id) REFERENCES demo_users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS businesses (
  id VARCHAR(36) PRIMARY KEY,
  tenant_id VARCHAR(36) NOT NULL UNIQUE,
  company_name VARCHAR(200) NOT NULL,
  legal_name VARCHAR(200) NULL,
  tagline VARCHAR(255) NULL,
  logo_url MEDIUMTEXT NULL,
  brand_color VARCHAR(20) NOT NULL DEFAULT '#6366f1',
  email VARCHAR(255) NULL,
  phone VARCHAR(40) NULL,
  website VARCHAR(255) NULL,
  address_line1 VARCHAR(255) NULL,
  address_line2 VARCHAR(255) NULL,
  city VARCHAR(100) NULL,
  state VARCHAR(100) NULL,
  postal_code VARCHAR(20) NULL,
  country VARCHAR(100) NOT NULL DEFAULT 'India',
  gstin VARCHAR(20) NULL,
  pan VARCHAR(20) NULL,
  bank_account_name VARCHAR(150) NULL,
  bank_name VARCHAR(150) NULL,
  bank_account_number VARCHAR(60) NULL,
  bank_ifsc VARCHAR(30) NULL,
  upi_id VARCHAR(120) NULL,
  financial_year VARCHAR(20) NOT NULL DEFAULT '2026-27',
  fy_start_month INT NOT NULL DEFAULT 4,
  currency_code VARCHAR(10) NOT NULL DEFAULT 'INR',
  currency_symbol VARCHAR(10) NOT NULL DEFAULT '₹',
  timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
  invoice_prefix VARCHAR(20) NOT NULL DEFAULT 'FK',
  created_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  CONSTRAINT fk_businesses_tenant FOREIGN KEY (tenant_id) REFERENCES demo_users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS branches (
  id VARCHAR(36) PRIMARY KEY,
  tenant_id VARCHAR(36) NOT NULL,
  code VARCHAR(30) NOT NULL,
  name VARCHAR(150) NOT NULL,
  branch_type VARCHAR(32) NOT NULL DEFAULT 'STORE',
  phone VARCHAR(40) NULL,
  email VARCHAR(255) NULL,
  address VARCHAR(255) NULL,
  city VARCHAR(100) NULL,
  state VARCHAR(100) NULL,
  postal_code VARCHAR(20) NULL,
  gstin VARCHAR(20) NULL,
  is_headquarters BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  UNIQUE KEY uq_branches_tenant_code (tenant_id, code),
  INDEX idx_branches_tenant (tenant_id),
  CONSTRAINT fk_branches_tenant FOREIGN KEY (tenant_id) REFERENCES demo_users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_branch_permissions (
  id VARCHAR(36) PRIMARY KEY,
  tenant_id VARCHAR(36) NOT NULL,
  user_id VARCHAR(36) NOT NULL,
  branch_id VARCHAR(36) NOT NULL,
  branch_role VARCHAR(32) NOT NULL,
  permissions_json TEXT NULL,
  created_at VARCHAR(40) NOT NULL,
  UNIQUE KEY uq_user_branch (user_id, branch_id),
  CONSTRAINT fk_ubp_user FOREIGN KEY (user_id) REFERENCES demo_users(id) ON DELETE CASCADE,
  CONSTRAINT fk_ubp_branch FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS customers (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  customer_type VARCHAR(20) NOT NULL DEFAULT 'individual',
  name VARCHAR(200) NOT NULL,
  company_name VARCHAR(200) NULL,
  email VARCHAR(255) NULL,
  phone VARCHAR(40) NULL,
  alternate_phone VARCHAR(40) NULL,
  gstin VARCHAR(20) NULL,
  pan VARCHAR(20) NULL,
  tax_treatment VARCHAR(40) NOT NULL DEFAULT 'unregistered',
  state_code VARCHAR(40) NULL,
  billing_address TEXT NULL,
  shipping_address TEXT NULL,
  credit_limit DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  opening_balance DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  outstanding_balance DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  notes TEXT NULL,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  INDEX idx_customers_user_archived (user_id, is_archived),
  INDEX idx_customers_phone (user_id, phone),
  INDEX idx_customers_email (user_id, email),
  CONSTRAINT fk_customers_user FOREIGN KEY (user_id) REFERENCES demo_users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS customer_transactions (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  customer_id VARCHAR(36) NOT NULL,
  tx_type VARCHAR(32) NOT NULL,
  reference_no VARCHAR(80) NULL,
  order_id VARCHAR(36) NULL,
  debit_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  credit_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  payment_mode VARCHAR(40) NULL,
  notes TEXT NULL,
  tx_date VARCHAR(40) NOT NULL,
  created_at VARCHAR(40) NOT NULL,
  INDEX idx_cust_tx_customer (customer_id, tx_date),
  CONSTRAINT fk_cust_tx_customer FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS suppliers (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  name VARCHAR(200) NOT NULL,
  contact_person VARCHAR(150) NULL,
  email VARCHAR(255) NULL,
  phone VARCHAR(40) NULL,
  gstin VARCHAR(20) NULL,
  pan VARCHAR(20) NULL,
  payment_terms VARCHAR(100) NOT NULL DEFAULT 'Net 30',
  address TEXT NULL,
  opening_balance DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  outstanding_balance DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  notes TEXT NULL,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  INDEX idx_suppliers_user_archived (user_id, is_archived),
  CONSTRAINT fk_suppliers_user FOREIGN KEY (user_id) REFERENCES demo_users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS supplier_transactions (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  supplier_id VARCHAR(36) NOT NULL,
  tx_type VARCHAR(32) NOT NULL,
  reference_no VARCHAR(80) NULL,
  debit_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  credit_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  payment_mode VARCHAR(40) NULL,
  notes TEXT NULL,
  tx_date VARCHAR(40) NOT NULL,
  created_at VARCHAR(40) NOT NULL,
  INDEX idx_supp_tx_supplier (supplier_id, tx_date),
  CONSTRAINT fk_supp_tx_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS customer_id VARCHAR(36) NULL;
