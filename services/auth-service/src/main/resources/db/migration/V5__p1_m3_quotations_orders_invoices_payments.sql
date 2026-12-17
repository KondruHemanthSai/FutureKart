-- P1 Milestone 3: Quotations, Sales Orders Lifecycle, GST Invoices/Notes, Payments & Allocations

CREATE TABLE IF NOT EXISTS quotations (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  quote_number VARCHAR(40) NOT NULL,
  customer_id VARCHAR(36) NULL,
  customer_name VARCHAR(200) NOT NULL DEFAULT 'Walk-in Customer',
  valid_until VARCHAR(20) NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'DRAFT',
  subtotal DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  discount_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  tax_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  total_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  notes TEXT NULL,
  terms_and_conditions TEXT NULL,
  share_token VARCHAR(64) NULL UNIQUE,
  converted_order_id VARCHAR(36) NULL,
  converted_invoice_id VARCHAR(36) NULL,
  created_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  UNIQUE KEY uq_quote_user_number (user_id, quote_number),
  INDEX idx_quote_user_status (user_id, status),
  CONSTRAINT fk_quote_user FOREIGN KEY (user_id) REFERENCES demo_users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS quotation_items (
  id VARCHAR(36) PRIMARY KEY,
  quotation_id VARCHAR(36) NOT NULL,
  product_id VARCHAR(36) NULL,
  product_name VARCHAR(200) NOT NULL,
  quantity INT NOT NULL,
  unit_price DECIMAL(10, 2) NOT NULL,
  discount_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  tax_rate DECIMAL(5, 2) NOT NULL DEFAULT 5.00,
  tax_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  line_total DECIMAL(12, 2) NOT NULL,
  CONSTRAINT fk_qi_quote FOREIGN KEY (quotation_id) REFERENCES quotations(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS customer_name VARCHAR(200) NULL,
  ADD COLUMN IF NOT EXISTS shipping_address TEXT NULL,
  ADD COLUMN IF NOT EXISTS discount_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS tax_mode VARCHAR(20) NOT NULL DEFAULT 'EXCLUSIVE',
  ADD COLUMN IF NOT EXISTS order_source VARCHAR(20) NOT NULL DEFAULT 'POS',
  ADD COLUMN IF NOT EXISTS quotation_id VARCHAR(36) NULL,
  ADD COLUMN IF NOT EXISTS invoice_id VARCHAR(36) NULL,
  ADD COLUMN IF NOT EXISTS shipment_status VARCHAR(30) NULL,
  ADD COLUMN IF NOT EXISTS notes TEXT NULL,
  ADD COLUMN IF NOT EXISTS status_history_json TEXT NULL;

ALTER TABLE order_items
  ADD COLUMN IF NOT EXISTS fulfilled_qty INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS discount_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS tax_rate DECIMAL(5, 2) NOT NULL DEFAULT 5.00,
  ADD COLUMN IF NOT EXISTS tax_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00;

UPDATE order_items SET fulfilled_qty = quantity WHERE fulfilled_qty = 0;

CREATE TABLE IF NOT EXISTS invoice_sequences (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  financial_year VARCHAR(20) NOT NULL,
  doc_type VARCHAR(24) NOT NULL,
  next_number INT NOT NULL DEFAULT 1,
  UNIQUE KEY uq_inv_seq (user_id, financial_year, doc_type),
  CONSTRAINT fk_inv_seq_user FOREIGN KEY (user_id) REFERENCES demo_users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS invoices (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  invoice_number VARCHAR(60) NOT NULL,
  financial_year VARCHAR(20) NOT NULL DEFAULT '2026-27',
  doc_type VARCHAR(24) NOT NULL DEFAULT 'SALES',
  parent_invoice_id VARCHAR(36) NULL,
  order_id VARCHAR(36) NULL,
  quotation_id VARCHAR(36) NULL,
  customer_id VARCHAR(36) NULL,
  customer_name VARCHAR(200) NOT NULL DEFAULT 'Walk-in Customer',
  customer_gstin VARCHAR(20) NULL,
  billing_address TEXT NULL,
  shipping_address TEXT NULL,
  place_of_supply VARCHAR(100) NULL,
  supply_type VARCHAR(20) NOT NULL DEFAULT 'INTRA_STATE',
  tax_mode VARCHAR(20) NOT NULL DEFAULT 'EXCLUSIVE',
  subtotal DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  item_discount_total DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  invoice_discount_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  cgst_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  sgst_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  igst_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  tax_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  shipping_charges DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  additional_charges DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  round_off_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  total_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  paid_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  balance_due DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  status VARCHAR(24) NOT NULL DEFAULT 'DRAFT',
  issue_date VARCHAR(40) NOT NULL,
  due_date VARCHAR(20) NULL,
  payment_terms VARCHAR(100) NULL,
  terms_and_conditions TEXT NULL,
  notes TEXT NULL,
  share_token VARCHAR(64) NULL UNIQUE,
  is_locked BOOLEAN NOT NULL DEFAULT FALSE,
  cancel_reason TEXT NULL,
  cancelled_at VARCHAR(40) NULL,
  created_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  UNIQUE KEY uq_inv_user_number (user_id, invoice_number),
  INDEX idx_inv_user_status (user_id, status),
  INDEX idx_inv_customer (customer_id),
  CONSTRAINT fk_inv_user FOREIGN KEY (user_id) REFERENCES demo_users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS invoice_items (
  id VARCHAR(36) PRIMARY KEY,
  invoice_id VARCHAR(36) NOT NULL,
  product_id VARCHAR(36) NULL,
  product_name VARCHAR(200) NOT NULL,
  hsn_sac_code VARCHAR(30) NULL,
  quantity INT NOT NULL,
  unit_price DECIMAL(10, 2) NOT NULL,
  discount_type VARCHAR(16) NOT NULL DEFAULT 'FLAT',
  discount_value DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  discount_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  tax_rate DECIMAL(5, 2) NOT NULL DEFAULT 5.00,
  tax_exempt BOOLEAN NOT NULL DEFAULT FALSE,
  taxable_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  cgst_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  sgst_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  igst_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  line_total DECIMAL(12, 2) NOT NULL,
  CONSTRAINT fk_ii_invoice FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS invoice_audit_logs (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  invoice_id VARCHAR(36) NOT NULL,
  action VARCHAR(40) NOT NULL,
  details TEXT NULL,
  created_at VARCHAR(40) NOT NULL,
  INDEX idx_inv_audit_inv (invoice_id),
  CONSTRAINT fk_inv_audit_inv FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payments (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  receipt_number VARCHAR(50) NOT NULL,
  payment_type VARCHAR(20) NOT NULL DEFAULT 'RECEIPT',
  customer_id VARCHAR(36) NULL,
  customer_name VARCHAR(200) NOT NULL DEFAULT 'Walk-in Customer',
  payment_mode VARCHAR(30) NOT NULL,
  amount DECIMAL(12, 2) NOT NULL,
  allocated_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  unallocated_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  reference_no VARCHAR(100) NULL,
  payment_date VARCHAR(40) NOT NULL,
  notes TEXT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'COMPLETED',
  created_at VARCHAR(40) NOT NULL,
  UNIQUE KEY uq_pay_receipt (user_id, receipt_number),
  INDEX idx_pay_user_customer (user_id, customer_id),
  CONSTRAINT fk_pay_user FOREIGN KEY (user_id) REFERENCES demo_users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payment_allocations (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  payment_id VARCHAR(36) NOT NULL,
  invoice_id VARCHAR(36) NOT NULL,
  invoice_number VARCHAR(60) NOT NULL,
  amount DECIMAL(12, 2) NOT NULL,
  created_at VARCHAR(40) NOT NULL,
  INDEX idx_pa_invoice (invoice_id),
  CONSTRAINT fk_pa_payment FOREIGN KEY (payment_id) REFERENCES payments(id) ON DELETE CASCADE,
  CONSTRAINT fk_pa_invoice FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
