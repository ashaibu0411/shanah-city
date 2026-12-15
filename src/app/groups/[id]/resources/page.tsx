import { Suspense } from "react";
import { ChoirMinistryResourceCenterPage } from "@/components/groups/choir/resources/ChoirMinistryResourceCenterPage";
import { WorshipStudioRouteFrame } from "@/components/groups/choir/studio-shell/WorshipStudioRouteFrame";

type ResourcesPageProps = {
  params: Promise<{ id: string }>;
};

export default async function GroupMinistryResourcesPage({ params }: ResourcesPageProps) {
  const { id } = await params;
  return (
    <WorshipStudioRouteFrame groupId={id} activeTab="more" title="Resources">
      <Suspense fallback={<div className="py-6 text-sm text-[var(--choir-muted)]">Loading resource center…</div>}>
        <ChoirMinistryResourceCenterPage groupId={id} />
      </Suspense>
    </WorshipStudioRouteFrame>
  );
}
