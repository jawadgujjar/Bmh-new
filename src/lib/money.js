/** $1,234.50 */
export const usd = (n) =>
  typeof n === "number" && Number.isFinite(n)
    ? n.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })
    : "—";

/** Round to cents. */
export const round2 = (n) => Math.round(Number(n) * 100) / 100;
