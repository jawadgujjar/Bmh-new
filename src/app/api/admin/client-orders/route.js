import { NextResponse } from "next/server";
import crypto from "crypto";
import dbConnect from "@/lib/mongodb";
import Order, { ORDER_PRIORITIES } from "@/models/order";
import Client from "@/models/client";
import SubCategory from "@/models/subcategory";
import { requireAuth } from "@/lib/apiAuth";
import { isObjectId } from "@/lib/clientAuth";
import { safeError, cleanString, escapeHtml } from "@/lib/security";
import { sendMail, brandedEmail, SITE_URL } from "@/lib/mailer";
import { monthPeriod, periodLabel } from "@/lib/orderCycles";

export const dynamic = "force-dynamic";

/* ================= ALL CLIENT ORDERS (admin) ================= */
export async function GET(req) {
  const auth = requireAuth(req, ["admin"]);
  if (!auth.ok) return auth.response;

  try {
    await dbConnect();
    const orders = await Order.find()
      .populate({ path: "client", select: "name email phone company createdAt lastLoginAt status" })
      .sort({ createdAt: -1 })
      .lean();
    return NextResponse.json({ success: true, data: orders });
  } catch (err) {
    return safeError(err, { context: "admin.orders.GET" });
  }
}

/* ================= ADMIN OPENS A PROJECT FOR A CLIENT ================= */
export async function POST(req) {
  const auth = requireAuth(req, ["admin"]);
  if (!auth.ok) return auth.response;

  try {
    await dbConnect();
    const body = await req.json();
    const title = cleanString(body.title, 160);
    const details = cleanString(body.details, 5000);

    if (!isObjectId(body.clientId)) return NextResponse.json({ success: false, error: "Select a client." }, { status: 400 });
    if (!isObjectId(body.serviceId)) return NextResponse.json({ success: false, error: "Select a service." }, { status: 400 });
    if (!title) return NextResponse.json({ success: false, error: "Project title is required." }, { status: 400 });

    const [client, service] = await Promise.all([
      Client.findById(body.clientId).select("name email").lean(),
      SubCategory.findById(body.serviceId).select("name category").lean(),
    ]);
    if (!client) return NextResponse.json({ success: false, error: "Client not found." }, { status: 404 });
    if (!service) return NextResponse.json({ success: false, error: "Service not found." }, { status: 404 });

    const monthly = body.engagement === "monthly";
    let period = { start: null, end: null };
    if (monthly) {
      const start = body.periodStart ? new Date(body.periodStart) : new Date();
      period = monthPeriod(Number.isNaN(start.getTime()) ? new Date() : start);
    }

    const order = await Order.create({
      orderNumber: `BMH-${crypto.randomBytes(3).toString("hex").toUpperCase()}`,
      client: client._id,
      service: { subcategoryId: service._id, name: service.name, category: service.category },
      title,
      details,
      priority: ORDER_PRIORITIES.includes(body.priority) ? body.priority : "normal",
      engagement: monthly ? "monthly" : "one-time",
      period,
      autoRenew: body.autoRenew !== false,
      estimatedDelivery: monthly ? period.end : null,
      updates: [
        {
          message: monthly ? `Monthly plan set up. Month 1: ${periodLabel(period)}.` : "Project created by our team.",
          status: "pending",
          progress: 0,
          by: "team",
          kind: "created",
        },
      ],
    });

    if (body.notify !== false) {
      await sendMail({
        to: client.email,
        subject: `New project opened: ${title} (${order.orderNumber})`,
        html: brandedEmail({
          heading: "Your new project is set up",
          bodyHtml: `<p>Hi ${escapeHtml(client.name)},</p>
                     <p>We've opened <strong>${escapeHtml(title)}</strong> (${escapeHtml(service.name)}) for you${monthly ? ` as a <strong>monthly plan</strong>, starting with ${periodLabel(period)}` : ""}. Order number <strong style="color:#ffa500;">${order.orderNumber}</strong>.</p>
                     <p>You can follow its progress, pricing and payments from your dashboard.</p>`,
          cta: { label: "View My Dashboard", url: `${SITE_URL}/account` },
        }),
      });
    }

    return NextResponse.json({ success: true, data: order }, { status: 201 });
  } catch (err) {
    return safeError(err, { context: "admin.orders.POST" });
  }
}
