# WAYORA API

NestJS 12 backend for WAYORA: journeys, live tracking, ETA and arrival alerts.

- Prisma 7 with MySQL 8 (`prisma/schema.prisma`, migrations in `prisma/migrations`)
- Environment variables are validated at startup (`src/config/env.validation.ts`); see `.env.example`
- Health check: `GET /api/v1/health` (returns 503 if the database is unreachable)
- API docs (non-production): `/api/docs`

| Command | What it does |
|---|---|
| `pnpm dev` | Start in watch mode on `PORT` (default 4000) |
| `pnpm test` / `pnpm test:e2e` | Unit and HTTP tests (Vitest) |
| `pnpm lint` / `pnpm typecheck` | Quality checks |
| `pnpm db:migrate` | Apply migrations to the local database |

See the root `README.md` for full setup.
