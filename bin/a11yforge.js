#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const { scanTarget } = require('../src/scanner/engine');
const { renderWhiteLabelReport } = require('../src/reports/whitelabel');
const { generateOfflineLicenseKey } = require('../src/billing/licensing');

function printHelp() {
  const usage = `A11yForge CLI v1.1.0 — EAA (EN 301 549 v3.2.1) & WCAG 2.2 AA Auditor

Usage:
  a11yforge scan <url-or-html-file> [options]
  a11yforge keygen <email> [tier]
  a11yforge mcp
  a11yforge serve

Scan Options:
  --out <report.html>       Write standalone white-label HTML/PDF report
  --json <out.json>         Write raw structured JSON audit telemetry
  --fail-under <score>      Fail with exit code 2 if complianceScore < score (0-100)
  --teaser                  Render prospect teaser report (top 3 patches + unlock CTA)
  --agency <name>           White-label agency name
  --tagline <text>          White-label agency tagline
  --color <hex>             Brand accent hex color (default #0A6847)
  --unlock-url <url>        CTA link used in teaser mode
  --email <email>           Contact email embedded in report & EAA statement
  --org <name>              Client organization name for EAA legal statement
  --allow-localhost         Permit scanning localhost/private network targets

Keygen Arguments:
  <email>                   Licensee email address
  [tier]                    pro | agency (default: pro)
`;
  process.stdout.write(usage);
}

function parseScanArgs(args) {
  const opts = {
    target: null,
    out: null,
    json: null,
    failUnder: null,
    teaser: false,
    allowLocalhost: false,
    brand: {}
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--help' || arg === '-h') {
      opts.help = true;
      return opts;
    }

    if (arg === '--teaser') {
      opts.teaser = true;
      continue;
    }
    if (arg === '--allow-localhost') {
      opts.allowLocalhost = true;
      continue;
    }

    const eqIdx = arg.indexOf('=');
    let flag = arg;
    let val = null;
    if (arg.startsWith('--') && eqIdx !== -1) {
      flag = arg.slice(0, eqIdx);
      val = arg.slice(eqIdx + 1);
    }

    const readNext = () => {
      if (val !== null) return val;
      if (i + 1 >= args.length || args[i + 1].startsWith('--')) {
        throw new Error(`Option ${flag} requires a value.`);
      }
      i++;
      return args[i];
    };

    if (flag === '--out') {
      opts.out = readNext();
    } else if (flag === '--json') {
      opts.json = readNext();
    } else if (flag === '--fail-under') {
      const rawScore = readNext();
      const trimmed = String(rawScore).trim();
      const parsedScore = Number(trimmed);
      if (!trimmed || !Number.isFinite(parsedScore) || parsedScore < 0 || parsedScore > 100) {
        throw new Error(`Invalid --fail-under value "${rawScore}". Expected a numeric score between 0 and 100.`);
      }
      opts.failUnder = parsedScore;
    } else if (flag === '--agency') {
      opts.brand.agencyName = readNext();
    } else if (flag === '--tagline') {
      opts.brand.agencyTagline = readNext();
    } else if (flag === '--color') {
      opts.brand.brandColor = readNext();
    } else if (flag === '--unlock-url') {
      opts.brand.unlockUrl = readNext();
    } else if (flag === '--email') {
      opts.brand.contactEmail = readNext();
    } else if (flag === '--org') {
      opts.brand.orgName = readNext();
    } else if (arg.startsWith('-')) {
      throw new Error(`Unknown option: ${arg}`);
    } else if (!opts.target) {
      opts.target = arg;
    } else {
      throw new Error(`Unexpected extra argument: ${arg}`);
    }
  }

  return opts;
}

