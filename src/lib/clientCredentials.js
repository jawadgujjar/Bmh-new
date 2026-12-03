import crypto from "crypto";
import { brandedEmail, SITE_URL } from "@/lib/mailer";
import { escapeHtml } from "@/lib/security";

// No look-alike characters (0/O, 1/l/I)
const LETTERS = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";
const DIGITS = "23456789";

/** 12-character password with letters and digits (meets the portal's rules). */
export function generatePassword(length = 12) {
  const all = LETTERS + DIGITS;
  const chars = [LETTERS[crypto.randomInt(LETTERS.length)], DIGITS[crypto.randomInt(DIGITS.length)]];
  while (chars.length < length) chars.push(all[crypto.randomInt(all.length)]);
  // Fisher–Yates shuffle
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

/** E-mail with the client-portal login details. */
export function credentialsEmail({ client, password, isNew, baseUrl = SITE_URL }) {
  return {
    to: client.email,
    subject: isNew ? "Your Brand Marketing Hub client portal account" : "Your new Brand Marketing Hub password",
    html: brandedEmail({
      heading: isNew ? `Welcome, ${client.name}!` : "Your password has been reset",
      bodyHtml: `<p>Hi ${escapeHtml(client.name)},</p>
                 <p>${isNew ? "We've created your client portal account. From your dashboard you can track your projects, see pricing, pay online and download invoices." : "Our team has set a new password for your client portal account."}</p>
                 <div style="background:#1f1f1f;border:1px solid rgba(255,165,0,0.25);padding:16px 20px;border-radius:10px;margin:20px 0;">
                   <p style="margin:0 0 8px;"><span style="color:#999;">Login email:</span> <strong>${escapeHtml(client.email)}</strong></p>
                   <p style="margin:0;"><span style="color:#999;">Password:</span> <strong style="font-family:monospace;font-size:16px;color:#ffa500;letter-spacing:1px;">${escapeHtml(password)}</strong></p>
                 </div>
                 <p style="color:#999;font-size:13px;">For your security, please change this password after you log in (Profile &amp; Security).</p>`,
      cta: { label: "Log In to Your Dashboard", url: `${baseUrl}/account/login` },
    }),
  };
}
