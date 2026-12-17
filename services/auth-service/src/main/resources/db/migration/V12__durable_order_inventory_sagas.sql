CREATE TABLE inventory_operations (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  idempotency_key VARCHAR(64) NOT NULL,
  operation_type VARCHAR(24) NOT NULL,
  request_hash CHAR(64) NOT NULL,
  status VARCHAR(16) NOT NULL,
  response_json LONGTEXT NULL,
  created_at DATETIME(6) NOT NULL,
  completed_at DATETIME(6) NULL,
  UNIQUE KEY uq_inventory_operation_key (user_id, idempotency_key),
  INDEX idx_inventory_operation_created (user_id, created_at),
  CONSTRAINT fk_inventory_operation_user FOREIGN KEY (user_id) REFERENCES demo_users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE order_inventory_sagas (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  idempotency_key VARCHAR(64) NOT NULL,
  operation_type VARCHAR(16) NOT NULL,
  request_hash CHAR(64) NOT NULL,
  order_id VARCHAR(36) NOT NULL,
  status VARCHAR(24) NOT NULL,
  request_json LONGTEXT NOT NULL,
  original_items_json LONGTEXT NULL,
  inventory_response_json LONGTEXT NULL,
  compensation_key VARCHAR(64) NULL,
  attempt_count INT NOT NULL DEFAULT 0,
  next_attempt_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  last_error TEXT NULL,
  created_at DATETIME(6) NOT NULL,
  updated_at DATETIME(6) NOT NULL,
  UNIQUE KEY uq_order_saga_key (user_id, idempotency_key),
  INDEX idx_order_saga_recovery (status, next_attempt_at),
  INDEX idx_order_saga_order (user_id, order_id, status),
  CONSTRAINT fk_order_saga_user FOREIGN KEY (user_id) REFERENCES demo_users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
