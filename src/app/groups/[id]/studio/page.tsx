import { Suspense } from "react";
import { ChoirWorshipLeaderStudioPage } from "@/components/groups/choir/studio/ChoirWorshipLeaderStudioPage";
import { WorshipStudioRouteFrame } from "@/components/groups/choir/studio-shell/WorshipStudioRouteFrame";

type LeaderStudioPageProps = {
  params: Promise<{ id: string }>;
};

export default async function GroupWorshipLeaderStudioPage({ params }: LeaderStudioPageProps) {
  const { id } = await params;
  return (
    <WorshipStudioRouteFrame groupId={id} activeTab="more" title="Leader studio">
      <Suspense fallback={<div className="py-6 text-sm text-[var(--choir-muted)]">Loading leader studio…</div>}>
        <ChoirWorshipLeaderStudioPage groupId={id} />
      </Suspense>
    </WorshipStudioRouteFrame>
  );
}
