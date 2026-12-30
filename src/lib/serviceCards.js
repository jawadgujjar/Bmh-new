// Server-only: the service cards shown on the /digital-marketing and
// /web-development hub pages, read straight from the DB so the cards (and their
// links to each service page) are part of the first HTML that Googlebot reads,
// instead of the "No data found" placeholder the browser shows before its fetch
// finishes. Same filter and order as GET /api/subcategories?category=…, which the
// cards used to call from the browser.
import dbConnect from "@/lib/mongodb";
import SubCategory from "@/models/subcategory";

const CACHE_MS = 60 * 1000;
const cache = new Map(); // category -> { at, data, pending }

// Plain JSON (string ids, no ObjectIds) so it can be passed to client components
const plain = (v) => JSON.parse(JSON.stringify(v));

async function load(category) {
  await dbConnect();
  const subs = await SubCategory.find({ category: category.toLowerCase() })
    // Only the fields the cards show (keeps the page light)
    .select("name slug topSection.description")
    .lean();
  return plain(subs);
}

// Returns null if the DB can't be reached: the cards then load in the browser
// exactly as before, so the page never breaks because of this.
export async function getServiceCards(category) {
  const entry = cache.get(category) || { at: 0, data: null, pending: null };
  if (entry.data && Date.now() - entry.at < CACHE_MS) return entry.data;
  if (!entry.pending) {
    entry.pending = load(category)
      .then((data) => {
        cache.set(category, { at: Date.now(), data, pending: null });
        return data;
      })
      .catch((err) => {
        console.error(`[serviceCards] failed to load ${category}:`, err?.message);
        entry.pending = null;
        return entry.data; // last good copy, or null
      });
    cache.set(category, entry);
  }
  return entry.pending;
}
