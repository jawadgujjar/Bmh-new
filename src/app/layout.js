// app/layout.js
import { Geist, Geist_Mono } from "next/font/google";
import "bootstrap/dist/css/bootstrap.min.css";
import "./globals.css";
import ClientLayoutWrapper from "./ClientLayoutWrapper";
import QueryProvider from "@/components/query-provider/queryprovider";
import Script from "next/script";
import { getNavData } from "@/lib/siteNav";

export const dynamic = "force-dynamic";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
});

export const metadata = {
  // 1. Base URL config jo auto-canonical handles karega
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://brandmarketinghub.com'),
  
  title: "Luxury Digital Branding & Marketing Solutions in USA | BMH",
  description: "Transform your business with premium digital branding and marketing solutions in the USA. Stand out, attract clients, and grow with BMH. Get started now.",
  
  // 2. Automatic Canonical Tag Injection
  alternates: {
    canonical: '/', 
  },

  robots: {
    index: true,
    follow: true,
  },
  icons: {
    icon: '/BMG_Favicon.png',
  },
};

export default async function RootLayout({ children }) {
  // Navbar menu data, rendered on the server so its links are in the HTML
  const navData = await getNavData();

  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable}`}
        suppressHydrationWarning
      >
        <QueryProvider>
          <ClientLayoutWrapper navData={navData}>
            {children}
          </ClientLayoutWrapper>
        </QueryProvider>

        {/* Chat script */}
        <Script id="tawk-chat-script" strategy="afterInteractive">
          {`
            var Tawk_API=Tawk_API||{}, Tawk_LoadStart=new Date();
            (function(){
              var s1=document.createElement("script"),s0=document.getElementsByTagName("script")[0];
              s1.async=true;
              s1.src='https://embed.tawk.to/69e8e04312cc6f1c3c72338e/1jmqqo2sp';
              s1.charset='UTF-8';
              s1.setAttribute('crossorigin','*');
              s0.parentNode.insertBefore(s1,s0);
            })();
          `}
        </Script>
      </body>
    </html>
  );
}