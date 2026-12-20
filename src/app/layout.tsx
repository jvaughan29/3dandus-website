import type { Metadata } from "next";
import { Alice, Roboto } from "next/font/google";
import { getSite } from "@/lib/content";
import "@/styles/globals.css";

const alice = Alice({ weight: "400", subsets: ["latin"], variable: "--font-alice", display: "swap" });
const roboto = Roboto({ weight: ["400", "700"], style: ["normal", "italic"], subsets: ["latin"], variable: "--font-roboto", display: "swap" });

const site = getSite();

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: `${site.name} | ${site.tagline}`, template: `%s | ${site.name}` },
  description: site.description,
  openGraph: { siteName: site.name, type: "website", locale: "en_AU" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-AU" className={`${alice.variable} ${roboto.variable}`}>
      <body>{children}</body>
    </html>
  );
}
