'use strict';

const { generateEAAStatement, mapToComplianceFrameworks } = require('../compliance/en301549');
const { contrastRatio, parseColorToHex } = require('../remediator/patches');

function escapeHtml(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeHexColor(raw, fallback = '#0A6847') {
  const hex = parseColorToHex(String(raw || '').trim());
  return hex && /^#[0-9A-F]{6}$/.test(hex) ? hex : fallback;
}

function sanitizeUrl(raw, fallback = '#unlock') {
  const val = String(raw || '').trim();
  if (!val) return fallback;
  if (val.startsWith('#') || val.startsWith('/')) return val;
  try {
    const parsed = new URL(val);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'mailto:') {
      return parsed.toString();
    }
  } catch {
    return fallback;
  }
  return fallback;
}

function severityRank(impact) {
  const lvl = String(impact || 'moderate').toLowerCase();
  if (lvl === 'critical') return 0;
  if (lvl === 'serious') return 1;
  if (lvl === 'moderate') return 2;
  return 3;
}

function riskColorTokens(risk) {
  switch (String(risk || '').toUpperCase()) {
    case 'CRITICAL':
      return { fg: '#B42318', bg: '#FDF2F2', border: '#B42318' };
    case 'HIGH':
      return { fg: '#9A5B00', bg: '#FEF6E8', border: '#9A5B00' };
    case 'MODERATE':
      return { fg: '#7A4600', bg: '#FEF9EE', border: '#9A5B00' };
    default:
      return { fg: '#0A6847', bg: '#EBF5F0', border: '#0A6847' };
  }
}

function renderScoreGaugeSvg(score, accentColor) {
  const safeScore = Math.max(0, Math.min(100, Number(score) || 0));
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - safeScore / 100);
  const strokeColor =
    safeScore < 55 ? '#B42318' : safeScore < 75 ? '#9A5B00' : accentColor;

  return `<svg width="136" height="136" viewBox="0 0 136 136" role="img" aria-label="Compliance score ${escapeHtml(String(safeScore))} out of 100">
    <circle cx="68" cy="68" r="${radius}" fill="none" stroke="#E4E9E6" stroke-width="12" />
    <circle cx="68" cy="68" r="${radius}" fill="none" stroke="${escapeHtml(strokeColor)}" stroke-width="12"
      stroke-linecap="round"
      stroke-dasharray="${circumference.toFixed(2)}"
      stroke-dashoffset="${dashOffset.toFixed(2)}"
      transform="rotate(-90 68 68)" />
    <text x="68" y="66" text-anchor="middle" font-family="system-ui, sans-serif" font-size="30" font-weight="700" fill="#101815">${escapeHtml(String(safeScore))}</text>
    <text x="68" y="86" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="600" fill="#4B5853">/ 100</text>
  </svg>`;
}

