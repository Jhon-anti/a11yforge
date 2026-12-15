'use strict';

const dns = require('dns');
const net = require('net');
const { chromium } = require('playwright-core');
const axe = require('axe-core');
const { mapToComplianceFrameworks } = require('../compliance/en301549');
const { generateCodeRemediation } = require('../remediator/patches');

const CHROME_EXECUTABLE = process.env.CHROME_PATH || '/usr/bin/google-chrome';

const BOT_BLOCK_PATTERNS = [
  /just a moment\.\.\./i,
  /attention required!\s*\|\s*cloudflare/i,
  /verify you are human/i,
  /\baccess denied\b/i,
  /\bcf-challenge\b/i,
  /cf-browser-verification/i
];

function isPrivateIPv4(ip) {
  const parts = ip.split('.').map((part) => Number(part));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 10) return true; // 10.0.0.0/8 RFC1918
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 RFC1918
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 RFC1918
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & metadata
  if (a === 0) return true; // 0.0.0.0/8 this network
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a >= 224) return true; // 224.0.0.0/4 multicast + 240.0.0.0/4 reserved/broadcast
  return false;
}

function expandIPv6(ip) {
  const clean = ip.split('%')[0].toLowerCase();
  const halves = clean.split('::');
  if (halves.length > 2) return null;

  const parseGroups = (part) => {
    if (!part) return [];
    const tokens = part.split(':');
    const out = [];
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      if (tok.includes('.')) {
        const ipv4Parts = tok.split('.').map(Number);
        if (ipv4Parts.length !== 4 || ipv4Parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
          return null;
        }
        out.push((ipv4Parts[0] << 8) | ipv4Parts[1]);
        out.push((ipv4Parts[2] << 8) | ipv4Parts[3]);
      } else {
        if (!/^[0-9a-f]{1,4}$/.test(tok)) return null;
        out.push(parseInt(tok, 16));
      }
    }
    return out;
  };

  const left = parseGroups(halves[0]);
  if (!left) return null;

  if (halves.length === 1) {
    return left.length === 8 ? left : null;
  }

  const right = parseGroups(halves[1]);
  if (!right) return null;
  const missing = 8 - (left.length + right.length);
  if (missing < 0) return null;
  return [...left, ...new Array(missing).fill(0), ...right];
}

function isPrivateIPv6(ip) {
  const groups = expandIPv6(ip);
  if (!groups) return true;

  const isAllZero = groups.every((g) => g === 0);
  if (isAllZero) return true; // :: unspecified

  const isLoopback = groups.slice(0, 7).every((g) => g === 0) && groups[7] === 1;
  if (isLoopback) return true; // ::1

  // IPv4-mapped ::ffff:a.b.c.d
  const isV4Mapped = groups.slice(0, 5).every((g) => g === 0) && groups[5] === 0xffff;
  if (isV4Mapped) {
    const ipv4 = `${groups[6] >> 8}.${groups[6] & 0xff}.${groups[7] >> 8}.${groups[7] & 0xff}`;
    return isPrivateIPv4(ipv4);
  }

  // IPv4-compatible ::a.b.c.d
  const isV4Compat = groups.slice(0, 6).every((g) => g === 0) && (groups[6] !== 0 || groups[7] > 1);
  if (isV4Compat) {
    const ipv4 = `${groups[6] >> 8}.${groups[6] & 0xff}.${groups[7] >> 8}.${groups[7] & 0xff}`;
    return isPrivateIPv4(ipv4);
  }

  // fc00::/7 Unique Local Address
  if ((groups[0] & 0xfe00) === 0xfc00) return true;

  // fe80::/10 Link-local
  if ((groups[0] & 0xffc0) === 0xfe80) return true;

  // ff00::/8 Multicast
  if ((groups[0] & 0xff00) === 0xff00) return true;

  return false;
}

function isPrivateOrReservedIp(ip) {
  const clean = String(ip || '').trim().split('%')[0];
  const version = net.isIP(clean);
  if (version === 4) return isPrivateIPv4(clean);
  if (version === 6) return isPrivateIPv6(clean);
  return true;
}

function makeCodedError(message, code) {
  const err = new Error(message);
  err.code = code;
  return err;
}

