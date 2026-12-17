import { NextResponse } from "next/server";
import dbConnect from "@/lib/mongodb";
import AdminSeen from "@/models/adminSeen";
import Client from "@/models/client";
import Order from "@/models/order";
import Payment from "@/models/payment";
import GetaQuote from "@/models/getaquote";
import CallToActionQuote from "@/models/calltoactionquote";
import Contact from "@/models/contactus";
import Newsletter from "@/models/newsletter";
import Meeting from "@/models/meeting";
import { requireAuth } from "@/lib/apiAuth";
import { safeError } from "@/lib/security";

export const dynamic = "force-dynamic";

// Sidebar section id → how to count what's new since `since`
const SECTIONS = {
  clients: async (since) =>
    (await Client.countDocuments({ createdAt: { $gt: since } })) +
    (await Client.countDocuments({ "resetRequest.status": "pending", "resetRequest.requestedAt": { $gt: since } })),
  "client-orders": (since) => Order.countDocuments({ createdAt: { $gt: since } }),
  getaquote: (since) => GetaQuote.countDocuments({ createdAt: { $gt: since } }),
  calltoactionquote: (since) => CallToActionQuote.countDocuments({ createdAt: { $gt: since } }),
  contactus: (since) => Contact.countDocuments({ createdAt: { $gt: since } }),
  newsletter: (since) => Newsletter.countDocuments({ createdAt: { $gt: since } }),
  // Consultations booked from the website since Meetings was last opened
  meetings: (since) => Meeting.countDocuments({ createdAt: { $gt: since } }),
  // Payments received (waiting for approval) since the section was last opened
  payments: (since) => Payment.countDocuments({ status: "review", paidAt: { $gt: since } }),
};

/* ================= UNSEEN COUNTS ================= */
export async function GET(req) {
  const auth = requireAuth(req, ["admin"]);
  if (!auth.ok) return auth.response;

  try {
    await dbConnect();
    const keys = Object.keys(SECTIONS);
    const seenDocs = await AdminSeen.find({ key: { $in: keys } }).lean();
    const seen = Object.fromEntries(seenDocs.map((d) => [d.key, d.seenAt]));

    // First run: start counting from now instead of flagging every old lead
    const missing = keys.filter((k) => !seen[k]);
    if (missing.length) {
      const now = new Date();
      await AdminSeen.bulkWrite(
        missing.map((key) => ({
          updateOne: { filter: { key }, update: { $setOnInsert: { key, seenAt: now } }, upsert: true },
        }))
      );
      missing.forEach((k) => (seen[k] = now));
    }

    const counts = {};
    await Promise.all(keys.map(async (k) => (counts[k] = await SECTIONS[k](seen[k]))));

    return NextResponse.json({ success: true, data: counts });
  } catch (err) {
    return safeError(err, { context: "admin.notifications.GET" });
  }
}

/* ================= MARK A SECTION AS SEEN ================= */
export async function POST(req) {
  const auth = requireAuth(req, ["admin"]);
  if (!auth.ok) return auth.response;

  try {
    const { section } = await req.json();
    if (!Object.hasOwn(SECTIONS, section)) {
      return NextResponse.json({ success: false, error: "Unknown section" }, { status: 400 });
    }
    await dbConnect();
    await AdminSeen.updateOne({ key: section }, { $set: { seenAt: new Date() } }, { upsert: true });
    return NextResponse.json({ success: true });
  } catch (err) {
    return safeError(err, { context: "admin.notifications.POST" });
  }
}
