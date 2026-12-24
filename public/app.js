'use strict';

(function () {
  const DEMO_CHECKOUT_HTML = `<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, user-scalable=no">
  <title>QuickCart Checkout</title>
  <style>
    body { font-family: Arial, sans-serif; background: #ffffff; color: #1f2937; margin: 24px; }
    .muted-hint { color: #8c9491; background: #ffffff; font-size: 14px; }
    .tiny-remove-btn {
      width: 18px;
      height: 18px;
      padding: 0;
      border: 1px solid #d1d5db;
      background: #f3f4f6;
      display: inline-block;
    }
    .pay-btn {
      background: #0a6847;
      color: #ffffff;
      border: 0;
      padding: 12px 20px;
      outline: none;
    }
    .pay-btn:focus, .pay-btn:focus-visible { outline: none; }
  </style>
</head>
<body>
  <div class="checkout-shell">
    <div class="banner">Express Checkout</div>
    <img src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==" width="64" height="64">
    <p class="muted-hint">Subtotal excludes EU VAT until shipping country is selected.</p>
    <div class="cart-item">
      <span>Ergonomic Desk Lamp</span>
      <button type="button" class="tiny-remove-btn"></button>
    </div>
    <form>
      <input type="email" placeholder="Billing email address">
      <select name="country">
        <option value="DE">Germany</option>
        <option value="FR">France</option>
      </select>
      <button type="submit" class="pay-btn">Complete Order</button>
    </form>
  </div>
</body>
</html>`;

  const state = {
    mode: 'url',
    lastScanResponse: null,
    licenseKey: '',
    licenseInfo: { valid: false, tier: null, source: 'none', email: null },
    pricing: null
  };

  const tabUrl = document.getElementById('tab-url');
  const tabHtml = document.getElementById('tab-html');
  const panelUrl = document.getElementById('panel-url');
  const panelHtml = document.getElementById('panel-html');
  const targetUrlInput = document.getElementById('target-url');
  const targetHtmlInput = document.getElementById('target-html');
  const scanForm = document.getElementById('scan-form');
  const runScanBtn = document.getElementById('run-scan-btn');
  const demoScanBtn = document.getElementById('demo-scan-btn');
  const scanStatusEl = document.getElementById('scan-status');

  const brandAgencyInput = document.getElementById('brand-agency');
  const brandTaglineInput = document.getElementById('brand-tagline');
  const brandColorInput = document.getElementById('brand-color');
  const brandEmailInput = document.getElementById('brand-email');
  const reportModeSelect = document.getElementById('report-mode');

  const downloadReportBtn = document.getElementById('download-report-btn');
  const resultsTargetMeta = document.getElementById('results-target-meta');
  const kpiDashboard = document.getElementById('kpi-dashboard');
  const kpiScore = document.getElementById('kpi-score');
  const kpiRisk = document.getElementById('kpi-risk');
  const kpiViolations = document.getElementById('kpi-violations');
  const kpiNodes = document.getElementById('kpi-nodes');
  const kpiPasses = document.getElementById('kpi-passes');
  const viewerToolbar = document.getElementById('viewer-toolbar');
  const severityFilter = document.getElementById('severity-filter');
  const exportModeNote = document.getElementById('export-mode-note');
  const violationsList = document.getElementById('violations-list');
  const eaaStatementBox = document.getElementById('eaa-statement-box');
  const eaaStatementContent = document.getElementById('eaa-statement-content');

  const copyMcpBtn = document.getElementById('copy-mcp-btn');
  const mcpConfigSnippet = document.getElementById('mcp-config-snippet');
  const mcpCopyStatus = document.getElementById('mcp-copy-status');

  const openUnlockBtn = document.getElementById('open-unlock-btn');
  const closeUnlockBtn = document.getElementById('close-unlock-btn');
  const unlockModal = document.getElementById('unlock-modal');
  const licenseKeyInput = document.getElementById('license-key-input');
  const verifyLicenseBtn = document.getElementById('verify-license-btn');
  const licenseVerifyStatus = document.getElementById('license-verify-status');
  const licenseStatusPill = document.getElementById('license-status-pill');
  const pricingTiersContainer = document.getElementById('pricing-tiers-container');
  const checkoutLinksContainer = document.getElementById('checkout-links-container');
  const footerContactLink = document.getElementById('footer-contact-link');

  function setStatus(el, message, variant) {
    el.textContent = message;
    el.className = 'status-banner';
    if (variant === 'error') el.classList.add('status-error');
    if (variant === 'success') el.classList.add('status-success');
    if (variant === 'warn') el.classList.add('status-warn');
  }

  function safeHttpUrl(raw) {
    if (typeof raw !== 'string') return '#unlock';
    const trimmed = raw.trim();
    if (trimmed.startsWith('#') || trimmed.startsWith('/')) return trimmed;
    try {
      const u = new URL(trimmed);
      if (u.protocol === 'http:' || u.protocol === 'https:' || u.protocol === 'mailto:') return u.toString();
    } catch {
      return '#unlock';
    }
    return '#unlock';
  }

  function switchTab(nextMode) {
    state.mode = nextMode;
    const isUrl = nextMode === 'url';
    tabUrl.setAttribute('aria-selected', isUrl ? 'true' : 'false');
    tabHtml.setAttribute('aria-selected', isUrl ? 'false' : 'true');
    panelUrl.hidden = !isUrl;
    panelHtml.hidden = isUrl;
  }

  tabUrl.addEventListener('click', () => switchTab('url'));
  tabHtml.addEventListener('click', () => switchTab('html'));

  [tabUrl, tabHtml].forEach((tab) => {
    tab.addEventListener('keydown', (ev) => {
      if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') {
        ev.preventDefault();
        const next = state.mode === 'url' ? 'html' : 'url';
        switchTab(next);
        (next === 'url' ? tabUrl : tabHtml).focus();
      }
    });
  });

  function getBrandConfig() {
    return {
      agencyName: brandAgencyInput.value.trim() || 'A11yForge Compliance Lab',
      agencyTagline: brandTaglineInput.value.trim() || 'EAA & WCAG 2.2 AA Remediation Partner',
      brandColor: brandColorInput.value.trim() || '#0A6847',
      contactEmail: brandEmailInput.value.trim() || 'compliance@a11yforge.dev',
      unlockUrl: (state.pricing && state.pricing.checkout && state.pricing.checkout.directAudit99Url) || '#unlock'
    };
  }

  function updateLicenseBadge() {
    if (state.licenseInfo && state.licenseInfo.valid) {
      const tierLabel = String(state.licenseInfo.tier || 'pro').toUpperCase();
      licenseStatusPill.textContent = `${tierLabel} LICENSED`;
      licenseStatusPill.className = 'badge badge-emerald';
    } else {
      licenseStatusPill.textContent = 'Preview Mode';
      licenseStatusPill.className = 'badge';
    }
  }

  async function verifyKey(rawKey, silent = false) {
    const trimmed = String(rawKey || '').trim();
    if (!trimmed) {
      state.licenseKey = '';
      state.licenseInfo = { valid: false, tier: null, source: 'none', email: null };
      try { localStorage.removeItem('a11yforge_license_key'); } catch {}
      updateLicenseBadge();
      if (!silent) {
        setStatus(licenseVerifyStatus, 'Please enter a license key to verify.', 'warn');
      }
      return;
    }

    if (!silent) {
      verifyLicenseBtn.disabled = true;
      setStatus(licenseVerifyStatus, 'Verifying license key...', '');
    }

    try {
      const res = await fetch('/api/license/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: trimmed })
      });
      const rawText = await res.text();
      let data = {};
      try {
        data = JSON.parse(rawText);
      } catch {
        data = { valid: false, error: `HTTP ${res.status}: ${rawText.slice(0, 120)}` };
      }
      if (data.valid) {
        state.licenseKey = trimmed;
        state.licenseInfo = data;
        try { localStorage.setItem('a11yforge_license_key', trimmed); } catch {}
        updateLicenseBadge();
        setStatus(
          licenseVerifyStatus,
          `License active (${String(data.tier || 'pro').toUpperCase()} via ${data.source}${data.email ? ` — ${data.email}` : ''}). Full white-label export unlocked.`,
          'success'
        );
      } else {
        state.licenseKey = '';
        state.licenseInfo = { valid: false, tier: null, source: data.source || 'none', email: null };
        try { localStorage.removeItem('a11yforge_license_key'); } catch {}
        updateLicenseBadge();
        if (!silent) {
          setStatus(licenseVerifyStatus, data.error || 'License key is invalid or expired.', 'error');
        }
      }
    } catch (err) {
      if (!silent) {
        setStatus(licenseVerifyStatus, `Verification error: ${err.message}`, 'error');
      }
    } finally {
      verifyLicenseBtn.disabled = false;
    }
  }

  function createDiffPane(title, cssClass, codeText) {
    const box = document.createElement('div');
    box.className = 'diff-box';

    const header = document.createElement('div');
    header.className = `diff-box-header ${cssClass}`;
    header.textContent = title;

    const pre = document.createElement('pre');
    const code = document.createElement('code');
    code.textContent = codeText;
    pre.appendChild(code);

    box.appendChild(header);
    box.appendChild(pre);
    return box;
  }

  function renderViolationsList() {
    violationsList.innerHTML = '';
    const data = state.lastScanResponse;
    if (!data || !data.scanResult) return;

    const filterVal = severityFilter.value;
    const allViolations = Array.isArray(data.scanResult.violations) ? data.scanResult.violations : [];
    const filtered = filterVal === 'all'
      ? allViolations
      : allViolations.filter((v) => String(v.impact || '').toLowerCase() === filterVal);

    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'status-banner status-success';
      empty.textContent = allViolations.length === 0
        ? '100/100 — Zero automated WCAG 2.2 AA or EN 301 549 v3.2.1 violations detected.'
        : `No violations match the "${filterVal}" severity filter.`;
      violationsList.appendChild(empty);
      return;
    }

    filtered.forEach((v, index) => {
      const card = document.createElement('article');
      card.className = 'issue-card';

      const header = document.createElement('div');
      header.className = 'issue-header';

      const left = document.createElement('div');
      const tagsRow = document.createElement('div');
      tagsRow.className = 'issue-tags';

      const impact = String(v.impact || 'moderate').toLowerCase();
      const impactBadge = document.createElement('span');
      impactBadge.className = `badge ${impact === 'critical' ? 'badge-critical' : impact === 'serious' ? 'badge-high' : ''}`;
      impactBadge.textContent = impact.toUpperCase();
      tagsRow.appendChild(impactBadge);

      const clauseTag = document.createElement('span');
      clauseTag.className = 'clause-tag';
      clauseTag.textContent = `EN 301 549 ${v.compliance ? v.compliance.primaryClause : '9.4.1.2'}`;
      tagsRow.appendChild(clauseTag);

      const wcagTag = document.createElement('span');
      wcagTag.className = 'clause-tag';
      wcagTag.textContent = v.compliance ? `${v.compliance.wcagCriterion} (${v.compliance.wcagLevel})` : 'WCAG 2.2 AA';
      tagsRow.appendChild(wcagTag);

      const nodeCountTag = document.createElement('span');
      nodeCountTag.className = 'clause-tag';
      const nodesCount = Array.isArray(v.nodes) ? v.nodes.length : 1;
      nodeCountTag.textContent = `${nodesCount} node(s)`;
      tagsRow.appendChild(nodeCountTag);

      const title = document.createElement('h3');
      title.textContent = `${index + 1}. ${(v.remediation && v.remediation.title) || v.help || v.id}`;

      left.appendChild(tagsRow);
      left.appendChild(title);

      const ruleCode = document.createElement('code');
      ruleCode.textContent = v.id;

      header.appendChild(left);
      header.appendChild(ruleCode);
      card.appendChild(header);

      const exp = document.createElement('p');
      exp.className = 'issue-explanation';
      exp.textContent = (v.remediation && v.remediation.explanation) || v.description || '';
      card.appendChild(exp);

      const selP = document.createElement('p');
      selP.className = 'issue-selector';
      const selStrong = document.createElement('strong');
      selStrong.textContent = 'Target Selector: ';
      const selCode = document.createElement('code');
      selCode.textContent = (v.remediation && v.remediation.targetSelector) || 'element';
      selP.appendChild(selStrong);
      selP.appendChild(selCode);
      card.appendChild(selP);

      const diffCols = document.createElement('div');
      diffCols.className = 'diff-columns';
      diffCols.appendChild(
        createDiffPane('Before (Non-Compliant)', 'diff-box-before', (v.remediation && v.remediation.beforeCode) || '')
      );
      diffCols.appendChild(
        createDiffPane('After (WCAG 2.2 AA Patch)', 'diff-box-after', (v.remediation && v.remediation.afterCode) || '')
      );
      card.appendChild(diffCols);

      if (v.remediation && v.remediation.cssPatch) {
        const cssWrap = document.createElement('div');
        cssWrap.className = 'css-patch-wrap';
        cssWrap.appendChild(createDiffPane('CSS Remediation Patch', 'diff-box-css', v.remediation.cssPatch));
        card.appendChild(cssWrap);

        const actionsRow = document.createElement('div');
        actionsRow.className = 'patch-actions-row';
        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'btn btn-secondary';
        copyBtn.textContent = 'Copy Patch Snippet';
        const copyNote = document.createElement('span');
        copyNote.className = 'sr-status';
        copyNote.setAttribute('role', 'status');
        copyNote.setAttribute('aria-live', 'polite');

        copyBtn.addEventListener('click', async () => {
          const textToCopy = `${v.remediation.afterCode || ''}\n\n${v.remediation.cssPatch || ''}`.trim();
          try {
            await navigator.clipboard.writeText(textToCopy);
            copyNote.textContent = 'Patch copied to clipboard.';
          } catch {
            copyNote.textContent = 'Clipboard permission unavailable — copy manually from patch block.';
          }
        });

        actionsRow.appendChild(copyBtn);
        actionsRow.appendChild(copyNote);
        card.appendChild(actionsRow);
      }

      violationsList.appendChild(card);
    });
  }

  function renderScanResults(response) {
    state.lastScanResponse = response;
    const scan = response.scanResult;
    const summary = scan.summary || {};

    resultsTargetMeta.textContent = `Target: ${scan.finalUrl || scan.scannedTarget} — Title: ${scan.pageTitle || 'Untitled'} — Scanned at ${new Date(scan.scannedAt).toLocaleString()}`;
    kpiDashboard.hidden = false;
    viewerToolbar.hidden = false;
    downloadReportBtn.disabled = false;

    kpiScore.textContent = `${scan.complianceScore} / 100`;
    kpiViolations.textContent = String(summary.totalViolations ?? 0);
    kpiNodes.textContent = String(summary.totalNodesAffected ?? 0);
    kpiPasses.textContent = String(summary.passesCount ?? 0);

    const risk = String(scan.eaaRiskLevel || 'LOW').toUpperCase();
    kpiRisk.textContent = risk;
    kpiRisk.className = 'badge';
    if (risk === 'CRITICAL') kpiRisk.classList.add('badge-critical');
    else if (risk === 'HIGH' || risk === 'MODERATE') kpiRisk.classList.add('badge-high');
    else kpiRisk.classList.add('badge-low');

    exportModeNote.textContent = response.license && response.license.valid
      ? `White-Label Export: ${response.exportMode.toUpperCase()} (${String(response.license.tier || 'pro').toUpperCase()} active)`
      : 'Preview Mode: HTML download exports Teaser Report (top 3 patches + $99 CTA). Verify Pro/Agency key to unlock full export.';

    renderViolationsList();

    eaaStatementBox.hidden = false;
    eaaStatementContent.innerHTML = '';
    if (response.eaaStatement && response.eaaStatement.markdown) {
      const pre = document.createElement('pre');
      pre.className = 'statement-markdown';
      pre.textContent = response.eaaStatement.markdown;
      eaaStatementContent.appendChild(pre);
    } else {
      const notice = document.createElement('div');
      notice.className = 'status-banner status-warn';
      notice.textContent =
        (response.eaaStatement && response.eaaStatement.previewSummary) ||
        'Unlock Pro or Agency license to view and export the full Directive (EU) 2019/882 Legal Accessibility Statement.';
      eaaStatementContent.appendChild(notice);
    }
  }

  async function executeScan(mode, target) {
    runScanBtn.disabled = true;
    demoScanBtn.disabled = true;
    setStatus(scanStatusEl, 'Launching headless Chromium & running WCAG 2.2 AA + EN 301 549 probes...', '');

    try {
      const isTeaser = reportModeSelect.value !== 'full';
      const res = await fetch('/api/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          target,
          brand: getBrandConfig(),
          isTeaser,
          licenseKey: state.licenseKey || undefined
        })
      });
      const rawText = await res.text();
      let data = {};
      try {
        data = JSON.parse(rawText);
      } catch {
        setStatus(scanStatusEl, `HTTP ${res.status} error: ${rawText.slice(0, 140)}`, 'error');
        return;
      }
      if (!res.ok) {
        setStatus(
          scanStatusEl,
          `${data.code ? `[${data.code}] ` : ''}${data.error || 'Audit failed.'}`,
          'error'
        );
        return;
      }

      renderScanResults(data);
      const vCount = data.scanResult.summary.totalViolations;
      setStatus(
        scanStatusEl,
        `Audit complete: Score ${data.scanResult.complianceScore}/100 (${data.scanResult.eaaRiskLevel} risk) with ${vCount} rule violation(s).`,
        vCount === 0 ? 'success' : 'warn'
      );
    } catch (err) {
      setStatus(scanStatusEl, `Network error during scan: ${err.message}`, 'error');
    } finally {
      runScanBtn.disabled = false;
      demoScanBtn.disabled = false;
    }
  }

  scanForm.addEventListener('submit', (ev) => {
    ev.preventDefault();
    if (state.mode === 'url') {
      const val = targetUrlInput.value.trim();
      if (!val) {
        setStatus(scanStatusEl, 'Please enter a valid http:// or https:// URL to scan.', 'error');
        targetUrlInput.focus();
        return;
      }
      executeScan('url', val);
    } else {
      const val = targetHtmlInput.value.trim();
      if (!val) {
        setStatus(scanStatusEl, 'Please paste raw HTML markup or click "Load & Scan Demo Checkout HTML".', 'error');
        targetHtmlInput.focus();
        return;
      }
      executeScan('html', targetHtmlInput.value);
    }
  });

  demoScanBtn.addEventListener('click', () => {
    switchTab('html');
    targetHtmlInput.value = DEMO_CHECKOUT_HTML;
    executeScan('html', DEMO_CHECKOUT_HTML);
  });

  severityFilter.addEventListener('change', renderViolationsList);

  downloadReportBtn.addEventListener('click', async () => {
    if (!state.lastScanResponse || !state.lastScanResponse.scanResult) return;

    downloadReportBtn.disabled = true;
    const isTeaser = reportModeSelect.value !== 'full';

    try {
      const res = await fetch('/api/report/html', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scanResult: state.lastScanResponse.scanResult,
          brand: getBrandConfig(),
          isTeaser,
          licenseKey: state.licenseKey || undefined
        })
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setStatus(scanStatusEl, err.error || 'Failed to generate white-label report.', 'error');
        return;
      }

      const htmlBlob = await res.blob();
      const blobUrl = URL.createObjectURL(htmlBlob);
      const anchor = document.createElement('a');
      anchor.href = blobUrl;
      anchor.download = 'a11yforge-compliance-report.html';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(blobUrl);

      const exportedAsTeaser = !(state.licenseInfo && state.licenseInfo.valid) || isTeaser;
      setStatus(
        scanStatusEl,
        exportedAsTeaser
          ? 'Downloaded white-label Teaser HTML report (unlock a Pro/Agency key for full unredacted export).'
          : 'Downloaded full unlocked white-label HTML report.',
        'success'
      );
    } catch (err) {
      setStatus(scanStatusEl, `Report download error: ${err.message}`, 'error');
    } finally {
      downloadReportBtn.disabled = false;
    }
  });

  copyMcpBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(mcpConfigSnippet.textContent.trim());
      mcpCopyStatus.textContent = 'MCP IDE JSON configuration copied to clipboard.';
    } catch {
      mcpCopyStatus.textContent = 'Clipboard blocked — select and copy the JSON snippet below.';
    }
  });

  openUnlockBtn.addEventListener('click', () => {
    if (typeof unlockModal.showModal === 'function') {
      unlockModal.showModal();
    } else {
      unlockModal.setAttribute('open', 'open');
    }
  });

  closeUnlockBtn.addEventListener('click', () => {
    if (typeof unlockModal.close === 'function') {
      unlockModal.close();
    } else {
      unlockModal.removeAttribute('open');
    }
  });

  verifyLicenseBtn.addEventListener('click', () => verifyKey(licenseKeyInput.value, false));

  async function loadPricing() {
    try {
      const res = await fetch('/api/pricing');
      if (!res.ok) return;
      const pricing = await res.json();
      state.pricing = pricing;

      if (pricing.contactEmail) {
        footerContactLink.textContent = pricing.contactEmail;
        footerContactLink.href = `mailto:${pricing.contactEmail}`;
      }

      pricingTiersContainer.innerHTML = '';
      const tierList = Array.isArray(pricing.tiers)
        ? pricing.tiers
        : pricing.tiers && typeof pricing.tiers === 'object'
          ? Object.values(pricing.tiers)
          : [];

      tierList
        .filter((tier) => Number(tier.priceUsd ?? tier.price ?? 0) > 0)
        .forEach((tier) => {
          const card = document.createElement('article');
          card.className = 'tier-card';

          const h3 = document.createElement('h3');
          h3.textContent = tier.name;
          card.appendChild(h3);

          const price = document.createElement('div');
          price.className = 'tier-price';
          const amount = tier.priceUsd ?? tier.price ?? 0;
          price.textContent = tier.billingLabel || `$${amount} ${tier.billing === 'monthly' ? '/ mo' : 'one-time'}`;
          card.appendChild(price);

          const desc = document.createElement('p');
          desc.className = 'tier-desc';
          desc.textContent = tier.summary || tier.description || '';
          card.appendChild(desc);

          if (Array.isArray(tier.features) && tier.features.length > 0) {
            const ul = document.createElement('ul');
            ul.className = 'tier-features';
            tier.features.forEach((f) => {
              const li = document.createElement('li');
              li.textContent = f;
              ul.appendChild(li);
            });
            card.appendChild(ul);
          }

          pricingTiersContainer.appendChild(card);
        });

      checkoutLinksContainer.innerHTML = '';
      const checkout = pricing.checkout || {};
      const bep20Wallet =
        checkout.usdtBep20Address ||
        checkout.usdtTrc20Address ||
        '0x61515a25cbb855ff66851c8699fdcaf3b5d5fc5b';
      const bep20Contract =
        checkout.usdtBep20Contract ||
        '0x55d398326f99059fF775485246999027B3197955';
      const linkDefs = [
        {
          label: 'Pay Pro Studio (49 USDT)',
          ariaLabel: 'Pay 49 USDT BEP20 for Pro Studio (opens in new tab)',
          href: checkout.usdtProUrl || 'https://jhon-anti.github.io/pay/?sku=a11yforge-pro&amount=49',
          cls: 'btn btn-secondary'
        },
        {
          label: 'Pay DFY Fix Pack (99 USDT)',
          ariaLabel: 'Pay 99 USDT BEP20 for Done-For-You Site Fix Pack (opens in new tab)',
          href: checkout.usdtDfyUrl || 'https://jhon-anti.github.io/pay/?sku=a11yforge-dfy&amount=99',
          cls: 'btn btn-primary'
        },
        {
          label: 'Pay Agency 10-Seat (129 USDT)',
          ariaLabel: 'Pay 129 USDT BEP20 for Agency Team 10-Seat Pack (opens in new tab)',
          href: checkout.usdtAgencyUrl || 'https://jhon-anti.github.io/pay/?sku=a11yforge-agency&amount=129',
          cls: 'btn btn-secondary'
        },
        {
          label: 'Pay Full-Stack Bundle (200 USDT)',
          ariaLabel: 'Pay 200 USDT BEP20 for Full-Stack Bundle (opens in new tab)',
          href: checkout.usdtBundleUrl || 'https://jhon-anti.github.io/pay/?sku=full-bundle-200&amount=200',
          cls: 'btn btn-secondary'
        },
        {
          label: 'Email Invoice — Pro ($49)',
          href: checkout.polarProUrl,
          cls: 'btn btn-secondary'
        },
        {
          label: 'Email Invoice — Agency ($129)',
          href: checkout.polarAgencyUrl,
          cls: 'btn btn-secondary'
        },
        {
          label: 'Email Invoice — DFY ($99)',
          href: checkout.directAudit99Url,
          cls: 'btn btn-secondary'
        }
      ];

      linkDefs.forEach((item) => {
        const a = document.createElement('a');
        a.className = item.cls;
        a.href = safeHttpUrl(item.href);
        if (item.ariaLabel) {
          a.setAttribute('aria-label', item.ariaLabel);
        }
        if (a.href.startsWith('http')) {
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
        }
        a.textContent = item.label;
        checkoutLinksContainer.appendChild(a);
      });

      const usdt = document.createElement('div');
      usdt.className = 'usdt-note';
      usdt.setAttribute('role', 'note');
      usdt.setAttribute('aria-label', 'BEP20 USDT settlement details');
      usdt.appendChild(document.createTextNode('Direct USDT (BEP20 — BNB Smart Chain, Chain ID 56): '));
      const walletCode = document.createElement('code');
      walletCode.textContent = bep20Wallet;
      usdt.appendChild(walletCode);
      usdt.appendChild(document.createTextNode(' · Official BSC USDT Contract: '));
      const contractCode = document.createElement('code');
      contractCode.textContent = bep20Contract;
      usdt.appendChild(contractCode);
      usdt.appendChild(document.createTextNode(' (18 decimals). Do not send on Tron (TRC-20).'));
      checkoutLinksContainer.appendChild(usdt);
    } catch {
      // Non-fatal UI hydration fallback
    }
  }

  // Restore saved license key if present
  try {
    const saved = localStorage.getItem('a11yforge_license_key');
    if (saved) {
      licenseKeyInput.value = saved;
      verifyKey(saved, true);
    }
  } catch {
    // Ignore storage access errors
  }

  loadPricing();
})();