function renderPatchCard(v, idx) {
  const compliance = v.compliance || mapToComplianceFrameworks(v);
  const rem = v.remediation || {};
  const impact = String(v.impact || 'moderate').toUpperCase();
  const nodes = Array.isArray(v.nodes) ? v.nodes : [];
  const badgeTokens =
    impact === 'CRITICAL'
      ? { bg: '#FDF2F2', fg: '#B42318' }
      : impact === 'SERIOUS'
        ? { bg: '#FEF6E8', fg: '#9A5B00' }
        : { bg: '#F2F4F3', fg: '#4B5853' };

  return `<article class="patch-card">
    <div class="patch-header">
      <div>
        <div class="patch-meta-row">
          <span class="badge" style="background:${badgeTokens.bg};color:${badgeTokens.fg};border-color:${badgeTokens.fg};">${escapeHtml(impact)}</span>
          <span class="clause-chip">EN 301 549 ${escapeHtml(compliance.primaryClause)}</span>
          <span class="clause-chip">WCAG ${escapeHtml(compliance.wcagLevel)}</span>
          <span class="clause-chip">${escapeHtml(String(nodes.length || 1))} node(s)</span>
        </div>
        <h3>${escapeHtml(`${idx + 1}. ${rem.title || v.help || v.id}`)}</h3>
      </div>
      <span class="rule-id"><code>${escapeHtml(v.id)}</code></span>
    </div>
    <p class="patch-desc">${escapeHtml(rem.explanation || v.description || '')}</p>
    <p class="patch-target"><strong>Primary Selector:</strong> <code>${escapeHtml(rem.targetSelector || (nodes[0] && nodes[0].target && nodes[0].target[0]) || 'document')}</code> &middot; <strong>Regulatory Scope:</strong> ${escapeHtml(compliance.usCrossReference || '')}</p>
    <div class="diff-grid">
      <div class="diff-pane">
        <div class="diff-label diff-before">Before (Non-Compliant)</div>
        <pre><code>${escapeHtml(rem.beforeCode || '<!-- See affected element -->')}</code></pre>
      </div>
      <div class="diff-pane">
        <div class="diff-label diff-after">After (WCAG 2.2 AA Patch)</div>
        <pre><code>${escapeHtml(rem.afterCode || '<!-- Apply semantic remediation -->')}</code></pre>
      </div>
    </div>
    ${rem.cssPatch ? `<div class="css-pane">
      <div class="diff-label diff-css">CSS Remediation Patch</div>
      <pre><code>${escapeHtml(rem.cssPatch)}</code></pre>
    </div>` : ''}
  </article>`;
}

/**
 * Render a standalone, XSS-safe, print-ready White-Label HTML Compliance Report.
 */
