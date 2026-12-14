import type { Metadata } from "next";
import localFont from "next/font/local";
import "./preview.css";

const spartan = localFont({
  src: "./fonts/league-spartan.woff2",
  weight: "100 900",
  style: "normal",
  variable: "--dx-spartan",
  display: "swap",
});

const figtree = localFont({
  src: "./fonts/figtree.woff2",
  weight: "300 900",
  style: "normal",
  variable: "--dx-figtree",
  display: "swap",
});

const montserrat = localFont({
  src: "./fonts/montserrat-800.woff2",
  weight: "800",
  style: "normal",
  variable: "--dx-montserrat",
  display: "swap",
});

const cormorant = localFont({
  src: "./fonts/cormorant-garamond-italic.woff2",
  weight: "500",
  style: "italic",
  variable: "--dx-cormorant",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Shanah City design preview 2027",
  description: "Review-only preview for the Shanah City public and member experience. Not the live website.",
  robots: { index: false, follow: false },
};

export default function DesignPreviewLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={`dx27 ${spartan.variable} ${figtree.variable} ${montserrat.variable} ${cormorant.variable}`}>
      {children}
    </div>
  );
}
