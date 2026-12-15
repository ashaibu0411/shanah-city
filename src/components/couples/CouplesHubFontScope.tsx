"use client";

import { Cormorant_Garamond, Figtree } from "next/font/google";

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

/** Optional scoped font override when a Couples subtree is rendered outside the root layout variables. */
export function CouplesHubFontScope({ children }: { children: React.ReactNode }) {
  return <div className={`${couplesUi.variable} ${couplesDisplay.variable}`}>{children}</div>;
}
