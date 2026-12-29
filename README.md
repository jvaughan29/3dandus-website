# Shop

A small, made-to-order online store: browse products, pick a colour, pay with Stripe, get an email confirmation.

## What it is

- **Storefront**: a statically exported Next.js (React, TypeScript) site with a home page, product grid, product pages, an Instagram feed page, an about/story page, policy pages, a cart and a contact form. It's designed to look like an ordinary shop.
- **API**: a small Cloudflare Worker (Hono) under `/api/*` that creates Stripe Checkout sessions, receives Stripe webhooks, records orders, and sends emails.
- **Content lives in the database**: products, colours and site text are rows in Cloudflare D1, and product and site images are objects in a Cloudflare R2 bucket (served by the Worker at `/media/*`). The legal pages (privacy, terms, shipping & returns) are Markdown files in `content/pages/`.
- **Database (Cloudflare D1)** also stores orders. The admin portal lists them and records when each is shipped, with an optional tracking number.
- **Payments**: Stripe Checkout (hosted page), Australian addresses only, flat-rate shipping (overridable per product).
- **Email**: order confirmation to the customer and a new-order notification to the owner, sent through Resend.

There is no stock management: everything is made to order.

## Project layout

```
content/pages/      Legal pages (Markdown)
.github/workflows/  The Publish workflow
seed/               Starting content for a fresh database: data.json plus the images (media/)
public/images/      Logo
src/app/            Next.js routes
src/components/     React components
src/styles/theme.css  Colours, fonts, spacing: edit tokens here to re-theme
shared/             Schemas and pricing logic used by both the site and the API
worker/             Cloudflare Worker (API, Stripe, email)
migrations/         D1 database schema
scripts/            Build-time helpers: export content from D1, seed a database, record a publish
```

## Run it locally from scratch

Prerequisites: Node.js 20 or newer and [pnpm](https://pnpm.io/). For payments you also need a free Stripe account (test mode) and the [Stripe CLI](https://docs.stripe.com/stripe-cli).

1. Install dependencies:

   ```bash
   pnpm install
   ```

2. Create your local environment file and fill in the values:

   ```bash
   cp .dev.vars.example .dev.vars
   ```

   - `STRIPE_SECRET_KEY`: a **test mode** secret key from the Stripe dashboard (starts with `sk_test_`).
   - `STRIPE_WEBHOOK_SECRET`: printed by the `stripe listen` command in step 5.
   - `RESEND_API_KEY`: optional. If left blank, emails are printed to the terminal instead of being sent.
   - `OWNER_EMAIL` / `EMAIL_FROM`: where notifications go and the sender name.
   - `IG_TOKEN`: optional. Instagram Graph API token for the Instagram page.

3. Create the local database, with the starting content and images (takes about a minute):

   ```bash
   pnpm db:reset
   ```

4. Start the site and the API together:

   ```bash
   pnpm dev
   ```

   - Site: http://localhost:3000
   - API: http://localhost:8787 (the site proxies `/api/*` to it)

5. In a second terminal, forward Stripe webhooks to the local API and copy the `whsec_...` secret it prints into `.dev.vars` (then restart `pnpm dev`):

   ```bash
   stripe listen --forward-to localhost:8787/api/stripe-webhook
   ```

6. Try a purchase: add a product to the cart, check out, and pay with the Stripe test card `4242 4242 4242 4242` (any future expiry, any CVC). You'll land on the confirmation page, and the order appears in the local database:

   ```bash
   pnpm db:orders
   ```

Without Stripe keys you can still browse the whole site; only checkout needs them.

## Everyday commands

| Command | What it does |
| --- | --- |
| `pnpm dev` | Site (port 3000) and API (port 8787) with hot reload for the site |
| `pnpm build` | Exports content from the database, validates it and builds the static site into `out/` |
| `pnpm typecheck` | Type-checks the site and the Worker |
| `pnpm test` | Runs unit tests |
| `pnpm content` | Exports products, colours and site text from the database into the build (runs automatically on dev and build). Re-run it after changing content in the local database while `pnpm dev` is running; add `--remote` to read production |
| `pnpm db:seed` | Loads `seed/` into the local database (add `--remote` for production, once) |
| `pnpm db:reset` | Wipes the local database and images, then migrates and seeds them again |
| `pnpm db:migrate` | Applies database migrations to the local database |
| `pnpm db:orders` | Lists recent local orders |

## Content

Products, colours, site text and images live in D1 and R2. The site is a static export of a snapshot of the database: `pnpm content` reads D1 into `.generated/content.json` (and the prices bundled into the Worker), and the build uses that. It reads the **local** database unless `CONTENT_SOURCE=remote` is set (or `--remote` is passed), so don't deploy a build made without it.

- **Legal pages**: Markdown files in `content/pages/`. Each file name becomes the URL, e.g. `terms.md` becomes `/terms`.
- **Logo**: `public/images/logo.webp`.
- **Theme**: change the tokens at the top of `src/styles/theme.css`.
- **Seed data**: `seed/data.json` and `seed/media/` populate a new database.

## Deploying

Non-secret settings (`SITE_URL`, `EMAIL_FROM`, `OWNER_EMAIL`, `IG_USER_ID`, `PUBLISH_REPO`) are in `wrangler.jsonc`. Set the secrets once, using your live Stripe key and the signing secret of a webhook endpoint pointing at `https://<your-domain>/api/stripe-webhook`:

```bash
pnpm exec wrangler secret put STRIPE_SECRET_KEY
pnpm exec wrangler secret put STRIPE_WEBHOOK_SECRET
pnpm exec wrangler secret put RESEND_API_KEY
pnpm exec wrangler secret put IG_TOKEN
```

### Publishing

The live site is a static build of the production database, so edits made in the admin portal go live when the **Publish** button runs `.github/workflows/publish.yml`. The workflow applies any new migrations, builds from the production content, deploys, and then records what was published. The workflow can also be started from the repository's Actions tab, which is how code changes are deployed.

- The workflow reads the repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.
- The Publish button needs the Worker secret `PUBLISH_GITHUB_TOKEN` (a token that can run workflows in `PUBLISH_REPO`). Without it the portal reports that publishing isn't set up.
- A nightly job deletes images that nothing references: not the database, not the live site, and not anything uploaded in the last day.

The same release by hand:

```bash
pnpm exec wrangler d1 migrations apply DB --remote
CONTENT_SOURCE=remote pnpm build
pnpm exec wrangler deploy
pnpm exec tsx scripts/mark-published.ts
```

## Admin portal

`/admin` and `/api/admin/*` are protected by Cloudflare Access. The Worker verifies Access's token and checks the email against `ALLOWED_EMAILS` (`worker/admin/`). Locally there is no Access: set `DEV_ADMIN_EMAIL` in `.dev.vars` and requests to `localhost` are signed in as that address.

Pages: Products, Colours and Site settings edit the content; photos are cropped to each spot's shape in the browser and uploaded as WebP (JPEG where the browser can't encode WebP). Orders lists paid orders and records shipping. Locally, Publish reports that it isn't set up, and `pnpm content` is the way to see edits on the dev site.

## Orders

Paid orders appear under Orders in the admin portal, newest first. Open one to see the items and delivery address, then mark it shipped with an optional tracking number. Shipping is recorded but no email is sent.
