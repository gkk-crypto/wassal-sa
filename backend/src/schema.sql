CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  service_type VARCHAR(40) NOT NULL CHECK (service_type IN ('store_order','parcel_delivery','special_request','merchant_solution')),
  customer_name VARCHAR(80) NOT NULL,
  customer_phone VARCHAR(20) NOT NULL,
  city VARCHAR(40) NOT NULL DEFAULT 'مكة المكرمة',
  details VARCHAR(1000) NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'awaiting_review',
  quoted_amount_halalas INTEGER CHECK (quoted_amount_halalas IS NULL OR quoted_amount_halalas >= 100),
  currency CHAR(3) NOT NULL DEFAULT 'SAR',
  payment_status VARCHAR(24) NOT NULL DEFAULT 'unpaid',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS orders_created_at_idx ON orders (created_at DESC);
CREATE INDEX IF NOT EXISTS orders_status_idx ON orders (status, payment_status);

CREATE TABLE IF NOT EXISTS payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id),
  gateway VARCHAR(24) NOT NULL DEFAULT 'moyasar',
  checkout_id VARCHAR(80) UNIQUE,
  gateway_payment_id VARCHAR(80),
  amount_halalas INTEGER NOT NULL CHECK (amount_halalas >= 100),
  currency CHAR(3) NOT NULL DEFAULT 'SAR',
  status VARCHAR(24) NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS payments_order_id_idx ON payments(order_id);
