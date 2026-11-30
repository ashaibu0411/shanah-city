import { GuestProfileWorkspace } from "@/components/follow-up/GuestProfileWorkspace";

type Params = Promise<{ guestId: string }>;

export default async function AdminGuestProfilePage({ params }: { params: Params }) {
  const { guestId } = await params;
  return <GuestProfileWorkspace guestId={guestId} />;
}