// ============================================================================
// PHCorner Extension - Validation Module (Secure Device Fingerprinting)
// ============================================================================
// Version: 3.0.0
// This version implements secure device fingerprinting to prevent bypass
// ============================================================================

// ============================================================================
// Supabase Configuration
// ============================================================================

const SUPABASE_URL = 'https://byofgjkhzbeswmzyujdl.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_50sRfbGMydG5jfhZFe__AA_gPyAIREw';

// ============================================================================
// Security Constants
// ============================================================================

const DEVICE_ENCRYPTION_KEY = 'phcorner-device-key-2025-v1';
const STORAGE_ENCRYPTION_SALT = 'phcorner-storage-salt-2025';

// ============================================================================
// Supabase Request Helper
// ============================================================================

/**
 * Make a request to Supabase REST API
 * @param {string} endpoint - API endpoint (e.g., 'user_codes?code=eq.ABC123')
 * @param {object} options - Fetch options
 * @returns {Promise<any>} Response data or null on error
 */
async function supabaseRequest(endpoint, options = {}) {
  try {
    const url = `${SUPABASE_URL}/rest/v1/${endpoint}`;
    const headers = {
      'apikey': SUPABASE_ANON_KEY,
      'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
      'Content-Type': 'application/json',
      'Prefer': 'return=representation',
      ...options.headers
    };

    const response = await fetch(url, {
      ...options,
      headers
    });

    if (!response.ok) {
      console.error(`[Validation] Supabase request failed: ${response.status} ${response.statusText}`);
      return null;
    }

    const data = await response.json();
    return data;
  } catch (error) {
    console.error('[Validation] Supabase request error:', error);
    return null;
  }
}

// ============================================================================
// Configuration Management
// ============================================================================

/**
 * Fetch configuration value from extension_config table
 * @param {string} configKey - Configuration key to fetch
 * @returns {Promise<string|null>} Configuration value or null
 */
async function fetchConfig(configKey) {
  try {
    const data = await supabaseRequest(
      `extension_config?config_key=eq.${encodeURIComponent(configKey)}&select=config_value`,
      { method: 'GET' }
    );

    if (data && data.length > 0) {
      return data[0].config_value;
    }
    return null;
  } catch (error) {
    console.error('[Validation] Error fetching config:', error);
    return null;
  }
}

// ============================================================================
// Voucher Validation (user_codes table)
// ============================================================================

/**
 * Validates a voucher code from user_codes table
 * @param {string} voucherCode - The voucher code to validate
 * @returns {Promise<object|null>} Voucher data or null if invalid
 */
async function validateVoucherCode(voucherCode) {
  try {
    const data = await supabaseRequest(
      `user_codes?code=eq.${encodeURIComponent(voucherCode)}&select=code,enabled,expires_at,device_policy,max_devices`,
      { method: 'GET' }
    );

    if (!data || data.length === 0) {
      console.log('[Validation] Voucher not found:', voucherCode);
      return null;
    }

    const voucher = data[0];

    // Check if voucher is enabled
    if (!voucher.enabled) {
      console.log('[Validation] Voucher is disabled:', voucherCode);
      return null;
    }

    // Check if voucher is expired
    if (voucher.expires_at) {
      const expiryDate = new Date(voucher.expires_at);
      if (expiryDate < new Date()) {
        console.log('[Validation] Voucher is expired:', voucherCode);
        return null;
      }
    }

    console.log('[Validation] Voucher is valid:', voucherCode);
    return voucher;
  } catch (error) {
    console.error('[Validation] Error validating voucher:', error);
    return null;
  }
}

// ============================================================================
// Secure Device Fingerprinting
// ============================================================================

/**
 * Generate a comprehensive device fingerprint based on browser characteristics
 * @returns {Promise<string>} Device fingerprint hash
 */
