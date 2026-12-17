-- Enforce tenant user foreign keys and widen password_hash for BCrypt
ALTER TABLE demo_users
  MODIFY COLUMN password_hash VARCHAR(128) NOT NULL;

ALTER TABLE categories
  ADD CONSTRAINT fk_categories_user FOREIGN KEY (user_id) REFERENCES demo_users(id) ON DELETE CASCADE;

ALTER TABLE products
  ADD CONSTRAINT fk_products_user FOREIGN KEY (user_id) REFERENCES demo_users(id) ON DELETE CASCADE;

ALTER TABLE orders
  ADD CONSTRAINT fk_orders_user FOREIGN KEY (user_id) REFERENCES demo_users(id) ON DELETE CASCADE;

-- Composite indexes for frequent dashboard, inventory, and ML lag queries
CREATE INDEX idx_orders_user_status_created ON orders(user_id, status, created_at);
CREATE INDEX idx_order_items_product_id ON order_items(product_id);
CREATE INDEX idx_products_user_category ON products(user_id, category_id);
