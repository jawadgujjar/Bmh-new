import { NextResponse } from "next/server";
import crypto from "crypto";
import Order from "@/models/order";
import Payment from "@/models/payment";
import SubCategory from "@/models/subcategory";
import { requireClient, isObjectId } from "@/lib/clientAuth";
import { safeError, cleanString, rateLimit, escapeHtml } from "@/lib/security";
import { sendMail, brandedEmail, siteUrlFrom } from "@/lib/mailer";

export const dynamic = "force-dynamic";

/* ================= MY ORDERS ================= */
export async function GET(req) {
  try {
    const auth = await requireClient(req);
    if (!auth.ok) return auth.response;

    const [orders, inReview] = await Promise.all([
      Order.find({ client: auth.client._id }).select("-assignedTo -priority").sort({ createdAt: -1 }).lean(),
      // Payments made but not yet verified by the team
      Payment.aggregate([
        { $match: { client: auth.client._id, status: "review" } },
        { $group: { _id: "$order", total: { $sum: "$amount" } } },
      ]),
    ]);
    const reviewMap = Object.fromEntries(inReview.map((r) => [String(r._id), r.total]));
    const data = orders.map((o) => ({ ...o, amountInReview: reviewMap[String(o._id)] || 0 }));
    return NextResponse.json({ success: true, data });
  } catch (err) {
    return safeError(err, { context: "client.orders.GET" });
  }
}

/* ================= PLACE ORDER ================= */
export async function POST(req) {
  const limited = rateLimit(req, { name: "client-order", limit: 10, windowMs: 60 * 60_000 });
  if (!limited.ok) return limited.response;

  try {
    const auth = await requireClient(req);
    if (!auth.ok) return auth.response;

    const body = await req.json();
    const title = cleanString(body.title, 160);
    const details = cleanString(body.details, 5000);
    const budget = cleanString(body.budget, 60);

    if (!isObjectId(body.serviceId)) {
      return NextResponse.json({ success: false, error: "Please select a service." }, { status: 400 });
    }
    if (!title) {
      return NextResponse.json({ success: false, error: "Please give your project a title." }, { status: 400 });
    }

    const service = await SubCategory.findById(body.serviceId).select("name category isActive").lean();
    if (!service || service.isActive === false) {
      return NextResponse.json({ success: false, error: "This service is not available." }, { status: 400 });
    }

    let preferredDeadline = null;
    if (body.preferredDeadline) {
      const d = new Date(body.preferredDeadline);
      if (!Number.isNaN(d.getTime()) && d > new Date()) preferredDeadline = d;
    }

    const order = await Order.create({
      orderNumber: `BMH-${crypto.randomBytes(3).toString("hex").toUpperCase()}`,
      client: auth.client._id,
      service: { subcategoryId: service._id, name: service.name, category: service.category },
      title,
      details,
      budget,
      preferredDeadline,
      updates: [{ message: "Project request received. Our team will review it shortly.", status: "pending", progress: 0, by: "team" }],
    });

    const client = auth.client;
    await Promise.all([
      sendMail({
        to: client.email,
        subject: `We received your request (${order.orderNumber})`,
        html: brandedEmail({
          heading: `Thank you, ${client.name}!`,
          bodyHtml: `<p>We've received your request for <strong>${escapeHtml(service.name)}</strong>: “${escapeHtml(title)}”.</p>
                     <p>Your order number is <strong style="color:#ffa500;">${order.orderNumber}</strong>. Our team will review it and share a timeline soon. You can follow progress any time from your dashboard.</p>`,
          cta: { label: "View My Dashboard", url: `${siteUrlFrom(req)}/account` },
        }),
      }),
      process.env.EMAIL_TO &&
        sendMail({
          to: process.env.EMAIL_TO,
          subject: `New client order ${order.orderNumber}: ${service.name}`,
          html: brandedEmail({
            heading: "New client order",
            bodyHtml: `<p><strong>Client:</strong> ${escapeHtml(client.name)} (${escapeHtml(client.email)})</p>
                       <p><strong>Service:</strong> ${escapeHtml(service.name)}</p>
                       <p><strong>Title:</strong> ${escapeHtml(title)}</p>
                       <p><strong>Budget:</strong> ${escapeHtml(budget || "—")}</p>
                       <p style="background:#1f1f1f;padding:12px;border-radius:8px;white-space:pre-wrap;">${escapeHtml(details || "No details provided.")}</p>`,
            cta: { label: "Open Admin Portal", url: `${siteUrlFrom(req)}/admin` },
          }),
        }),
    ]);

    return NextResponse.json({ success: true, data: order }, { status: 201 });
  } catch (err) {
    return safeError(err, { context: "client.orders.POST" });
  }
}
