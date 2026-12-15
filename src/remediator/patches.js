'use strict';

/**
 * Deterministic Accessibility Code-Patch Remediator & WCAG Color Contrast Solver.
 */

const NAMED_COLORS = {
  black: '#000000',
  white: '#FFFFFF',
  red: '#FF0000',
  lime: '#00FF00',
  blue: '#0000FF',
  yellow: '#FFFF00',
  cyan: '#00FFFF',
  aqua: '#00FFFF',
  magenta: '#FF00FF',
  fuchsia: '#FF00FF',
  silver: '#C0C0C0',
  gray: '#808080',
  grey: '#808080',
  maroon: '#800000',
  olive: '#808000',
  green: '#008000',
  purple: '#800080',
  teal: '#008080',
  navy: '#000080',
  orange: '#FFA500'
};

function clampByte(n) {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function byteToHex(n) {
  return clampByte(n).toString(16).padStart(2, '0').toUpperCase();
}

function rgbToHex(r, g, b) {
  return `#${byteToHex(r)}${byteToHex(g)}${byteToHex(b)}`;
}

function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16)
  };
}

/**
 * Parse #rgb, #rrggbb, #rrggbbaa, rgb(...), rgba(...), or basic CSS named colors into #RRGGBB.
 * @param {string} colorStr
 * @returns {string|null}
 */
function parseColorToHex(colorStr) {
  if (typeof colorStr !== 'string') return null;
  const raw = colorStr.trim();
  if (!raw) return null;

  const lower = raw.toLowerCase();
  if (NAMED_COLORS[lower]) {
    return NAMED_COLORS[lower];
  }

  // #RGB or #RGBA
  const shortHex = /^#([0-9a-f]{3})([0-9a-f])?$/i.exec(raw);
  if (shortHex) {
    const [r, g, b] = shortHex[1].split('');
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }

  // #RRGGBB or #RRGGBBAA
  const longHex = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(raw);
  if (longHex) {
    return `#${longHex[1].toUpperCase()}`;
  }

  // rgb(r, g, b) / rgba(r, g, b, a) or space-separated CSS4 rgb(r g b / a)
  const rgbMatch = /^rgba?\(\s*([0-9.]+%?)\s*[,\s]\s*([0-9.]+%?)\s*[,\s]\s*([0-9.]+%?)(?:\s*[,/]\s*([0-9.]+%?))?\s*\)$/i.exec(raw);
  if (rgbMatch) {
    const parseChannel = (token) => {
      if (token.endsWith('%')) {
        return clampByte((parseFloat(token) / 100) * 255);
      }
      return clampByte(parseFloat(token));
    };
    const r = parseChannel(rgbMatch[1]);
    const g = parseChannel(rgbMatch[2]);
    const b = parseChannel(rgbMatch[3]);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;
    return rgbToHex(r, g, b);
  }

  return null;
}

function channelRelativeLuminance(byteVal) {
  const c = byteVal / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function relativeLuminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  return (
    0.2126 * channelRelativeLuminance(r) +
    0.7152 * channelRelativeLuminance(g) +
    0.0722 * channelRelativeLuminance(b)
  );
}

function rawContrastRatio(hex1, hex2) {
  const c1 = parseColorToHex(hex1);
  const c2 = parseColorToHex(hex2);
  if (!c1 || !c2) return null;
  const l1 = relativeLuminance(c1);
  const l2 = relativeLuminance(c2);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Compute WCAG 2.2 relative luminance contrast ratio between two colors (1.00 - 21.00).
 * @param {string} hex1
 * @param {string} hex2
 * @returns {number|null}
 */
function contrastRatio(hex1, hex2) {
  const ratio = rawContrastRatio(hex1, hex2);
  if (ratio === null) return null;
  return Math.round(ratio * 100) / 100;
}

function rgbToHsl(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
        break;
    }
    h /= 6;
  }

  return { h, s, l };
}

function hueToRgb(p, q, t) {
  let tt = t;
  if (tt < 0) tt += 1;
  if (tt > 1) tt -= 1;
  if (tt < 1 / 6) return p + (q - p) * 6 * tt;
  if (tt < 1 / 2) return q;
  if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
  return p;
}

