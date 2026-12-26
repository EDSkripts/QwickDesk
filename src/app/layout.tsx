import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { getLocale, t } from "@/lib/i18n";
import "@/lib/i18n/register";
import { Geist, Geist_Mono, Montserrat, Montserrat_Alternates } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { PwaRegister } from "@/components/shell/pwa-register";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
// Schriften des Logos: runder Schriftzug (Montserrat Alternates) und gesperrte Unterzeile (Montserrat)
const montserrat = Montserrat({ variable: "--font-montserrat", subsets: ["latin"], weight: ["300", "400", "500", "600", "700"] });
const wordmark = Montserrat_Alternates({ variable: "--font-wordmark", subsets: ["latin"], weight: ["400", "500", "600", "700"] });

export const metadata: Metadata = {
  title: { default: "QwickDesk", template: "%s · QwickDesk" },
  get description() { return t("QwickDesk – der All-in-One-Bot für Discord-Communities"); },
  // Link-Vorschau (Discord, WhatsApp, X …): Banner aus app/opengraph-image.png bzw. twitter-image.png
  metadataBase: new URL(process.env.APP_URL?.startsWith("http") ? process.env.APP_URL : "https://qwickdesk.de"),
  openGraph: {
    type: "website",
    siteName: "QwickDesk",
    get locale() { return getLocale() === "de" ? "de_DE" : "en_GB"; },
    get title() { return t("QwickDesk – der Community-Bot für Discord"); },
    get description() { return t("Tickets, Moderation, Begrüßung, Bewerbungen, Umfragen, Musik und Statistiken – alles in einem Dashboard."); },
  },
  twitter: {
    card: "summary_large_image",
    get title() { return t("QwickDesk – der Community-Bot für Discord"); },
    get description() { return t("Tickets, Moderation, Begrüßung, Bewerbungen, Umfragen, Musik und Statistiken – alles in einem Dashboard."); },
  },
  robots: { index: false, follow: false },
  applicationName: "QwickDesk",
  // iPhone/iPad: „Zum Home-Bildschirm“ startet das Dashboard als Vollbild-App
  appleWebApp: { capable: true, title: "QwickDesk", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: "#000000",
  colorScheme: "dark",
  viewportFit: "cover",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  await cookies(); // Sprache hängt vom Cookie ab → nie statisch vorrendern
  return (
    <html lang={getLocale()} className={`dark ${geistSans.variable} ${geistMono.variable} ${montserrat.variable} ${wordmark.variable} h-full antialiased`}>
      <body className="min-h-full">
        <TooltipProvider delayDuration={250}>{children}</TooltipProvider>
        <Toaster position="bottom-right" />
        <PwaRegister />
      </body>
    </html>
  );
}
