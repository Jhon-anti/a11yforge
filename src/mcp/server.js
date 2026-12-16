#!/usr/bin/env node
'use strict';

const { scanTarget } = require('../scanner/engine');
const { generateEAAStatement } = require('../compliance/en301549');
const { suggestNearestAAColor } = require('../remediator/patches');

const SERVER_INFO = {
  name: 'a11yforge-mcp',
  version: '1.1.0'
};

const SERVER_INSTRUCTIONS =
  'Use audit_url or audit_html to run deterministic WCAG 2.2 AA and EN 301 549 (EAA) compliance checks with Before/After HTML/CSS patches. Use fix_color_contrast for exact hue-preserving AA/AAA hex fixes, and generate_eaa_statement for legal EAA/VPAT 2.5 matrices.';

const TOOLS = [
  {
    name: 'audit_url',
    description:
      'Audit a public HTTP/HTTPS URL against WCAG 2.2 AA and EN 301 549 v3.2.1 (European Accessibility Act), including 24x24px target size and Tab focus-visible obscuration probes.',
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true
    },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['url'],
      properties: {
        url: {
          type: 'string',
          description: 'Public http:// or https:// URL to audit.'
        }
      }
    }
  },
  {
    name: 'audit_html',
    description:
      'Audit raw HTML markup against WCAG 2.2 AA and EN 301 549 v3.2.1, returning compliance score, EAA risk level, and deterministic Before/After code patches.',
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false
    },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['html'],
      properties: {
        html: {
          type: 'string',
          description: 'Complete HTML document or fragment string to audit.'
        }
      }
    }
  },
  {
    name: 'generate_eaa_statement',
    description:
      'Generate a Directive (EU) 2019/882 (European Accessibility Act) Legal Accessibility Statement (Markdown + HTML) and VPAT 2.5 EN 301 549 matrix, optionally scanning a URL or HTML first.',
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true
    },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['orgName', 'domain', 'contactEmail'],
      properties: {
        orgName: {
          type: 'string',
          description: 'Legal organization or brand name.'
        },
        domain: {
          type: 'string',
          description: 'Public domain or web service URL covered by the statement.'
        },
        contactEmail: {
          type: 'string',
          description: 'Accessibility feedback email address.'
        },
        url: {
          type: 'string',
          description: 'Optional public URL to audit and populate known limitations.'
        },
        html: {
          type: 'string',
          description: 'Optional HTML markup to audit and populate known limitations.'
        }
      }
    }
  },
  {
    name: 'fix_color_contrast',
    description:
      'Mathematically adjust a foreground hex/rgb color to the nearest hue-preserving color meeting WCAG 2.2 contrast requirements against the given background.',
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false
    },
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['foregroundHex', 'backgroundHex'],
      properties: {
        foregroundHex: {
          type: 'string',
          description: 'Foreground text color (e.g. #888888 or rgb(136,136,136)).'
        },
        backgroundHex: {
          type: 'string',
          description: 'Background surface color (e.g. #FFFFFF).'
        },
        minRatio: {
          type: 'number',
          description: 'Target WCAG contrast ratio (default 4.5 for AA normal text, 3.0 for large text/UI).'
        }
      }
    }
  }
];

const PROMPTS = [
  {
    name: 'eaa-compliance-audit',
    description:
      'Run a guided WCAG 2.2 AA & EN 301 549 (European Accessibility Act) audit on a live URL and generate an EAA Legal Accessibility Statement and VPAT 2.5 matrix.',
    arguments: [
      {
        name: 'url',
        description: 'Public http:// or https:// URL to audit.',
        required: true
      },
      {
        name: 'orgName',
        description: 'Legal organization or brand name for the EAA statement.',
        required: false
      },
      {
        name: 'contactEmail',
        description: 'Accessibility feedback contact email address.',
        required: false
      }
    ]
  },
  {
    name: 'wcag-component-remediation',
    description:
      'Audit raw HTML component markup against WCAG 2.2 AA & EN 301 549, calculate hue-preserving contrast fixes, and produce verified Before/After HTML and CSS patches.',
    arguments: [
      {
        name: 'html',
        description: 'HTML document or component markup snippet to audit and remediate.',
        required: true
      }
    ]
  }
];

function sendMessage(payload) {
  process.stdout.write(`${JSON.stringify(payload)}\n`);
}

function sendResult(id, result) {
  sendMessage({ jsonrpc: '2.0', id, result });
}

function sendError(id, code, message, data) {
  const errObj = { code, message };
  if (data !== undefined) errObj.data = data;
  sendMessage({ jsonrpc: '2.0', id: id ?? null, error: errObj });
}

function toolTextResult(data, isError = false) {
  return {
    content: [
      {
        type: 'text',
        text: typeof data === 'string' ? data : JSON.stringify(data, null, 2)
      }
    ],
    isError
  };
}

