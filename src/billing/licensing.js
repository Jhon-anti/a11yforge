'use strict';

const crypto = require('crypto');

const DEFAULT_SECRET = 'a11yforge-default-signing-secret-v1';
const POLAR_VALIDATE_URL = 'https://api.polar.sh/v1/customer-portal/license-keys/validate';
const OFFLINE_KEY_RE = /^A11Y-([A-Z0-9]+)-([A-Za-z0-9_-]+)\.([a-fA-F0-9]{16})$/;

function getSigningSecret() {
  return process.env.A11YFORGE_LICENSE_SECRET || DEFAULT_SECRET;
}

function signToken(unsignedPart) {
  return crypto
    .createHmac('sha256', getSigningSecret())
    .update(unsignedPart)
    .digest('hex')
    .slice(0, 16)
    .toLowerCase();
}

/**
 * Generate an offline HMAC-SHA256 signed license key.
 * Format: A11Y-${TIER}-${base64urlPayload}.${hmacHex16}
 */
function generateOfflineLicenseKey(email, tier = 'pro') {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('A valid email address is required to generate a license key.');
  }

  const cleanTier = String(tier || 'pro')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '') || 'PRO';

  const payload = {
    email: cleanEmail,
    tier: cleanTier.toLowerCase(),
    iat: Math.floor(Date.now() / 1000)
  };

  const base64urlPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const unsigned = `A11Y-${cleanTier}-${base64urlPayload}`;
  const hmacHex16 = signToken(unsigned);

  return `${unsigned}.${hmacHex16}`;
}

function inferPolarTier(data) {
  const benefitDesc = String(
    data?.benefit?.description ||
    data?.license_key?.benefit?.description ||
    data?.product?.name ||
    ''
  ).toLowerCase();
  if (benefitDesc.includes('agency')) return 'agency';
  return 'pro';
}

/**
 * Verify either an offline HMAC-signed license key or a Polar.sh customer-portal license key.
 * @param {string} key
 * @param {{ polarOrgId?: string }} [options]
 * @returns {Promise<{ valid: boolean, tier: string|null, source: string, email: string|null, error?: string }>}
 */
async function verifyLicenseKey(key, { polarOrgId } = {}) {
  const rawKey = typeof key === 'string' ? key.trim() : '';
  if (!rawKey) {
    return { valid: false, tier: null, source: 'none', email: null, error: 'License key is required.' };
  }

  if (rawKey.startsWith('A11Y-')) {
    const match = OFFLINE_KEY_RE.exec(rawKey);
    if (!match) {
      return {
        valid: false,
        tier: null,
        source: 'offline',
        email: null,
        error: 'Malformed offline license key format.'
      };
    }

    const [, tierUpper, payloadB64, providedHex] = match;
    const unsigned = `A11Y-${tierUpper}-${payloadB64}`;
    const expectedHex = signToken(unsigned);

    const bufExpected = Buffer.from(expectedHex, 'hex');
    const bufProvided = Buffer.from(providedHex.toLowerCase(), 'hex');

    if (
      bufExpected.length !== 8 ||
      bufProvided.length !== 8 ||
      !crypto.timingSafeEqual(bufExpected, bufProvided)
    ) {
      return {
        valid: false,
        tier: null,
        source: 'offline',
        email: null,
        error: 'Invalid or tampered offline license key signature.'
      };
    }

    try {
      const decoded = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
      const resolvedTier = String(decoded.tier || tierUpper).toLowerCase();
      return {
        valid: true,
        tier: resolvedTier,
        source: 'offline',
        email: decoded.email ? String(decoded.email) : null
      };
    } catch {
      return {
        valid: false,
        tier: null,
        source: 'offline',
        email: null,
        error: 'Corrupted offline license payload.'
      };
    }
  }

  const orgId = polarOrgId || process.env.POLAR_ORG_ID;
  if (!orgId) {
    return {
      valid: false,
      tier: null,
      source: 'none',
      email: null,
      error: 'Unrecognized license key format and POLAR_ORG_ID is not configured.'
    };
  }

  try {
    const response = await fetch(POLAR_VALIDATE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: rawKey, organization_id: orgId })
    });

    const data = await response.json().catch(() => ({}));
    const status = data?.status || data?.license_key?.status;
    const isGranted = response.ok && (status === 'granted' || data?.valid === true);

    if (isGranted) {
      return {
        valid: true,
        tier: inferPolarTier(data),
        source: 'polar',
        email: data?.customer?.email || data?.license_key?.customer?.email || null
      };
    }

    return {
      valid: false,
      tier: null,
      source: 'polar',
      email: null,
      error: data?.detail || data?.error || `Polar license validation rejected (HTTP ${response.status}).`
    };
  } catch (err) {
    return {
      valid: false,
      tier: null,
      source: 'polar',
      email: null,
      error: `Polar license validation request failed: ${err.message}`
    };
  }
}

module.exports = {
  generateOfflineLicenseKey,
  verifyLicenseKey
};
