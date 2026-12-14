import type { NextConfig } from "next";

// TAROT_EXPORT=1 builds the tarot section alone as static files, for the
// Android app (android-tarot/). The `tarot-export` stage of the Dockerfile sets
// it after deleting every route that cannot be exported: the API proxies, the
// Namu app and the portfolio pages. Redirects need a server, so the export
// has none; the app never links to the old paths.
const tarotExport = process.env.TAROT_EXPORT === "1";

const nextConfig: NextConfig = tarotExport
  ? {
      output: "export",
      // /tarot/jogo/ is written as tarot/jogo/index.html, which the app's
      // asset loader serves for a directory path.
      trailingSlash: true,
      images: { unoptimized: true },
    }
  : {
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
