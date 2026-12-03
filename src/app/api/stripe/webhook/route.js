import { NextResponse } from "next/server";
import { getStripe } from "@/lib/stripe";
import { markSessionPaid, markSessionExpired } from "@/lib/payments";

export const dynamic = "force-dynamic";

/**
 * Stripe webhook. Configure in Stripe → Developers → Webhooks:
 *   URL:    https://brandmarketinghub.com/api/stripe/webhook
 *   Events: checkout.session.completed,
 *           checkout.session.async_payment_succeeded,
 *           checkout.session.async_payment_failed,
 *           checkout.session.expired
 * and put the signing secret in STRIPE_WEBHOOK_SECRET.
 */
export async function POST(req) {
  const stripe = getStripe();
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!stripe || !secret) return NextResponse.json({ error: "Stripe is not configured" }, { status: 503 });

  let event;
  try {
    const raw = await req.text(); // signature is over the exact raw body
    event = stripe.webhooks.constructEvent(raw, req.headers.get("stripe-signature"), secret);
  } catch (err) {
    return NextResponse.json({ error: `Invalid signature` }, { status: 400 });
  }

  try {
    const session = event.data.object;
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded":
        await markSessionPaid(session);
        break;
      case "checkout.session.expired":
      case "checkout.session.async_payment_failed":
        await markSessionExpired(session.id);
        break;
      default:
        break;
    }
    return NextResponse.json({ received: true });
  } catch (err) {
    console.error("[stripe webhook]", err?.message || err);
    // 500 → Stripe retries later
    return NextResponse.json({ error: "Webhook handler failed" }, { status: 500 });
  }
}
