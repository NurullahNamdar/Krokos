# syntax=docker/dockerfile:1.7
# =============================================================================
# KROKOS web image: Vite build served by Nginx (with Brotli). Build from the
# repository root:
#   docker build -f apps/web/Dockerfile -t krokos-web .
#
# Contract with apps/web (implemented in the web phase):
#   - `pnpm --filter @krokos/web build` emits a static site in apps/web/dist,
#     fingerprinted files under /assets, optionally with .br/.gz siblings.
# =============================================================================

ARG NODE_VERSION=22
ARG PNPM_VERSION=10.28.0
ARG ALPINE_VERSION=3.22

# --------------------------------------------------------------------- build
FROM node:${NODE_VERSION}-bookworm-slim AS build
ARG PNPM_VERSION
ENV CI=true \
    npm_config_store_dir=/pnpm/store
RUN npm install -g pnpm@${PNPM_VERSION}
WORKDIR /repo

COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/web/package.json apps/web/
RUN --mount=type=cache,id=krokos-pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --filter "@krokos/web..."

COPY tsconfig.base.json ./
COPY packages/shared/ packages/shared/
COPY apps/web/ apps/web/

# Public build-time configuration. It ends up in the JavaScript bundle that
# every visitor downloads, so it must never contain secrets.
ARG VITE_API_BASE_URL=/api/v1
ARG VITE_SITE_URL=http://localhost:8080
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL} \
    VITE_SITE_URL=${VITE_SITE_URL}
RUN pnpm --filter @krokos/web build

# ------------------------------------------------------------------- runtime
# Alpine's nginx package plus the ngx_brotli dynamic module (the official
# nginx image ships without Brotli).
FROM alpine:${ALPINE_VERSION} AS runtime
RUN apk add --no-cache nginx nginx-mod-http-brotli \
 && mkdir -p /run/nginx /etc/nginx/krokos.d \
 && rm -f /etc/nginx/http.d/default.conf \
 && ln -sf /dev/stdout /var/log/nginx/access.log \
 && ln -sf /dev/stderr /var/log/nginx/error.log
COPY nginx/default.conf /etc/nginx/http.d/krokos.conf
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html
# Fail the build, not the deployment, if the configuration is invalid.
# The `api` upstream only resolves inside the compose network, so the test
# runs against a throw-away copy that points it at 127.0.0.1.
RUN sed 's/server api:4000;/server 127.0.0.1:4000;/' /etc/nginx/http.d/krokos.conf > /tmp/krokos-test.conf \
 && sed 's#/etc/nginx/http.d/\*\.conf#/tmp/krokos-test.conf#' /etc/nginx/nginx.conf > /tmp/nginx-test.conf \
 && grep -q '/tmp/krokos-test.conf' /tmp/nginx-test.conf \
 && nginx -t -q -c /tmp/nginx-test.conf \
 && rm /tmp/krokos-test.conf /tmp/nginx-test.conf
EXPOSE 80
HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q --spider http://127.0.0.1/healthz || exit 1
STOPSIGNAL SIGQUIT
CMD ["nginx", "-g", "daemon off;"]
