import { GuestProfileWorkspace } from "@/components/follow-up/GuestProfileWorkspace";

type Params = Promise<{ guestId: string }>;

export default async function FollowUpGuestProfilePage({ params }: { params: Params }) {
  const { guestId } = await params;
  return (
    <section aria-labelledby="follow-up-guest-profile-heading">
      <h2 id="follow-up-guest-profile-heading" className="sr-only">
        Guest profile
      </h2>
      <GuestProfileWorkspace guestId={guestId} />
    </section>
  );
}