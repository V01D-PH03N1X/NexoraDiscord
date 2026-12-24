# syntax=docker/dockerfile:1.7
# Ein Multi-Stage-Build für alle Dienste. Ziel per --target: api | bot | worker | dashboard | migrate
ARG NODE_VERSION=24-alpine

FROM node:${NODE_VERSION} AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH CI=true NEXT_TELEMETRY_DISABLED=1
RUN corepack enable && apk add --no-cache libc6-compat openssl
WORKDIR /app

# Nur die Manifeste – Grundlage aller Installationen. Solange sich keine Abhängigkeit ändert,
# kommen alle Installationen unten aus dem Cache.
FROM base AS manifests
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
# Lädt die in package.json festgelegte pnpm-Version einmal, statt in jeder Stufe erneut
RUN corepack install
COPY apps/api/package.json apps/api/
COPY apps/bot/package.json apps/bot/
COPY apps/worker/package.json apps/worker/
COPY apps/dashboard/package.json apps/dashboard/
COPY packages/config/package.json packages/config/
COPY packages/database/package.json packages/database/
COPY packages/discord/package.json packages/discord/
COPY packages/shared/package.json packages/shared/
COPY packages/ui/package.json packages/ui/

# Alles zum Bauen (inkl. Dev-Abhängigkeiten). Wird nur beim Bauen gebraucht, landet in keinem Image.
FROM manifests AS deps
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile --ignore-scripts

# Prisma-CLI, Schema und erzeugter Client. Läuft nur neu, wenn sich Schema oder Migrationen ändern.
# Lifecycle-Skripte werden übersprungen (pnpm 11 bricht bei Prismas Preinstall-Skript teils ab);
# die benötigten Schritte – Schema-Engine laden, Client erzeugen – laufen danach explizit.
FROM manifests AS database
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile --ignore-scripts --filter @nexora/database \
 && cd packages/database \
 && node "$(node -p "require('path').join(require('path').dirname(require.resolve('prisma/package.json')), '..', '@prisma', 'engines', 'scripts', 'postinstall.js')")"
COPY packages/database/prisma.config.ts packages/database/
COPY packages/database/prisma packages/database/prisma
# Direkt aufgerufen: pnpm würde sonst die gefilterte Installation vervollständigen wollen
RUN cd packages/database && node_modules/.bin/prisma generate

# Node-Dienste und Dashboard werden getrennt und gleichzeitig gebaut:
# Eine Änderung am Dashboard baut die Dienste nicht neu und umgekehrt.
FROM deps AS build-services
COPY tsconfig.base.json ./
COPY packages packages
COPY --from=database /app/packages/database/src/generated packages/database/src/generated
COPY apps/api apps/api
COPY apps/bot apps/bot
COPY apps/worker apps/worker
RUN pnpm --filter @nexora/api --filter @nexora/bot --filter @nexora/worker run build

FROM deps AS build-dashboard
COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY packages/ui packages/ui
COPY apps/dashboard apps/dashboard
# Der Next-Cache bleibt auf dem Server liegen, dadurch wird nur Geändertes neu übersetzt
RUN --mount=type=cache,id=nexora-next,target=/app/apps/dashboard/.next/cache,sharing=locked \
  pnpm --filter @nexora/dashboard run build

# Laufzeit-Abhängigkeiten nur der Node-Dienste (ohne Dev-Abhängigkeiten und ohne Dashboard-Pakete).
# Eigene Installation statt `pnpm prune --prod`: prune entfernt in diesem Workspace
# die node_modules der Apps vollständig (u. a. zod, fastify) – die Dienste starten dann nicht.
# Die Bundles (tsup) enthalten den Code der Workspace-Pakete inkl. des erzeugten
# Prisma-Clients; zur Laufzeit werden nur die externen Abhängigkeiten benötigt.
FROM manifests AS node-runtime
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --prod --frozen-lockfile --ignore-scripts \
  --filter @nexora/api --filter @nexora/bot --filter @nexora/worker
ENV NODE_ENV=production
RUN addgroup -S nexora && adduser -S nexora -G nexora
USER nexora

FROM node-runtime AS api
COPY --from=build-services /app/apps/api/dist apps/api/dist
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://127.0.0.1:4000/ready || exit 1
CMD ["node", "apps/api/dist/main.js"]

FROM node-runtime AS bot
COPY --from=build-services /app/apps/bot/dist apps/bot/dist
EXPOSE 4100
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://127.0.0.1:4100/health || exit 1
CMD ["node", "apps/bot/dist/index.js"]

FROM node-runtime AS worker
COPY --from=build-services /app/apps/worker/dist apps/worker/dist
EXPOSE 4200
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://127.0.0.1:4200/health || exit 1
CMD ["node", "apps/worker/dist/main.js"]

# Führt ausstehende Prisma-Migrationen aus und beendet sich (automatische Migrationen beim Start).
FROM database AS migrate
WORKDIR /app/packages/database
CMD ["node_modules/.bin/prisma", "migrate", "deploy"]

FROM base AS dashboard
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
RUN addgroup -S nexora && adduser -S nexora -G nexora
COPY --from=build-dashboard --chown=nexora:nexora /app/apps/dashboard/.next/standalone ./
COPY --from=build-dashboard --chown=nexora:nexora /app/apps/dashboard/.next/static ./apps/dashboard/.next/static
COPY --from=build-dashboard --chown=nexora:nexora /app/apps/dashboard/public ./apps/dashboard/public
USER nexora
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://127.0.0.1:3000/ >/dev/null || exit 1
CMD ["node", "apps/dashboard/server.js"]