async function generateDeviceFingerprint() {
  try {
    const components = [];

    // 1. Screen characteristics
    components.push(`screen:${screen.width}x${screen.height}x${screen.colorDepth}`);
    components.push(`avail:${screen.availWidth}x${screen.availHeight}`);

    // 2. Timezone
    components.push(`tz:${Intl.DateTimeFormat().resolvedOptions().timeZone}`);
    components.push(`tzoffset:${new Date().getTimezoneOffset()}`);

    // 3. Language
    components.push(`lang:${navigator.language}`);
    components.push(`langs:${navigator.languages.join(',')}`);

    // 4. Hardware
    components.push(`cores:${navigator.hardwareConcurrency || 'unknown'}`);
    components.push(`memory:${navigator.deviceMemory || 'unknown'}`);

    // 5. Platform
    components.push(`platform:${navigator.platform}`);
    components.push(`ua:${navigator.userAgent}`);

    // 6. Browser features
    components.push(`cookies:${navigator.cookieEnabled}`);
    components.push(`dnt:${navigator.doNotTrack || 'unspecified'}`);

    // 7. WebGL fingerprint (if available)
    try {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
      if (gl) {
        const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
        if (debugInfo) {
          components.push(`gpu:${gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL)}`);
        }
      }
    } catch (e) {
      // WebGL not available, skip
    }

    // Combine all components
    const fingerprintString = components.join('|');

    // Hash the fingerprint
    const encoder = new TextEncoder();
    const data = encoder.encode(fingerprintString);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');

    console.log('[Security] Device fingerprint generated');
    return hashHex;
  } catch (error) {
    console.error('[Security] Error generating fingerprint:', error);
    // Fallback to basic fingerprint
    return `fallback_${Date.now()}_${Math.random()}`;
  }
}

/**
 * Encrypt data for secure storage
 * @param {object} data - Data to encrypt
 * @returns {Promise<string>} Encrypted data as base64 string
 */
async function encryptStorageData(data) {
  try {
    const encoder = new TextEncoder();
    const jsonData = JSON.stringify(data);
    
    // Derive encryption key from extension ID + salt
    const keyMaterial = encoder.encode(chrome.runtime.id + STORAGE_ENCRYPTION_SALT);
    const keyHash = await crypto.subtle.digest('SHA-256', keyMaterial);
    
    const key = await crypto.subtle.importKey(
      'raw',
      keyHash,
      { name: 'AES-GCM' },
      false,
      ['encrypt']
    );

    // Generate random IV
    const iv = crypto.getRandomValues(new Uint8Array(12));

    // Encrypt data
    const encryptedBuffer = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: iv },
      key,
      encoder.encode(jsonData)
    );

    // Combine IV + encrypted data
    const combined = new Uint8Array(iv.length + encryptedBuffer.byteLength);
    combined.set(iv, 0);
    combined.set(new Uint8Array(encryptedBuffer), iv.length);

    // Convert to base64
    return btoa(String.fromCharCode.apply(null, combined));
  } catch (error) {
    console.error('[Security] Encryption error:', error);
    return null;
  }
}

/**
 * Decrypt data from secure storage
 * @param {string} encryptedData - Encrypted data as base64 string
 * @returns {Promise<object|null>} Decrypted data or null if failed
 */
async function decryptStorageData(encryptedData) {
  try {
    const encoder = new TextEncoder();
    const decoder = new TextDecoder();

    // Derive encryption key from extension ID + salt
    const keyMaterial = encoder.encode(chrome.runtime.id + STORAGE_ENCRYPTION_SALT);
    const keyHash = await crypto.subtle.digest('SHA-256', keyMaterial);
    
    const key = await crypto.subtle.importKey(
      'raw',
      keyHash,
      { name: 'AES-GCM' },
      false,
      ['decrypt']
    );

    // Decode base64
    const combined = Uint8Array.from(atob(encryptedData), c => c.charCodeAt(0));

    // Extract IV and encrypted data
    const iv = combined.slice(0, 12);
    const encrypted = combined.slice(12);

    // Decrypt data
    const decryptedBuffer = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv },
      key,
      encrypted
    );

    const jsonData = decoder.decode(decryptedBuffer);
    return JSON.parse(jsonData);
  } catch (error) {
    console.error('[Security] Decryption error (data may be tampered):', error);
    return null;
  }
}

/**
 * Generates a new random seed for device identification
 * @returns {string} Random UUID
 */
function generateRandomSeed() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
    const r = Math.random() * 16 | 0;
    const v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
}

/**
 * Get or create secure device ID with fingerprint validation
 * @returns {Promise<string>} Secure device ID
 */
