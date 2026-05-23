# AddressPilot AI — Cloud Run (Node 20, Next.js standalone, MCP via npx)
FROM node:20-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:20-bookworm-slim AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM node:20-bookworm-slim AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=8080
ENV HOSTNAME=0.0.0.0

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && mkdir -p /app/mcp-bundle /home/node \
  && chown -R node:node /home/node /app/mcp-bundle \
  && cd /app/mcp-bundle \
  && npm init -y \
  && npm install mongodb-mcp-server@latest

ENV HOME=/home/node
ENV PATH="/app/mcp-bundle/node_modules/.bin:/usr/local/bin:/usr/bin:/bin"
ENV MONGODB_MCP_COMMAND=/app/scripts/run-mongodb-mcp.sh
ENV MONGODB_MCP_CWD=/app/mcp-bundle/node_modules/mongodb-mcp-server

COPY --from=builder /app/public ./public
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/node_modules/@google ./node_modules/@google
COPY scripts/run-mongodb-mcp.sh ./scripts/run-mongodb-mcp.sh
COPY docker-entrypoint.sh ./docker-entrypoint.sh
RUN chmod +x ./docker-entrypoint.sh ./scripts/run-mongodb-mcp.sh \
  && chown -R node:node ./scripts

USER node
EXPOSE 8080
CMD ["./docker-entrypoint.sh"]