function renderWhiteLabelReport(scanResult = {}, brandConfig = {}, options = { isTeaser: false }) {
  const isTeaser = Boolean(options && options.isTeaser);
  const agencyName = String(brandConfig.agencyName || 'A11yForge Compliance Lab').trim();
  const agencyTagline = String(brandConfig.agencyTagline || 'EAA & WCAG 2.2 AA Remediation Partner').trim();
  const brandColor = sanitizeHexColor(brandConfig.brandColor, '#0A6847');
  const brandFgOnAccent = (contrastRatio('#FFFFFF', brandColor) || 0) >= 4.5 ? '#FFFFFF' : '#101815';
  const contactEmail = String(brandConfig.contactEmail || 'compliance@a11yforge.dev').trim();
  const unlockUrl = sanitizeUrl(brandConfig.unlockUrl, '#unlock');
  const orgName = String(brandConfig.orgName || scanResult.pageTitle || scanResult.scannedTarget || 'Client Digital Service').trim();

  const score = typeof scanResult.complianceScore === 'number' ? scanResult.complianceScore : 100;
  const risk = String(scanResult.eaaRiskLevel || 'LOW').toUpperCase();
  const riskTokens = riskColorTokens(risk);
  const summary = scanResult.summary || {};
  const violations = Array.isArray(scanResult.violations) ? [...scanResult.violations] : [];
  violations.sort((a, b) => severityRank(a.impact) - severityRank(b.impact));

  const eaaStatement = generateEAAStatement({
    orgName,
    domain: scanResult.finalUrl || scanResult.scannedTarget || 'https://example.com',
    contactEmail,
    scanResult
  });

  const scannedDate = scanResult.scannedAt
    ? new Date(scanResult.scannedAt).toISOString().replace('T', ' ').slice(0, 19) + ' UTC'
    : new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC';

  const visibleViolations = isTeaser ? violations.slice(0, 3) : violations;
  const hiddenViolationsCount = isTeaser ? Math.max(0, violations.length - 3) : 0;

  const matrixRowsHtml = (eaaStatement.vpatRows || []).map((row) => {
    const isFail = row.conformanceLevel !== 'Supports';
    const statusClass = isFail ? 'status-fail' : 'status-pass';
    return `<tr>
      <td><code>${escapeHtml(row.clause)}</code></td>
      <td>${escapeHtml(row.criterion)}</td>
      <td>${escapeHtml(row.level)}</td>
      <td><span class="status-pill ${statusClass}">${escapeHtml(row.conformanceLevel)}</span></td>
      <td>${escapeHtml(row.remarks)}</td>
    </tr>`;
  }).join('');

  const patchesHtml = visibleViolations.length === 0
    ? '<div class="empty-state"><h3>Zero Automated WCAG 2.2 AA Violations Detected</h3><p>All inspected automated checks and custom WCAG 2.2 probes passed cleanly. Continue periodic manual screen-reader verification.</p></div>'
    : visibleViolations.map((v, i) => renderPatchCard(v, i)).join('');

  const teaserLockSection = isTeaser
    ? `<section class="locked-section" aria-labelledby="locked-pack-heading">
        <div class="locked-blur-preview" aria-hidden="true">
          <div class="fake-line long"></div>
          <div class="fake-line medium"></div>
          <div class="fake-line short"></div>
          <div class="fake-line long"></div>
        </div>
        <div class="locked-overlay-card">
          <span class="locked-kicker">Full Remediation Pack &amp; Legal Statement Locked</span>
          <h2 id="locked-pack-heading">Unlock ${escapeHtml(String(hiddenViolationsCount))} Remaining Code Patch(es) &amp; Signed EAA Legal Statement</h2>
          <p>This preview includes your full EN 301 549 risk matrix and top ${escapeHtml(String(visibleViolations.length))} remediation patch(es). Upgrade to receive every copy-paste HTML/CSS fix, full VPAT verification, and your ready-to-publish Directive (EU) 2019/882 Legal Accessibility Statement.</p>
          <a class="unlock-cta" href="${escapeHtml(unlockUrl)}" style="background:${escapeHtml(brandColor)};color:${escapeHtml(brandFgOnAccent)};">
            Unlock Full Remediation Pack ($99)
          </a>
        </div>
      </section>`
    : `<div class="statement-card">
        ${eaaStatement.html}
      </div>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(agencyName)} — EAA &amp; WCAG 2.2 AA Audit Report (${escapeHtml(orgName)})</title>
  <style>
    :root {
      --bg: #F7F8F5;
      --surface: #FFFFFF;
      --border: #D9E0DC;
      --ink: #101815;
      --ink-2: #4B5853;
      --accent: ${escapeHtml(brandColor)};
      --accent-ink: ${escapeHtml(brandFgOnAccent)};
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
      background: var(--bg);
      color: var(--ink);
      line-height: 1.55;
    }
    .report-header {
      background: var(--surface);
      border-bottom: 4px solid var(--accent);
      padding: 24px 32px;
    }
    .header-inner {
      max-width: 1080px;
      margin: 0 auto;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 24px;
      flex-wrap: wrap;
    }
    .agency-kicker {
      font-size: 0.875rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--accent);
      margin-bottom: 4px;
    }
    h1 {
      margin: 0 0 6px;
      font-size: 1.75rem;
      line-height: 1.2;
      color: var(--ink);
    }
    .subtitle {
      margin: 0;
      color: var(--ink-2);
      font-size: 0.95rem;
    }
    .header-actions {
      display: flex;
      gap: 12px;
      align-items: center;
    }
    .print-btn {
      min-height: 44px;
      padding: 10px 18px;
      font-size: 0.95rem;
      font-weight: 600;
      border-radius: 6px;
      border: 1px solid var(--accent);
      background: var(--accent);
      color: var(--accent-ink);
      cursor: pointer;
    }
    .print-btn:focus-visible, a:focus-visible {
      outline: 3px solid var(--accent);
      outline-offset: 2px;
    }
    main {
      max-width: 1080px;
      margin: 0 auto;
      padding: 28px 24px 48px;
    }
    h2 {
      font-size: 1.3rem;
      margin: 32px 0 14px;
      padding-bottom: 8px;
      border-bottom: 1px solid var(--border);
    }
    h3 {
      font-size: 1.05rem;
      margin: 0 0 8px;
    }
    .exec-grid {
      display: grid;
      grid-template-columns: auto 1fr;
      gap: 24px;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 24px;
      align-items: center;
    }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
      gap: 14px;
    }
    .kpi-card {
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 14px;
      background: #FAFBFA;
    }
    .kpi-label {
      font-size: 0.8rem;
      font-weight: 600;
      color: var(--ink-2);
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .kpi-value {
      margin-top: 6px;
      font-size: 1.5rem;
      font-weight: 700;
    }
    .risk-badge {
      display: inline-block;
      margin-top: 6px;
      padding: 4px 10px;
      border-radius: 999px;
      font-size: 0.85rem;
      font-weight: 700;
      border: 1px solid;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 8px;
      overflow: hidden;
      font-size: 0.9rem;
    }
    th, td {
      padding: 11px 14px;
      text-align: left;
      border-bottom: 1px solid var(--border);
      vertical-align: top;
    }
    th {
      background: #F1F4F2;
      font-weight: 700;
      color: var(--ink);
    }
    .status-pill {
      display: inline-block;
      padding: 2px 9px;
      border-radius: 4px;
      font-size: 0.8rem;
      font-weight: 700;
      white-space: nowrap;
    }
    .status-pass {
      background: #EBF5F0;
      color: #0A6847;
    }
    .status-fail {
      background: #FDF2F2;
      color: #B42318;
    }
    .patch-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 20px;
      margin-bottom: 18px;
      break-inside: avoid;
    }
    .patch-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      flex-wrap: wrap;
    }
    .patch-meta-row {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
      margin-bottom: 8px;
    }
    .badge, .clause-chip {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 4px;
      font-size: 0.78rem;
      font-weight: 700;
      border: 1px solid var(--border);
      background: #F4F6F5;
      color: var(--ink);
    }
    .patch-desc, .patch-target {
      color: var(--ink-2);
      font-size: 0.92rem;
      margin: 8px 0;
    }
    .diff-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
      gap: 12px;
      margin-top: 12px;
    }
    .diff-pane, .css-pane {
      border: 1px solid var(--border);
      border-radius: 6px;
      background: #F8FAF9;
      overflow: hidden;
    }
    .css-pane { margin-top: 12px; }
    .diff-label {
      padding: 6px 12px;
      font-size: 0.78rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      border-bottom: 1px solid var(--border);
    }
    .diff-before { background: #FDF2F2; color: #B42318; }
    .diff-after { background: #EBF5F0; color: #0A6847; }
    .diff-css { background: #EEF2F0; color: #101815; }
    pre {
      margin: 0;
      padding: 12px;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
      font-size: 0.84rem;
      line-height: 1.45;
    }
    code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    }
    .statement-card, .empty-state {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 24px;
      margin-top: 24px;
    }
    .locked-section {
      position: relative;
      margin-top: 24px;
      border: 2px dashed var(--accent);
      border-radius: 10px;
      background: var(--surface);
      padding: 28px;
      overflow: hidden;
    }
    .locked-blur-preview {
      filter: blur(4px);
      opacity: 0.35;
      pointer-events: none;
      margin-bottom: 18px;
    }
    .fake-line {
      height: 14px;
      background: #CBD5CF;
      border-radius: 4px;
      margin-bottom: 10px;
    }
    .fake-line.long { width: 92%; }
    .fake-line.medium { width: 70%; }
    .fake-line.short { width: 45%; }
    .locked-overlay-card {
      position: relative;
      z-index: 1;
      max-width: 680px;
      margin: 0 auto;
      text-align: center;
    }
    .locked-kicker {
      display: inline-block;
      padding: 4px 10px;
      border-radius: 999px;
      background: #FEF6E8;
      color: #9A5B00;
      font-size: 0.8rem;
      font-weight: 700;
      text-transform: uppercase;
      margin-bottom: 10px;
    }
    .unlock-cta {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-height: 44px;
      padding: 12px 24px;
      border-radius: 6px;
      font-weight: 700;
      text-decoration: none;
      margin-top: 8px;
    }
    footer {
      max-width: 1080px;
      margin: 0 auto;
      padding: 18px 24px 36px;
      color: var(--ink-2);
      font-size: 0.85rem;
      border-top: 1px solid var(--border);
    }
    @media (max-width: 720px) {
      .exec-grid { grid-template-columns: 1fr; }
    }
    @media print {
      body { background: #FFFFFF; }
      .header-actions { display: none; }
      .report-header { padding: 12px 0; }
      main { padding: 12px 0; }
      .patch-card, .exec-grid, .statement-card { break-inside: avoid; }
      a[href]:after { content: " (" attr(href) ")"; font-size: 0.8em; color: #4B5853; }
    }
  </style>
</head>
<body>
  <header class="report-header">
    <div class="header-inner">
      <div>
        <div class="agency-kicker">${escapeHtml(agencyName)} &mdash; ${escapeHtml(agencyTagline)}</div>
        <h1>EAA &amp; WCAG 2.2 AA Accessibility Audit Report</h1>
        <p class="subtitle">
          <strong>Target:</strong> ${escapeHtml(scanResult.finalUrl || scanResult.scannedTarget || 'Inline HTML')} &middot;
          <strong>Organization:</strong> ${escapeHtml(orgName)} &middot;
          <strong>Audited:</strong> ${escapeHtml(scannedDate)}
        </p>
      </div>
      <div class="header-actions">
        <button type="button" class="print-btn" onclick="window.print()">Print / Save PDF</button>
      </div>
    </div>
  </header>

  <main>
    <section class="exec-grid" aria-label="Executive Compliance Summary">
      <div>${renderScoreGaugeSvg(score, brandColor)}</div>
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">EAA Risk Level</div>
          <span class="risk-badge" style="background:${riskTokens.bg};color:${riskTokens.fg};border-color:${riskTokens.border};">${escapeHtml(risk)}</span>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Violations</div>
          <div class="kpi-value">${escapeHtml(String(summary.totalViolations ?? violations.length))}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Critical / Serious</div>
          <div class="kpi-value">${escapeHtml(String((summary.critical || 0) + (summary.serious || 0)))}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Elements Affected</div>
          <div class="kpi-value">${escapeHtml(String(summary.totalNodesAffected ?? 0))}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Checks Passed</div>
          <div class="kpi-value">${escapeHtml(String(summary.passesCount ?? 0))}</div>
        </div>
      </div>
    </section>

    <section aria-labelledby="clause-matrix-heading">
      <h2 id="clause-matrix-heading">EN 301 549 v3.2.1 &amp; WCAG 2.2 AA Clause Matrix</h2>
      <table>
        <thead>
          <tr>
            <th scope="col">Clause</th>
            <th scope="col">WCAG 2.2 Criterion</th>
            <th scope="col">Level</th>
            <th scope="col">Status</th>
            <th scope="col">Audit Findings</th>
          </tr>
        </thead>
        <tbody>
          ${matrixRowsHtml}
        </tbody>
      </table>
    </section>

    <section aria-labelledby="patches-heading">
      <h2 id="patches-heading">Deterministic Before / After Code Remediation Patches${isTeaser ? ' (Top 3 Preview)' : ''}</h2>
      ${patchesHtml}
    </section>

    ${teaserLockSection}
  </main>

  <footer>
    Prepared by <strong>${escapeHtml(agencyName)}</strong> &middot;
    Contact: <a href="mailto:${escapeHtml(contactEmail)}">${escapeHtml(contactEmail)}</a> &middot;
    Standards: Directive (EU) 2019/882 (EAA), EN 301 549 v3.2.1, WCAG 2.2 AA, ADA Title III.
  </footer>
</body>
</html>`;
}

module.exports = {
  renderWhiteLabelReport
};
