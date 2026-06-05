create extension if not exists "pgcrypto";

create table if not exists products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text default '',
  category text default 'T-Shirts',
  color text default '',
  price integer not null default 0,
  sale_price integer,
  status text not null default 'active' check (status in ('active', 'inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete cascade,
  image_url text not null,
  image_role text not null default 'gallery' check (image_role in ('main', 'hover', 'gallery')),
  position integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists product_sizes (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete cascade,
  size text not null,
  stock integer not null default 0,
  unique (product_id, size)
);

create table if not exists customers (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  password_hash text not null,
  status text not null default 'active' check (status in ('active', 'inactive', 'vip')),
  created_at timestamptz not null default now(),
  last_login_at timestamptz
);

create table if not exists carts (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references customers(id) on delete cascade,
  email text,
  abandoned_email_sent_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists cart_items (
  id uuid primary key default gen_random_uuid(),
  cart_id uuid not null references carts(id) on delete cascade,
  product_id uuid references products(id) on delete set null,
  product_name text not null,
  product_image text,
  size text,
  quantity integer not null default 1,
  price_snapshot integer not null default 0,
  unique (cart_id, product_id, size)
);

create table if not exists orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  customer_id uuid references customers(id) on delete set null,
  email text not null,
  status text not null default 'pending' check (status in ('pending', 'paid', 'shipped', 'delivered', 'cancelled')),
  subtotal integer not null default 0,
  shipping integer not null default 0,
  discount integer not null default 0,
  total integer not null default 0,
  payment_method text default 'manual',
  delivery jsonb default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  product_id uuid references products(id) on delete set null,
  product_name text not null,
  product_image text,
  size text,
  quantity integer not null default 1,
  price_snapshot integer not null default 0
);

create table if not exists discount_leads (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  coupon_code text not null default 'CAOS10',
  created_at timestamptz not null default now()
);

create table if not exists email_outbox (
  id uuid primary key default gen_random_uuid(),
  recipient text not null,
  subject text not null,
  body text not null,
  status text not null default 'pending' check (status in ('pending', 'sent', 'failed')),
  reason text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);

create index if not exists product_images_product_position_idx on product_images(product_id, position);
create index if not exists orders_email_idx on orders(email);
create index if not exists cart_items_cart_idx on cart_items(cart_id);
create index if not exists carts_abandoned_lookup_idx on carts(updated_at, completed_at, abandoned_email_sent_at);
