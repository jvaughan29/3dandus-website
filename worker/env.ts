export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  SITE_URL: string;
  STRIPE_SECRET_KEY: string;
  STRIPE_WEBHOOK_SECRET: string;
  /** Leave empty to log emails instead of sending them */
  RESEND_API_KEY?: string;
  EMAIL_FROM: string;
  OWNER_EMAIL: string;
}
