'use strict';

const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');
const { chromium } = require('playwright-core');

const { scanTarget } = require('../src/scanner/engine');
const { mapToComplianceFrameworks, generateEAAStatement } = require('../src/compliance/en301549');
const { contrastRatio, suggestNearestAAColor, generateCodeRemediation } = require('../src/remediator/patches');
const { renderWhiteLabelReport } = require('../src/reports/whitelabel');
const { generateOfflineLicenseKey, verifyLicenseKey } = require('../src/billing/licensing');
const { createApp } = require('../src/server/index');

const ROOT_DIR = path.resolve(__dirname, '..');

function runMcpSession(messages, timeoutMs = 30000) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(ROOT_DIR, 'src/mcp/server.js')], {
      cwd: ROOT_DIR,
      stdio: ['pipe', 'pipe', 'pipe']
    });

    let stdout = '';
    let stderr = '';
    let settled = false;

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        child.kill('SIGKILL');
        reject(new Error(`MCP server timed out after ${timeoutMs}ms.\nStderr:\n${stderr}`));
      }
    }, timeoutMs);

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString('utf8');
    });

    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString('utf8');
    });

    child.on('error', (err) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(err);
      }
    });

    child.on('close', (code) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve({ code, stdout, stderr });
      }
    });

    for (const msg of messages) {
      child.stdin.write(`${JSON.stringify(msg)}\n`);
    }
    child.stdin.end();
  });
}

