// Server-only: the data the site navbar needs, read straight from the DB so the
// mega-menu links are part of the first HTML (Googlebot can follow them without
// running JavaScript). Same filters and order as the APIs the navbar used to call
// from the browser: /api/subcategories?category=…, /api/page?subcategory=…,
// /api/blogs and /api/portfolio.
import dbConnect from "@/lib/mongodb";
import SubCategory from "@/models/subcategory";
import Page from "@/models/page";
import Blog from "@/models/blogs";
import Keyword from "@/models/portfolio";

export const NAV_CATEGORIES = ["digital-marketing", "web-development", "app-development"];

const CACHE_MS = 60 * 1000;
let cache = { at: 0, data: null, pending: null };

// Plain JSON (string ids, no Dates/ObjectIds) so it can be passed to client components
const plain = (v) => JSON.parse(JSON.stringify(v));

async function load() {
  await dbConnect();

  const [subs, pages, blogs, portfolio] = await Promise.all([
    SubCategory.find({ category: { $in: NAV_CATEGORIES } })
      .select("name slug icon category description keywords")
      .lean(),
    Page.find({ isActive: true })
      .select("title slug excerpt description subcategory")
      .sort({ createdAt: -1 })
      .lean(),
    Blog.find({}).select("title slug excerpt description").sort({ createdAt: -1 }).lean(),
    Keyword.find({}).select("title slug category excerpt description").lean(),
  ]);

  const subcategories = Object.fromEntries(NAV_CATEGORIES.map((c) => [c, []]));
  for (const sub of subs) subcategories[sub.category]?.push(sub);

  const allPages = {};
  for (const sub of subs) allPages[String(sub._id)] = [];
  for (const page of pages) {
    const key = page.subcategory && String(page.subcategory);
    if (key && allPages[key]) allPages[key].push(page);
  }

  return plain({ subcategories, allPages, blogs, portfolio });
}

// Returns null if the DB can't be reached: the navbar then loads its data in the
// browser exactly as before, so the site never breaks because of this.
export async function getNavData() {
  if (cache.data && Date.now() - cache.at < CACHE_MS) return cache.data;
  if (!cache.pending) {
    cache.pending = load()
      .then((data) => {
        cache = { at: Date.now(), data, pending: null };
        return data;
      })
      .catch((err) => {
        console.error("[siteNav] failed to load navbar data:", err?.message);
        cache.pending = null;
        return cache.data; // last good copy, or null
      });
  }
  return cache.pending;
}
