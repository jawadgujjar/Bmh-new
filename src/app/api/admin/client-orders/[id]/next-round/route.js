import { NextResponse } from "next/server";
import dbConnect from "@/lib/mongodb";
import Order from "@/models/order";
import { requireAuth } from "@/lib/apiAuth";
import { isObjectId } from "@/lib/clientAuth";
import { safeError, cleanString } from "@/lib/security";
import { siteUrlFrom } from "@/lib/mailer";
import { openNextRound } from "@/lib/orderCycles";

export const dynamic = "force-dynamic";

/**
 * Admin starts the next month (monthly plan) or a new round of the same
 * project (one-time). Body: { note?, notify? }
 */
export async function POST(req, context) {
  const auth = requireAuth(req, ["admin"]);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    if (!isObjectId(id)) return NextResponse.json({ success: false, error: "Order not found" }, { status: 404 });

    await dbConnect();
    const order = await Order.findById(id);
    if (!order) return NextResponse.json({ success: false, error: "Order not found" }, { status: 404 });

    const body = await req.json().catch(() => ({}));
    const result = await openNextRound(order, {
      by: "team",
      note: cleanString(body.note, 2000),
      notify: body.notify !== false,
      baseUrl: siteUrlFrom(req),
    });
    if (!result.ok) {
      return NextResponse.json({ success: false, error: result.error, existing: result.existing }, { status: 409 });
    }
    return NextResponse.json({ success: true, data: { _id: result.order._id, orderNumber: result.order.orderNumber, cycle: result.order.cycle } }, { status: 201 });
  } catch (err) {
    return safeError(err, { context: "admin.orders.nextRound" });
  }
}
