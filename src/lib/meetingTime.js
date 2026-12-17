/* Meeting time helpers, shared by the server, the admin panel and the
   booking form (no server imports).

   - The visitor picks a slot in their own local time; we store the exact
     moment (UTC) plus their IANA time zone and country.
   - The team works on US time, so the admin sees every meeting in
     ADMIN_TIME_ZONE first, with the client's local time next to it.       */

export const ADMIN_TIME_ZONE = "America/New_York";

/** Zones the admin can switch the meetings table to. */
export const ADMIN_ZONES = [
  { value: "America/New_York", label: "US Eastern (New York)" },
  { value: "America/Chicago", label: "US Central (Chicago)" },
  { value: "America/Denver", label: "US Mountain (Denver)" },
  { value: "America/Los_Angeles", label: "US Pacific (Los Angeles)" },
  { value: "Europe/London", label: "UK (London)" },
  { value: "Asia/Dubai", label: "UAE (Dubai)" },
  { value: "Asia/Karachi", label: "Pakistan (Karachi)" },
];

export function isValidTimeZone(tz) {
  if (!tz || typeof tz !== "string") return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** "Wed, Dec 17, 2026, 10:00 AM" in `tz`. */
export function formatInZone(date, tz, { withDate = true } = {}) {
  return new Date(date).toLocaleString("en-US", {
    timeZone: tz,
    ...(withDate ? { weekday: "short", month: "short", day: "numeric", year: "numeric" } : {}),
    hour: "numeric",
    minute: "2-digit",
  });
}

/** Short zone name at that moment: "EST", "EDT", "GMT+5". */
export function zoneAbbr(date, tz) {
  try {
    const part = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "short" })
      .formatToParts(new Date(date))
      .find((p) => p.type === "timeZoneName");
    return part?.value || tz;
  } catch {
    return tz;
  }
}

/** "Karachi" from "Asia/Karachi", "New York" from "America/New_York". */
export const zoneCity = (tz = "") => tz.split("/").pop().replace(/_/g, " ");

/** "Pakistan" from "PK" (empty when unknown). */
export function countryName(code) {
  if (!code) return "";
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(code) || code;
  } catch {
    return code;
  }
}

/** 🇵🇰 from "PK". */
export const countryFlag = (code) =>
  /^[A-Z]{2}$/.test(code || "") ? String.fromCodePoint(...[...code].map((c) => 0x1f1a5 + c.charCodeAt(0))) : "";
