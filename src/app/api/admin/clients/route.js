import { NextResponse } from "next/server";
import dbConnect from "@/lib/mongodb";
import Client from "@/models/client";
import Order from "@/models/order";
import { requireAuth } from "@/lib/apiAuth";
import { safeError } from "@/lib/security";

export const dynamic = "force-dynamic";

/* ================= ALL CLIENTS (admin) ================= */
export async function GET(req) {
  const auth = requireAuth(req, ["admin"]);
  if (!auth.ok) return auth.response;

  try {
    await dbConnect();
    const [clients, counts] = await Promise.all([
      Client.find().sort({ createdAt: -1 }).lean(),
      Order.aggregate([{ $group: { _id: "$client", total: { $sum: 1 } } }]),
    ]);
    const countMap = Object.fromEntries(counts.map((c) => [String(c._id), c.total]));

    const now = new Date();
    const data = clients.map((c) => {
      // Treat an expired temporary block as active in the list
      const expired = c.status === "blocked" && c.blockedUntil && new Date(c.blockedUntil) <= now;
      return {
        _id: c._id,
        name: c.name,
        email: c.email,
        phone: c.phone,
        company: c.company,
        status: expired ? "active" : c.status,
        blockedUntil: expired ? null : c.blockedUntil,
        blockReason: expired ? "" : c.blockReason,
        resetRequest: c.resetRequest || { status: "none" },
        lastLoginAt: c.lastLoginAt,
        createdAt: c.createdAt,
        orders: countMap[String(c._id)] || 0,
      };
    });

    return NextResponse.json({ success: true, data });
  } catch (err) {
    return safeError(err, { context: "admin.clients.GET" });
  }
}