async function test1ContrastRemediator() {
  const result = suggestNearestAAColor('#888888', '#ffffff', 4.5);
  assert.equal(typeof result.suggestedFg, 'string', 'suggestedFg should be a string');
  assert.match(result.suggestedFg, /^#[0-9A-F]{6}$/i, 'suggestedFg should be a 6-digit hex color');

  const computedRatio = contrastRatio(result.suggestedFg, '#ffffff');
  assert.ok(computedRatio !== null && computedRatio >= 4.5, `Expected contrastRatio >= 4.5, got ${computedRatio}`);
  assert.ok(result.newRatio >= 4.5, `Expected newRatio >= 4.5, got ${result.newRatio}`);
  assert.equal(result.changed, true, 'Expected #888888 on #ffffff to require adjustment');

  const remediation = generateCodeRemediation({
    id: 'color-contrast',
    nodes: [
      {
        target: ['.muted-copy'],
        html: '<p class="muted-copy" style="color: #888888; background-color: #ffffff;">Low contrast copy</p>',
        any: [
          {
            data: {
              fgColor: '#888888',
              bgColor: '#ffffff',
              expectedContrastRatio: 4.5
            }
          }
        ]
      }
    ]
  });

  assert.equal(typeof remediation.beforeCode, 'string');
  assert.ok(remediation.beforeCode.trim().length > 0, 'beforeCode must be non-empty');
  assert.equal(typeof remediation.afterCode, 'string');
  assert.ok(remediation.afterCode.trim().length > 0, 'afterCode must be non-empty');
  assert.equal(typeof remediation.cssPatch, 'string');
  assert.ok(remediation.cssPatch.trim().length > 0, 'cssPatch must be non-empty');
}

async function test2En301549AndEaaStatement() {
  const imgMapped = mapToComplianceFrameworks({ id: 'image-alt', tags: ['wcag2a', 'wcag111'] });
  assert.equal(imgMapped.primaryClause, '9.1.1.1');
  assert.ok(imgMapped.en301549Clauses.includes('9.1.1.1'));
  assert.equal(imgMapped.wcagLevel, 'A');

  const contrastMapped = mapToComplianceFrameworks({ id: 'color-contrast', tags: ['wcag2aa', 'wcag143'] });
  assert.equal(contrastMapped.primaryClause, '9.1.4.3');
  assert.ok(contrastMapped.en301549Clauses.includes('9.1.4.3'));
  assert.equal(contrastMapped.wcagLevel, 'AA');

  const targetMapped = mapToComplianceFrameworks({ id: 'target-size-minimum', tags: ['wcag22aa', 'wcag258'] });
  assert.equal(targetMapped.primaryClause, '9.2.5.8');
  assert.ok(targetMapped.en301549Clauses.includes('9.2.5.8'));

  const statement = generateEAAStatement({
    orgName: 'Acme Commerce GmbH',
    domain: 'https://acme.eu',
    contactEmail: 'accessibility@acme.eu',
    scanResult: {
      complianceScore: 64,
      scannedAt: '2026-12-15T12:00:00.000Z',
      summary: { critical: 1 },
      violations: [
        {
          id: 'color-contrast',
          impact: 'serious',
          help: 'Elements must meet minimum color contrast ratio thresholds',
          nodes: [{ target: ['.price-tag'] }],
          compliance: contrastMapped
        }
      ]
    }
  });

  for (const output of [statement.markdown, statement.html]) {
    assert.ok(output.includes('Directive (EU) 2019/882'), 'Statement must reference Directive (EU) 2019/882');
    assert.ok(output.includes('EN 301 549'), 'Statement must reference EN 301 549');
    assert.ok(output.includes('Acme Commerce GmbH'), 'Statement must include orgName');
    assert.ok(output.includes('accessibility@acme.eu'), 'Statement must include contactEmail');
  }
  assert.ok(Array.isArray(statement.vpatRows) && statement.vpatRows.length >= 15, 'Expected populated vpatRows matrix');
}

async function test3HeadlessScanner() {
  const flawedHtml = `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Flawed Accessibility Fixture</title>
  <style>
    body { background: #ffffff; color: #111111; font-family: sans-serif; }
    .low-contrast { color: #aaaaaa; background-color: #ffffff; font-size: 14px; }
    #tiny-btn { width: 18px; height: 18px; min-width: 0; min-height: 0; padding: 0; border: 0; font-size: 10px; line-height: 1; }
  </style>
</head>
<body>
  <main>
    <h1>Checkout Form</h1>
    <img src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==">
    <p class="low-contrast">Terms and conditions in low contrast #aaaaaa on #ffffff.</p>
    <form>
      <input type="text" name="email">
      <button id="tiny-btn" type="button" aria-label="Close">x</button>
    </form>
  </main>
</body>
</html>`;

  const result = await scanTarget({ html: flawedHtml });

  assert.equal(typeof result.complianceScore, 'number');
  assert.ok(result.complianceScore < 75, `Expected complianceScore < 75, got ${result.complianceScore}`);
  assert.ok(result.summary.totalViolations >= 4, `Expected totalViolations >= 4, got ${result.summary.totalViolations}`);

  const ruleIds = new Set(result.violations.map((v) => v.id));
  assert.ok(ruleIds.has('target-size-minimum'), `Expected target-size-minimum in [${[...ruleIds].join(', ')}]`);
  assert.ok(ruleIds.has('image-alt'), `Expected image-alt in [${[...ruleIds].join(', ')}]`);
  assert.ok(ruleIds.has('color-contrast'), `Expected color-contrast in [${[...ruleIds].join(', ')}]`);
  assert.ok(ruleIds.has('label'), `Expected label in [${[...ruleIds].join(', ')}]`);
  assert.ok(ruleIds.has('html-has-lang'), `Expected html-has-lang in [${[...ruleIds].join(', ')}]`);

  for (const v of result.violations) {
    assert.ok(v.compliance && v.compliance.primaryClause, `Missing EN 301 549 mapping on ${v.id}`);
    assert.ok(v.remediation && v.remediation.cssPatch, `Missing remediation patch on ${v.id}`);
  }
}

async function test4OfflineLicensing() {
  const key = generateOfflineLicenseKey('buyer@acme.eu', 'pro');
  assert.match(key, /^A11Y-PRO-[A-Za-z0-9_-]+\.[a-f0-9]{16}$/);

  const verified = await verifyLicenseKey(key);
  assert.equal(verified.valid, true);
  assert.equal(verified.tier, 'pro');
  assert.equal(verified.email, 'buyer@acme.eu');
  assert.equal(verified.source, 'offline');

  const lastChar = key.slice(-1);
  const flippedChar = lastChar === 'a' ? 'b' : 'a';
  const tamperedKey = key.slice(0, -1) + flippedChar;

  const tamperedResult = await verifyLicenseKey(tamperedKey);
  assert.equal(tamperedResult.valid, false, 'Mutating signature character must invalidate license key');
}

async function test5McpStdioServer() {
  const messages = [
    {
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2024-11-05',
        capabilities: {},
        clientInfo: { name: 'a11yforge-test', version: '1.0.0' }
      }
    },
    {
      jsonrpc: '2.0',
      method: 'notifications/initialized'
    },
    {
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/list'
    },
    {
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: {
        name: 'fix_color_contrast',
        arguments: {
          foregroundHex: '#888888',
          backgroundHex: '#ffffff',
          minRatio: 4.5
        }
      }
    },
    {
      jsonrpc: '2.0',
      id: 4,
      method: 'tools/call',
      params: {
        name: 'audit_html',
        arguments: {
          html: '<html><head><title>MCP Audit</title></head><body><main><h1>Hi</h1><img src="x.png"></main></body></html>'
        }
      }
    }
  ];

  const { code, stdout, stderr } = await runMcpSession(messages);
  assert.equal(code, 0, `Expected MCP server exit code 0, got ${code}. Stderr:\n${stderr}`);

  const lines = stdout
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  assert.equal(lines.length, 4, `Expected exactly 4 JSON-RPC responses on stdout, got ${lines.length}:\n${stdout}`);

  const responses = lines.map((line, idx) => {
    try {
      return JSON.parse(line);
    } catch (err) {
      throw new Error(`Invalid JSON on stdout line ${idx + 1}: ${line}\n${err.message}`);
    }
  });

  const byId = new Map(responses.map((r) => [r.id, r]));

  const initRes = byId.get(1);
  assert.ok(initRes && initRes.result, 'Missing initialize response');
  assert.equal(initRes.result.serverInfo.name, 'a11yforge-mcp');

  const listRes = byId.get(2);
  assert.ok(listRes && listRes.result && Array.isArray(listRes.result.tools), 'Missing tools/list result');
  assert.equal(listRes.result.tools.length, 4);
  assert.deepEqual(
    listRes.result.tools.map((t) => t.name),
    ['audit_url', 'audit_html', 'generate_eaa_statement', 'fix_color_contrast']
  );

  const contrastRes = byId.get(3);
  assert.ok(contrastRes && contrastRes.result && !contrastRes.result.isError, 'fix_color_contrast should succeed');
  const contrastPayload = JSON.parse(contrastRes.result.content[0].text);
  assert.ok(contrastPayload.newRatio >= 4.5, `Expected MCP contrast newRatio >= 4.5, got ${contrastPayload.newRatio}`);

  const auditRes = byId.get(4);
  assert.ok(auditRes && auditRes.result && !auditRes.result.isError, 'audit_html should succeed');
  const auditPayload = JSON.parse(auditRes.result.content[0].text);
  assert.ok(auditPayload.summary.totalViolations >= 2, 'audit_html should report image-alt and html-has-lang');
  const auditIds = new Set(auditPayload.violations.map((v) => v.id));
  assert.ok(auditIds.has('image-alt'));
  assert.ok(auditIds.has('html-has-lang'));
}

