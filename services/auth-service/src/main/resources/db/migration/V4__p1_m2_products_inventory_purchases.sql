-- P1 Milestone 2: Products/Services v2, Warehouses, Stock Movements, Batches, Reservations & Purchases

ALTER TABLE categories
  ADD COLUMN IF NOT EXISTS parent_id VARCHAR(36) NULL;

ALTER TABLE products
  ADD COLUMN IF NOT EXISTS subcategory_id VARCHAR(36) NULL,
  ADD COLUMN IF NOT EXISTS item_type VARCHAR(20) NOT NULL DEFAULT 'product',
  ADD COLUMN IF NOT EXISTS hsn_sac_code VARCHAR(30) NULL,
  ADD COLUMN IF NOT EXISTS image_url MEDIUMTEXT NULL,
  ADD COLUMN IF NOT EXISTS unit VARCHAR(30) NOT NULL DEFAULT 'pcs',
  ADD COLUMN IF NOT EXISTS wholesale_price DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS tax_rate DECIMAL(5, 2) NOT NULL DEFAULT 5.00,
  ADD COLUMN IF NOT EXISTS tax_exempt BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS variants_json TEXT NULL,
  ADD COLUMN IF NOT EXISTS availability_status VARCHAR(24) NOT NULL DEFAULT 'available',
  ADD COLUMN IF NOT EXISTS barcode VARCHAR(80) NULL,
  ADD COLUMN IF NOT EXISTS opening_stock INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS reserved_quantity INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT FALSE;

UPDATE products SET barcode = CONCAT('FK-', UPPER(REPLACE(sku, ' ', ''))) WHERE barcode IS NULL;
UPDATE products SET opening_stock = stock_quantity WHERE opening_stock = 0 AND stock_quantity > 0;

