import { CouplesMarriageGames } from "@/components/couples/CouplesMarriageGames";

export default async function CouplesGamesPage({
  searchParams,
}: {
  searchParams: Promise<{ session?: string; trivia?: string }>;
}) {
  const params = await searchParams;
  return (
    <CouplesMarriageGames
      initialSessionId={params.session ?? null}
      initialTriviaRoundId={params.trivia ?? null}
    />
  );
}
