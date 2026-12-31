import { premiumV3BottomNavTabs } from "@/lib/home-premium-v3";

export const featuredNavItem = { label: "Featured", href: "/featured", icon: "✦" } as const;

/** Add Featured without replacing any existing mobile destinations. */
const [home, devotions, media] = premiumV3BottomNavTabs();
export const mobilePrimaryNavTabs = [home, featuredNavItem, devotions, media] as const;
