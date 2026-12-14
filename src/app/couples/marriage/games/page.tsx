import { CouplesMarriageGames } from "@/components/couples/CouplesMarriageGames";

export default async function CouplesGamesPage({
  searchParams,
}: {
  searchParams: Promise<{ session?: string }>;
}) {
  const params = await searchParams;
  return <CouplesMarriageGames initialSessionId={params.session ?? null} />;
}
