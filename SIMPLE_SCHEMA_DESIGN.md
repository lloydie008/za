# Simplified Schema Design - user_codes Only

## 🎯 Goal
Keep your existing `user_codes` table as the single source of truth. Voucher codes are the only way to access the app. Add minimal device tracking.

---

## 📊 Database Structure

### Table 1: `user_codes` (YOUR EXISTING TABLE - ENHANCED)

```sql
user_codes
├── code (text, PRIMARY KEY) ← Voucher code (e.g., "PREMIUM2026")
├── enabled (boolean) ← Is this voucher active?
├── expires_at (timestamptz) ← When does it expire?
├── device_policy (text) ← "unlimited", "limited", or "single"
├── max_devices (integer) ← Max devices (NULL = unlimited)
├── created_at (timestamptz) ← NEW: When was this voucher created?
└── updated_at (timestamptz) ← NEW: When was it last modified?
```

**What we add**: Just 2 timestamp columns for tracking.

### Table 2: `voucher_devices` (MINIMAL DEVICE TRACKING)

```sql
voucher_devices
├── id (bigserial, PRIMARY KEY)
├── voucher_code (text) ← Links to user_codes.code
├── encrypted_install_uuid (text) ← Encrypted device ID
├── first_seen_at (timestamptz) ← When device first activated
├── last_seen_at (timestamptz) ← When device last used
├── is_active (boolean) ← Can this device still use the voucher?
└── UNIQUE(voucher_code, encrypted_install_uuid)
```

**Purpose**: Track which devices have activated each voucher code.

### Table 3: `global_config` (SYSTEM SETTINGS)

```sql
global_config
├── key (text, PRIMARY KEY) ← Setting name
├── value (text) ← Setting value
└── description (text) ← What this setting does
```

**Purpose**: Store Netflix credentials centrally.

---

## 🔄 How It Works

### Step 1: User Enters Voucher Code
```
User types: "PREMIUM2026"
```

### Step 2: System Checks `user_codes`
```sql
SELECT * FROM user_codes WHERE code = 'PREMIUM2026';
```

**Checks:**
- ✅ Does voucher exist?
- ✅ Is `enabled = true`?
- ✅ Is `expires_at` in the future (or NULL)?

### Step 3: System Checks Device Limit
```sql
-- Get device policy
device_policy = "limited"
max_devices = 3

-- Count existing devices
SELECT COUNT(*) FROM voucher_devices 
WHERE voucher_code = 'PREMIUM2026' AND is_active = true;
-- Result: 2 devices

-- Check if current device is already registered
SELECT * FROM voucher_devices 
WHERE voucher_code = 'PREMIUM2026' 
AND encrypted_install_uuid = 'abc123...';
```

**Logic:**
- If device already registered → ✅ Allow (update last_seen_at)
- If device_policy = "unlimited" → ✅ Allow
- If device count < max_devices → ✅ Allow (register new device)
- If device count >= max_devices → ❌ Deny

### Step 4: Fetch Netflix Credentials
```sql
SELECT value FROM global_config WHERE key = 'activation_key';
SELECT value FROM global_config WHERE key = 'device_id';
```

### Step 5: Activate Extension
Pass the real Netflix credentials to the obfuscated code.

---

## 📝 Example Voucher Configurations

### Unlimited Access Voucher
```sql
INSERT INTO user_codes (code, enabled, expires_at, device_policy, max_devices)
VALUES ('PREMIUM2026', true, '2026-12-31 23:59:59', 'unlimited', NULL);
```
**Result**: Any number of devices can use this code.

### Single Device Voucher
```sql
INSERT INTO user_codes (code, enabled, expires_at, device_policy, max_devices)
VALUES ('TRIAL2026', true, '2026-01-31 23:59:59', 'single', 1);
```
**Result**: Only 1 device can use this code.

### Family (3 Devices) Voucher
```sql
INSERT INTO user_codes (code, enabled, expires_at, device_policy, max_devices)
VALUES ('FAMILY2026', true, '2026-12-31 23:59:59', 'limited', 3);
```
**Result**: Up to 3 devices can use this code.

### Lifetime Unlimited Voucher
```sql
INSERT INTO user_codes (code, enabled, expires_at, device_policy, max_devices)
VALUES ('LIFETIME2026', true, NULL, 'unlimited', NULL);
```
**Result**: Never expires, unlimited devices.

---

## 🔍 Monitoring

### View All Vouchers with Device Count
```sql
SELECT 
  uc.code,
  uc.enabled,
  uc.expires_at,
  uc.device_policy,
  uc.max_devices,
  COUNT(vd.id) AS registered_devices,
  CASE 
    WHEN NOT uc.enabled THEN 'Disabled'
    WHEN uc.expires_at IS NOT NULL AND uc.expires_at < NOW() THEN 'Expired'
    WHEN uc.device_policy = 'unlimited' THEN 'Active (Unlimited)'
    WHEN COUNT(vd.id) >= uc.max_devices THEN 'Full'
    ELSE 'Active'
  END AS status
FROM user_codes uc
LEFT JOIN voucher_devices vd ON uc.code = vd.voucher_code AND vd.is_active = true
GROUP BY uc.code, uc.enabled, uc.expires_at, uc.device_policy, uc.max_devices
ORDER BY uc.code;
```

### View Devices for a Specific Voucher
```sql
SELECT 
  voucher_code,
  encrypted_install_uuid,
  first_seen_at,
  last_seen_at,
  is_active
FROM voucher_devices
WHERE voucher_code = 'PREMIUM2026'
ORDER BY last_seen_at DESC;
```

### Disable a Device
```sql
UPDATE voucher_devices
SET is_active = false
WHERE voucher_code = 'PREMIUM2026'
AND encrypted_install_uuid = 'abc123...';
```

### Disable a Voucher
```sql
UPDATE user_codes
SET enabled = false
WHERE code = 'PREMIUM2026';
```

---

## ✅ What Changes in Your Existing Setup

### Your Existing `user_codes` Table
**Before:**
```sql
user_codes
├── code
├── enabled
├── expires_at
├── device_policy (may not exist)
└── max_devices (may not exist)
```

**After:**
```sql
user_codes
├── code
├── enabled
├── expires_at
├── device_policy (added if missing, default 'unlimited')
├── max_devices (added if missing, default NULL)
├── created_at (NEW)
└── updated_at (NEW)
```

**Impact**: Your existing vouchers get `device_policy='unlimited'` automatically, so they work exactly as before!

### New Tables
- `voucher_devices` - Tracks device activations
- `global_config` - Stores Netflix credentials

---

## 🎯 Summary

**Access Method**: Voucher code only (from `user_codes` table)

**Device Tracking**: Minimal `voucher_devices` table

**Policy Types**: 
- `unlimited` - Any number of devices
- `limited` - Up to `max_devices` devices
- `single` - Only 1 device

**Existing Vouchers**: Automatically set to `unlimited` policy

**Changes to user_codes**: Only add 2 timestamp columns

**New Tables**: 2 (voucher_devices, global_config)

**Complexity**: Minimal

**Backward Compatible**: Yes, existing vouchers continue to work

---

This is the simplest possible design that keeps your `user_codes` table as the main access control! 🎯
