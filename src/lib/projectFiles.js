import mongoose from "mongoose";
import { Readable } from "stream";
import { NextResponse } from "next/server";
import ProjectFile from "@/models/projectFile";
import Order, { seriesKeyOf } from "@/models/order";
import Client from "@/models/client";
import { cleanString, escapeHtml } from "@/lib/security";
import { sendMail, brandedEmail } from "@/lib/mailer";

/* ============================================================
   Project documents: private files shared between a client and
   our team on one project. Stored in MongoDB GridFS so they are
   only reachable through the authenticated routes below.
   ============================================================ */

// Vercel rejects request bodies over ~4.5 MB; on our own server we allow more.
export const MAX_FILE_MB = process.env.VERCEL ? 4 : Number(process.env.PROJECT_FILE_MAX_MB) || 20;
const MAX_FILE_BYTES = MAX_FILE_MB * 1024 * 1024;
const MAX_FILES_PER_PROJECT = 300;

// Allowed extensions and the type we serve them with (never the browser's claim)
const TYPES = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  csv: "text/csv",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  odt: "application/vnd.oasis.opendocument.text",
  ods: "application/vnd.oasis.opendocument.spreadsheet",
  rtf: "application/rtf",
  txt: "text/plain",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
  heic: "image/heic",
  ai: "application/postscript",
  eps: "application/postscript",
  psd: "image/vnd.adobe.photoshop",
  fig: "application/octet-stream",
  zip: "application/zip",
  rar: "application/vnd.rar",
  "7z": "application/x-7z-compressed",
  mp4: "video/mp4",
  mov: "video/quicktime",
  mp3: "audio/mpeg",
};
export const ALLOWED_EXTENSIONS = Object.keys(TYPES);

function bucket() {
  return new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: "projectFiles" });
}

