ALTER TABLE demo_users ADD UNIQUE KEY uq_demo_users_tenant_account (tenant_id, id);
ALTER TABLE vehicles ADD UNIQUE KEY uq_vehicles_tenant_vehicle (user_id, id);

ALTER TABLE drivers
  ADD COLUMN account_id VARCHAR(36) NULL,
  ADD COLUMN assigned_vehicle_id VARCHAR(36) NULL,
  ADD UNIQUE KEY uq_driver_tenant_account (user_id, account_id),
  ADD UNIQUE KEY uq_driver_tenant_vehicle (user_id, assigned_vehicle_id),
  ADD CONSTRAINT fk_driver_tenant_account FOREIGN KEY (user_id, account_id) REFERENCES demo_users (tenant_id, id),
  ADD CONSTRAINT fk_driver_tenant_vehicle FOREIGN KEY (user_id, assigned_vehicle_id) REFERENCES vehicles (user_id, id);
