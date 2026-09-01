BEGIN;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS businesses(
 id text PRIMARY KEY, slug text UNIQUE NOT NULL, name text NOT NULL,
 status text NOT NULL DEFAULT 'PENDING', created_by text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), approved_at timestamptz, approved_by text
);
CREATE TABLE IF NOT EXISTS business_memberships(
 id text PRIMARY KEY,business_id text NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
 username text NOT NULL,email text NOT NULL DEFAULT '',role text NOT NULL,status text NOT NULL DEFAULT 'PENDING',
 created_at timestamptz NOT NULL DEFAULT now(),approved_at timestamptz,approved_by text,
 UNIQUE(business_id,username)
);
CREATE TABLE IF NOT EXISTS business_invites(
 id text PRIMARY KEY,business_id text NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
 email text NOT NULL,role text NOT NULL,token_hash text UNIQUE NOT NULL,status text NOT NULL DEFAULT 'OPEN',
 expires_at bigint NOT NULL,created_by text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),accepted_by text,accepted_at timestamptz
);

CREATE TABLE IF NOT EXISTS customers(id text PRIMARY KEY,business_id text NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,name text NOT NULL,phone text DEFAULT '',email text DEFAULT '',address text DEFAULT '',gstin text DEFAULT '',state text DEFAULT '',created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS suppliers(id text PRIMARY KEY,business_id text NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,name text NOT NULL,phone text DEFAULT '',gstin text DEFAULT '',state text DEFAULT '',created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS products(id text PRIMARY KEY,business_id text NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,name text NOT NULL,sku text DEFAULT '',hsn text DEFAULT '',unit text DEFAULT 'pcs',sale_price numeric(18,2) DEFAULT 0,purchase_price numeric(18,2) DEFAULT 0,stock numeric(18,3) DEFAULT 0,low_stock numeric(18,3) DEFAULT 5,tax_rate numeric(8,3) DEFAULT 0,created_at timestamptz NOT NULL DEFAULT now());
CREATE UNIQUE INDEX IF NOT EXISTS products_business_sku_uq ON products(business_id,sku) WHERE sku<>'';

CREATE TABLE IF NOT EXISTS invoices(id text PRIMARY KEY,business_id text NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,invoice_no text NOT NULL,customer_id text,customer_name text NOT NULL,place_of_supply text DEFAULT '',subtotal numeric(18,2) NOT NULL,cgst numeric(18,2) DEFAULT 0,sgst numeric(18,2) DEFAULT 0,igst numeric(18,2) DEFAULT 0,tax_total numeric(18,2) NOT NULL,discount numeric(18,2) DEFAULT 0,total numeric(18,2) NOT NULL,paid numeric(18,2) DEFAULT 0,status text DEFAULT 'UNPAID',payment_mode text DEFAULT 'CASH',created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(business_id,invoice_no),FOREIGN KEY(business_id,customer_id) REFERENCES customers(business_id,id));
CREATE UNIQUE INDEX IF NOT EXISTS customers_business_id_id_uq ON customers(business_id,id);
CREATE UNIQUE INDEX IF NOT EXISTS products_business_id_id_uq ON products(business_id,id);
CREATE TABLE IF NOT EXISTS invoice_items(id text PRIMARY KEY,business_id text NOT NULL,invoice_id text NOT NULL,product_id text,name text NOT NULL,hsn text DEFAULT '',qty numeric(18,3) NOT NULL,price numeric(18,2) NOT NULL,tax_rate numeric(8,3) DEFAULT 0,line_total numeric(18,2) NOT NULL,FOREIGN KEY(business_id,invoice_id) REFERENCES invoices(business_id,id) ON DELETE CASCADE,FOREIGN KEY(business_id,product_id) REFERENCES products(business_id,id));
CREATE UNIQUE INDEX IF NOT EXISTS invoices_business_id_id_uq ON invoices(business_id,id);

CREATE TABLE IF NOT EXISTS purchases(id text PRIMARY KEY,business_id text NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,purchase_no text NOT NULL,supplier_id text,supplier_name text NOT NULL,invoice_ref text DEFAULT '',subtotal numeric(18,2) NOT NULL,cgst numeric(18,2) DEFAULT 0,sgst numeric(18,2) DEFAULT 0,igst numeric(18,2) DEFAULT 0,tax_total numeric(18,2) NOT NULL,total numeric(18,2) NOT NULL,paid numeric(18,2) DEFAULT 0,status text DEFAULT 'UNPAID',created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(business_id,purchase_no),FOREIGN KEY(business_id,supplier_id) REFERENCES suppliers(business_id,id));
CREATE UNIQUE INDEX IF NOT EXISTS suppliers_business_id_id_uq ON suppliers(business_id,id);
CREATE UNIQUE INDEX IF NOT EXISTS purchases_business_id_id_uq ON purchases(business_id,id);
CREATE TABLE IF NOT EXISTS purchase_items(id text PRIMARY KEY,business_id text NOT NULL,purchase_id text NOT NULL,product_id text,name text NOT NULL,qty numeric(18,3) NOT NULL,cost numeric(18,2) NOT NULL,tax_rate numeric(8,3) DEFAULT 0,line_total numeric(18,2) NOT NULL,FOREIGN KEY(business_id,purchase_id) REFERENCES purchases(business_id,id) ON DELETE CASCADE,FOREIGN KEY(business_id,product_id) REFERENCES products(business_id,id));

CREATE TABLE IF NOT EXISTS expenses(id text PRIMARY KEY,business_id text NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,category text NOT NULL,note text DEFAULT '',amount numeric(18,2) NOT NULL,payment_mode text DEFAULT 'CASH',created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS payments(id text PRIMARY KEY,business_id text NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,party_type text DEFAULT 'CUSTOMER',party_name text DEFAULT '',reference_type text NOT NULL,reference_id text DEFAULT '',amount numeric(18,2) NOT NULL,mode text DEFAULT 'CASH',note text DEFAULT '',created_at timestamptz NOT NULL DEFAULT now(),direction text DEFAULT 'IN');

CREATE TABLE IF NOT EXISTS storefront_settings(business_id text PRIMARY KEY REFERENCES businesses(id) ON DELETE CASCADE,brand_name text NOT NULL DEFAULT '',hero_title text NOT NULL DEFAULT '',hero_subtitle text NOT NULL DEFAULT '',hero_media_url text NOT NULL DEFAULT '',accent text NOT NULL DEFAULT '#c8a96a',published boolean NOT NULL DEFAULT false,updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS storefront_products(id text PRIMARY KEY,business_id text NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,product_id text NOT NULL,title text NOT NULL DEFAULT '',description text NOT NULL DEFAULT '',image_url text NOT NULL DEFAULT '',featured boolean NOT NULL DEFAULT false,active boolean NOT NULL DEFAULT true,UNIQUE(business_id,product_id),FOREIGN KEY(business_id,product_id) REFERENCES products(business_id,id) ON DELETE CASCADE);
CREATE TABLE IF NOT EXISTS store_customers(id text PRIMARY KEY,business_id text NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,email text NOT NULL,name text NOT NULL,password_hash text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(business_id,email));
CREATE TABLE IF NOT EXISTS store_orders(id text PRIMARY KEY,business_id text NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,customer_id text NOT NULL,order_no text NOT NULL,status text NOT NULL,total numeric(18,2) NOT NULL,address text NOT NULL DEFAULT '',tracking_note text NOT NULL DEFAULT '',created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(business_id,order_no));
CREATE UNIQUE INDEX IF NOT EXISTS store_customers_business_id_id_uq ON store_customers(business_id,id);
CREATE UNIQUE INDEX IF NOT EXISTS store_orders_business_id_id_uq ON store_orders(business_id,id);
ALTER TABLE store_orders DROP CONSTRAINT IF EXISTS store_orders_customer_fk;
ALTER TABLE store_orders ADD CONSTRAINT store_orders_customer_fk FOREIGN KEY(business_id,customer_id) REFERENCES store_customers(business_id,id);
CREATE TABLE IF NOT EXISTS store_order_items(id text PRIMARY KEY,business_id text NOT NULL,order_id text NOT NULL,product_id text NOT NULL,name text NOT NULL,qty numeric(18,3) NOT NULL,price numeric(18,2) NOT NULL,line_total numeric(18,2) NOT NULL,FOREIGN KEY(business_id,order_id) REFERENCES store_orders(business_id,id) ON DELETE CASCADE,FOREIGN KEY(business_id,product_id) REFERENCES products(business_id,id));
CREATE TABLE IF NOT EXISTS store_returns(id text PRIMARY KEY,business_id text NOT NULL,order_id text NOT NULL,customer_id text NOT NULL,reason text NOT NULL,status text NOT NULL DEFAULT 'REQUESTED',created_at timestamptz NOT NULL DEFAULT now(),FOREIGN KEY(business_id,order_id) REFERENCES store_orders(business_id,id),FOREIGN KEY(business_id,customer_id) REFERENCES store_customers(business_id,id));
CREATE TABLE IF NOT EXISTS store_wallet_transactions(id text PRIMARY KEY,business_id text NOT NULL,customer_id text NOT NULL,amount numeric(18,2) NOT NULL,direction text NOT NULL,reference_type text NOT NULL,reference_id text NOT NULL DEFAULT '',note text NOT NULL DEFAULT '',created_at timestamptz NOT NULL DEFAULT now(),FOREIGN KEY(business_id,customer_id) REFERENCES store_customers(business_id,id));
CREATE TABLE IF NOT EXISTS store_carts(business_id text NOT NULL,customer_id text NOT NULL,cart_json jsonb NOT NULL DEFAULT '{}'::jsonb,updated_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(business_id,customer_id),FOREIGN KEY(business_id,customer_id) REFERENCES store_customers(business_id,id) ON DELETE CASCADE);

COMMIT;
