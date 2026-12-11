import mongoose from "mongoose";
import Order from "@/models/order";
import Client from "@/models/client";
import { sendMail, brandedEmail, SITE_URL } from "@/lib/mailer";
import { escapeHtml } from "@/lib/security";
import { usd } from "@/lib/money";

/* ============================================================
   Rounds of the same project
   ------------------------------------------------------------
   Monthly deals and "do it again" requests never reopen a
   delivered order. A new order (round) is created and linked:

     BMH-A1B2C3   (round 1, delivered, stays in history)
     BMH-A1B2C3-02 (round 2 / month 2, has its own status,
                    progress, delivery date, price, payments)
   ============================================================ */

const fmt = (d) => new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

export const periodLabel = (p) => (p?.start && p?.end ? `${fmt(p.start)} – ${fmt(p.end)}` : "");

/** Same day next month, clamped to that month's last day (Jan 31 → Feb 28). */
function nextBillingDate(from, day) {
  const d = new Date(from);
  d.setHours(0, 0, 0, 0);
  d.setDate(1);
  d.setMonth(d.getMonth() + 1);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return d;
}

/**
 * One billing month starting at `start`, ending the day before the next
 * billing date (Dec 9 → Jan 8). `billingDay` keeps the anchor in short
 * months: billing on the 31st gives Jan 31 – Feb 27, Feb 28 – Mar 30, …
 */
export function monthPeriod(start, billingDay) {
  const s = new Date(start);
  s.setHours(0, 0, 0, 0);
  const e = nextBillingDate(s, billingDay || s.getDate());
  e.setDate(e.getDate() - 1);
  e.setHours(23, 59, 59, 999);
  return { start: s, end: e };
}

/** Period for the month after `order` (starts the day after its period ends). */
function nextPeriod(order) {
  const day = order.billingDay || (order.period?.start ? new Date(order.period.start).getDate() : null);
  if (order.period?.end) {
    const start = new Date(order.period.end);
    start.setDate(start.getDate() + 1);
    // If the old period ended long ago, start from today instead of the past
    return monthPeriod(start < new Date(Date.now() - 7 * 86_400_000) ? new Date() : start, day);
  }
  return monthPeriod(new Date(), day);
}

const baseNumber = (n) => String(n).replace(/-\d{2,}$/, "");

/**
 * Opens the next round of `order` (a mongoose document or plain object).
 *
 *   by:     "team" (admin) or "client" (client asked to do it again)
 *   note:   optional message added to the new round's timeline
 *   notify: e-mail the client (team) / the admin (client)
 *
 * Returns { ok, order } or { ok: false, error, existing }.
 */
