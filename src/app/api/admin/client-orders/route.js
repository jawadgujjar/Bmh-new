import { NextResponse } from "next/server";
import dbConnect from "@/lib/mongodb";
import Order from "@/models/order";
import "@/models/client"; // registers the model for populate()
import { requireAuth } from "@/lib/apiAuth";
import { safeError } from "@/lib/security";

export const dynamic = "force-dynamic";

/* ================= ALL CLIENT ORDERS (admin) ================= */
export async function GET(req) {
  const auth = requireAuth(req, ["admin"]);
  if (!auth.ok) return auth.response;

  try {
    await dbConnect();
    const orders = await Order.find()
      .populate({ path: "client", select: "name email phone company" })
      .sort({ createdAt: -1 })
      .lean();
    return NextResponse.json({ success: true, data: orders });
  } catch (err) {
    return safeError(err, { context: "admin.orders.GET" });
  }
}
