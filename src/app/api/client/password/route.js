import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import Client from "@/models/client";
import { requireClient, passwordProblem, setClientSession } from "@/lib/clientAuth";
import { safeError, rateLimit } from "@/lib/security";

/* ================= CHANGE PASSWORD (logged in) ================= */
export async function POST(req) {
  const limited = rateLimit(req, { name: "client-password", limit: 5, windowMs: 15 * 60_000 });
  if (!limited.ok) return limited.response;

  try {
    const auth = await requireClient(req);
    if (!auth.ok) return auth.response;

    const { currentPassword, newPassword } = await req.json();
    const pwError = passwordProblem(newPassword);
    if (pwError) return NextResponse.json({ success: false, error: pwError }, { status: 400 });

    const client = await Client.findById(auth.client._id).select("+password");
    const match = typeof currentPassword === "string" && (await bcrypt.compare(currentPassword, client.password));
    if (!match) {
      return NextResponse.json({ success: false, error: "Your current password is incorrect." }, { status: 400 });
    }

    client.password = await bcrypt.hash(newPassword, 12);
    client.tokenVersion = (client.tokenVersion || 0) + 1; // signs out other devices
    await client.save();

    // Keep this device signed in with a fresh session
    return setClientSession(NextResponse.json({ success: true, message: "Password updated." }), client);
  } catch (err) {
    return safeError(err, { context: "client.password" });
  }
}
