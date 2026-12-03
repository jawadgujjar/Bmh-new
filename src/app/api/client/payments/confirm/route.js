import { NextResponse } from "next/server";
import Payment from "@/models/payment";
import { requireClient } from "@/lib/clientAuth";
import { safeError } from "@/lib/security";
import { getStripe } from "@/lib/stripe";
import { markSessionPaid } from "@/lib/payments";

export const dynamic = "force-dynamic";

/**
 * Called by the dashboard when Stripe sends the client back. Checks the
 * session with Stripe directly, so payments are recorded even when the
 * webhook is slow or not configured (e.g. local development).
 */
export async function POST(req) {
  try {
    const auth = await requireClient(req);
    if (!auth.ok) return auth.response;

    const { sessionId } = await req.json().catch(() => ({}));
    if (typeof sessionId !== "string" || !/^cs_[A-Za-z0-9_]+$/.test(sessionId)) {
      return NextResponse.json({ success: false, error: "Invalid session" }, { status: 400 });
    }

    // Must be this client's own checkout
    const payment = await Payment.findOne({ stripeSessionId: sessionId, client: auth.client._id }).lean();
    if (!payment) return NextResponse.json({ success: false, error: "Payment not found" }, { status: 404 });

    if (payment.status === "pending") {
      const stripe = getStripe();
      if (stripe) {
        const session = await stripe.checkout.sessions.retrieve(sessionId);
        await markSessionPaid(session);
      }
    }

    const fresh = await Payment.findById(payment._id).select("status amount").lean();
    return NextResponse.json({ success: true, data: { status: fresh.status, amount: fresh.amount } });
  } catch (err) {
    return safeError(err, { context: "client.payments.confirm" });
  }
}
