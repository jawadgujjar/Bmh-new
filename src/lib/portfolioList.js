// Server-only: the portfolio list for the first HTML of /portfolio and
// /portfolio/<category> (same data as /api/portfolio, only the fields the cards use).
import dbConnect from "@/lib/mongodb";
import Keyword from "@/models/portfolio";

export async function getPortfolioKeywords() {
  try {
    await dbConnect();
    const data = await Keyword.find({})
      .select("keyword websites.portfolioPage.header.title websites.portfolioPage.header.image websites.portfolioPage.header.description")
      .lean();
    return JSON.parse(JSON.stringify(data));
  } catch (err) {
    console.error("[portfolio] list failed:", err?.message);
    return null; // the component then loads it in the browser as before
  }
}
