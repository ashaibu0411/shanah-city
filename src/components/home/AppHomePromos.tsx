import type { ReactNode } from "react";

/**
 * Seasonal campaigns, fasting booklets, announcements, and promo banners.
 * The app homepage renders this only after Stories, the welcome, and the permanent quick-access tiles.
 */
export function AppHomePromos({ children }: { children: ReactNode }) {
  return (
    <div className="home-seasonal-promos" data-home-slot="promos">
      {children}
    </div>
  );
}
