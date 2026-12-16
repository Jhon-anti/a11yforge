# A11yForge — White-Label EAA (EN 301 549) & WCAG 2.2 AA Compliance Engine

[![Listed on mcpservers.org](https://mcpservers.org/badge.svg)](https://mcpservers.org/servers/jhon-anti/a11yforge)

> **Zero-API-Cost Accessibility Auditing, Deterministic Code Remediation, Legal EAA & AODA Statements, Web Studio, CLI & MCP Server.**  
> *Motor determinista de auditoría de accesibilidad para la Ley Europea de Accesibilidad (EAA / EN 301 549 v3.2.1), Ontario AODA y WCAG 2.2 AA — cero costes de API de IA, parches exactos de código, informes marca blanca y servidor MCP.*

- **Website, Live Scanner & Order Builder:** [https://jhon-anti.github.io/a11yforge/](https://jhon-anti.github.io/a11yforge/)
- **MCP Directory Listing:** [mcpservers.org/servers/jhon-anti/a11yforge](https://mcpservers.org/servers/jhon-anti/a11yforge)
- **Maintainer Contact:** [silvajhonpro1997@gmail.com](mailto:silvajhonpro1997@gmail.com)

---

## Commercial Licensing & Done-For-You Compliance Packs

While the core CLI and MCP server source is MIT-licensed for self-hosted/developer use, pre-built white-label studio packs, commercial license keys, and turnkey remediation deliverables are available with **one-time pricing** (no recurring SaaS fees):

| Tier | Price | What You Get |
| --- | --- | --- |
| **Pro Studio (Lifetime)** | **$49 one-time** | Unlimited local white-label HTML/PDF exports, CLI & MCP IDE server |
| **Done-For-You Site Fix Pack** | **$99 flat** | Unredacted WCAG 2.2 AA / EAA / Ontario AODA code patches + Legal Accessibility Statement + VPAT 2.5 summary delivered within 2 hours |
| **Agency Team Pack (10 Seats)** | **$129 one-time** | Custom agency branding, client cover reports, CI/CD gates & MCP IDE server (`$12.90/seat`) |

- **Order / Request Audit Online:** [https://jhon-anti.github.io/a11yforge/#order-builder](https://jhon-anti.github.io/a11yforge/#order-builder)
- **Accepted Payment Rails:** Card / Direct Invoice Link, USDC / USDT (`Polygon`, `TRC-20`, `Base`), International Wire / ACH (`USD`), or Payoneer B2B
- **Direct Inquiries & Instant License Key Issuance:** [silvajhonpro1997@gmail.com](mailto:silvajhonpro1997@gmail.com)

---

## Core Capabilities

- **Headless Chromium + axe-core + WCAG 2.2 Probes (`src/scanner/engine.js`)**:
  - Runs full `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`, and `best-practice` rulesets in real headless Chromium.
  - Custom **WCAG 2.2 SC 2.5.8 (`target-size-minimum`)** probe verifying `>= 24x24 CSS px` interactive hit targets and center-to-center spacing.
  - Custom **WCAG 2.2 SC 2.4.7 & 2.4.11 (`focus-visible-obscured`)** keyboard `Tab` traversal probe checking visible `:focus-visible` indicators and fixed/sticky overlay obscuration.
  - Built-in **SSRF protection** (`validatePublicUrl` + Playwright request interception) blocking loopback, RFC1918, link-local/cloud metadata (`169.254.169.254`), and private IPv6 ranges unless `--allow-localhost` is explicitly passed in CLI.
- **EN 301 549 v3.2.1 & EAA Legal Compliance Engine (`src/compliance/en301549.js`)**:
  - Maps every violation to **EN 301 549 Chapter 9 clauses** (`9.1.1.1`, `9.1.4.3`, `9.2.4.11`, `9.2.5.8`, `9.3.1.1`, `9.3.3.2`, `9.4.1.2`, etc.), **EAA Annex I**, and **US ADA Title III / Section 508**.
  - Generates a ready-to-publish **Directive (EU) 2019/882 Accessibility Statement** (Markdown + XSS-escaped HTML) and **VPAT 2.5** conformance matrix.
- **Deterministic Code-Patch Remediator (`src/remediator/patches.js`)**:
  - Produces copy-paste **Before / After HTML & CSS patches** with zero LLM calls (`$0` API COGS).
  - Mathematical HSL contrast solver (`suggestNearestAAColor`) that preserves hue while reaching `>= 4.5:1` (or `3.0:1` for large text/UI).
- **White-Label HTML/PDF Report Generator (`src/reports/whitelabel.js`)**:
  - Standalone, print-ready (`Print / Save PDF`), XSS-sanitized HTML compliance reports with custom agency branding, SVG score gauge, clause matrix, code diffs, and **Prospect Teaser Mode** (shows top 3 patches + unlock CTA, gating full patches & legal statement).
- **Web Studio, CLI & AI IDE MCP Server**:
  - Express Web Studio (`src/server/index.js` + `public/`)
  - CLI (`bin/a11yforge.js`)
  - Stdio JSON-RPC 2.0 MCP Server (`src/mcp/server.js`)

---

## EN 301 549 & WCAG 2.2 AA Coverage

| Standard / Framework | Scope Covered |
| --- | --- |
| **Directive (EU) 2019/882 (EAA)** | Legal accessibility statement generator, remediation SLAs, feedback & Market Surveillance enforcement clauses |
| **EN 301 549 v3.2.1 (Chapter 9)** | Clause mapping across `9.1.1.1` – `9.4.1.2` + 15-clause VPAT 2.5 matrix |
| **WCAG 2.2 Level AA** | Full `axe-core` coverage + custom **SC 2.5.8 Target Size (Minimum)** & **SC 2.4.11 Focus Not Obscured** probes |
| **ADA Title III / Section 508** | Cross-referenced per violation for US/EU dual compliance |

---

## Quick Start (Local Development)

### Prerequisites
- **Node.js >= 20** (tested on Node 22)
- **Google Chrome or Chromium** installed locally (`CHROME_PATH` defaults to `/usr/bin/google-chrome`)

```bash
git clone https://github.com/Jhon-anti/a11yforge.git
cd a11yforge
npm install

# Optional if Chrome/Chromium is at a custom path:
export CHROME_PATH=/usr/bin/google-chrome

# Run automated test suite (8 test groups including Playwright E2E)
npm test
```

---

## CLI Usage (`a11yforge`)

### One-Command Execution via GitHub (`npx`)

Run A11yForge directly from GitHub without cloning the repository first (requires **Node.js >= 20** and local Chrome/Chromium):

```bash
# Inspect CLI help and options
npx -y --package=github:Jhon-anti/a11yforge a11yforge --help

# Scan any live website and generate a standalone white-label HTML/PDF report
npx -y --package=github:Jhon-anti/a11yforge a11yforge scan https://example.com --out report.html
```

> **Note for npm 12+ users:** npm v12+ disables `git:` / `github:` package fetches by default (`EALLOWGIT`). If you hit `EALLOWGIT`, pass `--allow-git=all`:
> `npx --allow-git=all -y --package=github:Jhon-anti/a11yforge a11yforge scan https://example.com --out report.html`

### Local Repo CLI (`node bin/a11yforge.js` or `npm link`)

You can also run from a local clone via `node bin/a11yforge.js` or install globally (`npm link`) to invoke `a11yforge`:

### Scan a Live URL or Local HTML File
```bash
# Full white-label report for a client website
node bin/a11yforge.js scan https://example.com \
  --out ./report-full.html \
  --json ./report-telemetry.json \
  --agency "Nordic A11y Studio" \
  --tagline "EAA & WCAG 2.2 AA Compliance Partner" \
  --color "#0A6847" \
  --org "Example GmbH" \
  --email "accessibility@example.com"

# Prospect teaser report (top 3 patches + unlock CTA)
node bin/a11yforge.js scan ./demo.html \
  --teaser \
  --out ./prospect-teaser.html \
  --unlock-url "https://buy.polar.sh/your-checkout-link"
```

#### CLI Options
- `--out <report.html>`: Write standalone white-label HTML/PDF report
- `--json <out.json>`: Write structured JSON audit telemetry
- `--teaser`: Render prospect teaser report (top 3 patches + unlock CTA, hides full EAA statement)
- `--agency <name>`: White-label agency name
- `--tagline <text>`: White-label agency tagline
- `--color <hex>`: Brand accent hex color (default `#0A6847`)
- `--unlock-url <url>`: CTA URL used in teaser mode
- `--email <email>`: Contact email embedded in report & EAA statement
- `--org <name>`: Client organization name for EAA statement
- `--allow-localhost`: Permit scanning localhost/private targets during local QA

### Generate Offline HMAC License Keys
```bash
export A11YFORGE_LICENSE_SECRET="your-strong-secret"
node bin/a11yforge.js keygen buyer@acme.eu pro
node bin/a11yforge.js keygen studio@agency.eu agency
```

---

## Web Studio & HTTP API

Start the Web Studio server on port `3456` (or `PORT` env var):

```bash
npm start
# A11yForge Web Studio listening on http://localhost:3456
```

### API Endpoints
- `GET /api/health` — Health check (`{ ok: true, service: "a11yforge", version: "1.0.0" }`)
- `GET /api/pricing` — Pricing tiers, Polar/direct checkout URLs, and competitor benchmarks
- `POST /api/license/verify` — Verify an offline `A11Y-...` HMAC key or Polar.sh license key
- `POST /api/scan` — Run headless Chromium scan (`{ mode: "url" | "html", target, brand, isTeaser, licenseKey }`)
- `POST /api/report/html` — Render downloadable white-label HTML/PDF compliance report

---

## MCP Server Setup (`a11yforge-mcp`)

A11yForge ships a zero-dependency **Model Context Protocol (MCP)** stdio JSON-RPC 2.0 server (`src/mcp/server.js`) exposing 4 tools:

1. `audit_url` — Audit a public `http://` / `https://` URL against WCAG 2.2 AA & EN 301 549
2. `audit_html` — Audit raw HTML markup and return compliance score + code patches
3. `generate_eaa_statement` — Generate Directive (EU) 2019/882 Legal Statement + VPAT 2.5 matrix
4. `fix_color_contrast` — Calculate nearest hue-preserving WCAG AA/AAA foreground hex color

### One-Command `npx` Launch (Zero Clone Required)

```bash
npx -y --package=github:Jhon-anti/a11yforge a11yforge-mcp
```

### `mcp_config.json` (Antigravity / Cursor / Claude Code / Windsurf)

Add to your IDE's `mcp_config.json` (or `.cursor/mcp.json` / Claude Code MCP config):

```json
{
  "mcpServers": {
    "a11yforge": {
      "command": "npx",
      "args": ["-y", "--package=github:Jhon-anti/a11yforge", "a11yforge-mcp"],
      "env": {
        "CHROME_PATH": "/usr/bin/google-chrome"
      }
    }
  }
}
```

> **Note for npm 12+ users:** If your environment defaults `allow-git` to `none` (`EALLOWGIT`), add `"npm_config_allow_git": "all"` to `"env"` (or prepend `"--allow-git=all"` in `"args"`).

#### Alternative: Local Clone Configuration
```json
{
  "mcpServers": {
    "a11yforge": {
      "command": "node",
      "args": ["/absolute/path/to/a11yforge/src/mcp/server.js"],
      "env": {
        "CHROME_PATH": "/usr/bin/google-chrome"
      }
    }
  }
}
```

*(If installed globally via `npm install -g .`, you can replace `"command": "node"` and `"args"` with `"command": "a11yforge-mcp"`.)*

---

## Docker & Render Deployment

### Local Docker Build & Run
```bash
docker build -t a11yforge:latest .

docker run --rm -p 3456:3456 \
  -e A11YFORGE_LICENSE_SECRET="change-me-in-production" \
  -e CONTACT_EMAIL="sales@yourdomain.com" \
  a11yforge:latest
```

The `Dockerfile` uses `node:22-bookworm-slim`, installs `chromium` and standard fonts, creates a `/usr/bin/google-chrome` symlink, sets `CHROME_PATH=/usr/bin/chromium`, runs as non-root user `node`, and exposes `/api/health`.

### One-Click Render Blueprint (`render.yaml`)
Push this repository to GitHub/GitLab and connect it to Render as a Blueprint. `render.yaml` provisions a Docker web service with:
- `PORT` (`3456`)
- `CHROME_PATH` (`/usr/bin/chromium`)
- `A11YFORGE_LICENSE_SECRET` (auto-generated by Render)
- `POLAR_ORG_ID`, `POLAR_PRO_CHECKOUT_URL`, `POLAR_AGENCY_CHECKOUT_URL`
- `DIRECT_AUDIT_99_URL`, `USDT_TRC20_ADDRESS`, `CONTACT_EMAIL`

> **Tip:** Render's `free` plan works for lightweight single-page audits; upgrade to `starter` (512 MB+ RAM) if running concurrent Chromium scans.

---

## Polar.sh & Offline Licensing

`src/billing/licensing.js` supports dual verification:

1. **Offline HMAC-SHA256 Keys (`A11Y-<TIER>-<payload>.<sig16>`)**:
   - Issued via `a11yforge keygen <email> [pro|agency]` using `A11YFORGE_LICENSE_SECRET`.
   - Verified locally in constant time (`crypto.timingSafeEqual`) with zero network calls.
2. **Polar.sh Customer Portal License Keys**:
   - Any non-`A11Y-` key is validated against `https://api.polar.sh/v1/customer-portal/license-keys/validate` using `POLAR_ORG_ID`.
   - Tier (`pro` or `agency`) is inferred automatically from Polar benefit/product metadata.

---

## Automated Tests

```bash
npm test
```

Runs `tests/run-tests.js` using Node's built-in `node:assert/strict`, covering:
1. Contrast remediator & code-patch generator
2. EN 301 549 clause mapping & Directive (EU) 2019/882 EAA legal statement
3. Headless Chromium + `axe-core` + WCAG 2.2 (`target-size-minimum`, `focus-visible-obscured`) scanner
4. Offline HMAC-SHA256 license generation & tamper rejection
5. MCP stdio JSON-RPC 2.0 handshake, tool discovery, and tool execution
6. SSRF protection (`127.0.0.1`, `169.254.169.254`)
7. White-label XSS escaping & prospect teaser gating
