FROM node:22-bookworm-slim

LABEL io.modelcontextprotocol.server.name="io.github.Jhon-anti/a11yforge"
LABEL org.opencontainers.image.source="https://github.com/Jhon-anti/a11yforge"
LABEL org.opencontainers.image.description="WCAG 2.2 AA, EAA (EN 301 549) & ADA accessibility audit, code-patch & VPAT MCP server"

ENV NODE_ENV=production \
    PORT=3456 \
    PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 \
    CHROME_PATH=/usr/bin/chromium

RUN apt-get update && apt-get install -y --no-install-recommends \
    chromium \
    fonts-liberation \
    fonts-dejavu-core \
    fonts-noto-color-emoji \
    ca-certificates \
    && ln -sf /usr/bin/chromium /usr/bin/google-chrome \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY bin ./bin
COPY config ./config
COPY public ./public
COPY src ./src

RUN chown -R node:node /app
USER node

EXPOSE 3456

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3456) + '/api/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "src/server/index.js"]
