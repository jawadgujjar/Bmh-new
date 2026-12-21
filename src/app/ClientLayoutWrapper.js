"use client";

import { usePathname } from "next/navigation";
 import Breadcrumbs from "src/components/breadcrumbs";
import Footer from "src/components/footer/footer";
import NavbarBmh from "src/components/navbar/navbar";

export default function ClientLayoutWrapper({ children, navData = null }) {
  const pathname = usePathname();
  const isAdminRoute = pathname.startsWith("/admin");

  // Home page check
  const isHomePage = pathname === "/";

  return (
    <>
      <div className="site-wrapper" style={{ position: "relative" }}>
        {!isAdminRoute && <NavbarBmh initialData={navData} />}

        <Breadcrumbs />

        <main>{children}</main>

        {!isAdminRoute && <Footer />}
      </div>
    </>
  );
}
