import DOMPurify from "isomorphic-dompurify";

// Clean HTML that comes from the admin panel / DB before rendering it with
// dangerouslySetInnerHTML. Keeps normal formatting (headings, lists, links,
// images, tables) but strips <script>, inline event handlers (onerror=...),
// javascript: URLs, iframes, etc. Works on both server and client.
export function sanitizeHtml(html) {
  if (!html || typeof html !== "string") return "";
  // Editor slip: phone/email links saved as "/tel:..." or "/mailto:..." become
  // broken site URLs (404). Turn them back into real tel:/mailto: links.
  const fixed = html.replace(/href=(["'])\/+(tel|mailto):/gi, "href=$1$2:");
  return DOMPurify.sanitize(fixed, { USE_PROFILES: { html: true } });
}
