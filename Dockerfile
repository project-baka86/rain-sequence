FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm test && npm run build && npm run test:production && npm prune --omit=dev --no-audit --no-fund && mkdir runtime && mv node_modules dist server shared package.json runtime/

FROM node:24-bookworm-slim
ENV NODE_ENV=production MAI_DATA_DIR=/app/data PORT=3000
WORKDIR /app
RUN mkdir data backups && chown node:node data backups
COPY --from=build --chown=node:node /app/runtime/ ./
USER node
EXPOSE 3000
CMD ["node","server/index.ts","--production"]
