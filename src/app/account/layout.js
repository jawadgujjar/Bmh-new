// app/account/layout.js — client portal (private, never indexed)
export const metadata = {
  title: "Client Portal | Brand Marketing Hub",
  description: "Log in to your Brand Marketing Hub client portal to order services and track your projects.",
  robots: { index: false, follow: false },
  alternates: { canonical: "/account" },
};

export default function AccountLayout({ children }) {
  return children;
}
