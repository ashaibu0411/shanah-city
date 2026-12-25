import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { Cormorant_Garamond, Figtree, Inter } from "next/font/google";
import { AppShell } from "@/components/app/AppShell";
import { PublicComplianceChrome } from "@/components/compliance/PublicComplianceChrome";
import { APP_THEME_STORAGE_KEY } from "@/lib/theme";
import { brandLogos, site } from "@/lib/site";
import "./globals.css";
import "./reading-layout.css";
import "./marriage-counselor.css";

const bootLogoSrc = `${brandLogos.light}?boot=2`;

const sans = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
});

const display = Inter({
  subsets: ["latin"],
  variable: "--font-display",
});

const homeHero = Inter({
  subsets: ["latin"],
  variable: "--font-home-hero",
});

/** Power Couples UI only (Figtree). Church pages keep Inter via --font-sans. */
const couplesUi = Figtree({
  subsets: ["latin"],
  variable: "--font-couples-ui",
  display: "swap",
});

const couplesDisplay = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["500", "600"],
  variable: "--font-couples-display",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: `${site.name} App`,
    template: `%s · ${site.name}`,
  },
  description: site.description,
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    title: site.name,
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
  viewportFit: "cover",
  themeColor: "#f5f2e8",
  colorScheme: "light",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const headerStore = await headers();
  const publicHome = headerStore.get("x-shanah-public-home") === "1";
  const standalonePublic = headerStore.get("x-shanah-standalone-public") === "1";
  const designPreview = headerStore.get("x-shanah-design-preview") === "1";
  const lightLocked = standalonePublic || designPreview;
  return (
    <html lang="en" suppressHydrationWarning style={{ background: "#f8f7f4" }}>
      <head>
        <meta name="theme-color" content="#f5f2e8" />
        <link rel="preload" as="image" href={bootLogoSrc} />
        <script
          dangerouslySetInnerHTML={{
            __html: lightLocked
              ? `(function(){try{document.documentElement.classList.remove("dark");delete document.documentElement.dataset.theme;document.documentElement.style.colorScheme="light";document.documentElement.style.background="#f8f7f4";var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute("content","#f5f2e8")}catch(e){}})();`
              : `(function(){try{var t=localStorage.getItem(${JSON.stringify(APP_THEME_STORAGE_KEY)});var m=document.querySelector('meta[name="theme-color"]');if(t==="dark"){document.documentElement.classList.add("dark");document.documentElement.dataset.theme="dark";document.documentElement.style.colorScheme="dark";document.documentElement.style.background="#0c111b";if(m)m.setAttribute("content","#0c111b")}else{document.documentElement.style.background="#f8f7f4";if(m)m.setAttribute("content","#f5f2e8")}}catch(e){}})();`,
          }}
        />
        <style
          dangerouslySetInnerHTML={{
            __html: `#native-boot-splash{position:fixed;inset:0;z-index:99999;display:none;align-items:center;justify-content:center;background:#f5f2e8;pointer-events:none}html.native-app-boot #native-boot-splash{display:flex}html.native-app-boot #native-boot-splash img{display:block;width:min(58vw,280px);height:auto}html.dark body{background:#0c111b!important;color:#f7f5f0!important}`,
          }}
        />
      </head>
      <body
        className={`${sans.variable} ${display.variable} ${homeHero.variable} ${couplesUi.variable} ${couplesDisplay.variable} font-sans`}
        style={{ background: "#f8f7f4", color: "#191c24" }}
      >
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){function m(){document.documentElement.classList.add("native-app-boot")}function n(){try{var c=window.Capacitor;return!!(c&&(c.isNativePlatform?c.isNativePlatform():c.isNative))}catch(e){return!1}}if(n())m();else document.addEventListener("DOMContentLoaded",function(){if(n())m()})})();`,
          }}
        />
        <div id="native-boot-splash" className="native-boot-splash" aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={bootLogoSrc}
            alt=""
            width={280}
            height={112}
            decoding="sync"
            fetchPriority="high"
          />
        </div>
        {standalonePublic ? (
          <PublicComplianceChrome>{children}</PublicComplianceChrome>
        ) : publicHome || designPreview ? (
          children
        ) : (
          <AppShell>{children}</AppShell>
        )}
      </body>
    </html>
  );
}
