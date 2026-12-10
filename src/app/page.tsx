import { headers } from "next/headers";
import { getGalleryPhotos } from "@/lib/gallery-server";
import { getGalleryVisibility } from "@/lib/gallery-types";
import { getPhotoDisplayUrl, isExternalPhotoUrl, isPrivatePhotoUrl } from "@/lib/gallery-utils";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { HomeView } from "@/components/home/HomeView";
import { getChurchSocialImages } from "@/lib/facebook-church-media";
import { listUrgentAlertsForHomeCarousel } from "@/lib/urgent-alert-server";
import { getEvents } from "@/lib/event-server";
import { pickAppHomeUpcomingEvents } from "@/lib/home-upcoming-events";
import { mergeHomeSermonVideo } from "@/lib/home-sermon-display";
import { getChannelSermons } from "@/lib/youtube-sermons-server";

export const dynamic = "force-dynamic";

type HomePageProps = {
  searchParams: Promise<{ alert?: string }>;
};

export default async function HomePage({ searchParams }: HomePageProps) {
  const { alert } = await searchParams;
  const userAgent = (await headers()).get("user-agent") ?? "";
  const initialMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(userAgent);
  if (alert?.trim()) {
    redirect(`/alerts/${encodeURIComponent(alert.trim())}`);
  }

  const [urgentAlerts, churchImages, sermonVideos, churchEvents, photos] = await Promise.all([
    listUrgentAlertsForHomeCarousel(),
    getChurchSocialImages(),
    getChannelSermons(),
    getEvents({ groupId: null }),
    getGalleryPhotos().catch(() => []),
  ]);
  const publicPhotos = [...new Set(photos.filter(photo => getGalleryVisibility(photo) === "public" && photo.album === "Community" && !isExternalPhotoUrl(photo.url) && !isPrivatePhotoUrl(photo.url)).map(photo => getPhotoDisplayUrl(photo)).filter((url): url is string => Boolean(url)))].slice(0, 3);
  const upcomingEventRows = pickAppHomeUpcomingEvents(churchEvents);

  return (
    <Suspense fallback={<p className="text-sm text-night-600">Loading…</p>}>
      <HomeView
        publicPhotos={publicPhotos}
        urgentAlerts={urgentAlerts}
        churchImages={churchImages}
        latestSermon={mergeHomeSermonVideo(null, sermonVideos)}
        upcomingEventRows={upcomingEventRows}
        initialMobile={initialMobile}
      />
    </Suspense>
  );
}
