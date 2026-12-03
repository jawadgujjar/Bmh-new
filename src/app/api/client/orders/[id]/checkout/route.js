import { NextResponse } from "next/server";
import Order from "@/models/order";
import Payment from "@/models/payment";
import { requireClient, isObjectId } from "@/lib/clientAuth";
import { safeError, rateLimit } from "@/lib/security";
import { siteUrlFrom } from "@/lib/mailer";
import { getStripe, toCents, MIN_PAYMENT_USD } from "@/lib/stripe";
import { balanceDue } from "@/lib/payments";
import { usd, round2 } from "@/lib/money";

export const dynamic = "force-dynamic";

/**
 * Start a Stripe Checkout for one of my orders.
 * Body: { amount?: number }  (defaults to the full balance due)
 */
export async function POST(req, context) {
  const limited = rateLimit(req, { name: "client-checkout", limit: 10, windowMs: 10 * 60_000 });
  if (!limited.ok) return limited.response;

  try {
    const auth = await requireClient(req);
    if (!auth.ok) return auth.response;

    const stripe = getStripe();
    if (!stripe) {
      return NextResponse.json({ success: false, error: "Online payments are not available right now. Please contact us." }, { status: 503 });
    }

    const { id } = await context.params;
    if (!isObjectId(id)) return NextResponse.json({ success: false, error: "Project not found" }, { status: 404 });

    // Scoped to the logged-in client
    const order = await Order.findOne({ _id: id, client: auth.client._id });
    if (!order) return NextResponse.json({ success: false, error: "Project not found" }, { status: 404 });
    if (order.status === "cancelled") {
      return NextResponse.json({ success: false, error: "This project is cancelled." }, { status: 400 });
    }
    if (typeof order.price !== "number" || order.price <= 0) {
      return NextResponse.json({ success: false, error: "The price for this project hasn't been confirmed yet." }, { status: 400 });
    }

    const due = await balanceDue(order);
    if (due < MIN_PAYMENT_USD) {
      return NextResponse.json({ success: false, error: "Nothing is due on this project right now." }, { status: 400 });
    }

    const body = await req.json().catch(() => ({}));
    let amount = due;
    if (body.amount !== undefined && body.amount !== null && body.amount !== "") {
      amount = round2(body.amount);
      if (!Number.isFinite(amount) || amount < MIN_PAYMENT_USD || amount > due) {
        return NextResponse.json(
          { success: false, error: `Enter an amount between ${usd(MIN_PAYMENT_USD)} and ${usd(due)}.` },
          { status: 400 }
        );
      }
    }

    const payment = await Payment.create({
      client: auth.client._id,
      order: order._id,
      amount,
      method: "stripe",
      status: "pending",
    });

    const base = siteUrlFrom(req);
    const isFull = Math.abs(amount - due) < 0.01;
    try {
      const session = await stripe.checkout.sessions.create({
        mode: "payment",
        customer_email: auth.client.email,
        client_reference_id: String(payment._id),
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: "usd",
              unit_amount: toCents(amount),
              product_data: {
                name: `${order.title} (${order.orderNumber})`,
                description: `${order.service?.name || "Project"} · ${isFull ? "Payment" : "Partial payment"}`,
              },
            },
          },
        ],
        metadata: { paymentId: String(payment._id), orderId: String(order._id), orderNumber: order.orderNumber },
        payment_intent_data: {
          description: `${order.orderNumber} · ${order.title}`.slice(0, 1000),
          metadata: { paymentId: String(payment._id), orderNumber: order.orderNumber },
        },
        success_url: `${base}/account?tab=payments&checkout=success&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${base}/account?tab=payments&checkout=cancelled`,
      });

      payment.stripeSessionId = session.id;
      await payment.save();
      return NextResponse.json({ success: true, url: session.url });
    } catch (err) {
      await Payment.deleteOne({ _id: payment._id });
      throw err;
    }
  } catch (err) {
    return safeError(err, { context: "client.checkout.POST" });
  }
}
