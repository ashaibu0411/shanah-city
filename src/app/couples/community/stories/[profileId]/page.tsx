import { CouplesLoveStoryProfile } from "@/components/couples/CouplesLoveStoryProfile";

export default async function LoveStoryPage({ params }: { params: Promise<{ profileId: string }> }) {
  const { profileId } = await params;
  return <CouplesLoveStoryProfile profileId={profileId} />;
}
