import { NextResponse } from "next/server";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import dbConnect from "@/lib/mongodb";
import Client from "@/models/client";
import { requireAuth } from "@/lib/apiAuth";
import { isObjectId } from "@/lib/clientAuth";
import { safeError, cleanString, escapeHtml } from "@/lib/security";
import { sendMail, brandedEmail, siteUrlFrom, isAllowedOrigin } from "@/lib/mailer";
import { generatePassword, credentialsEmail } from "@/lib/clientCredentials";

const RESET_LINK_HOURS = 24;

/**
 * Admin actions on one client:
 *   { action: "block", until: ISO date | null (permanent), reason }
 *   { action: "unblock" }
 *   { action: "approve-reset" }  → e-mails a one-time reset link
 *   { action: "reject-reset" }
 *   { action: "new-password", sendEmail? }  → generates a password, signs the
 *                                              client out everywhere, e-mails it
 *   { action: "update", name, phone, company }
 */
export async function PATCH(req, context) {
  const auth = requireAuth(req, ["admin"]);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    if (!isObjectId(id)) return NextResponse.json({ success: false, error: "Client not found" }, { status: 404 });

    await dbConnect();
    const client = await Client.findById(id);
    if (!client) return NextResponse.json({ success: false, error: "Client not found" }, { status: 404 });

    const body = await req.json();

    switch (body.action) {
      case "block": {
        let until = null;
        if (body.until) {
          until = new Date(body.until);
          if (Number.isNaN(until.getTime()) || until <= new Date()) {
            return NextResponse.json({ success: false, error: "Block end date must be in the future." }, { status: 400 });
          }
        }
        client.status = "blocked";
        client.blockedUntil = until;
        client.blockReason = cleanString(body.reason, 500);
        client.tokenVersion = (client.tokenVersion || 0) + 1; // force logout now
        await client.save();
        return NextResponse.json({ success: true, message: until ? "Client blocked temporarily." : "Client blocked." });
      }

      case "unblock": {
        client.status = "active";
        client.blockedUntil = null;
        client.blockReason = "";
        await client.save();
        return NextResponse.json({ success: true, message: "Client unblocked." });
      }

      case "approve-reset": {
        if (client.resetRequest?.status !== "pending") {
          return NextResponse.json({ success: false, error: "There is no pending reset request." }, { status: 400 });
        }
        const token = crypto.randomBytes(32).toString("hex");
        client.resetTokenHash = crypto.createHash("sha256").update(token).digest("hex");
        client.resetTokenExpires = new Date(Date.now() + RESET_LINK_HOURS * 60 * 60 * 1000);
        // Link opens on the site the client asked from (localhost / domain / Vercel)
        const linkBase = isAllowedOrigin(client.resetRequest.origin) ? client.resetRequest.origin : siteUrlFrom(req);
        client.resetRequest = { status: "approved", requestedAt: client.resetRequest.requestedAt, reviewedAt: new Date(), origin: client.resetRequest.origin };
        await client.save();

        const sent = await sendMail({
          to: client.email,
          subject: "Reset your Brand Marketing Hub password",
          html: brandedEmail({
            heading: "Your password reset is approved",
            bodyHtml: `<p>Hi ${escapeHtml(client.name)},</p>
                       <p>Your request to reset your password has been approved. Click the button below to choose a new password.</p>
                       <p style="color:#999;font-size:13px;">This link works once and expires in ${RESET_LINK_HOURS} hours. If you did not request this, you can ignore this email.</p>`,
            cta: { label: "Reset Password", url: `${linkBase}/account/reset-password?token=${token}` },
          }),
        });

        return NextResponse.json({
          success: true,
          emailSent: sent,
          message: sent ? "Approved. Reset link emailed to the client." : "Approved, but the email could not be sent. Check the mail settings.",
        });
      }

      case "reject-reset": {
        client.resetRequest = { status: "rejected", requestedAt: client.resetRequest?.requestedAt || null, reviewedAt: new Date() };
        await client.save();
        return NextResponse.json({ success: true, message: "Reset request rejected." });
      }

      case "new-password": {
        const password = generatePassword();
        client.password = await bcrypt.hash(password, 12);
        client.tokenVersion = (client.tokenVersion || 0) + 1; // sign out old sessions
        if (client.resetRequest?.status === "pending") {
          client.resetRequest = { status: "approved", requestedAt: client.resetRequest.requestedAt, reviewedAt: new Date() };
        }
        await client.save();
        const emailSent = body.sendEmail === false ? null : await sendMail(credentialsEmail({ client, password, isNew: false, baseUrl: siteUrlFrom(req) }));
        return NextResponse.json({
          success: true,
          credentials: { email: client.email, password },
          emailSent,
          message: emailSent === false ? "New password generated, but the email could not be sent. Share it manually." : "New password generated.",
        });
      }

      case "update": {
        const name = cleanString(body.name, 120);
        if (!name) return NextResponse.json({ success: false, error: "Name is required." }, { status: 400 });
        client.name = name;
        client.phone = cleanString(body.phone, 40);
        client.company = cleanString(body.company, 160);
        await client.save();
        return NextResponse.json({ success: true, message: "Client details saved." });
      }

      default:
        return NextResponse.json({ success: false, error: "Unknown action" }, { status: 400 });
    }
  } catch (err) {
    return safeError(err, { context: "admin.clients.PATCH" });
  }
}
