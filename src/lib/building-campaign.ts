/** Public campaign figures confirmed by church leadership. Do not derive amounts raised from pledges or unreviewed totals. */
export const buildingCampaign = {
  title: "Building for Generations",
  theme: "2027 — Expansion",
  property: "15600 E Alameda Parkway, Aurora, Colorado",
  image: {
    src: "/building-fund/alameda-vision.webp",
    width: 1536,
    height: 1024,
    alt: "Concept image of the proposed Alameda church building with Shanah City signage and cross",
    caption: "Vision rendering of our proposed future home on East Alameda Parkway; Shanah City branding is illustrative.",
  },
  goal: 1_000_000,
  goalLabel: "$1,000,000",
  path: "/building-fund",
  canonical: "https://shanahcity.org/building-fund",
  videoId: "sAetmKxXB6w",
  videoUrl: "https://www.youtube.com/watch?v=sAetmKxXB6w",
  givingUrl: "/give?category=building",
  suggestedAmounts: [25, 50, 100, 250, 500, 1000],
} as const;

export function buildingGiftUrl(amount?: number) {
  return amount === undefined ? buildingCampaign.givingUrl : `${buildingCampaign.givingUrl}&amount=${amount}`;
}
export const buildingShareUrl = "https://wa.me/?text=" + encodeURIComponent(
  "Help Shanah City build a permanent home for generations in Aurora. Learn about our $1,000,000 Building Fund campaign: " + buildingCampaign.canonical,
);
