import type { Metadata, Viewport } from "next";
import "./globals.css";
import { getLang } from "@/lib/lang";

export const metadata: Metadata = {
  title: { default: "RollCall", template: "%s · RollCall" },
  description: "Barcode roll tracking for the godown",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#10213a" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  return (
    <html lang={lang === "en" ? "en-IN" : lang}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans:wght@400;600;700;800&family=Noto+Sans+Devanagari:wght@400;600;700;800&family=JetBrains+Mono:wght@500;700;800&display=swap" />
      </head>
      <body>{children}</body>
    </html>
  );
}