async function handleToolCall(name, args) {
  const safeArgs = args && typeof args === 'object' ? args : {};

  switch (name) {
    case 'audit_url': {
      if (typeof safeArgs.url !== 'string' || !safeArgs.url.trim()) {
        return toolTextResult('Missing required parameter: "url"', true);
      }
      const scanResult = await scanTarget({ url: safeArgs.url.trim(), allowLocalhost: false });
      return toolTextResult(scanResult, false);
    }

    case 'audit_html': {
      if (typeof safeArgs.html !== 'string' || !safeArgs.html.trim()) {
        return toolTextResult('Missing required parameter: "html"', true);
      }
      const scanResult = await scanTarget({ html: safeArgs.html, allowLocalhost: false });
      return toolTextResult(scanResult, false);
    }

    case 'generate_eaa_statement': {
      const { orgName, domain, contactEmail, url, html } = safeArgs;
      if (!orgName || !domain || !contactEmail) {
        return toolTextResult(
          'Missing required parameters: "orgName", "domain", and "contactEmail" are required.',
          true
        );
      }
      let scanResult = { complianceScore: 100, violations: [], scannedAt: new Date().toISOString() };
      if (typeof url === 'string' && url.trim()) {
        scanResult = await scanTarget({ url: url.trim(), allowLocalhost: false });
      } else if (typeof html === 'string' && html.trim()) {
        scanResult = await scanTarget({ html, allowLocalhost: false });
      }

      const statement = generateEAAStatement({ orgName, domain, contactEmail, scanResult });
      return toolTextResult(
        {
          orgName,
          domain,
          contactEmail,
          complianceScore: scanResult.complianceScore,
          ...statement
        },
        false
      );
    }

    case 'fix_color_contrast': {
      const { foregroundHex, backgroundHex, minRatio } = safeArgs;
      if (!foregroundHex || !backgroundHex) {
        return toolTextResult('Missing required parameters: "foregroundHex" and "backgroundHex".', true);
      }
      const ratio = typeof minRatio === 'number' && minRatio > 1 ? minRatio : 4.5;
      const fixed = suggestNearestAAColor(foregroundHex, backgroundHex, ratio);
      if (fixed.originalRatio === null) {
        return toolTextResult(`Unable to parse color input: ${foregroundHex} / ${backgroundHex}`, true);
      }
      return toolTextResult(fixed, false);
    }

    default:
      throw Object.assign(new Error(`Unknown tool: ${name}`), { rpcCode: -32602 });
  }
}

function handlePromptGet(name, args) {
  const safeArgs = args && typeof args === 'object' ? args : {};

  switch (name) {
    case 'eaa-compliance-audit': {
      const url = typeof safeArgs.url === 'string' ? safeArgs.url.trim() : '';
      if (!url) {
        throw Object.assign(new Error('Missing required prompt argument: "url"'), { rpcCode: -32602 });
      }
      const orgName =
        typeof safeArgs.orgName === 'string' && safeArgs.orgName.trim()
          ? safeArgs.orgName.trim()
          : '[Organization Legal Name]';
      const contactEmail =
        typeof safeArgs.contactEmail === 'string' && safeArgs.contactEmail.trim()
          ? safeArgs.contactEmail.trim()
          : 'accessibility@example.com';

      let domain = url;
      try {
        domain = new URL(url).origin;
      } catch {
        // Keep raw url string if not parseable as a URL
      }

      const promptMeta = PROMPTS.find((p) => p.name === 'eaa-compliance-audit');
      return {
        description: promptMeta.description,
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: [
                `Perform a complete WCAG 2.2 AA and EN 301 549 v3.2.1 (European Accessibility Act / Directive (EU) 2019/882) audit for ${url}:`,
                `1. Call \`audit_url\` with { "url": "${url}" } to collect compliance score, EAA risk level, 24x24px target-size results, and focus-obscuration probes.`,
                `2. For every color contrast failure found, call \`fix_color_contrast\` to obtain exact hue-preserving WCAG AA/AAA replacement hex colors.`,
                `3. Summarize all violations mapped to EN 301 549 clauses with deterministic Before/After HTML and CSS patches.`,
                `4. Call \`generate_eaa_statement\` with { "orgName": "${orgName}", "domain": "${domain}", "contactEmail": "${contactEmail}", "url": "${url}" } to produce the legal EAA Accessibility Statement and VPAT 2.5 compliance matrix.`
              ].join('\n')
            }
          }
        ]
      };
    }

    case 'wcag-component-remediation': {
      const html = typeof safeArgs.html === 'string' ? safeArgs.html : '';
      if (!html.trim()) {
        throw Object.assign(new Error('Missing required prompt argument: "html"'), { rpcCode: -32602 });
      }

      const promptMeta = PROMPTS.find((p) => p.name === 'wcag-component-remediation');
      return {
        description: promptMeta.description,
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: [
                'Audit and remediate the following HTML component markup to achieve 100/100 WCAG 2.2 AA and EN 301 549 compliance:',
                '1. Call `audit_html` on the provided HTML markup.',
                '2. For any contrast issues detected, call `fix_color_contrast` to calculate exact hue-preserving replacement colors.',
                '3. Apply the Before/After HTML and CSS patches to produce clean, semantic, accessible markup (ensuring >=44px touch targets, explicit labels, landmark structure, and :focus-visible styling).',
                '4. Re-run `audit_html` on the remediated markup to verify zero remaining violations.',
                '',
                '```html',
                html,
                '```'
              ].join('\n')
            }
          }
        ]
      };
    }

    default:
      throw Object.assign(new Error(`Unknown prompt: ${name}`), { rpcCode: -32602 });
  }
}

