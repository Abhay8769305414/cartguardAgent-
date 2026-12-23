# Production Dockerfile for CartGuard Browser Worker & MCP Server
FROM mcr.microsoft.com/playwright:v1.48.0-jammy

WORKDIR /app

# Install Node.js tooling
COPY package*.json ./
COPY packages/browser-worker/package*.json ./packages/browser-worker/
COPY packages/mcp-server/package*.json ./packages/mcp-server/
COPY packages/agent-core/package*.json ./packages/agent-core/
COPY apps/web/package*.json ./apps/web/

RUN npm install

# Copy source code
COPY . .

# Environment variables
ENV NODE_ENV=production
ENV PORT=3001

EXPOSE 3001

CMD ["npm", "run", "eval"]
