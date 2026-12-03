import { NextResponse } from "next/server";
import Payment from "@/models/payment";
import Order from "@/models/order";
import { requireClient, isObjectId } from "@/lib/clientAuth";
import { safeError } from "@/lib/security";
import { buildInvoicePdf } from "@/lib/invoice";

export const dynamic = "force-dynamic";

/* ================= DOWNLOAD MY INVOICE (approved payments only) ================= */
export async function GET(req, context) {
  try {
    const auth = await requireClient(req);
    if (!auth.ok) return auth.response;

    const { id } = await context.params;
    if (!isObjectId(id)) return NextResponse.json({ success: false, error: "Not found" }, { status: 404 });

    const payment = await Payment.findOne({ _id: id, client: auth.client._id }).lean();
    if (!payment) return NextResponse.json({ success: false, error: "Not found" }, { status: 404 });
    if (payment.status !== "paid" || !payment.invoiceNumber) {
      return NextResponse.json({ success: false, error: "The invoice is available once the payment is approved." }, { status: 400 });
    }

    const order = await Order.findById(payment.order).lean();
    const bytes = await buildInvoicePdf({ payment, order, client: auth.client.toObject() });
    return new NextResponse(Buffer.from(bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${payment.invoiceNumber}.pdf"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    return safeError(err, { context: "client.invoice.GET" });
  }
}
