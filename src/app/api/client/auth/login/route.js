import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import dbConnect from "@/lib/mongodb";
import Client from "@/models/client";
import { rateLimit, safeError, cleanString } from "@/lib/security";
import { verifyCaptcha } from "@/lib/captcha";
import { setClientSession, publicClient, isBlocked, blockedMessage } from "@/lib/clientAuth";

// Compared against when the email is unknown, so response time doesn't
// reveal which emails have accounts.
const DUMMY_HASH = bcrypt.hashSync("bmh-unused-dummy-password", 12);

export async function POST(req) {
  const limited = rateLimit(req, { name: "client-login", limit: 10, windowMs: 15 * 60_000 });
  if (!limited.ok) return limited.response;

  try {
    const body = await req.json();

    const captcha = await verifyCaptcha(req, body.captchaToken);
    if (!captcha.ok) return captcha.response;

    const email = cleanString(body.email, 254).toLowerCase();
    const password = typeof body.password === "string" ? body.password : "";
    if (!email || !password) {
      return NextResponse.json({ success: false, error: "Email and password are required." }, { status: 400 });
    }

    await dbConnect();
    const client = await Client.findOne({ email }).select("+password");

    const match = await bcrypt.compare(password, client?.password || DUMMY_HASH);
    if (!client || !match) {
      return NextResponse.json({ success: false, error: "Invalid email or password." }, { status: 401 });
    }

    if (await isBlocked(client)) {
      return NextResponse.json({ success: false, error: blockedMessage(client), blocked: true }, { status: 403 });
    }

    client.lastLoginAt = new Date();
    await client.save();

    const response = NextResponse.json({ success: true, client: publicClient(client) });
    return setClientSession(response, client);
  } catch (err) {
    return safeError(err, { context: "client.login" });
  }
}