function hslToHex(h, s, l) {
  const lc = Math.max(0, Math.min(1, l));
  const sc = Math.max(0, Math.min(1, s));
  if (sc === 0) {
    const v = clampByte(lc * 255);
    return rgbToHex(v, v, v);
  }
  const q = lc < 0.5 ? lc * (1 + sc) : lc + sc - lc * sc;
  const p = 2 * lc - q;
  const r = clampByte(hueToRgb(p, q, h + 1 / 3) * 255);
  const g = clampByte(hueToRgb(p, q, h) * 255);
  const b = clampByte(hueToRgb(p, q, h - 1 / 3) * 255);
  return rgbToHex(r, g, b);
}

/**
 * Adjust foreground lightness in HSL space until WCAG contrast ratio >= targetRatio.
 * Preserves hue and saturation where possible and returns the closest accessible hex color.
 */
function suggestNearestAAColor(fgHex, bgHex, targetRatio = 4.5) {
  const fg = parseColorToHex(fgHex);
  const bg = parseColorToHex(bgHex);
  const goal = typeof targetRatio === 'number' && targetRatio > 1 ? targetRatio : 4.5;

  if (!fg || !bg) {
    return {
      originalFg: fg || fgHex,
      background: bg || bgHex,
      originalRatio: null,
      suggestedFg: '#101815',
      newRatio: null,
      targetRatio: goal,
      changed: false
    };
  }

  const originalRaw = rawContrastRatio(fg, bg);
  const originalRatio = Math.round(originalRaw * 100) / 100;

  if (originalRaw >= goal) {
    return {
      originalFg: fg,
      background: bg,
      originalRatio,
      suggestedFg: fg,
      newRatio: originalRatio,
      targetRatio: goal,
      changed: false
    };
  }

  const { r, g, b } = hexToRgb(fg);
  const { h, s, l } = rgbToHsl(r, g, b);

  // Search darker branch [0 .. l] for highest L passing targetRatio
  let darkCandidate = null;
  if (rawContrastRatio('#000000', bg) >= goal) {
    let low = 0;
    let high = l;
    let bestL = 0;
    for (let i = 0; i < 28; i++) {
      const mid = (low + high) / 2;
      const hex = hslToHex(h, s, mid);
      if (rawContrastRatio(hex, bg) >= goal) {
        bestL = mid;
        low = mid;
      } else {
        high = mid;
      }
    }
    let hex = hslToHex(h, s, bestL);
    let safety = 0;
    while (rawContrastRatio(hex, bg) < goal && bestL > 0 && safety < 50) {
      bestL = Math.max(0, bestL - 0.005);
      hex = hslToHex(h, s, bestL);
      safety++;
    }
    if (rawContrastRatio(hex, bg) >= goal) {
      darkCandidate = { hex, l: bestL, dist: Math.abs(l - bestL), ratio: rawContrastRatio(hex, bg) };
    }
  }

  // Search lighter branch [l .. 1] for lowest L passing targetRatio
  let lightCandidate = null;
  if (rawContrastRatio('#FFFFFF', bg) >= goal) {
    let low = l;
    let high = 1;
    let bestL = 1;
    for (let i = 0; i < 28; i++) {
      const mid = (low + high) / 2;
      const hex = hslToHex(h, s, mid);
      if (rawContrastRatio(hex, bg) >= goal) {
        bestL = mid;
        high = mid;
      } else {
        low = mid;
      }
    }
    let hex = hslToHex(h, s, bestL);
    let safety = 0;
    while (rawContrastRatio(hex, bg) < goal && bestL < 1 && safety < 50) {
      bestL = Math.min(1, bestL + 0.005);
      hex = hslToHex(h, s, bestL);
      safety++;
    }
    if (rawContrastRatio(hex, bg) >= goal) {
      lightCandidate = { hex, l: bestL, dist: Math.abs(bestL - l), ratio: rawContrastRatio(hex, bg) };
    }
  }

  let winner = null;
  if (darkCandidate && lightCandidate) {
    winner = darkCandidate.dist <= lightCandidate.dist ? darkCandidate : lightCandidate;
  } else {
    winner = darkCandidate || lightCandidate;
  }

  // Fallback if requested targetRatio (e.g. 7.0 on mid-gray) is mathematically unreachable
  if (!winner) {
    const blackRatio = rawContrastRatio('#000000', bg);
    const whiteRatio = rawContrastRatio('#FFFFFF', bg);
    const fallbackHex = blackRatio >= whiteRatio ? '#000000' : '#FFFFFF';
    const fallbackRatio = Math.max(blackRatio, whiteRatio);
    return {
      originalFg: fg,
      background: bg,
      originalRatio,
      suggestedFg: fallbackHex,
      newRatio: Math.round(fallbackRatio * 100) / 100,
      targetRatio: goal,
      changed: fallbackHex !== fg
    };
  }

  return {
    originalFg: fg,
    background: bg,
    originalRatio,
    suggestedFg: winner.hex,
    newRatio: Math.round(winner.ratio * 100) / 100,
    targetRatio: goal,
    changed: winner.hex !== fg
  };
}

