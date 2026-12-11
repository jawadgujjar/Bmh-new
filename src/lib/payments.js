import dbConnect from "@/lib/mongodb";
import Payment from "@/models/payment";
import Order, { paymentStatusFor } from "@/models/order";
import Client from "@/models/client";
import { nextSequence } from "@/models/counter";
import { getStripe, fromCents } from "@/lib/stripe";
import { sendMail, brandedEmail, SITE_URL } from "@/lib/mailer";
import { escapeHtml } from "@/lib/security";
import { usd, round2 } from "@/lib/money";
import { monthPeriod, periodLabel } from "@/lib/orderCycles";
import { nextDueDate } from "@/lib/billingDates";

/* ============================================================
   Payment flow shared by the client API, the Stripe webhook and
   the admin API:

   client pays (Stripe)  →  "review"  →  admin approves  →  "paid"
                                         (invoice number assigned,
                                          client can download it)
   ============================================================ */

/** Recompute amountPaid / paymentStatus of an order from approved payments. */
export async function recalcOrderPayments(orderId) {
  const [agg] = await Payment.aggregate([
    { $match: { order: orderId, status: "paid" } },
    { $group: { _id: null, total: { $sum: "$amount" } } },
  ]);
  const order = await Order.findById(orderId);
  if (!order) return null;
  order.amountPaid = round2(agg?.total || 0);
  order.paymentStatus = paymentStatusFor(order.price, order.amountPaid);
  await order.save();
  return order;
}

/** Amount still open on an order: total − approved − awaiting verification. */
export async function balanceDue(order) {
  if (typeof order.price !== "number") return 0;
  const [agg] = await Payment.aggregate([
    { $match: { order: order._id, status: { $in: ["paid", "review"] } } },
    { $group: { _id: null, total: { $sum: "$amount" } } },
  ]);
  return Math.max(0, round2(order.price - (agg?.total || 0)));
}

async function addTimeline(orderId, message) {
  await Order.updateOne(
    { _id: orderId },
    { $push: { updates: { message, by: "team", kind: "payment", createdAt: new Date(), updatedAt: new Date() } } }
  );
}

/**
 * A Stripe Checkout Session finished. Moves the payment from "pending" to
 * "review" exactly once (webhook and the return-page check may both call it)
 * and lets the admin and the client know.
 */
export async function markSessionPaid(session) {
  if (!session || session.payment_status !== "paid") return null;
  await dbConnect();

  let cardBrand = "";
  let cardLast4 = "";
  let receiptUrl = "";
  const intentId = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id;
  try {
    const stripe = getStripe();
    if (stripe && intentId) {
      const intent = await stripe.paymentIntents.retrieve(intentId, { expand: ["latest_charge"] });
      const charge = intent.latest_charge;
      cardBrand = charge?.payment_method_details?.card?.brand || "";
      cardLast4 = charge?.payment_method_details?.card?.last4 || "";
      receiptUrl = charge?.receipt_url || "";
    }
  } catch (err) {
    console.error("[payments] could not read card details", err?.message);
  }

  // Atomic: only the first caller flips pending → review
  const payment = await Payment.findOneAndUpdate(
    { stripeSessionId: session.id, status: { $in: ["pending", "expired"] } },
    {
      $set: {
        status: "review",
        paidAt: new Date(),
        stripePaymentIntentId: intentId || null,
        amount: fromCents(session.amount_total),
        cardBrand,
        cardLast4,
        receiptUrl,
      },
    },
    { new: true }
  );
  if (!payment) return Payment.findOne({ stripeSessionId: session.id });

  const [order, client] = await Promise.all([
    Order.findById(payment.order).select("orderNumber title").lean(),
    Client.findById(payment.client).select("name email").lean(),
  ]);

  await addTimeline(payment.order, `Payment of ${usd(payment.amount)} received. It will show as paid once our team verifies it.`);

  await Promise.all([
    process.env.EMAIL_TO &&
      sendMail({
        to: process.env.EMAIL_TO,
        subject: `Payment received: ${usd(payment.amount)} from ${client?.name || "a client"} (${order?.orderNumber || ""})`,
        html: brandedEmail({
          heading: "New payment waiting for approval",
          bodyHtml: `<p><strong>Client:</strong> ${escapeHtml(client?.name || "—")} (${escapeHtml(client?.email || "—")})</p>
                     <p><strong>Project:</strong> ${escapeHtml(order?.title || "—")} (${escapeHtml(order?.orderNumber || "")})</p>
                     <p><strong>Amount:</strong> <span style="color:#ffa500;font-weight:700;">${usd(payment.amount)}</span> via Stripe${cardLast4 ? ` (${escapeHtml(cardBrand)} •••• ${escapeHtml(cardLast4)})` : ""}</p>
                     <p>Please verify it in Stripe and approve it in the admin portal. The client's invoice is issued after approval.</p>`,
          cta: { label: "Review Payment", url: `${SITE_URL}/admin` },
        }),
      }),
    client &&
      sendMail({
        to: client.email,
        subject: `We received your payment of ${usd(payment.amount)}`,
        html: brandedEmail({
          heading: "Thank you for your payment",
          bodyHtml: `<p>Hi ${escapeHtml(client.name)},</p>
                     <p>We've received <strong>${usd(payment.amount)}</strong> for <strong>${escapeHtml(order?.title || "your project")}</strong> (${escapeHtml(order?.orderNumber || "")}).</p>
                     <p>Our team will verify it shortly. As soon as it's approved, your invoice will be available to download from your dashboard.</p>`,
          cta: { label: "View My Dashboard", url: `${SITE_URL}/account?tab=payments` },
        }),
      }),
  ]);

  return payment;
}

