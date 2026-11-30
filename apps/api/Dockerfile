# WAYORA API (NestJS). Build from the repository root:
#   docker build -f apps/api/Dockerfile -t wayora-api .
#   docker build -f apps/api/Dockerfile --target migrate -t wayora-api-migrate .
FROM node:22-bookworm-slim AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate
WORKDIR /repo

# ---- dependencies and build ----
FROM base AS build
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY apps/api/prisma apps/api/prisma
COPY apps/api/prisma.config.ts apps/api/tsconfig.json apps/api/
# postinstall runs `prisma generate` (no database needed)
RUN pnpm install --frozen-lockfile --filter @wayora/api...
COPY apps/api apps/api
RUN pnpm --filter @wayora/api build
# Production-only dependencies in a self-contained folder
RUN pnpm --filter @wayora/api deploy --prod --ignore-scripts /out

# ---- one-off: apply database migrations (prisma migrate deploy, never resets) ----
FROM build AS migrate
WORKDIR /repo/apps/api
CMD ["pnpm", "exec", "prisma", "migrate", "deploy"]

# ---- runtime ----
FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /out/package.json ./package.json
COPY --from=build --chown=node:node /out/node_modules ./node_modules
COPY --from=build --chown=node:node /repo/apps/api/dist ./dist
USER node
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||4000)+'/api/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/main.js"]
