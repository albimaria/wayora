# Hosting WAYORA for free (private use)

WAYORA is meant for you and the people you share the link with. Anyone who opens the website link can sign up and create journeys, exactly like on your computer; travellers use invite links without accounts. The site is hidden from search engines, so only people you give the link to will find it.

| Part | Service | Cost |
|---|---|---|
| Website (Next.js) | Vercel | Free, always on |
| API (NestJS) | Render (free web service) | Free |
| Database (MySQL-compatible) | TiDB Cloud Starter | Free (about 5 GB) |
| Keep the API awake | UptimeRobot (5-minute check) | Free |

Render's free plan sleeps after 15 minutes without traffic; UptimeRobot's check every 5 minutes keeps it awake so live tracking and "time to leave" reminders work. Render gives 750 free hours per month per account, shared by all your Render services.

Never paste passwords, keys or connection strings into chat or commit them. Enter them only in the service dashboards.

## 1. Put the code on GitHub

Recommended for a private app: make the repository private first (GitHub → `albimaria/wayora` → Settings → Change visibility → Private). Vercel and Render can deploy private repositories on their free plans.

Push the code (`git push -u origin main`).

## 2. Database: TiDB Cloud Starter

(Aiven retired its free MySQL plan in November 2026. TiDB Cloud Starter is free and MySQL 8.0 compatible; WAYORA's migrations and full journey flow were tested against TiDB.)

1. Sign up at tidbcloud.com (Google or GitHub sign-in) and create a **Starter** (free) instance. Pick an AWS region near Render's Singapore, e.g. **Singapore (ap-southeast-1)**.
2. Open the instance → **SQL Editor** and run: `CREATE DATABASE wayora;`
3. Click **Connect**, choose "General", and **generate a password**. Note the **host**, **port** (4000) and **user** (looks like `xxxx.root`).
4. Build the connection string for Render's `DATABASE_URL`:
   `mysql://USER:PASSWORD@HOST:4000/wayora`
   (If the password has characters like `@ : / ? #`, generate a new one; TiDB's generated passwords are normally letters and digits.)
5. TiDB uses a publicly trusted certificate: keep `DATABASE_SSL=true` and leave `DATABASE_CA_CERT` empty.

## 3. Notification keys

On your computer, in the WAYORA folder:

```sh
node deploy/make-env.mjs --domain wayora.vercel.app --out deploy/.env.hosted
```

Open `deploy/.env.hosted` and keep it open: you'll copy `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` into Render. The file is git-ignored. (The other values in it are not needed for this setup; Render generates its own secrets.)

## 4. API: Render

1. Render dashboard → **New → Blueprint** → choose the `wayora` repository. Render reads `render.yaml`.
2. Fill in the values it asks for:
   - `DATABASE_URL`: the TiDB connection string from step 2
   - `DATABASE_CA_CERT`: leave empty for TiDB
   - `WEB_ORIGIN`: your website address, e.g. `https://wayora.vercel.app` (you can correct it after step 5)
   - `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`: from `deploy/.env.hosted`
   - `ORS_API_KEY`: optional (road travel times); leave empty if you don't have one
3. Apply. The first deploy installs, builds, applies the database migrations and starts the API.
4. Note the API address (e.g. `https://wayora-api.onrender.com`) and open `/api/v1/health` on it: it should show `"database":"up"`.

## 5. Website: Vercel

1. Vercel → **Add New → Project** → import the `wayora` repository.
2. **Root Directory**: `apps/web` (Framework: Next.js is detected).
3. **Environment Variables**: `API_ORIGIN` = the Render API address from step 4 (no trailing slash).
4. Deploy, then note the website address. If it differs from what you put in `WEB_ORIGIN`, update `WEB_ORIGIN` in Render (it redeploys automatically).

`API_ORIGIN` is used when the website is built, so after changing it, redeploy the website in Vercel.

## 6. Keep the API awake: UptimeRobot

UptimeRobot → **Add New Monitor** → type HTTP(s) → URL `https://<your-render-api>/api/v1/health` → interval **5 minutes**.

## 7. Optional: wayora.duckdns.org

In DuckDNS set the IP of `wayora` to Vercel's address `76.76.21.21`, then in Vercel → Project → Settings → Domains add `wayora.duckdns.org`. Add `https://wayora.duckdns.org` to `WEB_ORIGIN` in Render (comma-separated).

## 8. Start using it

Open the website, sign up and create a journey. Share the website link with family or friends and they can sign up and use it the same way.

Optional: to limit sign-up to specific people, add `SIGNUP_ALLOWED_EMAILS` (comma-separated emails) in Render's environment settings.

## Updating

Push to `main`: Render and Vercel redeploy automatically. Database migrations run on the API's next start and only ever add changes.

## Alternative: one server

If you get a VPS (e.g. Oracle Cloud Always Free), the Docker setup in this folder runs everything on one machine with automatic HTTPS. See the README section "Deploying (one free server)".
