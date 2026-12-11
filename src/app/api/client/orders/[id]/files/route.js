import { NextResponse } from "next/server";
import Order from "@/models/order";
import { requireClient, isObjectId } from "@/lib/clientAuth";
import { safeError, rateLimit } from "@/lib/security";
import { siteUrlFrom } from "@/lib/mailer";
import { saveUpload, publicFile } from "@/lib/projectFiles";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/* Upload a file to one of my projects (multipart: file, note?) */
export async function POST(req, context) {
  const limited = rateLimit(req, { name: "client-file-upload", limit: 60, windowMs: 10 * 60_000 });
  if (!limited.ok) return limited.response;

  try {
    const auth = await requireClient(req);
    if (!auth.ok) return auth.response;

    const { id } = await context.params;
    if (!isObjectId(id)) return NextResponse.json({ success: false, error: "Project not found" }, { status: 404 });

    // Scoped to the logged-in client
    const order = await Order.findOne({ _id: id, client: auth.client._id });
    if (!order) return NextResponse.json({ success: false, error: "Project not found" }, { status: 404 });

    const r = await saveUpload(req, order, { by: "client", uploaderName: auth.client.name, baseUrl: siteUrlFrom(req) });
    if (!r.ok) return r.response;
    return NextResponse.json({ success: true, data: publicFile(r.file, "client") });
  } catch (err) {
    return safeError(err, { context: "client.files.POST", message: "The upload failed. Please try again." });
  }
}
