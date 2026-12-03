import { NextResponse } from "next/server";
import dbConnect from "@/lib/mongodb";
import { requireAuth } from "@/lib/apiAuth";
import { isObjectId } from "@/lib/clientAuth";
import { safeError, cleanString } from "@/lib/security";
import { approvePayment, rejectPayment } from "@/lib/payments";

export const dynamic = "force-dynamic";

/**
 *   { action: "approve", note? }  → status "paid", invoice issued, client e-mailed
 *   { action: "reject",  note? }  → Stripe refund, status "rejected", client e-mailed
 */
export async function PATCH(req, context) {
  const auth = requireAuth(req, ["admin"]);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    if (!isObjectId(id)) return NextResponse.json({ success: false, error: "Payment not found" }, { status: 404 });

    await dbConnect();
    const body = await req.json();
    const opts = { by: auth.user?.email || "admin", note: cleanString(body.note, 1000) };

    let result;
    if (body.action === "approve") result = await approvePayment(id, opts);
    else if (body.action === "reject") result = await rejectPayment(id, opts);
    else return NextResponse.json({ success: false, error: "Unknown action" }, { status: 400 });

    if (!result.ok) return NextResponse.json({ success: false, error: result.error }, { status: 400 });
    return NextResponse.json({
      success: true,
      data: result.payment,
      message:
        body.action === "approve"
          ? `Approved. Invoice ${result.payment.invoiceNumber} issued and the client was notified.`
          : `Payment rejected${result.payment.stripeRefundId ? " and refunded" : ""}. The client was notified.`,
    });
  } catch (err) {
    return safeError(err, { context: "admin.payments.PATCH" });
  }
}
