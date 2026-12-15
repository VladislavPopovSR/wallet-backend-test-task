FROM node:24-alpine3.23 AS base
WORKDIR /app
COPY package.json package-lock.json ./

FROM base AS tooling
RUN apk add --no-cache openssl
RUN --mount=type=cache,target=/root/.npm npm ci --ignore-scripts --no-audit --no-fund
COPY prisma.config.ts ./
COPY prisma/schema.prisma ./prisma/
RUN npx --no-install prisma version

FROM tooling AS migrate
COPY prisma/migrations ./prisma/migrations
USER node
CMD ["node_modules/.bin/prisma", "migrate", "deploy"]

FROM tooling AS build
COPY tsconfig*.json nest-cli.json ./
COPY src ./src
RUN npm run build

FROM base AS runtime
ENV NODE_ENV=production PORT=3917
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev --omit=optional --ignore-scripts --no-audit --no-fund
COPY --from=build /app/dist ./dist
USER node
EXPOSE 3917
CMD ["node", "dist/main.js"]
