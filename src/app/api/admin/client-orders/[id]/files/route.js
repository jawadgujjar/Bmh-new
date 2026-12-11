import { NextResponse } from "next/server";
import dbConnect from "@/lib/mongodb";
import Order, { seriesKeyOf } from "@/models/order";
import ProjectFile from "@/models/projectFile";
import { requireAuth } from "@/lib/apiAuth";
import { isObjectId } from "@/lib/clientAuth";
import { safeError } from "@/lib/security";
import { siteUrlFrom } from "@/lib/mailer";
import { saveUpload, publicFile, MAX_FILE_MB, ALLOWED_EXTENSIONS } from "@/lib/projectFiles";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const notFound = () => NextResponse.json({ success: false, error: "Order not found" }, { status: 404 });

/* Every file of this project (all months / rounds) */
export async function GET(req, context) {
  const auth = requireAuth(req, ["admin"]);
  if (!auth.ok) return auth.response;
  try {
    const { id } = await context.params;
    if (!isObjectId(id)) return notFound();
    await dbConnect();
    const order = await Order.findById(id).select("seriesId").lean();
    if (!order) return notFound();

    const files = await ProjectFile.find({ seriesKey: seriesKeyOf(order) })
      .sort({ createdAt: -1 })
      .populate({ path: "order", select: "orderNumber title cycle engagement" })
      .lean();
    return NextResponse.json({
      success: true,
      data: files.map((f) => publicFile(f, "team")),
      limits: { maxMb: MAX_FILE_MB, extensions: ALLOWED_EXTENSIONS },
    });
  } catch (err) {
    return safeError(err, { context: "admin.files.GET" });
  }
}

/* Share a file with the client (multipart: file, note?, notify?) */
export async function POST(req, context) {
  const auth = requireAuth(req, ["admin"]);
  if (!auth.ok) return auth.response;
  try {
    const { id } = await context.params;
    if (!isObjectId(id)) return notFound();
    await dbConnect();
    const order = await Order.findById(id);
    if (!order) return notFound();

    const notify = req.nextUrl.searchParams.get("notify") !== "0";
    const r = await saveUpload(req, order, {
      by: "team",
      uploaderName: auth.user?.email || "BMH team",
      notify,
      baseUrl: siteUrlFrom(req),
    });
    if (!r.ok) return r.response;
    return NextResponse.json({ success: true, data: publicFile(r.file, "team") });
  } catch (err) {
    return safeError(err, { context: "admin.files.POST", message: "The upload failed. Please try again." });
  }
}
