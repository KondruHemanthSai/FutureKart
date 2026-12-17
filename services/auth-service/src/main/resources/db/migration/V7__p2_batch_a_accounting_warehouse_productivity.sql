-- P2 Batch A: Advanced Billing & Accounting, Advanced Inventory/Warehouse & Productivity

CREATE TABLE IF NOT EXISTS recurring_invoices (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  profile_name VARCHAR(150) NOT NULL,
  customer_id VARCHAR(36) NULL,
  customer_name VARCHAR(200) NOT NULL,
  frequency VARCHAR(24) NOT NULL DEFAULT 'MONTHLY', -- WEEKLY | MONTHLY | QUARTERLY | YEARLY
  next_run_date VARCHAR(20) NOT NULL,
  last_run_date VARCHAR(20) NULL,
  template_name VARCHAR(40) NOT NULL DEFAULT 'MODERN',
  supply_type VARCHAR(20) NOT NULL DEFAULT 'INTRA_STATE',
  items_json MEDIUMTEXT NOT NULL,
  subtotal DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  tax_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  total_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at VARCHAR(40) NOT NULL,
  INDEX idx_rec_inv_user_due (user_id, is_active, next_run_date),
  CONSTRAINT fk_rec_inv_user FOREIGN KEY (user_id) REFERENCES demo_users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payment_links (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  invoice_id VARCHAR(36) NOT NULL,
  invoice_number VARCHAR(60) NOT NULL,
  customer_name VARCHAR(200) NOT NULL,
  amount DECIMAL(12, 2) NOT NULL,
  link_token VARCHAR(64) NOT NULL UNIQUE,
  gateway_provider VARCHAR(40) NOT NULL DEFAULT 'RAZORPAY_SIM',
  status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE', -- ACTIVE | PAID | EXPIRED
  paid_at VARCHAR(40) NULL,
  created_at VARCHAR(40) NOT NULL,
  INDEX idx_plink_user (user_id, status),
  CONSTRAINT fk_plink_invoice FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bank_transactions (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  tx_date VARCHAR(20) NOT NULL,
  description VARCHAR(255) NOT NULL,
  reference_no VARCHAR(100) NULL,
  tx_type VARCHAR(16) NOT NULL DEFAULT 'CREDIT', -- CREDIT | DEBIT
  amount DECIMAL(12, 2) NOT NULL,
  reconciled BOOLEAN NOT NULL DEFAULT FALSE,
  matched_invoice_id VARCHAR(36) NULL,
  matched_invoice_number VARCHAR(60) NULL,
  created_at VARCHAR(40) NOT NULL,
  INDEX idx_bank_tx_user (user_id, reconciled),
  CONSTRAINT fk_bank_tx_user FOREIGN KEY (user_id) REFERENCES demo_users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS expense_categories (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  name VARCHAR(100) NOT NULL,
  description VARCHAR(255) NULL,
  created_at VARCHAR(40) NOT NULL,
  UNIQUE KEY uq_exp_cat (user_id, name),
  CONSTRAINT fk_exp_cat_user FOREIGN KEY (user_id) REFERENCES demo_users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS expenses (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  category_id VARCHAR(36) NULL,
  category_name VARCHAR(100) NOT NULL DEFAULT 'General',
  title VARCHAR(200) NOT NULL,
  vendor_name VARCHAR(150) NULL,
  amount DECIMAL(12, 2) NOT NULL,
  tax_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  payment_mode VARCHAR(30) NOT NULL DEFAULT 'BANK_TRANSFER',
  reference_no VARCHAR(80) NULL,
  expense_date VARCHAR(20) NOT NULL,
  notes TEXT NULL,
  created_at VARCHAR(40) NOT NULL,
  INDEX idx_exp_user_date (user_id, expense_date),
  CONSTRAINT fk_exp_user FOREIGN KEY (user_id) REFERENCES demo_users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE invoices
  ADD COLUMN IF NOT EXISTS template_name VARCHAR(40) NOT NULL DEFAULT 'MODERN',
  ADD COLUMN IF NOT EXISTS upi_qr_payload TEXT NULL,
  ADD COLUMN IF NOT EXISTS irn_number VARCHAR(100) NULL,
  ADD COLUMN IF NOT EXISTS eway_bill_number VARCHAR(60) NULL;

-- Advanced Inventory & Warehouse tables
CREATE TABLE IF NOT EXISTS warehouse_bins (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  warehouse_id VARCHAR(36) NOT NULL,
  bin_code VARCHAR(40) NOT NULL,
  aisle VARCHAR(40) NULL,
  rack VARCHAR(40) NULL,
  product_id VARCHAR(36) NULL,
  capacity_units INT NOT NULL DEFAULT 100,
  created_at VARCHAR(40) NOT NULL,
  UNIQUE KEY uq_wh_bin (warehouse_id, bin_code),
  CONSTRAINT fk_bin_wh FOREIGN KEY (warehouse_id) REFERENCES warehouses(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS stock_transfers (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  transfer_number VARCHAR(40) NOT NULL,
  from_warehouse_id VARCHAR(36) NOT NULL,
  to_warehouse_id VARCHAR(36) NOT NULL,
  product_id VARCHAR(36) NOT NULL,
  product_name VARCHAR(200) NOT NULL,
  quantity INT NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'COMPLETED',
  notes TEXT NULL,
  created_at VARCHAR(40) NOT NULL,
  INDEX idx_trf_user (user_id),
  CONSTRAINT fk_trf_user FOREIGN KEY (user_id) REFERENCES demo_users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS inventory_adjustment_requests (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  product_id VARCHAR(36) NOT NULL,
  product_name VARCHAR(200) NOT NULL,
  warehouse_id VARCHAR(36) NULL,
  adjustment_type VARCHAR(32) NOT NULL, -- ADJUSTMENT | DAMAGED | EXPIRED | AUDIT
  quantity_delta INT NOT NULL,
  reason TEXT NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'PENDING', -- PENDING | APPROVED | REJECTED
  reviewed_by VARCHAR(150) NULL,
  reviewed_at VARCHAR(40) NULL,
  created_at VARCHAR(40) NOT NULL,
  INDEX idx_adj_req_user (user_id, status),
  CONSTRAINT fk_adj_req_prod FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Productivity: Saved Filters, Custom Fields, Attachments, Notes & Activity Timeline
CREATE TABLE IF NOT EXISTS saved_filters (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  module_name VARCHAR(40) NOT NULL,
  filter_name VARCHAR(100) NOT NULL,
  filter_json TEXT NOT NULL,
  created_at VARCHAR(40) NOT NULL,
  INDEX idx_sf_user_mod (user_id, module_name),
  CONSTRAINT fk_sf_user FOREIGN KEY (user_id) REFERENCES demo_users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS custom_fields (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  entity_type VARCHAR(40) NOT NULL, -- PRODUCT | CUSTOMER | INVOICE | ORDER
  field_key VARCHAR(60) NOT NULL,
  field_label VARCHAR(100) NOT NULL,
  field_type VARCHAR(24) NOT NULL DEFAULT 'TEXT', -- TEXT | NUMBER | DATE
  created_at VARCHAR(40) NOT NULL,
  UNIQUE KEY uq_cf_key (user_id, entity_type, field_key),
  CONSTRAINT fk_cf_user FOREIGN KEY (user_id) REFERENCES demo_users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS record_notes_attachments (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  entity_type VARCHAR(40) NOT NULL,
  entity_id VARCHAR(36) NOT NULL,
  entry_kind VARCHAR(20) NOT NULL DEFAULT 'NOTE', -- NOTE | ATTACHMENT
  title VARCHAR(200) NULL,
  content_or_data MEDIUMTEXT NOT NULL,
  created_by VARCHAR(150) NULL,
  created_at VARCHAR(40) NOT NULL,
  INDEX idx_rna_entity (user_id, entity_type, entity_id),
  CONSTRAINT fk_rna_user FOREIGN KEY (user_id) REFERENCES demo_users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS activity_logs (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  actor_email VARCHAR(255) NULL,
  module_name VARCHAR(40) NOT NULL,
  action VARCHAR(60) NOT NULL,
  entity_id VARCHAR(36) NULL,
  summary VARCHAR(255) NOT NULL,
  created_at VARCHAR(40) NOT NULL,
  INDEX idx_act_user_date (user_id, created_at),
  CONSTRAINT fk_act_user FOREIGN KEY (user_id) REFERENCES demo_users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
