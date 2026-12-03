import { NextResponse } from "next/server";
import dbConnect from "@/lib/mongodb";
import Payment from "@/models/payment";
import Order from "@/models/order";
import "@/models/client"; // registers the model for populate()
import { requireAuth } from "@/lib/apiAuth";
import { isObjectId } from "@/lib/clientAuth";
import { safeError, cleanString } from "@/lib/security";
import { recordManualPayment } from "@/lib/payments";
import { usd, round2 } from "@/lib/money";

export const dynamic = "force-dynamic";

/* ================= PAYMENTS (admin) — ?client=<id>&order=<id> ================= */
export async function GET(req) {
  const auth = requireAuth(req, ["admin"]);
  if (!auth.ok) return auth.response;

  try {
    await dbConnect();
    const { searchParams } = new URL(req.url);
    // Abandoned checkouts ("pending") stay out of the list unless asked for
    const filter = searchParams.get("all") === "1" ? {} : { status: { $ne: "pending" } };
    const client = searchParams.get("client");
    const order = searchParams.get("order");
    if (client && isObjectId(client)) filter.client = client;
    if (order && isObjectId(order)) filter.order = order;

    const payments = await Payment.find(filter)
      .populate({ path: "client", select: "name email company" })
      .populate({ path: "order", select: "orderNumber title price amountPaid" })
      .sort({ createdAt: -1 })
      .lean();
    return NextResponse.json({ success: true, data: payments });
  } catch (err) {
    return safeError(err, { context: "admin.payments.GET" });
  }
}

/* ================= RECORD A PAYMENT RECEIVED OUTSIDE STRIPE ================= */
export async function POST(req) {
  const auth = requireAuth(req, ["admin"]);
  if (!auth.ok) return auth.response;

  try {
    await dbConnect();
    const body = await req.json();
    if (!isObjectId(body.orderId)) return NextResponse.json({ success: false, error: "Select a project." }, { status: 400 });

    const order = await Order.findById(body.orderId);
    if (!order) return NextResponse.json({ success: false, error: "Project not found." }, { status: 404 });

    const amount = round2(body.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ success: false, error: "Enter a valid amount." }, { status: 400 });
    }
    if (typeof order.price === "number") {
      const open = round2(order.price - (order.amountPaid || 0));
      if (amount > open + 0.001) {
        return NextResponse.json({ success: false, error: `Only ${usd(Math.max(0, open))} is open on this project.` }, { status: 400 });
      }
    }
    const method = ["bank-transfer", "cash", "other"].includes(body.method) ? body.method : "bank-transfer";
    let paidAt = null;
    if (body.paidAt) {
      paidAt = new Date(body.paidAt);
      if (Number.isNaN(paidAt.getTime())) paidAt = null;
    }

    const result = await recordManualPayment({
      order,
      amount,
      method,
      reference: cleanString(body.reference, 120),
      note: cleanString(body.note, 1000),
      paidAt,
      by: auth.user?.email || "admin",
    });
    return NextResponse.json({ success: true, data: result.payment, message: `Payment recorded. Invoice ${result.payment.invoiceNumber} issued.` }, { status: 201 });
  } catch (err) {
    return safeError(err, { context: "admin.payments.POST" });
  }
}
