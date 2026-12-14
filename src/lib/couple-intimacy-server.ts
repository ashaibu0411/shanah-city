import type { PublicMember } from "@/lib/auth-types";
import { INTIMACY_CORNER_ENABLED } from "@/lib/couple-content-library";
import { assertActiveCoupleWorkspace } from "@/lib/couple-workspace-access-server";
import { partnerIdFromLink } from "@/lib/couple-link-utils";
import { useDatabase } from "@/lib/use-database";
import * as contentDb from "@/lib/stores/couple-hub-content-db";
import * as contentJson from "@/lib/stores/couple-hub-content-json";

const store = () => (useDatabase() ? contentDb : contentJson);
const STATUSES = new Set(["opted-in", "declined", "withdrawn"]);

export async function getIntimacyCorner(user: PublicMember) {
  const link = await assertActiveCoupleWorkspace(user);
  const partnerId = partnerIdFromLink(link, user.id);
  const mine = await store().getConsent(link.id, user.id);
  const partner = partnerId ? await store().getConsent(link.id, partnerId) : null;
  return {
    enabled: INTIMACY_CORNER_ENABLED,
    open: false,
    mine: mine?.status ?? "unset",
    partner: partner?.status ?? "unset",
    message: "Intimacy Corner is not open. Either of you can decline, skip, or withdraw, and nothing here is scored.",
  };
}

export async function setIntimacyConsent(user: PublicMember, status: string, adultConfirmed: boolean) {
  if (!STATUSES.has(status)) throw new Error("Choose opt in, decline, or withdraw.");
  if (status === "opted-in" && adultConfirmed !== true) {
    throw new Error("Both adults confirm for themselves. This section still stays closed.");
  }
  const link = await assertActiveCoupleWorkspace(user);
  await store().setConsent({
    coupleLinkId: link.id,
    userId: user.id,
    adultConfirmed: status === "opted-in" && adultConfirmed === true,
    status,
    updatedAt: new Date().toISOString(),
  });
  return getIntimacyCorner(user);
}
