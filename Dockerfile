FROM node:24-alpine3.23

RUN apk add --no-cache make openssl
WORKDIR /app

COPY package.json package-lock.json ./
COPY prisma.config.ts ./
COPY prisma/schema.prisma ./prisma/
RUN npm ci --ignore-scripts --no-audit --no-fund && npx --no-install prisma version

COPY tsconfig*.json nest-cli.json ./
COPY src ./src
RUN npm run build
COPY prisma/migrations ./prisma/migrations

ENV NODE_ENV=production PORT=3917
USER node
EXPOSE 3917
CMD ["sh", "-c", "npx --no-install prisma migrate deploy && exec node dist/main.js"]
