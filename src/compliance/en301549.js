'use strict';

/**
 * EN 301 549 v3.2.1 (Directive (EU) 2019/882 — European Accessibility Act)
 * & WCAG 2.2 AA / US ADA Title III / Section 508 Compliance Mapping Engine.
 */

const CLAUSE_CATALOG = {
  '9.1.1.1': {
    criterion: '1.1.1 Non-text Content',
    level: 'A',
    eaaAnnexSummary: 'EAA Annex I §1(a) & §2(b): Provide text alternatives for all non-text information so assistive technologies can present equivalent meaning.',
    usCrossReference: 'ADA Title III / Section 508 (E205.4) — WCAG 2.2 A §1.1.1'
  },
  '9.1.2.1': {
    criterion: '1.2.1 Audio-only and Video-only (Prerecorded)',
    level: 'A',
    eaaAnnexSummary: 'EAA Annex I §1(b): Provide text transcripts or audio tracks for prerecorded time-based media.',
    usCrossReference: 'ADA Title III / Section 508 (E205.4) — WCAG 2.2 A §1.2.1'
  },
  '9.1.2.2': {
    criterion: '1.2.2 Captions (Prerecorded)',
    level: 'A',
    eaaAnnexSummary: 'EAA Annex I §1(b): Provide synchronized captions for prerecorded audio content in multimedia.',
    usCrossReference: 'ADA Title III / Section 508 (E205.4) — WCAG 2.2 A §1.2.2'
  },
  '9.1.3.1': {
    criterion: '1.3.1 Info and Relationships',
    level: 'A',
    eaaAnnexSummary: 'EAA Annex I §2(a): Ensure structure, headings, landmarks, form labels, and table relationships are programmatically determinable.',
    usCrossReference: 'ADA Title III / Section 508 (E205.4) — WCAG 2.2 A §1.3.1'
  },
  '9.1.3.2': {
    criterion: '1.3.2 Meaningful Sequence',
    level: 'A',
    eaaAnnexSummary: 'EAA Annex I §2(a): Preserve a logical reading and DOM sequence independent of visual layout.',
    usCrossReference: 'ADA Title III / Section 508 (E205.4) — WCAG 2.2 A §1.3.2'
  },
  '9.1.3.5': {
    criterion: '1.3.5 Identify Input Purpose',
    level: 'AA',
    eaaAnnexSummary: 'EAA Annex I §2(a): Programmatically identify common user input fields using autocomplete tokens.',
    usCrossReference: 'ADA Title III / Section 508 (E205.4) — WCAG 2.2 AA §1.3.5'
  },
  '9.1.4.1': {
    criterion: '1.4.1 Use of Color',
    level: 'A',
    eaaAnnexSummary: 'EAA Annex I §1(c): Do not rely on color alone to convey actions, errors, or state distinctions.',
    usCrossReference: 'ADA Title III / Section 508 (E205.4) — WCAG 2.2 A §1.4.1'
  },
  '9.1.4.3': {
    criterion: '1.4.3 Contrast (Minimum)',
    level: 'AA',
    eaaAnnexSummary: 'EAA Annex I §1(c): Maintain at least 4.5:1 contrast for normal text (3:1 for large text) to ensure legibility for low-vision users.',
    usCrossReference: 'ADA Title III / Section 508 (E205.4) — WCAG 2.2 AA §1.4.3'
  },
  '9.1.4.4': {
    criterion: '1.4.4 Resize Text',
    level: 'AA',
    eaaAnnexSummary: 'EAA Annex I §1(c): Permit pinch-to-zoom and text scaling up to 200% without loss of content or functionality.',
    usCrossReference: 'ADA Title III / Section 508 (E205.4) — WCAG 2.2 AA §1.4.4'
  },
  '9.1.4.11': {
    criterion: '1.4.11 Non-text Contrast',
    level: 'AA',
    eaaAnnexSummary: 'EAA Annex I §1(c): Ensure UI component boundaries, focus rings, and essential graphics meet at least 3:1 contrast.',
    usCrossReference: 'ADA Title III / Section 508 (E205.4) — WCAG 2.2 AA §1.4.11'
  },
  '9.2.1.1': {
    criterion: '2.1.1 Keyboard',
    level: 'A',
    eaaAnnexSummary: 'EAA Annex I §2(d): Ensure all functionality is operable through a keyboard interface without mouse dependency.',
    usCrossReference: 'ADA Title III / Section 508 (E205.4) — WCAG 2.2 A §2.1.1'
  },
  '9.2.2.1': {
    criterion: '2.2.1 Timing Adjustable',
    level: 'A',
    eaaAnnexSummary: 'EAA Annex I §2(d): Allow users to turn off, adjust, or extend time limits and meta refreshes.',
    usCrossReference: 'ADA Title III / Section 508 (E205.4) — WCAG 2.2 A §2.2.1'
  },
  '9.2.2.2': {
    criterion: '2.2.2 Pause, Stop, Hide',
    level: 'A',
    eaaAnnexSummary: 'EAA Annex I §2(d): Provide controls to pause, stop, or hide moving, blinking, or auto-updating content.',
    usCrossReference: 'ADA Title III / Section 508 (E205.4) — WCAG 2.2 A §2.2.2'
  },
  '9.2.4.1': {
    criterion: '2.4.1 Bypass Blocks',
    level: 'A',
    eaaAnnexSummary: 'EAA Annex I §2(d): Provide skip links, landmarks, or structured frames so keyboard users can bypass repeated navigation.',
    usCrossReference: 'ADA Title III / Section 508 (E205.4) — WCAG 2.2 A §2.4.1'
  },
  '9.2.4.2': {
    criterion: '2.4.2 Page Titled',
    level: 'A',
    eaaAnnexSummary: 'EAA Annex I §2(a): Provide descriptive, unique <title> elements identifying each page topic or purpose.',
    usCrossReference: 'ADA Title III / Section 508 (E205.4) — WCAG 2.2 A §2.4.2'
  },
  '9.2.4.3': {
    criterion: '2.4.3 Focus Order',
    level: 'A',
    eaaAnnexSummary: 'EAA Annex I §2(d): Preserve a logical keyboard focus order matching operational meaning.',
    usCrossReference: 'ADA Title III / Section 508 (E205.4) — WCAG 2.2 A §2.4.3'
  },
  '9.2.4.4': {
    criterion: '2.4.4 Link Purpose (In Context)',
    level: 'A',
    eaaAnnexSummary: 'EAA Annex I §2(a): Ensure every link has a clear programmatic purpose understandable by screen reader users.',
    usCrossReference: 'ADA Title III / Section 508 (E205.4) — WCAG 2.2 A §2.4.4'
  },
  '9.2.4.7': {
    criterion: '2.4.7 Focus Visible',
    level: 'AA',
    eaaAnnexSummary: 'EAA Annex I §2(d): Provide a clearly visible keyboard focus indicator on all interactive elements.',
    usCrossReference: 'ADA Title III / Section 508 (E205.4) — WCAG 2.2 AA §2.4.7'
  },
  '9.2.4.11': {
    criterion: '2.4.11 Focus Not Obscured (Minimum)',
    level: 'AA',
    eaaAnnexSummary: 'EAA Annex I §2(d) / WCAG 2.2: Ensure keyboard-focused components are not completely hidden by sticky headers, modals, or banners.',
    usCrossReference: 'ADA Title III / DOJ Web Rule (WCAG 2.2 AA alignment) §2.4.11'
  },
  '9.2.5.8': {
    criterion: '2.5.8 Target Size (Minimum)',
    level: 'AA',
    eaaAnnexSummary: 'EAA Annex I §2(d) / WCAG 2.2: Ensure pointer targets are at least 24x24 CSS pixels (or adequately spaced) for motor-impaired users.',
    usCrossReference: 'ADA Title III / DOJ Web Rule (WCAG 2.2 AA alignment) §2.5.8'
  },
  '9.3.1.1': {
    criterion: '3.1.1 Language of Page',
    level: 'A',
    eaaAnnexSummary: 'EAA Annex I §2(a): Programmatically declare the primary human language of the document via <html lang="...">.',
    usCrossReference: 'ADA Title III / Section 508 (E205.4) — WCAG 2.2 A §3.1.1'
  },
  '9.3.1.2': {
    criterion: '3.1.2 Language of Parts',
    level: 'AA',
    eaaAnnexSummary: 'EAA Annex I §2(a): Declare valid lang attributes on passages in secondary languages.',
    usCrossReference: 'ADA Title III / Section 508 (E205.4) — WCAG 2.2 AA §3.1.2'
  },
  '9.3.3.2': {
    criterion: '3.3.2 Labels or Instructions',
    level: 'A',
    eaaAnnexSummary: 'EAA Annex I §2(a): Provide clear, persistent labels or instructions for all user inputs and controls.',
    usCrossReference: 'ADA Title III / Section 508 (E205.4) — WCAG 2.2 A §3.3.2'
  },
  '9.4.1.2': {
    criterion: '4.1.2 Name, Role, Value',
    level: 'A',
    eaaAnnexSummary: 'EAA Annex I §2(e): Expose accurate accessible name, ARIA role, state, and value for every interactive UI component.',
    usCrossReference: 'ADA Title III / Section 508 (E205.4) — WCAG 2.2 A §4.1.2'
  }
};