async function test6SsrfProtection() {
  await assert.rejects(
    () => scanTarget({ url: 'http://127.0.0.1:22', allowLocalhost: false }),
    (err) => err && err.code === 'SSRF_BLOCKED'
  );

  await assert.rejects(
    () => scanTarget({ url: 'http://169.254.169.254/latest/meta-data/', allowLocalhost: false }),
    (err) => err && err.code === 'SSRF_BLOCKED'
  );
}

async function test7WhiteLabelTeaserVsFull() {
  const violations = [
    {
      id: 'image-alt',
      impact: 'critical',
      help: 'Images must have alternate text',
      nodes: [{ target: ['img.hero'], html: '<img class="hero" src="x.png"><script>alert(1)</script>' }],
      remediation: {
        title: 'Add alt text',
        explanation: 'Missing alt text',
        targetSelector: 'img.hero',
        beforeCode: '<img class="hero" src="x.png"><script>alert(1)</script>',
        afterCode: '<img class="hero" src="x.png" alt="Hero">',
        cssPatch: '/* none */'
      }
    },
    {
      id: 'color-contrast',
      impact: 'serious',
      help: 'Color contrast too low',
      nodes: [{ target: ['.muted'] }],
      remediation: {
        title: 'Increase contrast',
        explanation: 'Low contrast',
        targetSelector: '.muted',
        beforeCode: '<p class="muted">Text</p>',
        afterCode: '<p class="muted">Text</p>',
        cssPatch: '.muted { color: #595959; }'
      }
    },
    {
      id: 'label',
      impact: 'critical',
      help: 'Form elements must have labels',
      nodes: [{ target: ['input[name="email"]'] }],
      remediation: {
        title: 'Add label',
        explanation: 'Input missing label',
        targetSelector: 'input[name="email"]',
        beforeCode: '<input name="email">',
        afterCode: '<label for="email">Email</label><input id="email" name="email">',
        cssPatch: 'label { display: block; }'
      }
    },
    {
      id: 'html-has-lang',
      impact: 'serious',
      help: 'html element must have a lang attribute',
      nodes: [{ target: ['html'] }],
      remediation: {
        title: 'Add lang attribute',
        explanation: 'Missing lang',
        targetSelector: 'html',
        beforeCode: '<html>',
        afterCode: '<html lang="en">',
        cssPatch: '/* none */'
      }
    },
    {
      id: 'target-size-minimum',
      impact: 'moderate',
      help: 'Targets must be at least 24x24px',
      nodes: [{ target: ['#tiny-btn'] }],
      remediation: {
        title: 'Enlarge tap target',
        explanation: 'Too small',
        targetSelector: '#tiny-btn',
        beforeCode: '<button id="tiny-btn">x</button>',
        afterCode: '<button id="tiny-btn">x</button>',
        cssPatch: '#tiny-btn { min-width: 44px; min-height: 44px; }'
      }
    }
  ];

  const mockScanResult = {
    scannedTarget: 'https://client.example.eu',
    finalUrl: 'https://client.example.eu',
    pageTitle: 'Client Storefront',
    scannedAt: '2026-12-15T12:00:00.000Z',
    complianceScore: 52,
    eaaRiskLevel: 'CRITICAL',
    summary: {
      totalViolations: 5,
      totalNodesAffected: 5,
      critical: 2,
      serious: 2,
      moderate: 1,
      minor: 0,
      passesCount: 20
    },
    violations
  };

  const brandConfig = {
    agencyName: 'Nordic Digital Accessibility <script>alert(1)</script>',
    agencyTagline: 'EU EAA Compliance Studio',
    brandColor: '#0A6847',
    contactEmail: 'audit@nordic-a11y.eu',
    orgName: 'Acme Shop <script>alert(1)</script>',
    unlockUrl: 'https://buy.polar.sh/test-unlock'
  };

  const teaserHtml = renderWhiteLabelReport(mockScanResult, brandConfig, { isTeaser: true });
  const fullHtml = renderWhiteLabelReport(mockScanResult, brandConfig, { isTeaser: false });

  for (const html of [teaserHtml, fullHtml]) {
    assert.equal(html.includes('<script>alert(1)</script>'), false, 'Raw XSS <script> payload must never appear unescaped');
    assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'), 'Escaped script text should be safely rendered');
    assert.ok(html.includes('Nordic Digital Accessibility'), 'Custom agency name must be preserved');
  }

  const teaserCardCount = (teaserHtml.match(/<article class="patch-card">/g) || []).length;
  const fullCardCount = (fullHtml.match(/<article class="patch-card">/g) || []).length;

  assert.equal(teaserCardCount, 3, `Teaser report should gate patches to 3, got ${teaserCardCount}`);
  assert.equal(fullCardCount, 5, `Full report should render all 5 patches, got ${fullCardCount}`);
  assert.ok(teaserHtml.includes('Unlock 2 Remaining Code Patch(es)'), 'Teaser report should show unlock prompt for 2 hidden patches');
  assert.equal(teaserHtml.includes('class="eaa-legal-statement"'), false, 'Teaser report must gate full EAA legal statement');
  assert.ok(fullHtml.includes('class="eaa-legal-statement"'), 'Full report must include full EAA legal statement');
}

