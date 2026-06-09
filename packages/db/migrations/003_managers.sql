-- Manager/staff accounts for the manager app (email + bcrypt password login).
-- NOTE: outlet_ids is UUID[] (outlet PKs are UUIDs in this schema), not int[].

CREATE TABLE managers (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name          VARCHAR(255) NOT NULL,
  email         VARCHAR(255) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          VARCHAR(20) NOT NULL DEFAULT 'manager'
                  CHECK (role IN ('owner', 'manager', 'staff')),
  outlet_ids    UUID[] NOT NULL DEFAULT '{}',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_managers_tenant_id ON managers (tenant_id);

COMMENT ON TABLE managers IS 'Manager/staff login accounts; outlet_ids scopes which outlets they manage.';
