import { notFound } from "next/navigation";
import SubHeroDigitalMarketing from "@/components/digital-marketing/sub-category-digital/subdigitalhero";
import SubKeywordsdigital from "@/components/digital-marketing/sub-category-digital/subkeywordsdigital";
import Heroform from "@/components/landing/heroform";
import SubDynamicSection from "@/components/digital-marketing/sub-category-digital/subdynamicsection";
import SubFaqs from "../../components/digital-marketing/sub-category-digital/subfaqs";
import { sanitizeHtml } from "@/lib/sanitize";

// 1. HtmlContent Helper Component
function HtmlContent({ content, className = "" }) {
  if (!content) return null;
  return (
    <div
      className={`${className} leading-snug`}
      dangerouslySetInnerHTML={{ __html: sanitizeHtml(content) }}
    />
  );
}

// 2. Data Fetching Function (Shared between metadata and component)
async function getSubCategoryData(slug) {
  try {
    const res = await fetch(
      `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000"}/api/subcategories?slug=${slug}`,
      { cache: "no-store" },
    );
    if (!res.ok) throw new Error("Failed to fetch");
    const data = await res.json();
    return Array.isArray(data) ? data[0] : data;
  } catch (error) {
    return null;
  }
}

// 2b. Fetch sibling subcategories of a category (for the "services" section)
async function getSubCategoriesByCategory(category) {
  try {
    const res = await fetch(
      `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000"}/api/subcategories?category=${category}`,
      { cache: "no-store" },
    );
    if (!res.ok) throw new Error("Failed to fetch");
    const data = await res.json();
    return Array.isArray(data) ? data : data?.data || [];
  } catch (error) {
    return [];
  }
}

// 2c. Child pages of this subcategory (same API the section used in the browser).
// null on failure → the section fetches them in the browser as before.
async function getSubCategoryPages(subcategoryId) {
  try {
    const res = await fetch(
      `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000"}/api/page?subcategory=${subcategoryId}`,
      { cache: "no-store" },
    );
    if (!res.ok) return null;
    const result = await res.json();
    const list =
      result?.success && Array.isArray(result.data) ? result.data : Array.isArray(result) ? result : null;
    if (!list) return null;
    // Only the fields the section shows (keeps the page light)
    return list.map((p) => ({
      _id: p._id,
      title: p.title,
      slug: p.slug,
      subcatpagedescr: p.subcatpagedescr,
      topSection: { description: p.topSection?.description },
      subcategory: p.subcategory?.slug ? { slug: p.subcategory.slug } : null,
    }));
  } catch (error) {
    return null;
  }
}

// 🔥 3. Next.js Dynamic Metadata Function (Auto-Canonical Fixed)
export async function generateMetadata({ params }) {
  const { subcategory } = await params;
  const subcategoryData = await getSubCategoryData(subcategory);
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://brandmarketinghub.com";

  if (!subcategoryData || !subcategoryData.seo) {
    return {
      title: subcategoryData?.name || "Subcategory",
      alternates: {
        // Fallback safe canonical injection
        canonical: `${siteUrl}/${subcategoryData?.slug || subcategory}`,
      },
    }; 
  }

  const { seo } = subcategoryData;

  return {
    title: seo.metaTitle || subcategoryData.name,
    description: seo.metaDescription || "",
    keywords: Array.isArray(seo.metaKeywords) ? seo.metaKeywords.join(", ") : seo.metaKeywords || "",
    
    // ✅ Yeh block aap ka exact dynamic subcategory path canonical tag me push karega
    alternates: {
      // Is se dynamic banyega: https://brandmarketinghub.com/your-subcategory-slug
      canonical: `${siteUrl}/${subcategoryData?.slug || subcategory}`, 
    },
  };
}

// 4. Main Page Component
export default async function SubcategoryPage({ params }) {
  const { subcategory } = await params;
  const subcategoryData = await getSubCategoryData(subcategory);

  if (!subcategoryData) return notFound();

  const childPages = await getSubCategoryPages(subcategoryData._id);

  const sortedSections =
    subcategoryData.sections?.sort((a, b) => (a.order || 0) - (b.order || 0)) ||
    [];

  // 🔥 Resolve "services" sections -> actual sibling subcategory data
  const hasServicesSection = sortedSections.some(
    (s) => s.layoutType === "services",
  );
  let serviceMap = {};
  if (hasServicesSection) {
    const siblings = await getSubCategoriesByCategory(subcategoryData.category);
    serviceMap = siblings.reduce((acc, s) => {
      if (s.slug) acc[s.slug] = s;
      return acc;
    }, {});
  }

  const resolveServices = (slugs = []) =>
    slugs
      .map((slug) => serviceMap[slug])
      .filter((s) => s && String(s._id) !== String(subcategoryData._id))
      .map((s) => ({
        name: s.name,
        slug: s.slug,
        description:
          s.seo?.metaDescription ||
          s.keywordsSection?.description ||
          s.topSection?.description ||
          "",
      }));

  // Schema Markup tayyar karna (JSON-LD)
  const schemaMarkup = subcategoryData.seo?.schemaMarkup;

  return (
    <main className="flex flex-col w-full p-0 m-0 overflow-x-hidden">
      
      {/* 🔥 5. Schema Markup Script Injection (SEO ke liye JSON-LD) */}
      {schemaMarkup && (
        <script
          type="application/ld+json"
          id="json-ld-schema"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(schemaMarkup).replace(/</g, "\\u003c") }}
        />
      )}

      <SubHeroDigitalMarketing
        backgroundImage={
          subcategoryData.topSection?.backgroundImage || "/default-bg.jpg"
        }
        heading={subcategoryData.topSection?.heading || subcategoryData.name}
        description={
          <div
            dangerouslySetInnerHTML={{
              __html: sanitizeHtml(subcategoryData.topSection?.description || ""),
            }}
          />
        }
      />

      <Heroform />

      <div className="py-10 bg-white">
        <SubKeywordsdigital
          heading={` ${subcategoryData.keywordstitle} `}
          description={
            <HtmlContent
              content={subcategoryData.keywordsSection?.description}
            />
          }
          subcategoryId={subcategoryData._id}
          category={subcategoryData.category}
          initialPages={childPages}
          subcategorySlug={subcategoryData.slug}
        />
      </div>

      {sortedSections.map((section, index) => (
        <SubDynamicSection
          key={index}
          layoutType={section.layoutType}
          heading={section.heading}
          description={section.description}
          image={section.image}
          headingAlign={section.headingAlign}
          galleryImages={section.galleryImages}
          counters={section.counters}
          services={
            section.layoutType === "services"
              ? resolveServices(section.services)
              : []
          }
          category={subcategoryData.category}
          cta={section.cta}
          showButton={section.showButton}
          buttonText={section.buttonText}
          buttonLink={section.buttonLink}
          buttonVariant={section.buttonVariant}
          index={index}
        />
      ))}

      <div className="py-10">
        <SubFaqs
          faqs={subcategoryData.faqs || []}
          title={`Frequently Asked Questions About ${subcategoryData.name}`}
        />
      </div>
    </main>
  );
}