# PHCorner Extension v2.6.0 - Fresh Start Edition

**Perfect for users starting from scratch!**

This version is designed for users who have deleted all tables except `extension_config` and want a clean, fresh start.

---

## 🎯 What's Included

- ✅ Works with your existing `extension_config` table
- ✅ Creates `user_codes` table from scratch
- ✅ Creates `voucher_devices` table for device tracking
- ✅ Voucher codes are the only way to access
- ✅ Device limit enforcement per voucher
- ✅ Clean, organized database structure

---

## 📊 Database Structure

### Existing Table: `extension_config`

```sql
extension_config
├── config_key (PRIMARY KEY)
└── config_value
```

**Purpose**: Stores Netflix credentials (activation_key, device_id)

### New Table: `user_codes` (Main Voucher Table)

```sql
user_codes
├── code (PRIMARY KEY) ← Voucher code
├── enabled (boolean) ← Is active?
├── expires_at (timestamptz) ← Expiration date
├── device_policy (text) ← "unlimited", "limited", "single"
├── max_devices (integer) ← Max devices allowed
├── created_at (timestamptz) ← Creation timestamp
└── updated_at (timestamptz) ← Auto-updated timestamp
```

### New Table: `voucher_devices` (Device Tracking)

```sql
voucher_devices
├── id (bigserial)
├── voucher_code (text) ← Links to user_codes.code
├── encrypted_install_uuid (text) ← Encrypted device ID
├── first_seen_at (timestamptz)
├── last_seen_at (timestamptz)
└── is_active (boolean)
```

---

## 🚀 Quick Setup (3 Steps)

### Step 1: Update Supabase Credentials (1 minute)

Open `validation.js` and update lines 11-12:

```javascript
const SUPABASE_URL = 'YOUR_SUPABASE_URL_HERE';
const SUPABASE_ANON_KEY = 'YOUR_SUPABASE_ANON_KEY_HERE';
```

### Step 2: Run Database Setup (1 minute)

1. Open Supabase SQL Editor
2. Copy the entire `FRESH_START_SETUP.sql` file
3. Paste and click **Run**
4. Wait for "Success" message

This creates:
- `user_codes` table
- `voucher_devices` table
- `voucher_summary` view
- Indexes for performance
- RLS policies

### Step 3: Configure Netflix Credentials (1 minute)

In Supabase SQL Editor:

```sql
UPDATE extension_config 
SET config_value = 'YOUR_ACTUAL_NETFLIX_KEY' 
WHERE config_key = 'activation_key';

UPDATE extension_config 
SET config_value = 'YOUR_ACTUAL_DEVICE_ID' 
WHERE config_key = 'device_id';
```

**Done!** Your database is ready. ✅

---

## 📝 Create Your First Voucher

### Unlimited Voucher

```sql
INSERT INTO user_codes (code, enabled, expires_at, device_policy)
VALUES ('PREMIUM2026', true, '2026-12-31 23:59:59', 'unlimited');
```

### Single Device Voucher

```sql
INSERT INTO user_codes (code, enabled, expires_at, device_policy, max_devices)
VALUES ('TRIAL2026', true, '2026-01-31 23:59:59', 'single', 1);
```

### Family (3 Devices) Voucher

```sql
INSERT INTO user_codes (code, enabled, expires_at, device_policy, max_devices)
VALUES ('FAMILY2026', true, '2026-12-31 23:59:59', 'limited', 3);
```

---

## 🔧 Load Extension in Chrome

1. Go to `chrome://extensions/`
2. Enable **Developer mode**
3. Click **Load unpacked**
4. Select the `PHCorner-FreshStart` folder
5. Extension icon appears in toolbar ✅

---

## 🧪 Test Your Setup

1. Click extension icon
2. Enter voucher code: `PREMIUM2026`
3. Click **Activate**
4. Should see "Activated successfully!" ✅

---

## 🔍 Monitor Your Vouchers

### View All Vouchers

```sql
SELECT * FROM voucher_summary
ORDER BY created_at DESC;
```

**Output:**
```
voucher_code | enabled | device_policy | active_devices | status
-------------|---------|---------------|----------------|------------------
PREMIUM2026  | true    | unlimited     | 1              | Active (Unlimited)
TRIAL2026    | true    | single        | 0              | Active
FAMILY2026   | true    | limited       | 0              | Active (0/3)
```

