import type { Metadata, Viewport } from "next";
import { Inter, Inter_Tight } from "next/font/google";
import "./globals.css";

// next/font downloads the fonts at build time and serves them from our own site.
// `variable` exposes each font as a CSS variable that globals.css uses.
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const interTight = Inter_Tight({
  variable: "--font-inter-tight",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Spotly — where to, right now?",
  description: "Tell Spotly your mood and plans, get one place in Tbilisi that fits.",
};

export const viewport: Viewport = {
  themeColor: "#F5F5F3",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${interTight.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