async function getOrCreateSecureDeviceId() {
  return new Promise(async (resolve) => {
    try {
      // Generate current device fingerprint
      const currentFingerprint = await generateDeviceFingerprint();

      // Try to get stored encrypted data
      chrome.storage.local.get(['secure_device_data'], async (result) => {
        if (result.secure_device_data) {
          // Decrypt stored data
          const storedData = await decryptStorageData(result.secure_device_data);

          if (storedData && storedData.fingerprint === currentFingerprint) {
            // Fingerprint matches, device is valid
            console.log('[Security] Device fingerprint validated');
            resolve(storedData.deviceId);
            return;
          } else {
            console.warn('[Security] Fingerprint mismatch or tampered data detected, generating new device ID');
          }
        }

        // No stored data, fingerprint mismatch, or tampered data
        // Generate new device ID
        const newSeed = generateRandomSeed();
        const newDeviceId = `${currentFingerprint.substring(0, 16)}_${newSeed}`;

        // Store encrypted device data
        const deviceData = {
          deviceId: newDeviceId,
          fingerprint: currentFingerprint,
          seed: newSeed,
          created: Date.now()
        };

        const encryptedData = await encryptStorageData(deviceData);
        if (encryptedData) {
          chrome.storage.local.set({ secure_device_data: encryptedData }, () => {
            console.log('[Security] New secure device ID created');
            resolve(newDeviceId);
          });
        } else {
          // Encryption failed, use fallback
          resolve(`fallback_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`);
        }
      });
    } catch (error) {
      console.error('[Security] Error in getOrCreateSecureDeviceId:', error);
      resolve(`error_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`);
    }
  });
}

/**
 * Encrypts the device ID using HMAC-SHA256 for server storage
 * @param {string} deviceId The device ID to encrypt
 * @returns {Promise<string>} The encrypted device ID as a hex string
 */
async function encryptDeviceId(deviceId) {
  try {
    const encoder = new TextEncoder();
    const keyData = encoder.encode(DEVICE_ENCRYPTION_KEY);
    const deviceData = encoder.encode(deviceId);

    const cryptoKey = await crypto.subtle.importKey(
      'raw',
      keyData,
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );

    const signature = await crypto.subtle.sign('HMAC', cryptoKey, deviceData);
    const hashArray = Array.from(new Uint8Array(signature));
    const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');

    return hashHex.substring(0, 32);
  } catch (error) {
    console.error('[Security] Error encrypting device ID:', error);
    // Fallback hash
    let hash = 0;
    for (let i = 0; i < deviceId.length; i++) {
      const char = deviceId.charCodeAt(i);
      hash = (hash << 5) - hash + char;
      hash |= 0;
    }
    return 'fallback_' + Math.abs(hash).toString(16);
  }
}

// ============================================================================
// Device Limit Checking
// ============================================================================

/**
 * Checks if the current device is allowed based on voucher policy
 * @param {string} voucherCode The voucher code
 * @param {string} encryptedDeviceId The encrypted device ID
 * @param {object} voucher The voucher data from user_codes
 * @returns {Promise<{allowed: boolean, reason: string, isNew: boolean}>}
 */
async function checkDeviceLimit(voucherCode, encryptedDeviceId, voucher) {
  // 1. Check if this device is already registered
  const existingDevice = await supabaseRequest(
    `voucher_devices?voucher_code=eq.${encodeURIComponent(voucherCode)}&encrypted_install_uuid=eq.${encodeURIComponent(encryptedDeviceId)}&is_active=eq.true&select=id`,
    { method: 'GET' }
  );

  if (existingDevice && existingDevice.length > 0) {
    // Device already registered, update last_seen_at
    supabaseRequest(
      `voucher_devices?id=eq.${existingDevice[0].id}`,
      { 
        method: 'PATCH', 
        body: JSON.stringify({ last_seen_at: new Date().toISOString() }) 
      }
    );
    return { allowed: true, reason: 'Existing device recognized.', isNew: false };
  }

  // 2. If unlimited policy, allow
  if (voucher.device_policy === 'unlimited') {
    return { allowed: true, reason: 'Voucher has unlimited device policy.', isNew: true };
  }

  // 3. Count currently registered active devices
  const deviceCountResult = await supabaseRequest(
    `voucher_devices?voucher_code=eq.${encodeURIComponent(voucherCode)}&is_active=eq.true&select=id`,
    { method: 'GET' }
  );
  const deviceCount = deviceCountResult ? deviceCountResult.length : 0;

  const limit = (voucher.device_policy === 'single') ? 1 : (voucher.max_devices || 1);

  if (deviceCount < limit) {
    return { allowed: true, reason: `New device slot available (${deviceCount + 1}/${limit}).`, isNew: true };
  } else {
    return { allowed: false, reason: `Device limit of ${limit} has been reached.`, isNew: true };
  }
}

