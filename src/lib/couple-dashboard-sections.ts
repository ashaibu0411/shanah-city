export const DASHBOARD_SECTIONS = [
  { id: "challenge", label: "Today's Love Challenge" },
  { id: "love-space", label: "Your Love Space" },
  { id: "make-time", label: "Make Time for Love" },
  { id: "grow", label: "Grow Together in God" },
  { id: "future", label: "Building Our Future" },
  { id: "stories", label: "Our Love Stories" },
] as const;

export type DashboardSectionId = (typeof DASHBOARD_SECTIONS)[number]["id"];
