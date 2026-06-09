-- =============================================================================
-- TableFlow — initial schema
-- Multi-tenant restaurant QR ordering SaaS.
-- Hierarchy: tenant -> outlet -> (tables, menu, guests, sessions, orders, receipts)
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Sets NEW.updated_at = now() on UPDATE; attached to tables that track updates.
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- -----------------------------------------------------------------------------
-- tenants — the restaurant clients (brands) subscribing to TableFlow
-- -----------------------------------------------------------------------------
CREATE TABLE tenants (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name                VARCHAR(255) NOT NULL,
  slug                VARCHAR(255) NOT NULL UNIQUE,
  logo_url            TEXT,
  subscription_plan   VARCHAR(20) NOT NULL DEFAULT 'starter',
  subscription_status VARCHAR(20) NOT NULL DEFAULT 'active',
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
COMMENT ON TABLE tenants IS 'Restaurant client/brand accounts subscribing to TableFlow.';

-- -----------------------------------------------------------------------------
-- outlets — each physical location belonging to a tenant
-- -----------------------------------------------------------------------------
CREATE TABLE outlets (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name          VARCHAR(255) NOT NULL,
  address       TEXT,
  city          VARCHAR(120),
  opening_time  TIME,
  closing_time  TIME,
  gstin         VARCHAR(15),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
COMMENT ON TABLE outlets IS 'Physical restaurant locations belonging to a tenant.';

-- -----------------------------------------------------------------------------
-- tables — physical dining tables; QR codes resolve to a table via its token
-- -----------------------------------------------------------------------------
CREATE TABLE tables (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  outlet_id     UUID NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
  table_number  VARCHAR(20) NOT NULL,
  section       VARCHAR(120),
  token         VARCHAR(12) NOT NULL UNIQUE,
  needs_reprint BOOLEAN NOT NULL DEFAULT false,
  is_active     BOOLEAN NOT NULL DEFAULT true,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
COMMENT ON TABLE tables IS 'Physical dining tables; QR codes encode the unique token.';

-- -----------------------------------------------------------------------------
-- menu_categories — menu grouping within an outlet
-- -----------------------------------------------------------------------------
CREATE TABLE menu_categories (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  outlet_id     UUID NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
  name          VARCHAR(255) NOT NULL,
  display_order INTEGER NOT NULL DEFAULT 0,
  is_active     BOOLEAN NOT NULL DEFAULT true
);
COMMENT ON TABLE menu_categories IS 'Menu categories that group menu items within an outlet.';

-- -----------------------------------------------------------------------------
-- menu_items — individual orderable items
-- -----------------------------------------------------------------------------
CREATE TABLE menu_items (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id        UUID NOT NULL REFERENCES menu_categories(id) ON DELETE CASCADE,
  outlet_id          UUID NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
  name               VARCHAR(255) NOT NULL,
  description        TEXT,
  price              DECIMAL(10, 2) NOT NULL DEFAULT 0,
  image_url          TEXT,
  is_veg             BOOLEAN,
  availability       VARCHAR(20) NOT NULL DEFAULT 'available'
                       CHECK (availability IN ('available', 'out_of_stock', 'limited', 'scheduled_off', 'hidden')),
  quantity_remaining INTEGER,
  available_from     TIME,
  available_until    TIME,
  display_order      INTEGER NOT NULL DEFAULT 0,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
COMMENT ON TABLE menu_items IS 'Orderable menu items, with availability state and scheduling windows.';

-- -----------------------------------------------------------------------------
-- guests — diners (lightweight CRM), identified per outlet
-- -----------------------------------------------------------------------------
CREATE TABLE guests (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  outlet_id       UUID NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
  name            VARCHAR(255),
  phone           VARCHAR(15),
  email           VARCHAR(255),
  visit_count     INTEGER NOT NULL DEFAULT 1,
  total_spend     DECIMAL(10, 2) NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_visited_at TIMESTAMPTZ
);
COMMENT ON TABLE guests IS 'Diners captured per outlet, with visit and spend aggregates.';

-- -----------------------------------------------------------------------------
-- sessions — a table occupancy / dining session
-- -----------------------------------------------------------------------------
CREATE TABLE sessions (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  table_id    UUID NOT NULL REFERENCES tables(id) ON DELETE CASCADE,
  guest_id    UUID REFERENCES guests(id) ON DELETE SET NULL,
  outlet_id   UUID NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
  party_size  INTEGER,
  status      VARCHAR(20) NOT NULL DEFAULT 'active'
                CHECK (status IN ('active', 'ordering', 'eating', 'bill_requested', 'paid', 'closed')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at   TIMESTAMPTZ
);
COMMENT ON TABLE sessions IS 'A table occupancy session, from seating through payment/close.';

-- -----------------------------------------------------------------------------
-- orders — a round of ordering within a session
-- -----------------------------------------------------------------------------
CREATE TABLE orders (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id   UUID NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  outlet_id    UUID NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
  round_number INTEGER NOT NULL DEFAULT 1,
  status       VARCHAR(20) NOT NULL DEFAULT 'pending'
                 CHECK (status IN ('pending', 'accepted', 'preparing', 'ready', 'delivered', 'cancelled')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
COMMENT ON TABLE orders IS 'An ordering round within a session; kitchen ticket lifecycle.';

CREATE TRIGGER orders_set_updated_at
  BEFORE UPDATE ON orders
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- -----------------------------------------------------------------------------
-- order_items — line items within an order
-- -----------------------------------------------------------------------------
CREATE TABLE order_items (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id     UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  menu_item_id UUID NOT NULL REFERENCES menu_items(id),
  quantity     INTEGER NOT NULL DEFAULT 1,
  unit_price   DECIMAL(10, 2) NOT NULL DEFAULT 0,
  notes        VARCHAR(200),
  status       VARCHAR(20) NOT NULL DEFAULT 'pending'
);
COMMENT ON TABLE order_items IS 'Individual line items belonging to an order.';

-- -----------------------------------------------------------------------------
-- receipts — finalized bill for a session
-- -----------------------------------------------------------------------------
CREATE TABLE receipts (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id     UUID NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  outlet_id      UUID NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
  subtotal       DECIMAL(10, 2) NOT NULL DEFAULT 0,
  gst_rate       DECIMAL(4, 2) NOT NULL DEFAULT 0,
  gst_amount     DECIMAL(10, 2) NOT NULL DEFAULT 0,
  total          DECIMAL(10, 2) NOT NULL DEFAULT 0,
  payment_method VARCHAR(20),
  email_sent     BOOLEAN NOT NULL DEFAULT false,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
COMMENT ON TABLE receipts IS 'Finalized bill/receipt for a session, including GST breakdown.';

-- =============================================================================
-- Indexes
-- =============================================================================

-- Foreign-key indexes
CREATE INDEX idx_outlets_tenant_id          ON outlets (tenant_id);
CREATE INDEX idx_tables_outlet_id           ON tables (outlet_id);
CREATE INDEX idx_menu_categories_outlet_id  ON menu_categories (outlet_id);
CREATE INDEX idx_menu_items_category_id     ON menu_items (category_id);
CREATE INDEX idx_menu_items_outlet_id       ON menu_items (outlet_id);
CREATE INDEX idx_guests_outlet_id           ON guests (outlet_id);
CREATE INDEX idx_sessions_table_id          ON sessions (table_id);
CREATE INDEX idx_sessions_guest_id          ON sessions (guest_id);
CREATE INDEX idx_orders_session_id          ON orders (session_id);
CREATE INDEX idx_order_items_order_id       ON order_items (order_id);
CREATE INDEX idx_order_items_menu_item_id   ON order_items (menu_item_id);
CREATE INDEX idx_receipts_session_id        ON receipts (session_id);
CREATE INDEX idx_receipts_outlet_id         ON receipts (outlet_id);

-- Composite (outlet_id, status) indexes for the hot dashboard queries.
-- These also cover lookups filtered by outlet_id alone (leftmost prefix).
CREATE INDEX idx_orders_outlet_status   ON orders (outlet_id, status);
CREATE INDEX idx_sessions_outlet_status ON sessions (outlet_id, status);