### View Devices for a Voucher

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

---

## 🎯 Device Policies

| Policy | Behavior | Example |
|--------|----------|---------|
| **unlimited** | Any number of devices | Premium users |
| **single** | Only 1 device | Trial accounts |
| **limited** | Up to N devices | Family plans (3-5) |

---

## 🔧 Common Management Tasks

### Disable a Voucher

```sql
UPDATE user_codes 
SET enabled = false 
WHERE code = 'PREMIUM2026';
```

### Extend Expiration

```sql
UPDATE user_codes 
SET expires_at = '2027-12-31 23:59:59' 
WHERE code = 'PREMIUM2026';
```

### Change to Unlimited

```sql
UPDATE user_codes 
SET device_policy = 'unlimited', max_devices = NULL 
WHERE code = 'FAMILY2026';
```

### Increase Device Limit

```sql
UPDATE user_codes 
SET max_devices = 10 
WHERE code = 'FAMILY2026';
```

### Remove a Device

```sql
UPDATE voucher_devices 
SET is_active = false 
WHERE voucher_code = 'PREMIUM2026' 
AND encrypted_install_uuid = 'abc123...';
```

---

## 🐛 Troubleshooting

### "Invalid, disabled, or expired voucher code"

**Check:**
```sql
SELECT * FROM user_codes WHERE code = 'YOUR_CODE';
```

**Fix:**
```sql
UPDATE user_codes SET enabled = true WHERE code = 'YOUR_CODE';
```

### "Device limit has been reached"

**Check:**
```sql
SELECT * FROM voucher_summary WHERE voucher_code = 'YOUR_CODE';
```

**Fix (increase limit):**
```sql
UPDATE user_codes SET max_devices = 10 WHERE code = 'YOUR_CODE';
```

**Fix (remove a device):**
```sql
UPDATE voucher_devices 
SET is_active = false 
WHERE voucher_code = 'YOUR_CODE' 
AND id = 123;
```

### "Configuration error"

**Check:**
```sql
SELECT * FROM extension_config;
```

**Fix:**
```sql
UPDATE extension_config 
SET config_value = 'YOUR_NETFLIX_KEY' 
WHERE config_key = 'activation_key';
```

---

## 📚 Files Included

- `validation.js` - Voucher validation logic
- `popup-enhanced.js` - Enhanced UI
- `FRESH_START_SETUP.sql` - Database setup script
- `README_FRESH_START.md` - This file
- `manifest.json` - Version 2.6.0
- All original extension files

---

## ✅ Verification Checklist

After setup, verify everything works:

- [ ] Supabase credentials updated in `validation.js`
- [ ] `FRESH_START_SETUP.sql` ran successfully
- [ ] Netflix credentials configured in `extension_config`
- [ ] At least one voucher created
- [ ] Extension loaded in Chrome
- [ ] Test activation successful
- [ ] `voucher_summary` view shows vouchers
- [ ] Device registered in `voucher_devices`

---

## 🎓 Best Practices

1. **Always set expiration dates** for vouchers
2. **Use unlimited policy** for trusted users
3. **Use single policy** for trial accounts
4. **Use limited policy** for family/group plans
5. **Monitor usage** with `voucher_summary` view
6. **Back up database** before major changes
7. **Test vouchers** before distributing

---

## 📊 What's Different from v2.5.0

| Feature | v2.5.0 | v2.6.0 Fresh Start |
|---------|--------|-------------------|
| **Config Table** | global_config | extension_config |
| **Fresh Install** | No | Yes |
| **Setup Complexity** | Medium | Simple |
| **Tables Created** | 3 | 2 |

---

## 🚀 Next Steps

1. ✅ Create your production vouchers
2. ✅ Distribute voucher codes to users
3. ✅ Monitor usage with `voucher_summary`
4. ✅ Manage devices as needed

---

**Version**: 2.6.0  
**Date**: January 13, 2026  
**Perfect for**: Fresh database starts

---

**Ready to go!** 🚀 Your clean, organized voucher system is set up and ready to use!
