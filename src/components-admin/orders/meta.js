"use client";

import { App, ConfigProvider, Tag } from "antd";

// Shared look for the client-management screens (orders, payments, clients)
export const GOLD = "#c8862a";
export const INK = "#111111";

export const adminTheme = {
  token: {
    colorPrimary: GOLD,
    colorInfo: GOLD,
    colorLink: GOLD,
    borderRadius: 10,
    fontFamily: "var(--font-geist-sans), Arial, Helvetica, sans-serif",
  },
  components: {
    Table: { headerBg: "#fafaf8", headerColor: "#6b6b6b", rowHoverBg: "#fffaf2" },
    Tabs: { inkBarColor: GOLD, itemSelectedColor: INK, itemHoverColor: GOLD, titleFontSize: 15 },
    Card: { headerFontSize: 15 },
  },
};

export function AdminTheme({ children }) {
  return (
    <ConfigProvider theme={adminTheme}>
      <App component={false}>{children}</App>
    </ConfigProvider>
  );
}

export const STATUS = {
  pending: { label: "Pending review", color: "gold", hex: "#d4a017" },
  "in-progress": { label: "In progress", color: "blue", hex: "#1677ff" },
  "in-review": { label: "In review", color: "purple", hex: "#7a4fd6" },
  "on-hold": { label: "On hold", color: "orange", hex: "#e8730c" },
  delivered: { label: "Delivered", color: "green", hex: "#1f9d55" },
  cancelled: { label: "Cancelled", color: "red", hex: "#d4380d" },
};

// The normal path a project moves along (shown as a stepper)
export const FLOW = ["pending", "in-progress", "in-review", "delivered"];

export const PRIORITY = {
  low: { label: "Low", color: "default" },
  normal: { label: "Normal", color: "blue" },
  high: { label: "High", color: "orange" },
  urgent: { label: "Urgent", color: "red" },
};

export const PAY_STATUS = {
  unpaid: { label: "Unpaid", color: "default" },
  partial: { label: "Partially paid", color: "gold" },
  paid: { label: "Paid", color: "green" },
};

export const PAYMENT_RECORD = {
  pending: { label: "Checkout opened", color: "default" },
  review: { label: "Awaiting approval", color: "gold" },
  paid: { label: "Paid", color: "green" },
  rejected: { label: "Rejected", color: "red" },
  expired: { label: "Abandoned", color: "default" },
};

export const METHOD = { stripe: "Card (Stripe)", "bank-transfer": "Bank transfer", cash: "Cash", other: "Other" };

export const StatusTag = ({ status }) => <Tag color={STATUS[status]?.color}>{STATUS[status]?.label || status}</Tag>;
export const PayTag = ({ status }) => <Tag color={PAY_STATUS[status]?.color}>{PAY_STATUS[status]?.label || status}</Tag>;
export const PaymentTag = ({ status }) => <Tag color={PAYMENT_RECORD[status]?.color}>{PAYMENT_RECORD[status]?.label || status}</Tag>;

export const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("en-US", { dateStyle: "medium" }) : "—");
export const fmtDateTime = (d) => (d ? new Date(d).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" }) : "—");

export const money = (n) =>
  typeof n === "number" && Number.isFinite(n)
    ? n.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })
    : "—";

export const balanceOf = (o) => (typeof o?.price === "number" ? Math.max(0, Math.round((o.price - (o.amountPaid || 0)) * 100) / 100) : null);

export const daysBetween = (a, b) => Math.round((new Date(b) - new Date(a)) / 86_400_000);

/** Download a file from an authenticated API route. */
export async function downloadFile(url, fallbackName) {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) {
    let msg = "Download failed";
    try {
      msg = (await res.json()).error || msg;
    } catch {}
    throw new Error(msg);
  }
  const blob = await res.blob();
  const name = res.headers.get("Content-Disposition")?.match(/filename="([^"]+)"/)?.[1] || fallbackName;
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

/** "Month 3" / "Round 2" / null for a normal single project. */
export const roundLabel = (o) => (o?.engagement === "monthly" ? `Month ${o.cycle || 1}` : (o?.cycle || 1) > 1 ? `Round ${o.cycle}` : null);

export const periodText = (o) =>
  o?.period?.start && o?.period?.end
    ? `${new Date(o.period.start).toLocaleDateString("en-US", { month: "short", day: "numeric" })} – ${new Date(o.period.end).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`
    : "";

/** Small tag: "Monthly · Month 3" or "Round 2". */
export const RoundTag = ({ order, dark = false }) => {
  const label = roundLabel(order);
  if (!label) return null;
  const monthly = order.engagement === "monthly";
  return (
    <Tag color={monthly ? (dark ? "gold" : "geekblue") : "cyan"} style={{ marginInlineEnd: 0 }}>
      {monthly ? `Monthly · ${label}` : label}
    </Tag>
  );
};
