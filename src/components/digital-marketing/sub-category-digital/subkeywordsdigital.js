"use client";
import React, { useState, useEffect } from "react";
import Link from "next/link";
import styles from "../../../styles/digital-marketing/sub-category-digital/subkeywordsdigital.module.css";
import { sanitizeHtml } from "@/lib/sanitize";

function SubKeywordsdigital({
  heading = "Our Specialized Services",
  description = "",
  subcategoryId = "",
  category = "",
  fallbackKeywords = [],
  // Pages rendered on the server, so every "Learn More" link is in the HTML.
  // Without them the list is fetched in the browser as before.
  initialPages = null,
  subcategorySlug = "",
}) {
  const [pages, setPages] = useState(initialPages || []);
  const [activePageIndex, setActivePageIndex] = useState(0);
  const [loading, setLoading] = useState(!initialPages);
  const [error, setError] = useState("");

  useEffect(() => {
    if (initialPages) return; // already have them from the server
    const fetchPages = async () => {
      if (!subcategoryId) {
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        const res = await fetch(`/api/page?subcategory=${subcategoryId}`);
        if (!res.ok) throw new Error("Failed to fetch services");
        const result = await res.json();

        let pagesData = [];
        if (result.success && Array.isArray(result.data)) {
          pagesData = result.data;
        } else if (Array.isArray(result)) {
          pagesData = result;
        } else {
          pagesData = [];
        }

        setPages(pagesData);
      } catch (err) {
        console.error("Error loading subcategory pages:", err);
        setError("Could not load services.");
      } finally {
        setLoading(false);
      }
    };

    fetchPages();
  }, [subcategoryId, initialPages]);

  const activePage = pages[activePageIndex];

  // Real URL of a page: /<its subcategory>/<page slug>. (The old button went to
  // /<category>/<slug>, which only reached the page through a redirect.)
  const pageHref = (page) => {
    const sub =
      (page.subcategory && typeof page.subcategory === "object" && page.subcategory.slug) ||
      subcategorySlug ||
      category;
    return `/${sub}/${page.slug}`;
  };
  // <a> styled exactly like the old <button>
  const linkButtonStyle = { textDecoration: "none", color: "#fff", width: "fit-content" };

  if (loading) return <div className={styles.loading}>Loading Services...</div>;
  if (!pages.length && !loading) return null;

  return (
    <div className={styles.seoContainer}>
      <div className={styles.headerSection}>
        <h2 className={styles.mainTitle}>{heading}</h2>
        {description && (
          <div className={styles.subTitleContainer}>
            <div className={styles.subTitle}>{description}</div>
            <div className={styles.titleUnderline}></div>
          </div>
        )}
      </div>

      {/* Keywords Area */}
      <div className={styles.keywordsRow}>
        {pages.map((page, index) => (
          <React.Fragment key={page._id}>
            <button
              className={`${styles.keywordButton} ${
                activePageIndex === index ? styles.activeKeyword : ""
              }`}
              onClick={() => setActivePageIndex(index)}
            >
              <span className={styles.keywordText}>{page.title}</span>
              {activePageIndex === index && (
                <div className={styles.activeIndicator}></div>
              )}
            </button>

            {/* MOBILE ONLY CONTENT: Appears directly under the clicked button */}
            {activePageIndex === index && (
              <div className={styles.mobileContentSection}>
                <div
                  className={styles.contentText}
                  dangerouslySetInnerHTML={{
                    __html:
                      sanitizeHtml(page.subcatpagedescr || page.topSection?.description),
                  }}
                />
                <Link
                  href={pageHref(page)}
                  className={styles.ctaButton}
                  style={linkButtonStyle}
                >
                  Learn More About {page.title}
                  <span className={styles.arrow}>→</span>
                </Link>
              </div>
            )}
          </React.Fragment>
        ))}
      </div>

      {/* DESKTOP ONLY SECTION: Hidden on mobile via CSS */}
      <div className={styles.desktopOnlyContent}>
        <div className={styles.dividerContainer}>
          <div className={styles.dividerLine}></div>
          <div className={styles.dividerLine}></div>
        </div>

        {/* Every page's panel is in the HTML (like normal tabs); only the
            selected one is shown */}
        {activePage &&
          pages.map((page, index) => (
            <div
              key={page._id}
              className={styles.contentSection}
              style={index === activePageIndex ? undefined : { display: "none" }}
            >
              <div className={styles.contentHeader}>
                <h3 className={styles.contentTitle}>{page.title}</h3>
              </div>
              <div
                className={styles.contentText}
                dangerouslySetInnerHTML={{
                  __html:
                    sanitizeHtml(page.subcatpagedescr ||
                    page.topSection?.description),
                }}
              />
              <div className={styles.contentFooter}>
                <Link
                  href={pageHref(page)}
                  className={styles.ctaButton}
                  style={linkButtonStyle}
                >
                  Learn More About {page.title}
                  <span className={styles.arrow}>→</span>
                </Link>
              </div>
            </div>
          ))}
      </div>

      {error && <p className={styles.errorText}>{error}</p>}
    </div>
  );
}

export default SubKeywordsdigital;
