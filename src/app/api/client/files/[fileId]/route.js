import { NextResponse } from "next/server";
import ProjectFile from "@/models/projectFile";
import { requireClient, isObjectId } from "@/lib/clientAuth";
import { safeError } from "@/lib/security";
import { fileResponse, removeFile } from "@/lib/projectFiles";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const notFound = () => NextResponse.json({ success: false, error: "File not found" }, { status: 404 });

async function myFile(req, context) {
  const auth = await requireClient(req);
  if (!auth.ok) return { response: auth.response };
  const { fileId } = await context.params;
  if (!isObjectId(fileId)) return { response: notFound() };
  // Scoped to the logged-in client: nobody can reach another client's files
  const file = await ProjectFile.findOne({ _id: fileId, client: auth.client._id }).lean();
  if (!file) return { response: notFound() };
  return { file };
}

/* Download (?inline=1 previews PDFs / images in the browser) */
export async function GET(req, context) {
  try {
    const { file, response } = await myFile(req, context);
    if (response) return response;
    return fileResponse(file, { inline: req.nextUrl.searchParams.get("inline") === "1" });
  } catch (err) {
    return safeError(err, { context: "client.file.GET" });
  }
}

/* Clients can remove files they uploaded themselves */
export async function DELETE(req, context) {
  try {
    const { file, response } = await myFile(req, context);
    if (response) return response;
    if (file.uploadedBy !== "client") {
      return NextResponse.json({ success: false, error: "Only our team can remove files we shared." }, { status: 403 });
    }
    await removeFile(file, { by: "client" });
    return NextResponse.json({ success: true });
  } catch (err) {
    return safeError(err, { context: "client.file.DELETE" });
  }
}
