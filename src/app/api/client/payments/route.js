import { NextResponse } from "next/server";
import Payment from "@/models/payment";
import "@/models/order"; // registers the model for populate()
import { requireClient } from "@/lib/clientAuth";
import { safeError } from "@/lib/security";

export const dynamic = "force-dynamic";

/* ================= MY PAYMENTS ================= */
export async function GET(req) {
  try {
    const auth = await requireClient(req);
    if (!auth.ok) return auth.response;

    // Abandoned checkouts are noise for the client
    const payments = await Payment.find({ client: auth.client._id, status: { $in: ["review", "paid", "rejected"] } })
      .select("-stripeSessionId -stripePaymentIntentId -stripeRefundId -reviewedBy")
      .populate({ path: "order", select: "orderNumber title service" })
      .sort({ createdAt: -1 })
      .lean();
    return NextResponse.json({ success: true, data: payments });
  } catch (err) {
    return safeError(err, { context: "client.payments.GET" });
  }
}
