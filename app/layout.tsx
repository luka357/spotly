import type { Metadata, Viewport } from "next";
import { Inter, Inter_Tight } from "next/font/google";
import { UsageTracker } from "@/components/UsageTracker";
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

const THEME_SCRIPT = `try{var t=localStorage.getItem("spotly-theme");if(t==="dark"||t==="light")document.documentElement.dataset.theme=t}catch(e){}`;

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F5F5F3" },
    { media: "(prefers-color-scheme: dark)", color: "#0F0F10" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: the script below may set data-theme before React starts, and that's on purpose
    <html lang="en" className={`${inter.variable} ${interTight.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        {/* Applies the saved theme before the first paint, so a dark page never flashes white */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="flex min-h-dvh flex-col">
        {children}
        <UsageTracker />
      </body>
    </html>
  );
}
