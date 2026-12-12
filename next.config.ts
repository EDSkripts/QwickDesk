import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Architekturentscheidung (ADR-003): Jede Seite ist auth-geschützt und benutzerspezifisch.
  // Statisches Prerendering/Cache Components bringen hier keinen Nutzen → klassisches dynamisches Rendering.
  cacheComponents: false,
  output: "standalone",
  poweredByHeader: false,
  serverExternalPackages: ["@node-rs/argon2", "discord.js", "mariadb"],
  experimental: {
    serverActions: { bodySizeLimit: "2mb" },
    // Bewerbungen mit Anhängen (max. 50 MB) laufen durch den Proxy – Standard wären 10 MB
    proxyClientMaxBodySize: "55mb",
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