/** Checkout abandoned or failed. */
export async function markSessionExpired(sessionId) {
  await dbConnect();
  await Payment.updateOne({ stripeSessionId: sessionId, status: "pending" }, { $set: { status: "expired" } });
}

async function newInvoiceNumber() {
  const year = new Date().getFullYear();
  const seq = await nextSequence(`invoice-${year}`);
  return `INV-${year}-${String(seq).padStart(4, "0")}`;
}

/** Admin approves a payment: it counts as paid and gets an invoice number. */
export async function approvePayment(paymentId, { by = "", note = "" } = {}) {
  const error = { ok: false, error: "Only payments waiting for approval can be approved." };
  const existing = await Payment.findById(paymentId).select("status").lean();
  if (!existing || existing.status !== "review") return error;

  // Status + invoice number are written together, and only if still "review"
  const payment = await Payment.findOneAndUpdate(
    { _id: paymentId, status: "review" },
    {
      $set: {
        status: "paid",
        reviewedAt: new Date(),
        reviewedBy: by,
        adminNote: note,
        invoiceNumber: await newInvoiceNumber(),
        invoicedAt: new Date(),
      },
    },
    { new: true }
  );
  if (!payment) return error;
  return finishPaid(payment);
}

/** Admin records a payment received outside Stripe (bank transfer, cash…). */
export async function recordManualPayment({ order, amount, method, reference, note, paidAt, by }) {
  const payment = await Payment.create({
    client: order.client,
    order: order._id,
    amount: round2(amount),
    method,
    reference,
    adminNote: note,
    status: "paid",
    paidAt: paidAt || new Date(),
    reviewedAt: new Date(),
    reviewedBy: by,
    invoiceNumber: await newInvoiceNumber(),
    invoicedAt: new Date(),
  });
  return finishPaid(payment);
}

const dayText = (d) => new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

/**
 * The first approved payment starts the project on the day the client paid:
 *   - startedAt = payment day, Pending → In progress
 *   - monthly Month 1 runs from the payment day, so every next payment is
 *     due on that same date of the month (later months keep that anchor)
 * Runs once per order (atomic on activatedAt). Orders already paid before
 * this existed are left alone.
 */