CREATE TABLE IF NOT EXISTS warehouses (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  code VARCHAR(30) NOT NULL,
  name VARCHAR(150) NOT NULL,
  address VARCHAR(255) NULL,
  city VARCHAR(100) NULL,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at VARCHAR(40) NOT NULL,
  UNIQUE KEY uq_warehouses_user_code (user_id, code),
  INDEX idx_warehouses_user (user_id),
  CONSTRAINT fk_warehouses_user FOREIGN KEY (user_id) REFERENCES demo_users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS warehouse_stock (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  warehouse_id VARCHAR(36) NOT NULL,
  product_id VARCHAR(36) NOT NULL,
  quantity INT NOT NULL DEFAULT 0,
  reserved_quantity INT NOT NULL DEFAULT 0,
  updated_at VARCHAR(40) NOT NULL,
  UNIQUE KEY uq_ws_warehouse_product (warehouse_id, product_id),
  INDEX idx_ws_product (product_id),
  CONSTRAINT fk_ws_warehouse FOREIGN KEY (warehouse_id) REFERENCES warehouses(id) ON DELETE CASCADE,
  CONSTRAINT fk_ws_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS product_batches (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  product_id VARCHAR(36) NOT NULL,
  warehouse_id VARCHAR(36) NULL,
  batch_number VARCHAR(60) NOT NULL,
  mfg_date VARCHAR(20) NULL,
  expiry_date VARCHAR(20) NULL,
  quantity INT NOT NULL DEFAULT 0,
  damaged_quantity INT NOT NULL DEFAULT 0,
  expired_quantity INT NOT NULL DEFAULT 0,
  cost_price DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  created_at VARCHAR(40) NOT NULL,
  INDEX idx_batches_product (product_id),
  INDEX idx_batches_expiry (user_id, expiry_date),
  CONSTRAINT fk_batches_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS stock_movements (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  product_id VARCHAR(36) NOT NULL,
  warehouse_id VARCHAR(36) NULL,
  batch_id VARCHAR(36) NULL,
  movement_type VARCHAR(32) NOT NULL,
  quantity_delta INT NOT NULL,
  balance_after INT NOT NULL,
  unit_cost DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  reference_type VARCHAR(40) NULL,
  reference_no VARCHAR(80) NULL,
  notes TEXT NULL,
  created_at VARCHAR(40) NOT NULL,
  INDEX idx_movements_user_date (user_id, created_at),
  INDEX idx_movements_product (product_id, created_at),
  CONSTRAINT fk_movements_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS stock_reservations (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  product_id VARCHAR(36) NOT NULL,
  warehouse_id VARCHAR(36) NULL,
  quantity INT NOT NULL,
  reference_no VARCHAR(80) NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE',
  expires_at VARCHAR(40) NOT NULL,
  created_at VARCHAR(40) NOT NULL,
  INDEX idx_res_user_status (user_id, status),
  CONSTRAINT fk_res_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS purchase_orders (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  po_number VARCHAR(40) NOT NULL,
  supplier_id VARCHAR(36) NOT NULL,
  supplier_name VARCHAR(200) NOT NULL,
  warehouse_id VARCHAR(36) NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'DRAFT',
  expected_date VARCHAR(20) NULL,
  subtotal DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  tax_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  total_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  notes TEXT NULL,
  approved_at VARCHAR(40) NULL,
  created_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  UNIQUE KEY uq_po_user_number (user_id, po_number),
  INDEX idx_po_user_status (user_id, status),
  CONSTRAINT fk_po_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS purchase_order_items (
  id VARCHAR(36) PRIMARY KEY,
  po_id VARCHAR(36) NOT NULL,
  product_id VARCHAR(36) NOT NULL,
  product_name VARCHAR(200) NOT NULL,
  ordered_qty INT NOT NULL,
  received_qty INT NOT NULL DEFAULT 0,
  unit_cost DECIMAL(10, 2) NOT NULL,
  tax_rate DECIMAL(5, 2) NOT NULL DEFAULT 5.00,
  line_total DECIMAL(12, 2) NOT NULL,
  CONSTRAINT fk_poi_po FOREIGN KEY (po_id) REFERENCES purchase_orders(id) ON DELETE CASCADE,
  CONSTRAINT fk_poi_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS goods_received_notes (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  grn_number VARCHAR(40) NOT NULL,
  po_id VARCHAR(36) NOT NULL,
  warehouse_id VARCHAR(36) NULL,
  supplier_id VARCHAR(36) NOT NULL,
  notes TEXT NULL,
  received_at VARCHAR(40) NOT NULL,
  created_at VARCHAR(40) NOT NULL,
  CONSTRAINT fk_grn_po FOREIGN KEY (po_id) REFERENCES purchase_orders(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS grn_items (
  id VARCHAR(36) PRIMARY KEY,
  grn_id VARCHAR(36) NOT NULL,
  po_item_id VARCHAR(36) NOT NULL,
  product_id VARCHAR(36) NOT NULL,
  product_name VARCHAR(200) NOT NULL,
  received_qty INT NOT NULL,
  batch_number VARCHAR(60) NULL,
  expiry_date VARCHAR(20) NULL,
  unit_cost DECIMAL(10, 2) NOT NULL,
  CONSTRAINT fk_grni_grn FOREIGN KEY (grn_id) REFERENCES goods_received_notes(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS purchase_invoices (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  invoice_number VARCHAR(50) NOT NULL,
  po_id VARCHAR(36) NULL,
  grn_id VARCHAR(36) NULL,
  supplier_id VARCHAR(36) NOT NULL,
  supplier_name VARCHAR(200) NOT NULL,
  subtotal DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  tax_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  total_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  paid_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  status VARCHAR(24) NOT NULL DEFAULT 'UNPAID',
  invoice_date VARCHAR(40) NOT NULL,
  due_date VARCHAR(20) NULL,
  notes TEXT NULL,
  created_at VARCHAR(40) NOT NULL,
  INDEX idx_pinv_user (user_id, status),
  CONSTRAINT fk_pinv_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS purchase_returns (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  return_number VARCHAR(50) NOT NULL,
  po_id VARCHAR(36) NULL,
  supplier_id VARCHAR(36) NOT NULL,
  supplier_name VARCHAR(200) NOT NULL,
  warehouse_id VARCHAR(36) NULL,
  product_id VARCHAR(36) NOT NULL,
  product_name VARCHAR(200) NOT NULL,
  quantity INT NOT NULL,
  unit_cost DECIMAL(10, 2) NOT NULL,
  total_amount DECIMAL(12, 2) NOT NULL,
  reason TEXT NULL,
  created_at VARCHAR(40) NOT NULL,
  INDEX idx_pret_user (user_id),
  CONSTRAINT fk_pret_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
