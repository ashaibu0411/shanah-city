import { Suspense } from "react";
import { ChoirAcademyHomePage } from "@/components/groups/choir/academy/ChoirAcademyHomePage";
import { WorshipStudioRouteFrame } from "@/components/groups/choir/studio-shell/WorshipStudioRouteFrame";

type AcademyPageProps = {
  params: Promise<{ id: string }>;
};

export default async function GroupWorshipAcademyPage({ params }: AcademyPageProps) {
  const { id } = await params;
  return (
    <WorshipStudioRouteFrame groupId={id} activeTab="more" title="Academy">
      <Suspense fallback={<div className="py-6 text-sm text-[var(--choir-muted)]">Loading Worship Academy…</div>}>
        <ChoirAcademyHomePage groupId={id} />
      </Suspense>
    </WorshipStudioRouteFrame>
  );
}
