// sitemap.xml: built straight from the database on every request, so a new
// subcategory, page, portfolio item or blog post appears here as soon as it is
// saved. (It used to fetch api.brandmarketinghub.com, which doesn't exist, and
// then fell back to the bmh-new.vercel.app copy of the site.)
import dbConnect from "@/lib/mongodb";
import SubCategory from "@/models/subcategory";
import Page from "@/models/page";
import Blog from "@/models/blogs";
import Keyword from "@/models/portfolio";

export const dynamic = "force-dynamic";

const isLocal = process.env.NODE_ENV === "development";
const BASE_URL = isLocal ? "http://localhost:3000" : "https://brandmarketinghub.com";

// Same slug logic the site uses for these URLs
const slugify = (str = "") => {
  if (typeof str !== "string") return "";
  return str.toLowerCase().replace(/\s+/g, "-").replace(/[^\w-]+/g, "");
};

// A real "last changed" date from the record, or none at all. A made-up date
// (like "now") teaches Google to ignore lastmod for the whole sitemap.
const realDate = (...values) => {
  for (const v of values) {
    if (!v) continue;
    const d = new Date(v);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return undefined;
};

const entry = (path, lastModified, changeFrequency, priority) => ({
  url: `${BASE_URL}${path}`,
  ...(lastModified ? { lastModified } : {}),
  changeFrequency,
  priority,
});

async function loadData() {
  try {
    await dbConnect();
    const [subcategories, pages, portfolio, blogs] = await Promise.all([
      SubCategory.find({}).select("slug name category updatedAt createdAt").lean(),
      Page.find({ isActive: true })
        .select("slug subcategory updatedAt createdAt")
        .populate({ path: "subcategory", model: SubCategory, select: "slug" })
        .sort({ createdAt: -1 })
        .lean(),
      Keyword.find({}).select("keyword websites.portfolioPage.header.title updatedAt").lean(),
      Blog.find({}).select("slug updatedAt").sort({ createdAt: -1 }).lean(),
    ]);
    return { subcategories, pages, portfolio, blogs };
  } catch (err) {
    console.error("[sitemap] database read failed:", err?.message);
    return { subcategories: [], pages: [], portfolio: [], blogs: [] };
  }
}

export default async function sitemap() {
  // Static pages carry no lastmod: their content isn't dated anywhere, and a
  // missing lastmod is better than a wrong one.
  const homeDate = new Date("2026-05-24");
  const staticPages = [
    entry("", homeDate, "daily", 1.0),
    entry("/aboutus", undefined, "weekly", 0.8),
    entry("/contactus", undefined, "weekly", 0.8),
    entry("/portfolio", undefined, "weekly", 0.8),
    entry("/getaquote", undefined, "weekly", 0.8),
    entry("/blogs", undefined, "weekly", 0.8),
    entry("/privacy-policy", undefined, "monthly", 0.5),
    entry("/terms-and-conditions", undefined, "monthly", 0.5),
  ];

  const { subcategories, pages, portfolio, blogs } = await loadData();

  const dynamicRoutes = [];
  const uniqueCategories = new Set();
  const uniqueSubcategories = new Set();

  // Main categories
  for (const catSlug of ["digital-marketing", "web-development", "app-development"]) {
    uniqueCategories.add(catSlug);
    dynamicRoutes.push(entry(`/${catSlug}`, homeDate, "weekly", 0.9));
  }

  // Subcategories (and any extra parent category they name)
  for (const sub of subcategories) {
    const catSlug = sub.category ? slugify(String(sub.category).trim()) : "";
    if (catSlug && !uniqueCategories.has(catSlug)) {
      uniqueCategories.add(catSlug);
      dynamicRoutes.push(entry(`/${catSlug}`, realDate(sub.updatedAt, sub.createdAt), "weekly", 0.9));
    }

    const subSlug = slugify(String(sub.slug || sub.name || "").trim());
    if (subSlug && !uniqueSubcategories.has(subSlug)) {
      uniqueSubcategories.add(subSlug);
      dynamicRoutes.push(entry(`/${subSlug}`, realDate(sub.updatedAt, sub.createdAt), "weekly", 0.8));
    }
  }

  // Service pages: /<subcategory>/<page>
  for (const page of pages) {
    const subSlug = page.subcategory?.slug ? slugify(String(page.subcategory.slug).trim()) : "";
    const pageSlug = slugify(String(page.slug || "").trim());
    if (!subSlug || !pageSlug) continue;

    if (!uniqueSubcategories.has(subSlug)) {
      uniqueSubcategories.add(subSlug);
      dynamicRoutes.push(entry(`/${subSlug}`, realDate(page.updatedAt, page.createdAt), "weekly", 0.8));
    }
    dynamicRoutes.push(
      entry(`/${subSlug}/${pageSlug}`, realDate(page.updatedAt, page.createdAt), "weekly", 0.8),
    );
  }

  // Portfolio: /portfolio/<keyword>/<project>
  const portfolioRoutes = [];
  for (const item of portfolio) {
    if (!item?.keyword) continue;
    const categorySlug = slugify(item.keyword);
    const date = realDate(item.updatedAt);
    portfolioRoutes.push(entry(`/portfolio/${categorySlug}`, date, "weekly", 0.8));

    for (const site of Array.isArray(item.websites) ? item.websites : []) {
      const projectTitle = site?.portfolioPage?.header?.title;
      if (projectTitle) {
        portfolioRoutes.push(
          entry(`/portfolio/${categorySlug}/${slugify(projectTitle)}`, date, "monthly", 0.7),
        );
      }
    }
  }

  // Blog posts
  const blogPosts = blogs
    .filter((post) => post?.slug)
    .map((post) => entry(`/blogs/${post.slug}`, realDate(post.updatedAt), "weekly", 0.7));

  return [...staticPages, ...dynamicRoutes, ...portfolioRoutes, ...blogPosts];
}
