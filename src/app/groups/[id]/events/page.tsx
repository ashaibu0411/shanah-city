import { Suspense } from "react";
import { ChoirWorshipEventsPage } from "@/components/groups/choir/events/ChoirWorshipEventsPage";
import { WorshipStudioRouteFrame } from "@/components/groups/choir/studio-shell/WorshipStudioRouteFrame";

type WorshipEventsPageProps = {
  params: Promise<{ id: string }>;
};

export default async function GroupWorshipEventsPage({ params }: WorshipEventsPageProps) {
  const { id } = await params;
  return (
    <WorshipStudioRouteFrame groupId={id} activeTab="more" title="Events">
      <Suspense fallback={<div className="py-6 text-sm text-[var(--choir-muted)]">Loading worship events…</div>}>
        <ChoirWorshipEventsPage groupId={id} />
      </Suspense>
    </WorshipStudioRouteFrame>
  );
}
