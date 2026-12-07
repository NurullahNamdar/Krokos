# syntax=docker/dockerfile:1.7
# =============================================================================
# KROKOS API image. Build from the repository root:
#   docker build -f apps/api/Dockerfile -t krokos-api .
#
# Contract with apps/api (implemented in the API phase):
#   - `pnpm --filter @krokos/api build` emits dist/server.js
#   - the Prisma schema lives in apps/api/prisma/schema.prisma
#   - `prisma` is a production dependency, so `prisma migrate deploy` can run
#     from this image (see the `migrate` service in docker-compose.yml)
# =============================================================================

ARG NODE_VERSION=22
ARG PNPM_VERSION=10.28.0

# ---------------------------------------------------------------------- base
FROM node:${NODE_VERSION}-bookworm-slim AS base
ARG PNPM_VERSION
ENV CI=true \
    npm_config_store_dir=/pnpm/store
# Prisma inspects OpenSSL to choose its engine binary.
RUN apt-get update \
 && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/* \
 && npm install -g pnpm@${PNPM_VERSION}
WORKDIR /repo

# --------------------------------------------------------------------- build
FROM base AS build
# Manifests first: the dependency layer is reused until a manifest or the
# lockfile changes, not on every source edit.
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
RUN --mount=type=cache,id=krokos-pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --filter "@krokos/api..."

COPY tsconfig.base.json ./
COPY packages/shared/ packages/shared/
COPY apps/api/ apps/api/
RUN pnpm --filter @krokos/shared build \
 && pnpm --filter @krokos/api exec prisma generate \
 && pnpm --filter @krokos/api build

# Self-contained runtime tree: the API, its production dependencies and the
# compiled @krokos/shared — no dev dependencies, no sources, no other apps.
RUN --mount=type=cache,id=krokos-pnpm-store,target=/pnpm/store \
    pnpm --filter @krokos/api deploy --prod --legacy /out \
 && cd /out \
 && ./node_modules/.bin/prisma generate

# ------------------------------------------------------------------- runtime
FROM node:${NODE_VERSION}-bookworm-slim AS runtime
RUN apt-get update \
 && apt-get install -y --no-install-recommends openssl ca-certificates tini \
 && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production \
    PORT=4000
WORKDIR /app
COPY --from=build --chown=node:node /out ./
COPY --chown=node:node --chmod=0555 apps/api/docker-start.sh ./docker-start.sh
USER node
EXPOSE 4000
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=5 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT ?? '4000') + '/api/v1/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
# tini reaps zombies and forwards SIGTERM so the server can shut down gracefully.
ENTRYPOINT ["/usr/bin/tini", "--"]
# Set RUN_MIGRATIONS_ON_START=true on hosts without a separate migration step.
CMD ["./docker-start.sh"]
