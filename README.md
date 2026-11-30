# WAYORA

**Every journey. One step ahead.**

WAYORA is a smart journey tracking and arrival notification website. When someone is travelling to you, WAYORA shows not just where they are, but how far away they are from the place that matters (a bus stand, a station, your home), how long they will take to get there, and when you should leave to meet them.

> Know when they arrive. Not just where they are.

## Features

- **Journey Sharing**: create a journey (pickup point + where you start from) and send the traveller a secure link, e.g. over WhatsApp. No app or account for them.
- **Live Journey Tracking**: the traveller's "Travel Mode" page shares their location; you see it live on a map.
- **Smart ETA**: "arrives in about 1 h 20 min". Road travel time from OpenRouteService when `ORS_API_KEY` is set, otherwise an estimate from distance and their recent average speed.
- **Smart Departure Reminder**: "Leave by 6:15 pm" = their arrival − your travel time − your buffer, with a notification when it's time.
- **Journey Checkpoints**: get notified when they reach or pass a town on the route.
- **Arrival Alerts**: a notification when they reach the pickup point, when they stop sharing, and when their location goes quiet for 10 minutes.
- **Request location**: one tap sends them a "share your location" notification, with a WhatsApp fallback.
- **Custom Destinations**: place search, saved places, map picker.
- **Account & privacy**: change name and password, delete account, automatic deletion of old location history, a [privacy notice](apps/web/src/app/privacy/page.tsx).

Notifications work in Chrome on Android and desktop. iPhone is not supported yet.

WAYORA is a website only. Browsers stop sharing location when the traveller's phone is locked or the tab is in the background, so WAYORA is designed to handle gaps honestly (last seen time, estimated position, "tap to resume" requests).

## Current status

- **Phase 0 (done):** project foundation, branding, isolated dev database.
- **Phase 1 (done):** accounts (sign up, sign in, sign out, delete account), saved places, and journeys (create, view, edit, end, delete) with a map picker.
- **Phase 2 (done):** simplified journey form (pickup point + where you are now) with place search, traveller invite links (WhatsApp / copy / share), the traveller's Travel Mode page, live updates, distance to pickup, arrival detection, and "Request location" via browser notifications with a WhatsApp fallback.
- **Phase 3 (done):** travel time (ETA), smart departure reminder, journey checkpoints.
- **Phase 4 (done):** arrival / stopped / no-update alerts, account page, change password, privacy notice and data retention, production settings, CI.
- **Next:** testing on real phones, then hosting (see the production checklist below).

## Testing with a real phone

Browsers only allow location sharing on `https://` pages (or `localhost` on the same computer). To test with your relatives' phones before WAYORA is hosted, expose the website through an HTTPS tunnel, for example a free Cloudflare quick tunnel:

```sh
cloudflared tunnel --url http://localhost:3000
```

Open WAYORA on the `https://….trycloudflare.com` address it prints and create the journey from there, so invite links use that address. Serve a production build for this (`pnpm --filter @wayora/web build` then `pnpm --filter @wayora/web exec next start --port 3001`, and point the tunnel at port 3001) so development tools are never exposed. The tunnel address changes each time it restarts.

## Maps

Maps use [Leaflet](https://leafletjs.com) with free OpenStreetMap tiles; no API key is needed. OpenStreetMap's public tile servers are meant for light use only, so before a public launch, WAYORA should switch to a tile provider with a free tier.

## Background work

The API runs a 1-minute monitor (`JourneyMonitorService`) for "time to leave" reminders and "no update" alerts, and a privacy cleanup every 6 hours that removes location history of finished journeys older than `LOCATION_RETENTION_DAYS` (default 30) and old signed-out sessions. The API therefore has to run continuously (one instance).

## Production checklist

Before hosting WAYORA publicly:

1. **HTTPS everywhere.** Browsers only share location on `https://` pages.
2. **API settings** (`apps/api/.env` on the server): `NODE_ENV=production` (secure cookies, no Swagger), `WEB_ORIGIN` = the website's address, `DATABASE_SSL=true` for a hosted MySQL, `TRUST_PROXY` = number of proxies in front of the API, a real contact in `VAPID_SUBJECT`, new random secrets (run `pnpm setup:env` on the server), optional `ORS_API_KEY`.
3. **Website settings:** `API_ORIGIN` = the API's internal address; `NEXT_PUBLIC_MAP_TILE_URL` / `NEXT_PUBLIC_MAP_ATTRIBUTION` for a tile provider's free tier.
4. **Always-on API.** Live updates and reminders need a process that doesn't sleep.
5. **Database backups** and `pnpm db:deploy` for migrations (never `migrate reset`).

## Hosting for free (private use)

Anyone with the website link can sign up and use WAYORA; the site is hidden from search engines, so only people you share the link with will find it (optionally limit sign-up with `SIGNUP_ALLOWED_EMAILS`). The recommended free setup is Vercel (website) + Render (API) + TiDB Cloud Starter (MySQL-compatible database) + UptimeRobot (keeps the API awake), using `render.yaml` and `apps/web/vercel.json`. Step-by-step guide: [deploy/HOSTING.md](deploy/HOSTING.md).

## Deploying (one free server)

WAYORA runs as one Docker Compose stack on a single small Ubuntu server: Caddy (automatic HTTPS) → website → API → MySQL. Only ports 80/443 are public. Files are in [deploy/](deploy/).

1. Create an Ubuntu 22.04/24.04 server (e.g. an Oracle Cloud Always Free VM) and allow inbound TCP 80 and 443 in its cloud firewall.
2. Point a domain (e.g. a free DuckDNS subdomain) at the server's public IP.
3. Run the one-time setup on the server: `bash deploy/server-setup.sh` (Docker, 2 GB swap, firewall).
4. On your computer, create production secrets (never committed): `node deploy/make-env.mjs --domain your.domain`
5. Deploy (builds images locally, uploads them over SSH, starts the stack, waits for HTTPS):
   `bash deploy/deploy.sh ubuntu@SERVER_IP linux/amd64 ~/.ssh/wayora_server` (use `linux/arm64` for ARM servers)

Re-run step 5 to update. The database lives in the `wayora-mysql-data` volume on the server; never run `docker compose down -v` there.

A production smoke test can run locally with `deploy/docker-compose.smoke.yml` (in-memory database, local HTTPS on port 8443).

## Continuous integration

`.github/workflows/ci.yml` runs lint, typecheck, unit and HTTP tests and both production builds on every push to `main` and on pull requests. It needs no database or secrets.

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