async function handleJsonRpcMessage(msg) {
  if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') {
    if (msg && msg.id !== undefined) {
      sendError(msg.id, -32600, 'Invalid Request');
    }
    return;
  }

  const { id, method, params } = msg;
  const isNotification = id === undefined || id === null;

  if (method === 'notifications/initialized' || method.startsWith('notifications/')) {
    return;
  }

  try {
    switch (method) {
      case 'initialize': {
        sendResult(id, {
          protocolVersion: '2024-11-05',
          capabilities: { tools: {}, prompts: {} },
          serverInfo: SERVER_INFO,
          instructions: SERVER_INSTRUCTIONS
        });
        return;
      }

      case 'ping': {
        if (!isNotification) {
          sendResult(id, {});
        }
        return;
      }

      case 'tools/list': {
        sendResult(id, { tools: TOOLS });
        return;
      }

      case 'tools/call': {
        const toolName = params && params.name;
        const toolArgs = params && params.arguments;
        if (typeof toolName !== 'string' || !toolName) {
          sendError(id, -32602, 'Invalid params: tool "name" is required.');
          return;
        }
        try {
          const result = await handleToolCall(toolName, toolArgs);
          sendResult(id, result);
        } catch (err) {
          if (err && err.rpcCode) {
            sendError(id, err.rpcCode, err.message);
          } else {
            sendResult(id, toolTextResult(`Tool execution error (${err.code || 'ERROR'}): ${err.message}`, true));
          }
        }
        return;
      }

      case 'prompts/list': {
        sendResult(id, { prompts: PROMPTS });
        return;
      }

      case 'prompts/get': {
        const promptName = params && params.name;
        const promptArgs = params && params.arguments;
        if (typeof promptName !== 'string' || !promptName) {
          sendError(id, -32602, 'Invalid params: prompt "name" is required.');
          return;
        }
        try {
          const result = handlePromptGet(promptName, promptArgs);
          sendResult(id, result);
        } catch (err) {
          if (err && err.rpcCode) {
            sendError(id, err.rpcCode, err.message);
          } else {
            sendError(id, -32603, err.message || 'Internal error');
          }
        }
        return;
      }

      default: {
        if (!isNotification) {
          sendError(id, -32601, `Method not found: ${method}`);
        }
      }
    }
  } catch (err) {
    process.stderr.write(`[a11yforge-mcp] Internal error: ${err.stack || err.message}\n`);
    if (!isNotification) {
      sendError(id, -32603, 'Internal error');
    }
  }
}

function startMcpServer() {
  process.stdin.setEncoding('utf8');
  let buffer = '';
  let stdinEnded = false;
  let inFlight = 0;
  let queue = Promise.resolve();

  const maybeExit = () => {
    if (stdinEnded && inFlight === 0) {
      process.exit(0);
    }
  };

  const processLine = (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;

    let parsed;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      sendError(null, -32700, 'Parse error: invalid JSON');
      return;
    }

    inFlight++;
    queue = queue
      .then(() => handleJsonRpcMessage(parsed))
      .catch((err) => {
        process.stderr.write(`[a11yforge-mcp] Unhandled message error: ${err.message}\n`);
      })
      .finally(() => {
        inFlight--;
        maybeExit();
      });
  };

  process.stdin.on('data', (chunk) => {
    buffer += chunk;
    let idx;
    while ((idx = buffer.indexOf('\n')) !== -1) {
      const line = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 1);
      processLine(line);
    }
  });

  process.stdin.on('end', () => {
    stdinEnded = true;
    if (buffer.trim()) {
      processLine(buffer);
      buffer = '';
    }
    maybeExit();
  });

  process.stderr.write('[a11yforge-mcp] JSON-RPC 2.0 MCP server ready on stdio\n');
}

if (require.main === module) {
  startMcpServer();
}

module.exports = {
  SERVER_INFO,
  TOOLS,
  PROMPTS,
  handleJsonRpcMessage,
  handleToolCall,
  handlePromptGet,
  startMcpServer
};
