import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { usd, round2 } from "@/lib/money";

const ORANGE = rgb(1, 0.55, 0);
const DARK = rgb(0.08, 0.08, 0.08);
const GREY = rgb(0.42, 0.42, 0.42);
const LIGHT = rgb(0.93, 0.93, 0.93);
const GREEN = rgb(0.13, 0.6, 0.36);

const METHOD_LABEL = { stripe: "Card (Stripe)", "bank-transfer": "Bank transfer", cash: "Cash", other: "Other" };
const fmt = (d) => (d ? new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—");

// Standard PDF fonts only cover Latin-1; drop anything else so drawing never throws
const safe = (s) => String(s ?? "").replace(/[^\x20-\x7E\xA0-\xFF]/g, "");

function wrap(text, font, size, maxWidth) {
  const words = safe(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (font.widthOfTextAtSize(next, size) > maxWidth && line) {
      lines.push(line);
      line = w;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

/**
 * Builds the invoice PDF for an approved payment.
 * `payment`, `order` and `client` are plain objects.
 */
export async function buildInvoicePdf({ payment, order, client }) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Invoice ${payment.invoiceNumber}`);
  pdf.setAuthor("Brand Marketing Hub");
  const page = pdf.addPage([595.28, 841.89]); // A4
  const { width, height } = page.getSize();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const M = 50;

  const text = (s, x, y, { f = font, size = 10, color = DARK } = {}) => page.drawText(safe(s), { x, y, size, font: f, color });
  const right = (s, xRight, y, opts = {}) => {
    const f = opts.f || font;
    const size = opts.size || 10;
    text(s, xRight - f.widthOfTextAtSize(safe(s), size), y, opts);
  };

  // Header band
  page.drawRectangle({ x: 0, y: height - 120, width, height: 120, color: DARK });
  page.drawRectangle({ x: 0, y: height - 124, width, height: 4, color: ORANGE });
  text("BRAND MARKETING HUB", M, height - 62, { f: bold, size: 18, color: rgb(1, 1, 1) });
  text("brandmarketinghub.com  ·  hello@brandmarketinghub.com  ·  +1 (813) 214-0535", M, height - 82, { size: 8.5, color: rgb(0.75, 0.75, 0.75) });
  right("INVOICE", width - M, height - 62, { f: bold, size: 22, color: ORANGE });
  right(payment.invoiceNumber, width - M, height - 82, { size: 10, color: rgb(1, 1, 1) });

  // PAID stamp
  const stampW = 92;
  page.drawRectangle({ x: width - M - stampW, y: height - 178, width: stampW, height: 30, borderColor: GREEN, borderWidth: 2, color: rgb(0.92, 0.98, 0.94) });
  text("PAID", width - M - stampW + 28, height - 168, { f: bold, size: 16, color: GREEN });

  // Bill to / details
  let y = height - 165;
  text("BILLED TO", M, y, { f: bold, size: 8.5, color: GREY });
  y -= 16;
  text(client?.name || "—", M, y, { f: bold, size: 12 });
  for (const line of [client?.company, client?.email, client?.phone].filter(Boolean)) {
    y -= 14;
    text(line, M, y, { size: 10, color: GREY });
  }

  let dy = height - 210;
  const detail = (label, value) => {
    text(label, 330, dy, { size: 9, color: GREY });
    right(value, width - M, dy, { f: bold, size: 9.5 });
    dy -= 16;
  };
  detail("Invoice date", fmt(payment.invoicedAt || payment.reviewedAt));
  detail("Payment date", fmt(payment.paidAt));
  detail("Payment method", `${METHOD_LABEL[payment.method] || payment.method}${payment.cardLast4 ? ` ···· ${payment.cardLast4}` : ""}`);
  detail("Order number", order?.orderNumber || "—");
  if (payment.reference) detail("Reference", payment.reference);

  // Line items table
  y = Math.min(y, dy) - 30;
  page.drawRectangle({ x: M, y: y - 6, width: width - 2 * M, height: 24, color: LIGHT });
  text("DESCRIPTION", M + 10, y + 2, { f: bold, size: 8.5, color: GREY });
  right("AMOUNT", width - M - 10, y + 2, { f: bold, size: 8.5, color: GREY });
  y -= 30;

  const descLines = wrap(`${order?.title || "Project"}`, bold, 11, 330);
  descLines.forEach((l, i) => text(l, M + 10, y - i * 14, { f: bold, size: 11 }));
  right(usd(payment.amount), width - M - 10, y, { f: bold, size: 11 });
  y -= descLines.length * 14;
  text(safe(order?.service?.name || ""), M + 10, y, { size: 9.5, color: GREY });
  y -= 13;

  if (order?.engagement === "monthly" && order?.period?.start) {
    text(`Monthly service · Month ${order.cycle || 1}: ${fmt(order.period.start)} - ${fmt(order.period.end)}`, M + 10, y, { size: 9.5, color: GREY });
    y -= 13;
  } else if ((order?.cycle || 1) > 1) {
    text(`Round ${order.cycle} of this project`, M + 10, y, { size: 9.5, color: GREY });
    y -= 13;
  }
  const p = order?.pricing || {};
  if (p.type === "hourly" && typeof p.hourlyRate === "number") {
    text(`Hourly: ${p.hours ?? 0} h × ${usd(p.hourlyRate)}/h`, M + 10, y, { size: 9.5, color: GREY });
    y -= 13;
  }
  const isFull = typeof order?.price === "number" && Math.abs(order.price - payment.amount) < 0.01;
  text(isFull ? "Full payment" : "Partial payment towards the project total", M + 10, y, { size: 9.5, color: GREY });
  y -= 18;
  page.drawLine({ start: { x: M, y }, end: { x: width - M, y }, thickness: 0.8, color: LIGHT });

  // Totals
  y -= 24;
  const total = (label, value, strong = false) => {
    text(label, 330, y, { f: strong ? bold : font, size: strong ? 12 : 10, color: strong ? DARK : GREY });
    right(value, width - M - 10, y, { f: bold, size: strong ? 13 : 10, color: strong ? ORANGE : DARK });
    y -= strong ? 24 : 18;
  };
  total("Amount paid", usd(payment.amount), true);
  if (typeof order?.price === "number") {
    total("Project total", usd(order.price));
    total("Paid to date", usd(order.amountPaid || 0));
    total("Balance remaining", usd(Math.max(0, round2(order.price - (order.amountPaid || 0)))));
  }

  // Footer
  page.drawLine({ start: { x: M, y: 90 }, end: { x: width - M, y: 90 }, thickness: 0.8, color: LIGHT });
  text("Thank you for your business!", M, 70, { f: bold, size: 11, color: ORANGE });
  text("Questions about this invoice? Email hello@brandmarketinghub.com and quote the invoice number.", M, 54, { size: 8.5, color: GREY });

  return pdf.save();
}
