# syntax=docker/dockerfile:1.7
# Ein Multi-Stage-Build für alle Dienste. Ziel per --target: api | bot | worker | dashboard | migrate
ARG NODE_VERSION=24-alpine

FROM node:${NODE_VERSION} AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH CI=true NEXT_TELEMETRY_DISABLED=1
RUN corepack enable && apk add --no-cache libc6-compat openssl
WORKDIR /app

# Nur die Manifeste – Grundlage für die volle und die reine Produktionsinstallation
FROM base AS manifests
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/api/package.json apps/api/
COPY apps/bot/package.json apps/bot/
COPY apps/worker/package.json apps/worker/
COPY apps/dashboard/package.json apps/dashboard/
COPY packages/config/package.json packages/config/
COPY packages/database/package.json packages/database/
COPY packages/discord/package.json packages/discord/
COPY packages/shared/package.json packages/shared/
COPY packages/ui/package.json packages/ui/
COPY packages/database/prisma packages/database/prisma
COPY packages/database/prisma.config.ts packages/database/

FROM manifests AS deps
# Lifecycle-Skripte werden übersprungen (pnpm 11 bricht bei Prismas Preinstall-Skript teils ab);
# die benötigten Schritte – Schema-Engine laden, Client erzeugen – laufen danach explizit.
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile --ignore-scripts \
 && cd packages/database \
 && node "$(node -p "require('path').join(require('path').dirname(require.resolve('prisma/package.json')), '..', '@prisma', 'engines', 'scripts', 'postinstall.js')")"

FROM deps AS build
COPY . .
RUN pnpm --filter @nexora/database exec prisma generate \
 && pnpm --filter @nexora/api --filter @nexora/bot --filter @nexora/worker run build \
 && pnpm --filter @nexora/dashboard run build

# Laufzeit-Abhängigkeiten für Node-Dienste (ohne Dev-Abhängigkeiten).
# Eigene Installation statt `pnpm prune --prod`: prune entfernt in diesem Workspace
# die node_modules der Apps vollständig (u. a. zod, fastify) – die Dienste starten dann nicht.
FROM manifests AS prod-deps
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --prod --frozen-lockfile --ignore-scripts

# Die Bundles (tsup) enthalten den Code der Workspace-Pakete inkl. des erzeugten
# Prisma-Clients; zur Laufzeit werden nur die externen Abhängigkeiten benötigt.
FROM base AS node-runtime
ENV NODE_ENV=production
RUN addgroup -S nexora && adduser -S nexora -G nexora
COPY --from=prod-deps --chown=nexora:nexora /app /app
COPY --from=build --chown=nexora:nexora /app/apps/api/dist /app/apps/api/dist
COPY --from=build --chown=nexora:nexora /app/apps/bot/dist /app/apps/bot/dist
COPY --from=build --chown=nexora:nexora /app/apps/worker/dist /app/apps/worker/dist
USER nexora

FROM node-runtime AS api
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://127.0.0.1:4000/ready || exit 1
CMD ["node", "apps/api/dist/main.js"]

FROM node-runtime AS bot
EXPOSE 4100
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://127.0.0.1:4100/health || exit 1
CMD ["node", "apps/bot/dist/index.js"]

FROM node-runtime AS worker
EXPOSE 4200
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://127.0.0.1:4200/health || exit 1
CMD ["node", "apps/worker/dist/main.js"]

# Führt ausstehende Prisma-Migrationen aus und beendet sich (automatische Migrationen beim Start).
FROM build AS migrate
WORKDIR /app/packages/database
CMD ["pnpm", "exec", "prisma", "migrate", "deploy"]

FROM base AS dashboard
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
RUN addgroup -S nexora && adduser -S nexora -G nexora
COPY --from=build --chown=nexora:nexora /app/apps/dashboard/.next/standalone ./
COPY --from=build --chown=nexora:nexora /app/apps/dashboard/.next/static ./apps/dashboard/.next/static
COPY --from=build --chown=nexora:nexora /app/apps/dashboard/public ./apps/dashboard/public
USER nexora
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://127.0.0.1:3000/ >/dev/null || exit 1
CMD ["node", "apps/dashboard/server.js"]
