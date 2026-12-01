import nodemailer from "nodemailer";
import { escapeHtml } from "@/lib/security";

export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://brandmarketinghub.com";

// Sites the e-mailed links may point to. Extra ones can be added with a
// comma-separated SITE_ORIGINS env var. Anything else falls back to SITE_URL,
// so a forged Origin header can never send a reset token to another domain.
const ALLOWED_ORIGINS = new Set(
  [
    SITE_URL,
    "https://brandmarketinghub.com",
    "https://www.brandmarketinghub.com",
    "https://bmh-new.vercel.app",
    ...(process.env.SITE_ORIGINS || "").split(","),
  ]
    .map((o) => o.trim().replace(/\/+$/, ""))
    .filter(Boolean)
);

export function isAllowedOrigin(origin) {
  if (typeof origin !== "string") return false;
  if (ALLOWED_ORIGINS.has(origin)) return true;
  // Local development on any port
  return /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/.test(origin);
}

/**
 * Base URL of the site this request came from (localhost, the live domain or
 * Vercel), so e-mailed links open on the same deployment.
 */
export function siteUrlFrom(req) {
  const origin = req.headers.get("origin");
  return isAllowedOrigin(origin) ? origin : SITE_URL;
}

let transporter = null;
function getTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      service: "gmail",
      auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS },
    });
  }
  return transporter;
}

/**
 * Branded BMH e-mail layout. `bodyHtml` must already be escaped;
 * `cta` is an optional { label, url } button.
 */
export function brandedEmail({ heading, bodyHtml, cta }) {
  const button = cta
    ? `<p style="text-align:center;margin:32px 0;">
         <a href="${escapeHtml(cta.url)}" style="background:linear-gradient(135deg,#ffa500,#ff6b00);color:#fff;text-decoration:none;font-weight:700;padding:14px 32px;border-radius:30px;display:inline-block;">${escapeHtml(cta.label)}</a>
       </p>`
    : "";
  return `
  <div style="background:#0a0a0a;padding:32px 12px;font-family:Arial,Helvetica,sans-serif;">
    <div style="max-width:560px;margin:0 auto;background:#141414;border:1px solid rgba(255,165,0,0.25);border-radius:16px;overflow:hidden;">
      <div style="padding:24px 32px;border-bottom:1px solid rgba(255,255,255,0.08);">
        <span style="color:#ffa500;font-weight:700;font-size:18px;letter-spacing:1px;">BRAND MARKETING HUB</span>
      </div>
      <div style="padding:32px;color:#e5e5e5;font-size:15px;line-height:1.6;">
        <h2 style="color:#fff;margin:0 0 16px;font-size:22px;">${escapeHtml(heading)}</h2>
        ${bodyHtml}
        ${button}
      </div>
      <div style="padding:16px 32px;border-top:1px solid rgba(255,255,255,0.08);color:#777;font-size:12px;">
        © ${new Date().getFullYear()} Brand Marketing Hub · <a href="${SITE_URL}" style="color:#ffa500;">${SITE_URL.replace(/^https?:\/\//, "")}</a>
      </div>
    </div>
  </div>`;
}

/** Sends an e-mail; never throws (returns false on failure). */
export async function sendMail({ to, subject, html }) {
  try {
    await getTransporter().sendMail({
      from: `"Brand Marketing Hub" <${process.env.EMAIL_USER}>`,
      to,
      subject,
      html,
    });
    return true;
  } catch (err) {
    console.error("[mailer] send failed", err?.message || err);
    return false;
  }
}
