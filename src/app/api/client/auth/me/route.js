import { NextResponse } from "next/server";
import { requireClient, publicClient, setClientSession } from "@/lib/clientAuth";
import { safeError } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET(req) {
  try {
    const auth = await requireClient(req);
    if (!auth.ok) return auth.response;
    // Activity in the portal calls this: renew the idle window (login time is kept)
    return setClientSession(NextResponse.json({ success: true, client: publicClient(auth.client) }), auth.client, {
      loginAt: auth.session.auth,
    });
  } catch (err) {
    return safeError(err, { context: "client.me" });
  }
}