/**
 * Validate that a URL uses http(s) and does not resolve to localhost or private/reserved network ranges.
 * @param {string} rawUrl
 * @param {boolean} [allowLocalhost=false]
 * @returns {Promise<{ parsed: URL, hostname: string, addresses: string[] }>}
 */
async function validatePublicUrl(rawUrl, allowLocalhost = false) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    throw makeCodedError('A non-empty URL string is required.', 'INVALID_URL');
  }

  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw makeCodedError(`Malformed URL: ${rawUrl}`, 'INVALID_URL');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw makeCodedError(
      `Unsupported protocol "${parsed.protocol}". Only http: and https: URLs are permitted.`,
      'SSRF_BLOCKED'
    );
  }

  const host = parsed.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '').toLowerCase();
  if (!host) {
    throw makeCodedError('URL hostname is missing.', 'INVALID_URL');
  }

  if (allowLocalhost) {
    return { parsed, hostname: host, addresses: [] };
  }

  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localdomain') ||
    host.endsWith('.arpa')
  ) {
    throw makeCodedError(`Blocked private/local hostname "${host}" (SSRF protection).`, 'SSRF_BLOCKED');
  }

  if (net.isIP(host) !== 0) {
    if (isPrivateOrReservedIp(host)) {
      throw makeCodedError(`Blocked private or reserved IP address "${host}" (SSRF protection).`, 'SSRF_BLOCKED');
    }
    return { parsed, hostname: host, addresses: [host] };
  }

  let records;
  try {
    records = await dns.promises.lookup(host, { all: true });
  } catch (err) {
    throw makeCodedError(`DNS resolution failed for "${host}": ${err.message}`, 'DNS_LOOKUP_FAILED');
  }

  if (!Array.isArray(records) || records.length === 0) {
    throw makeCodedError(`No DNS records resolved for "${host}".`, 'DNS_LOOKUP_FAILED');
  }

  const addresses = [];
  for (const rec of records) {
    if (!rec || !rec.address || isPrivateOrReservedIp(rec.address)) {
      throw makeCodedError(
        `Blocked hostname "${host}" resolving to private/reserved IP "${rec ? rec.address : 'unknown'}" (SSRF protection).`,
        'SSRF_BLOCKED'
      );
    }
    addresses.push(rec.address);
  }

  return { parsed, hostname: host, addresses };
}

function computeComplianceScore(violations) {
  let score = 100;
  for (const v of violations) {
    const impact = String(v.impact || 'moderate').toLowerCase();
    const nodesCount = Array.isArray(v.nodes) && v.nodes.length > 0 ? v.nodes.length : 1;
    const extraNodes = Math.min(5, Math.max(0, nodesCount - 1));

    if (impact === 'critical') {
      score -= 12 + extraNodes * 2;
    } else if (impact === 'serious') {
      score -= 8 + extraNodes * 1;
    } else if (impact === 'moderate') {
      score -= 4;
    } else {
      score -= 2;
    }
  }
  return Math.max(0, Math.min(100, Math.round(score)));
}

function determineRiskLevel(score) {
  if (score < 55) return 'CRITICAL';
  if (score < 75) return 'HIGH';
  if (score < 90) return 'MODERATE';
  return 'LOW';
}

