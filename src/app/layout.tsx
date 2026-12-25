import type { Metadata } from "next";
import { Cormorant_Garamond } from "next/font/google";
import localFont from "next/font/local";
import "./globals.css";
import { CartProvider } from "@/context/CartContext";
import Navbar from "@/components/Navbar";
import LazyCartSidebar from "@/components/LazyCartSidebar";
import MotionProvider from "@/components/MotionProvider";
import AnnouncementBar from "@/components/AnnouncementBar";

import Footer from "@/components/Footer";
import Analytics from "@/components/Analytics";
import ConsentBanner from "@/components/ConsentBanner";
import OfferLauncher from "@/components/OfferLauncher";
import PageViewTracker from "@/components/PageViewTracker";
import ScrollToTopOnNavigate from "@/components/ScrollToTopOnNavigate";

// Serif display for headings, geometric sans for body and UI. Cormorant sets
// close to Inter's width, so headings keep their line breaks. No 300 weight:
// Cormorant is too thin there, and the browser falls back to 400.
const display = Cormorant_Garamond({
  subsets: ["latin"],
  variable: "--font-display",
  weight: ["400", "500", "600"],
});
// The rupee sign alone. Google keeps it in the "latin-ext" file, so one price
// on a page cost every visitor another 34 KB. Named first in --font-display.
const rupee = localFont({
  src: "./fonts/rupee-cormorant.woff2",
  weight: "400 600",
  adjustFontFallback: false,
  preload: false,
  declarations: [{ prop: "unicode-range", value: "U+20B9" }],
});
// Jost's Latin file, stored here rather than taken from next/font/google: Jost
// has no rupee sign, but its "latin-ext" file claims one, so browsers fetched
// 17 KB for a glyph that is not in it.
const sans = localFont({
  src: "./fonts/jost-latin.woff2",
  weight: "300 500",
  variable: "--font-sans",
});

const collectionShareImage = {
  url: "/site/brand/amidaddy-glass-collection-share.jpg",
  width: 1200,
  height: 630,
  type: "image/jpeg",
  alt: "Old Love, Billionaire, Heavenly, and Cold War perfume bottles behind ribbed glass",
};

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
  ),
  title: {
    default: "Amidaddy Perfumes · Presence, before words",
    template: "%s · Amidaddy Perfumes",
  },
  description:
    "Four unisex Eau de Parfum signatures composed around mood, memory and presence.",
  openGraph: {
    title: "Amidaddy Perfumes · Presence, before words",
    description: "Four unisex signatures. Find the scent that feels like you.",
    siteName: "Amidaddy Perfumes",
    images: [collectionShareImage],
  },
  twitter: {
    card: "summary_large_image",
    title: "Amidaddy Perfumes · Presence, before words",
    description: "Four unisex signatures. Find the scent that feels like you.",
    images: [{ url: collectionShareImage.url, alt: collectionShareImage.alt }],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body
        className={`${display.variable} ${sans.variable}`}
        style={
          {
            "--font-display": `${rupee.style.fontFamily}, ${display.style.fontFamily}`,
          } as React.CSSProperties
        }
      >
        <Analytics />
        <PageViewTracker />
        <ScrollToTopOnNavigate />
        <MotionProvider>
          <CartProvider>
            <div data-surface="chrome">
              <AnnouncementBar />
              <Navbar />
              <LazyCartSidebar />
            </div>
            {children}
            <div data-surface="chrome">
              <Footer />
              <ConsentBanner />
              <OfferLauncher />
            </div>
          </CartProvider>
        </MotionProvider>
      </body>
    </html>
  );
}
