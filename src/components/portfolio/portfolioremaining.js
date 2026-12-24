"use client";
import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation"; // ✅ client-side navigation
import Carousel from "../landing/carousel";
import Portfolio from "./portfolio";
import styles from "../../styles/portfolioremianing.module.css";
import Link from "next/link";

// slug helper
const slugify = (text) =>
  text
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^\w-]+/g, "");

// 🔹 Unique categories + flattened projects from the keyword list
const buildPortfolio = (keywordsData = []) => {
  const uniqueKeywords = [...new Set(keywordsData.map((item) => item.keyword))];
  const flattenedWebsites = keywordsData.flatMap((keywordItem) =>
    (keywordItem.websites || []).map((website) => ({
      ...website,
      keyword: keywordItem.keyword,
      categorySlug: slugify(keywordItem.keyword), // ✅ pre-slugify for safe routing
      projectSlug: slugify(website?.portfolioPage?.header?.title || ""), // ✅ slug for project
    })),
  );
  return { categories: ["All", ...uniqueKeywords], projects: flattenedWebsites };
};

// initialKeywords: list rendered on the server, so every project link is in the
// HTML. Without it the list is fetched in the browser as before.
const PortfolioRemain = ({ initialCategory = "All", initialKeywords = null }) => {
  const [activeCategory, setActiveCategory] = useState(initialCategory);
  const [portfolioData, setPortfolioData] = useState(() =>
    initialKeywords ? buildPortfolio(initialKeywords).projects : [],
  );
  const [categories, setCategories] = useState(() =>
    initialKeywords ? buildPortfolio(initialKeywords).categories : ["All"],
  );
  const router = useRouter();

  // 🔹 Fetch portfolio data from API (only if the server didn't provide it)
  useEffect(() => {
    if (initialKeywords) return;
    const fetchPortfolioData = async () => {
      try {
        const response = await fetch("/api/portfolio");
        const result = await response.json();

        if (result.success) {
          const built = buildPortfolio(result.data || []);
          setCategories(built.categories);
          setPortfolioData(built.projects);
        }
      } catch (error) {
        console.error("Error fetching portfolio data:", error);
      }
    };

    fetchPortfolioData();
  }, [initialKeywords]);

  // 🔹 Handle category button click
  const handleCategoryClick = (category) => {
    setActiveCategory(category);

    const slug = category === "All" ? "" : slugify(category);
    router.push(slug ? `/portfolio/${slug}` : "/portfolio");
  };

  return (
    <div>
      {/* Categories */}
      <div className={styles.categoriesContainer}>
        {categories.map((category) => (
          <button
            key={category}
            className={`${styles.categoryButton} ${
              activeCategory === category ? styles.active : ""
            }`}
            onClick={() => handleCategoryClick(category)}
          >
            {category}
          </button>
        ))}
      </div>

      {/* Portfolio listing */}
      <Portfolio
        activeCategory={activeCategory}
        portfolioData={portfolioData}
      />

      {/* CTA Section */}
      <div className={styles.containerportfolio}>
        <div className={styles.textBox}>
          <p>How Does Your Site Compare?</p>
          <Link href="/getaquote" className={styles.actionButton}>
            Free Quote
          </Link>{" "}
        </div>
      </div>

      {/* Carousel */}
      <Carousel />
    </div>
  );
};

export default PortfolioRemain;
