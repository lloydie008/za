-- ============================================================================
-- PHCorner Extension - Simple Setup (user_codes Based)
-- ============================================================================
-- This script enhances your existing user_codes table and adds minimal
-- device tracking. Voucher codes remain the only way to access the app.
-- ============================================================================

-- ============================================================================
-- STEP 1: Enhance Existing user_codes Table
-- ============================================================================

-- Add device policy columns if they don't exist
ALTER TABLE user_codes
ADD COLUMN IF NOT EXISTS device_policy TEXT DEFAULT 'unlimited' NOT NULL;

ALTER TABLE user_codes
ADD COLUMN IF NOT EXISTS max_devices INTEGER;

-- Add audit timestamp columns
ALTER TABLE user_codes
ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();

ALTER TABLE user_codes
ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- Create trigger to automatically update updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_user_codes_updated_at ON user_codes;
CREATE TRIGGER update_user_codes_updated_at
BEFORE UPDATE ON user_codes
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

-- Add check constraint for device_policy
ALTER TABLE user_codes
DROP CONSTRAINT IF EXISTS user_codes_device_policy_check;

ALTER TABLE user_codes
ADD CONSTRAINT user_codes_device_policy_check
CHECK (device_policy IN ('unlimited', 'limited', 'single'));

-- Add check constraint for max_devices
ALTER TABLE user_codes
DROP CONSTRAINT IF EXISTS user_codes_max_devices_check;

ALTER TABLE user_codes
ADD CONSTRAINT user_codes_max_devices_check
CHECK (
  (device_policy = 'unlimited' AND max_devices IS NULL) OR
  (device_policy = 'single' AND max_devices = 1) OR
  (device_policy = 'limited' AND max_devices > 1)
);

-- ============================================================================
-- STEP 2: Create voucher_devices Table for Device Tracking
-- ============================================================================

