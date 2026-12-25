# Arrow Arena - one container that serves the built game and the Colyseus WebSocket server.
FROM node:22-slim

WORKDIR /app
ENV NODE_ENV=production

# Install all dependencies (the build needs Vite and TypeScript), then build the browser client.
COPY package.json package-lock.json ./
RUN npm ci --include=dev

COPY . .
RUN npm run build && npm prune --omit=dev

# The server reads PORT (default 2567 locally, 3000 here) and HOST (default 0.0.0.0).
ENV PORT=3000
EXPOSE 3000

# GET /health answers {"ok":true,"service":"arrow-arena",...}
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["npm", "start"]
