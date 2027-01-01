import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    "/api/setup": ["./db/*.sql"],
  },
  allowedDevOrigins: ['b8wdlfv3hm.preview.c35.airoapp.ai'],
  redirects() {
    return [
      { source: "/sevicing", destination: "/services", permanent: true },
      { source: "/contact", destination: "/contact-us", permanent: true },
      { source: "/fleet", destination: "/fleet-services", permanent: true },
      { source: "/appointment", destination: "/contact-us", permanent: true },
      { source: "/products", destination: "/services", permanent: true },
      { source: "/bodywork", destination: "/", permanent: true },
    ];
  },
  images: {
    qualities: [75, 90],
    localPatterns: [
      { pathname: "/images/**", search: "" },
    ],
  },
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      // Keep CSS Modules on Next.js's native pipeline so their class exports survive.
      "*.css": {
        condition: { not: { path: "*.module.css" } },
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
