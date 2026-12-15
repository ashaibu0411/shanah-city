import { Suspense } from "react";
import { CouplesMarriageGoals } from "@/components/couples/CouplesMarriageGoals";

export default function CouplesMarriageGoalsPage() {
  return (
    <Suspense fallback={null}>
      <CouplesMarriageGoals />
    </Suspense>
  );
}
