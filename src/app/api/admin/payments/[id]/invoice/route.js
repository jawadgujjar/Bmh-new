import { NextResponse } from "next/server";
import dbConnect from "@/lib/mongodb";
import Payment from "@/models/payment";
import Order from "@/models/order";
import Client from "@/models/client";
import { requireAuth } from "@/lib/apiAuth";
import { isObjectId } from "@/lib/clientAuth";
import { safeError } from "@/lib/security";
import { buildInvoicePdf } from "@/lib/invoice";

export const dynamic = "force-dynamic";

/* ================= DOWNLOAD AN INVOICE (admin) ================= */
export async function GET(req, context) {
  const auth = requireAuth(req, ["admin"]);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    if (!isObjectId(id)) return NextResponse.json({ success: false, error: "Not found" }, { status: 404 });

    await dbConnect();
    const payment = await Payment.findById(id).lean();
    if (!payment || payment.status !== "paid" || !payment.invoiceNumber) {
      return NextResponse.json({ success: false, error: "No invoice for this payment." }, { status: 404 });
    }
    const [order, client] = await Promise.all([Order.findById(payment.order).lean(), Client.findById(payment.client).lean()]);
    const bytes = await buildInvoicePdf({ payment, order, client });
    return new NextResponse(Buffer.from(bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${payment.invoiceNumber}.pdf"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    return safeError(err, { context: "admin.invoice.GET" });
  }
}
