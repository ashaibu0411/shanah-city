import { CouplesGrowingDevotionDay } from "@/components/couples/CouplesGrowingDevotions";

export default async function CouplesGrowingDevotionDayPage({
  params,
}: {
  params: Promise<{ dayId: string }>;
}) {
  const { dayId } = await params;
  return <CouplesGrowingDevotionDay dayId={decodeURIComponent(dayId)} />;
}