/**
 * Registers a new device for a voucher
 * @param {string} voucherCode The voucher code
 * @param {string} encryptedDeviceId The encrypted device ID
 * @returns {Promise<boolean>} True if successful
 */
async function registerDevice(voucherCode, encryptedDeviceId) {
  const payload = {
    voucher_code: voucherCode,
    encrypted_install_uuid: encryptedDeviceId,
    first_seen_at: new Date().toISOString(),
    last_seen_at: new Date().toISOString(),
    is_active: true
  };

  const result = await supabaseRequest('voucher_devices', {
    method: 'POST',
    body: JSON.stringify(payload)
  });

  return result !== null;
}

// ============================================================================
// Main Validation Flow
// ============================================================================

/**
 * Complete validation flow: validates voucher and checks device limits
 * @param {string} voucherCode The voucher code entered by the user
 * @returns {Promise<{success: boolean, error?: string}>}
 */
async function validateVoucherWithDeviceCheck(voucherCode) {
  // Step 1: Validate the voucher code
  const voucher = await validateVoucherCode(voucherCode);
  if (!voucher) {
    return { success: false, error: 'Invalid, disabled, or expired voucher code.' };
  }

  // Step 2: Get secure device ID with fingerprint validation
  const secureDeviceId = await getOrCreateSecureDeviceId();
  console.log('[Validation] Secure Device ID:', secureDeviceId.substring(0, 20) + '...');

  // Step 3: Encrypt device ID for server storage
  const encryptedDeviceId = await encryptDeviceId(secureDeviceId);
  console.log('[Validation] Encrypted Device ID:', encryptedDeviceId);

  // Step 4: Check device limits
  const deviceCheck = await checkDeviceLimit(voucherCode, encryptedDeviceId, voucher);
  if (!deviceCheck.allowed) {
    return { success: false, error: deviceCheck.reason };
  }

  // Step 5: Register new device if needed
  if (deviceCheck.isNew) {
    const registered = await registerDevice(voucherCode, encryptedDeviceId);
    if (!registered) {
      console.error('[Validation] Failed to register device, but allowing login (fail-open).');
    }
  }

  return { success: true };
}

// ============================================================================
// Legacy Functions (for backward compatibility)
// ============================================================================

/**
 * Legacy device ID function (kept for obfuscated code compatibility)
 * @returns {Promise<string>} Device ID
 */
async function getOrCreateDeviceId() {
  return new Promise((resolve) => {
    chrome.storage.local.get(['deviceId'], (result) => {
      if (result.deviceId) {
        resolve(result.deviceId);
      } else {
        const newDeviceId = 'device_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
        chrome.storage.local.set({ deviceId: newDeviceId }, () => {
          resolve(newDeviceId);
        });
      }
    });
  });
}

/**
 * Legacy session storage (kept for compatibility)
 */
async function storeSessionSafe(userCode, activationKey, deviceId) {
  return new Promise((resolve) => {
    chrome.storage.local.set({
      userCode: userCode,
      subscriptionKey: activationKey,
      deviceId: deviceId,
      lastValidation: Date.now()
    }, () => {
      console.log('[Validation] Session stored successfully');
      resolve(true);
    });
  });
}

// ============================================================================
// Export functions for use in other scripts
// ============================================================================

if (typeof window !== 'undefined') {
  // Main validation function
  window.validateVoucherWithDeviceCheck = validateVoucherWithDeviceCheck;
  window.fetchConfig = fetchConfig;
  window.generateDeviceFingerprint = generateDeviceFingerprint;
  window.getOrCreateSecureDeviceId = getOrCreateSecureDeviceId;
  
  // Legacy functions for backward compatibility
  window.getOrCreateDeviceId = getOrCreateDeviceId;
  window.storeSessionSafe = storeSessionSafe;
}