CREATE TABLE IF NOT EXISTS voucher_devices (
  id BIGSERIAL PRIMARY KEY,
  voucher_code TEXT NOT NULL,
  encrypted_install_uuid TEXT NOT NULL,
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_active BOOLEAN NOT NULL DEFAULT true,
  UNIQUE(voucher_code, encrypted_install_uuid)
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_voucher_devices_voucher_code 
  ON voucher_devices(voucher_code);

CREATE INDEX IF NOT EXISTS idx_voucher_devices_encrypted_uuid 
  ON voucher_devices(encrypted_install_uuid);

CREATE INDEX IF NOT EXISTS idx_voucher_devices_is_active 
  ON voucher_devices(is_active);

-- ============================================================================
-- STEP 3: Create global_config Table for System Settings
-- ============================================================================

CREATE TABLE IF NOT EXISTS global_config (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  description TEXT
);

-- Insert default configuration values
INSERT INTO global_config (key, value, description)
VALUES 
  ('activation_key', 'YOUR_NETFLIX_ACTIVATION_KEY_HERE', 'Netflix activation key (shared across all users)')
ON CONFLICT (key) DO NOTHING;

INSERT INTO global_config (key, value, description)
VALUES 
  ('device_id', 'YOUR_NETFLIX_DEVICE_ID_HERE', 'Netflix device ID (shared across all users)')
ON CONFLICT (key) DO NOTHING;

-- ============================================================================
-- STEP 4: Enable Row Level Security (RLS)
-- ============================================================================

-- Enable RLS on all tables
ALTER TABLE user_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE voucher_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE global_config ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if they exist
DROP POLICY IF EXISTS "Allow public read access to user_codes" ON user_codes;
DROP POLICY IF EXISTS "Allow public read access to voucher_devices" ON voucher_devices;
DROP POLICY IF EXISTS "Allow anon insert to voucher_devices" ON voucher_devices;
DROP POLICY IF EXISTS "Allow anon update to voucher_devices" ON voucher_devices;
DROP POLICY IF EXISTS "Allow public read access to global_config" ON global_config;

-- Create new policies
CREATE POLICY "Allow public read access to user_codes"
  ON user_codes FOR SELECT USING (true);

CREATE POLICY "Allow public read access to voucher_devices"
  ON voucher_devices FOR SELECT USING (true);

CREATE POLICY "Allow anon insert to voucher_devices"
  ON voucher_devices FOR INSERT WITH CHECK (true);

CREATE POLICY "Allow anon update to voucher_devices"
  ON voucher_devices FOR UPDATE USING (true) WITH CHECK (true);

CREATE POLICY "Allow public read access to global_config"
  ON global_config FOR SELECT USING (true);

-- ============================================================================
-- STEP 5: Create Helpful Views
-- ============================================================================

-- View: Voucher Summary with Device Counts
CREATE OR REPLACE VIEW voucher_summary AS
SELECT 
  uc.code AS voucher_code,
  uc.enabled,
  uc.expires_at,
  uc.device_policy,
  uc.max_devices,
  uc.created_at,
  uc.updated_at,
  COUNT(vd.id) FILTER (WHERE vd.is_active = true) AS active_devices,
  COUNT(vd.id) AS total_devices,
  CASE 
    WHEN NOT uc.enabled THEN 'Disabled'
    WHEN uc.expires_at IS NOT NULL AND uc.expires_at < NOW() THEN 'Expired'
    WHEN uc.device_policy = 'unlimited' THEN 'Active (Unlimited)'
    WHEN uc.device_policy = 'single' AND COUNT(vd.id) FILTER (WHERE vd.is_active = true) >= 1 THEN 'Full (1/1)'
    WHEN uc.device_policy = 'limited' AND COUNT(vd.id) FILTER (WHERE vd.is_active = true) >= uc.max_devices THEN 
      'Full (' || COUNT(vd.id) FILTER (WHERE vd.is_active = true) || '/' || uc.max_devices || ')'
    WHEN uc.device_policy = 'limited' THEN 
      'Active (' || COUNT(vd.id) FILTER (WHERE vd.is_active = true) || '/' || uc.max_devices || ')'
    ELSE 'Active'
  END AS status
FROM user_codes uc
LEFT JOIN voucher_devices vd ON uc.code = vd.voucher_code
GROUP BY uc.code, uc.enabled, uc.expires_at, uc.device_policy, uc.max_devices, uc.created_at, uc.updated_at;

-- ============================================================================
-- STEP 6: Sample Data (Optional - Remove if not needed)
-- ============================================================================

-- Uncomment the following to create sample vouchers for testing:

/*
-- Sample: Unlimited voucher
INSERT INTO user_codes (code, enabled, expires_at, device_policy, max_devices)
VALUES ('PREMIUM2026', true, '2026-12-31 23:59:59', 'unlimited', NULL)
ON CONFLICT (code) DO NOTHING;

-- Sample: Single device voucher
INSERT INTO user_codes (code, enabled, expires_at, device_policy, max_devices)
VALUES ('TRIAL2026', true, '2026-01-31 23:59:59', 'single', 1)
ON CONFLICT (code) DO NOTHING;

-- Sample: Limited (3 devices) voucher
INSERT INTO user_codes (code, enabled, expires_at, device_policy, max_devices)
VALUES ('FAMILY2026', true, '2026-12-31 23:59:59', 'limited', 3)
ON CONFLICT (code) DO NOTHING;

-- Sample: Limited (5 devices) voucher
INSERT INTO user_codes (code, enabled, expires_at, device_policy, max_devices)
VALUES ('GROUP2026', true, '2026-12-31 23:59:59', 'limited', 5)
ON CONFLICT (code) DO NOTHING;
*/

-- ============================================================================
-- VERIFICATION QUERIES
-- ============================================================================

-- Run these queries to verify the setup:

-- 1. Check user_codes structure
SELECT column_name, data_type, column_default
FROM information_schema.columns
WHERE table_name = 'user_codes'
ORDER BY ordinal_position;

-- 2. Check voucher_devices structure
SELECT column_name, data_type, column_default
FROM information_schema.columns
WHERE table_name = 'voucher_devices'
ORDER BY ordinal_position;

-- 3. Check global_config structure
SELECT column_name, data_type, column_default
FROM information_schema.columns
WHERE table_name = 'global_config'
ORDER BY ordinal_position;

-- 4. View all vouchers with status
SELECT * FROM voucher_summary;

-- 5. Check global configuration
SELECT * FROM global_config;

-- ============================================================================
-- SETUP COMPLETE!
-- ============================================================================
-- Next steps:
-- 1. Update the activation_key and device_id in global_config with your real values
-- 2. Create your voucher codes in the user_codes table
-- 3. Load the extension in Chrome and test with a voucher code
-- ============================================================================
