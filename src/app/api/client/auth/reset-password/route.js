import { NextResponse } from "next/server";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import dbConnect from "@/lib/mongodb";
import Client from "@/models/client";
import { rateLimit, safeError } from "@/lib/security";
import { passwordProblem } from "@/lib/clientAuth";

export async function POST(req) {
  const limited = rateLimit(req, { name: "client-reset", limit: 10, windowMs: 15 * 60_000 });
  if (!limited.ok) return limited.response;

  try {
    const { token, password } = await req.json();

    if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) {
      return NextResponse.json({ success: false, error: "This reset link is invalid or has expired." }, { status: 400 });
    }
    const pwError = passwordProblem(password);
    if (pwError) return NextResponse.json({ success: false, error: pwError }, { status: 400 });

    await dbConnect();
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const client = await Client.findOne({
      resetTokenHash: tokenHash,
      resetTokenExpires: { $gt: new Date() },
    }).select("+resetTokenHash +resetTokenExpires");

    if (!client) {
      return NextResponse.json({ success: false, error: "This reset link is invalid or has expired." }, { status: 400 });
    }

    client.password = await bcrypt.hash(password, 12);
    client.resetTokenHash = null;
    client.resetTokenExpires = null;
    client.resetRequest = { status: "none", requestedAt: null, reviewedAt: client.resetRequest?.reviewedAt || null };
    client.tokenVersion = (client.tokenVersion || 0) + 1; // log out everywhere
    await client.save();

    return NextResponse.json({ success: true, message: "Your password has been updated. You can now log in." });
  } catch (err) {
    return safeError(err, { context: "client.reset" });
  }
}
