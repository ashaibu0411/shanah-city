import { CovenantMember } from "@/components/covenant/CovenantMember";

export const dynamic = "force-dynamic";

export default async function CovenantPage({ searchParams }: { searchParams: Promise<{ sample?: string }> }) {
  const query = await searchParams;
  const sample = process.env.VERCEL_ENV !== "production" && query.sample === "1";
  return <CovenantMember sample={sample} />;
}
