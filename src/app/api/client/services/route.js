import { NextResponse } from "next/server";
import dbConnect from "@/lib/mongodb";
import SubCategory from "@/models/subcategory";
import { safeError } from "@/lib/security";

// Lightweight list of the website's services (sub-categories) that a client
// can order from the portal.
export async function GET() {
  try {
    await dbConnect();
    const services = await SubCategory.find({ isActive: { $ne: false } })
      .select("name slug category icon")
      .sort({ category: 1, name: 1 })
      .lean();

    return NextResponse.json({
      success: true,
      data: services.map((s) => ({
        id: String(s._id),
        name: s.name,
        slug: s.slug,
        category: s.category,
        icon: s.icon || "",
      })),
    });
  } catch (err) {
    return safeError(err, { context: "client.services" });
  }
}
