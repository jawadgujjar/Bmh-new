import { NextResponse } from "next/server";
import { requireClient, publicClient } from "@/lib/clientAuth";
import { safeError } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET(req) {
  try {
    const auth = await requireClient(req);
    if (!auth.ok) return auth.response;
    return NextResponse.json({ success: true, client: publicClient(auth.client) });
  } catch (err) {
    return safeError(err, { context: "client.me" });
  }
}
