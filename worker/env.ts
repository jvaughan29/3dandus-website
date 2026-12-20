export interface Env {
  DB: D1Database;
  MEDIA: R2Bucket;
  ASSETS: Fetcher;
  SITE_URL: string;
  STRIPE_SECRET_KEY: string;
  STRIPE_WEBHOOK_SECRET: string;
  /** Leave empty to log emails instead of sending them */
  RESEND_API_KEY?: string;
  EMAIL_FROM: string;
  OWNER_EMAIL: string;
  /** e.g. "yourteam.cloudflareaccess.com" */
  ACCESS_TEAM_DOMAIN: string;
  /** Audience tag of the Access application */
  ACCESS_AUD: string;
  /** Comma-separated emails allowed into the admin portal. Secret: `wrangler secret put ALLOWED_EMAILS` */
  ALLOWED_EMAILS?: string;
  /** Local development only: the signed-in admin for requests to localhost */
  DEV_ADMIN_EMAIL?: string;
  /** Instagram business account ID (public, in wrangler.jsonc vars) */
  IG_USER_ID: string;
  /** Never-expiring Graph API token. Secret: `wrangler secret put IG_TOKEN` */
  IG_TOKEN: string;
}
