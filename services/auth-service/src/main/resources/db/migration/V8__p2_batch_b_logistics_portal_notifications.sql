-- P2 Batch B: Advanced Logistics, Customer Portal, Notifications & Automation, Custom Document Numbering

CREATE TABLE IF NOT EXISTS delivery_zones (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  zone_code VARCHAR(32) NOT NULL,
  zone_name VARCHAR(120) NOT NULL,
  cities_csv TEXT NULL,
  base_charge DECIMAL(12, 2) NOT NULL DEFAULT 50.00,
  per_kg_charge DECIMAL(12, 2) NOT NULL DEFAULT 15.00,
  per_km_charge DECIMAL(12, 2) NOT NULL DEFAULT 3.00,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at VARCHAR(40) NOT NULL,
  UNIQUE KEY uq_zone_code (user_id, zone_code),
  INDEX idx_zones_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS shipping_rate_cards (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  card_name VARCHAR(150) NOT NULL,
  pricing_model VARCHAR(32) NOT NULL DEFAULT 'HYBRID',
  min_weight_kg DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  max_weight_kg DECIMAL(10, 2) NOT NULL DEFAULT 1000.00,
  min_distance_km DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  max_distance_km DECIMAL(10, 2) NOT NULL DEFAULT 5000.00,
  zone_code VARCHAR(32) NULL,
  flat_fee DECIMAL(12, 2) NOT NULL DEFAULT 50.00,
  per_kg_rate DECIMAL(12, 2) NOT NULL DEFAULT 15.00,
  per_km_rate DECIMAL(12, 2) NOT NULL DEFAULT 3.00,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at VARCHAR(40) NOT NULL,
  INDEX idx_rate_cards_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS vehicle_gps_logs (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  vehicle_id VARCHAR(36) NULL,
  shipment_id VARCHAR(36) NULL,
  latitude DECIMAL(10, 6) NOT NULL,
  longitude DECIMAL(10, 6) NOT NULL,
  speed_kmph DECIMAL(6, 2) NOT NULL DEFAULT 40.00,
  status_note VARCHAR(255) NULL,
  recorded_at VARCHAR(40) NOT NULL,
  INDEX idx_gps_shipment (shipment_id, recorded_at),
  INDEX idx_gps_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS delivery_exceptions (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  shipment_id VARCHAR(36) NOT NULL,
  tracking_number VARCHAR(60) NOT NULL,
  reason_code VARCHAR(50) NOT NULL,
  severity VARCHAR(20) NOT NULL DEFAULT 'MEDIUM',
  description TEXT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'OPEN',
  resolution_notes TEXT NULL,
  reported_at VARCHAR(40) NOT NULL,
  resolved_at VARCHAR(40) NULL,
  INDEX idx_exc_user_status (user_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE shipments
  ADD COLUMN IF NOT EXISTS zone_code VARCHAR(32) NULL,
  ADD COLUMN IF NOT EXISTS eta_minutes INT NULL,
  ADD COLUMN IF NOT EXISTS delivery_otp VARCHAR(12) NULL,
  ADD COLUMN IF NOT EXISTS otp_verified BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS pod_photo_url MEDIUMTEXT NULL,
  ADD COLUMN IF NOT EXISTS is_cod BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS cod_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS cod_collected BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS cod_collected_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS cod_reconciled BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS courier_partner VARCHAR(80) NULL,
  ADD COLUMN IF NOT EXISTS courier_awb VARCHAR(100) NULL,
  ADD COLUMN IF NOT EXISTS pickup_lat DECIMAL(10, 6) NULL DEFAULT 12.971600,
  ADD COLUMN IF NOT EXISTS pickup_lng DECIMAL(10, 6) NULL DEFAULT 77.594600,
  ADD COLUMN IF NOT EXISTS delivery_lat DECIMAL(10, 6) NULL DEFAULT 13.082700,
  ADD COLUMN IF NOT EXISTS delivery_lng DECIMAL(10, 6) NULL DEFAULT 80.270700,
  ADD COLUMN IF NOT EXISTS current_lat DECIMAL(10, 6) NULL DEFAULT 12.971600,
  ADD COLUMN IF NOT EXISTS current_lng DECIMAL(10, 6) NULL DEFAULT 77.594600,
  ADD COLUMN IF NOT EXISTS stop_sequence INT NULL;

CREATE TABLE IF NOT EXISTS customer_return_requests (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  customer_id VARCHAR(36) NULL,
  customer_name VARCHAR(200) NOT NULL,
  order_id VARCHAR(36) NULL,
  order_number VARCHAR(60) NULL,
  invoice_id VARCHAR(36) NULL,
  reason TEXT NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'PENDING',
  refund_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  resolution_notes TEXT NULL,
  created_at VARCHAR(40) NOT NULL,
  INDEX idx_portal_returns (user_id, customer_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS customer_support_tickets (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  customer_id VARCHAR(36) NULL,
  customer_name VARCHAR(200) NOT NULL,
  subject VARCHAR(255) NOT NULL,
  category VARCHAR(50) NOT NULL DEFAULT 'ORDER_ISSUE',
  priority VARCHAR(20) NOT NULL DEFAULT 'MEDIUM',
  message TEXT NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'OPEN',
  staff_reply TEXT NULL,
  created_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  INDEX idx_portal_tickets (user_id, customer_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS delivery_feedback (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  customer_id VARCHAR(36) NULL,
  customer_name VARCHAR(200) NOT NULL,
  shipment_id VARCHAR(36) NOT NULL,
  tracking_number VARCHAR(60) NOT NULL,
  rating INT NOT NULL DEFAULT 5,
  comment TEXT NULL,
  created_at VARCHAR(40) NOT NULL,
  INDEX idx_feedback_user (user_id, shipment_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notification_templates (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  template_code VARCHAR(60) NOT NULL,
  channel VARCHAR(20) NOT NULL DEFAULT 'EMAIL',
  subject VARCHAR(200) NOT NULL,
  body_template TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at VARCHAR(40) NOT NULL,
  INDEX idx_ntpl_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notification_preferences (
  user_id VARCHAR(36) PRIMARY KEY,
  email_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  sms_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  whatsapp_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  in_app_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  event_invoice_created BOOLEAN NOT NULL DEFAULT TRUE,
  event_payment_confirmed BOOLEAN NOT NULL DEFAULT TRUE,
  event_overdue_reminder BOOLEAN NOT NULL DEFAULT TRUE,
  event_order_confirmed BOOLEAN NOT NULL DEFAULT TRUE,
  event_shipment_status BOOLEAN NOT NULL DEFAULT TRUE,
  event_delivery_delay BOOLEAN NOT NULL DEFAULT TRUE,
  event_low_stock BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at VARCHAR(40) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notifications (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  channel VARCHAR(20) NOT NULL,
  event_type VARCHAR(50) NOT NULL,
  recipient VARCHAR(200) NOT NULL,
  title VARCHAR(255) NOT NULL,
  message TEXT NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'SENT',
  retry_count INT NOT NULL DEFAULT 0,
  max_retries INT NOT NULL DEFAULT 3,
  error_message VARCHAR(255) NULL,
  entity_type VARCHAR(40) NULL,
  entity_id VARCHAR(36) NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at VARCHAR(40) NOT NULL,
  sent_at VARCHAR(40) NULL,
  INDEX idx_notif_user_read (user_id, is_read, created_at),
  INDEX idx_notif_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS custom_doc_sequences (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  doc_type VARCHAR(40) NOT NULL,
  prefix VARCHAR(20) NOT NULL,
  separator_char VARCHAR(4) NOT NULL DEFAULT '-',
  next_number INT NOT NULL DEFAULT 1001,
  pad_digits INT NOT NULL DEFAULT 4,
  updated_at VARCHAR(40) NOT NULL,
  UNIQUE KEY uq_doc_seq (user_id, doc_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