async function test8WebStudioEndToEnd() {
  const app = createApp();
  const server = await new Promise((resolve) => {
    const srv = app.listen(0, '127.0.0.1', () => resolve(srv));
  });
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  const chromePath = process.env.CHROME_PATH || '/usr/bin/google-chrome';

  let browser;
  try {
    browser = await chromium.launch({
      executablePath: chromePath,
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage'
      ]
    });

    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();

    const consoleErrors = [];
    const pageErrors = [];
    const httpErrors = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(err.message || String(err));
    });
    page.on('response', (res) => {
      if (res.status() >= 400) {
        httpErrors.push(`${res.status()} ${res.url()}`);
      }
    });

    await page.goto(baseUrl, { waitUntil: 'networkidle' });

    assert.deepEqual(consoleErrors, [], `Unexpected console errors: ${consoleErrors.join('; ')}`);
    assert.deepEqual(pageErrors, [], `Unexpected page errors: ${pageErrors.join('; ')}`);
    assert.deepEqual(httpErrors, [], `Unexpected HTTP >= 400 responses on load: ${httpErrors.join('; ')}`);

    await page.click('#demo-scan-btn');

    await page.waitForFunction(
      () => {
        const el = document.getElementById('kpi-score');
        return el && /^\d+\s*\/\s*100$/.test(el.textContent.trim());
      },
      { timeout: 25000 }
    );

    const scoreText = await page.textContent('#kpi-score');
    const numericScore = parseInt(scoreText, 10);
    assert.ok(Number.isFinite(numericScore) && numericScore < 75, `Expected numeric score < 75, got "${scoreText}"`);

    const violationSummary = await page.evaluate(() => {
      const list = document.getElementById('violations-list');
      const cards = list ? list.querySelectorAll('.issue-card') : [];
      const text = list ? list.textContent : '';
      const beforeDiffs = list ? list.querySelectorAll('.diff-box-before') : [];
      const afterDiffs = list ? list.querySelectorAll('.diff-box-after') : [];
      return {
        cardCount: cards.length,
        hasEn301549: text.includes('EN 301 549'),
        beforeCount: beforeDiffs.length,
        afterCount: afterDiffs.length
      };
    });

    assert.ok(violationSummary.cardCount >= 4, `Expected >= 4 violation cards, got ${violationSummary.cardCount}`);
    assert.equal(violationSummary.hasEn301549, true, 'Expected EN 301 549 badges in #violations-list');
    assert.ok(violationSummary.beforeCount >= 4, 'Expected Before diff blocks in #violations-list');
    assert.ok(violationSummary.afterCount >= 4, 'Expected After diff blocks in #violations-list');

    await page.fill('#brand-agency', 'Andes Digital Lab');
    const [reportResponse] = await Promise.all([
      page.waitForResponse(
        (res) => res.url().endsWith('/api/report/html') && res.request().method() === 'POST',
        { timeout: 15000 }
      ),
      page.click('#download-report-btn')
    ]);

    assert.equal(reportResponse.status(), 200, `Expected POST /api/report/html 200, got ${reportResponse.status()}`);
    const contentType = reportResponse.headers()['content-type'] || '';
    assert.ok(contentType.includes('text/html'), `Expected text/html content-type, got "${contentType}"`);
    const reportHtml = await reportResponse.text();
    assert.ok(reportHtml.includes('Andes Digital Lab'), 'Downloaded HTML report must include custom agency name "Andes Digital Lab"');

    await page.click('#open-unlock-btn');
    const qaKey = generateOfflineLicenseKey('qa@andes.bo', 'pro');
    await page.fill('#license-key-input', qaKey);
    await page.click('#verify-license-btn');

    await page.waitForFunction(
      () => {
        const pill = document.getElementById('license-status-pill');
        return pill && pill.textContent.trim() === 'PRO LICENSED';
      },
      { timeout: 10000 }
    );

    const pillText = (await page.textContent('#license-status-pill')).trim();
    assert.equal(pillText, 'PRO LICENSED');

    assert.deepEqual(consoleErrors, [], `Unexpected console errors during E2E flow: ${consoleErrors.join('; ')}`);
    assert.deepEqual(pageErrors, [], `Unexpected page errors during E2E flow: ${pageErrors.join('; ')}`);
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    await new Promise((resolve) => server.close(resolve));
  }
}

