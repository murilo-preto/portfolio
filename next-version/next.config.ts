import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  output: "standalone",
  // The tarot library and notes were pages of their own; they are sections of
  // /tarot now. Card pages (/tarot/biblioteca/<id>) are still pages.
  async redirects() {
    return [
      { source: "/tarot/biblioteca", destination: "/tarot#biblioteca", permanent: false },
      { source: "/tarot/sobre", destination: "/tarot#sobre", permanent: false },
    ];
  },
};

export default nextConfig;
