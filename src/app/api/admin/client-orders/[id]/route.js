import { NextResponse } from "next/server";
import dbConnect from "@/lib/mongodb";
import Order, { ORDER_STATUSES } from "@/models/order";
import Client from "@/models/client";
import { requireAuth } from "@/lib/apiAuth";
import { isObjectId } from "@/lib/clientAuth";
import { safeError, cleanString, escapeHtml } from "@/lib/security";
import { sendMail, brandedEmail, siteUrlFrom } from "@/lib/mailer";

const STATUS_LABELS = {
  pending: "Pending review",
  "in-progress": "In progress",
  "in-review": "In review",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

/**
 * Update an order's status / progress / delivery date / price and
 * optionally post a message to the client's timeline.
 */
export async function PATCH(req, context) {
  const auth = requireAuth(req, ["admin"]);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    if (!isObjectId(id)) return NextResponse.json({ success: false, error: "Order not found" }, { status: 404 });

    await dbConnect();
    const order = await Order.findById(id);
    if (!order) return NextResponse.json({ success: false, error: "Order not found" }, { status: 404 });

    const body = await req.json();
    const prevStatus = order.status;

    if (body.status !== undefined) {
      if (!ORDER_STATUSES.includes(body.status)) {
        return NextResponse.json({ success: false, error: "Invalid status" }, { status: 400 });
      }
      order.status = body.status;
      if (body.status === "delivered") {
        order.progress = 100;
        order.deliveredAt = order.deliveredAt || new Date();
      } else {
        order.deliveredAt = null;
      }
    }

    if (body.progress !== undefined && order.status !== "delivered") {
      const p = Number(body.progress);
      if (!Number.isFinite(p) || p < 0 || p > 100) {
        return NextResponse.json({ success: false, error: "Progress must be 0–100" }, { status: 400 });
      }
      order.progress = Math.round(p);
    }

    if (body.estimatedDelivery !== undefined) {
      if (body.estimatedDelivery === null || body.estimatedDelivery === "") {
        order.estimatedDelivery = null;
      } else {
        const d = new Date(body.estimatedDelivery);
        if (Number.isNaN(d.getTime())) {
          return NextResponse.json({ success: false, error: "Invalid delivery date" }, { status: 400 });
        }
        order.estimatedDelivery = d;
      }
    }

    if (body.price !== undefined) {
      if (body.price === null || body.price === "") {
        order.price = null;
      } else {
        const price = Number(body.price);
        if (!Number.isFinite(price) || price < 0) {
          return NextResponse.json({ success: false, error: "Invalid price" }, { status: 400 });
        }
        order.price = price;
      }
    }

    const note = cleanString(body.message, 2000);
    const statusChanged = order.status !== prevStatus;
    if (note || statusChanged) {
      order.updates.push({
        message: note || `Status changed to ${STATUS_LABELS[order.status]}.`,
        status: order.status,
        progress: order.progress,
        by: "team",
      });
    }

    await order.save();

    // Let the client know when something meaningful changed
    if ((statusChanged || note) && body.notify !== false) {
      const client = await Client.findById(order.client).select("name email").lean();
      if (client) {
        await sendMail({
          to: client.email,
          subject: `Update on ${order.orderNumber}: ${STATUS_LABELS[order.status]}`,
          html: brandedEmail({
            heading: `Your project is ${STATUS_LABELS[order.status].toLowerCase()}`,
            bodyHtml: `<p>Hi ${escapeHtml(client.name)},</p>
                       <p>There's an update on <strong>${escapeHtml(order.title)}</strong> (${order.orderNumber}).</p>
                       <p><strong>Status:</strong> ${STATUS_LABELS[order.status]} · <strong>Progress:</strong> ${order.progress}%</p>
                       ${note ? `<p style="background:#1f1f1f;padding:12px;border-radius:8px;white-space:pre-wrap;">${escapeHtml(note)}</p>` : ""}`,
            cta: { label: "View Project", url: `${siteUrlFrom(req)}/account` },
          }),
        });
      }
    }

    return NextResponse.json({ success: true, data: order });
  } catch (err) {
    return safeError(err, { context: "admin.orders.PATCH" });
  }
}
