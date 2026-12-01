# FORMA Studio

An editorial clothing portfolio, not a shop. The public site presents five seasonal collections, fifteen individual designs, a full-screen lookbook, campaign photography, the studio story, and an inquiry form. Demo photography was generated for the fictional collection.

## Run locally

Use Node.js 20.19+ or 22+. From the project root:

```sh
npm ci
npm run dev
```

The site is at `http://localhost:5173`. The Node server hosts both the Vite frontend and `/api`. PostgreSQL runs locally through PGlite and persists under `.portfolio-data/postgres`; uploads persist under `.portfolio-data/media`. No cloud account is required for the local site. Demo records are inserted only when the database is first initialized.

To use `/admin`, provision an administrator. There are no default credentials or public registration. Stop the local server first so the provisioning command can open the database. In Bash:

```sh
read -rsp 'Administrator password (12+ characters): ' ADMIN_PASSWORD; printf '\n'
ADMIN_PASSWORD="$ADMIN_PASSWORD" npm run admin:create -- owner@example.com
unset ADMIN_PASSWORD
npm run dev
```

Run the same command to reset a local administrator's password and revoke their existing sessions. Alternatively, set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in the server environment for first startup only, then remove them. Back up `.portfolio-data` when running without hosted PostgreSQL or Storage.

## Supabase deployment

1. Create a Supabase project. Set `DATABASE_URL` to its direct or session-pooler PostgreSQL connection string with TLS verification (`sslmode=verify-full`). Supply the project's CA if required by your host. The app creates `server/schema.sql` on first start; use a database role with ownership of the private `studio` schema, and do not expose that schema in PostgREST. Set `PORTFOLIO_SEED_DEMO=false` before the first initialization to start with empty content lists. Replace the placeholder brand information in the dashboard.
2. Run [`supabase/storage.sql`](supabase/storage.sql) in the Supabase SQL editor to create the public `portfolio-media` bucket. Do not grant public write access. Set `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and optionally `SUPABASE_STORAGE_BUCKET`. The Node API checks administrator access, normalizes images to WebP, and uploads them with its server-only credentials.
3. Set `ADMIN_AUTH=supabase` and `SUPABASE_ANON_KEY`. Create a confirmed administrator in Supabase Auth. Assign the trusted `app_metadata.role` value `admin` using the Auth Admin API or a privileged project operation. Do not use editable `user_metadata` for roles. Disable self-registration in the project if it is not used for anything else. The API rechecks the administrator's role for protected requests. Local passwords are not accepted in this mode.
4. Deploy the Node app and its build together. Copy appropriate values from [`.env.example`](.env.example) to the server environment. Set `SITE_ORIGIN` to the site's HTTPS origin, and set `TRUST_PROXY_HOPS` only to the known number of trusted proxies between the app and visitors. Never put any database password or service-role key in client-side environment variables.

```sh
npm run build
npm start
```

Production defaults to port `4173`. The server generates a sitemap, canonical URLs, and route-specific Open Graph metadata, including for direct visits to collection and design pages. `npm run preview` also uses the full Node server. If only `dist/` is hosted statically, the demo portfolio can be browsed, but sign-in, uploads, and contact submissions require the API.

## Studio publishing

- Use **Homepage Banners**, **Collections**, **Designs**, and **Gallery** to create, edit, reorder, or delete entries. Changes publish immediately. Move or remove designs before deleting their collection.
- Use **Media Library** to upload several images at once, rename them, and reuse them in editors. Images attached to live content cannot be deleted until detached.
- Set the studio's real Facebook Page, Instagram profile, WhatsApp number, and public email under **Social Links** and **Contact Information**. The seeded social URLs are platform placeholders. A public Facebook campaign URL adds a campaign link to the Gallery; there is no dependency on an embedded live feed.
- Visitor messages are stored privately in **Inquiries**. Administrators can read, mark, delete, and reply in their own email client. The app does not automatically send email.
- Overview analytics count approximate page views with no third-party tracker. The local browser deduplicates a path within a tab session; the server stores only daily totals.

## Verification

```sh
npm run typecheck
npm run build
npx playwright install --with-deps chromium
npm test
```

Browser tests start an isolated local database and a temporary test administrator. They do not use your studio's database, content, or credentials.