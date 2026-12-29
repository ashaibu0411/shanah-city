"use client";

/** Optional scoped font override when a Couples subtree is rendered outside the root layout variables. */
export function CouplesHubFontScope({ children }: { children: React.ReactNode }) {
  return <div className="shanah-couples-fonts">{children}</div>;
}