const RULE_TO_CLAUSES = {
  'image-alt': ['9.1.1.1'],
  'input-image-alt': ['9.1.1.1'],
  'area-alt': ['9.1.1.1'],
  'object-alt': ['9.1.1.1'],
  'svg-img-alt': ['9.1.1.1'],
  'role-img-alt': ['9.1.1.1'],
  'audio-caption': ['9.1.2.1'],
  'video-caption': ['9.1.2.2'],
  'landmark-one-main': ['9.1.3.1', '9.2.4.1'],
  'region': ['9.1.3.1'],
  'page-has-heading-one': ['9.1.3.1'],
  'heading-order': ['9.1.3.1'],
  'list': ['9.1.3.1'],
  'listitem': ['9.1.3.1'],
  'definition-list': ['9.1.3.1'],
  'dlitem': ['9.1.3.1'],
  'th-has-data-cells': ['9.1.3.1'],
  'td-headers-attr': ['9.1.3.1'],
  'table-duplicate-name': ['9.1.3.1'],
  'label': ['9.3.3.2', '9.1.3.1', '9.4.1.2'],
  'label-title-only': ['9.3.3.2'],
  'select-name': ['9.4.1.2', '9.1.3.1'],
  'autocomplete-valid': ['9.1.3.5'],
  'link-in-text-block': ['9.1.4.1'],
  'color-contrast': ['9.1.4.3'],
  'color-contrast-enhanced': ['9.1.4.3'],
  'meta-viewport': ['9.1.4.4'],
  'meta-viewport-large': ['9.1.4.4'],
  'non-text-contrast': ['9.1.4.11'],
  'scrollable-region-focusable': ['9.2.1.1'],
  'nested-interactive': ['9.2.1.1', '9.4.1.2'],
  'meta-refresh': ['9.2.2.1'],
  'blink': ['9.2.2.2'],
  'marquee': ['9.2.2.2'],
  'bypass': ['9.2.4.1'],
  'skip-link': ['9.2.4.1'],
  'frame-title': ['9.2.4.1', '9.4.1.2'],
  'document-title': ['9.2.4.2'],
  'tabindex': ['9.2.4.3'],
  'focus-order-semantics': ['9.2.4.3'],
  'link-name': ['9.2.4.4', '9.4.1.2'],
  'identical-links-same-purpose': ['9.2.4.4'],
  'focus-visible-obscured': ['9.2.4.7', '9.2.4.11'],
  'target-size-minimum': ['9.2.5.8'],
  'target-size': ['9.2.5.8'],
  'html-has-lang': ['9.3.1.1'],
  'html-lang-valid': ['9.3.1.1'],
  'html-xml-lang-mismatch': ['9.3.1.1'],
  'valid-lang': ['9.3.1.2'],
  'button-name': ['9.4.1.2'],
  'input-button-name': ['9.4.1.2'],
  'aria-allowed-attr': ['9.4.1.2'],
  'aria-required-attr': ['9.4.1.2'],
  'aria-valid-attr': ['9.4.1.2'],
  'aria-valid-attr-value': ['9.4.1.2'],
  'aria-roles': ['9.4.1.2'],
  'aria-required-children': ['9.4.1.2'],
  'aria-required-parent': ['9.4.1.2'],
  'aria-hidden-focus': ['9.4.1.2', '9.2.1.1'],
  'aria-command-name': ['9.4.1.2'],
  'aria-input-field-name': ['9.4.1.2'],
  'aria-meter-name': ['9.4.1.2'],
  'aria-progressbar-name': ['9.4.1.2'],
  'aria-toggle-field-name': ['9.4.1.2'],
  'aria-tooltip-name': ['9.4.1.2'],
  'aria-treeitem-name': ['9.4.1.2'],
  'aria-dialog-name': ['9.4.1.2'],
  'duplicate-id': ['9.4.1.2'],
  'duplicate-id-active': ['9.4.1.2'],
  'duplicate-id-aria': ['9.4.1.2']
};

