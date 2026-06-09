-- =============================================================================
-- TableFlow — demo seed data
-- Idempotent: fixed UUIDs + ON CONFLICT (id) DO NOTHING, so it is safe to re-run.
-- Apply after migrations:  make db-seed
-- =============================================================================

BEGIN;

-- ---- Tenant ------------------------------------------------------------------
INSERT INTO tenants (id, name, slug, logo_url, subscription_plan, subscription_status)
VALUES (
  '11111111-1111-1111-1111-111111111111',
  'Spice Garden',
  'spice-garden',
  'https://placehold.co/200x200?text=Spice+Garden',
  'growth',
  'active'
)
ON CONFLICT (id) DO NOTHING;

-- ---- Outlet ------------------------------------------------------------------
INSERT INTO outlets (id, tenant_id, name, address, city, opening_time, closing_time, gstin)
VALUES (
  '22222222-2222-2222-2222-222222222222',
  '11111111-1111-1111-1111-111111111111',
  'Koramangala',
  '80 Feet Road, 4th Block, Koramangala',
  'Bangalore',
  '11:00',
  '23:00',
  '29ABCDE1234F1Z5'
)
ON CONFLICT (id) DO NOTHING;

-- ---- Tables (6) --------------------------------------------------------------
INSERT INTO tables (id, outlet_id, table_number, section, token) VALUES
  ('d0000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', '1', 'Ground Floor', 't1x2k'),
  ('d0000000-0000-0000-0000-000000000002', '22222222-2222-2222-2222-222222222222', '2', 'Ground Floor', 't2x3m'),
  ('d0000000-0000-0000-0000-000000000003', '22222222-2222-2222-2222-222222222222', '3', 'Ground Floor', 't3x4p'),
  ('d0000000-0000-0000-0000-000000000004', '22222222-2222-2222-2222-222222222222', '4', 'Patio',        't4x5q'),
  ('d0000000-0000-0000-0000-000000000005', '22222222-2222-2222-2222-222222222222', '5', 'Patio',        't5x6r'),
  ('d0000000-0000-0000-0000-000000000006', '22222222-2222-2222-2222-222222222222', '6', 'Rooftop',      't6x7s')
ON CONFLICT (id) DO NOTHING;

-- ---- Menu categories (3) -----------------------------------------------------
INSERT INTO menu_categories (id, outlet_id, name, display_order, is_active) VALUES
  ('c0000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'Starters',    1, true),
  ('c0000000-0000-0000-0000-000000000002', '22222222-2222-2222-2222-222222222222', 'Main Course', 2, true),
  ('c0000000-0000-0000-0000-000000000003', '22222222-2222-2222-2222-222222222222', 'Drinks',      3, true)
ON CONFLICT (id) DO NOTHING;

-- ---- Menu items (8) ----------------------------------------------------------
-- price is in INR (DECIMAL).
INSERT INTO menu_items
  (id, category_id, outlet_id, name, description, price, is_veg, availability, display_order)
VALUES
  -- Starters
  ('e0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222',
   'Paneer Tikka', 'Char-grilled cottage cheese marinated in spiced yoghurt', 280.00, true, 'available', 1),
  ('e0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222',
   'Veg Samosa (2 pcs)', 'Crisp pastry stuffed with spiced potato and peas', 90.00, true, 'available', 2),
  ('e0000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222',
   'Chicken 65', 'Spicy deep-fried chicken tossed with curry leaves', 320.00, false, 'available', 3),

  -- Main Course
  ('e0000000-0000-0000-0000-000000000004', 'c0000000-0000-0000-0000-000000000002', '22222222-2222-2222-2222-222222222222',
   'Butter Chicken', 'Tandoori chicken in a rich tomato-butter gravy', 420.00, false, 'available', 1),
  ('e0000000-0000-0000-0000-000000000005', 'c0000000-0000-0000-0000-000000000002', '22222222-2222-2222-2222-222222222222',
   'Paneer Butter Masala', 'Cottage cheese in a creamy cashew-tomato gravy', 360.00, true, 'available', 2),
  ('e0000000-0000-0000-0000-000000000006', 'c0000000-0000-0000-0000-000000000002', '22222222-2222-2222-2222-222222222222',
   'Hyderabadi Chicken Biryani', 'Fragrant basmati layered with marinated chicken', 340.00, false, 'available', 3),

  -- Drinks
  ('e0000000-0000-0000-0000-000000000007', 'c0000000-0000-0000-0000-000000000003', '22222222-2222-2222-2222-222222222222',
   'Masala Chai', 'Spiced Indian milk tea', 60.00, true, 'available', 1),
  ('e0000000-0000-0000-0000-000000000008', 'c0000000-0000-0000-0000-000000000003', '22222222-2222-2222-2222-222222222222',
   'Sweet Lassi', 'Chilled sweetened yoghurt drink', 110.00, true, 'available', 2)
ON CONFLICT (id) DO NOTHING;

-- ---- Manager login (owner) --------------------------------------------------
-- email: manager@spicegarden.test   password: tableflow123
INSERT INTO managers (id, tenant_id, name, email, password_hash, role, outlet_ids)
VALUES (
  'f0000000-0000-0000-0000-000000000001',
  '11111111-1111-1111-1111-111111111111',
  'Asha Rao',
  'manager@spicegarden.test',
  '$2a$10$8Tf4HVxsX6/C7SjC497h1.cHe9S7SxMMKn/iPHzq4F1.HPdtlx4Ee',
  'owner',
  ARRAY['22222222-2222-2222-2222-222222222222']::uuid[]
)
ON CONFLICT (id) DO NOTHING;

COMMIT;
