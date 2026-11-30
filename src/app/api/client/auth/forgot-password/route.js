import { NextResponse } from "next/server";
import dbConnect from "@/lib/mongodb";
import Client from "@/models/client";
import { rateLimit, safeError, cleanString, isEmail, escapeHtml } from "@/lib/security";
import { verifyCaptcha } from "@/lib/captcha";
import { sendMail, brandedEmail, siteUrlFrom } from "@/lib/mailer";

// Creates a reset REQUEST only. Nothing is e-mailed to the client until an
// admin approves it from the admin portal (Clients → Approve reset).
export async function POST(req) {
  const limited = rateLimit(req, { name: "client-forgot", limit: 5, windowMs: 15 * 60_000 });
  if (!limited.ok) return limited.response;

  // Same answer whether or not the email exists (no account enumeration)
  const done = NextResponse.json({
    success: true,
    message:
      "If an account exists for this email, your reset request has been sent to our team. Once approved, you will receive a reset link by email.",
  });

  try {
    const body = await req.json();

    const captcha = await verifyCaptcha(req, body.captchaToken);
    if (!captcha.ok) return captcha.response;

    const email = cleanString(body.email, 254).toLowerCase();
    if (!isEmail(email)) {
      return NextResponse.json({ success: false, error: "Please enter a valid email address." }, { status: 400 });
    }

    await dbConnect();
    const client = await Client.findOne({ email });
    if (!client || client.resetRequest?.status === "pending") return done;

    client.resetRequest = { status: "pending", requestedAt: new Date(), reviewedAt: null, origin: siteUrlFrom(req) };
    await client.save();

    if (process.env.EMAIL_TO) {
      await sendMail({
        to: process.env.EMAIL_TO,
        subject: `Password reset request: ${client.name}`,
        html: brandedEmail({
          heading: "Password reset approval needed",
          bodyHtml: `<p><strong>${escapeHtml(client.name)}</strong> (${escapeHtml(client.email)}) has requested a password reset.</p>
                     <p>Approve or reject it from the admin portal under <strong>Clients</strong>.</p>`,
          cta: { label: "Open Admin Portal", url: `${siteUrlFrom(req)}/admin` },
        }),
      });
    }

    return done;
  } catch (err) {
    return safeError(err, { context: "client.forgot" });
  }
}
