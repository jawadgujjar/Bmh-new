import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import dbConnect from "@/lib/mongodb";
import Client from "@/models/client";
import { rateLimit, safeError, cleanString, isEmail } from "@/lib/security";
import { verifyCaptcha } from "@/lib/captcha";
import { setClientSession, publicClient, passwordProblem } from "@/lib/clientAuth";

export async function POST(req) {
  const limited = rateLimit(req, { name: "client-signup", limit: 5, windowMs: 15 * 60_000 });
  if (!limited.ok) return limited.response;

  try {
    const body = await req.json();

    const captcha = await verifyCaptcha(req, body.captchaToken);
    if (!captcha.ok) return captcha.response;

    const name = cleanString(body.name, 120);
    const email = cleanString(body.email, 254).toLowerCase();
    const phone = cleanString(body.phone, 40);
    const company = cleanString(body.company, 160);
    const password = typeof body.password === "string" ? body.password : "";

    if (!name || !email || !password) {
      return NextResponse.json({ success: false, error: "Name, email and password are required." }, { status: 400 });
    }
    if (!isEmail(email)) {
      return NextResponse.json({ success: false, error: "Please enter a valid email address." }, { status: 400 });
    }
    const pwError = passwordProblem(password);
    if (pwError) return NextResponse.json({ success: false, error: pwError }, { status: 400 });

    await dbConnect();

    if (await Client.exists({ email })) {
      return NextResponse.json(
        { success: false, error: "An account with this email already exists. Please log in instead." },
        { status: 409 }
      );
    }

    const client = await Client.create({
      name,
      email,
      phone,
      company,
      password: await bcrypt.hash(password, 12),
      lastLoginAt: new Date(),
    });

    const response = NextResponse.json({ success: true, client: publicClient(client) }, { status: 201 });
    return setClientSession(response, client);
  } catch (err) {
    if (err?.code === 11000) {
      return NextResponse.json(
        { success: false, error: "An account with this email already exists. Please log in instead." },
        { status: 409 }
      );
    }
    return safeError(err, { context: "client.signup" });
  }
}
