-- Add a configurable default GST rate (%) to outlets.
-- Receipts copy this rate at settlement time (receipts.gst_rate).

ALTER TABLE outlets
  ADD COLUMN IF NOT EXISTS gst_rate DECIMAL(4, 2) NOT NULL DEFAULT 5.00;

COMMENT ON COLUMN outlets.gst_rate IS 'Default GST rate (percent) applied to receipts for this outlet.';
