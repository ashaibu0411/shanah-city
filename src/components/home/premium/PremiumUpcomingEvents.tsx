import { PremiumHomeV4UpcomingEvents } from "@/components/home/premium/v4/PremiumHomeV4UpcomingEvents";
import type { HomeUpcomingEventRow } from "@/lib/home-upcoming-events";

type PremiumUpcomingEventsProps = {
  rows: HomeUpcomingEventRow[];
  variant?: "desktop" | "mobile";
};

export function PremiumUpcomingEvents({ rows }: PremiumUpcomingEventsProps) {
  return <PremiumHomeV4UpcomingEvents rows={rows} />;
}
