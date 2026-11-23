import Stripe from "stripe";
import type { Env } from "./env";

export const getStripe = (env: Env) =>
  new Stripe(env.STRIPE_SECRET_KEY, { httpClient: Stripe.createFetchHttpClient() });

export { Stripe };
