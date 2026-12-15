export type WorshipSearchCategory =
  | "services"
  | "songs"
  | "recordings"
  | "announcements"
  | "academy"
  | "resources"
  | "team"
  | "events"
  | "suggestions"
  | "schedule";

export type WorshipSearchHit = {
  id: string;
  category: WorshipSearchCategory;
  title: string;
  subtitle?: string;
  href: string;
};

export type WorshipSearchGroup = {
  category: WorshipSearchCategory;
  label: string;
  hits: WorshipSearchHit[];
};

export type WorshipSearchPayload = {
  query: string;
  groups: WorshipSearchGroup[];
  total: number;
};

export const WORSHIP_SEARCH_CATEGORY_LABELS: Record<WorshipSearchCategory, string> = {
  services: "Services",
  songs: "Songs",
  recordings: "Recordings",
  announcements: "Announcements",
  academy: "Academy",
  resources: "Resources",
  team: "Team",
  events: "Events",
  suggestions: "Song suggestions",
  schedule: "Schedule",
};