async function main() {
  const tests = [
    ['Test 1 — Contrast Remediator', test1ContrastRemediator],
    ['Test 2 — EN 301 549 & EAA Statement', test2En301549AndEaaStatement],
    ['Test 3 — Headless Chrome + axe + WCAG 2.2 Scanner', test3HeadlessScanner],
    ['Test 4 — Offline HMAC Licensing', test4OfflineLicensing],
    ['Test 5 — MCP Stdio JSON-RPC Server', test5McpStdioServer],
    ['Test 6 — SSRF Protection', test6SsrfProtection],
    ['Test 7 — White-Label Teaser vs Full Report', test7WhiteLabelTeaserVsFull],
    ['Test 8 — Full End-to-End Web Studio Browser UI Verification', test8WebStudioEndToEnd]
  ];

  let passed = 0;
  for (const [name, fn] of tests) {
    const start = Date.now();
    try {
      await fn();
      const ms = Date.now() - start;
      console.log(`PASS ${name} (${ms}ms)`);
      passed++;
    } catch (err) {
      const ms = Date.now() - start;
      console.error(`FAIL ${name} (${ms}ms)`);
      console.error(err && err.stack ? err.stack : err);
      process.exitCode = 1;
    }
  }

  console.log(`\nSummary: ${passed}/${tests.length} tests passed.`);
}

main();
