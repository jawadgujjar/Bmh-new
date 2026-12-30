// app/page.js
// Server wrapper for the home page: it owns the home canonical. The canonical
// used to sit in the root layout, where every page without its own (404 pages
// included) inherited "https://brandmarketinghub.com" as its canonical.
import HomeClient from "./HomeClient";

export const metadata = {
  alternates: {
    canonical: "/",
  },
};

export default function Home() {
  return <HomeClient />;
}
