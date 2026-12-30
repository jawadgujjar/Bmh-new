/** @type {import('next').NextConfig} */

const securityHeaders = [
  // Stop the browser from MIME-sniffing a response away from the declared type
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Disallow the site being embedded in iframes (clickjacking protection)
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  // Only send the origin (not the full path) as referrer to other sites
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Lock down powerful browser features by default
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), browsing-topics=()",
  },
  // Force HTTPS for 2 years (safe: the site is served over HTTPS in production)
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
];

const nextConfig = {
  // Don't advertise the framework
  poweredByHeader: false,

  // Always put <title>/<meta description> in the <head> of the first HTML, for
  // every visitor and crawler (Next 15 otherwise streams them into <body> for
  // browsers it doesn't recognise as bots).
  htmlLimitedBots: /.*/,

  images: {
    unoptimized: true,
  },

  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
      {
        // The Vercel copy of the site (bmh-new.vercel.app and preview URLs) must
        // never be indexed. Only applies when the request host is *.vercel.app,
        // so brandmarketinghub.com is not affected.
        source: "/:path*",
        has: [{ type: "host", value: "(?<vercelhost>.*)\\.vercel\\.app" }],
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
    ];
  },

  // 301s for URLs Google found that never existed (old hardcoded links / old site)
  async redirects() {
    return [
      { source: "/services/seo", destination: "/seo-services", permanent: true },
      { source: "/services/social-media", destination: "/smm-services", permanent: true },
      { source: "/services/paid-ads", destination: "/search-engine-marketing", permanent: true },
      { source: "/services/web-development", destination: "/web-development", permanent: true },
      { source: "/services/app-development", destination: "/app-development", permanent: true },
      { source: "/services/branding", destination: "/digital-marketing", permanent: true },
      { source: "/services", destination: "/digital-marketing", permanent: true },
      {
        source: "/google-ads-management-services",
        destination: "/search-engine-marketing/google-ads-management-services",
        permanent: true,
      },
      { source: "/process", destination: "/", permanent: true },
      { source: "/digital-branding-solutions", destination: "/digital-marketing", permanent: true },
      // www → bare domain (one host for Google, not two copies of the site)
      {
        source: "/:path*",
        has: [{ type: "host", value: "www.brandmarketinghub.com" }],
        destination: "https://brandmarketinghub.com/:path*",
        permanent: true,
      },
      // GMB page slug was renamed in the admin panel
      {
        source: "/seo-services/google-my-business-profile-optimization-service",
        destination: "/seo-services/gmb-optimization-services",
        permanent: true,
      },
      // Slug spelling fixed in the admin panel (link-bilding → link-building)
      {
        source: "/seo-services/link-bilding-services",
        destination: "/seo-services/link-building-services",
        permanent: true,
      },
    ];
  },

  async rewrites() {
    return [
      {
        source: "/digital-marketing",
        destination: "/digitalmarketing",
      },
      {
        source: "/web-development",
        destination: "/webdevelopment",
      },
      {
        source: "/app-development",
        destination: "/appdevelopment",
      },
    ];
  },
};

export default nextConfig;
