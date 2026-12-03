import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import dbConnect from "@/lib/mongodb";
import Client from "@/models/client";
import Order from "@/models/order";
import { requireAuth } from "@/lib/apiAuth";
import { safeError, cleanString, isEmail } from "@/lib/security";
import { generatePassword, credentialsEmail } from "@/lib/clientCredentials";
import { sendMail, siteUrlFrom } from "@/lib/mailer";

export const dynamic = "force-dynamic";

/* ================= ALL CLIENTS (admin) ================= */
export async function GET(req) {
  const auth = requireAuth(req, ["admin"]);
  if (!auth.ok) return auth.response;

  try {
    await dbConnect();
    const [clients, counts] = await Promise.all([
      Client.find().sort({ createdAt: -1 }).lean(),
      Order.aggregate([
        {
          $group: {
            _id: "$client",
            total: { $sum: 1 },
            active: { $sum: { $cond: [{ $in: ["$status", ["pending", "in-progress", "in-review", "on-hold"]] }, 1, 0] } },
            billed: { $sum: { $ifNull: ["$price", 0] } },
            paid: { $sum: { $ifNull: ["$amountPaid", 0] } },
          },
        },
      ]),
    ]);
    const countMap = Object.fromEntries(counts.map((c) => [String(c._id), c]));

    const now = new Date();
    const data = clients.map((c) => {
      // Treat an expired temporary block as active in the list
      const expired = c.status === "blocked" && c.blockedUntil && new Date(c.blockedUntil) <= now;
      return {
        _id: c._id,
        name: c.name,
        email: c.email,
        phone: c.phone,
        company: c.company,
        status: expired ? "active" : c.status,
        blockedUntil: expired ? null : c.blockedUntil,
        blockReason: expired ? "" : c.blockReason,
        resetRequest: c.resetRequest || { status: "none" },
        lastLoginAt: c.lastLoginAt,
        createdAt: c.createdAt,
        orders: countMap[String(c._id)]?.total || 0,
        activeOrders: countMap[String(c._id)]?.active || 0,
        billed: countMap[String(c._id)]?.billed || 0,
        paid: countMap[String(c._id)]?.paid || 0,
        createdByAdmin: !!c.createdByAdmin,
      };
    });

    return NextResponse.json({ success: true, data });
  } catch (err) {
    return safeError(err, { context: "admin.clients.GET" });
  }
}

/* ================= ADMIN CREATES A CLIENT ACCOUNT =================
   Generates a password, e-mails the login details to the client and
   returns the password once so the admin can also share it directly. */
export async function POST(req) {
  const auth = requireAuth(req, ["admin"]);
  if (!auth.ok) return auth.response;

  try {
    await dbConnect();
    const body = await req.json();
    const name = cleanString(body.name, 120);
    const email = cleanString(body.email, 254).toLowerCase();
    if (!name) return NextResponse.json({ success: false, error: "Name is required." }, { status: 400 });
    if (!isEmail(email)) return NextResponse.json({ success: false, error: "Enter a valid email." }, { status: 400 });
    if (await Client.exists({ email })) {
      return NextResponse.json({ success: false, error: "A client with this email already exists." }, { status: 409 });
    }

    const password = generatePassword();
    const client = await Client.create({
      name,
      email,
      phone: cleanString(body.phone, 40),
      company: cleanString(body.company, 160),
      password: await bcrypt.hash(password, 12),
      createdByAdmin: true,
    });

    const emailSent = body.sendEmail === false ? null : await sendMail(credentialsEmail({ client, password, isNew: true, baseUrl: siteUrlFrom(req) }));

    return NextResponse.json(
      {
        success: true,
        data: { _id: client._id, name: client.name, email: client.email },
        credentials: { email, password },
        emailSent,
        message: emailSent === false ? "Client created, but the email could not be sent. Share the login details manually." : "Client account created.",
      },
      { status: 201 }
    );
  } catch (err) {
    return safeError(err, { context: "admin.clients.POST" });
  }
}