export async function openNextRound(order, { by = "team", note = "", notify = true, baseUrl = SITE_URL } = {}) {
  if (order.nextOrder) {
    return { ok: false, error: "This project already continues in a newer round.", existing: order.nextOrder };
  }
  const monthly = order.engagement === "monthly";
  const newId = new mongoose.Types.ObjectId();

  // Claim the slot first, so two clicks / a click + auto-renew can't create two rounds
  const claimed = await Order.findOneAndUpdate({ _id: order._id, nextOrder: null }, { $set: { nextOrder: newId } }, { new: true });
  if (!claimed) {
    const fresh = await Order.findById(order._id).select("nextOrder").lean();
    return { ok: false, error: "This project already continues in a newer round.", existing: fresh?.nextOrder };
  }

  try {
    const seriesId = order.seriesId || order._id;
    if (!order.seriesId) await Order.updateOne({ _id: order._id }, { $set: { seriesId } });

    const last = await Order.findOne({ $or: [{ seriesId }, { _id: seriesId }] }).sort({ cycle: -1 }).select("cycle").lean();
    const cycle = Math.max(order.cycle || 1, last?.cycle || 1) + 1;
    const root = await Order.findById(seriesId).select("orderNumber").lean();
    const orderNumber = `${baseNumber(root?.orderNumber || order.orderNumber)}-${String(cycle).padStart(2, "0")}`;

    const period = monthly ? nextPeriod(order) : { start: null, end: null };
    const fromClient = by === "client";
    // Price carries over except when the client asks (the team confirms a new quote)
    const keepPrice = !fromClient && typeof order.price === "number";
    // Work starts once the round is paid. A monthly round without a fee (nothing
    // to pay) just carries on; a repeat or a client request is reviewed first.
    const status = monthly && !fromClient && !keepPrice ? "in-progress" : "pending";

    const label = monthly ? `Month ${cycle}` : `Round ${cycle}`;
    const opening = monthly
      ? keepPrice
        ? `${label}: ${periodLabel(period)}. Payment of ${usd(order.price)} is due on ${fmt(period.start)}. Work starts once it is paid.`
        : `${label} started (${periodLabel(period)}).`
      : fromClient
        ? `You asked us to do this project again. Our team will review it and confirm the details.`
        : `${label} opened. This continues ${order.orderNumber}.`;

    const updates = [{ message: opening, status, progress: 0, by, kind: "created" }];
    if (note) updates.push({ message: note, status, progress: 0, by, kind: "note" });
    if (keepPrice) {
      updates.push({
        message: monthly ? `Monthly fee: ${usd(order.price)}.` : `Price carried over: ${usd(order.price)}.`,
        status,
        progress: 0,
        by: "team",
        kind: "pricing",
      });
    }

    const next = await Order.create({
      _id: newId,
      orderNumber,
      client: order.client?._id || order.client,
      service: order.service,
      title: order.title,
      details: order.details,
      budget: order.budget,
      priority: order.priority || "normal",
      assignedTo: order.assignedTo || "",
      status,
      progress: 0,
      startedAt: status === "in-progress" ? period.start || new Date() : null,
      estimatedDelivery: monthly ? period.end : null,
      pricing: keepPrice ? order.pricing : { type: order.pricing?.type || "fixed", fixedAmount: null, hourlyRate: null, hours: null },
      price: keepPrice ? order.price : null,
      amountPaid: 0,
      paymentStatus: "unpaid",
      engagement: order.engagement || "one-time",
      seriesId,
      cycle,
      previousOrder: order._id,
      period,
      billingDay: monthly ? order.billingDay || (order.period?.start ? new Date(order.period.start).getDate() : null) : null,
      autoRenew: order.autoRenew !== false,
      updates,
    });

    await Order.updateOne(
      { _id: order._id },
      {
        $push: {
          updates: {
            message: `Continued in ${label.toLowerCase()} (${orderNumber}).`,
            status: order.status,
            progress: order.progress,
            by: "team",
            kind: "note",
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        },
      }
    );

    if (notify) await announce(next, { fromClient, label, note, baseUrl });
    return { ok: true, order: next };
  } catch (err) {
    // Release the slot so the admin can try again
    await Order.updateOne({ _id: order._id, nextOrder: newId }, { $set: { nextOrder: null } });
    throw err;
  }
}

async function announce(next, { fromClient, label, note, baseUrl }) {
  const client = await Client.findById(next.client).select("name email").lean();
  if (!client) return;
  const monthly = next.engagement === "monthly";

  if (fromClient) {
    if (!process.env.EMAIL_TO) return;
    await sendMail({
      to: process.env.EMAIL_TO,
      subject: `Repeat order ${next.orderNumber}: ${next.title}`,
      html: brandedEmail({
        heading: "A client ordered a project again",
        bodyHtml: `<p><strong>Client:</strong> ${escapeHtml(client.name)} (${escapeHtml(client.email)})</p>
                   <p><strong>Project:</strong> ${escapeHtml(next.title)} · ${escapeHtml(next.service?.name || "")}</p>
                   <p><strong>New round:</strong> ${next.orderNumber} (${label})</p>
                   ${note ? `<p style="background:#1f1f1f;padding:12px;border-radius:8px;white-space:pre-wrap;">${escapeHtml(note)}</p>` : ""}
                   <p>Please review it and set the price in the admin portal.</p>`,
        cta: { label: "Open Admin Portal", url: `${SITE_URL}/admin` },
      }),
    });
    return;
  }

  await sendMail({
    to: client.email,
    subject: monthly ? `${label} of ${next.title}${next.period?.start ? `: payment due ${fmt(next.period.start)}` : " is open"}` : `${next.title}: ${label.toLowerCase()} is open`,
    html: brandedEmail({
      heading: monthly ? `${label} is underway` : `We're working on ${next.title} again`,
      bodyHtml: `<p>Hi ${escapeHtml(client.name)},</p>
                 <p>${
                   monthly
                     ? `A new month of <strong>${escapeHtml(next.title)}</strong> is open: <strong>${periodLabel(next.period)}</strong>.`
                     : `We've opened a new round of <strong>${escapeHtml(next.title)}</strong>.`
                 } Order number <strong style="color:#ffa500;">${next.orderNumber}</strong>.</p>
                 ${typeof next.price === "number" ? `<p><strong>${monthly ? "Monthly fee" : "Price"}:</strong> ${usd(next.price)}${monthly && next.period?.start ? `, due on <strong>${fmt(next.period.start)}</strong>` : ""}. You can pay securely from your dashboard, and work starts once the payment is made.</p>` : ""}
                 ${note ? `<p style="background:#1f1f1f;padding:12px;border-radius:8px;white-space:pre-wrap;">${escapeHtml(note)}</p>` : ""}
                 <p>Previous rounds, their deliveries and invoices stay available in your dashboard.</p>`,
      cta: { label: "View My Dashboard", url: `${baseUrl}/account` },
    }),
  });
}