function getPrimaryNode(violation) {
  const nodes = Array.isArray(violation && violation.nodes) ? violation.nodes : [];
  return nodes[0] || {};
}

function extractColorData(node) {
  const checks = [
    ...(Array.isArray(node.any) ? node.any : []),
    ...(Array.isArray(node.all) ? node.all : []),
    ...(Array.isArray(node.none) ? node.none : [])
  ];
  for (const check of checks) {
    if (check && check.data && (check.data.fgColor || check.data.bgColor)) {
      return {
        fgColor: check.data.fgColor,
        bgColor: check.data.bgColor,
        contrastRatio: check.data.contrastRatio,
        expectedContrastRatio: parseFloat(check.data.expectedContrastRatio) || 4.5
      };
    }
  }
  const summary = String(node.failureSummary || '');
  const fgMatch = /foreground color:\s*(#[0-9a-f]{3,8}|rgba?\([^)]+\))/i.exec(summary);
  const bgMatch = /background color:\s*(#[0-9a-f]{3,8}|rgba?\([^)]+\))/i.exec(summary);
  const expMatch = /expected contrast ratio of\s*([\d.]+):1/i.exec(summary);
  if (fgMatch && bgMatch) {
    return {
      fgColor: fgMatch[1],
      bgColor: bgMatch[1],
      contrastRatio: null,
      expectedContrastRatio: expMatch ? parseFloat(expMatch[1]) : 4.5
    };
  }
  return null;
}

function insertAttribute(tagSnippet, attrString, fallbackBefore) {
  if (!tagSnippet || typeof tagSnippet !== 'string') return fallbackBefore;
  const trimmed = tagSnippet.trim();
  const match = /^<([a-z0-9-]+)([^>]*?)(\/?)>/i.exec(trimmed);
  if (!match) return fallbackBefore;
  const tagName = match[1];
  const attrs = match[2];
  const selfClose = match[3];
  const rest = trimmed.slice(match[0].length);
  return `<${tagName}${attrs} ${attrString}${selfClose}>${rest}`;
}

/**
 * Generate concrete Before/After HTML/CSS remediation patch for an axe or custom WCAG 2.2 violation.
 * @param {object} violation
 * @returns {object}
 */
function generateCodeRemediation(violation) {
  const id = violation && violation.id ? String(violation.id) : 'unknown';
  const node = getPrimaryNode(violation);
  const targetSelector = Array.isArray(node.target) && node.target[0] ? String(node.target[0]) : 'element';
  const snippet = node.html ? String(node.html).trim() : '';

  switch (id) {
    case 'color-contrast': {
      const colorData = extractColorData(node);
      const fg = (colorData && colorData.fgColor) || '#8A8A8A';
      const bg = (colorData && colorData.bgColor) || '#FFFFFF';
      const targetRatio = (colorData && colorData.expectedContrastRatio) || 4.5;
      const solved = suggestNearestAAColor(fg, bg, targetRatio);
      const beforeSnippet = snippet || `<span style="color: ${solved.originalFg}; background-color: ${solved.background};">Low contrast text</span>`;
      const afterSnippet = snippet
        ? snippet.replace(new RegExp(fg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), solved.suggestedFg)
        : `<span style="color: ${solved.suggestedFg}; background-color: ${solved.background};">Accessible AA text</span>`;
      const cssSelector = targetSelector !== 'element' ? targetSelector : '.low-contrast-text';

      return {
        title: `Upgrade Color Contrast from ${solved.originalRatio ?? '?'}:1 to ${solved.newRatio ?? targetRatio}:1 (${solved.suggestedFg})`,
        explanation: `Foreground ${solved.originalFg} on background ${solved.background} achieves only ${solved.originalRatio ?? 'insufficient'}:1 contrast (minimum ${targetRatio}:1 required by EN 301 549 Clause 9.1.4.3 / WCAG 2.2 AA). Adjusting foreground to ${solved.suggestedFg} reaches ${solved.newRatio}:1 while preserving hue.`,
        targetSelector,
        beforeCode: beforeSnippet,
        afterCode: afterSnippet === beforeSnippet
          ? `/* Apply CSS token update to ${cssSelector} */\n${beforeSnippet}`
          : afterSnippet,
        cssPatch: `${cssSelector} {\n  /* Previous: ${solved.originalFg} (${solved.originalRatio ?? 'low'}:1) on ${solved.background} */\n  color: ${solved.suggestedFg}; /* Achieves ${solved.newRatio}:1 >= ${targetRatio}:1 AA */\n}`,
        estimatedMinutes: 5
      };
    }

    case 'image-alt': {
      const before = snippet || '<img src="/assets/product.jpg">';
      const after = /\balt\s*=/i.test(before)
        ? before.replace(/\balt\s*=\s*(["'])(.*?)\1/i, 'alt="Descriptive product or editorial summary"')
        : insertAttribute(before, 'alt="Descriptive summary of image content"', '<img src="/assets/product.jpg" alt="Descriptive summary of image content">');
      return {
        title: 'Add Descriptive Alternative Text to Image',
        explanation: 'Every informative <img> must include a concise, meaningful alt attribute so screen readers can announce visual content. Decorative images should explicitly use alt="" and role="presentation".',
        targetSelector,
        beforeCode: before,
        afterCode: after,
        cssPatch: '/* No CSS change required — fix in HTML/template markup */',
        estimatedMinutes: 5
      };
    }

    case 'label': {
      const idMatch = /\bid\s*=\s*["']([^"']+)["']/i.exec(snippet);
      const nameMatch = /\bname\s*=\s*["']([^"']+)["']/i.exec(snippet);
      const inputId = (idMatch && idMatch[1]) || (nameMatch && `${nameMatch[1]}-input`) || 'form-field-input';
      const before = snippet || '<input type="email" placeholder="Email address">';
      const updatedInput = idMatch ? before : insertAttribute(before, `id="${inputId}"`, `<input id="${inputId}" type="email">`);
      return {
        title: 'Associate Explicit <label for="..."> with Form Control',
        explanation: 'Placeholder text disappears on focus and is not a reliable accessible name. Pair a visible <label for="..."> element with the control id.',
        targetSelector,
        beforeCode: before,
        afterCode: `<label for="${inputId}">Field Label</label>\n${updatedInput}`,
        cssPatch: 'label {\n  display: block;\n  font-weight: 600;\n  margin-bottom: 0.375rem;\n  color: #101815;\n}',
        estimatedMinutes: 8
      };
    }

    case 'select-name': {
      const idMatch = /\bid\s*=\s*["']([^"']+)["']/i.exec(snippet);
      const selectId = (idMatch && idMatch[1]) || 'select-option';
      const before = snippet || '<select name="country"><option>DE</option></select>';
      const updatedSelect = idMatch ? before : insertAttribute(before, `id="${selectId}"`, before);
      return {
        title: 'Add Programmatic Label to <select> Control',
        explanation: 'Select menus require an explicit <label for="..."> or aria-label so assistive technologies announce what option the user is choosing.',
        targetSelector,
        beforeCode: before,
        afterCode: `<label for="${selectId}">Select Option</label>\n${updatedSelect}`,
        cssPatch: `${targetSelector !== 'element' ? targetSelector : 'select'} {\n  min-height: 44px;\n  padding: 8px 12px;\n}`,
        estimatedMinutes: 6
      };
    }

    case 'button-name': {
      const before = snippet || '<button type="button"><svg aria-hidden="true"></svg></button>';
      let after = before;
      if (!/\baria-label\s*=/i.test(before)) {
        after = insertAttribute(before, 'aria-label="Perform action"', '<button type="button" aria-label="Perform action">...</button>');
      }
      return {
        title: 'Provide Accessible Name for Icon / Empty Button',
        explanation: 'Buttons without visible text (e.g. SVG icon buttons) must expose a clear accessible name via visible text, aria-label, or visually-hidden text.',
        targetSelector,
        beforeCode: before,
        afterCode: after,
        cssPatch: `${targetSelector !== 'element' ? targetSelector : 'button'} {\n  min-width: 44px;\n  min-height: 44px;\n}`,
        estimatedMinutes: 5
      };
    }

    case 'link-name': {
      const before = snippet || '<a href="/details"><svg aria-hidden="true"></svg></a>';
      const after = /\baria-label\s*=/i.test(before)
        ? before
        : insertAttribute(before, 'aria-label="View full details"', '<a href="/details" aria-label="View full details">View details</a>');
      return {
        title: 'Add Descriptive Accessible Name to Link',
        explanation: 'Screen readers list links out of context; every link must contain descriptive text or aria-label explaining the link destination.',
        targetSelector,
        beforeCode: before,
        afterCode: after,
        cssPatch: '/* Ensure link text or aria-label describes the destination */',
        estimatedMinutes: 5
      };
    }

    case 'html-has-lang':
    case 'html-lang-valid': {
      const before = snippet || '<html>';
      return {
        title: 'Declare Valid Primary Language on <html> Element',
        explanation: 'Screen readers rely on the BCP-47 lang attribute (such as lang="en", lang="de", or lang="fr") on <html> to select the correct pronunciation synthesizer.',
        targetSelector: 'html',
        beforeCode: before,
        afterCode: '<html lang="en">',
        cssPatch: '/* No CSS change required — fix root <html> tag in base layout */',
        estimatedMinutes: 2
      };
    }

    case 'document-title': {
      return {
        title: 'Add Unique, Descriptive <title> in <head>',
        explanation: 'Every web page requires a non-empty <title> element so users can identify pages across browser tabs, bookmarks, and screen reader announcements.',
        targetSelector: 'head',
        beforeCode: '<head>\n  <meta charset="UTF-8">\n</head>',
        afterCode: '<head>\n  <meta charset="UTF-8">\n  <title>Checkout — Brand Name</title>\n</head>',
        cssPatch: '/* No CSS change required — add <title> inside <head> */',
        estimatedMinutes: 2
      };
    }

    case 'landmark-one-main': {
      return {
        title: 'Wrap Primary Content in Single <main> Landmark',
        explanation: 'Keyboard and screen-reader users jump directly to primary content via the <main> landmark. Wrap the core page content inside a single <main id="main-content">.',
        targetSelector: 'body',
        beforeCode: '<div class="page-wrapper">\n  <!-- Primary page content -->\n</div>',
        afterCode: '<a href="#main-content" class="skip-link">Skip to main content</a>\n<main id="main-content">\n  <!-- Primary page content -->\n</main>',
        cssPatch: '.skip-link {\n  position: absolute;\n  left: -9999px;\n}\n.skip-link:focus {\n  position: static;\n  display: inline-block;\n  padding: 12px 16px;\n  background: #0A6847;\n  color: #FFFFFF;\n}',
        estimatedMinutes: 10
      };
    }

    case 'region': {
      return {
        title: 'Contain All Visible Content Within Semantic Landmarks',
        explanation: 'Orphaned content outside <header>, <nav>, <main>, <aside>, or <footer> prevents assistive technology users from navigating efficiently by landmark regions.',
        targetSelector,
        beforeCode: snippet || '<div class="promo-banner">Special offer</div>',
        afterCode: `<section aria-label="Promotional Notice">\n  ${snippet || '<div class="promo-banner">Special offer</div>'}\n</section>`,
        cssPatch: '/* Move orphaned blocks into <header>, <main>, <footer>, or labeled <section> */',
        estimatedMinutes: 10
      };
    }

    case 'page-has-heading-one': {
      return {
        title: 'Provide a Single Descriptive <h1> Heading',
        explanation: 'Pages should contain a top-level <h1> heading inside <main> describing the primary topic so screen-reader heading navigation works predictably.',
        targetSelector: 'main',
        beforeCode: '<div class="hero-title">Order Summary</div>',
        afterCode: '<h1 class="hero-title">Order Summary</h1>',
        cssPatch: 'h1 {\n  font-size: 2rem;\n  line-height: 1.2;\n  color: #101815;\n}',
        estimatedMinutes: 5
      };
    }

    case 'heading-order': {
      const before = snippet || '<h4>Section Details</h4>';
      const after = before.replace(/<(\/?)h[3-6]/gi, '<$1h2');
      return {
        title: 'Maintain Sequential Heading Hierarchy Without Skipped Levels',
        explanation: 'Do not skip heading levels (e.g., jumping from <h1> directly to <h3> or <h4>). Adjust semantic heading levels while controlling visual size via CSS classes.',
        targetSelector,
        beforeCode: before,
        afterCode: after === before ? '<h2>Section Details</h2>' : after,
        cssPatch: '.section-heading {\n  font-size: 1.25rem;\n  font-weight: 600;\n}',
        estimatedMinutes: 5
      };
    }

    case 'meta-viewport': {
      const before = snippet || '<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">';
      return {
        title: 'Allow Pinch-to-Zoom in Viewport Meta Tag',
        explanation: 'Disabling zoom (user-scalable=no or maximum-scale < 2) blocks low-vision users from magnifying content and violates WCAG 2.2 SC 1.4.4 / EN 301 549 Clause 9.1.4.4.',
        targetSelector: 'meta[name="viewport"]',
        beforeCode: before,
        afterCode: '<meta name="viewport" content="width=device-width, initial-scale=1.0">',
        cssPatch: '/* Remove user-scalable=no and maximum-scale=1 from <meta name="viewport"> */',
        estimatedMinutes: 2
      };
    }

    case 'frame-title': {
      const before = snippet || '<iframe src="https://player.example.com/embed"></iframe>';
      const after = /\btitle\s*=/i.test(before)
        ? before
        : insertAttribute(before, 'title="Embedded content player"', '<iframe src="https://player.example.com/embed" title="Embedded content player"></iframe>');
      return {
        title: 'Add Descriptive title Attribute to <iframe>',
        explanation: 'Screen readers announce iframe title attributes to distinguish embedded maps, videos, and payment widgets.',
        targetSelector,
        beforeCode: before,
        afterCode: after,
        cssPatch: '/* Add meaningful title="..." to <iframe> in HTML */',
        estimatedMinutes: 3
      };
    }

    case 'target-size-minimum': {
      const before = snippet || '<button class="icon-btn" style="width: 18px; height: 18px;">x</button>';
      const sel = targetSelector !== 'element' ? targetSelector : '.icon-btn, button, a.cta-control';
      return {
        title: 'Enforce >= 24x24px Minimum Interactive Target Size (WCAG 2.2 SC 2.5.8)',
        explanation: 'Interactive controls smaller than 24x24 CSS pixels (or lacking 24px spacing) cause frequent mis-taps for users with motor impairments or touch devices. Recommending 44x44px hit targets.',
        targetSelector,
        beforeCode: before,
        afterCode: `<!-- Ensure CSS enforces minimum 24x24px (44x44px recommended) -->\n${before}`,
        cssPatch: `${sel} {\n  min-width: 44px; /* WCAG 2.2 AA minimum: 24px */\n  min-height: 44px;\n  display: inline-flex;\n  align-items: center;\n  justify-content: center;\n  gap: 8px;\n}`,
        estimatedMinutes: 10
      };
    }

    case 'focus-visible-obscured': {
      const sel = targetSelector !== 'element' ? targetSelector : 'a, button, input, select, textarea, [tabindex]';
      return {
        title: 'Restore Crisp :focus-visible Ring & Prevent Sticky-Header Obscuration',
        explanation: 'Keyboard-focusable controls must retain a high-contrast >= 2px focus indicator and must not be covered by fixed/sticky headers or cookie banners when tabbed into view (WCAG 2.2 SC 2.4.7 & 2.4.11).',
        targetSelector,
        beforeCode: snippet || 'button:focus { outline: none; }',
        afterCode: '/* Replace outline: none with high-contrast :focus-visible and scroll padding */\nhtml { scroll-padding-top: 96px; }\n:focus-visible { outline: 3px solid #0A6847; outline-offset: 2px; }',
        cssPatch: `html {\n  scroll-padding-top: 96px;\n}\n\n${sel}:focus-visible {\n  outline: 3px solid #0A6847;\n  outline-offset: 2px;\n  box-shadow: 0 0 0 5px rgba(10, 104, 71, 0.18);\n}`,
        estimatedMinutes: 12
      };
    }

    default: {
      const help = (violation && violation.help) || `Remediate ${id} accessibility violation`;
      const summary = node.failureSummary
        ? String(node.failureSummary).replace(/\s+/g, ' ').trim()
        : (violation && violation.description) || 'Inspect element markup and apply WCAG 2.2 AA semantics.';
      const helpUrl = (violation && violation.helpUrl) || '';
      return {
        title: help,
        explanation: `${summary}${helpUrl ? ` Reference: ${helpUrl}` : ''}`,
        targetSelector,
        beforeCode: snippet || `<!-- Inspect selector: ${targetSelector} -->`,
        afterCode: `<!-- Apply semantic fix for "${id}": ${help} -->\n${snippet || `<!-- Update ${targetSelector} -->`}`,
        cssPatch: `/* Review ${targetSelector} against ${id} requirements */`,
        estimatedMinutes: 10
      };
    }
  }
}

module.exports = {
  parseColorToHex,
  contrastRatio,
  suggestNearestAAColor,
  generateCodeRemediation
};
