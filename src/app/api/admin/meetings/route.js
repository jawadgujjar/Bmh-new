import { NextResponse } from "next/server";
import dbConnect from "@/lib/mongodb";
import Meeting from "@/models/meeting";
import { requireAuth } from "@/lib/apiAuth";
import { safeError } from "@/lib/security";

export const dynamic = "force-dynamic";

/* All booked consultations, newest meeting time first. */
export async function GET(req) {
  const auth = requireAuth(req, ["admin"]);
  if (!auth.ok) return auth.response;

  try {
    await dbConnect();
    const data = await Meeting.find({}).sort({ startTime: -1 }).limit(2000).lean();
    return NextResponse.json({ success: true, data });
  } catch (err) {
    return safeError(err, { context: "admin.meetings.GET" });
  }
}
