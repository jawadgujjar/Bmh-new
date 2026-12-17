import ct from "countries-and-timezones";

/**
 * Visitor's country (ISO code). Uses the CDN's IP country when the site sits
 * behind Vercel or Cloudflare, otherwise the country of the browser's time
 * zone (Asia/Karachi → PK). Empty string when unknown.
 */
export function detectCountry(req, timeZone) {
  const header = req.headers.get("x-vercel-ip-country") || req.headers.get("cf-ipcountry") || "";
  if (/^[A-Z]{2}$/.test(header) && header !== "XX" && header !== "T1") return header;
  const zone = timeZone ? ct.getTimezone(timeZone) : null;
  return zone?.countries?.[0] || "";
}
