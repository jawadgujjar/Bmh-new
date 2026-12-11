import { NextResponse } from "next/server";
import ProjectFile from "@/models/projectFile";
import { requireClient } from "@/lib/clientAuth";
import { safeError } from "@/lib/security";
import { publicFile, MAX_FILE_MB, ALLOWED_EXTENSIONS } from "@/lib/projectFiles";

export const dynamic = "force-dynamic";

/* All files on my projects (newest first) */
export async function GET(req) {
  try {
    const auth = await requireClient(req);
    if (!auth.ok) return auth.response;

    const files = await ProjectFile.find({ client: auth.client._id })
      .sort({ createdAt: -1 })
      .populate({ path: "order", select: "orderNumber title cycle engagement" })
      .lean();
    return NextResponse.json({
      success: true,
      data: files.map((f) => publicFile(f, "client")),
      limits: { maxMb: MAX_FILE_MB, extensions: ALLOWED_EXTENSIONS },
    });
  } catch (err) {
    return safeError(err, { context: "client.files.GET" });
  }
}
