import { Suspense } from "react";
import { CouplesPrayerJournal } from "@/components/couples/CouplesPrayerJournal";

export default function CouplesPrayerJournalPage() {
  return (
    <Suspense fallback={null}>
      <CouplesPrayerJournal />
    </Suspense>
  );
}