function cleanFileName(raw) {
  const base = String(raw || "file")
    .split(/[\\/]/)
    .pop()
    .replace(/[\u0000-\u001f\u007f"<>|*?:]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (base.length <= 150) return base || "file";
  const dot = base.lastIndexOf(".");
  const ext = dot > 0 ? base.slice(dot) : "";
  return base.slice(0, 150 - ext.length) + ext;
}

const bad = (error, status = 400) => NextResponse.json({ success: false, error }, { status });

/** Shape sent to the browser. */
export function publicFile(f, viewer) {
  return {
    _id: String(f._id),
    name: f.name,
    ext: f.ext,
    size: f.size,
    note: f.note || "",
    uploadedBy: f.uploadedBy,
    // Clients never see which staff account uploaded
    uploaderName: viewer === "client" && f.uploadedBy === "team" ? "Brand Marketing Hub" : f.uploaderName,
    createdAt: f.createdAt,
    seriesKey: f.seriesKey,
    order: f.order?._id
      ? { _id: String(f.order._id), orderNumber: f.order.orderNumber, title: f.order.title, cycle: f.order.cycle, engagement: f.order.engagement }
      : { _id: String(f.order) },
    canDelete: viewer === "team" || f.uploadedBy === "client",
  };
}

/**
 * Store an uploaded file on an order. `by` is "client" | "team".
 * Returns { ok, file } or { ok:false, response }.
 */
export async function saveUpload(req, order, { by, uploaderName, notify = true, baseUrl }) {
  let form;
  try {
    form = await req.formData();
  } catch {
    return { ok: false, response: bad(`The upload failed. Files can be up to ${MAX_FILE_MB} MB.`) };
  }
  const file = form.get("file");
  if (!file || typeof file === "string" || typeof file.arrayBuffer !== "function") {
    return { ok: false, response: bad("Choose a file to upload.") };
  }

  const name = cleanFileName(file.name);
  const ext = name.includes(".") ? name.split(".").pop().toLowerCase() : "";
  if (!TYPES[ext]) {
    return { ok: false, response: bad(`This file type isn't allowed. Allowed: ${ALLOWED_EXTENSIONS.join(", ")}.`) };
  }
  if (!file.size) return { ok: false, response: bad("This file is empty.") };
  if (file.size > MAX_FILE_BYTES) return { ok: false, response: bad(`"${name}" is larger than ${MAX_FILE_MB} MB.`) };

  const seriesKey = seriesKeyOf(order);
  if ((await ProjectFile.countDocuments({ seriesKey })) >= MAX_FILES_PER_PROJECT) {
    return { ok: false, response: bad("This project has reached its file limit. Please remove old files first.") };
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const contentType = TYPES[ext];
  const upload = bucket().openUploadStream(name, {
    metadata: { client: order.client, order: order._id, seriesKey, uploadedBy: by, contentType },
  });
  await new Promise((resolve, reject) => {
    upload.once("finish", resolve);
    upload.once("error", reject);
    upload.end(buffer);
  });

  let doc;
  try {
    doc = await ProjectFile.create({
      client: order.client,
      order: order._id,
      seriesKey,
      gridId: upload.id,
      name,
      ext,
      size: buffer.length,
      contentType,
      note: cleanString(form.get("note"), 300) || "",
      uploadedBy: by,
      uploaderName: cleanString(uploaderName, 120) || "",
    });
  } catch (err) {
    await bucket().delete(upload.id).catch(() => {});
    throw err;
  }

  // Shows on the project timeline for both sides
  await Order.updateOne(
    { _id: order._id },
    {
      $push: {
        updates: {
          kind: "file",
          by,
          status: order.status,
          progress: order.progress,
          message: `${by === "client" ? "Client shared" : "Our team shared"} a file: ${name}${doc.note ? ` (${doc.note})` : ""}`,
        },
      },
    }
  );

  if (notify) await notifyUpload(order, doc, baseUrl).catch((e) => console.error("[files.notify]", e?.message));
  return { ok: true, file: doc };
}

/** One email per uploader per project every 10 minutes (several files = one email). */
async function notifyUpload(order, doc, baseUrl) {
  const recent = await ProjectFile.countDocuments({
    seriesKey: doc.seriesKey,
    uploadedBy: doc.uploadedBy,
    _id: { $ne: doc._id },
    createdAt: { $gte: new Date(Date.now() - 10 * 60_000) },
  });
  if (recent > 0) return;

  const client = await Client.findById(order.client).select("name email").lean();
  if (!client) return;
  const fileLine = `<p style="background:#1f1f1f;padding:12px;border-radius:8px;">📎 <strong>${escapeHtml(doc.name)}</strong>${doc.note ? `<br/><span style="color:#aaa">${escapeHtml(doc.note)}</span>` : ""}</p>`;

  if (doc.uploadedBy === "client") {
    if (!process.env.EMAIL_TO) return;
    await sendMail({
      to: process.env.EMAIL_TO,
      subject: `New file from ${client.name} on ${order.orderNumber}`,
      html: brandedEmail({
        heading: "A client shared a file",
        bodyHtml: `<p><strong>${escapeHtml(client.name)}</strong> (${escapeHtml(client.email)}) shared a file on <strong>${escapeHtml(order.title)}</strong> (${order.orderNumber}).</p>${fileLine}`,
        cta: { label: "Open Client Orders", url: `${baseUrl}/admin` },
      }),
    });
  } else {
    await sendMail({
      to: client.email,
      subject: `New file on your project ${order.orderNumber}`,
      html: brandedEmail({
        heading: "We shared a file with you",
        bodyHtml: `<p>Hi ${escapeHtml(client.name)},</p><p>Our team shared a file on <strong>${escapeHtml(order.title)}</strong> (${order.orderNumber}).</p>${fileLine}<p>You can download it any time from your dashboard.</p>`,
        cta: { label: "View files", url: `${baseUrl}/account?tab=files` },
      }),
    });
  }
}

/** Stream a stored file back as a download. */
export function fileResponse(doc, { inline = false } = {}) {
  const stream = bucket().openDownloadStream(doc.gridId);
  const ascii = doc.name.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  const canInline = inline && /^(application\/pdf|image\/(jpeg|png|gif|webp))$/.test(doc.contentType);
  return new Response(Readable.toWeb(stream), {
    headers: {
      "Content-Type": doc.contentType || "application/octet-stream",
      "Content-Length": String(doc.size),
      "Content-Disposition": `${canInline ? "inline" : "attachment"}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(doc.name)}`,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox; default-src 'none'; img-src 'self'; style-src 'unsafe-inline'",
      "Cache-Control": "private, no-store",
    },
  });
}

/** Delete the index entry and the stored bytes; logs it on the project timeline. */
export async function removeFile(doc, { by }) {
  const gone = await ProjectFile.findOneAndDelete({ _id: doc._id });
  if (!gone) return false;
  await bucket().delete(gone.gridId).catch((e) => console.error("[files.delete]", e?.message));
  await Order.updateOne(
    { _id: gone.order },
    {
      $push: {
        updates: { kind: "file", by, message: `${by === "client" ? "Client removed" : "Our team removed"} a file: ${gone.name}` },
      },
    }
  );
  return true;
}
