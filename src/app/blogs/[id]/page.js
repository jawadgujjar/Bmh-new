// app/blogs/[id]/page.js
// Renders the blog post on the server, so the full article (title, headings,
// text, links) is in the first HTML Google downloads. The page itself still
// looks and works exactly the same: BlogDetailClient renders it.
import { notFound } from "next/navigation";
import dbConnect from "@/lib/mongodb";
import Blog from "@/models/blogs";
import BlogDetailClient from "./BlogDetailClient";
import { prepareBlogPost } from "@/lib/blogContent";

async function getBlog(id) {
  try {
    await dbConnect();
    // Same lookup as /api/blogs/[slug]: by Mongo id or by slug
    const query = /^[0-9a-fA-F]{24}$/.test(id) ? { _id: id } : { slug: id };
    const [blog, all] = await Promise.all([
      Blog.findOne(query).lean(),
      Blog.find({}).select("category").lean(),
    ]);
    const categoryMap = {};
    all.forEach((b) => {
      if (b?.category) categoryMap[b.category] = (categoryMap[b.category] || 0) + 1;
    });
    const categories = Object.keys(categoryMap).map((cat) => ({ name: cat, count: categoryMap[cat] }));
    return { blog: blog ? JSON.parse(JSON.stringify(blog)) : null, categories };
  } catch (err) {
    console.error("[blog detail] load failed:", err?.message);
    return { blog: null, categories: null };
  }
}

export default async function BlogDetailPage({ params }) {
  const { id } = await params;
  const { blog, categories } = await getBlog(id);

  // DB answered but there is no such post: a real 404 (not a 200 "soft 404")
  if (!blog && categories) notFound();

  // DB error: the client component loads the post in the browser as before
  if (!blog?.fullContent) return <BlogDetailClient initialCategories={categories} />;

  const { post, toc } = prepareBlogPost(blog);
  return <BlogDetailClient initialPost={post} initialToc={toc} initialCategories={categories} />;
}
