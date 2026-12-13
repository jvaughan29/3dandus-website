# Shop

A small, made-to-order online store: browse products, pick a colour, pay with Stripe, get an email confirmation.

## What it is

- **Storefront**: a statically exported Next.js (React, TypeScript) site with a home page, product grid, product pages, an Instagram feed page, an about/story page, policy pages, a cart and a contact form. It's designed to look like an ordinary shop.
- **API**: a small Cloudflare Worker (Hono) under `/api/*` that creates Stripe Checkout sessions, receives Stripe webhooks, records orders, and sends emails.
- **Content lives in git**: products, pages, colours and site text are Markdown/JSON files in `content/`. Product images live in `public/images/`.
- **Database (Cloudflare D1)** stores orders only. Each order has a `shipped` column and a `tracking_number`, which you update by hand for now.
- **Payments**: Stripe Checkout (hosted page), Australian addresses only, flat-rate shipping (overridable per product).
- **Email**: order confirmation to the customer and a new-order notification to the owner, sent through Resend.

There is no stock management: everything is made to order.

## Project layout

```
content/            Site text, products, colours, pages (edit these)
public/images/      Product and hero images
src/app/            Next.js routes
src/components/     React components
src/styles/theme.css  Colours, fonts, spacing: edit tokens here to re-theme
shared/             Schemas and pricing logic used by both the site and the API
worker/             Cloudflare Worker (API, Stripe, email)
migrations/         D1 database schema
scripts/            Build-time helpers
```

## Run it locally from scratch

Prerequisites: Node.js 20 or newer and npm. For payments you also need a free Stripe account (test mode) and the [Stripe CLI](https://docs.stripe.com/stripe-cli).

1. Install dependencies:

   ```bash
   npm install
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

3. Create the local database tables:

   ```bash
   npm run db:migrate
   ```

4. Start the site and the API together:

   ```bash
   npm run dev
   ```

   - Site: http://localhost:3000
   - API: http://localhost:8787 (the site proxies `/api/*` to it)

5. In a second terminal, forward Stripe webhooks to the local API and copy the `whsec_...` secret it prints into `.dev.vars` (then restart `npm run dev`):

   ```bash
   stripe listen --forward-to localhost:8787/api/stripe-webhook
   ```

6. Try a purchase: add a product to the cart, check out, and pay with the Stripe test card `4242 4242 4242 4242` (any future expiry, any CVC). You'll land on the confirmation page, and the order appears in the local database:

   ```bash
   npm run db:orders
   ```

Without Stripe keys you can still browse the whole site; only checkout needs them.

## Everyday commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Site (port 3000) and API (port 8787) with hot reload for the site |
| `npm run build` | Validates content and builds the static site into `out/` |
| `npm run typecheck` | Type-checks the site and the Worker |
| `npm test` | Runs unit tests |
| `npm run catalog` | Regenerates the product data the API uses (runs automatically on dev and build). Re-run it, and restart the API, after changing prices or products while `npm run dev` is running |
| `npm run db:migrate` | Applies database migrations to the local database |
| `npm run db:orders` | Lists recent local orders |

## Editing content

- **Site-wide text, nav, shipping rate, lead time, pause switch**: `content/site.json`. Set `acceptingOrders` to `false` to disable checkout while keeping the site browsable.
- **Products**: one Markdown file per product in `content/products/`. The frontmatter holds name, price (AUD dollars), images, colours and an optional `shipping` override; the body is the description. Colour ids come from `content/colours.json`.
- **Instagram feed** (`/instagram`): set `instagram.handle` in `content/site.json` to embed your public profile, or set `instagram.embedUrl` to a third-party widget iframe URL (Behold, SnapWidget, etc.) for a fuller grid.
- **Pages** (about, policies): Markdown files in `content/pages/`. Each file name becomes the URL, e.g. `about.md` becomes `/about`. To link a new page in the nav or footer, add it to `content/site.json`.
- **Images**: put files in `public/images/products/` and reference the filename. Resize before committing (about 1600px on the long edge, WebP, under ~300 KB each) so the repository stays small. The base path for images is defined in one place, `src/lib/images.ts`.
- **Theme**: change the tokens at the top of `src/styles/theme.css`.

Content is validated when you run `npm run dev` or `npm run build`, so typos in frontmatter (unknown colour, missing image, bad price) fail loudly with the file name.

## Deploying

Non-secret settings (`SITE_URL`, `EMAIL_FROM`, `OWNER_EMAIL`, `IG_USER_ID`) are in `wrangler.jsonc`. Set the secrets once, using your live Stripe key and the signing secret of a webhook endpoint pointing at `https://<your-domain>/api/stripe-webhook`:

```bash
npx wrangler secret put STRIPE_SECRET_KEY
npx wrangler secret put STRIPE_WEBHOOK_SECRET
npx wrangler secret put RESEND_API_KEY
npx wrangler secret put IG_TOKEN
```

Then, for each release, apply any new migrations to the production database and deploy:

```bash
npx wrangler d1 migrations apply DB --remote
npm run build
npx wrangler deploy
```

## Marking an order as shipped

For now this is a manual database edit. Locally (use `--remote` instead of `--local` for production):

```bash
npx wrangler d1 execute DB --local --command "UPDATE orders SET shipped = 1, shipped_at = datetime('now'), tracking_number = 'ABC123' WHERE id = 'ORDER_ID'"
```