async function startOnFirstPayment(order, payment) {
  if (!order || order.activatedAt) return order;
  const paidCount = await Payment.countDocuments({ order: order._id, status: "paid" });
  if (paidCount !== 1) return order;

  const day = new Date(payment.paidAt || Date.now());
  const set = { activatedAt: day, startedAt: day };
  if (order.status === "pending") set.status = "in-progress";

  const monthly = order.engagement === "monthly";
  const firstMonth = monthly && !order.previousOrder;
  let period = order.period;
  if (firstMonth) {
    period = monthPeriod(day);
    set.period = period;
    set.billingDay = day.getDate();
    // Move the delivery date with the month, unless the team set its own
    const oldEnd = order.period?.end ? new Date(order.period.end).getTime() : null;
    const est = order.estimatedDelivery ? new Date(order.estimatedDelivery).getTime() : null;
    if (!est || est === oldEnd) set.estimatedDelivery = period.end;
  }

  const lines = [];
  if (firstMonth) {
    lines.push(`Your monthly plan started on ${dayText(day)}. Month 1: ${periodLabel(period)}.`);
    lines.push(`The next payment is due on ${dayText(nextDueDate({ engagement: "monthly", period }))}, and on the same date every month after that.`);
  } else if (monthly) {
    lines.push(`Work on this month started on ${dayText(day)}, after your payment.`);
  } else {
    lines.push(`Work on your project started on ${dayText(day)}, the day of your payment.`);
  }

  const updated = await Order.findOneAndUpdate(
    { _id: order._id, activatedAt: null },
    {
      $set: set,
      $push: {
        updates: {
          message: lines.join(" "),
          status: set.status || order.status,
          progress: order.progress,
          by: "team",
          kind: "status",
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      },
    },
    { new: true }
  );
  return updated || order;
}

async function finishPaid(payment) {
  let order = await recalcOrderPayments(payment.order);
  order = await startOnFirstPayment(order, payment);
  await addTimeline(
    payment.order,
    `Payment of ${usd(payment.amount)} confirmed. Invoice ${payment.invoiceNumber} is ready to download.`
  );

  const client = await Client.findById(payment.client).select("name email").lean();
  if (client) {
    await sendMail({
      to: client.email,
      subject: `Payment confirmed: invoice ${payment.invoiceNumber}`,
      html: brandedEmail({
        heading: "Your payment is confirmed",
        bodyHtml: `<p>Hi ${escapeHtml(client.name)},</p>
                   <p>Your payment of <strong>${usd(payment.amount)}</strong> for <strong>${escapeHtml(order?.title || "your project")}</strong> has been verified.</p>
                   <p>Invoice <strong style="color:#ffa500;">${payment.invoiceNumber}</strong> is now available in your dashboard.</p>
                   ${order?.activatedAt && Math.abs(new Date(order.activatedAt) - new Date(payment.paidAt || 0)) < 1000 ? `<p>Work on your project starts from <strong>${dayText(order.activatedAt)}</strong>.${nextDueDate(order) ? ` Your next monthly payment is due on <strong>${dayText(nextDueDate(order))}</strong>.` : ""}</p>` : ""}
                   ${order && typeof order.price === "number" ? `<p style="color:#999;font-size:13px;">Project total ${usd(order.price)} · Paid ${usd(order.amountPaid)} · Balance ${usd(Math.max(0, round2(order.price - order.amountPaid)))}</p>` : ""}`,
        cta: { label: "Download Invoice", url: `${SITE_URL}/account?tab=payments` },
      }),
    });
  }
  return { ok: true, payment, order };
}

/** Admin rejects a payment. Stripe payments are refunded to the card. */
export async function rejectPayment(paymentId, { by = "", note = "" } = {}) {
  const payment = await Payment.findById(paymentId);
  if (!payment || payment.status !== "review") {
    return { ok: false, error: "Only payments waiting for approval can be rejected." };
  }

  if (payment.method === "stripe" && payment.stripePaymentIntentId) {
    const stripe = getStripe();
    if (!stripe) return { ok: false, error: "Stripe is not configured, so the payment cannot be refunded." };
    try {
      const refund = await stripe.refunds.create({ payment_intent: payment.stripePaymentIntentId });
      payment.stripeRefundId = refund.id;
    } catch (err) {
      return { ok: false, error: `Stripe refund failed: ${err?.message || "unknown error"}` };
    }
  }

  payment.status = "rejected";
  payment.reviewedAt = new Date();
  payment.reviewedBy = by;
  payment.adminNote = note;
  await payment.save();
  await addTimeline(payment.order, `Payment of ${usd(payment.amount)} was not approved${payment.stripeRefundId ? " and has been refunded" : ""}.`);

  const client = await Client.findById(payment.client).select("name email").lean();
  if (client) {
    await sendMail({
      to: client.email,
      subject: `About your payment of ${usd(payment.amount)}`,
      html: brandedEmail({
        heading: "We couldn't approve your payment",
        bodyHtml: `<p>Hi ${escapeHtml(client.name)},</p>
                   <p>Your payment of <strong>${usd(payment.amount)}</strong> could not be approved${payment.stripeRefundId ? " and has been refunded to your card (it can take 5–10 business days to appear)" : ""}.</p>
                   ${note ? `<p style="background:#1f1f1f;padding:12px;border-radius:8px;white-space:pre-wrap;">${escapeHtml(note)}</p>` : ""}
                   <p>Please contact us if you have any questions.</p>`,
        cta: { label: "View My Dashboard", url: `${SITE_URL}/account?tab=payments` },
      }),
    });
  }
  return { ok: true, payment };
}