async function runTargetSizeProbe(page) {
  return page.evaluate(() => {
    const selector = 'button, input:not([type="hidden"]):not([type="radio"]):not([type="checkbox"]), select, [role="button"], a[href]';
    const candidates = Array.from(document.querySelectorAll(selector));

    const buildSelector = (el) => {
      if (el.id) return `#${CSS.escape(el.id)}`;
      const parts = [];
      let cur = el;
      let depth = 0;
      while (cur && cur.nodeType === 1 && depth < 4) {
        let part = cur.tagName.toLowerCase();
        if (cur.classList && cur.classList.length > 0) {
          const firstCls = Array.from(cur.classList).slice(0, 2).map((c) => `.${CSS.escape(c)}`).join('');
          part += firstCls;
        }
        parts.unshift(part);
        if (cur.parentElement && cur.parentElement.tagName === 'BODY') break;
        cur = cur.parentElement;
        depth++;
      }
      return parts.join(' > ') || el.tagName.toLowerCase();
    };

    const visibleControls = [];
    for (const el of candidates) {
      const cs = window.getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;

      const isInlineTextLink =
        el.tagName === 'A' &&
        cs.display === 'inline' &&
        Boolean(el.closest('p, li, td, span, small, label'));
      if (isInlineTextLink) continue;

      visibleControls.push({
        el,
        cs,
        rect,
        cx: rect.left + rect.width / 2,
        cy: rect.top + rect.height / 2
      });
    }

    const flaggedNodes = [];
    let totalViolations = 0;

    for (let i = 0; i < visibleControls.length; i++) {
      const item = visibleControls[i];
      const { width, height } = item.rect;
      if (width >= 24 && height >= 24) continue;

      let minDist = Infinity;
      for (let j = 0; j < visibleControls.length; j++) {
        if (i === j) continue;
        const other = visibleControls[j];
        const dist = Math.hypot(item.cx - other.cx, item.cy - other.cy);
        if (dist < minDist) minDist = dist;
      }

      const isStandaloneControl = item.cs.display !== 'inline' || item.el.tagName !== 'A';
      if (isStandaloneControl || minDist < 24) {
        totalViolations++;
        if (flaggedNodes.length < 15) {
          const roundedW = Math.round(width * 10) / 10;
          const roundedH = Math.round(height * 10) / 10;
          const distText = Number.isFinite(minDist) ? `${Math.round(minDist)}px` : 'standalone';
          flaggedNodes.push({
            html: item.el.outerHTML.slice(0, 280),
            target: [buildSelector(item.el)],
            failureSummary: `Target size is ${roundedW}x${roundedH}px (< 24x24px minimum; nearest target spacing: ${distText}).`,
            any: [
              {
                id: 'target-size-minimum',
                data: {
                  width: roundedW,
                  height: roundedH,
                  minCenterDistance: Number.isFinite(minDist) ? Math.round(minDist * 10) / 10 : null
                },
                message: `Control measures ${roundedW}x${roundedH}px; WCAG 2.2 SC 2.5.8 requires >= 24x24px.`
              }
            ],
            all: [],
            none: []
          });
        }
      }
    }

    return {
      inspectedCount: visibleControls.length,
      totalViolations,
      nodes: flaggedNodes
    };
  });
}

