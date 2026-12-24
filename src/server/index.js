'use strict';

const fs = require('fs');
const path = require('path');
const express = require('express');
const { scanTarget } = require('../scanner/engine');
const { generateEAAStatement } = require('../compliance/en301549');
const { renderWhiteLabelReport } = require('../reports/whitelabel');
const { verifyLicenseKey } = require('../billing/licensing');

const PORT = Number(process.env.PORT) || 3456;
const ROOT_DIR = path.resolve(__dirname, '../..');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const PRICING_FILE = path.join(ROOT_DIR, 'config', 'pricing.json');

function loadPricingConfig() {
  let base = { currency: 'USD', contactEmail: 'sales@a11yforge.dev', tiers: [], checkout: {} };
  try {
    const raw = fs.readFileSync(PRICING_FILE, 'utf8');
    base = JSON.parse(raw);
  } catch {
    // Fallback to defaults if config file missing
  }

  const placeholders = base.checkoutEnvPlaceholders || {};
  const legacyCheckout = base.checkout || {};
  const rawTiers = base.tiers;
  const tiers = Array.isArray(rawTiers)
    ? rawTiers
    : rawTiers && typeof rawTiers === 'object'
      ? Object.values(rawTiers)
      : [];

  const defaultBep20Wallet = '0x61515a25cbb855ff66851c8699fdcaf3b5d5fc5b';
  const resolvedWallet =
    process.env.USDT_BEP20_ADDRESS ||
    process.env.USDT_TRC20_ADDRESS ||
    placeholders.USDT_BEP20_ADDRESS ||
    placeholders.USDT_TRC20_ADDRESS ||
    legacyCheckout.usdtBep20Address ||
    legacyCheckout.usdtTrc20Address ||
    defaultBep20Wallet;

  const checkout = {
    polarProUrl:
      process.env.POLAR_PRO_CHECKOUT_URL ||
      placeholders.POLAR_PRO_CHECKOUT_URL ||
      legacyCheckout.polarProUrl ||
      '#unlock',
    polarAgencyUrl:
      process.env.POLAR_AGENCY_CHECKOUT_URL ||
      placeholders.POLAR_AGENCY_CHECKOUT_URL ||
      legacyCheckout.polarAgencyUrl ||
      '#unlock',
    directAudit99Url:
      process.env.DIRECT_AUDIT_99_URL ||
      placeholders.DIRECT_AUDIT_99_URL ||
      legacyCheckout.directAudit99Url ||
      '#unlock',
    usdtTrc20Address:
      process.env.USDT_TRC20_ADDRESS ||
      placeholders.USDT_TRC20_ADDRESS ||
      legacyCheckout.usdtTrc20Address ||
      resolvedWallet,
    usdtBep20Address: resolvedWallet,
    usdtBep20Network:
      placeholders.USDT_BEP20_NETWORK || 'BNB Smart Chain (BEP20, Chain ID 56)',
    usdtBep20Contract:
      placeholders.USDT_BEP20_CONTRACT || '0x55d398326f99059fF775485246999027B3197955',
    usdtBep20Decimals:
      Number(placeholders.USDT_BEP20_DECIMALS) || 18,
    usdtProUrl:
      process.env.USDT_PRO_CHECKOUT_URL ||
      placeholders.USDT_PRO_CHECKOUT_URL ||
      'https://jhon-anti.github.io/pay/?sku=a11yforge-pro&amount=49',
    usdtDfyUrl:
      process.env.USDT_DFY_CHECKOUT_URL ||
      placeholders.USDT_DFY_CHECKOUT_URL ||
      'https://jhon-anti.github.io/pay/?sku=a11yforge-dfy&amount=99',
    usdtAgencyUrl:
      process.env.USDT_AGENCY_CHECKOUT_URL ||
      placeholders.USDT_AGENCY_CHECKOUT_URL ||
      'https://jhon-anti.github.io/pay/?sku=a11yforge-agency&amount=129',
    usdtBundleUrl:
      process.env.USDT_BUNDLE_CHECKOUT_URL ||
      placeholders.USDT_BUNDLE_CHECKOUT_URL ||
      'https://jhon-anti.github.io/pay/?sku=full-bundle-200&amount=200'
  };

  return {
    productName: base.productName || 'A11yForge',
    version: base.version || '1.0.0',
    currency: base.currency || 'USD',
    contactEmail:
      process.env.CONTACT_EMAIL ||
      placeholders.CONTACT_EMAIL ||
      base.contactEmail ||
      'sales@a11yforge.dev',
    tiers,
    checkout,
    competitorBenchmarks: Array.isArray(base.competitorBenchmarks) ? base.competitorBenchmarks : []
  };
}

function mapScanErrorStatus(err) {
  if (!err || !err.code) return 500;
  if (err.code === 'SSRF_BLOCKED' || err.code === 'INVALID_URL' || err.code === 'INVALID_INPUT') return 400;
  if (err.code === 'BOT_OR_ACCESS_BLOCKED' || err.code === 'DNS_LOOKUP_FAILED') return 422;
  return 500;
}

