import { NextResponse } from "next/server";
import { requireClient, publicClient } from "@/lib/clientAuth";
import { safeError, cleanString } from "@/lib/security";

/* ================= UPDATE OWN PROFILE ================= */
export async function PATCH(req) {
  try {
    const auth = await requireClient(req);
    if (!auth.ok) return auth.response;

    const body = await req.json();
    const name = cleanString(body.name, 120);
    if (!name) return NextResponse.json({ success: false, error: "Name is required." }, { status: 400 });

    // Email is the login identity, so it is not editable here
    auth.client.name = name;
    auth.client.phone = cleanString(body.phone, 40);
    auth.client.company = cleanString(body.company, 160);
    await auth.client.save();

    return NextResponse.json({ success: true, client: publicClient(auth.client) });
  } catch (err) {
    return safeError(err, { context: "client.profile" });
  }
}