async function runScanCommand(args) {
  const opts = parseScanArgs(args);
  if (opts.help) {
    printHelp();
    return 0;
  }

  if (!opts.target) {
    throw new Error('Missing required target <url-or-html-file>.');
  }

  let scanInput;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(opts.target)) {
    scanInput = { url: opts.target, allowLocalhost: opts.allowLocalhost };
  } else {
    const filePath = path.resolve(process.cwd(), opts.target);
    if (!fs.existsSync(filePath)) {
      throw new Error(`Target file not found: ${filePath}`);
    }
    const html = fs.readFileSync(filePath, 'utf8');
    scanInput = { html, allowLocalhost: opts.allowLocalhost };
  }

  const result = await scanTarget(scanInput);

  if (opts.json) {
    const jsonPath = path.resolve(process.cwd(), opts.json);
    fs.mkdirSync(path.dirname(jsonPath), { recursive: true });
    fs.writeFileSync(jsonPath, JSON.stringify(result, null, 2), 'utf8');
  }

  if (opts.out) {
    const htmlReport = renderWhiteLabelReport(result, opts.brand, { isTeaser: opts.teaser });
    const outPath = path.resolve(process.cwd(), opts.out);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, htmlReport, 'utf8');
  }

  process.stdout.write(
    [
      `A11yForge Audit Complete`,
      `Target:        ${result.finalUrl || result.scannedTarget}`,
      `Page Title:    ${result.pageTitle}`,
      `Score:         ${result.complianceScore}/100 (EAA Risk: ${result.eaaRiskLevel})`,
      `Violations:    ${result.summary.totalViolations} rules (${result.summary.totalNodesAffected} nodes) ` +
        `[critical=${result.summary.critical}, serious=${result.summary.serious}, moderate=${result.summary.moderate}, minor=${result.summary.minor}]`,
      `Passed Checks: ${result.summary.passesCount}`,
      opts.out ? `HTML Report:   ${path.resolve(process.cwd(), opts.out)}${opts.teaser ? ' (teaser)' : ''}` : null,
      opts.json ? `JSON Telemetry:${path.resolve(process.cwd(), opts.json)}` : null,
      `Commercial Packs: Pro Studio ($49) · DFY Site Fix + VPAT ($99) · Agency 10-Seat ($129) -> https://jhon-anti.github.io/a11yforge/#order-builder`
    ]
      .filter(Boolean)
      .join('\n') + '\n'
  );

  if (opts.failUnder !== null && result.complianceScore < opts.failUnder) {
    process.stderr.write(
      `FAIL: Compliance score ${result.complianceScore}/100 is below --fail-under threshold ${opts.failUnder}/100.\n`
    );
    return 2;
  }

  return 0;
}

function runKeygenCommand(args) {
  const email = args[0];
  const tier = args[1] || 'pro';
  if (!email || email === '--help' || email === '-h') {
    if (email === '--help' || email === '-h') {
      printHelp();
      return 0;
    }
    throw new Error('Usage: a11yforge keygen <email> [pro|agency]');
  }
  const normalizedTier = String(tier).toLowerCase();
  if (normalizedTier !== 'pro' && normalizedTier !== 'agency') {
    throw new Error(`Invalid tier "${tier}". Expected "pro" or "agency".`);
  }

  const key = generateOfflineLicenseKey(email, normalizedTier);
  process.stdout.write(`${key}\n`);
  return 0;
}

async function main() {
  const argv = process.argv.slice(2);
  const subcommand = argv[0];

  if (!subcommand || subcommand === '--help' || subcommand === '-h') {
    printHelp();
    process.exit(0);
  }

  if (subcommand === '--version' || subcommand === '-v') {
    process.stdout.write('a11yforge v1.1.0\n');
    process.exit(0);
  }

  try {
    let code = 0;
    if (subcommand === 'scan') {
      code = await runScanCommand(argv.slice(1));
    } else if (subcommand === 'keygen') {
      code = runKeygenCommand(argv.slice(1));
    } else if (subcommand === 'mcp') {
      if (argv[1] === '--help' || argv[1] === '-h') {
        printHelp();
        process.exit(0);
      }
      const { startMcpServer } = require('../src/mcp/server');
      startMcpServer();
      return;
    } else if (subcommand === 'serve') {
      if (argv[1] === '--help' || argv[1] === '-h') {
        printHelp();
        process.exit(0);
      }
      const serverModule = require('../src/server/index');
      if (typeof serverModule.startServer === 'function') {
        serverModule.startServer();
      } else if (typeof serverModule.createApp === 'function') {
        const port = Number(process.env.PORT) || 3456;
        serverModule.createApp().listen(port);
      } else {
        throw new Error('Server entry point does not export startServer or createApp.');
      }
      return;
    } else {
      throw new Error(`Unknown subcommand "${subcommand}". Run "a11yforge --help" for usage.`);
    }
    process.exit(code);
  } catch (err) {
    process.stderr.write(`Error${err.code ? ` [${err.code}]` : ''}: ${err.message}\n`);
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}

module.exports = {
  parseScanArgs,
  runScanCommand,
  runKeygenCommand
};
