import { Suspense } from "react";
import { redirect } from "next/navigation";
import { GuestDirectory } from "@/components/follow-up/GuestDirectory";

type SearchParams = Promise<{ guest?: string }>;

export default async function AdminGuestDirectoryPage({ searchParams }: { searchParams: SearchParams }) {
  const { guest } = await searchParams;
  if (guest?.trim()) redirect(`/admin/guests/${encodeURIComponent(guest.trim())}`);

  return (
    <section>
      <h2 className="mb-4 font-display text-lg font-semibold text-night-900 dark:text-sand-50">Directory</h2>
      <Suspense fallback={<p className="text-sm text-night-500">Loading…</p>}>
        <GuestDirectory />
      </Suspense>
    </section>
  );
}