import type { MetadataRoute } from "next";
import { getLocale, t } from "@/lib/i18n";

/** Web-App-Manifest: macht das Dashboard als App installierbar (iPhone/iPad, Android, Windows, macOS). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/dashboard",
    name: "QwickDesk",
    short_name: "QwickDesk",
    description: t("Dashboard für den QwickDesk-Discord-Bot"),
    lang: getLocale(),
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#000000",
    theme_color: "#000000",
    categories: ["productivity", "business"],
    icons: [
      { src: "/app/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/app/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/app/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Tickets", url: "/tickets?view=open" },
      { name: t("Aufgaben"), url: "/tasks" },
      { name: "Chat", url: "/chat" },
      { name: t("Kalender"), url: "/calendar" },
    ],
  };
}
