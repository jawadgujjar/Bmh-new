import { NextResponse } from "next/server";
import dbConnect from "@/lib/mongodb";
import Order, { ORDER_STATUSES, ORDER_PRIORITIES, ENGAGEMENTS, computeTotal, paymentStatusFor } from "@/models/order";
import Client from "@/models/client";
import Payment from "@/models/payment";
import { requireAuth } from "@/lib/apiAuth";
import { isObjectId } from "@/lib/clientAuth";
import { safeError, cleanString, escapeHtml } from "@/lib/security";
import { sendMail, brandedEmail, siteUrlFrom } from "@/lib/mailer";
import { usd, round2 } from "@/lib/money";
import { openNextRound, monthPeriod, periodLabel } from "@/lib/orderCycles";

export const dynamic = "force-dynamic";

const STATUS_LABELS = {
  pending: "Pending review",
  "in-progress": "In progress",
  "in-review": "In review",
  "on-hold": "On hold",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

const notFound = () => NextResponse.json({ success: false, error: "Order not found" }, { status: 404 });

function parseDate(value) {
  if (value === null || value === "" || value === undefined) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

function parseMoney(value) {
  if (value === null || value === "" || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 && n <= 10_000_000 ? round2(n) : undefined;
}

/* ================= ONE ORDER (with payments + the client's other projects) ================= */
export async function GET(req, context) {
  const auth = requireAuth(req, ["admin"]);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    if (!isObjectId(id)) return notFound();

    await dbConnect();
    const order = await Order.findById(id)
      .select("+internalNotes")
      .populate({ path: "client", select: "name email phone company createdAt lastLoginAt status" })
      .lean();
    if (!order) return notFound();

    const clientId = order.client?._id;
    const seriesKey = String(order.seriesId || order._id);
    const [payments, clientOrders] = await Promise.all([
      Payment.find({ order: order._id, status: { $ne: "pending" } }).sort({ createdAt: -1 }).lean(),
      clientId
        ? Order.find({ client: clientId, _id: { $ne: order._id } })
            .select(
              "orderNumber title service status progress price amountPaid paymentStatus createdAt startedAt deliveredAt estimatedDelivery updates engagement seriesId cycle period"
            )
            .sort({ createdAt: -1 })
            .lean()
        : [],
    ]);
    // Earlier / later rounds of this same project vs. the client's other projects
    const inSeries = (o) => String(o.seriesId || o._id) === seriesKey;
    const seriesOrders = clientOrders.filter(inSeries).sort((a, b) => (a.cycle || 1) - (b.cycle || 1));
    const otherOrders = clientOrders.filter((o) => !inSeries(o));

    return NextResponse.json({ success: true, data: { order, payments, seriesOrders, otherOrders } });
  } catch (err) {
    return safeError(err, { context: "admin.order.GET" });
  }
}

/**
 * Update an order: status / progress / priority / owner / dates / pricing,
 * post a client-visible update and/or an internal note.
 */
export async function PATCH(req, context) {
  const auth = requireAuth(req, ["admin"]);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    if (!isObjectId(id)) return notFound();

    await dbConnect();
    const order = await Order.findById(id).select("+internalNotes");
    if (!order) return notFound();

    const body = await req.json();
    const bad = (error) => NextResponse.json({ success: false, error }, { status: 400 });
    const prevStatus = order.status;
    const prevProgress = order.progress;
    const prevPrice = order.price;
    const timeline = [];

    /* ---- status (dates are set automatically) ---- */
    if (body.status !== undefined && body.status !== order.status) {
      if (!ORDER_STATUSES.includes(body.status)) return bad("Invalid status");
      order.status = body.status;
      if (body.status === "delivered") {
        order.progress = 100;
        order.deliveredAt = new Date();
      } else {
        order.deliveredAt = null;
      }
      if (["in-progress", "in-review", "delivered"].includes(body.status) && !order.startedAt) {
        order.startedAt = new Date();
      }
    }

    /* ---- progress ---- */
    if (body.progress !== undefined && order.status !== "delivered") {
      const p = Number(body.progress);
      if (!Number.isFinite(p) || p < 0 || p > 100) return bad("Progress must be 0–100");
      order.progress = Math.round(p);
      if (order.progress > 0 && !order.startedAt) order.startedAt = new Date();
    }

    /* ---- details ---- */
    if (body.priority !== undefined) {
      if (!ORDER_PRIORITIES.includes(body.priority)) return bad("Invalid priority");
      order.priority = body.priority;
    }
    if (body.assignedTo !== undefined) order.assignedTo = cleanString(body.assignedTo, 120);

    for (const field of ["estimatedDelivery", "startedAt"]) {
      if (body[field] === undefined) continue;
      const d = parseDate(body[field]);
      if (d === undefined) return bad("Invalid date");
      order[field] = d;
    }

    /* ---- one-time vs monthly ---- */
    if (body.engagement !== undefined) {
      if (!ENGAGEMENTS.includes(body.engagement)) return bad("Invalid engagement type");
      // Atomic claim: two saves arriving together only log the switch once
      const switched =
        body.engagement !== order.engagement &&
        (await Order.updateOne({ _id: order._id, engagement: order.engagement }, { $set: { engagement: body.engagement } })).modifiedCount === 1;
      if (body.engagement !== order.engagement) order.engagement = body.engagement;
      if (switched) {
        timeline.push({
          kind: "note",
          message: body.engagement === "monthly" ? "This project is now a monthly plan." : "This project is now a one-time project.",
        });
      }
    }
    if (body.autoRenew !== undefined) order.autoRenew = !!body.autoRenew;
    if (order.engagement === "monthly") {
      if (body.periodStart !== undefined) {
        const start = parseDate(body.periodStart);
        if (start === undefined) return bad("Invalid period start");
        // A new start date on the first month also moves the billing date
        if (start && !order.previousOrder) order.billingDay = start.getDate();
        let end = start ? monthPeriod(start, order.billingDay).end : null;
        if (body.periodEnd) {
          const e = parseDate(body.periodEnd);
          if (!e || (start && e < start)) return bad("The period must end after it starts");
          e.setHours(23, 59, 59, 999);
          end = e;
        }
        order.period = { start, end };
      }
      // Not paid yet: Month 1 starts on the payment day (lib/payments).
      // Already paid (switched to monthly later): it runs from that payment.
      const paidFrom = order.activatedAt || (order.amountPaid > 0 ? order.startedAt || order.createdAt : null);
      if (!order.period?.start && paidFrom) {
        order.period = monthPeriod(paidFrom);
        order.billingDay = order.billingDay || new Date(paidFrom).getDate();
      }
      // Delivery for a month defaults to the end of that month
      if (!order.estimatedDelivery && body.estimatedDelivery === undefined && order.period?.end) order.estimatedDelivery = order.period.end;
    } else if (body.engagement === "one-time") {
      order.period = { start: null, end: null };
    }

    /* ---- pricing ---- */
    if (body.pricing !== undefined && body.pricing !== null) {
      const p = body.pricing;
      const type = p.type === "hourly" ? "hourly" : "fixed";
      const fixedAmount = parseMoney(p.fixedAmount);
      const hourlyRate = parseMoney(p.hourlyRate);
      const hours = parseMoney(p.hours);
      if ([fixedAmount, hourlyRate, hours].includes(undefined)) return bad("Invalid pricing values");

      order.pricing = { type, fixedAmount, hourlyRate, hours };
      order.price = computeTotal(order.pricing);
      if (typeof order.price === "number" && order.price < (order.amountPaid || 0)) {
        return bad(`The total can't be less than what the client has already paid (${usd(order.amountPaid)}).`);
      }
      order.paymentStatus = paymentStatusFor(order.price, order.amountPaid);
    }

    const statusChanged = order.status !== prevStatus;
    if (statusChanged && order.status === "delivered" && order.engagement === "monthly" && order.period?.start) {
      timeline.push({ kind: "note", message: `Work for ${periodLabel(order.period)} delivered.` });
    }
    const priceChanged = order.price !== prevPrice;
    const note = cleanString(body.message, 2000);

    if (statusChanged) {
      timeline.push({
        message: note || `Status changed to ${STATUS_LABELS[order.status]}.`,
        kind: "status",
      });
    } else if (note) {
      timeline.push({ message: note, kind: "note" });
    } else if (order.progress !== prevProgress) {
      timeline.push({ message: `Progress updated to ${order.progress}%.`, kind: "progress" });
    }
    if (priceChanged && typeof order.price === "number") {
      const p = order.pricing;
      timeline.push({
        kind: "pricing",
        message:
          p.type === "hourly"
            ? `Pricing set: ${usd(p.hourlyRate)}/hour × ${p.hours} hours = ${usd(order.price)}.`
            : `Project price set to ${usd(order.price)}.`,
      });
    }
    timeline.forEach((t) => order.updates.push({ ...t, status: order.status, progress: order.progress, by: "team" }));

    /* ---- internal (admin-only) note ---- */
    const internal = cleanString(body.internalNote, 2000);
    if (internal) order.internalNotes.push({ text: internal, by: auth.user?.email || "admin" });

    await order.save();

    // Let the client know when something meaningful changed
    if ((statusChanged || note || priceChanged) && body.notify !== false) {
      const client = await Client.findById(order.client).select("name email").lean();
      if (client) {
        const heading = statusChanged
          ? `Your project is ${STATUS_LABELS[order.status].toLowerCase()}`
          : priceChanged
            ? "Your project pricing is ready"
            : "There's an update on your project";
        await sendMail({
          to: client.email,
          subject: `Update on ${order.orderNumber}: ${STATUS_LABELS[order.status]}`,
          html: brandedEmail({
            heading,
            bodyHtml: `<p>Hi ${escapeHtml(client.name)},</p>
                       <p>There's an update on <strong>${escapeHtml(order.title)}</strong> (${order.orderNumber}).</p>
                       <p><strong>Status:</strong> ${STATUS_LABELS[order.status]} · <strong>Progress:</strong> ${order.progress}%</p>
                       ${order.status === "delivered" && order.deliveredAt ? `<p><strong>Delivered on:</strong> ${order.deliveredAt.toLocaleDateString("en-US", { dateStyle: "long" })}</p>` : ""}
                       ${priceChanged && typeof order.price === "number" ? `<p><strong>Project total:</strong> ${usd(order.price)}${order.pricing.type === "hourly" ? ` (${usd(order.pricing.hourlyRate)}/hour × ${order.pricing.hours} hours)` : ""}. You can pay securely online from your dashboard.</p>` : ""}
                       ${note ? `<p style="background:#1f1f1f;padding:12px;border-radius:8px;white-space:pre-wrap;">${escapeHtml(note)}</p>` : ""}`,
            cta: { label: "View Project", url: `${siteUrlFrom(req)}/account` },
          }),
        });
      }
    }

    // Monthly plan: delivering a month starts the next one automatically
    let nextRound = null;
    if (statusChanged && order.status === "delivered" && order.engagement === "monthly" && order.autoRenew && !order.nextOrder) {
      const r = await openNextRound(order, { by: "team", notify: body.notify !== false, baseUrl: siteUrlFrom(req) });
      if (r.ok) nextRound = { _id: r.order._id, orderNumber: r.order.orderNumber, cycle: r.order.cycle };
    }

    const fresh = await Order.findById(order._id)
      .select("+internalNotes")
      .populate({ path: "client", select: "name email phone company createdAt lastLoginAt status" })
      .lean();
    return NextResponse.json({ success: true, data: fresh, nextRound });
  } catch (err) {
    return safeError(err, { context: "admin.orders.PATCH" });
  }
}
