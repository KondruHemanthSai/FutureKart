-- P1 Milestone 4: Drivers, Vehicles & Shipment Logistics Management

CREATE TABLE IF NOT EXISTS drivers (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  name VARCHAR(150) NOT NULL,
  phone VARCHAR(40) NOT NULL,
  email VARCHAR(255) NULL,
  emergency_contact VARCHAR(80) NULL,
  license_number VARCHAR(60) NOT NULL,
  license_type VARCHAR(40) NOT NULL DEFAULT 'LMV',
  license_expiry VARCHAR(20) NULL,
  availability_status VARCHAR(24) NOT NULL DEFAULT 'AVAILABLE',
  notes TEXT NULL,
  created_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  INDEX idx_drivers_user_status (user_id, availability_status),
  CONSTRAINT fk_drivers_user FOREIGN KEY (user_id) REFERENCES demo_users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS vehicles (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  registration_number VARCHAR(40) NOT NULL,
  make_model VARCHAR(120) NULL,
  vehicle_type VARCHAR(32) NOT NULL DEFAULT 'VAN',
  capacity_kg DECIMAL(10, 2) NOT NULL DEFAULT 500.00,
  capacity_volume_cbm DECIMAL(10, 2) NOT NULL DEFAULT 5.00,
  insurance_expiry VARCHAR(20) NULL,
  fitness_expiry VARCHAR(20) NULL,
  permit_expiry VARCHAR(20) NULL,
  availability_status VARCHAR(24) NOT NULL DEFAULT 'AVAILABLE',
  notes TEXT NULL,
  created_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  UNIQUE KEY uq_vehicles_user_reg (user_id, registration_number),
  INDEX idx_vehicles_user_status (user_id, availability_status),
  CONSTRAINT fk_vehicles_user FOREIGN KEY (user_id) REFERENCES demo_users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS shipments (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  tracking_number VARCHAR(50) NOT NULL UNIQUE,
  order_id VARCHAR(36) NULL,
  invoice_id VARCHAR(36) NULL,
  customer_name VARCHAR(200) NOT NULL DEFAULT 'Customer',
  pickup_address TEXT NOT NULL,
  delivery_address TEXT NOT NULL,
  package_count INT NOT NULL DEFAULT 1,
  package_weight_kg DECIMAL(10, 2) NOT NULL DEFAULT 1.00,
  package_dimensions VARCHAR(60) NULL,
  distance_km DECIMAL(10, 2) NOT NULL DEFAULT 10.00,
  shipping_charge DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  driver_id VARCHAR(36) NULL,
  driver_name VARCHAR(150) NULL,
  vehicle_id VARCHAR(36) NULL,
  vehicle_number VARCHAR(40) NULL,
  scheduled_pickup_at VARCHAR(40) NULL,
  estimated_delivery_date VARCHAR(20) NULL,
  delivered_at VARCHAR(40) NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'CREATED',
  pod_receiver_name VARCHAR(150) NULL,
  pod_notes TEXT NULL,
  pod_signature_data MEDIUMTEXT NULL,
  failure_reason TEXT NULL,
  rto_reason TEXT NULL,
  reschedule_count INT NOT NULL DEFAULT 0,
  notes TEXT NULL,
  created_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  INDEX idx_shipments_user_status (user_id, status),
  INDEX idx_shipments_driver (driver_id),
  INDEX idx_shipments_vehicle (vehicle_id),
  CONSTRAINT fk_shipments_user FOREIGN KEY (user_id) REFERENCES demo_users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS shipment_items (
  id VARCHAR(36) PRIMARY KEY,
  shipment_id VARCHAR(36) NOT NULL,
  order_item_id VARCHAR(36) NULL,
  product_id VARCHAR(36) NULL,
  product_name VARCHAR(200) NOT NULL,
  quantity INT NOT NULL,
  CONSTRAINT fk_si_shipment FOREIGN KEY (shipment_id) REFERENCES shipments(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS shipment_history (
  id VARCHAR(36) PRIMARY KEY,
  shipment_id VARCHAR(36) NOT NULL,
  status VARCHAR(30) NOT NULL,
  location VARCHAR(150) NULL,
  notes TEXT NULL,
  created_at VARCHAR(40) NOT NULL,
  INDEX idx_sh_shipment (shipment_id),
  CONSTRAINT fk_sh_shipment FOREIGN KEY (shipment_id) REFERENCES shipments(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
