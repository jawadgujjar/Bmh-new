import { NextResponse } from "next/server";
import Order from "@/models/order";
import { requireClient, isObjectId } from "@/lib/clientAuth";
import { safeError } from "@/lib/security";

export const dynamic = "force-dynamic";

/* ================= ONE OF MY ORDERS ================= */
export async function GET(req, context) {
  try {
    const auth = await requireClient(req);
    if (!auth.ok) return auth.response;

    const { id } = await context.params;
    if (!isObjectId(id)) return NextResponse.json({ success: false, error: "Not found" }, { status: 404 });

    // Scoped to the logged-in client, so nobody can read another client's order
    const order = await Order.findOne({ _id: id, client: auth.client._id }).select("-assignedTo -priority").lean();
    if (!order) return NextResponse.json({ success: false, error: "Not found" }, { status: 404 });

    return NextResponse.json({ success: true, data: order });
  } catch (err) {
    return safeError(err, { context: "client.order.GET" });
  }
}
