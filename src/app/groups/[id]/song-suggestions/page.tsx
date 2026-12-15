import { Suspense } from "react";
import { ChoirSongSuggestionsPage } from "@/components/groups/choir/song-suggestions/ChoirSongSuggestionsPage";
import { WorshipStudioRouteFrame } from "@/components/groups/choir/studio-shell/WorshipStudioRouteFrame";

type SongSuggestionsPageProps = {
  params: Promise<{ id: string }>;
};

export default async function GroupSongSuggestionsPage({ params }: SongSuggestionsPageProps) {
  const { id } = await params;
  return (
    <WorshipStudioRouteFrame groupId={id} activeTab="more" title="Song suggestions">
      <Suspense fallback={<div className="py-6 text-sm text-[var(--choir-muted)]">Loading song suggestions…</div>}>
        <ChoirSongSuggestionsPage groupId={id} />
      </Suspense>
    </WorshipStudioRouteFrame>
  );
}
