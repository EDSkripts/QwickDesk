import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Architekturentscheidung (ADR-003): Jede Seite ist auth-geschützt und benutzerspezifisch.
  // Statisches Prerendering/Cache Components bringen hier keinen Nutzen → klassisches dynamisches Rendering.
  cacheComponents: false,
  output: "standalone",
  poweredByHeader: false,
  // Deploy-Paket schlank halten: native App-Projekte, lokale Daten, Doku und Tests gehören nicht auf den Server
  outputFileTracingExcludes: {
    "*": ["apps/**", "storage/**", ".data/**", "backups/**", "docs/**", "tests/**", ".deploy/**"],
  },
  serverExternalPackages: ["@node-rs/argon2", "discord.js", "mariadb", "web-push"],
  experimental: {
    serverActions: { bodySizeLimit: "2mb" },
    // Bewerbungen mit Anhängen (max. 50 MB) laufen durch den Proxy – Standard wären 10 MB
    proxyClientMaxBodySize: "55mb",
    // Apps (PWA/Android/iOS/Desktop): Navigationen und Server Actions warten bei Verbindungsabbruch
    // und werden automatisch erneut gesendet, sobald das Netz wieder da ist (siehe docs/APPS.md).
    useOffline: true,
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
