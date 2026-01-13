// ============================================================================
// PHCorner Extension - Enhanced Popup (Clean Schema Version)
// ============================================================================
// Version: 3.0.0
// This version works with the new clean, normalized database schema
// ============================================================================

(function() {
  'use strict';

  console.log('[Enhanced Popup] Initializing enhanced validation layer (Clean Schema v3.0)');

  // ============================================================================
  // Logging Helper
  // ============================================================================

  function log(...args) {
    console.log('[Enhanced Popup]', ...args);
  }

  // ============================================================================
  // Wait for validation.js to load
  // ============================================================================

  function waitForValidation() {
    return new Promise((resolve) => {
      const checkInterval = setInterval(() => {
        if (window.validateVoucherWithDeviceCheck && window.fetchConfig) {
          clearInterval(checkInterval);
          resolve();
        }
      }, 100);
      
      // Timeout after 5 seconds
      setTimeout(() => {
        clearInterval(checkInterval);
        resolve();
      }, 5000);
    });
  }

  // ============================================================================
  // Enhanced Activation Flow
  // ============================================================================

  /**
   * Validates the user's voucher, checks device limits, and retrieves credentials.
   * @param {string} voucherCode - Voucher code entered by the user.
   * @returns {Promise<{success: boolean, activationKey?: string, deviceId?: string, error?: string}>}
   */
  async function validateAndGetCredentials(voucherCode) {
    try {
      log('Starting enhanced validation for voucher code:', voucherCode);

      // Step 1: Perform comprehensive validation including device check
      const validationResult = await window.validateVoucherWithDeviceCheck(voucherCode);
      if (!validationResult.success) {
        log('Validation failed:', validationResult.error);
        return { success: false, error: validationResult.error };
      }

      log('Voucher code and device check passed.');

      // Step 2: Fetch the centralized activation_key and device_id
      log('Fetching activation credentials from database...');
      const activationKey = await window.fetchConfig('activation_key');
      const deviceId = await window.fetchConfig('device_id');

      if (!activationKey || !deviceId) {
        log('Failed to fetch critical activation_key or device_id from config.');
        return { success: false, error: 'Configuration error. Please contact support.' };
      }

      log('Successfully retrieved credentials for activation.');
      log('Activation Key:', activationKey);
      log('Legacy Device ID:', deviceId);

      // Step 3: Store the voucher code for session monitoring
      await new Promise((resolve) => {
        chrome.storage.local.set({ userCode: voucherCode }, resolve);
      });

      return {
        success: true,
        activationKey: activationKey,
        deviceId: deviceId
      };

    } catch (error) {
      console.error('[Enhanced Popup] Critical error in validateAndGetCredentials:', error);
      return {
        success: false,
        error: 'An unexpected error occurred during validation.'
      };
    }
  }

  // ============================================================================
  // Button Interception
  // ============================================================================

  /**
   * Intercepts the activation button click and injects enhanced validation
   */
  async function interceptActivationButton() {
    await waitForValidation();
    log('Validation module loaded, setting up button interception');

    const verifyBtn = document.getElementById('verifyKeyBtn');
    const subscriptionKeyInput = document.getElementById('subscriptionKey');
    
    if (!verifyBtn || !subscriptionKeyInput) {
      log('Required elements not found, retrying...');
      setTimeout(interceptActivationButton, 500);
      return;
    }

    log('Found verify button, adding enhanced click handler');

    // Clone button to remove all existing event listeners
    const newButton = verifyBtn.cloneNode(true);
    verifyBtn.parentNode.replaceChild(newButton, verifyBtn);

    // Add our enhanced handler
    newButton.addEventListener('click', async function(e) {
      e.preventDefault();
      e.stopPropagation();

      log('Activation button clicked, starting enhanced flow');

      const voucherCode = subscriptionKeyInput.value.trim();
      if (!voucherCode) {
        showError('Please enter a voucher code');
        return;
      }

      // Show loading state
      newButton.disabled = true;
      newButton.textContent = 'Validating...';

      try {
        // Run enhanced validation
        const result = await validateAndGetCredentials(voucherCode);

        if (result.success) {
          // Store credentials for the obfuscated background script
          await new Promise((resolve) => {
            chrome.storage.local.set({
              subscriptionKey: result.activationKey,
              deviceId: result.deviceId,
              userCode: voucherCode
            }, resolve);
          });

          // Call background script to verify
          newButton.textContent = 'Activating...';
          
          chrome.runtime.sendMessage(
            { action: 'verifyKey', key: result.activationKey },
            (response) => {
              newButton.disabled = false;
              newButton.textContent = 'Activate';

              if (response && response.success) {
                // Show main UI
                const authSection = document.getElementById('authSection');
                const mainSection = document.getElementById('mainSection');
                
                if (authSection) authSection.style.display = 'none';
                if (mainSection) mainSection.style.display = 'block';
                
                showSuccess('Activated successfully!');
                log('Activation successful, main UI displayed');
              } else {
                showError(response?.error || 'Activation failed');
                log('Activation failed:', response?.error);
              }
            }
          );
        } else {
          // Show error
          newButton.disabled = false;
          newButton.textContent = 'Activate';
          showError(result.error || 'Activation failed');
          log('Validation failed:', result.error);
        }
      } catch (error) {
        console.error('[Enhanced Popup] Activation error:', error);
        newButton.disabled = false;
        newButton.textContent = 'Activate';
        showError('An error occurred. Please try again.');
      }
    });

    log('Enhanced button interception complete');
  }

  // ============================================================================
  // UI Helper Functions
  // ============================================================================

  function showError(message) {
    const footerText = document.getElementById('footerText');
    if (footerText) {
      footerText.textContent = message;
      footerText.style.color = '#ef4444';
      setTimeout(() => {
        footerText.textContent = 'Ready';
        footerText.style.color = '#64748b';
      }, 3000);
    }
  }

  function showSuccess(message) {
    const footerText = document.getElementById('footerText');
    if (footerText) {
      footerText.textContent = message;
      footerText.style.color = '#10b981';
      setTimeout(() => {
        footerText.textContent = 'Ready';
        footerText.style.color = '#64748b';
      }, 3000);
    }
  }

  // ============================================================================
  // Initialize on DOM Ready
  // ============================================================================

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', interceptActivationButton);
  } else {
    setTimeout(interceptActivationButton, 100);
  }

})();
