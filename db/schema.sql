BEGIN;
CREATE TABLE stores (
  tenant_id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  owner_uid text UNIQUE NOT NULL,
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
  timezone text NOT NULL DEFAULT 'Asia/Karachi'
);
CREATE TABLE products (
  tenant_id text NOT NULL REFERENCES stores,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  name text NOT NULL,
  sku text NOT NULL,
  cost integer NOT NULL CHECK(cost >= 0),
  price integer NOT NULL CHECK(price >= 0),
  stock integer NOT NULL CHECK(stock >= 0),
  threshold integer NOT NULL CHECK(threshold >= 0),
  archived boolean NOT NULL DEFAULT false,
  PRIMARY KEY (tenant_id,id),
  UNIQUE (tenant_id,sku)
);
CREATE TABLE orders (
  tenant_id text NOT NULL REFERENCES stores,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  customer text NOT NULL,
  phone text NOT NULL,
  status text NOT NULL CHECK(status IN ('Paid','Pending','Cancelled')),
  total bigint NOT NULL CHECK(total >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id,id)
);
CREATE TABLE order_items (
  tenant_id text NOT NULL REFERENCES stores,
  order_id uuid NOT NULL,
  product_id uuid NOT NULL,
  name text NOT NULL,
  sku text NOT NULL,
  quantity integer NOT NULL CHECK(quantity > 0),
  cost integer NOT NULL CHECK(cost >= 0),
  price integer NOT NULL CHECK(price >= 0),
  PRIMARY KEY(tenant_id,order_id,product_id),
  FOREIGN KEY(tenant_id,order_id) REFERENCES orders,
  FOREIGN KEY(tenant_id,product_id) REFERENCES products
);
CREATE TABLE stock_logs (
  tenant_id text NOT NULL REFERENCES stores,
  id uuid DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL,
  order_id uuid,
  delta integer NOT NULL CHECK(delta <> 0),
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id,id),
  FOREIGN KEY(tenant_id,product_id) REFERENCES products,
  FOREIGN KEY(tenant_id,order_id) REFERENCES orders
);
CREATE INDEX orders_by_date ON orders(tenant_id,created_at DESC);
CREATE INDEX logs_by_date ON stock_logs(tenant_id,created_at DESC);
ALTER TABLE stores ENABLE ROW LEVEL SECURITY;
ALTER TABLE stores FORCE ROW LEVEL SECURITY;
CREATE POLICY owner_only ON stores USING (owner_uid = current_setting('stockmate.uid',true))
  WITH CHECK (owner_uid = current_setting('stockmate.uid',true));
DO $$
DECLARE table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY['products','orders','order_items','stock_logs'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',table_name);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY',table_name);
    EXECUTE format('CREATE POLICY tenant_only ON %I USING (tenant_id = current_setting(''stockmate.tenant'',true) AND EXISTS (SELECT 1 FROM stores WHERE stores.tenant_id = %I.tenant_id))',table_name,table_name);
  END LOOP;
END $$;
COMMIT;
