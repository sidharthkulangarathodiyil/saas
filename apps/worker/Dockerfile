# Keyline background worker: feed sync, valuations, reports, sending, consent sweeps.
# Build from the repo root:  docker build -f apps/worker/Dockerfile -t keyline/worker .
FROM node:22-alpine AS base
RUN corepack enable
WORKDIR /repo

FROM base AS deps
COPY pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY pnpm-lock.yaml* ./
COPY apps/worker/package.json apps/worker/
COPY packages/core/package.json packages/core/
COPY packages/db/package.json packages/db/
RUN if [ -f pnpm-lock.yaml ]; then pnpm install --frozen-lockfile --filter @keyline/worker...; \
    else pnpm install --filter @keyline/worker...; fi

FROM deps AS run
COPY packages/core packages/core
COPY packages/db packages/db
COPY apps/worker apps/worker
RUN pnpm --filter @keyline/core build && pnpm --filter @keyline/db build \
 && addgroup -S app && adduser -S app -G app && chown -R app:app /repo
ENV NODE_ENV=production
USER app
WORKDIR /repo/apps/worker
CMD ["pnpm", "start"]
