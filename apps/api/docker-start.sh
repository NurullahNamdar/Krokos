#!/bin/sh
# Container entry point for the API image.
#
# Hosts without a separate migration step (Render and Railway free plans) set
# RUN_MIGRATIONS_ON_START=true: pending Prisma migrations are applied before the
# server starts. `prisma migrate deploy` takes a PostgreSQL advisory lock, so
# several instances starting together cannot apply a migration twice.
# docker-compose.yml runs migrations in its own `migrate` service instead.
set -eu

if [ "${RUN_MIGRATIONS_ON_START:-false}" = "true" ]; then
  echo "Applying database migrations…"
  node_modules/.bin/prisma migrate deploy
fi

exec node --enable-source-maps dist/server.js
