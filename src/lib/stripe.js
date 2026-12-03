import Stripe from "stripe";

let stripe = null;

/** Server-side Stripe client (null when STRIPE_SECRET_KEY is not configured). */
export function getStripe() {
  if (!process.env.STRIPE_SECRET_KEY) return null;
  if (!stripe) stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  return stripe;
}

export const toCents = (usd) => Math.round(Number(usd) * 100);
export const fromCents = (cents) => Math.round(cents) / 100;

/** Stripe's minimum charge for USD. */
export const MIN_PAYMENT_USD = 1;