async function runFocusVisibleObscuredProbe(page) {
  await page.evaluate(() => {
    const focusables = document.querySelectorAll(
      'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"]), summary, [role="button"], [role="link"]'
    );
    const baseline = new Map();
    for (const el of focusables) {
      const cs = window.getComputedStyle(el);
      baseline.set(el, {
        borderTopColor: cs.borderTopColor,
        borderRightColor: cs.borderRightColor,
        borderBottomColor: cs.borderBottomColor,
        borderLeftColor: cs.borderLeftColor,
        borderTopWidth: cs.borderTopWidth,
        borderRightWidth: cs.borderRightWidth,
        borderBottomWidth: cs.borderBottomWidth,
        borderLeftWidth: cs.borderLeftWidth
      });
    }
    window.__a11yBaselineMap = baseline;
    window.__a11yVisitedFocus = new Set();
    if (document.activeElement && document.activeElement !== document.body) {
      document.activeElement.blur();
    }
    window.scrollTo(0, 0);
  });

  const flaggedNodes = [];
  const seenKeys = new Set();
  let inspectedCount = 0;

  try {
    for (let step = 0; step < 12; step++) {
      await page.keyboard.press('Tab');

      const result = await page.evaluate(() => {
        const el = document.activeElement;
        if (!el || el === document.body || el === document.documentElement) {
          return { done: false, skip: true };
        }

        const visited = window.__a11yVisitedFocus || new Set();
        if (visited.has(el)) {
          return { done: true, skip: true };
        }
        visited.add(el);

        const rect = el.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) {
          return { done: false, skip: true };
        }

        const cs = window.getComputedStyle(el);
        const outlineWidth = parseFloat(cs.outlineWidth) || 0;
        const hasOutline =
          cs.outlineStyle !== 'none' &&
          outlineWidth >= 1 &&
          cs.outlineColor !== 'rgba(0, 0, 0, 0)' &&
          cs.outlineColor !== 'transparent';
        const hasBoxShadow = Boolean(cs.boxShadow && cs.boxShadow !== 'none');

        const base = window.__a11yBaselineMap ? window.__a11yBaselineMap.get(el) : null;
        let borderChanged = false;
        if (base) {
          borderChanged =
            cs.borderTopColor !== base.borderTopColor ||
            cs.borderRightColor !== base.borderRightColor ||
            cs.borderBottomColor !== base.borderBottomColor ||
            cs.borderLeftColor !== base.borderLeftColor ||
            cs.borderTopWidth !== base.borderTopWidth ||
            cs.borderRightWidth !== base.borderRightWidth ||
            cs.borderBottomWidth !== base.borderBottomWidth ||
            cs.borderLeftWidth !== base.borderLeftWidth;
        }

        const hasFocusIndicator = hasOutline || hasBoxShadow || borderChanged;

        let isObscuredByOverlay = false;
        let obscuringTag = null;
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        if (cx >= 0 && cy >= 0 && cx <= window.innerWidth && cy <= window.innerHeight) {
          const topEl = document.elementFromPoint(cx, cy);
          if (topEl && topEl !== el && !el.contains(topEl) && !topEl.contains(el)) {
            let cur = topEl;
            while (cur && cur !== document.body && cur !== document.documentElement) {
              if (!cur.contains(el)) {
                const curPos = window.getComputedStyle(cur).position;
                if (curPos === 'fixed' || curPos === 'sticky') {
                  isObscuredByOverlay = true;
                  obscuringTag = `${cur.tagName.toLowerCase()}${cur.id ? '#' + cur.id : ''}`;
                  break;
                }
              }
              cur = cur.parentElement;
            }
          }
        }

        const buildSelector = (node) => {
          if (node.id) return `#${CSS.escape(node.id)}`;
          let sel = node.tagName.toLowerCase();
          if (node.classList && node.classList.length > 0) {
            sel += Array.from(node.classList).slice(0, 2).map((c) => `.${CSS.escape(c)}`).join('');
          }
          return sel;
        };

        return {
          done: false,
          skip: false,
          hasFocusIndicator,
          isObscuredByOverlay,
          obscuringTag,
          selector: buildSelector(el),
          html: el.outerHTML.slice(0, 280)
        };
      });

      if (result.done) break;
      if (result.skip) continue;

      inspectedCount++;
      if (!result.hasFocusIndicator || result.isObscuredByOverlay) {
        const key = `${result.selector}|${result.html}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          const reasons = [];
          if (!result.hasFocusIndicator) {
            reasons.push('No visible :focus-visible outline, box-shadow, or border indicator detected on keyboard Tab focus.');
          }
          if (result.isObscuredByOverlay) {
            reasons.push(`Focused element center is obscured by a fixed/sticky overlay (${result.obscuringTag || 'overlay'}).`);
          }
          flaggedNodes.push({
            html: result.html,
            target: [result.selector],
            failureSummary: reasons.join(' '),
            any: [
              {
                id: 'focus-visible-obscured',
                data: {
                  hasFocusIndicator: result.hasFocusIndicator,
                  isObscuredByOverlay: result.isObscuredByOverlay,
                  obscuringOverlay: result.obscuringTag
                },
                message: reasons.join(' ')
              }
            ],
            all: [],
            none: []
          });
        }
      }
    }
  } finally {
    await page.evaluate(() => {
      delete window.__a11yBaselineMap;
      delete window.__a11yVisitedFocus;
    }).catch(() => {});
  }

  return {
    inspectedCount,
    nodes: flaggedNodes
  };
}

/**
 * Scan a public URL or raw HTML markup using headless Chrome + axe-core + custom WCAG 2.2 probes.
 */
async function scanTarget({
  url,
  html,
  viewport = { width: 1280, height: 800 },
  timeoutMs = 15000,
  allowLocalhost = false
} = {}) {
  const hasUrl = typeof url === 'string' && url.trim().length > 0;
  const hasHtml = typeof html === 'string' && html.trim().length > 0;

  if (!hasUrl && !hasHtml) {
    throw makeCodedError('Either "url" or "html" must be provided to scanTarget().', 'INVALID_INPUT');
  }

  if (hasUrl) {
    await validatePublicUrl(url, allowLocalhost);
  }

  const safeViewport = {
    width: Number(viewport && viewport.width) || 1280,
    height: Number(viewport && viewport.height) || 800
  };
  const safeTimeout = Number(timeoutMs) > 0 ? Number(timeoutMs) : 15000;

  let browser;
  try {
    browser = await chromium.launch({
      executablePath: CHROME_EXECUTABLE,
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu'
      ]
    });

    const context = await browser.newContext({ viewport: safeViewport });
    const page = await context.newPage();

    let ssrfViolationError = null;
    if (hasUrl && !allowLocalhost) {
      const validatedHostCache = new Map();
      await page.route('**/*', async (route) => {
        const reqUrl = route.request().url();
        if (/^https?:/i.test(reqUrl)) {
          try {
            const parsedReq = new URL(reqUrl);
            const cacheKey = `${parsedReq.protocol}//${parsedReq.host}`;
            if (!validatedHostCache.has(cacheKey)) {
              await validatePublicUrl(reqUrl, false);
              validatedHostCache.set(cacheKey, true);
            }
            return route.continue();
          } catch (err) {
            if (route.request().isNavigationRequest() && !ssrfViolationError) {
              ssrfViolationError = err;
            }
            return route.abort('accessdenied');
          }
        }
        if (/^(?:data|blob|about):/i.test(reqUrl)) {
          return route.continue();
        }
        return route.abort('accessdenied');
      });
    }

    if (hasUrl) {
      let response;
      try {
        response = await page.goto(url.trim(), {
          waitUntil: 'domcontentloaded',
          timeout: safeTimeout
        });
      } catch (err) {
        if (ssrfViolationError) throw ssrfViolationError;
        throw err;
      }

      if (ssrfViolationError) {
        throw ssrfViolationError;
      }

      await Promise.race([
        page.waitForLoadState('networkidle').catch(() => {}),
        new Promise((resolve) => setTimeout(resolve, 3000))
      ]);

      const status = response ? response.status() : null;
      if (status === 401 || status === 403 || status === 429) {
        throw makeCodedError(
          `Target returned HTTP ${status} (access blocked or rate-limited).`,
          'BOT_OR_ACCESS_BLOCKED'
        );
      }

      const finalUrlNow = page.url();
      if (!allowLocalhost && finalUrlNow && /^https?:/i.test(finalUrlNow)) {
        await validatePublicUrl(finalUrlNow, false);
      }

      const botCheckSnapshot = await page.evaluate(() => ({
        title: document.title || '',
        bodyText: document.body ? document.body.innerText.slice(0, 6000) : '',
        htmlHead: document.documentElement ? document.documentElement.innerHTML.slice(0, 8000) : ''
      }));

      const combinedText = `${botCheckSnapshot.title}\n${botCheckSnapshot.bodyText}\n${botCheckSnapshot.htmlHead}`;
      for (const pattern of BOT_BLOCK_PATTERNS) {
        if (pattern.test(combinedText)) {
          throw makeCodedError(
            'Target page presented a CAPTCHA, Cloudflare challenge, or access wall.',
            'BOT_OR_ACCESS_BLOCKED'
          );
        }
      }
    } else {
      await page.setContent(html, { waitUntil: 'domcontentloaded', timeout: safeTimeout });
      await new Promise((resolve) => setTimeout(resolve, 100));
    }

    await page.addScriptTag({ content: axe.source });
    const axeResults = await page.evaluate(async () => {
      return window.axe.run(document, {
        runOnly: {
          type: 'tag',
          values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']
        }
      });
    });

    const targetSizeProbe = await runTargetSizeProbe(page);
    const focusProbe = await runFocusVisibleObscuredProbe(page);

    const rawViolations = Array.isArray(axeResults.violations) ? [...axeResults.violations] : [];
    const passesList = Array.isArray(axeResults.passes) ? axeResults.passes : [];

    if (targetSizeProbe.nodes.length > 0) {
      rawViolations.push({
        id: 'target-size-minimum',
        impact: 'serious',
        tags: ['wcag2aa', 'wcag22aa', 'wcag258'],
        help: 'Interactive touch and pointer targets must be at least 24x24 CSS pixels',
        description: `Found ${targetSizeProbe.totalViolations} clickable control(s) smaller than 24x24 CSS pixels without sufficient spacing (WCAG 2.2 SC 2.5.8).`,
        helpUrl: 'https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html',
        nodes: targetSizeProbe.nodes
      });
    } else if (targetSizeProbe.inspectedCount > 0) {
      passesList.push({
        id: 'target-size-minimum',
        impact: null,
        tags: ['wcag2aa', 'wcag22aa', 'wcag258'],
        help: 'Interactive controls meet WCAG 2.2 SC 2.5.8 minimum 24x24px target size',
        description: `Verified ${targetSizeProbe.inspectedCount} visible interactive controls.`,
        nodes: new Array(targetSizeProbe.inspectedCount).fill(null)
      });
    }

    if (focusProbe.nodes.length > 0) {
      rawViolations.push({
        id: 'focus-visible-obscured',
        impact: 'serious',
        tags: ['wcag2aa', 'wcag21aa', 'wcag22aa', 'wcag247', 'wcag2411'],
        help: 'Keyboard focus indicator must be visible and never obscured by sticky/fixed overlays',
        description: `Detected ${focusProbe.nodes.length} keyboard-focusable element(s) missing a visible :focus-visible ring or obscured by a fixed/sticky overlay (WCAG 2.2 SC 2.4.7 & 2.4.11).`,
        helpUrl: 'https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html',
        nodes: focusProbe.nodes
      });
    } else if (focusProbe.inspectedCount > 0) {
      passesList.push({
        id: 'focus-visible-obscured',
        impact: null,
        tags: ['wcag2aa', 'wcag22aa', 'wcag247', 'wcag2411'],
        help: 'Keyboard focus indicators are clearly visible and unobscured across Tab navigation',
        description: `Verified ${focusProbe.inspectedCount} keyboard-focusable elements via Tab navigation.`,
        nodes: new Array(focusProbe.inspectedCount).fill(null)
      });
    }

    const enrichedViolations = rawViolations.map((v) => {
      const compliance = mapToComplianceFrameworks(v);
      const remediation = generateCodeRemediation(v);
      return {
        ...v,
        compliance,
        remediation
      };
    });

    const passesSummary = passesList.map((p) => ({
      id: p.id,
      help: p.help,
      description: p.description,
      tags: Array.isArray(p.tags) ? p.tags : [],
      nodesCount: Array.isArray(p.nodes) ? p.nodes.length : 0
    }));

    const critical = enrichedViolations.filter((v) => v.impact === 'critical').length;
    const serious = enrichedViolations.filter((v) => v.impact === 'serious').length;
    const moderate = enrichedViolations.filter((v) => v.impact === 'moderate').length;
    const minor = enrichedViolations.filter((v) => v.impact === 'minor').length;
    const totalNodesAffected = enrichedViolations.reduce(
      (sum, v) => sum + (Array.isArray(v.nodes) ? v.nodes.length : 0),
      0
    );

    const complianceScore = computeComplianceScore(enrichedViolations);
    const eaaRiskLevel = determineRiskLevel(complianceScore);
    const pageTitle = await page.title().catch(() => '');
    const finalUrl = hasUrl ? page.url() : 'about:inline-html';

    return {
      scannedTarget: hasUrl ? url.trim() : 'inline-html',
      scannedAt: new Date().toISOString(),
      pageTitle: pageTitle || (hasUrl ? url.trim() : 'Inline HTML Document'),
      finalUrl,
      viewport: safeViewport,
      complianceScore,
      eaaRiskLevel,
      summary: {
        totalViolations: enrichedViolations.length,
        totalNodesAffected,
        critical,
        serious,
        moderate,
        minor,
        passesCount: passesSummary.length
      },
      violations: enrichedViolations,
      passesSummary
    };
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
  }
}

module.exports = {
  scanTarget,
  validatePublicUrl
};
