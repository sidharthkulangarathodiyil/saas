# Keyline web app (agent app, brokerage console, homeowner portal, marketing).
# Build from the repo root:  docker build -f apps/web/Dockerfile -t keyline/web .
FROM node:22-alpine AS base
RUN corepack enable
WORKDIR /repo

FROM base AS deps
COPY pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY pnpm-lock.yaml* ./
COPY apps/web/package.json apps/web/
COPY packages/core/package.json packages/core/
COPY packages/db/package.json packages/db/
RUN if [ -f pnpm-lock.yaml ]; then pnpm install --frozen-lockfile --filter @keyline/web...; \
    else pnpm install --filter @keyline/web...; fi

FROM deps AS build
COPY packages/core packages/core
COPY packages/db packages/db
COPY apps/web apps/web
ENV NEXT_TELEMETRY_DISABLED=1
# Placeholders so `next build` can evaluate server modules that read env at import time.
ENV DATABASE_URL=postgres://build:build@127.0.0.1:5432/build \
    AUTH_SECRET=build-time-secret-not-used-in-production \
    APP_BASE_URL=http://localhost:3000
RUN pnpm --filter @keyline/core build && pnpm --filter @keyline/db build && pnpm --filter @keyline/web build

FROM node:22-alpine AS run
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
RUN addgroup -S app && adduser -S app -G app
COPY --from=build --chown=app:app /repo/apps/web/.next/standalone ./
COPY --from=build --chown=app:app /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=app:app /repo/apps/web/public ./apps/web/public
USER app
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=3s --retries=5 CMD wget -qO- http://127.0.0.1:3000/api/health >/dev/null || exit 1
CMD ["node", "apps/web/server.js"]
