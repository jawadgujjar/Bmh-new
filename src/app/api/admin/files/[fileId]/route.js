import { NextResponse } from "next/server";
import dbConnect from "@/lib/mongodb";
import ProjectFile from "@/models/projectFile";
import { requireAuth } from "@/lib/apiAuth";
import { isObjectId } from "@/lib/clientAuth";
import { safeError } from "@/lib/security";
import { fileResponse, removeFile } from "@/lib/projectFiles";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const notFound = () => NextResponse.json({ success: false, error: "File not found" }, { status: 404 });

async function load(req, context) {
  const auth = requireAuth(req, ["admin"]);
  if (!auth.ok) return { response: auth.response };
  const { fileId } = await context.params;
  if (!isObjectId(fileId)) return { response: notFound() };
  await dbConnect();
  const file = await ProjectFile.findById(fileId).lean();
  if (!file) return { response: notFound() };
  return { file };
}

export async function GET(req, context) {
  try {
    const { file, response } = await load(req, context);
    if (response) return response;
    return fileResponse(file, { inline: req.nextUrl.searchParams.get("inline") === "1" });
  } catch (err) {
    return safeError(err, { context: "admin.file.GET" });
  }
}

/* Admins can remove any file (the client's or ours) */
export async function DELETE(req, context) {
  try {
    const { file, response } = await load(req, context);
    if (response) return response;
    await removeFile(file, { by: "team" });
    return NextResponse.json({ success: true });
  } catch (err) {
    return safeError(err, { context: "admin.file.DELETE" });
  }
}
