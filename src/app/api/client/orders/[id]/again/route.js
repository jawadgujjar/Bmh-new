import { NextResponse } from "next/server";
import Order from "@/models/order";
import { requireClient, isObjectId } from "@/lib/clientAuth";
import { safeError, cleanString, rateLimit } from "@/lib/security";
import { siteUrlFrom } from "@/lib/mailer";
import { openNextRound } from "@/lib/orderCycles";

export const dynamic = "force-dynamic";

/**
 * Client asks for a finished project to be done again. Opens a new round
 * (status "pending", no price yet) linked to the old one.
 * Body: { note? }
 */
export async function POST(req, context) {
  const limited = rateLimit(req, { name: "client-order-again", limit: 5, windowMs: 60 * 60_000 });
  if (!limited.ok) return limited.response;

  try {
    const auth = await requireClient(req);
    if (!auth.ok) return auth.response;

    const { id } = await context.params;
    if (!isObjectId(id)) return NextResponse.json({ success: false, error: "Project not found" }, { status: 404 });

    // Scoped to the logged-in client
    const order = await Order.findOne({ _id: id, client: auth.client._id });
    if (!order) return NextResponse.json({ success: false, error: "Project not found" }, { status: 404 });
    if (!["delivered", "cancelled"].includes(order.status)) {
      return NextResponse.json({ success: false, error: "This project is still in progress." }, { status: 400 });
    }

    const body = await req.json().catch(() => ({}));
    const result = await openNextRound(order, {
      by: "client",
      note: cleanString(body.note, 2000),
      notify: true,
      baseUrl: siteUrlFrom(req),
    });
    if (!result.ok) return NextResponse.json({ success: false, error: result.error }, { status: 409 });

    return NextResponse.json({ success: true, data: { _id: result.order._id, orderNumber: result.order.orderNumber } }, { status: 201 });
  } catch (err) {
    return safeError(err, { context: "client.orders.again" });
  }
}
