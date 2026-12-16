import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Montserrat, Montserrat_Alternates } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { PwaRegister } from "@/components/shell/pwa-register";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
// Schriften des maavim-Logos: runder Schriftzug (Montserrat Alternates) und gesperrte Unterzeile (Montserrat)
const montserrat = Montserrat({ variable: "--font-montserrat", subsets: ["latin"], weight: ["300", "400", "500", "600", "700"] });
const wordmark = Montserrat_Alternates({ variable: "--font-wordmark", subsets: ["latin"], weight: ["400", "500", "600", "700"] });

export const metadata: Metadata = {
  title: { default: "Maavim Modding Team", template: "%s · Maavim Modding Team" },
  description: "Maavim Modding Team – internes Team-Management",
  robots: { index: false, follow: false },
  applicationName: "Maavim Team",
  // iPhone/iPad: „Zum Home-Bildschirm“ startet das Dashboard als Vollbild-App
  appleWebApp: { capable: true, title: "Maavim Team", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: "#000000",
  colorScheme: "dark",
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="de" className={`dark ${geistSans.variable} ${geistMono.variable} ${montserrat.variable} ${wordmark.variable} h-full antialiased`}>
      <body className="min-h-full">
        <TooltipProvider delayDuration={250}>{children}</TooltipProvider>
        <Toaster position="bottom-right" />
        <PwaRegister />
      </body>
    </html>
  );
}
