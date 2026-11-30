# WAYORA

**Every journey. One step ahead.**

WAYORA is a smart journey tracking and arrival notification website. When someone is travelling to you, WAYORA shows not just where they are, but how far away they are from the place that matters (a bus stand, a station, your home), how long they will take to get there, and when you should leave to meet them.

> Know when they arrive. Not just where they are.

## Planned features

- **Live Journey Tracking**: the traveller shares their location from the browser; no app install.
- **Smart ETA**: distance and arrival time to your chosen destination.
- **Custom Destinations**: measure against a bus stand or station, not only your location.
- **Journey Checkpoints**: get alerted when the traveller passes a town on the route.
- **Arrival Alerts** and **Smart Departure Reminder**: know when they've arrived and when to leave.
- **Journey Sharing**: invite the traveller with a secure link, e.g. over WhatsApp.

WAYORA is a website only. Browsers stop sharing location when the traveller's phone is locked or the tab is in the background, so WAYORA is designed to handle gaps honestly (last seen time, estimated position, "tap to resume" requests).

## Current status

- **Phase 0 (done):** project foundation, branding, isolated dev database.
- **Phase 1 (done):** accounts (sign up, sign in, sign out, delete account), saved places, and journeys (create, view, edit, end, delete) with a map picker.
- **Phase 2 (done):** simplified journey form (pickup point + where you are now) with place search, traveller invite links (WhatsApp / copy / share), the traveller's Travel Mode page, live updates, distance to pickup, arrival detection, and "Request location" via browser notifications with a WhatsApp fallback.
- **Next:** travel time (ETA) and the "time to leave" reminder.

## Testing with a real phone

Browsers only allow location sharing on `https://` pages (or `localhost` on the same computer). To test with your relatives' phones before WAYORA is hosted, expose the website through an HTTPS tunnel, for example a free Cloudflare quick tunnel:

```sh
cloudflared tunnel --url http://localhost:3000
```

Open WAYORA on the `https://….trycloudflare.com` address it prints and create the journey from there, so invite links use that address. Add the address to `WEB_ORIGIN` in `apps/api/.env` (comma-separated), then restart the API.

## Maps

Maps use [Leaflet](https://leafletjs.com) with free OpenStreetMap tiles; no API key is needed. OpenStreetMap's public tile servers are meant for light use only, so before a public launch, WAYORA should switch to a tile provider with a free tier.

## Project structure

```
wayora/
├─ apps/
│  ├─ web/   Next.js 16 (App Router, TypeScript, Tailwind CSS 4)
│  └─ api/   NestJS 12 (TypeScript, ESM) + Prisma 7 + MySQL 8
└─ package.json, pnpm-workspace.yaml
```

## Requirements

- Node.js 22+
- pnpm 9 (`corepack enable` or `npm i -g pnpm`)
- Docker Desktop

## Getting started

1. **Install dependencies**

   ```sh
   pnpm install
   ```

2. **Create local environment files** with fresh random credentials. Nothing is overwritten and no secrets are printed:

   ```sh
   pnpm setup:env
   ```

3. **Start WAYORA's database.** This is a dedicated MySQL 8.4 container (`wayora-mysql`) with its own volume (`wayora-mysql-data`), on `127.0.0.1:3309`:

   ```sh
   pnpm db:up
   ```

   On first start it creates the `wayora` and `wayora_shadow` databases and a least-privilege `wayora` user ([docker/mysql/init/01-wayora.sh](docker/mysql/init/01-wayora.sh)).

4. **Apply the database migrations**

   ```sh
   pnpm db:deploy
   ```

   Every database script first runs a safety guard ([apps/api/scripts/verify-wayora-db.mjs](apps/api/scripts/verify-wayora-db.mjs)). It refuses to continue unless the connection really reaches the `wayora-mysql` container on `127.0.0.1:3309`.

5. **Run both apps**

   ```sh
   pnpm dev
   ```

   - Website: http://localhost:3000. The footer shows the live API and database status.
   - API: http://localhost:4000/api/v1/health
   - API docs (Swagger): http://localhost:4000/api/docs

## Scripts (from the repository root)

| Command | What it does |
|---|---|
| `pnpm dev` | Runs the web app and the API together |
| `pnpm build` | Production build of both apps |
| `pnpm lint` / `pnpm typecheck` / `pnpm test` | Quality checks across the workspace |
| `pnpm db:up` / `pnpm db:stop` | Start or stop the WAYORA MySQL container (data is kept) |
| `pnpm db:deploy` | Guard + apply pending migrations (never resets) |
| `pnpm db:migrate` | Guard + create a new migration in development |
| `pnpm db:status` / `pnpm db:verify` | Guard + show migration status / connection details |
| `pnpm db:studio` | Opens Prisma Studio to browse data |

## Brand

| Token | Value |
|---|---|
| Deep Teal (primary) | `#102D35` |
| Teal (secondary) | `#14B8A6` |
| Mint (accent) | `#5EEAD4` |
| Font | Inter |

The logo mark is a route drawn as a "W" that ends at a mint destination point (`apps/web/src/components/brand/logo.tsx`, favicon at `apps/web/src/app/icon.svg`).

## Security

Never commit `.env` files. Only `.env.example` files with placeholder values belong in the repository.

**Database safety:** WAYORA's database is fully isolated from other local projects. Never run `docker compose down -v`, `docker volume prune` or `docker system prune`: they can delete database volumes.
