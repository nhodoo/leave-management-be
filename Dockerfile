FROM node:24-bookworm-slim AS base
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*

FROM base AS build
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY prisma ./prisma
COPY prisma.config.ts ./
COPY src/config ./src/config
RUN npm run db:generate
COPY tsconfig.json eslint.config.mjs ./
COPY src ./src
COPY db ./db
COPY tests ./tests
RUN npm run build

FROM base AS runtime
# Keep the local Prisma CLI for migrate deploy. Credentials come from Compose.
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist/src ./dist/src
COPY --from=build /app/dist/db ./dist/db
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/src/config ./src/config
COPY package.json prisma.config.ts ./
COPY db/seed/*.sql ./db/seed/
USER node
EXPOSE 3000
CMD ["sh", "-c", "npm run db:migrate && exec node dist/src/main.js"]