function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (req, res) => {
    res.json({ ok: true, service: 'a11yforge', version: '1.0.0' });
  });

  app.get('/api/pricing', (req, res) => {
    const pricing = loadPricingConfig();
    res.json(pricing);
  });

  app.post('/api/license/verify', async (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const key = typeof body.key === 'string' ? body.key : body.licenseKey;

    if (typeof key !== 'string' || !key.trim()) {
      return res.status(400).json({
        valid: false,
        tier: null,
        source: 'none',
        email: null,
        error: 'License key is required.'
      });
    }

    const result = await verifyLicenseKey(key);
    return res.json(result);
  });

  app.post('/api/scan', async (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const { mode, target, brand, isTeaser, licenseKey } = body;

    if (mode !== 'url' && mode !== 'html') {
      return res.status(400).json({ error: 'Invalid mode. Expected "url" or "html".', code: 'INVALID_INPUT' });
    }
    if (typeof target !== 'string' || !target.trim()) {
      return res.status(400).json({ error: 'A non-empty target is required.', code: 'INVALID_INPUT' });
    }
    if (mode === 'url' && target.trim().length > 2048) {
      return res.status(400).json({ error: 'URL exceeds maximum length (2048 chars).', code: 'INVALID_URL' });
    }

    const licenseStatus =
      typeof licenseKey === 'string' && licenseKey.trim()
        ? await verifyLicenseKey(licenseKey)
        : { valid: false, tier: null, source: 'none', email: null };

    try {
      const scanResult = await scanTarget({
        url: mode === 'url' ? target.trim() : undefined,
        html: mode === 'html' ? target : undefined,
        allowLocalhost: false
      });

      const licensed = Boolean(licenseStatus && licenseStatus.valid);
      const effectiveTeaser = licensed ? Boolean(isTeaser) : true;
      const safeBrand = brand && typeof brand === 'object' ? brand : {};
      const eaaStatement = generateEAAStatement({
        orgName: safeBrand.orgName || scanResult.pageTitle || scanResult.scannedTarget,
        domain: scanResult.finalUrl || scanResult.scannedTarget,
        contactEmail: safeBrand.contactEmail || loadPricingConfig().contactEmail,
        scanResult
      });

      return res.json({
        ok: true,
        scanResult,
        license: licenseStatus,
        exportMode: effectiveTeaser ? 'teaser' : 'full',
        legalStatementAvailable: licensed,
        eaaStatement: licensed
          ? eaaStatement
          : {
              locked: true,
              previewSummary: `Legal EAA Accessibility Statement & ${eaaStatement.vpatRows.length}-clause EN 301 549 VPAT matrix generated. Enter a Pro/Agency license key to unlock full unwatermarked export.`,
              vpatRows: eaaStatement.vpatRows
            }
      });
    } catch (err) {
      const status = mapScanErrorStatus(err);
      return res.status(status).json({
        error: err.message || 'Accessibility scan failed.',
        code: err.code || 'SCAN_FAILED'
      });
    }
  });

  app.post('/api/report/html', async (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const { scanResult: providedResult, mode, target, brand, isTeaser, licenseKey } = body;

    const licenseStatus =
      typeof licenseKey === 'string' && licenseKey.trim()
        ? await verifyLicenseKey(licenseKey)
        : { valid: false, tier: null, source: 'none', email: null };

    let scanResult = providedResult;
    if (!scanResult) {
      if ((mode !== 'url' && mode !== 'html') || typeof target !== 'string' || !target.trim()) {
        return res.status(400).json({
          error: 'Provide either "scanResult" or valid "{ mode, target }" to generate an HTML report.',
          code: 'INVALID_INPUT'
        });
      }
      try {
        scanResult = await scanTarget({
          url: mode === 'url' ? target.trim() : undefined,
          html: mode === 'html' ? target : undefined,
          allowLocalhost: false
        });
      } catch (err) {
        const status = mapScanErrorStatus(err);
        return res.status(status).json({
          error: err.message || 'Accessibility scan failed.',
          code: err.code || 'SCAN_FAILED'
        });
      }
    }

    if (typeof scanResult !== 'object' || !Array.isArray(scanResult.violations)) {
      return res.status(400).json({
        error: 'Malformed scanResult object: violations array is required.',
        code: 'INVALID_INPUT'
      });
    }

    const licensed = Boolean(licenseStatus && licenseStatus.valid);
    const effectiveTeaser = licensed ? Boolean(isTeaser) : true;
    const safeBrand = brand && typeof brand === 'object' ? brand : {};

    const reportHtml = renderWhiteLabelReport(scanResult, safeBrand, { isTeaser: effectiveTeaser });

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="a11yforge-compliance-report.html"');
    return res.send(reportHtml);
  });

  app.use(express.static(PUBLIC_DIR));

  app.use('/api', (req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use((err, req, res, next) => {
    if (err && err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Invalid JSON request body.' });
    }
    if (err && err.type === 'entity.too.large') {
      return res.status(413).json({ error: 'Request payload exceeds 2MB limit.' });
    }
    return res.status(500).json({ error: 'Unexpected server error.' });
  });

  return app;
}

const app = createApp();

function startServer(port = PORT) {
  return app.listen(port, () => {
    console.log(`A11yForge Web Studio listening on http://localhost:${port}`);
  });
}

if (require.main === module) {
  startServer(PORT);
}

module.exports = {
  app,
  createApp,
  startServer
};