function escapeHtml(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Extract EN 301 549 clauses from axe WCAG SC tags (e.g., wcag143 -> 9.1.4.3, wcag2411 -> 9.2.4.11).
 */
function inferClausesFromTags(tags) {
  if (!Array.isArray(tags)) return [];
  const clauses = [];
  for (const tag of tags) {
    const match = /^wcag(\d)(\d)(\d+)$/.exec(String(tag).toLowerCase());
    if (match) {
      clauses.push(`9.${match[1]}.${match[2]}.${match[3]}`);
    }
  }
  return clauses;
}

/**
 * Infer WCAG level from tags or clause metadata.
 */
function inferLevel(tags, catalogEntry) {
  if (catalogEntry && catalogEntry.level) return catalogEntry.level;
  if (Array.isArray(tags)) {
    const lower = tags.map((t) => String(t).toLowerCase());
    if (lower.includes('wcag2aa') || lower.includes('wcag21aa') || lower.includes('wcag22aa')) return 'AA';
    if (lower.includes('wcag2a') || lower.includes('wcag21a') || lower.includes('wcag22a')) return 'A';
  }
  return 'AA';
}

/**
 * Map an axe-core or custom WCAG 2.2 violation to EN 301 549 v3.2.1, WCAG 2.2, EAA Annex I, and US ADA/508.
 * @param {object} violation
 * @returns {object}
 */
function mapToComplianceFrameworks(violation) {
  const id = violation && violation.id ? String(violation.id) : 'unknown-rule';
  const tags = Array.isArray(violation && violation.tags) ? violation.tags : [];

  let clauses = RULE_TO_CLAUSES[id] ? [...RULE_TO_CLAUSES[id]] : inferClausesFromTags(tags);
  if (clauses.length === 0) {
    clauses = ['9.4.1.2'];
  }

  const primaryClause = clauses[0];
  const entry = CLAUSE_CATALOG[primaryClause];

  if (entry) {
    return {
      en301549Clauses: clauses,
      primaryClause,
      wcagCriterion: entry.criterion,
      wcagLevel: inferLevel(tags, entry),
      eaaAnnexSummary: entry.eaaAnnexSummary,
      usCrossReference: entry.usCrossReference
    };
  }

  const scShort = primaryClause.replace(/^9\./, '');
  const level = inferLevel(tags, null);
  return {
    en301549Clauses: clauses,
    primaryClause,
    wcagCriterion: `${scShort} ${violation && violation.help ? violation.help : 'Web Content Accessibility'}`,
    wcagLevel: level,
    eaaAnnexSummary: `EAA Annex I & EN 301 549 v3.2.1 Clause ${primaryClause}: Ensure digital content conforms to WCAG 2.2 Level ${level} interoperability and perceivability requirements.`,
    usCrossReference: `ADA Title III / Section 508 (E205.4) — WCAG 2.2 ${level} §${scShort}`
  };
}

/**
 * Generate a legal European Accessibility Act (Directive (EU) 2019/882) Accessibility Statement
 * and VPAT 2.5 EN 301 549 v3.2.1 conformance matrix from scan results.
 */
function generateEAAStatement({
  orgName = 'Organization Name',
  domain = 'https://example.com',
  contactEmail = 'accessibility@example.com',
  scanResult = {},
  jurisdiction = 'European Union (Directive (EU) 2019/882 — European Accessibility Act / EN 301 549 v3.2.1)'
} = {}) {
  const violations = Array.isArray(scanResult.violations) ? scanResult.violations : [];
  const score = typeof scanResult.complianceScore === 'number' ? scanResult.complianceScore : 100;
  const criticalCount = scanResult.summary && typeof scanResult.summary.critical === 'number'
    ? scanResult.summary.critical
    : violations.filter((v) => v.impact === 'critical').length;

  let complianceStatus = 'Fully compliant';
  if (violations.length > 0) {
    complianceStatus = score >= 60 && criticalCount === 0 ? 'Partially compliant' : 'Non-compliant';
  }

  const rawDate = scanResult.scannedAt ? new Date(scanResult.scannedAt) : new Date();
  const assessmentDate = Number.isNaN(rawDate.getTime())
    ? new Date().toISOString().slice(0, 10)
    : rawDate.toISOString().slice(0, 10);

  const safeOrg = String(orgName || 'Organization Name').trim();
  const safeDomain = String(domain || scanResult.finalUrl || scanResult.scannedTarget || 'https://example.com').trim();
  const safeEmail = String(contactEmail || 'accessibility@example.com').trim();
  const safeJurisdiction = String(jurisdiction || 'European Union (Directive (EU) 2019/882 — European Accessibility Act / EN 301 549 v3.2.1)').trim();

  // Build VPAT / EN 301 549 v3.2.1 matrix rows
  const clauseViolationsMap = new Map();
  for (const v of violations) {
    const mapped = v.compliance || mapToComplianceFrameworks(v);
    for (const c of mapped.en301549Clauses) {
      if (!clauseViolationsMap.has(c)) {
        clauseViolationsMap.set(c, []);
      }
      clauseViolationsMap.get(c).push(v);
    }
  }

  const coreClauses = [
    '9.1.1.1',
    '9.1.3.1',
    '9.1.4.3',
    '9.1.4.4',
    '9.1.4.11',
    '9.2.1.1',
    '9.2.4.1',
    '9.2.4.2',
    '9.2.4.4',
    '9.2.4.7',
    '9.2.4.11',
    '9.2.5.8',
    '9.3.1.1',
    '9.3.3.2',
    '9.4.1.2'
  ];

  const allClauses = Array.from(new Set([...coreClauses, ...clauseViolationsMap.keys()])).sort();
  const vpatRows = allClauses.map((clause) => {
    const info = CLAUSE_CATALOG[clause] || {
      criterion: clause.replace(/^9\./, ''),
      level: 'AA'
    };
    const matching = clauseViolationsMap.get(clause) || [];
    const totalAffected = matching.reduce((acc, v) => acc + (Array.isArray(v.nodes) ? v.nodes.length : 1), 0);
    const hasCriticalOrSerious = matching.some((v) => v.impact === 'critical' || v.impact === 'serious');

    let conformanceLevel = 'Supports';
    let remarks = 'Automated WCAG 2.2 AA / EN 301 549 evaluation detected 0 defects for this clause.';
    if (matching.length > 0) {
      conformanceLevel = hasCriticalOrSerious && totalAffected > 1 ? 'Does Not Support' : 'Partially Supports';
      const rulesList = matching.map((v) => `${v.id} (${v.impact || 'moderate'})`).join(', ');
      remarks = `${totalAffected} element(s) require remediation across rule(s): ${rulesList}.`;
    }

    return {
      clause,
      criterion: info.criterion,
      level: info.level,
      conformanceLevel,
      remarks
    };
  });

  const limitationsRows = violations.map((v) => {
    const mapped = v.compliance || mapToComplianceFrameworks(v);
    const count = Array.isArray(v.nodes) ? v.nodes.length : 1;
    return {
      ruleId: v.id,
      impact: (v.impact || 'moderate').toUpperCase(),
      clause: mapped.primaryClause,
      criterion: `${mapped.wcagCriterion} (Level ${mapped.wcagLevel})`,
      affectedCount: count,
      summary: v.help || v.description || 'Accessibility defect detected during automated browser inspection.'
    };
  });

  // Markdown generation
  const mdLines = [
    `# Accessibility Statement for ${safeOrg}`,
    '',
    `**Applies to:** ${safeDomain}  `,
    `**Regulatory Framework:** ${safeJurisdiction}  `,
    `**Conformance Status:** **${complianceStatus}** (Automated Score: ${score}/100)  `,
    `**Assessment Date:** ${assessmentDate}`,
    '',
    '## 1. Commitment to Digital Accessibility',
    `${safeOrg} is committed to ensuring digital accessibility for persons with disabilities in alignment with **Directive (EU) 2019/882 (European Accessibility Act)**, **EN 301 549 v3.2.1 (Chapter 9 — Web)**, and **WCAG 2.2 Level AA** standards.`,
    '',
    '## 2. Conformance Status & Known Limitations',
    limitationsRows.length === 0
      ? 'No automated WCAG 2.2 AA or EN 301 549 v3.2.1 violations were identified during this technical audit. Periodic manual assistive-technology testing remains recommended.'
      : 'The following accessibility limitations were detected during automated inspection and are scheduled for remediation:',
    ''
  ];

  if (limitationsRows.length > 0) {
    mdLines.push('| Rule ID | Severity | EN 301 549 Clause | WCAG Criterion | Elements | Summary |');
    mdLines.push('| --- | --- | --- | --- | ---: | --- |');
    for (const row of limitationsRows) {
      mdLines.push(
        `| \`${row.ruleId}\` | ${row.impact} | ${row.clause} | ${row.criterion} | ${row.affectedCount} | ${row.summary.replace(/\|/g, '\\|')} |`
      );
    }
    mdLines.push('');
  }

  mdLines.push(
    '## 3. Remediation Timeline',
    '- **Critical blockers:** Target resolution within **14 calendar days**.',
    '- **Serious barriers:** Target resolution within **30 calendar days**.',
    '- **Moderate & minor enhancements:** Target resolution within **60 calendar days**.',
    '',
    '## 4. Feedback & Contact Mechanism',
    `If you encounter an accessibility barrier on ${safeDomain} or require information in an accessible format, please contact our accessibility team at **${safeEmail}**. We aim to acknowledge requests within 2 business days and provide a substantive response within 5 business days.`,
    '',
    '## 5. Enforcement Procedure',
    'Under Directive (EU) 2019/882 (EAA) and applicable EU Member State transpositions, if a satisfactory response is not received within the statutory response period, users have the right to escalate a complaint to the relevant national Market Surveillance Authority or Equality Enforcement Body responsible for digital services accessibility.'
  );

  const markdown = mdLines.join('\n');

  // HTML generation (strictly escaped)
  const limitationsHtml = limitationsRows.length === 0
    ? '<p>No automated WCAG 2.2 AA or EN 301 549 v3.2.1 violations were identified during this audit. Ongoing manual screen-reader and keyboard testing is recommended.</p>'
    : `<table class="eaa-limitations-table">
        <thead>
          <tr>
            <th scope="col">Rule ID</th>
            <th scope="col">Severity</th>
            <th scope="col">EN 301 549 Clause</th>
            <th scope="col">WCAG 2.2 Criterion</th>
            <th scope="col">Elements</th>
            <th scope="col">Limitation Summary</th>
          </tr>
        </thead>
        <tbody>
          ${limitationsRows.map((row) => `
          <tr>
            <td><code>${escapeHtml(row.ruleId)}</code></td>
            <td>${escapeHtml(row.impact)}</td>
            <td>${escapeHtml(row.clause)}</td>
            <td>${escapeHtml(row.criterion)}</td>
            <td>${escapeHtml(String(row.affectedCount))}</td>
            <td>${escapeHtml(row.summary)}</td>
          </tr>`).join('')}
        </tbody>
      </table>`;

  const html = `<section class="eaa-legal-statement" aria-labelledby="eaa-statement-heading">
  <h2 id="eaa-statement-heading">European Accessibility Act (EAA) Statement — ${escapeHtml(safeOrg)}</h2>
  <p><strong>Digital Service:</strong> ${escapeHtml(safeDomain)}<br>
  <strong>Framework:</strong> ${escapeHtml(safeJurisdiction)}<br>
  <strong>Compliance Status:</strong> ${escapeHtml(complianceStatus)} (Automated Technical Score: ${escapeHtml(String(score))}/100)<br>
  <strong>Statement Prepared:</strong> ${escapeHtml(assessmentDate)}</p>

  <h3>1. Accessibility Commitment</h3>
  <p>${escapeHtml(safeOrg)} is committed to making its web services accessible to all users in accordance with Directive (EU) 2019/882 (European Accessibility Act), EN 301 549 v3.2.1 (Chapter 9), and WCAG 2.2 Level AA.</p>

  <h3>2. Known Non-Accessible Content &amp; Limitations</h3>
  ${limitationsHtml}

  <h3>3. Remediation Schedule</h3>
  <ul>
    <li><strong>Critical issues:</strong> Remediated within 14 calendar days.</li>
    <li><strong>Serious barriers:</strong> Remediated within 30 calendar days.</li>
    <li><strong>Moderate &amp; minor items:</strong> Remediated within 60 calendar days.</li>
  </ul>

  <h3>4. Feedback &amp; Accessible Alternatives</h3>
  <p>To report accessibility barriers or request content in an alternative accessible format, please contact <a href="mailto:${escapeHtml(safeEmail)}">${escapeHtml(safeEmail)}</a>. We respond to accessibility inquiries within 5 business days.</p>

  <h3>5. Enforcement Procedure</h3>
  <p>If you do not receive an adequate response through our feedback mechanism, you may submit an official complaint to your national Market Surveillance Authority or designated equality enforcement body under Directive (EU) 2019/882.</p>
</section>`;

  return { markdown, html, vpatRows };
}

module.exports = {
  CLAUSE_CATALOG,
  mapToComplianceFrameworks,
  generateEAAStatement
};
